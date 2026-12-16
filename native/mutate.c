#include "internal.h"
#include "selector-values.h"

static void gd_mutation_error(gd_document *doc, size_t operation) {
    /* snprintf pulls stdio and WASI descriptors into an otherwise compute-only
     * module. Format this one integer in the existing document buffer instead. */
    static const char prefix[] = "Mutation failed at operation ";
    static const char suffix[] = "; preceding effects remain";
    char digits[3 * sizeof(size_t)];
    size_t count = 0;
    _Static_assert(sizeof(((gd_document *) 0)->error_buffer) >= sizeof(prefix) - 1 + sizeof(digits) + sizeof(suffix), "mutation error capacity");
    do { digits[count++] = (char) ('0' + operation % 10); operation /= 10; } while (operation);
    char *next = doc->error_buffer;
    memcpy(next, prefix, sizeof(prefix) - 1); next += sizeof(prefix) - 1;
    while (count) *next++ = digits[--count];
    memcpy(next, suffix, sizeof(suffix));
    gd_set_error(doc, "ERR_GROVEDOM_MUTATION", doc->error_buffer);
}
static lxb_dom_element_t *gd_insertion_context(gd_document *doc) {
    /* Cheerio's _makeDomArray parses insertion strings without a target,
     * using parse5's template context. Reuse this detached, arena-owned element
     * instead of allocating a temporary context for every insertion. */
    GD_PROFILE_ADD(GP_INSERTION_CONTEXT_CALLS, 1);
    if (!doc->insertion_context) {
        GD_PROFILE_ADD(GP_INSERTION_CONTEXT_CREATES, 1);
        doc->insertion_context = lxb_dom_document_create_element(&doc->html->dom_document,
            (const lxb_char_t *) "template", 8, NULL);
    }
    return doc->insertion_context;
}
#ifdef GROVEDOM_PROFILE
static lxb_dom_node_t *gd_html_fragment(gd_document *doc, lxb_dom_element_t *context,
                                      const lxb_char_t *data, size_t length) {
    GD_PROFILE_SCOPE(GP_FRAGMENT_PARSE);
    GD_PROFILE_ADD(GP_FRAGMENT_BYTES, length);
    return lxb_html_document_parse_fragment(doc->html, context, data, length);
}
#else
#define gd_html_fragment(doc, context, data, length) \
    lxb_html_document_parse_fragment((doc)->html, context, data, length)
#endif
static lxb_dom_node_t *gd_fragment(gd_document *doc, lxb_dom_node_t *context_node) {
    if (doc->xml) return gd_xml_parse(doc, doc->input.data, doc->input.length);
    /* Lexbor inserts head/body wrappers for an HTML-element fragment context.
     * Cheerio/parse5 keeps these mutation fragments as direct children. */
    int temporary = !context_node || context_node->type != LXB_DOM_NODE_TYPE_ELEMENT ||
        (context_node->ns == LXB_NS_HTML && context_node->local_name == LXB_TAG_HTML);
    lxb_dom_element_t *context = temporary ? gd_insertion_context(doc) : lxb_dom_interface_element(context_node);
    if (!context) return NULL;
    lxb_dom_node_t *fragment = gd_html_fragment(doc, context, doc->input.data, doc->input.length);
    if (fragment && !gd_templates(doc, fragment)) {
        gd_destroy_subtree(doc, fragment);
        gd_set_error(doc, "ERR_GROVEDOM_MEMORY", "Template allocation failed");
        return NULL;
    }
    return fragment;
}

static lxb_dom_node_t *gd_clone(gd_document *doc, lxb_dom_node_t *source) {
    GD_PROFILE_SCOPE(GP_CLONE);
    lxb_dom_node_t *root = lxb_dom_node_clone(source, false);
    if (!root) return NULL;
    /* Clone one interface at a time so history follows the original node,
     * independently of public IDs, and partial trees can be released on error. */
    root->user = NULL;
    if (doc->attribute_history && !gd_attributes_clone(doc, source, root)) goto failed;
    lxb_dom_node_t *parent = root, *node = source->first_child;
    while (node) {
        lxb_dom_node_t *clone = lxb_dom_node_clone(node, false);
        if (!clone) goto failed;
        clone->user = NULL;
        lxb_dom_node_insert_child(parent, clone);
        if (doc->attribute_history && !gd_attributes_clone(doc, node, clone)) goto failed;
        if (node->first_child) { parent = clone; node = node->first_child; continue; }
        while (node != source && !node->next) { node = node->parent; parent = parent->parent; }
        if (node == source) break;
        node = node->next;
    }
    return root;
failed:
    gd_destroy_subtree(doc, root);
    return NULL;
}

