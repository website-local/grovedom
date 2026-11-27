# Changelog

## 0.1.5 (unreleased)

Experimental development cycle.

- Batch fixed-string class edits and string `closest()` traversal, and reject
  impossible immediate parents in child selectors before running the full matcher.
- Apply class callback results to the live element. An empty string or an array
  with no class tokens leaves pending writes for the next DOM read.
- Capture the node ID for fast `eq(i).attr(name)` reads without allocating a
  one-element array. Retained selections keep their membership across edits.
  See the [correctness checks](docs/testing.md#current-qualification) and
  [measured workloads and limits](docs/benchmarks.md#current-result).
- Record the 0.1.4 npm publication and its separate development/release CI
  receipts. Advance package metadata and the Release default to 0.1.5, with
  the Browser demo default at v0.1.4.

## 0.1.4

<a id="014-unreleased"></a>

Released on npm 2026-11-15.

Experimental release. Compatible `load()` and opt-in `loadFast()`
retain their public API and explicit document ownership.

- Release namespace-restoration histories with destroyed unobserved subtrees,
  transfer them on rename and clean up partial clones after allocation failure.
  Explicitly retained descendant handles remain usable.
- Reuse parsed styles and detached literal wrapper templates while preserving
  coercion, inherited accessors, callbacks and disposal checks.
- Prune selected relative `:has()` misses, avoid redundant cycle checks for
  fresh parsed/cloned nodes and defer entity scratch copies until needed.
- Reduce intermediate selections and wrappers in array `extract()`, `has()`
  and select `val()`; use scoped membership indexes for large value/class lists,
  boolean checks for simple `is()` selectors and delayed `closest()` indexing.
- Avoid copying an unchanged numeric selection assignment and reduce retained
  backing buffers for large empty or sparse callback filters.
- Restore ordinary Node byte decoding after finding that the direct byte-input
  shortcut could bypass a decoder installed before import and observe an
  inherited Buffer length getter. Withdraw that shortcut and its performance
  claims; Buffer and Uint8Array inputs remain supported.
- Move the portable Node 24 CI job to `macos-15`. Record the separately reported
  0.1.4 CI comparison and bounded downstream 0.1.3 qualification. Keep broader
  consumer performance, sustained memory and adoption unqualified.

See [current qualification](docs/testing.md#current-qualification) and the
[reported CI receipts](docs/benchmarks.md#014-reported-ci). Development and release
CI were reported passing in the final corrected `aaf989b` release context,
followed by npm publication. Complete-consumer performance, sustained memory
and broader browser/archive qualification remain open.

## 0.1.3

Released 2026-11-02.

Experimental release adding an opt-in selection mode and reducing facade
allocations. Existing `load()` calls keep numeric indexing, initialization and
document ownership rules.

### Selection modes and facade improvements

- Add `loadFast()` to Node, browser and native entries. It returns plain selections
  accessed through `.get()` or iteration; `load()` keeps numeric indexing. Both
  modes share one facade and kernel, with typed chains and nested loads retaining
  their mode. Generic mapped values remain indexed.
- Inline measured internal loops for `is(function)`, unnamed `removeData()`,
  attribute/property maps, `has(nodes)`, `closest(string)`, whole-class toggles
  and `wrap(string)`, preserving callback, coercion and disposal boundaries.
- Remove callback-based array filtering and mapping from runtime internals;
  avoid temporary wrapper, class-token, CSS and form-serialization arrays while
  preserving selection snapshots, callbacks, sparse inputs and node identity.
- Hoist regular expressions and option whitelists. Use bounded integer growth
  and positional counts, and avoid redundant tag-name reads in ancestor checks.
- Parse style declarations without split-rule arrays, retaining malformed-tail
  behavior, property order and own special keys.
- Store selection and node metadata directly in unsupported `_state` properties;
  remove private-field accessors and selection WeakMap lookups. Preserve numeric
  selection access, snapshots and document ownership.
- Reuse available records, lengths and first-node handles, and remove duplicate
  lifetime checks on synchronous paths. Keep checks across callbacks, coercion,
  iterator resumption and disposal-sensitive cached reads.
- Use the nullable document owner for liveness and initialize mutable resource
  fields before hot reads, avoiding disposal-triggered V8 invalidations. Let
  Proxy metadata reads bypass index parsing and receiver forwarding.
- Store Wasm document owner state directly on internal handles, preserving
  disposal and garbage-collection cleanup. Document that internals, including
  `_state`, carry no compatibility promise even between patch releases.

### CI and integration

- Compare compatible and fast modes against the release, both Cheerio parsers
  and matching identical-code controls in CI, including a direct mode comparison.
- Report the package, worker index and last phase when installed-worker checks
  stall; retain four concurrent workers and the existing timeout.
- Check actual browser module imports in the VM linker, avoiding a false Node
  dependency rejection caused by a source comment.
- Update integration guidance for application-initialized synchronous loaders
  and worker-local options modules.

### Qualification and release scope

The [reported CI comparisons](docs/benchmarks.md#013-reported-ci) show about
7.9%/10.6% less elapsed time with fast mode on the two authored HTML cases in
development CI, and 7.6%/6.6% in the separate release CI receipt.
XML/SVG mode differences remain inconclusive against identical-code offsets.
Complete consumer performance and sustained-memory qualification remain open.

Both packages remain experimental. Node.js >=22.0.0, the Wasm browser entry,
Linux x64/glibc >=2.35 native scope and explicit document disposal are unchanged.
Direct internal properties such as `_state` remain unsupported application API.

## 0.1.2

Released 2026-10-24.

- Batch `nextUntil()`, `prevUntil()` and `parentsUntil()` with static stop
  conditions, preserving selection order and duplicate filter visits.
- Follow live sibling and parent links after mutations inside `until` callbacks,
  so removed or newly inserted nodes are visited as Cheerio specifies.
- Reuse a private attribute-enumeration snapshot while keeping raw `attribs`
  views live through writes, callbacks and disposal.
- Answer `contains()` without creating ancestor handles; allocate node ID arrays
  lazily and reuse borrowed arrays for immediate HTML/XML callbacks.
- Simplify private node records and construct singleton ID arrays directly,
  preserving lazy allocation, selection snapshots and callback ownership.
- Pass one node ID for first-element getters and text properties, preserving
  aggregate reads and pending-write observations.
- Read raw child arrays without temporary selections, keeping independent
  snapshots and stable node handles.
- Reuse each child traversal while descending nested wrapping elements.
- Skip unused edit-input encoding and redundant empty Wasm input calls, while
  still clearing input for operations that consume an empty string.
- Preserve explicit inner query contexts across attached raw fragments, including
  duplicate roots and their result order.
- Snapshot load options and finish facade construction before allocating a
  document, so throwing getters or construction errors leave no live owner.
- Read only the requested `firstChild` or `lastChild` handle without creating and
  retaining wrappers for every sibling.
- Serialize wide forms without JavaScript's argument-count limit, preserving
  field order and duplicate form occurrences.
- Keep repeated existing-node `after()` inputs attached with reciprocal sibling
  links, preventing subsequent traversal from hanging.
- Reject foreign-document query contexts in `.add()` before their numeric IDs
  can select or mutate unrelated local nodes.
- Preserve duplicate occurrences and callback indices in `contents()`, `next()`
  and `prev()`, including filtered traversal.
- Preserve single-select state for `.val(null)` and other object values, matching
  Cheerio's no-op behavior.
- Reject recursive initialization while reading options or starting a browser
  fetch, preserving the entry's document/handle identity. Failed initialization
  still permits retry; initialization options and the DOM API are unchanged.
- Record the reported Firefox 150 and Chromium 140 benchmark and selected
  correctness results, including exclusions and remaining browser coverage gaps.
- Align release documentation and the manual Pages default with published 0.1.1.
- Reorganize compatibility limits and performance evidence, preserving historical
  controls, exclusions and reported release/browser results.

## 0.1.1

Released 2026-10-17.

**Compatibility bug-fix release for the documented 0.1.0 surface.** Import paths,
exported functions, initialization options, Node requirements, platform support
and document ownership rules are unchanged. Corrected results and extraction
type inference can require adjustments in code that relied on earlier bugs;
the changes are listed below. Deliberate incompatible API changes during 0.1
development will use 0.2.0 rather than a patch version.

### Fixes

- Correct scoped and nested selectors, element sibling positions, template query
  roots, Unicode comparisons, select parsing and foreign-content serialization.
- Preserve callback order, selection snapshots, traversal filtering and context
  chains; align attributes, data caches, class operations and forms with the
  documented Cheerio behavior.
- Keep double quotes escaped in raw XML attributes and avoid excessive rescanning
  or stack growth in long positional selector chains.
- Preserve property/CSS map observations in element/key order, raw property
  callback values, node-based `find().end()` context and existing-node identity
  across multiple `replaceWith` targets.
- Implement the declared property relation aliases and reject direct writes to
  read-only node types/relations instead of silently creating attributes.
- Flatten array-extraction callback results by one level, including inherited
  enumerable descriptors; correct the corresponding TypeScript result inference.
- Align ordinary form-value setters and XML `multiple` truthiness with Cheerio;
  distinguish escaped identifier colons from positional filters and explicitly
  reject unsupported positional selector lists.
- Preserve individual duplicate occurrences in `not(callback)`, capture extraction
  descriptor getters before querying, and respect case-sensitive XML form types.
- Preserve match order and scope across overlapping template query roots, including
  explicit content roots and allocation-failure recovery.
- Reject CSS block/function nesting above 512 before parsing, preventing native
  selector-cleanup crashes and preserving the first valid query after rejection.
- Replace attributes by their exact stored names, including Unicode whitespace;
  preserve attributes and callback edits when reassigning an element's own live view.
- Handle child/descendant selector lists in either clause order, retaining document
  and template roots, disjoint-root order, escaped delimiters and selection snapshots.
- Order those lists without creating handles for unrelated descendants, so removed
  unobserved subtrees can be reclaimed during the document lifetime.
- Preserve newly assigned attribute spelling, including SVG `viewBox` and distinct
  uppercase/lowercase `id` and `class` keys, through cloning and serialization.
- Run insertion callbacks on document/template roots and honor callback-first
  overloads with additional arguments, preserving indices and partial effects.
- Replace raw element data stores and existing `prop('data')` stores by reference;
  retain attribute-backed properties before a data store exists.
- Reuse node kind for repeated raw data assignments while preserving pending-write
  observations before value coercion and disposal checks.
- Ignore CSS comments during selector alias expansion and skip script/style
  containers when choosing `wrapAll` insertion targets.
- Verify tarball bytes, versions and commit identity before offline installation
  tests; exercise the installed public APIs, XML, callbacks, disposal and workers.
- Check older Pages releases with their tagged test fixtures, keeping historical
  expectations separate from corrections in newer packages.
- Reject invalid benchmark timings and ambiguous case lists; add deterministic
  workload, lifecycle, direct-mode corpus and comparison-statistics regressions.
- Prevent GitHub publication after cancellation or skipped requested npm jobs;
  check existing npm tags before publishing and correct resumed draft prerelease
  status.
- Fix local demo routing so the printed URL loads its benchmark modules.
- Ship separate Wasm and native package READMEs with runnable examples, asset
  setup, disposal rules, platform requirements and compatibility limits.

These fixes can change results that depended on earlier bugs. In particular,
attribute and ordinary property callbacks returning undefined now store the string
"undefined" like Cheerio; ordinary null properties stringify to "null". Data
attributes are cached per requested key, and explicit data keys retain their
spelling. Array extraction turns a callback result `[1, 2]` into two list entries
instead of one nested array; null/undefined inside returned arrays are retained,
while scalar null/undefined results are omitted. Its inferred list type follows
that behavior. Raw XML attributes escape quotes even when entity encoding is
disabled. See the
[compatibility guide](docs/compatibility.md) for remaining differences.

### Performance

The Wasm HTML opening-tag writer has scoped HTML and seeded-corpus improvements.
Native retains its previous writer. Later unqualified optimization trials are
excluded. CI diagnostics and isolated results are documented in
[performance evidence](docs/benchmarks.md); full-workload adoption and universal
non-regression remain unverified.

### Release scope

Both packages remain experimental. Reported Firefox 150 and Chromium 140
[demo measurements](docs/benchmarks.md#011-release-measurements) cover the authored
workloads. Separate [correctness-page runs](docs/testing.md#reported-browser-runs)
each report 810 passes, 35 documented skips and no failures. WebKit and broader
browser API coverage remain unqualified; portable fallback checks run under Node.
The native package remains Linux x64 with glibc 2.35 or later. Publication uses
freshly built artifacts through the existing manual release workflow after all
verification jobs pass.

## 0.1.0

Initial experimental Wasm and native packages, with the shared browser entry,
standalone declarations and explicit document disposal. Published artifacts and
the release tag remain immutable.
