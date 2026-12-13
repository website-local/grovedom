#include "internal.h"

static lxb_dom_node_t *gd_fragment_boundary(lxb_dom_node_t *node) {
    while (node && node->type != LXB_DOM_NODE_TYPE_DOCUMENT_FRAGMENT) node = node->parent;
    return node;
}

static int gd_covered_root(gd_document *doc, const uint32_t *ids, size_t count, size_t index, int cross_fragments) {
    for (size_t i = 0; i < index; i++) if (ids[i] == ids[index]) return 1;
    if (!cross_fragments && doc->nodes[ids[index]].node->type == LXB_DOM_NODE_TYPE_DOCUMENT_FRAGMENT) return 0;
    for (lxb_dom_node_t *child = doc->nodes[ids[index]].node, *parent = child->parent; parent; child = parent, parent = parent->parent) {
        /* An element-only find does not enter template contents. A containing
         * root beyond that boundary cannot cover an explicit root inside it. */
        if (!cross_fragments && parent->type == LXB_DOM_NODE_TYPE_DOCUMENT_FRAGMENT) break;
        /* find starts at element children. A template root has a fragment
         * child, so it cannot cover an explicitly supplied inner context. */
        if (child->type == LXB_DOM_NODE_TYPE_ELEMENT)
            for (size_t i = 0; i < count; i++) if (parent == doc->nodes[ids[i]].node) return 1;
    }
    return 0;
}

static int gd_indexed_covered_root(gd_document *doc, const uint32_t *ids, size_t count, size_t index, int stop_at_fragments) {
    gd_node *root = &doc->nodes[ids[index]];
    if (root->order != index) return 1;
    /* Ordinary find does not enter raw fragments, even when their parents are
     * linked to the tree. Only ancestors on this side can cover this root. */
    if (stop_at_fragments && root->node->type == LXB_DOM_NODE_TYPE_DOCUMENT_FRAGMENT) return 0;
    for (lxb_dom_node_t *parent = root->node->parent;
         parent && (!stop_at_fragments || parent->type != LXB_DOM_NODE_TYPE_DOCUMENT_FRAGMENT); parent = parent->parent)
        if (gd_query_root_member(doc, ids, count, parent)) return 1;
    return 0;
}

size_t gd_query_order(gd_document *doc, const uint32_t *ids, size_t count, uint32_t *output, size_t limit) {
    if (!limit) return 0;
    int scoped = gd_query_scoped(doc, ids, count);
    int template_scopes = doc->templates && scoped && count > 1;
    int cross_fragments = doc->templates && (!scoped || template_scopes);
    size_t found = 0;
    /* Unlike selector matching, this walk never borrows order for candidates,
     * so indexed root membership is safe even for template scopes. */
    for (size_t i = count; i-- > 0;) doc->nodes[ids[i]].order = (uint32_t) i;
    for (size_t i = 0; i < count; i++) {
        /* Ordering keeps outer root ranks across attached raw fragments. If
         * this walk cannot place a marked match, the caller uses tree order. */
        if (count > 1 && (doc->templates ? gd_covered_root(doc, ids, count, i, cross_fragments)
            : gd_indexed_covered_root(doc, ids, count, i, 0))) continue;
        lxb_dom_node_t *root = doc->nodes[ids[i]].node;
        for (lxb_dom_node_t *start = root->first_child; start; start = start->next) {
            if (start->type != LXB_DOM_NODE_TYPE_ELEMENT) continue;
            lxb_dom_node_t *node = start;
            for (;;) {
                uint32_t id = (uint32_t) (uintptr_t) node->user;
                if (node->type == LXB_DOM_NODE_TYPE_ELEMENT && id && doc->nodes[id].mark == doc->mark) {
                    int authorized = !template_scopes;
                    for (lxb_dom_node_t *parent = node; !authorized && parent && parent->type != LXB_DOM_NODE_TYPE_DOCUMENT_FRAGMENT; parent = parent->parent)
                        authorized = gd_query_root_member(doc, ids, count, parent);
                    if (authorized) {
                        output[found++] = id;
                        /* Consume the mark without using a future generation.
                         * Overlapping walks cannot emit this candidate twice. */
                        doc->nodes[id].mark = 0;
                        if (found == limit) return found;
                    }
                }
                if (node->first_child && (cross_fragments || node->type != LXB_DOM_NODE_TYPE_DOCUMENT_FRAGMENT)) { node = node->first_child; continue; }
                while (node != start && !node->next) node = node->parent;
                if (node == start) break;
                node = node->next;
            }
        }
    }
    return found;
}

