#include "internal.h"

void gd_attribute_selector_case(lxb_css_selector_t *selector) {
    if (selector->u.attribute.modifier != LXB_CSS_SELECTOR_MODIFIER_UNSET) return;
    /* css-select uses the document's HTML mode, including foreign elements.
     * Resolve once per cached plan; Lexbor otherwise checks each node's namespace. */
    static const char names[] = "accept|accept-charset|align|alink|axis|bgcolor|charset|checked|clear|codetype|color|compact|declare|defer|dir|direction|disabled|enctype|face|frame|hreflang|http-equiv|lang|language|link|media|method|multiple|nohref|noresize|noshade|nowrap|readonly|rel|rev|rules|scope|scrolling|selected|shape|target|text|type|valign|valuetype|vlink";
    for (const char *start = names; *start;) {
        const char *end = strchr(start, '|');
        size_t length = end ? (size_t) (end - start) : strlen(start);
        if (length == selector->name.length && memcmp(start, selector->name.data, length) == 0) {
            selector->u.attribute.modifier = LXB_CSS_SELECTOR_MODIFIER_I;
            return;
        }
        start += length + (end != NULL);
    }
}

/* parse5's Cheerio adapter exposes adjusted foreign attributes by local name,
 * while keeping namespace/prefix metadata for serialization. XML keeps qualified
 * names. Namespace metadata also survives delete/reinsert of an attribute. */
struct gd_attribute_history {
    struct gd_attribute_history *next;
    lxb_dom_node_t *owner;
    const lxb_char_t *name;
    size_t length;
    lxb_dom_attr_id_t qualified;
    lxb_ns_id_t ns;
    lxb_ns_prefix_id_t prefix;
};

static int adjusted_namespace(lxb_dom_attr_t *attr) {
    return attr->node.ns == LXB_NS_XML || attr->node.ns == LXB_NS_XMLNS || attr->node.ns == LXB_NS_XLINK;
}

const lxb_char_t *gd_attribute_name(gd_document *doc, lxb_dom_attr_t *attr, size_t *length) {
    if (!doc->xml && adjusted_namespace(attr))
        return lxb_dom_attr_local_name(attr, length);
    return lxb_dom_attr_qualified_name(attr, length);
}

lxb_status_t gd_attribute_set_name(lxb_dom_attr_t *attr, const lxb_char_t *name, size_t length) {
#ifdef __wasm__
    /* Keep one slot for even byte lengths and one for odd lengths. Verify
     * the exact spelling on a hit. The document's intern table owns the
     * entries, so they outlive the input and individual nodes. */
    const lxb_dom_attr_data_t **slot = &gd_active->html_attr_names[length & 1];
    const lxb_dom_attr_data_t *cached = *slot;
    if (cached && cached->entry.length == length &&
        memcmp(lexbor_hash_entry_str(&cached->entry), name, length) == 0) {
        attr->node.local_name = cached->attr_id;
        attr->qualified_name = cached->attr_id;
        return LXB_STATUS_OK;
    }
#endif
    lexbor_hash_t *names = attr->node.owner_document->attrs;
    const lxb_dom_attr_data_t *data = lxb_dom_attr_data_by_qualified_name(names, name, length);
    if (!data) {
        lxb_dom_attr_data_t *added = lexbor_hash_insert(names, lexbor_hash_insert_raw, name, length);
        if (!added) return LXB_STATUS_ERROR_MEMORY_ALLOCATION;
        added->attr_id = (uintptr_t) added;
        data = added;
    }
#ifdef __wasm__
    *slot = data;
#endif
    /* Cheerio mutations preserve exact keys. Keep static lowercase IDs for
     * id/class hooks; differently spelled keys get their own interned ID.
     * Both serializers can then use the stored local name without extra work. */
    attr->node.local_name = data->attr_id;
    attr->qualified_name = data->attr_id;
    return LXB_STATUS_OK;
}

lxb_dom_attr_t *gd_attribute(gd_document *doc, lxb_dom_node_t *node, const lxb_char_t *name, size_t length) {
    if (node->type != LXB_DOM_NODE_TYPE_ELEMENT) return NULL;
    for (lxb_dom_attr_t *attr = lxb_dom_interface_element(node)->first_attr; attr; attr = attr->next) {
        size_t nlen;
        const lxb_char_t *key = gd_attribute_name(doc, attr, &nlen);
        if (nlen == length && memcmp(key, name, length) == 0) return attr;
    }
    return NULL;
}

