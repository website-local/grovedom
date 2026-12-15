# Measurement and audit records

For today's API, build commands and validation status, use the
[compatibility guide](../compatibility.md), [setup guide](../prototype.md) and
[test matrix](../testing.md#current-qualification). The records below describe
specific source revisions. Check the comparator, controls, exclusions and
timing scope before carrying a result forward.

| Question | Record |
|---|---|
| Where did the December 15 review find a measurable gain? | [Sibling ordering and live attributes](sibling-order.md) |
| What does a document reserve, and which operations cross the binding? | [Document layout, bytecode and transport review](transport-review.md) |
| Which techniques from similar libraries survived experiments? | [December 5 selector experiments and discard decisions](library-experiments.md) |
| What did the 0.1.5 profile find, and what needed repair? | [Original candidate and offline replay](usage-profile.md); [class and traversal regression review](regression-review.md) |
| Where did fast selections help? | [Link scans, whole crawls and the discarded scalar-write change](fast-selection.md) |
| What shipped in 0.1.4? | [Style and wrapper reuse](operation-reuse.md), [kernel changes](kernel-work-reduction.md), [namespace ownership, selection reuse and decoder correction](selection-and-namespace-reuse.md) |
| What did released builds measure? | [Separate CI and browser receipts](release-benchmarks.md) |
| What informed the implementation limits? | [Source audit](source-audit.md), [dependency research](research.md), [memory](memory.md) and [Wasm stack](stack.md) |

Earlier prototype guides, milestone roadmaps, API inventories and experiment
logs are available in the [0.1.4 documentation snapshot](https://github.com/website-local/grovedom/tree/1209e924d3a161abd9797678c92f4ac57e59dc13/docs/history).
For offline use, list them with `git ls-tree --name-only 1209e92:docs/history`
and read one with `git show 1209e92:docs/history/<file>.md`.