static lxb_status_t gd_match_template(gd_document *doc, lxb_dom_node_t *node, lxb_dom_node_t *boundary, lxb_css_selector_list_t *plan) {
    /* Selector ancestry stops at the fragment, while raw parent identity stays
     * connected. No JS callback can run during this synchronous kernel call. */
    lxb_dom_node_t *parent = boundary ? boundary->parent : NULL;
    if (boundary) boundary->parent = NULL;
    lxb_status_t status;
    if (doc->selector_guard || doc->selector_custom) {
        int matched = doc->selector_guard ? gd_selector_guard_match(doc, node) : gd_selector_match(doc, node, plan);
        status = matched ? gd_collect(node, 0, doc) : doc->error_code ? LXB_STATUS_ERROR : LXB_STATUS_OK;
    } else status = lxb_selectors_match_node(doc->selectors, node, plan, gd_collect, doc);
    if (boundary) boundary->parent = parent;
    return status;
}

static lxb_status_t gd_find_compatibility(gd_document *doc, lxb_dom_node_t *root, lxb_css_selector_list_t *plan, int cross_fragments) {
    /* Cheerio queries start at element children. Multiple scoped roots can
     * authorize different sides of a fragment during the same preorder walk. */
    for (lxb_dom_node_t *start = root->first_child; start; start = start->next) {
        if (start->type != LXB_DOM_NODE_TYPE_ELEMENT) continue;
        lxb_dom_node_t *node = start;
        lxb_dom_node_t *boundary = gd_fragment_boundary(start->parent);
        for (;;) {
            if (node->type == LXB_DOM_NODE_TYPE_DOCUMENT_FRAGMENT) boundary = node;
            if (node->type == LXB_DOM_NODE_TYPE_ELEMENT) {
                lxb_status_t status = gd_match_template(doc, node, boundary, plan);
                if (status != LXB_STATUS_OK) return status;
            }
            if (node->first_child && (cross_fragments || node->type != LXB_DOM_NODE_TYPE_DOCUMENT_FRAGMENT)) { node = node->first_child; continue; }
            while (node != start && !node->next) {
                if (node == boundary) boundary = gd_fragment_boundary(node->parent);
                node = node->parent;
            }
            if (node == start) break;
            if (node == boundary) boundary = gd_fragment_boundary(node->parent);
            node = node->next;
        }
    }
    return LXB_STATUS_OK;
}

static lxb_status_t gd_find_tag(gd_document *doc, lxb_dom_node_t *root, lxb_tag_id_t tag, int cross_fragments) {
    /* A single tag has no ancestor conditions. Keep the same scope and preorder
     * rules, without fragment-parent changes or a general matcher per node. */
    for (lxb_dom_node_t *start = root->first_child; start; start = start->next) {
        if (start->type != LXB_DOM_NODE_TYPE_ELEMENT) continue;
        lxb_dom_node_t *node = start;
        for (;;) {
            if (node->type == LXB_DOM_NODE_TYPE_ELEMENT) {
                GD_PROFILE_ADD(GP_GUARD_NODES, 1);
                if (node->local_name == tag && gd_selector_tag_case(doc, node)) {
                    GD_PROFILE_ADD(GP_GUARD_CANDIDATES, 1);
                    lxb_status_t status = gd_collect(node, 0, doc);
                    if (status != LXB_STATUS_OK) return status;
                }
            }
            if (node->first_child && (cross_fragments || node->type != LXB_DOM_NODE_TYPE_DOCUMENT_FRAGMENT)) { node = node->first_child; continue; }
            while (node != start && !node->next) node = node->parent;
            if (node == start) break;
            node = node->next;
        }
    }
    return LXB_STATUS_OK;
}

