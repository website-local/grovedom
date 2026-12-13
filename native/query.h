#ifndef GROVEDOM_QUERY_H
#define GROVEDOM_QUERY_H
#include "kernel.h"

enum { GD_QUERY_FIND, GD_QUERY_FILTER, GD_QUERY_ANY };
/* Selector input is supplied through gk_input. ANY returns a numeric boolean;
 * FIND/FILTER return snapshot IDs. Bindings share this private contract. */
const gd_result *gk_query(gd_document *doc, const uint32_t *ids, size_t count, int match);
enum { GD_FIND_NODES = 11, GD_HAS_NODES = 12, GD_HAS_COMPOUND = 13 };
/* On until axes a selector match stops the walk and is excluded. On axis 10
 * (closest), start at the origin and return the first matching element instead.
 * Stop IDs are exclusive. Bit 256 preserves duplicate visits for a subsequent
 * facade filter. FIND_NODES and HAS_NODES instead filter ids by strict
 * containment against stops, keeping input order and duplicates. HAS_COMPOUND
 * returns roots with matching descendants for a simple compound selector. */
const gd_result *gk_until(gd_document *doc, const uint32_t *ids, size_t count, uint32_t axis,
    const uint32_t *stops, size_t stop_count);
int gd_query_scoped(gd_document *doc, const uint32_t *ids, size_t count);
/* Order a marked subset of find results without assigning additional IDs.
 * The caller validates roots and supplies scratch for at least limit IDs. */
size_t gd_query_order(gd_document *doc, const uint32_t *ids, size_t count, uint32_t *output, size_t limit);
#endif
