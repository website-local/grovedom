# Readiness and next work

Experimental **0.1.4 is published**; `main` targets **0.1.5 (unreleased)**.
Pooled Wasm on Node is primary, native is a separate package, and browsers use
the same Wasm binary with async initialization. The
[compatibility guide](compatibility.md) defines the supported contract.

## Current status

Release 0.1.4 adds [style/wrapper reuse](history/operation-reuse.md),
[kernel work reductions](history/kernel-work-reduction.md) and
[namespace lifetime fixes and selection reuse](history/selection-and-namespace-reuse.md).
The direct byte-input shortcut was withdrawn after decoder regressions.
Both selection modes, APIs, declarations and explicit ownership remain unchanged.
The Browser demo default is v0.1.4.

The unreleased 0.1.5 source adds immediate-parent selector guards, collection
class edits and string `closest`. The [regression review](history/regression-review.md)
restored the read boundaries for class edits and stopped traversals and fixed
class callbacks that overwrote changes to their own node. The ordinary buffered
write path was profiled and simplified. Class and traversal gains are scoped
to their measured workloads; the general cases and retained MDN replay do not
qualify a release-wide speed or adoption claim. See the
[current correctness checks](testing.md#current-qualification) and
the [paired comparisons and controls](history/regression-review.md#final-kernel-comparison).
Fast `eq(i).attr(name)` now reads a captured ID directly. The
[same-VM replay](history/fast-selection.md) records the scoped speed advantage
and the remaining uncertainty for a complete crawl.

Development and release CI were reported passing in the corrected `aaf989b`
release context, followed by npm publication. [Current qualification](testing.md#current-qualification)
preserves the local checks and reported hosted passes at their named checkpoints.
The [CI receipts](benchmarks.md#014-reported-ci) keep the earlier development,
corrected development and release measurements separate.

The [bounded MDN replay](integration.md#bounded-mdn-013-evidence) uses GroveDOM
0.1.3 with engine 0.10.0. It supports continued experimental evaluation;
current-package consumer support, full-scope non-regression, sustained memory
and production adoption remain unverified. Keep Cheerio as the consumer default,
`loadFast()` opt-in and the existing strong wrapper cache.

## Priorities

The requested implementation sequence is GroveDOM, then website-scrap-engine,
then MDN optimization together with adoption of the new engine. Handoffs are in
the engine's `docs/grovedom.md` and MDN's `docs/local-engine.md`. They identify
local read/traversal reuse and preserve live hook order; the existing MDN engine
pin and runtime are unchanged. Before shipping, qualify the intended package
and consumer revision against the agreed performance and memory criteria.

1. Before removing the experimental designation, qualify the published 0.1.4 package in
   the current MDN/engine consumer. Preserve original responses and compare exact
   outputs, both loaders and the complete required DOM workload against current
   Cheerio and its fastest compatible configuration. The target remains at least
   3× current Cheerio with acceptable sustained memory; whole-pipeline ratios
   are a separate metric. Extend agreed locale/archive, asset and offline-browser
   coverage at the same adopted revision.
2. Extend actual-browser API/fallback checks beyond the selected Firefox/Chromium
   correctness page; WebKit remains unqualified. Broaden stateful fuzzing and
   allocation-failure coverage when a concrete consumer need warrants it.
3. Start new optimization work from source analysis and a profile of the published
   package in the consumer, then use a fixed comparison to confirm a finding.
   Keep completed campaigns closed and retain unfavorable evidence.

Caller batching, early tag gates, streaming contains, wide attribute indexes
and bounded custom nth-of remain deferred pending a matching workload. The
2026-11-25 secondary attribute-value guard screen is closed with an unfavorable
display observation. Permanent stepping, relational-existence replacement,
automatic buffer discard, general serialization replacement, default block I/O
and transparent direct byte loading remain excluded in their proposed forms.
The [implementation record](history/selection-and-namespace-reuse.md) preserves
their scope and the withdrawn byte shortcut's historical results.

Keep [dependency patches](../native/patches/README.md) small and regression-tested.
Additional native platforms depend on demand and maintenance capacity; current
evidence does not justify new schedulers, JITs or backend frameworks.
[Historical milestones](history/roadmap.md) retain earlier decisions.