static lxb_status_t gd_mark_match(lxb_dom_node_t *node, lxb_css_selector_specificity_t specificity, void *context) {
    (void) specificity;
    gd_document *doc = context;
    uint32_t id = gd_id(doc, node);
    if (!id) return LXB_STATUS_ERROR_MEMORY_ALLOCATION;
    if (doc->nodes[id].mark != doc->mark) {
        doc->nodes[id].mark = doc->mark;
        doc->nodes[id].order = 1;
    }
    return LXB_STATUS_OK;
}

static lxb_status_t gd_find_fragment(gd_document *doc, lxb_dom_node_t *root, lxb_css_selector_list_t *plan, lxb_selectors_cb_f collect) {
    lxb_dom_node_t *boundary = gd_fragment_boundary(root);
    lxb_dom_node_t *parent = boundary ? boundary->parent : NULL;
    if (boundary) boundary->parent = NULL;
    lxb_status_t status = lxb_selectors_find(doc->selectors, root, plan, collect, doc);
    if (boundary) boundary->parent = parent;
    return status;
}

static lxb_status_t gd_find_templates(gd_document *doc, lxb_dom_node_t *root, lxb_css_selector_list_t *plan) {
    // Keep Lexbor's evaluator alive for each ordinary subtree. It skips fragment
    // subtrees; visit those separately, then emit marked matches in one preorder
    // walk. No sorting, temporary node arrays, or per-element evaluator restart.
    lxb_status_t status = gd_find_fragment(doc, root, plan, gd_mark_match);
    if (status != LXB_STATUS_OK) return status;
    for (lxb_dom_node_t *start = root->first_child; start; start = start->next) {
        if (start->type != LXB_DOM_NODE_TYPE_ELEMENT) continue;
        lxb_dom_node_t *node = start;
        for (;;) {
            if (node->type == LXB_DOM_NODE_TYPE_DOCUMENT_FRAGMENT) {
                status = gd_find_fragment(doc, node, plan, gd_mark_match);
                if (status != LXB_STATUS_OK) return status;
            }
            uint32_t id = (uint32_t) (uintptr_t) node->user;
            if (id && doc->nodes[id].mark == doc->mark && doc->nodes[id].order) {
                if (!gd_reserve((void **) &doc->results, &doc->result_capacity, doc->result_count + 1, sizeof(uint32_t))) return LXB_STATUS_ERROR_MEMORY_ALLOCATION;
                doc->results[doc->result_count++] = id;
                doc->nodes[id].order = 0;
            }
            if (node->first_child) { node = node->first_child; continue; }
            while (node != start && !node->next) node = node->parent;
            if (node == start) break;
            node = node->next;
        }
    }
    return LXB_STATUS_OK;
}

static void gd_plans_clean(gd_document *doc) {
    /* Plans never escape a synchronous query; selections hold only node IDs.
     * Reset the whole bounded cache so keys and ASTs can share one arena. */
    doc->plan_count = 0;
    doc->selector_guard = NULL;
    lxb_css_parser_erase(doc->css);
    lxb_css_selectors_clean(doc->css->selectors);
}

static int gd_selector_depth_ok(const unsigned char *text, size_t length) {
    /* Lexbor may recursively destroy nested functions after a parse error.
     * Bound syntax before entering it, independently of the matcher guard.
     * Cached plans and short inputs need no scan. This is a lexical bound, not
     * validation: mismatched closers must not hide still-open outer blocks. */
    enum { LIMIT = 512 };
    if (length <= LIMIT) return 1;
    unsigned char closing[LIMIT], quote = 0;
    size_t depth = 0;
    for (size_t i = 0; i < length; i++) {
        unsigned char ch = text[i];
        if (ch == '\\') {
            if (i + 1 < length) {
                i++;
                if (text[i] == '\r' && i + 1 < length && text[i + 1] == '\n') i++;
            }
            continue;
        }
        if (quote) {
            if (ch == quote || ch == '\n' || ch == '\r' || ch == '\f') quote = 0;
            continue;
        }
        if (ch == '"' || ch == '\'') { quote = ch; continue; }
        if (ch == '/' && i + 1 < length && text[i + 1] == '*') {
            i += 2;
            while (i + 1 < length && !(text[i] == '*' && text[i + 1] == '/')) i++;
            if (i + 1 == length) break;
            i++;
            continue;
        }
        if (ch == '(' || ch == '[' || ch == '{') {
            if (depth == LIMIT) return 0;
            closing[depth++] = ch == '(' ? ')' : ch == '[' ? ']' : '}';
        } else if (depth && ch == closing[depth - 1]) depth--;
    }
    return 1;
}

