#ifndef GROVEDOM_NODES_H
#define GROVEDOM_NODES_H
#include "document.h"

int gd_valid_ids(gd_document *doc, const uint32_t *ids, size_t count);
uint32_t gd_id(gd_document *doc, lxb_dom_node_t *node);
void gd_results_reset(gd_document *doc);
lxb_status_t gd_collect(lxb_dom_node_t *node, lxb_css_selector_specificity_t specificity, void *context);
void gd_destroy_subtree(gd_document *doc, lxb_dom_node_t *root);
void gd_clear_children(gd_document *doc, lxb_dom_node_t *node);
/* HTML parsing, including detached fragments, visits every element once.
 * Renaming can add names. Removal and cloning need no work because only a
 * missing bit rules out a tag. Dynamic tag IDs are outside the bitset. */
static inline void gd_note_tag(gd_document *doc, lxb_tag_id_t tag) {
    if (tag < LXB_TAG__LAST_ENTRY) doc->seen_tags[tag >> 5] |= 1u << (tag & 31);
}
static inline bool gd_tag_possible(const gd_document *doc, lxb_tag_id_t tag) {
    return tag >= LXB_TAG__LAST_ENTRY || (doc->seen_tags[tag >> 5] & (1u << (tag & 31)));
}
int gd_template(lxb_dom_node_t *node);
int gd_templates(gd_document *doc, lxb_dom_node_t *root);
#endif