static int gd_insert(gd_document *doc, lxb_dom_node_t *target, lxb_dom_node_t *child, unsigned position, lxb_dom_node_t **anchor, int collect, int fresh) {
    if (child == target) return 1;
    lxb_dom_node_t *parent = position < 2 ? target : target->parent;
    if (!parent) return 1;
    /* A child just cloned or parsed cannot contain an existing destination. */
    if (!fresh) for (lxb_dom_node_t *node = parent; node; node = node->parent) {
        if (node == child) return gd_set_error(doc, "ERR_GROVEDOM_MUTATION", "Insertion would create a node cycle");
    }
    if (child->type == LXB_DOM_NODE_TYPE_DOCUMENT || (parent->type != LXB_DOM_NODE_TYPE_ELEMENT && parent->type != LXB_DOM_NODE_TYPE_DOCUMENT && parent->type != LXB_DOM_NODE_TYPE_DOCUMENT_FRAGMENT)) return gd_set_error(doc, "ERR_GROVEDOM_MUTATION", "Invalid insertion target");
    /* A repeated after() input can already be the last inserted child. Keep
     * its position: detaching it would make the next insert self-referential. */
    if (position == 3 && child == *anchor)
        return !collect || gd_collect(child, 0, doc) == LXB_STATUS_OK;
    if (child == *anchor && position == 1) *anchor = child->next;
    lxb_dom_node_remove(child);
    if (position == 0 || (position == 1 && !*anchor)) lxb_dom_node_insert_child(parent, child);
    else if (position == 1 || position == 2) lxb_dom_node_insert_before(*anchor, child);
    else { lxb_dom_node_insert_after(*anchor, child); *anchor = child; }
    return !collect || gd_collect(child, 0, doc) == LXB_STATUS_OK;
}

static int gd_order_run(gd_document *doc);

/* For dense sibling unions, comparing pairs repeatedly walks the same list.
 * Link marked IDs backwards in tree order. Keep the original results intact
 * until we know they all belong to this list; the general sort resets order. */
static int gd_order_siblings(gd_document *doc) {
    size_t count = doc->result_count;
    if (count < 2) return 1;
    lxb_dom_node_t *parent = doc->nodes[doc->results[0]].node->parent;
    if (!parent || doc->nodes[doc->results[count - 1]].node->parent != parent) return 0;

    size_t found = 0, skipped = 0;
    uint32_t last = 0;
    for (lxb_dom_node_t *node = parent->first_child; node; node = node->next) {
        uint32_t id = (uint32_t) (uintptr_t) node->user;
        if (!id || doc->nodes[id].mark != doc->mark) {
            if (++skipped > count) return !found && gd_order_run(doc);
            continue;
        }
        doc->nodes[id].order = last;
        last = id;
        if (++found == count) {
            while (found) {
                doc->results[--found] = last;
                last = doc->nodes[last].order;
            }
            return 1;
        }
    }
    return 0;
}

static int gd_order_compare(const void *left, const void *right) {
    uint32_t a_id = *(const uint32_t *) left, b_id = *(const uint32_t *) right;
    lxb_dom_node_t *a = gd_active->nodes[a_id].node, *b = gd_active->nodes[b_id].node;
    if (a == b) return 0;
    size_t ad = 0, bd = 0;
    lxb_dom_node_t *ar = a, *br = b;
    while (ar->parent) { ad++; ar = ar->parent; }
    while (br->parent) { bd++; br = br->parent; }
    if (ar != br) return gd_active->nodes[a_id].order < gd_active->nodes[b_id].order ? -1 : 1;
    while (ad > bd) { if (a->parent == b) return 1; a = a->parent; ad--; }
    while (bd > ad) { if (b->parent == a) return -1; b = b->parent; bd--; }
    while (a->parent != b->parent) { a = a->parent; b = b->parent; }
    for (lxb_dom_node_t *node = a->next; node; node = node->next) if (node == b) return -1;
    return 1;
}

static lxb_dom_node_t *gd_root(lxb_dom_node_t *node) {
    while (node->parent) node = node->parent;
    return node;
}

static int gd_scope_order_compare(const void *left, const void *right) {
    uint32_t a = gd_active->nodes[*(const uint32_t *) left].order;
    uint32_t b = gd_active->nodes[*(const uint32_t *) right].order;
    return a == b ? gd_order_compare(left, right) : a < b ? -1 : 1;
}

