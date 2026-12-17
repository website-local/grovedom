# Dependencies and implementation decisions

The current kernel is pinned Lexbor/C with native Node-API and direct Wasm
bindings. Wasm/Node is the primary target; Rust remains an unmeasured alternative,
not another shipping backend. Library-managed threads are not introduced.
Minimal dependency patches are tracked separately from the pinned upstream source.

## Dependency pin

[native/dependency.json](../native/dependency.json) records the reviewed source
revision and fingerprint. Builds verify that source, independently of runtime
loading. [Reviewed patches](../native/patches/README.md) also pin their bytes and
the resulting source fingerprint; both targets build from verified build-local
copies. The pinned revision includes upstream allocator and array fixes that
were absent from unpatched Lexbor 3.0.0. See the
[maintenance review](history/research.md#lexbor-maintenance-assessment) for source
references and rationale.

GroveDOM owns its glue/kernel artifact pairing. Runtime loaders no longer read
package/build JSON or compare versions; package assembly copies the selected
artifact and generated ESM constants together. Diagnostic build metadata can be
kept for reproducibility, but release loading does not depend on it.

## Wasm portability

Node and browser entries load the same import-free binary. The reviewed linked
libraries declare bulk memory, multivalue, mutable globals, reference types and
sign extension. An empty optional compiler-feature list is **not** MVP-only Wasm.
No SIMD, shared-memory or thread requirement is added. See the
[linked-feature audit](history/research.md#linked-wasm-compatibility).

Browser loading uses ordinary fetch plus async compilation and a portable
TextEncoder/TextDecoder path. Node retains Buffer decoding for performance.
Browser support remains best-effort. Reported Firefox 150/Chromium 140
[correctness-page runs](testing.md#reported-browser-runs) pass the selected suite;
WebKit and broader browser API coverage remain unqualified. Portable module
checks and [demo measurements](history/release-benchmarks.md#011-release-measurements) provide
separate evidence.

## Tooling and scope

Existing Node, Clang/LLVM, CMake/Ninja, reviewed Lexbor and WASI sysroot/builtins
are sufficient for the current builds. Do not install compilers or introduce a
new binding/code-generation stack merely for packaging. Build settings can use
developer environment variables; public runtime options use `init`.

[Historical research](history/research.md) preserves parser comparisons, source
links, allocator findings, threading rationale and rejected optimization ideas.
Those comparisons are not current full-workload backend rankings.

## Library techniques reviewed, 2026-12-05

The November 25–27 sessions, retained profiles and source at `36e66b7` were
compared with the upstream sources below. The subsequent
[implementation experiments](history/library-experiments.md) tested all four
candidates and retained no production optimization: targeted gains did not
justify the observed ordinary-workload regressions. The discussion below records
the original rationale. The earlier [scalar-write](history/fast-selection.md#writing-through-a-fast-selection-2026-11-27),
[attribute-guard](history/usage-profile.md#015-usage-informed-optimization-2026-11-25)
and [V8 inlining](benchmarks.md#v8-jit-check-2026-11-27) results still apply.

**Original rationale for the direct-child experiment, now rejected.** jsoup's
[ImmediateParentRun](https://github.com/jhy/jsoup/blob/master/src/main/java/org/jsoup/select/StructuralEvaluator.java)
stores consecutive child predicates together and checks them in one parent loop.
MDN uses this shape in its four-branch interactive-example selectors, such as
`.code-example > .html.interactive-example > code`. GroveDOM's
[guards](../native/selectors.c) reject candidates using one terminal and one
parent atom, then call Lexbor for the complete branch. The
[pinned match_node implementation](https://github.com/lexbor/lexbor/blob/f4cbbcd91359a0ec9499e3ce7e263de629482d61/source/lexbor/selectors/selectors.c)
creates execution entries and cleans their pool on each call; ordinary
`lxb_selectors_find` already reuses entries during a tree walk.

A bounded plan for fully supported tag/ID/class compounds joined by `>` could
finish those admitted matches without restarting the general evaluator. This
would replace work on that narrow path, rather than add another rejection test
to every node. Reuse existing class/tag semantics and retain the general path
for other selectors. Template boundaries, scoped roots, duplicate selections,
case rules and error behavior remain requirements. The
[November 25 profile](history/usage-profile.md#015-usage-informed-optimization-2026-11-25)
reduced guard validations on the saved display page from 24,815 to 5,449 with
the existing parent guard; it did not measure this proposed plan. The
December 5 implementation tested this mechanism and was discarded because its
targeted results did not justify the ordinary-workload tradeoffs. See the
[experiment results](history/library-experiments.md). Revisit only with a
different design or a consumer profile that changes the workload evidence.

**First-result rationale, tested and discarded.** Selectolax's
[css_first](https://selectolax.readthedocs.io/en/latest/lexbor.html#selectolax.lexbor.LexborHTMLParser.css_first)
and [first-match callback](https://github.com/rushter/selectolax/blob/master/selectolax/lexbor/selection.pxi)
stop traversal after a match. GroveDOM currently collects the base query before
applying `:first` or `:eq(0)` in [operations.js](../src/facade/operations.js),
and scalar [extract()](../src/facade/selection.js) calls `find()` before taking
the first member. A limited query could avoid walking the remaining tree and
building/transferring unused IDs. Start with selector forms whose order and
validation can be preserved; arbitrary positional chains need the full result.
Scalar extraction also has descriptor getters and callback observations to
preserve. An ordinary `$('a').first()` has already executed its query, so changing
`first()` alone cannot help. Lexbor's `MATCH_FIRST` option, already enabled here,
deduplicates selector-list matches for one node; it does not stop the tree walk.
The inspected MDN/engine sources did not establish a hot scalar-extraction or
positional-first workload. The December 5 implementation was tested and
discarded after broader workload regressions; see the
[experiment results](history/library-experiments.md). Revisit only with a
different design or new workload evidence.

**Cheap predicate ordering and structural caches remain conditional.**
css-select's [rule ordering](https://github.com/fb55/css-select/blob/master/src/helpers/selectors.ts)
and jsoup's [cost ordering](https://github.com/jhy/jsoup/blob/master/src/main/java/org/jsoup/select/CombiningEvaluator.java)
delay expensive predicates. GroveDOM's custom `match_chain` starts with the
last atom: `article:has(.missing)` can search descendants before rejecting a
non-article element. Its custom nth-of matcher also recounts matching siblings
for each candidate. Servo's [NthIndexCache](https://github.com/servo/stylo/blob/main/selectors/nth_index_cache.rs)
shows how to distinguish selector lists and forward/reverse indices;
css-select's [descendant matcher](https://github.com/fb55/css-select/blob/master/src/general.ts)
reuses ancestor results. For GroveDOM, any result cache needs a bounded lifetime
within one synchronous query, with selector/context distinctions and template
boundaries preserved. Parsed-plan caching alone does not cache these results.
The retained [consumer diagnostic](history/kernel-work-reduction.md) recorded
zero relevant tag-first, contains and custom nth-of entries. These sources
strengthen the mechanism, but do not reopen those deferred campaigns.

Several other lessons are already covered or have limited relevance:

- [LinkeDOM](https://github.com/WebReflection/linkedom/blob/main/deep-dive.md)
  avoids child-array maintenance through linked structure. GroveDOM's Lexbor
  tree already has sibling/parent links and iterative walks. Public selections
  still need their snapshot membership; changing the tree layout does not
  remove that requirement.
- [LOL HTML](https://blog.cloudflare.com/html-parsing-2/) avoids unnecessary
  token materialization and host callbacks through selective parsing and
  compiled selector execution. GroveDOM already keeps class edits and string
  `closest` inside the kernel. A streaming rewrite API would require a different
  contract from retained mutable selections and hooks that read prior writes;
  it provides no basis for transparently reordering the current consumer.
- [jsoup's reusable evaluators](https://jsoup.org/apidocs/org/jsoup/select/Evaluator)
  support avoiding repeated selector parsing. GroveDOM already has a bounded
  document-owned plan cache. The November 25 session recorded 56 distinct
  non-simple selectors in only 58–59 calls per page, so the low hit rate is
  mostly compulsory misses, despite whole-cache eviction. A larger cache alone
  cannot eliminate those first parses; cross-document reuse would need a
  separate ownership design for ASTs, arenas and document-specific IDs.
- [htmlparser2](https://github.com/fb55/htmlparser2#readme) documents parser
  shortcuts, and [node-html-parser](https://github.com/taoqf/node-html-parser#readme)
  explicitly targets a simplified DOM. Their parser rankings do not establish
  faster equivalent parsing, mutation and serialization for GroveDOM.

Any implementation comparison still follows the [measurement rules](benchmarks.md#short-checks):
profile the relevant workload, rebuild matching artifacts, check output and
ownership, and compare both loaders with controls and adverse results retained.