static lxb_css_selector_list_t *gd_plan_get(gd_document *doc) {
    GD_PROFILE_SCOPE(GP_PLAN);
    for (size_t i = 0; i < doc->plan_count; i++) {
        gd_plan *plan = &doc->plans[i];
        if (plan->length == doc->input.length &&
            memcmp(plan->key, doc->input.data, plan->length) == 0) { GD_PROFILE_ADD(GP_PLAN_HITS, 1); doc->selector_flags = plan->flags; doc->selector_guard = plan->guard; return plan->list; }
    }
    GD_PROFILE_ADD(GP_PLAN_MISSES, 1);
    if (!gd_selector_depth_ok(doc->input.data, doc->input.length)) {
        gd_set_error(doc, "ERR_GROVEDOM_UNSUPPORTED", "CSS selector nesting exceeds 512");
        return NULL;
    }
    if (!doc->css) {
        lxb_css_parser_t *css = lxb_css_parser_create();
        lxb_selectors_t *selectors = lxb_selectors_create();
        if (!css || !selectors || lxb_css_parser_init(css, NULL) != LXB_STATUS_OK ||
            lxb_selectors_init(selectors) != LXB_STATUS_OK) {
            lxb_css_parser_destroy(css, true);
            lxb_selectors_destroy(selectors, true);
            goto memory_error;
        }
        lxb_selectors_opt_set(selectors, LXB_SELECTORS_OPT_MATCH_FIRST);
        doc->css = css; doc->selectors = selectors;
    }
    if (doc->plan_count == PLAN_COUNT) gd_plans_clean(doc);
    if (!doc->css->memory) {
        doc->css->memory = lxb_css_memory_create();
        if (lxb_css_memory_init(doc->css->memory, 256) != LXB_STATUS_OK) {
            doc->css->memory = lxb_css_memory_destroy(doc->css->memory, true);
            goto memory_error;
        }
    }
    if (!doc->css->selectors && lxb_css_parser_selectors_init(doc->css) != LXB_STATUS_OK) goto memory_error;
    lxb_css_log_clean(doc->css->log);
    lxb_css_selector_list_t *list = lxb_css_selectors_parse(doc->css, doc->input.data, doc->input.length);
    int valid = list && doc->css->status == LXB_STATUS_OK && lxb_css_log_length(doc->css->log) == 0;
    if (!valid) {
        gd_plans_clean(doc);
        gd_set_error(doc, "ERR_GROVEDOM_SELECTOR", "Invalid or unsupported CSS selector");
        return NULL;
    }
    if (doc->xml && !gd_xml_plan(doc, list)) {
        gd_plans_clean(doc);
        if (!doc->error_code) gd_set_error(doc, "ERR_GROVEDOM_SELECTOR", "Unsupported XML selector");
        return NULL;
    }
    char *key = lexbor_mraw_alloc(doc->css->memory->mraw, doc->input.length + 1);
    if (!key) { gd_plans_clean(doc); goto memory_error; }
    memcpy(key, doc->input.data, doc->input.length + 1);
    gd_plan *plan = &doc->plans[doc->plan_count++];
    doc->selector_flags = gd_selector_flags(doc, list);
    doc->selector_guard = gd_selector_guard_create(doc, list);
    if (doc->error_code) { gd_plans_clean(doc); return NULL; }
    *plan = (gd_plan) { key, doc->input.length, list, doc->selector_flags, doc->selector_guard };
    return list;
memory_error:
    gd_set_error(doc, "ERR_GROVEDOM_MEMORY", "Selector allocation failed");
    return NULL;
}