static int gd_order_scoped(gd_document *doc, const uint32_t *roots, size_t count) {
    if (doc->result_count < 2) return 1;
    /* Root indices and candidate ranks can refer to the same node. Keep ranks
     * in reusable result scratch until all ancestry lookups have finished. */
    if (count > UINT32_MAX || doc->result_count > SIZE_MAX / 2 ||
        !gd_reserve((void **) &doc->results, &doc->result_capacity, doc->result_count * 2, sizeof(uint32_t))) {
        gd_set_error(doc, "ERR_GROVEDOM_MEMORY", "Query ordering allocation failed");
        return -1;
    }
    uint32_t *ranks = doc->results + doc->result_count;
    /* Bound both ancestry and sibling comparisons for deep/wide dense trees.
     * Preserve the input union in case the find traversal misses a :scope root. */
    if (doc->result_count > 32) goto walk;
    for (size_t i = count; i-- > 0;) doc->nodes[roots[i]].order = (uint32_t) i;
    int scoped = gd_query_scoped(doc, roots, count);
    int cross_fragments = doc->templates && (!scoped || count > 1);
    for (size_t i = 0; i < doc->result_count; i++) {
        lxb_dom_node_t *node = doc->nodes[doc->results[i]].node;
        uint32_t rank = UINT32_MAX;
        int same_fragment = 1;
        int authorized = !scoped || !doc->templates || gd_query_root_member(doc, roots, count, node);
        if (node->type != LXB_DOM_NODE_TYPE_ELEMENT) return 0;
        for (lxb_dom_node_t *child = node, *parent = node->parent; parent; child = parent, parent = parent->parent) {
            if (parent->type == LXB_DOM_NODE_TYPE_DOCUMENT_FRAGMENT) {
                /* Raw fragments can also be inserted without templates. Keep
                 * find's covered-root rules when an attached fragment blocks
                 * traversal from a containing context. */
                if (!doc->templates && parent->parent) goto walk;
                same_fragment = 0;
                if (doc->templates && !cross_fragments) break;
            }
            if (!gd_query_root_member(doc, roots, count, parent)) continue;
            if (same_fragment) authorized = 1;
            /* The outermost traversable root covers inner contexts regardless
             * of input order. A direct fragment child is not a find start. */
            if (child->type == LXB_DOM_NODE_TYPE_ELEMENT)
                rank = doc->nodes[(uint32_t) (uintptr_t) parent->user].order;
        }
        /* Context-returning :scope lists keep the existing global-sort fallback
         * when any match lies outside the roots' ordinary find traversal. */
        if (!authorized || rank == UINT32_MAX) return 0;
        ranks[i] = rank;
    }
    for (size_t i = 0; i < doc->result_count; i++) doc->nodes[doc->results[i]].order = ranks[i];
    qsort(doc->results, doc->result_count, sizeof(uint32_t), gd_scope_order_compare);
    return 1;
walk:
    if (gd_query_order(doc, roots, count, ranks, doc->result_count) != doc->result_count) return 0;
    memcpy(doc->results, ranks, doc->result_count * sizeof(uint32_t));
    return 1;
}

static lxb_status_t gd_classes(gd_document *, uint32_t, lxb_dom_node_t *, const lxb_char_t *, size_t);

