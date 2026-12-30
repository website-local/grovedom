# Changelog

## 0.1.5 (unreleased)

- Avoid revisiting shared paths in unfiltered `parents()`, `nextAll()`,
  `prevAll()` and `siblings()`. Order dense unions such as `odds.add(evens)`
  with a bounded sibling or tree walk. Fall back to the general sort when
  the walk cannot collect every result within its limit.
- Check HTML attribute presence during tag searches such as `find('a[href]')`.
  Each search resolves the names once across all roots and sees edits made
  since the previous search. XML and attribute value comparisons keep their
  existing behavior.
- Reduce work in `attr(name, callback)` on mixed selections and in buffered
  Wasm writes. Callbacks keep the original positions and observe changes
  made by earlier callbacks.
- Share live attribute proxy methods across nodes. Inherited properties no
  longer supply node attributes, override text edits, redirect selectors or
  let disposal clear another object's selector map. Whole-class toggles
  restore only classes saved on the same node.
- Match Cheerio when `val()` reads text or selected options across several
  controls. Form serialization now includes selects and textareas with
  `type="button"` and named disabled `keygen` controls. Both `serialize()`
  and `serializeArray()` read controls without caching a wrapper for
  every field.
- Named attribute reads on nonempty `loadFast()` selections from `eq(i)` use
  the captured node ID directly. They still observe pending writes. Replacing
  selection members with `splice` or `merge` changes subsequent reads.
- Apply eligible fixed-string `addClass` and `removeClass` calls in one kernel
  edit. Nonempty selections observe earlier buffered errors before the edit.
  Empty selections do not flush. Class callbacks update the live class.
  Returning `''` or an array with no tokens avoids an extra read.
- Walk eligible string `closest()` searches in the kernel and reject impossible
  immediate parents in child-selector queries. The context of `closest` is
  exclusive. When all origins are the context, no DOM read is required.
- Reuse node and selection targets within a `has()` or `closest()` call.
  Resolve bounded `index(array)` targets without a temporary ID buffer while
  validating every node and preserving array getter and disposal behavior.

This release remains experimental. The public API and explicit document
disposal contract are unchanged. See the
[correctness checks](docs/testing.md#current-qualification) and
[performance results and limits](docs/benchmarks.md#current-result).

## 0.1.4

<a id="014-unreleased"></a>

Published on npm 2026-11-15. Experimental.

- Release namespace restoration metadata with unobserved subtrees, transfer it
  on rename and clean up partially cloned trees. Retained handles stay valid.
- Reuse parsed styles, literal wrapper templates, selection work and kernel
  buffers. Reduce redundant traversal, class membership checks and copying
  while preserving callback order and selection snapshots.
- Restore ordinary Buffer decoding in the Node/Wasm entry. A shortcut bypassed some
  Buffer decoder overrides and could observe an inherited length getter. Its
  earlier speed and memory results do not apply to this release.

See the [release qualification](docs/testing.md#published-014) and
[reported CI comparisons](docs/benchmarks.md#014-reported-ci). Current-package
MDN qualification remains open.

## 0.1.3

Released 2026-11-02. Experimental.

- Add `loadFast()` to Node, browser and native entries. Its selections support
  `.get()` and iteration; `load()` retains numeric indexing. Chains and nested
  loads keep the document's mode. Generic mapped values still support indexing.
- Reduce temporary allocations in collection methods, callbacks, styles and
  forms. Internal fields such as `_state` are unsupported, even across patches.
- Compare both selection modes in CI with matching identical-code controls.
  Packed-install checks cover callers using independent workers.

## 0.1.2

Released 2026-10-24.

- Batch static `nextUntil`, `prevUntil` and `parentsUntil` traversals; callbacks
  follow live relations after edits. Preserve duplicates and callback indices
  in `contents`, `next` and `prev`.
- Preserve explicit fragment query contexts, reject foreign contexts in `add`,
  and keep sibling links valid for repeated existing-node `after()` inputs.
- Keep raw `attribs` views live while reusing private enumeration snapshots.
  Reading a single child or checking containment no longer creates unrelated
  handles. Keep wide form serialization ordered and preserve single-select
  state on null/object setters.
- Read load options before allocating a document. Reject recursive
  initialization and allow retry after failure.

## 0.1.1

Released 2026-10-17. Compatibility fixes for the 0.1.0 API. Import paths,
initialization options, platforms and ownership are unchanged. Applications
relying on earlier incorrect results or types may need adjustments:

- Correct scoped selectors, sibling positions, overlapping template roots,
  positional suffixes, Unicode comparisons and foreign-content serialization.
  Reject excessive selector nesting before parsing.
- Preserve callback order, duplicate occurrences, raw property values, node
  identity across replacements, and attribute spelling through cloning.
  Implement declared relation aliases and reject direct writes to read-only
  node types and relations.
- Attribute and ordinary property callbacks returning `undefined` store the
  string `"undefined"`; ordinary null properties stringify to `"null"`. Cache
  data attributes by requested key. Raw XML attributes still escape quotes when
  entity encoding is disabled.
- Flatten array-extraction callback results by one level and correct the inferred
  list type. Arrays retain null/undefined entries; scalar null/undefined results
  are omitted. Correct ordinary form setters and XML form matching.
- Verify tarball identity before offline install tests; ship separate package
  guides. Detailed [source corrections](docs/history/source-audit.md) and
  [reported browser results](docs/testing.md#reported-browser-runs) are scoped
  to this release.

## 0.1.0

Initial experimental Wasm and native packages, with the shared browser entry,
standalone declarations and explicit document disposal. Published artifacts and
the release tag remain immutable.