lxb_status_t gd_attribute_remove(gd_document *doc, lxb_dom_node_t *node, lxb_dom_attr_t *attr) {
    if (!doc->xml && adjusted_namespace(attr)) {
        size_t length;
        const lxb_char_t *name = gd_attribute_name(doc, attr, &length);
        gd_attribute_history *entry = doc->attribute_history;
        while (entry && !(entry->owner == node && entry->length == length && memcmp(entry->name, name, length) == 0)) entry = entry->next;
        if (!entry) {
            entry = lexbor_mraw_alloc(doc->html->dom_document.text, sizeof(*entry));
            if (!entry) return LXB_STATUS_ERROR_MEMORY_ALLOCATION;
            entry->next = doc->attribute_history; doc->attribute_history = entry;
        }
        entry->owner = node; entry->name = name; entry->length = length;
        entry->qualified = attr->qualified_name; entry->ns = attr->node.ns; entry->prefix = attr->node.prefix;
    }
    lxb_dom_element_attr_remove(lxb_dom_interface_element(node), attr);
    lxb_dom_attr_interface_destroy(attr);
    return LXB_STATUS_OK;
}

void gd_attribute_restore(gd_document *doc, lxb_dom_node_t *node, lxb_dom_attr_t *attr) {
    if (!doc->attribute_history) return;
    size_t length;
    const lxb_char_t *name = lxb_dom_attr_qualified_name(attr, &length);
    for (gd_attribute_history *entry = doc->attribute_history; entry; entry = entry->next) {
        if (entry->owner == node && entry->length == length && memcmp(entry->name, name, length) == 0) {
            attr->qualified_name = entry->qualified;
            attr->node.ns = entry->ns; attr->node.prefix = entry->prefix;
            return;
        }
    }
}

void gd_attributes_normalize(gd_document *doc, lxb_dom_node_t *node) {
    if (node->type != LXB_DOM_NODE_TYPE_ELEMENT || node->ns == LXB_NS_HTML) return;
    lxb_dom_element_t *element = lxb_dom_interface_element(node);
    lxb_dom_attr_t *namespaced = element->first_attr;
    while (namespaced && !adjusted_namespace(namespaced)) namespaced = namespaced->next;
    if (!namespaced) return;
    /* Local-name collisions retain the first property's order and the last
     * attribute's value/namespace, matching Cheerio's parse5 tree adapter. */
    for (lxb_dom_attr_t *first = element->first_attr; first; first = first->next) {
        size_t length;
        const lxb_char_t *name = gd_attribute_name(doc, first, &length);
        for (lxb_dom_attr_t *other = first->next, *next; other; other = next) {
            next = other->next;
            size_t olen;
            const lxb_char_t *oname = gd_attribute_name(doc, other, &olen);
            if (length != olen || memcmp(name, oname, length)) continue;
            lexbor_str_t *value = first->value; first->value = other->value; other->value = value;
            first->node.local_name = other->node.local_name;
            first->node.ns = other->node.ns; first->node.prefix = other->node.prefix;
            first->qualified_name = other->qualified_name; first->upper_name = other->upper_name;
            lxb_dom_element_attr_remove(element, other);
            lxb_dom_attr_interface_destroy(other);
        }
    }
}

int gd_attributes_clone(gd_document *doc, lxb_dom_node_t *source, lxb_dom_node_t *clone) {
    /* Key history by node pointer. Assigning an ID just to copy metadata
     * would keep an otherwise unobserved detached clone alive until disposal. */
    for (gd_attribute_history *entry = doc->attribute_history; entry; entry = entry->next) {
        if (entry->owner != source) continue;
        gd_attribute_history *copy = lexbor_mraw_alloc(doc->html->dom_document.text, sizeof(*copy));
        if (!copy) return 0;
        *copy = *entry; copy->owner = clone;
        copy->next = doc->attribute_history; doc->attribute_history = copy;
    }
    return 1;
}

void gd_attributes_move(gd_document *doc, lxb_dom_node_t *source, lxb_dom_node_t *replacement) {
    for (gd_attribute_history *entry = doc->attribute_history; entry; entry = entry->next)
        if (entry->owner == source) entry->owner = replacement;
}

void gd_attributes_forget(gd_document *doc, lxb_dom_node_t *node) {
    gd_attribute_history **link = &doc->attribute_history;
    while (*link) {
        gd_attribute_history *entry = *link;
        if (entry->owner != node) { link = &entry->next; continue; }
        *link = entry->next;
        lexbor_mraw_free(doc->html->dom_document.text, entry);
    }
}