const gd_result *gk_edit(gd_document *doc, uint32_t operation, const uint32_t *ids, size_t count, const uint32_t *other, size_t other_count) {
    GD_PROFILE_SCOPE(GP_EDIT);
    if (!gd_begin(doc)) return NULL;
    if (!gd_valid_ids(doc, ids, count) || !gd_valid_ids(doc, other, other_count)) return gd_failed();
    if (operation == GD_EDIT_ADD_CLASS || operation == GD_EDIT_REMOVE_CLASS) {
        GD_PROFILE_SCOPE(GP_MUTATE_ATTR);
        GD_PROFILE_ADD(GP_MUTATED_NODES, count);
        for (size_t i = 0; i < count; i++) {
            if (gd_classes(doc, operation, doc->nodes[ids[i]].node, doc->input.data, doc->input.length) != LXB_STATUS_OK) {
                gd_mutation_error(doc, 0); return gd_failed();
            }
        }
        return gd_result_set(doc, GD_UNDEFINED, NULL, 0, 0);
    }
    gd_results_reset(doc);
    int collect = (operation & 256) != 0;
    operation &= ~256U;
    /* Moving previously detached nodes can introduce new names into the root. */
    if ((operation >= 3 && operation <= 10) || operation >= 14) doc->selector_summary_valid = 0;
    if (operation == 1) {
        lxb_dom_node_t *fragment = gd_fragment(doc, count ? doc->nodes[ids[0]].node : NULL);
        if (!fragment) goto failed;
        lxb_dom_node_t *root = lxb_dom_interface_node(lxb_dom_document_create_document_fragment(&doc->html->dom_document));
        if (!root) { gd_destroy_subtree(doc, fragment); goto failed; }
        while (fragment->first_child) {
            lxb_dom_node_t *child = fragment->first_child;
            lxb_dom_node_remove(child);
            lxb_dom_node_insert_child(root, child);
            if (gd_collect(child, 0, doc) != LXB_STATUS_OK) { gd_destroy_subtree(doc, fragment); goto failed; }
        }
        lxb_dom_node_destroy(fragment);
    } else if (operation == 2 || operation == 13) {
        /* A shared non-element parent makes cloned collections usable with
         * sibling traversal and wrapping, without inconsistent native links. */
        lxb_dom_node_t *container = operation == 2 && count ? lxb_dom_interface_node(lxb_dom_document_create_document_fragment(&doc->html->dom_document)) : NULL;
        if (operation == 2 && count && !container) goto failed;
        for (size_t i = 0; i < count; i++) {
            lxb_dom_node_t *node = operation == 2 ? gd_clone(doc, doc->nodes[ids[i]].node) : doc->nodes[ids[i]].node;
            if (!node) goto failed;
            if (container) lxb_dom_node_insert_child(container, node);
            if (gd_collect(node, 0, doc) != LXB_STATUS_OK) goto failed;
        }
        if (operation == 13) {
            int ordered = other_count ? gd_order_scoped(doc, other, other_count) : gd_order_siblings(doc);
            if (ordered < 0) goto failed;
            if (!ordered) {
                /* Group disconnected roots by first occurrence. A consistent root
                 * rank keeps the comparator transitive; connected nodes use tree
                 * order. No extra allocation or node IDs are needed for sorting. */
                lxb_dom_node_t *first_root = doc->result_count ? gd_root(doc->nodes[doc->results[0]].node) : NULL;
                for (size_t i = 0; i < doc->result_count; i++) {
                    gd_node *item = &doc->nodes[doc->results[i]];
                    lxb_dom_node_t *root = gd_root(item->node);
                    item->order = root == first_root ? 0 : (uint32_t) i;
                    if (root != first_root) for (size_t j = 1; j < i; j++) {
                        gd_node *prior = &doc->nodes[doc->results[j]];
                        if (gd_root(prior->node) == root) { item->order = prior->order; break; }
                    }
                }
                qsort(doc->results, doc->result_count, sizeof(uint32_t), gd_order_compare);
            }
        }
    } else if ((operation >= 3 && operation <= 10) || operation == 14 || operation == 15) {
        if (operation >= 14) for (size_t j = 0; j < other_count; j++) lxb_dom_node_remove(doc->nodes[other[j]].node);
        unsigned position = operation >= 14 ? operation - 12 : operation <= 7 ? (operation == 7 ? 2 : operation - 3) : operation - 7;
        for (size_t i = 0; i < count; i++) {
            lxb_dom_node_t *target = doc->nodes[ids[i]].node;
            if (position >= 2 && !target->parent) continue;
            lxb_dom_node_t *anchor = position == 1 ? target->first_child : target;
            if (operation <= 7 || operation >= 14) {
                for (size_t j = 0; j < other_count; j++) {
                    lxb_dom_node_t *child = doc->nodes[other[j]].node;
                    /* replaceWith reuses supplied nodes at each destination;
                     * ordinary multi-target insertion still clones them. */
                    int fresh = operation >= 14 || (operation != 7 && i + 1 < count);
                    if (fresh) child = gd_clone(doc, child);
                    if (!child || !gd_insert(doc, target, child, position, &anchor, collect, fresh)) goto failed;
                }
                if (operation == 7) {
                    int keep = 0;
                    for (size_t j = 0; j < other_count; j++) if (doc->nodes[other[j]].node == target) { keep = 1; break; }
                    if (!keep) lxb_dom_node_remove(target);
                }
            } else {
                lxb_dom_node_t *fragment = gd_fragment(doc, NULL);
                if (!fragment) goto failed;
                while (fragment->first_child) {
                    lxb_dom_node_t *child = fragment->first_child;
                    if (!gd_insert(doc, target, child, position, &anchor, 0, 1)) { gd_destroy_subtree(doc, fragment); goto failed; }
                }
                lxb_dom_node_destroy(fragment);
            }
        }
    } else if (operation == 11 || operation == 12) {
        for (size_t i = 0; i < count; i++) {
            lxb_dom_node_t *node = doc->nodes[ids[i]].node;
            if (operation == 12) {
                if (node->type == LXB_DOM_NODE_TYPE_TEXT || node->type == LXB_DOM_NODE_TYPE_COMMENT || node->type == LXB_DOM_NODE_TYPE_PROCESSING_INSTRUCTION) {
                    lxb_dom_character_data_t *data = lxb_dom_interface_character_data(node);
                    if (lxb_dom_character_data_replace(data, doc->input.data, doc->input.length, 0, data->data.length) != LXB_STATUS_OK) goto failed;
                }
            } else if (node->type == LXB_DOM_NODE_TYPE_ELEMENT) {
                int exact_name = doc->xml;
                if (node->ns != LXB_NS_HTML) for (size_t j = 0; j < doc->input.length; j++)
                    if (doc->input.data[j] >= 'A' && doc->input.data[j] <= 'Z') { exact_name = 1; break; }
                lxb_dom_element_t *element = exact_name ? gd_xml_element(doc, doc->input.data, doc->input.length, 0) : lxb_dom_document_create_element(&doc->html->dom_document, doc->input.data, doc->input.length, NULL);
                if (!element) goto failed;
                lxb_dom_node_t *replacement = lxb_dom_interface_node(element);
                replacement->ns = node->ns; replacement->prefix = node->prefix;
                if (gd_template(replacement)) doc->templates = 1;
                lxb_dom_element_t *old = lxb_dom_interface_element(node);
                while (old->first_attr) {
                    lxb_dom_attr_t *attr = old->first_attr;
                    lxb_dom_element_attr_remove(old, attr);
                    lxb_dom_element_attr_append(element, attr);
                }
                while (node->first_child) { lxb_dom_node_t *child = node->first_child; lxb_dom_node_remove(child); lxb_dom_node_insert_child(replacement, child); }
                if (node->parent) lxb_dom_node_insert_before(node, replacement);
                lxb_dom_node_remove(node);
                replacement->user = node->user; node->user = NULL;
                if (doc->attribute_history) gd_attributes_move(doc, node, replacement);
                doc->nodes[ids[i]].node = replacement;
                // Parser side pointers can still reference the original interface.
                // Keep that detached interface in its document arena until disposal.
            }
        }
    } else { gd_set_error(doc, "ERR_GROVEDOM_ARGUMENT", "Unknown edit operation"); return gd_failed(); }
    return gd_result_set(doc, operation == 1 || operation == 2 || operation == 13 || collect ? GD_IDS : GD_UNDEFINED, doc->results, doc->result_count, 0);
failed:
    if (!doc->error_code) gd_set_error(doc, "ERR_GROVEDOM_MEMORY", "Edit allocation failed");
    return gd_failed();
}