int gd_query_scoped(gd_document *doc, const uint32_t *ids, size_t count) {
    /* Cheerio bounds ordinary find ancestry when every context has an element
     * parent. Root sibling/position tests still inspect the original tree. */
    if (!count) return 0;
    for (size_t i = 0; i < count; i++) {
        lxb_dom_node_t *root = doc->nodes[ids[i]].node;
        if (root->type != LXB_DOM_NODE_TYPE_ELEMENT || !root->parent || root->parent->type != LXB_DOM_NODE_TYPE_ELEMENT) return 0;
    }
    return 1;
}

const gd_result *gk_query(gd_document *doc, const uint32_t *ids, size_t count, int match) {
    GD_PROFILE_SCOPE(GP_QUERY);
    if (!gd_begin(doc)) return NULL;
    if (!gd_valid_ids(doc, ids, count)) return gd_failed();
    int scoped = !match && gd_query_scoped(doc, ids, count);
    int template_scopes = doc->templates && scoped && count > 1;
    doc->selector_context = (gd_selector_context) {0};
    lxb_css_selector_list_t *plan = NULL;
    lxb_tag_id_t simple_tag = 0;
    int possible;
    if (!template_scopes && gd_selector_plain_tag(doc->input.data, doc->input.length)) {
        if (doc->xml) {
            if (!gd_xml_tag_id(doc, doc->input.data, doc->input.length, &simple_tag)) return gd_failed();
        } else simple_tag = lxb_tag_id_by_name(doc->html->dom_document.tags, doc->input.data, doc->input.length);
        possible = simple_tag != 0;
    } else {
        plan = gd_plan_get(doc);
        if (!plan) return gd_failed();
        doc->selector_custom = (doc->selector_flags & GD_SELECTOR_CUSTOM) || (doc->templates && (doc->selector_flags & GD_SELECTOR_TEMPLATE)) ||
            (scoped && (doc->selector_flags & GD_SELECTOR_ANCESTRY)) || template_scopes;
        if (doc->selector_custom) doc->selector_guard = NULL;
        possible = gd_selector_guard_prepare(doc, !match && count == 1 && ids[0] == 1);
        if (doc->error_code) return gd_failed();
        simple_tag = gd_selector_simple_tag(doc);
    }
    gd_results_reset(doc);
    if (!possible) return gd_result_set(doc, match == GD_QUERY_ANY ? GD_NUMBER : GD_IDS, doc->results, 0, 0);
    /* Scoped template roots share one preorder traversal, but the custom
     * matcher still requires an authorizing context inside each fragment.
     * Unscoped queries traverse fragments without that ancestry restriction. */
    int cross_fragments = doc->templates && !match && (!scoped || template_scopes);
    if (scoped) doc->selector_context = count == 1 ?
        (gd_selector_context) { .node = doc->nodes[ids[0]].node } : (gd_selector_context) { .ids = ids, .count = count };
    int indexed_roots = !match && count > 1 && !doc->templates && count <= UINT32_MAX;
    if (indexed_roots) {
        /* Reverse assignment keeps the first occurrence of duplicate roots.
         * Ordinary queries never otherwise use order, and no user callback or
         * tree edit can run during a synchronous kernel query. */
        for (size_t i = count; i-- > 0;) doc->nodes[ids[i]].order = (uint32_t) i;
    }
    for (size_t i = 0; i < count; i++) {
        // Search a containing context once even when a descendant appears
        // earlier. Disjoint contexts still retain caller order, as in Cheerio.
        if (!match && count > 1 && (indexed_roots
            ? gd_indexed_covered_root(doc, ids, count, i, 1)
            : gd_covered_root(doc, ids, count, i, cross_fragments))) continue;
        lxb_dom_node_t *node = doc->nodes[ids[i]].node;
        if (match && node->type != LXB_DOM_NODE_TYPE_ELEMENT) continue;
        // Filtering a snapshot preserves duplicate entries and their positions.
        if (match) doc->nodes[ids[i]].mark = 0;
        /* Cheerio does not infer selector quirks mode from a missing doctype.
         * Preserve the parser's mode for later fragment construction. */
        lxb_dom_document_cmode_t mode = doc->html->dom_document.compat_mode;
        doc->html->dom_document.compat_mode = LXB_DOM_DOCUMENT_CMODE_NO_QUIRKS;
        lxb_status_t status;
        if (simple_tag && match) {
            GD_PROFILE_ADD(GP_GUARD_NODES, 1);
            status = LXB_STATUS_OK;
            if (node->local_name == simple_tag && gd_selector_tag_case(doc, node)) {
                GD_PROFILE_ADD(GP_GUARD_CANDIDATES, 1);
                if (match == GD_QUERY_ANY) doc->result_count = 1;
                else status = gd_collect(node, 0, doc);
            }
        }
        else if (simple_tag) status = gd_find_tag(doc, node, simple_tag, cross_fragments);
        else if (match) status = (doc->templates || doc->selector_custom || doc->selector_guard) ? gd_match_template(doc, node, gd_fragment_boundary(node->parent), plan) : lxb_selectors_match_node(doc->selectors, node, plan, gd_collect, doc);
        else if (doc->selector_custom || doc->selector_guard) status = gd_find_compatibility(doc, node, plan, cross_fragments);
        else if (doc->templates) status = cross_fragments ? gd_find_templates(doc, node, plan) : gd_find_fragment(doc, node, plan, gd_collect);
        else status = lxb_selectors_find(doc->selectors, node, plan, gd_collect, doc);
        doc->html->dom_document.compat_mode = mode;
        if (status != LXB_STATUS_OK || doc->error_code) {
            doc->selector_context = (gd_selector_context) {0};
            if (!doc->error_code) gd_set_error(doc, "ERR_GROVEDOM_SELECTOR", "Selector execution failed"); return gd_failed();
        }
        if (match == GD_QUERY_ANY && doc->result_count) break;
    }
    doc->selector_context = (gd_selector_context) {0};
    if (match == GD_QUERY_ANY) return gd_result_set(doc, GD_NUMBER, NULL, 0, doc->result_count != 0);
    return gd_result_set(doc, GD_IDS, doc->results, doc->result_count, 0);
}

