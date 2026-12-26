# Measurement and audit records

For today's API, build commands and validation status, use the
[compatibility guide](../compatibility.md), [setup guide](../prototype.md) and
[test matrix](../testing.md#current-qualification). The records below describe
specific source revisions. Check the comparator, controls, exclusions and
timing scope before carrying a result forward.

| Question | Record |
|---|---|
| How did the follow-up affect constant setters, single-node callbacks and the article demo? | [Attribute follow-up](attribute-followup-2026-12-26.md) · [Paired blocks](attribute-followup-2026-12-26.tsv) |
| Did the attribute callback fix improve the dense Wasm union? | [December 26 review](attribute-callbacks-2026-12-26.md) · [Paired blocks](attribute-callbacks-2026-12-26.tsv) |
| How does the revised traversal and selector code compare with `bb27b76`? | [December 25 review](performance-review-2026-12-25.md) · [Paired blocks](performance-review-2026-12-25.tsv) |
| Which traversal and selector changes helped, and where were runs slower? | [December 24 review and native comparisons](performance-review-2026-12-24.md) · [Raw batches](performance-review-2026-12-24.tsv) |
| Where did the December 15 review find a measurable gain? | [Sibling ordering and live attributes](sibling-order.md) |
| What does a document reserve, and which operations cross the binding? | [Document layout, bytecode and transport review](transport-review.md) |
| Which techniques from similar libraries survived experiments? | [December 5 selector experiments and discard decisions](library-experiments.md) |
| What did the 0.1.5 profile find, and what needed repair? | [Original candidate and offline replay](usage-profile.md); [class and traversal regression review](regression-review.md) |
| Where did fast selections help? | [Link scans, whole crawls and the discarded scalar-write change](fast-selection.md) |
| What shipped in 0.1.4? | [Style and wrapper reuse](operation-reuse.md), [kernel changes](kernel-work-reduction.md), [namespace ownership, selection reuse and decoder correction](selection-and-namespace-reuse.md) |
| What did released builds measure? | [Separate CI and browser receipts](release-benchmarks.md) |
| What changed after the December 20 optimization revisit? | [Direct wrapper remeasurement, scalar NodeHandle traversal and the mutation-command screen](optimization-revisit-2026-12-20.md) |
| What informed the implementation limits? | [Source audit](source-audit.md), [dependency research](research.md), [memory](memory.md) and [Wasm stack](stack.md) |

Earlier prototype guides, milestone roadmaps, API inventories and experiment
logs are available in the [0.1.4 documentation snapshot](https://github.com/website-local/grovedom/tree/1209e924d3a161abd9797678c92f4ac57e59dc13/docs/history).
For offline use, list them with `git ls-tree --name-only 1209e92:docs/history`
and read one with `git show 1209e92:docs/history/<file>.md`.