static lxb_status_t gd_set_attr(gd_document *doc, lxb_dom_node_t *node, lxb_dom_attr_t *attr,
    const lxb_char_t *name, size_t nlen, const lxb_char_t *value, size_t length) {
    if (attr) {
        if (attr->value && attr->value->data && lexbor_str_size(attr->value) > length) {
            memcpy(attr->value->data, value, length); attr->value->data[length] = 0; attr->value->length = length;
            return LXB_STATUS_OK;
        }
        lexbor_str_t previous = attr->value ? *attr->value : (lexbor_str_t) {0};
        lxb_dom_document_t *dom = node->owner_document;
        int callback = !(lxb_dom_document_opt(dom) & LXB_DOM_DOCUMENT_OPT_WO_EVENTS)
            && dom->attr_mutation->change != NULL && attr->owner != NULL;
        lxb_status_t status = lxb_dom_attr_set_value(attr, value, length);
        /* The pinned setter returns directly from its callback, bypassing
         * old-value cleanup. Keep HTML callbacks, then release that value.
         * Allocation failure must retain the previous owned buffer. */
        if (previous.data && attr->value && !attr->value->data) *attr->value = previous;
        else if (callback && previous.data) lexbor_mraw_free(dom->text, previous.data);
        return status;
    }
    attr = lxb_dom_attr_interface_create(&doc->html->dom_document);
    if (!attr) return LXB_STATUS_ERROR_MEMORY_ALLOCATION;
    if ((doc->xml ? gd_xml_attr_name(doc, attr, name, nlen, 0) : gd_attribute_set_name(attr, name, nlen)) != LXB_STATUS_OK ||
        lxb_dom_attr_set_value(attr, value, length) != LXB_STATUS_OK) { lxb_dom_attr_interface_destroy(attr); return LXB_STATUS_ERROR_MEMORY_ALLOCATION; }
    gd_attribute_restore(doc, node, attr);
    return lxb_dom_element_attr_append(lxb_dom_interface_element(node), attr);
}