static lxb_status_t gd_until_found(lxb_dom_node_t *node, lxb_css_selector_specificity_t specificity, void *context) {
    (void) node; (void) specificity;
    *(int *) context = 1;
    return LXB_STATUS_OK;
}

static lxb_status_t gd_until_match(gd_document *doc, lxb_dom_node_t *node,
    lxb_css_selector_list_t *plan, lxb_tag_id_t tag, int *matched) {
    if (tag) {
        *matched = node->local_name == tag && gd_selector_tag_case(doc, node);
        return LXB_STATUS_OK;
    }
    /* Match the same singleton as is(), without exposing a stop node merely
     * to answer a predicate. Restore both boundaries on every error path. */
    lxb_dom_node_t *boundary = doc->templates || doc->selector_custom || doc->selector_guard ? gd_fragment_boundary(node->parent) : NULL;
    lxb_dom_node_t *parent = boundary ? boundary->parent : NULL;
    lxb_dom_document_cmode_t mode = doc->html->dom_document.compat_mode;
    if (boundary) boundary->parent = NULL;
    doc->html->dom_document.compat_mode = LXB_DOM_DOCUMENT_CMODE_NO_QUIRKS;
    lxb_status_t status = LXB_STATUS_OK;
    if (doc->selector_guard) *matched = gd_selector_guard_match(doc, node);
    else if (doc->selector_custom) *matched = gd_selector_match(doc, node, plan);
    else status = lxb_selectors_match_node(doc->selectors, node, plan, gd_until_found, matched);
    doc->html->dom_document.compat_mode = mode;
    if (boundary) boundary->parent = parent;
    return status;
}

/* Node inputs use raw parent links, including template fragments and documents.
 * Only existing handles can be in either input. Don't expose intermediate nodes
 * just to mark a path: doing so would retain otherwise disposable subtrees. */
