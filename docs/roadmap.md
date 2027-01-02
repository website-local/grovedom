# Readiness and next work

[0.1.5](../CHANGELOG.md#015) is the current **experimental** release.
`main` targets [unreleased 0.1.6](../CHANGELOG.md#016-unreleased).
Pooled Wasm on Node is the primary target. Keep Cheerio as the downstream
default, `loadFast()` opt-in, the strong wrapper cache and explicit disposal.

## Priorities

1. **Qualify the published package in the intended consumer.** The retained
   [MDN replay](integration.md#bounded-mdn-013-evidence) used published GroveDOM
   0.1.3. The November 26 comparisons used development source and an older
   engine pin. Neither qualifies [0.1.5](integration.md#grovedom-015) against
   the engine MDN will adopt.
   Implement in GroveDOM, then website-scrap-engine, then MDN alongside its
   engine upgrade. Compare exact output files, ordered discoveries, failure
   effects and cleanup against Cheerio on the same original responses.
2. **Measure the complete workload before changing defaults.** Compare both
   loaders with current Cheerio and its fastest compatible configuration.
   The [DOM target](benchmarks.md#current-result) is at least 3× current Cheerio
   with acceptable sustained memory. Measure whole-downloader time separately.
   Exercise the agreed locale, archive, asset and offline-browser coverage at
   the same consumer revision.
3. **Extend compatibility where consumers need it.** Actual-browser checks
   cover a selected suite in Firefox and Chromium; WebKit is unqualified.
   Expand [browser, fuzz and fault tests](testing.md) with reproducible cases.
   [Dependency patches](../native/patches/README.md) need regression coverage.

## Optimization decisions

The [January 2 extraction pass](benchmarks.md#extraction-and-html-tag-searches-2027-01-02)
reduced repeated searches and batched plain string reads in `extract()`.
The shared demos were inconclusive. Preserve descriptor order and recheck
selector results after edits. Measure the consumer separately before
extrapolating these gains to its callbacks.

Start with a consumer profile and confirm the cost on a fixed workload before
changing the shared runtime. Caller batching, early tag checks, streaming
`:contains`, wide attribute indexes and bounded custom nth-of matching are
deferred until a profile shows enough work to justify them. Live hooks can
change subsequent DOM reads: preserve their order.

The [December 15 review](history/sibling-order.md) kept bounded ordering of
dense sibling unions, shared attribute proxy methods and fixes for inherited
cache values. The large gain concerns a wide `.add()` rewrite. General page
timings still include slower medians, especially HTML600 on Wasm.

The December 13 selection-containment trial was reverted after a later Wasm
comparison raised an unresolved ordinary-workload regression concern. The
reports were not a direct commit-to-commit comparison; see the
[rollback evidence](benchmarks.md#reverted-selection-containment-trial-2026-12-13).
The [typed splice change](benchmarks.md#selection-splice) was also reverted
after two correctness failures and inconclusive repair timings. Those paths
and the Lexbor pin still match `992cf3a`. For fixed batches that leave the
original selection intact, the existing `slice` API avoids repeated copies.

The [selection and namespace review](history/selection-and-namespace-reuse.md)
records rejected buffer, serialization and traversal changes, including the
withdrawn direct byte-input shortcut. The later [attribute guard screen](history/usage-profile.md#015-usage-informed-optimization-2026-11-25),
[V8 inlining check](benchmarks.md#v8-jit-check-2026-11-27) and
[scalar-write experiment](history/fast-selection.md#writing-through-a-fast-selection-2026-11-27)
also ended without those changes. Their adverse results still apply to the
tested designs. Profile a different workload or mechanism before revisiting them.

The [December 5 experiments](history/library-experiments.md) tested direct-child
plans, first-result queries, tag-first predicates and a query-local nth-of prefix.
Targeted gains reached 92–93%, but controls and ordinary-workload regressions
did not justify retaining the production changes. Keep the diagnostic counters
and regression coverage; revisit only with a different design or a consumer
profile dominated by the affected selectors.

The [December 12 review](history/transport-review.md) ruled out the tested
layout, transport and queue changes for this release. Revisit the Lexbor
pin separately if an upstream fix matters to a consumer: the newer XML
name and selector behavior requires compatibility work.

The [December 24 comparison](history/performance-review-2026-12-24.md) included
the [scalar NodeHandle binding](history/optimization-revisit-2026-12-20.md#scalar-nodehandle-traversal)
in both arms. The [December 25 review](history/performance-review-2026-12-25.md)
compares traversal and selector changes with `bb27b76`. The
[December 26 callback fix](history/attribute-callbacks-2026-12-26.md) and
[attribute follow-up](history/attribute-followup-2026-12-26.md) improved
the dense Wasm union, the constant setter and a native one-node callback.
Verify the small setter differences, complete article transforms and SVG
timings on release hosts before drawing a general performance conclusion.