static int gd_class_requested(const lxb_char_t *requested, size_t length, const lxb_char_t *token, size_t size) {
    for (size_t start = 0; start < length;) {
        size_t end = start;
        while (end < length && requested[end] != ' ') end++;
        if (end - start == size && !memcmp(requested + start, token, size)) return 1;
        start = end + 1;
    }
    return 0;
}

static lxb_status_t gd_classes(gd_document *doc, uint32_t operation, lxb_dom_node_t *node,
    const lxb_char_t *requested, size_t length) {
    if (node->type != LXB_DOM_NODE_TYPE_ELEMENT) return LXB_STATUS_OK;
    lxb_dom_attr_t *attr = gd_attribute(doc, node, (const lxb_char_t *) "class", 5);
    const lxb_char_t *old = attr && attr->value ? attr->value->data : (const lxb_char_t *) "";
    size_t old_length = attr && attr->value ? attr->value->length : 0;
    gd_buffer *out = &doc->output;
    out->length = 0;
    if (operation == GD_EDIT_ADD_CLASS) {
        if (old_length && (gd_write((const lxb_char_t *) " ", 1, out) != LXB_STATUS_OK ||
            gd_write(old, old_length, out) != LXB_STATUS_OK || gd_write((const lxb_char_t *) " ", 1, out) != LXB_STATUS_OK)) return LXB_STATUS_ERROR_MEMORY_ALLOCATION;
        // Cheerio addClass uses literal space boundaries in the existing value;
        // only the requested string is split on ECMAScript whitespace. Empty
        // leading/trailing tokens and duplicates on an initially empty class matter.
        for (size_t start = 0;;) {
            size_t end = start;
            while (end < length && requested[end] != ' ') end++;
            size_t size = end - start;
            int present = 0;
            if (old_length && out->length >= size + 2) {
                for (size_t i = 0; i <= out->length - size - 2; i++) {
                    if (out->data[i] == ' ' && out->data[i + size + 1] == ' ' &&
                        !memcmp(out->data + i + 1, requested + start, size)) { present = 1; break; }
                }
            }
            if (!present && (gd_write(requested + start, size, out) != LXB_STATUS_OK ||
                gd_write((const lxb_char_t *) " ", 1, out) != LXB_STATUS_OK)) return LXB_STATUS_ERROR_MEMORY_ALLOCATION;
            if (end == length) break;
            start = end + 1;
        }
        size_t start = 0, end = out->length, width;
        while (start < end && (width = gd_selector_space(out->data + start, out->data + end))) start += width;
        while (end > start) {
            size_t last = end - 1;
            while (last > start && (out->data[last] & 0xc0) == 0x80) last--;
            if (gd_selector_space(out->data + last, out->data + end) != end - last) break;
            end = last;
        }
        doc->selector_summary_valid = 0;
        return gd_set_attr(doc, node, attr, (const lxb_char_t *) "class", 5, out->data + start, end - start);
    }
    /* Cheerio's trim().split(/\s+/) gives one empty token for a nonempty
     * all-whitespace string, and none for an empty/missing class. */
    if (!length) {
        if (!old_length) return LXB_STATUS_OK;
        for (size_t i = 0; i < old_length;) {
            size_t width = gd_selector_space(old + i, old + old_length);
            if (!width) return LXB_STATUS_OK;
            i += width;
        }
        doc->selector_summary_valid = 0;
        return gd_set_attr(doc, node, attr, (const lxb_char_t *) "class", 5, (const lxb_char_t *) "", 0);
    }
    int single = memchr(requested, ' ', length) == NULL, changed = 0;
    for (size_t start = 0; start < old_length;) {
        size_t width;
        while (start < old_length && (width = gd_selector_space(old + start, old + old_length))) start += width;
        size_t end = start;
        while (end < old_length && !gd_selector_space(old + end, old + old_length)) end++;
        if (end == start) break;
        if (single ? end - start == length && !memcmp(requested, old + start, length)
                   : gd_class_requested(requested, length, old + start, end - start)) changed = 1;
        else {
            if (out->length && gd_write((const lxb_char_t *) " ", 1, out) != LXB_STATUS_OK) return LXB_STATUS_ERROR_MEMORY_ALLOCATION;
            if (gd_write(old + start, end - start, out) != LXB_STATUS_OK) return LXB_STATUS_ERROR_MEMORY_ALLOCATION;
        }
        start = end;
    }
    if (!changed) return LXB_STATUS_OK;
    doc->selector_summary_valid = 0;
    return gd_set_attr(doc, node, attr, (const lxb_char_t *) "class", 5,
        out->length ? out->data : (const lxb_char_t *) "", out->length);
}