__attribute__((noinline)) static const gd_result *gd_filter_containment(gd_document *doc,
    const uint32_t *ids, size_t count, const uint32_t *other, size_t other_count, uint32_t axis) {
    if (axis == GD_HAS_COMPOUND) {
        /* A simple compound is independent of the query root, except that
         * template fragments can have different visibility for each root. */
        if (doc->templates) {
            if (!count) return gd_result_set(doc, GD_IDS, doc->results, 0, 0);
            if (!gd_reserve((void **) &doc->output.data, &doc->output.capacity, count, sizeof(unsigned char))) {
                gd_set_error(doc, "ERR_GROVEDOM_MEMORY", "Containment allocation failed");
                return gd_failed();
            }
            memset(doc->output.data, 0, count);
            for (size_t i = 0; i < count; i++) {
                const gd_result *matches = gk_query(doc, &ids[i], 1, GD_QUERY_FIND);
                if (!matches) { doc->output.length = 0; return gd_failed(); }
                doc->output.data[i] = matches->length != 0;
            }
            /* Each nested query ends its allocation scope. Re-enter before
             * growing results so a cold results buffer is tracked correctly. */
            if (!gd_begin(doc)) { doc->output.length = 0; return NULL; }
            gd_results_reset(doc);
            for (size_t i = 0; i < count; i++) if (doc->output.data[i]) {
                if (!gd_reserve((void **) &doc->results, &doc->result_capacity, doc->result_count + 1, sizeof(uint32_t))) {
                    doc->output.length = 0;
                    gd_set_error(doc, "ERR_GROVEDOM_MEMORY", "Containment allocation failed");
                    return gd_failed();
                }
                doc->results[doc->result_count++] = ids[i];
            }
            doc->output.length = 0;
            return gd_result_set(doc, GD_IDS, doc->results, doc->result_count, 0);
        }
        const gd_result *matches = gk_query(doc, ids, count, GD_QUERY_FIND);
        if (!matches || !matches->length) return matches;
        /* gk_query ends the allocation scope. Consume all of its result IDs
         * before reusing the same storage for the matching roots below. */
        if (!gd_begin(doc)) return NULL;
        other = matches->data;
        other_count = matches->length;
        axis = GD_HAS_NODES;
    }
    gd_results_reset(doc);
    if (axis == GD_HAS_NODES) {
        /* Index the distinct roots so that even a deep walk can stop at the
         * last required ancestor. The output still includes every occurrence. */
        size_t pending = 0;
        for (size_t i = 0; i < count; i++) {
            gd_node *root = &doc->nodes[ids[i]];
            if (!gd_query_root_member(doc, ids, i, root->node)) pending++;
            root->order = (uint32_t) i;
        }
        for (size_t i = 0; pending && i < other_count; i++) {
            for (lxb_dom_node_t *parent = doc->nodes[other[i]].node->parent; parent; parent = parent->parent) {
                uint32_t id = (uint32_t) (uintptr_t) parent->user;
                if (!id) continue;
                if (doc->nodes[id].mark == doc->mark) break;
                doc->nodes[id].mark = doc->mark;
                if (gd_query_root_member(doc, ids, count, parent) && --pending == 0) break;
            }
        }
    } else {
        for (size_t i = 0; i < other_count; i++) doc->nodes[other[i]].mark = doc->mark;
    }
    for (size_t i = 0; i < count; i++) {
        if (axis == GD_FIND_NODES) {
            lxb_dom_node_t *parent = doc->nodes[ids[i]].node->parent;
            for (; parent; parent = parent->parent) {
                uint32_t id = (uint32_t) (uintptr_t) parent->user;
                if (id && doc->nodes[id].mark == doc->mark) break;
            }
            if (!parent) continue;
        } else if (doc->nodes[ids[i]].mark != doc->mark) continue;
        if (!gd_reserve((void **) &doc->results, &doc->result_capacity, doc->result_count + 1, sizeof(uint32_t))) {
            gd_set_error(doc, "ERR_GROVEDOM_MEMORY", "Containment allocation failed");
            return gd_failed();
        }
        doc->results[doc->result_count++] = ids[i];
    }
    return gd_result_set(doc, GD_IDS, doc->results, doc->result_count, 0);
}

