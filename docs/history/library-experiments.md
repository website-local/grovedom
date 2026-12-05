# Selector library experiments, December 5, 2026

**Keep the existing production runtime.** Four techniques from the
[library review](../research.md#library-techniques-reviewed-2026-12-05) were
implemented and measured against `26fb380`. The targeted workloads exposed
large opportunities, but the tested implementations did not meet the combined
correctness and complete-workload acceptance rule. Retain diagnostic counters
and 16 regression cases; discard all optimization paths and private ABI changes.

## Workloads and method

Node 24.18.0 with normal JIT, 64/4 MiB V8 defaults, pooled Wasm, existing
Clang 19, O3/ThinLTO, the reviewed Lexbor revision and patches, and checksum-
verified WASI 25 libraries. Each process used the shared job lock, a 45-second
deadline and a sampled 192 MiB RSS stop. No new toolchain was installed.

Each candidate was profiled before timing. Native and Wasm baseline outputs
matched Cheerio on four authored transforms, four saved MDN pages and six
focused fixtures, with both loaders. The MDN pages were Drawing_shapes, month,
isArray and display. Their transforms used the existing removal and interactive-
example functions, local link rewriting and serialization. This was a saved DOM
transform, not the full downloader or a published-package qualification.

Every timed replay included parsing, its queries/transformation, serialization
and disposal. The focused fixtures used 320 code examples or 600 articles:
12 filters over four direct-child branches; 20 first-result or scalar-extraction
queries; or three has/contains/nth-of queries. Cheerio does not accept nth-of
syntax, so that fixture used equivalent class filtering, ordinal selection and
text filtering as its oracle.

Each candidate/loader/panel process used three independent facade module graphs
and Wasm heaps: baseline, candidate and unchanged baseline control. After exact
output checks, each arm received 12 warmups, then six alternating balanced
blocks with three replays per sample. Reported percentages compare arm medians
to the baseline median; negative means less time. General and MDN aggregates
are geometric means of the four case ratios. Diagnostic builds were excluded
from timing. The 24 initial processes and 18 processes for three distinct
combined implementations were fixed panels, not retries of unchanged designs.

## Individual screens

Each cell shows candidate change / unchanged-control change, in percent.

| Candidate and focused workload | `load` | `loadFast` | Profile evidence |
|---|---:|---:|---|
| Direct-child chain | −5.9 / +4.8 | −3.6 / −3.1 | 960 general validations eliminated in fixture; display only 2,072 → 2,019 |
| First-result query | −53.3 / +2.3 | −48.5 / +1.8 | Stops after one match instead of collecting 200 IDs per query |
| Tag before `:has` | −39.9 / −2.1 | −43.5 / −3.7 | Expensive calls 3,612 → 1,800 |
| Tag before `:contains` | −12.8 / +1.2 | −4.7 / +4.1 | Expensive calls 3,612 → 1,800 |
| Forward nth-of prefix | −92.0 / +0.6 | −91.5 / +2.6 | Examined siblings 179,100 → 1,791 |

| Candidate | General `load` | General `loadFast` | MDN `load` | MDN `loadFast` |
|---|---:|---:|---:|---:|
| Direct-child | +2.0 / −1.3 | +2.2 / +1.0 | +0.2 / −2.3 | +4.1 / +2.1 |
| First-result | +1.7 / −1.4 | −2.7 / −0.3 | −0.7 / +0.9 | +1.5 / +0.1 |
| Tag-first | +2.4 / +0.2 | +1.1 / +5.0 | +1.1 / +0.1 | +1.1 / −1.2 |
| Nth-of prefix | +6.0 / +4.6 | −0.3 / −3.4 | +0.8 / +2.0 | +4.9 / +2.2 |

The direct-child prototype did not justify another matcher: its focused gain
was small relative to controls and it did not improve the saved consumer.
Scalar extraction was left on its existing public `find()`/`first()` calls to
preserve overrides and descriptor observations; its unchanged-workload ratios
were −3.8%/+2.0% across the two loaders, with controls −0.1%/+3.1%.

## Combined decisions and correctness

The initial tag-first prototype could hide a nested-selector depth error by
rejecting the tag before another function. A regression case caught that
difference. The tightened version reordered only across ID/class atoms, and
only handled flat `:has` lists when the depth guard could not be skipped.
The nth prefix used one query-local slot, limited to forward indices and flat
non-functional of-lists without a scope. Reverse, nested and scoped cases kept
the full walk. Tests covered mutation, cache churn, different parents, duplicate
and reordered snapshots, relative contexts, foreign names and XML.

Three combined implementations were tested. The first used a document flag
checked by result collection. The second selected a stopping callback to avoid
that flag in ordinary collection. The third removed first-result changes and
kept only the tightened tag predicate and nth prefix.

| Combined implementation | General `load` | General `loadFast` | MDN `load` | MDN `loadFast` |
|---|---:|---:|---:|---:|
| First-result flag + custom predicates | +8.4 / +2.7 | +4.6 / +6.9 | +8.9 / +5.6 | +0.9 / +1.5 |
| Stopping callback + custom predicates | +4.4 / −1.5 | +5.9 / +3.2 | +6.6 / +3.0 | +0.5 / +0.9 |
| Custom predicates only | −5.3 / +2.9 | +6.1 / +0.1 | +3.8 / −1.5 | −0.3 / −0.7 |

The final custom-only build still reduced focused has time by 37–42%, contains
by 13–16%, and nth-of by 92–93%. Its four general fast cases were all slower
(+4.4% to +8.9%), while controls ranged from −3.7% to +3.9%. Compatible MDN
had three slower cases (+3.8%, +5.8%, +8.1%) and one faster case (−2.1%).
Those adverse observations prevent retaining this implementation.

Controls were sometimes large: one combined general case moved +43.1%, and
the initial nth general control aggregate moved +4.6%. Absolute baseline times
also changed between panels. The results establish targeted work reduction,
not precise cross-panel rankings or a proven cause for every ordinary-workload
slowdown. Rejecting the prototypes is conservative; it does not prove these
library techniques cannot help a consumer dominated by those selectors.

## Retained result

Release Wasm and native artifacts rebuilt after restoration were byte-identical
to their experiment baselines. SHA-256:

- Wasm: `7b9e0695e72797c0cd7320a253edd80cae4ad8a1693846451f71c084c194a2cc`
- Native: `32de2743cd5ffc9adc9375d56693a52e18237485364ba92738297912ea73422e`

Only diagnostic builds gain `customHas`, `customContains` and `nthSiblings`
counters. Release builds compile them out. The new regression file preserves
the behavior future attempts must retain. No public API, default loader,
wrapper ownership, disposal or consumer integration changed.

The final suites covered 93 files and 2,999 cases per backend: pooled Wasm
passed 2,948 with 51 exclusions; native passed 2,936 with 63 exclusions. Both
had zero failures. The retained diagnostic build also matched all 28 workload/
loader oracles and reproduced the baseline predicate/sibling counts.

Builds resumed incrementally after their 45-second deadlines. Two grouped
test attempts exhausted an unnecessarily low 32 MiB old-space budget; the
final suite uses the ordinary 64 MiB limit and separate 32 MiB worker checks.
These incomplete attempts are not counted as passing checks. Task downloads,
build inputs, candidate binaries and raw timing files are removed after the
concise results are recorded.