static lxb_status_t gd_mutate(gd_document *doc, uint32_t operation, lxb_dom_node_t *node,
                             const lxb_char_t *a, size_t alen, const lxb_char_t *b, size_t blen) {
    if (operation == REMOVE_NODE) { lxb_dom_node_remove(node); return LXB_STATUS_OK; }
    if (node->type != LXB_DOM_NODE_TYPE_ELEMENT && node->type != LXB_DOM_NODE_TYPE_DOCUMENT && node->type != LXB_DOM_NODE_TYPE_DOCUMENT_FRAGMENT) return LXB_STATUS_OK;
    if (operation == EMPTY_NODE) { gd_clear_children(doc, node); return LXB_STATUS_OK; }
    if ((operation == SET_ATTR || operation == REMOVE_ATTR) && ((alen == 2 && lexbor_str_data_ncasecmp(a, (const lxb_char_t *) "id", 2)) ||
        (alen == 5 && lexbor_str_data_ncasecmp(a, (const lxb_char_t *) "class", 5)))) doc->selector_summary_valid = 0;
    if (operation == SET_HTML || operation == APPEND_HTML) doc->selector_summary_valid = 0;
    if (operation == SET_ATTR || operation == REMOVE_ATTR) {
        if (node->type != LXB_DOM_NODE_TYPE_ELEMENT) return LXB_STATUS_OK;
        if (!alen) return LXB_STATUS_ERROR_WRONG_ARGS;
        lxb_dom_attr_t *attr = gd_attribute(doc, node, a, alen);
        if (operation == REMOVE_ATTR) {
            return attr ? gd_attribute_remove(doc, node, attr) : LXB_STATUS_OK;
        }
        return gd_set_attr(doc, node, attr, a, alen, b, blen);
    }
    if (operation == SET_TEXT) {
        lxb_dom_node_t *old = node->first_child;
        if (old && old == node->last_child && old->type == LXB_DOM_NODE_TYPE_TEXT && !old->user) {
            return lxb_dom_character_data_replace(lxb_dom_interface_character_data(old), a, alen, 0, 0);
        }
        /* Cheerio keeps a text child even for an empty string. Besides contents()
         * and retained identity, this distinguishes paired XML tags from <x/>. */
        lxb_dom_node_t *text = lxb_dom_interface_node(lxb_dom_document_create_text_node(&doc->html->dom_document, a, alen));
        if (!text) return LXB_STATUS_ERROR_MEMORY_ALLOCATION;
        gd_clear_children(doc, node);
        lxb_dom_node_insert_child(node, text);
        return LXB_STATUS_OK;
    }
    if (operation == SET_HTML || operation == APPEND_HTML) {
        if (!alen && (doc->xml || operation == APPEND_HTML || node->ns != LXB_NS_HTML || node->local_name != LXB_TAG_HTML)) {
            if (operation == SET_HTML) gd_clear_children(doc, node);
            return LXB_STATUS_OK;
        }
        /* Detach old nodes instead of Lexbor's inner_html_set, which destroys
         * them and would invalidate selections that still refer to them. */
        lxb_dom_node_t *fragment;
        if (doc->xml) fragment = gd_xml_parse(doc, a, alen);
        else {
            int temporary = operation != APPEND_HTML && node->type != LXB_DOM_NODE_TYPE_ELEMENT;
            lxb_dom_element_t *context = operation == APPEND_HTML ? gd_insertion_context(doc) :
                temporary ? lxb_dom_document_create_element(&doc->html->dom_document, (const lxb_char_t *) "body", 4, NULL) : lxb_dom_interface_element(node);
            if (!context) return LXB_STATUS_ERROR_MEMORY_ALLOCATION;
            fragment = gd_html_fragment(doc, context, a, alen);
            if (temporary) lxb_dom_node_destroy(lxb_dom_interface_node(context));
        }
        if (!fragment) return LXB_STATUS_ERROR_MEMORY_ALLOCATION;
        if (!doc->xml && !gd_templates(doc, fragment)) { gd_destroy_subtree(doc, fragment); return LXB_STATUS_ERROR_MEMORY_ALLOCATION; }
        if (operation == SET_HTML) gd_clear_children(doc, node);
        while (fragment->first_child) {
            lxb_dom_node_t *child = fragment->first_child;
            lxb_dom_node_remove(child);
            lxb_dom_node_insert_child(node, child);
        }
        lxb_dom_node_destroy(fragment);
        return LXB_STATUS_OK;
    }
    return LXB_STATUS_ERROR_WRONG_ARGS;
}