const gd_result *gk_until(gd_document *doc, const uint32_t *ids, size_t count, uint32_t axis,
    const uint32_t *stops, size_t stop_count) {
    GD_PROFILE_SCOPE(GP_TRAVERSE);
    if (!gd_begin(doc)) return NULL;
    if (!gd_valid_ids(doc, ids, count) || !gd_valid_ids(doc, stops, stop_count)) return gd_failed();
    if (axis == GD_FIND_NODES || axis == GD_HAS_NODES || axis == GD_HAS_COMPOUND)
        return gd_filter_containment(doc, ids, count, stops, stop_count, axis);
    int duplicates = (axis & 256) != 0;
    axis &= ~256u;
    if (axis != 6 && axis != 7 && axis != 9 && axis != 10) {
        gd_set_error(doc, "ERR_GROVEDOM_ARGUMENT", "Invalid until axis"); return gd_failed();
    }
    doc->selector_context = (gd_selector_context) {0};
    gd_results_reset(doc);
    for (size_t i = 0; i < stop_count; i++) doc->nodes[stops[i]].order = (uint32_t) i;
    lxb_css_selector_list_t *plan = NULL;
    lxb_tag_id_t tag = 0;
    int ready = !doc->input.length, possible = 0;
    for (size_t i = 0; i < count; i++) {
        lxb_dom_node_t *origin = doc->nodes[ids[i]].node;
        lxb_dom_node_t *node = axis == 10 ? origin : axis == 9 ? origin->parent : axis == 7 ? origin->prev : origin->next;
        for (; node; node = axis >= 9 ? node->parent : axis == 7 ? node->prev : node->next) {
            if (axis == 10 && (node->type == LXB_DOM_NODE_TYPE_DOCUMENT || node->type == LXB_DOM_NODE_TYPE_DOCUMENT_FRAGMENT)) break;
            if (axis != 10 && node->type != LXB_DOM_NODE_TYPE_ELEMENT) {
                if (axis == 9) break;
                continue;
            }
            uint32_t id = (uint32_t) (uintptr_t) node->user;
            if (id && stop_count && doc->nodes[id].order < stop_count && stops[doc->nodes[id].order] == id) break;
            /* The remainder of an already collected path has the same static
             * stop condition. Filters needing occurrences disable this exit. */
            if (!duplicates && id && doc->nodes[id].mark == doc->mark) break;
            if (!ready) {
                /* Empty traversals never evaluate their stop selector. */
                if (gd_selector_plain_tag(doc->input.data, doc->input.length)) {
                    if (doc->xml) {
                        if (!gd_xml_tag_id(doc, doc->input.data, doc->input.length, &tag)) return gd_failed();
                    } else tag = lxb_tag_id_by_name(doc->html->dom_document.tags, doc->input.data, doc->input.length);
                    possible = tag != 0;
                } else {
                    plan = gd_plan_get(doc);
                    if (!plan) return gd_failed();
                    doc->selector_custom = (doc->selector_flags & GD_SELECTOR_CUSTOM) ||
                        (doc->templates && (doc->selector_flags & GD_SELECTOR_TEMPLATE));
                    if (doc->selector_custom) doc->selector_guard = NULL;
                    possible = gd_selector_guard_prepare(doc, 0);
                    if (doc->error_code) return gd_failed();
                    tag = gd_selector_simple_tag(doc);
                }
                ready = 1;
            }
            /* closest still validates its selector on a text/comment origin,
             * then walks to its element parent. Documents/fragments stop above. */
            if (node->type != LXB_DOM_NODE_TYPE_ELEMENT) continue;
            int matched = 0;
            if (possible && (gd_until_match(doc, node, plan, tag, &matched) != LXB_STATUS_OK || doc->error_code)) {
                if (!doc->error_code) gd_set_error(doc, "ERR_GROVEDOM_SELECTOR", "Until selector execution failed");
                return gd_failed();
            }
            if (axis == 10 && !matched) continue;
            if (axis != 10 && matched) break;
            if (duplicates && id) doc->nodes[id].mark = 0;
            if (gd_collect(node, 0, doc) != LXB_STATUS_OK) {
                gd_set_error(doc, "ERR_GROVEDOM_MEMORY", "Until traversal allocation failed"); return gd_failed();
            }
            if (axis == 10) break;
        }
    }
    return gd_result_set(doc, GD_IDS, doc->results, doc->result_count, 0);
}