int gk_execute(gd_document *doc, const uint32_t *words, size_t length, const unsigned char *payload, size_t bytes) {
    GD_PROFILE_SCOPE(GP_EXECUTE);
    if (!gd_begin(doc)) return 0;
    size_t cursor = 0, operation_index = 0;
    while (cursor < length) {
        if (length - cursor < 6) goto invalid;
        uint32_t op = words[cursor], count = words[cursor + 1];
        uint32_t ao = words[cursor + 2], al = words[cursor + 3], bo = words[cursor + 4], bl = words[cursor + 5];
        if (op < SET_ATTR || op > EMPTY_NODE || count > length - cursor - 6 || ao > bytes || al > bytes - ao || bo > bytes || bl > bytes - bo) goto invalid;
        const uint32_t *ids = words + cursor + 6;
        if (!gd_valid_ids(doc, ids, count)) goto failed;
        GD_PROFILE_ADD(GP_COMMANDS, 1); GD_PROFILE_ADD(GP_MUTATED_NODES, count);
        GD_PROFILE_SCOPE(op <= REMOVE_ATTR ? GP_MUTATE_ATTR : op == SET_TEXT ? GP_MUTATE_TEXT : op == REMOVE_NODE ? GP_MUTATE_REMOVE : GP_MUTATE_HTML);
        const lxb_char_t *a = al ? payload + ao : (const lxb_char_t *) "";
        const lxb_char_t *b = bl ? payload + bo : (const lxb_char_t *) "";
        for (size_t i = 0; i < count; i++) {
            lxb_status_t status = gd_mutate(doc, op, doc->nodes[ids[i]].node, a, al, b, bl);
            if (status != LXB_STATUS_OK) {
                gd_mutation_error(doc, operation_index); goto failed;
            }
        }
        cursor += 6 + count;
        operation_index++;
    }
    gd_active = NULL;
    return 1;
invalid:
    gd_set_error(doc, "ERR_GROVEDOM_COMMAND", "Invalid command or payload bounds");
failed:
    gd_active = NULL;
    return 0;
}

/* Keep this fallback after the existing hot functions so the added native
 * code does not shift their layout. Require an adjacent match before walking
 * a possible run; sparse selections then fall through to the general sort. */
__attribute__((noinline)) static int gd_order_run(gd_document *doc) {
    lxb_dom_node_t *first = doc->nodes[doc->results[0]].node;
    uint32_t previous = first->prev ? (uint32_t) (uintptr_t) first->prev->user : 0;
    uint32_t next = first->next ? (uint32_t) (uintptr_t) first->next->user : 0;
    int previous_marked = previous && doc->nodes[previous].mark == doc->mark;
    int next_marked = next && doc->nodes[next].mark == doc->mark;
    if (!previous_marked && !next_marked) return 0;
    while (first->prev) {
        uint32_t id = (uint32_t) (uintptr_t) first->prev->user;
        if (!id || doc->nodes[id].mark != doc->mark) break;
        first = first->prev;
    }
    lxb_dom_node_t *last = first;
    for (size_t i = 1; i < doc->result_count; i++) {
        last = last->next;
        if (!last) return 0;
        uint32_t id = (uint32_t) (uintptr_t) last->user;
        if (!id || doc->nodes[id].mark != doc->mark) return 0;
    }
    for (size_t i = doc->result_count; i > 0; i--) {
        doc->results[i - 1] = (uint32_t) (uintptr_t) last->user;
        last = last->prev;
    }
    return 1;
}
