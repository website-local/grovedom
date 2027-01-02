# Performance evidence

## Current result

**No measurement establishes the adoption target on the complete required DOM workload.** The target
is at least 3× current Cheerio on that workload, also beating its fastest
compatible parser configuration, with acceptable sustained memory. Include
bindings, callbacks, serialization and disposal. Whole-downloader elapsed time
and browser timings answer different questions.

### 0.1.5 reported CI

In the [last reported run before publication](history/release-benchmarks.md#later-015-run),
both 0.1.5 loaders were faster on the article and SVG demos. The sitemap
results were inconclusive. The [benchmark](../scripts/ci/benchmark.mjs)
compared both modes with **0.1.4 `load()`** on pooled Wasm. The last
column compares the two 0.1.5 loaders directly.

| Case | 0.1.4 `load` / 0.1.5 `load` | 0.1.4 `load` / 0.1.5 `loadFast` | 0.1.5 `load` / `loadFast` |
| --- | ---: | ---: | ---: |
| Articles 120 | 1.078× | 1.142× | 1.110× |
| Articles 600 | 1.070× | 1.161× | 1.080× |
| Sitemap 600 | 1.054× | 0.990× | 1.030× |
| SVG 300 | 1.234× | 1.139× | 1.034× |

Ratios above one favor the loader on the right. The [nominal 95% bounds](#reading-noisy-pairs)
favored 0.1.5 in six of the eight version comparisons. Both sitemap
intervals included one. The only median favoring 0.1.4 was the fast
sitemap at 0.990× (0.978–1.016×). Even identical fast builds differed
on the sitemap (1.028×) and SVG (0.957×), with both intervals excluding one.

The 16 ratios against Cheerio 1.2.0 ranged from 3.156× to 7.773× across
its two parsers. These workloads do not call `extract()`. The [earlier
run at `ed97966`](history/release-benchmarks.md#ed97966) and this run
used separate CI jobs. Neither measures the effect of the extraction
change in isolation or qualifies the complete consumer workload.

### Extraction and HTML tag searches, 2027-01-02

Against `324f7fb`, parsing, extracting and disposing took **27.5% less time**
across 36 equally weighted configurations. The geometric mean of paired
medians fell 23.8% on pooled Wasm and 31.0% on native. These authored
workloads measure `extract()`. The complete consumer workload remains open.

| Workload | Wasm `load` | Wasm `loadFast` | Native `load` | Native `loadFast` |
| --- | ---: | ---: | ---: | ---: |
| Link text | −4.8% | −1.7% | −5.1% | −6.4% |
| Link hrefs | −27.3% | −17.1% | −31.3% | −26.6% |
| Four fields per link | −54.5% | −44.7% | −59.8% | −46.5% |
| First link, four fields | +6.2% | −10.2% | −11.2% | −13.6% |
| Article fields | −34.5% | −16.0% | −42.4% | −42.4% |
| Resource URLs | −36.8% | −29.7% | −40.5% | −38.2% |
| Page metadata | −16.0% | −17.6% | −22.0% | −18.2% |
| Sitemap fields | −23.2% | −25.6% | −24.2% | −44.3% |
| Nested articles | −28.0% | −20.6% | −35.0% | −21.1% |

The link page has 1,645 anchors with nested text, a class, an href and
an optional title. Extracting all four fields for `a[href]` went from
four searches and 6,580 kernel reads to one search and 28 reads. Plain
attribute and text arrays use up to 256 matches and 64 KiB per read.
GroveDOM still resolves URLs, handles special properties and runs callbacks
one match at a time.
A write or a change to the search roots prevents reuse of a stale match.

The [600-article page](../demo/workload.js) supplied the first-link case,
six article fields, 17 resource selectors, 12 metadata selectors and
nested heading, link and image fields per article. Many resource and
metadata tags are absent. GroveDOM records built-in HTML tag names during
the existing parse walk so it can skip impossible searches. The XML case
extracts locations, modification dates and priorities from the
[600-entry sitemap](../demo/xml-workload.js).

Keep distinct selectors on their usual query paths. In 18 mirrored blocks
per input, filtering a previous `a` result for `a[href]` took 1.67× the
time of the specialized Wasm search on articles and 2.93× on the link page.
Native ratios were 0.81× and 1.21×. These ratios cover the second query only.

Three fresh processes per backend and loader compared the candidate to
two independent baseline copies. Each used ten warmups per case and six
mirrored blocks rotating the three graphs. The table reports the median
percentage change in elapsed time per block against the first baseline.
All 11,016 outputs matched Cheerio 1.2.0. The second baseline also gave
27.5% less time overall. The probe kept 582 of 648 blocks, giving 27.1%
less time. An earlier combined run timed out. The comparison excludes that run
and measures each loader in separate processes.

[Nominal 95% intervals](#reading-noisy-pairs) favored the candidate in
29 of 36 cases. All four link-text intervals included a tie. The first
link took 6.2% longer with Wasm `load` (−16.9% to +12.8%), while the
second baseline took 7.3% longer. Two identical-build intervals also
excluded a tie, so small differences remain uncertain.

The **shared demos were inconclusive**. An earlier prototype took 1.9%
longer overall. The final comparison used the [shared harness](../demo/comparison.js)
with a second candidate copy and three processes per backend. All 11,464
outputs matched. Time fell 2.7% across 16 configurations and 1.8% on the
269 of 299 blocks retained by the probe. Every interval included a tie.
Native `load` on SVG took 9.2% longer (−2.6% to +26.1%). In 123 longer
paired blocks on that case alone, time fell 0.5% (−3.8% to +1.4%).
Identical candidate copies differed by 4.0% in that follow-up.

### Form serialization and class toggles, 2026-12-30

Relative to `c02b782`, form serialization took **32.02% less time** across
20 equally weighted configurations. Each replay parsed the document, selected
the form or fields, called `serialize()` and disposed the document. The table
shows elapsed time changes computed from the median paired time ratio.
Negative values mean less time.

| Backend and loader | Disabled XML | Mixed form | Direct fields | Selects | Two inputs |
| --- | ---: | ---: | ---: | ---: | ---: |
| Pooled Wasm `load` | −61.99% | −41.26% | −45.52% | −21.33% | −14.37% |
| Pooled Wasm `loadFast` | −45.93% | −30.87% | −32.39% | −14.12% | −9.17% |
| Native `load` | −54.71% | −37.54% | −41.92% | −20.56% | −9.62% |
| Native `loadFast` | −41.78% | −27.29% | −31.79% | −11.02% | −9.24% |

Serializing 4,096 disabled XML inputs previously added 4,097 cached wrappers.
It now adds none. The mixed form repeats a named input, disabled input,
checked checkbox and textarea 100 times. Direct selection uses those same
400 controls. The select case has 100 two-option selects. All five cases
improved against both baseline copies in all four configurations. The
[nominal 95% intervals](#reading-noisy-pairs) excluded ties. Whole-class
toggles on 256 nodes ranged from 2.49% less time to 0.60% more, with a tie
inside each interval.

The **16 shared demo configurations were effectively flat** at 0.14% more
time overall. The second baseline gave 0.13% more and the probe-filtered
result was 0.19% more. Native `load` on the sitemap took 3.68% longer
(−0.04% to +6.99%) and 4.00% longer against the second baseline
(+1.51% to +7.68%). The difference reversed in a separate comparison.
Pooled Wasm `loadFast` on the sitemap took 1.74% longer (−1.59% to +7.77%).
A separate text callback loop showed no consistent sitemap benefit across
both backends and loaders, so it was left out.

Each panel used six fresh processes rotating two copies of the baseline
and one candidate through all six module loading orders. Each process ran
12 mirrored blocks per workload after warmup. The time change is
`100 × (1 / median(baseline time / candidate time) − 1)`, with geometric
means across configurations. All 172,512 final outputs matched Cheerio
1.2.0. The independent probe kept 2,867 of 2,880 blocks.
The [hosted comparison with 0.1.4](#015-reported-ci) used a later build.

### Local 0.1.5 candidate

The runtime at `abb9db0` used **3.62% less time** than the preceding
development baseline `bb27b76` across 16 demo configurations. This comparison
does not measure the change from published 0.1.4. Each percentage uses
`100 × (1 / median(baseline time / candidate time) − 1)` over paired
blocks. Negative values mean less time. The overall and per-loader
figures use the geometric mean of equally weighted time ratios.

| Backend and loader | Articles 120 | Articles 600 | Sitemap 600 | SVG 300 | Mean |
| --- | ---: | ---: | ---: | ---: | ---: |
| Pooled Wasm `load` | −2.26% | +1.15% | +0.07% | −8.38% | −2.43% |
| Pooled Wasm `loadFast` | −2.82% | −0.84% | +1.57% | −10.88% | −3.36% |
| Native `load` | −9.61% | +0.35% | −5.55% | −0.41% | −3.89% |
| Native `loadFast` | −7.13% | +0.36% | −5.99% | −6.16% | −4.77% |

Eleven medians fell. The [nominal 95% intervals](#reading-noisy-pairs)
excluded a tie for four improvements and none of the five increases.
The largest increase, Wasm `loadFast` on the sitemap, had a range of
−4.38% to +8.23%. The identical baselines differed by up to 5.96%.
The second baseline gave a 3.00% overall reduction. The independent
probe retained 1,637 of 2,304 blocks and gave a 4.04% reduction.

Each backend and loader used 12 fresh processes, rotating three independent
module graphs through all six orders. Each process ran 12 mirrored blocks
per demo after 36 warmups. Two native `loadFast` attempts timed out before
recording any timings and completed on retry. All 110,592 outputs matched
Cheerio 1.2.0. The [local checks](testing.md#html-attribute-presence-queries-2026-12-26)
cover both packages.

On 2,048 search roots, `a7fa4d9` repeated tag and attribute lookups at
each root. Resolving both names once per search fixed five slow cases.
They took 40.24–73.40% less time than `cf59e8b`, the version before
either selector change. Exact-value searches took 5.49% longer on Wasm
and 7.38% longer on native against one copy of that baseline. Against
the second copy the differences were −1.89% and +1.62%. Both original
intervals included a tie. The effect on value comparisons remains
uncertain.

### Earlier 0.1.5 development results

The supplied 0.1.5 CI reports and the local rollback of the unqualified
`2faff8d` wrapper-record change are recorded in the
[release benchmark history](history/release-benchmarks.md#015-supplied-ci-reports-for-3764dc5-e465348-and-2faff8d).
Hosted CI for the rollback commit remains unconfirmed.

The [December 25 comparison against `bb27b76`](history/performance-review-2026-12-25.md)
found consistent gains for large overlapping traversals and template-root
queries. A dense Wasm union with an attribute callback took 15.3% longer.
The [December 26 callback fix](history/attribute-callbacks-2026-12-26.md)
cut paired median time for that `load` case by 17.7% against rebuilt
`bb27b76` and 20.1% against the December 25 build. The earlier loss did
not repeat in the comparison of the two older builds.

In the [attribute follow-up](history/attribute-followup-2026-12-26.md),
pooled Wasm `load` took 2.9% less time for the constant setter and 20.4%
less for the dense callback against `bb27b76`. Native `loadFast` took
9.4% less for one callback against December 25. The full 600-article
demo remained inconclusive. Wasm SVG took 5.7% longer than the first
callback fix in one panel. The combined changes remain unqualified
for release.

## Stable `has()` target reuse, 2026-12-17

The non-string `Selection.has()` path now resolves a `NodeHandle` or selection
target once per call. Getter-backed arrays retain per-root resolution so their
observable behavior stays unchanged. A bounded pooled-Wasm screen over 2,000
section roots and one stable target measured 134.5 ms before the change and
29.3 ms after it for 120 timed calls, after a 20-call warm-up. This is a
targeted synthetic result and does not establish a general workload speedup or
the 100× goal. Direct method, benchmark workload, custom-selector and relative
`:has()` tests passed in split runner-capped batches. The single full-suite
launch exceeded the runner's 45-second and sampled RSS guard, so it was not
used as a qualification result.

## Stable `closest()` target reuse, 2026-12-17

For same-document node handles and selections, `Selection.closest()` now
resolves target membership once and reuses it while walking each ancestor.
Cross-document targets, arrays, callbacks and string selectors retain the
existing path. A bounded deep-tree screen measured 8.0 ms and 9.5 ms for the
candidate versus 19.7 ms and 27.1 ms for the original over matched repeated
walks. Shallow one-target and two-target cases were ties within a few
milliseconds. The deep result is targeted synthetic evidence, not a general
workload or 100× claim. Focused selection/package checks passed 98 cases, and
the upstream suite passed 617 cases with 14 documented skips.

## Stable `index()` target reuse, 2026-12-17

`Selection.index()` now reads the first ID directly when its target is a
same-facade selection or node array. Array getters, node handles and foreign
inputs retain their ownership and disposal checks.
A bounded 500-node screen measured 36.0 ms and 39.0 ms for the candidate versus
52.8 ms and 47.9 ms for the original over 50,000 indexed lookups. This is a
targeted synthetic result and does not establish a general workload speedup or
the 100× goal. The upstream suite passed 637 cases with 14 documented skips,
and direct lifecycle checks passed 61 cases.

## `index(array)` without a temporary ID buffer, 2026-12-17

`Selection.index(array)` validates every node but only reads the array's first
ID for its answer. For arrays with a numeric integer length up to 4,096, the
method now validates entries in order and retains the first ID without creating
a temporary `Uint32Array`. Larger or unusual lengths keep the typed-array
conversion path, using the length value already observed by `index()`. Tests
cover indexed getters, a foreign node after a valid first node, proxies with
changing or coercible lengths, and document disposal from a getter.

One bounded pooled-Wasm screen measured these raw elapsed times for repeated
lookups. The cases used the same 500-node document and returned identical
indices.

| Target array | Lookups | Before | Candidate |
|---:|---:|---:|---:|
| 1 node | 30,000 | 11.02 ms | 6.52 ms |
| 8 nodes | 20,000 | 5.10 ms | 4.33 ms |
| 499 nodes | 5,000 | 25.25 ms | 9.53 ms |
| 4,999 nodes | 500 | 21.29 ms | 19.89 ms |

These narrow synthetic measurements do not establish a general workload
speedup or a 100× result. The ordinary `inputIds()` array conversion remains
inline. A shared-helper refactor of that path showed a slower eight-node
construction screen, so it was discarded. The first duplicated fallback also
measured 33.65 ms for the 4,999-node case against 21.29 ms before the change.
The retained fallback uses the length-aware conversion helper and measured
19.89 ms in the later bounded screen. Host noise remains, so these single runs
do not establish a material change in the large-array fallback.

Separate 20,000-call no-argument `index()` screens measured 146.03 ms before
and 145.99 ms after the array path. A 10,000-call string-target screen measured
66.72 ms before and 81.86 ms after. Moving the array-only work into a helper
measured 73.18 ms for the string case and 68.62 ms for the 499-node array case,
compared with 66.72 ms and 63.52 ms for the inline version. It was not retained
because the remaining differences were unclear and it slowed the measured
array path. V8 optimized `index()` in both versions with no deoptimization
reported. These isolated timings do not establish a regression or a general
no-regression result for other `index()` inputs.

## Binary metadata trim, 2026-12-16

The release Wasm contained DWARF custom sections in addition to its function
names. Stripping DWARF while keeping `name`, `producers` and `target_features`
reduced `grovedom.wasm` from 845,943 to 779,304 bytes (66,639 bytes, 7.9%).
Gzip size fell from 209,796 to 183,682 bytes. The standard Wasm sections,
including code and data, remained byte-identical. Removing the name section as
well saved 100,262 bytes total, but was not selected because it removes Wasm
function names from diagnostic stack traces.

The native addon’s non-runtime `.symtab` and `.strtab` occupied 106,784 bytes.
Stripping them reduced `grovedom.node` from 1,389,176 to 1,282,392 bytes
(7.7%); gzip size fell from 308,618 to 285,884 bytes. Its `.text` and dynamic
symbol table were unchanged, and the stripped addon loaded and produced the
same 120-article replay output. Native stack traces lose internal C function
names in release artifacts; sanitizer and profiling builds retain symbols.

For steady-state timing, five pinned groups rotated and mirrored the original
and stripped artifacts for 60 accepted blocks per backend. Each block replayed
the authored 120-article parse/query/callback/mutation/serialization/disposal
workload; all blocks passed the independent CPU-probe filter despite sampled
sibling busy time reaching 33%. Ratios are baseline time divided by candidate
time. Wasm measured 1.012 [0.980, 1.040], with 32 faster and 28 slower blocks;
native measured 0.977 [0.959, 1.010], with 24 faster and 36 slower blocks.
The distribution-free 95% intervals bound possible slowdown at about 2.1% on
Wasm and 4.3% on native, inside the existing 5% allowance. This is a metadata
change, not an execution-code optimization.

A separate 16-block Wasm compile/instantiate/`gk_init` microbenchmark was too
noisy to qualify startup impact: its per-block ratios ranged from 0.34 to 3.01.
The median moved from 1.179 to 1.080 ms per initialization, but that apparent
gain is not established. The conservative release link flags remove only
DWARF from Wasm and static symbols from native; diagnostic builds keep both.
The package builder requires these release metadata flags in its build records.
All 3,019 test cases passed against the stripped-artifact overlay (2,968 pass,
51 skips); the release package builder also accepted the overlay and copied
both reduced binaries. The suite ran in three capped batches after its single
45-second run timed out near completion.
The full project was not relinked locally because the approved cleanup removed
the Lexbor build inputs. The Wasm linker’s `--strip-debug` behavior was
verified on a synthetic `-g` module; the measured candidates were produced by
post-link stripping. Updated release CI has not been checked.

## Cached-length iteration screen, 2026-12-16

A V8 CPU profile of 1,300 repeated two-clause relative-list queries on a
320-article page retained 250 samples; 40 landed in `relativeListQuery`.
That identifies a useful function to inspect, but does not attribute those
samples specifically to its `for...of` loops. A separate 550-replay authored
120-article profile retained 527 samples, with seven in `Selection.each`.
The callback loop was not a large sampled cost in that workload.

The trial changed the relative-list merge to cache the clause count and each
query result's `Uint32Array.length`, using indexed loops instead of nested
`for...of`. Baseline and identical-control facades retained the original
loops. On pooled Wasm, 24 mirrored blocks measured a baseline/candidate ratio
of 1.039 [0.949, 1.081]; the baseline/control ratio was 1.030. The interval
includes a tie. The 120-article authored replay measured 1.016 [0.891, 1.056]
with a 0.941 baseline/control ratio and 23/24 blocks retained. Exact ordered
relative-query IDs and authored output matched. The host samples showed
15.7% busy time on the selected CPU before the panel and 11.0% afterward; the
benchmark process was not pinned. This is an exploratory screen, not a
qualified speedup. Its temporary per-facade mode switch also remained in both
timed implementations, so it did not measure a final direct-loop source diff.

An isolated typed-array-plus-`Set.add` microbenchmark showed a 1.034
baseline/indexed ratio, but its identical-code baseline/control ratio was
1.066 and the indexed/control ratio was 0.994. That control spread overwhelms
the apparent gain. No production change was retained; the selection generator
already caches its length, and the ordinary callback iteration sampled
lightly here. Revisit only if a consumer profile identifies a hotter iterator
path or a better-controlled comparison can resolve this one.

| Source and workload | Observation | Limit |
|---|---|---|
| [December 15 sibling ordering and live attributes](history/sibling-order.md) | A 1,024-link union and rewrite ran 8.38–9.79× as fast on Wasm and 1.62–1.66× on native. | All 288 wide blocks favored the change. The slowest ordinary median was Wasm `load` HTML600, 3.8% more time; smaller regressions remain possible. |
| [December 16 dense-run follow-up](history/sibling-order.md#december-16-follow-up-dense-middle-runs) | Discarded the new helper despite 3.25–3.32× middle-run gains on Wasm and 1.54–1.66× on native. | An identical-build control failed; fast Wasm wrapper access also exceeded the 5% allowance against the older baseline. The runtime remains `1ae2ad9`. Earlier small native slowdowns remain unresolved. |
| [December 13 selection splice](#selection-splice) | Reverted the typed implementation after two correctness failures. On the restored library, processing slices ran 1.72–1.90× as fast as draining a 512-link selection. | The caller must be able to keep the original selection intact. The four general demo workloads never call `splice`. |
| [December 12 layout, transport and Lexbor review](history/transport-review.md) | The combined changes sped up the raw walk but slowed Wasm selector rollover. Eleven isolated alternatives and an adapted Lexbor build were screened separately. | None qualified. Ten alternatives and the dependency trial missed a latency limit; the remaining control was unstable. |
| [0.1.4 release CI](#014-reported-ci) | All 16 authored Cheerio comparisons exceeded 3×. | Four synthetic cases; three version comparisons favored 0.1.3. |
| [0.1.5 class and traversal changes](history/regression-review.md#final-kernel-comparison) | Collection edits and string `closest` reduced repeated work. | Compatible mixed-token edits were 13% slower than the preceding candidate. Compatible HTML120 and SVG300 were 13.5% and 29.5% slower than the original baseline. |
| [November 26 source, two loaders in one V8 isolate](history/fast-selection.md) | `loadFast` used 53% less time than `load` scanning 1,645 saved links and 17% less on the saved-page transform. | Most of the scan advantage existed before the change. The sitemap was effectively tied; warmed full-crawl ratios varied by order. |
| [November 27 scalar-write candidate](history/fast-selection.md#writing-through-a-fast-selection-2026-11-27) | Avoided 1,542 one-element arrays; fast rewrite loop used 14.5% less time. | Complete fast transform was nearly unchanged and three general fast medians were 11–16% slower. Candidate discarded. |

The November 26 timings predate the final callback and selection fixes. For
64 elements, a class callback returning `''` or `[]` now needs 64 node-type reads
instead of 128, with 64 class reads on both versions; this is an operation
count, not an elapsed-time result. See [current correctness checks](testing.md#current-qualification)
and the [consumer evidence by version](integration.md).

## CPU, JIT and allocation profile, 2026-12-16

The matching release artifacts were profiled over 700 complete authored
120-article replays on pooled Wasm and native. The Wasm V8 CPU profile retained
745 samples: tokenizer functions accounted for 113 (15.2%), `attr` for 29,
serialization for 19, and `lxb_selectors_find` for eight. No single JS or
selector-matching function dominated. The native profile retained 572 samples,
mostly on the facade's `load`, `read` and `query` stacks; this profiler did not
expose native C frames, so it cannot assign those samples to parsing versus
binding work. These are diagnostic samples, not timing comparisons.

The JIT trace optimized `attr`, `each`, `query` and `observe` without a reported
bailout. Four dependent-code invalidation notices cited changed allocation-site
tenuring feedback for `each`, `wrap` and `NodeHandle`; they do not show hidden-
class churn. The initial 64 KiB heap-sampling interval retained only 22 samples.
A second 4 KiB inspector profile over 160 replays retained 6,926 samples,
estimating 33.9 MB of JavaScript allocations. Its largest stack totals were
`inputIds` 6.49 MB, `attr` 5.43 MB, `observe` 4.97 MB, `each` 3.63 MB,
selection construction 3.08 MB and `Proxy` construction 1.23 MB. These are
sampled allocation estimates, including short-lived objects, not retained heap.
The wrapper constructor still gives handles a stable own-property shape, and
the strong cache preserves identity. No object-shape or wrapper-cache change is
supported by this profile; a parser-SIMD trial would first need matching build
inputs and a separate end-to-end measurement.

## Relative selector plan-cache screen, 2026-12-16

A targeted 320-article profile retained 663 CPU samples. `relativeListQuery`
accounted for 95 samples and Lexbor's `lxb_selectors_match_node` for 80 across
its sampled frames. The trial cached only the split clauses and relative-kind
flags for up to 32 selector strings; it did not cache DOM results. The focused
relative-list suite passed 35/35 cases on both pooled Wasm and native.

In a six-block pooled-Wasm panel, the cache measured 0.999 baseline/candidate
on the focused repeated-query replay, with 3/3 faster and 3/3 slower blocks;
the interval was 0.907–1.028. All six blocks passed the independent CPU probe,
but the panel had no identical-code arm and establishes no speedup. A preliminary
combined focused-plus-authored panel was 0.999 raw and 1.005 filtered, with only
five of six blocks accepted. The cache was discarded; clause splitting was
visible in the profile but not a material end-to-end opportunity in this test.

## Reverted selection-containment trial, 2026-12-13

The multi-root containment and simple-compound `has()` change from `17d3efb`
was reverted in `716c12c`. A follow-up Wasm CI comparison raised concerns:
compared with the earlier `992cf3a` report, the reported
`released Wasm/current` median moved from 1.067× to 1.006× for compatible
SVG300, from 1.050× to 1.022× for compatible articles600, and from 0.999×
to 0.976× for fast SVG300. These would imply 6.1%, 2.7% and 2.4% more
current time **if the reference times were constant**. Other cases moved
in both directions.

These were separate runs against the same released-Wasm reference, not a
direct `992cf3a`-versus-`17d3efb` pair. The identical-code control medians also
moved between runs, and the reports do not supply block-level uncertainty.
They raise an unresolved regression concern but do not establish that this
change caused the movement. The containment paths were removed as a
conservative qualification decision; their targeted synthetic gains do not
establish an ordinary-workload benefit. The reverted code matches `e7cc736`.
This is not evidence that the remaining library has no room to improve.

## Selection splice

**Selection splice matches `992cf3a` again.** The typed implementation in
`e7cc736` could lose a returned node to an inherited array setter. It could
also invoke a typed-array species getter after checking that the document
was live. A getter that disposed the document left the method wrapping IDs
for a dead owner. Both cases have [regression tests](testing.md#december-13-selection-splice).

### Batching with the existing API

Removing 512 links eight at a time copies 16,640 IDs into 64 ordinary arrays
and converts 16,128 IDs back to typed storage. When the caller only needs
to process the batches in order, it can avoid both conversions.

```js
const links = $('a');
for (let i = 0; i < links.length; i += 8) {
  links.slice(i, i + 8)
    .attr('rel', 'local')
    .attr('href', (_, href) => '/offline' + href);
}
```

This leaves `links` intact and `.end()` on each slice returns `links`.
Keep `splice` if the caller needs a shrinking list or an array of removed
nodes. The two loops produced identical HTML, callback order and within-batch
indices for 0, 1, 7, 8, 9, 511, 512 and 513 links.

For 512 links, the slice loop won all 72 mirrored blocks on the restored
runtime. Each process ran 12 warmups per variant and 18 blocks rotating all
six orders of the two loops and a second copy of the splice loop. Each
variant used an independent JS graph. Each batch ran two complete transforms
from parsing through disposal. We checked exact HTML after each batch.
Independent probes before, between and after the halves kept 71/72 blocks
at max/min ≤1.5. The spread in identical controls limits the precision.

| Backend and loader | Splice / slice, raw [nominal 95% bounds] | Filtered | Splice first / slice first | Splice / identical | Median batch ms, splice → slice |
|---|---:|---:|---:|---:|---:|
| Pooled Wasm `load` | 1.720 [1.545, 2.027] | 1.775 | 1.665 / 1.775 | 0.923 | 6.501 → 3.956 |
| Pooled Wasm `loadFast` | 1.830 [1.691, 2.084] | 1.830 | 1.833 / 1.828 | 1.108 | 3.835 → 1.972 |
| Native `load` | 1.834 [1.600, 1.980] | 1.834 | 1.853 / 1.815 | 0.982 | 4.086 → 2.189 |
| Native `loadFast` | 1.901 [1.538, 2.104] | 1.901 | 1.875 / 1.915 | 0.940 | 3.984 → 2.440 |

### Withdrawn typed implementation

The original profile attributed 60 of 118 samples to `splice`. The trial
used views for removals at either end, compacted a view below half capacity
and copied typed spans for middle edits. The following results describe
that withdrawn implementation.

The timed transform parsed a synthetic page, selected 512 distinct links,
repeatedly wrapped the result of `remaining.splice(0, 8)`, set `rel="local"`,
prefixed each URL with `/offline` in an attribute callback, serialized the
page and disposed the document. Every result matched the expected HTML
outside the timer. Each batch contained two complete transforms.

| Backend and loader | Baseline / new, nominal 95% bounds | Wins | Baseline first / new first | Identical control | Median batch ms, baseline → new |
|---|---:|---:|---:|---:|---:|
| Pooled Wasm `load` | 1.652 [1.265, 1.858] | 18/18 | 1.562 / 1.685 | 1.080 | 4.665 → 2.922 |
| Pooled Wasm `loadFast` | 1.468 [1.326, 1.943] | 17/18 | 1.475 / 1.447 | 0.974 | 3.948 → 2.706 |
| Native `load` | 1.610 [1.394, 1.955] | 18/18 | 1.876 / 1.406 | 0.991 | 4.381 → 2.603 |
| Native `loadFast` | 1.731 [1.470, 1.987] | 18/18 | 1.674 / 1.817 | 0.983 | 4.208 → 2.406 |

On Node 24.18.0, each process used one CPU without waiting for idle time.
After 12 warmups per variant, 18 mirrored blocks rotated all six orders of
`dbf8f97`, the change and a separate identical baseline. Each used its own
JS graph and the same release build for that backend. Ratios are medians
of paired ratios; above 1 favors the change. All 72 blocks passed the
independent probe limit (max/min ≤1.5), so raw and filtered results agree.
Adjacent blocks can be correlated; see [reading noisy pairs](#reading-noisy-pairs).

Five focused workloads also improved across all four configurations
(351/360 blocks faster, 359/360 passed the probe). Raw medians ranged from
2.46–2.76× draining the front, 2.46–3.25× draining the tail, 3.40–3.98×
replacing one of 512 nodes, 1.25–1.44× for four nodes and 3.30–4.89× for
a singleton. All 20 filtered medians still favored the change.

Instrumentation counted zero `splice` calls in the four general demo
transforms. All 16 intervals included a tie (288/288 blocks retained).
The worst observation was native `loadFast` SVG300 at 0.902 [0.766, 1.043],
or 10.8% more time, with a 0.987 control. The two orders disagreed
(1.043 / 0.766). A separate check rotated import positions across three
fresh processes, each with 12 mirrored blocks and five replays per batch.
The slowdown did not recur (1.042, 1.050, 1.023; all intervals included 1).
The four demo cases provided no evidence of a general DOM speedup.

### Review of the repair

The first attempt guarded writes to inherited numeric properties. It still
permitted the disposal hook. Fast Wasm articles600 measured 0.936× against
`992cf3a` and fast native articles600 measured 0.812× against `14535ec`.
We kept that screen separate from the repair that addressed both bugs.

The second attempt also constructed views without invoking species getters.
We compared it with `992cf3a`, `14535ec` and an identical copy of `14535ec`
in independent graphs. Four fresh processes rotated import positions for
each backend, loader and workload group. The five focused cases had 16
mirrored blocks each and the four demo cases had 32 each. The probe kept
823/832 blocks without an idle-host requirement.

- The rewrite still won 62/64 blocks against `992cf3a` (raw 1.536–1.880×).
  Removing all 512 nodes at once took 3.5–7.2% more time than `14535ec`
  across the four configurations. All four intervals included a tie.
- Compatible Wasm articles600 measured 0.931× [0.893, 1.037] against
  `992cf3a` in 32/32 retained blocks. All four process medians fell below
  one (0.938, 0.931, 0.957, 0.964). The ratio against `14535ec` was
  1.002× with a 1.021× identical control. Fast native SVG300 measured
  0.974× against `992cf3a` and 0.918× against `14535ec`.

The demo timings leave causality unresolved. The observed compatible Wasm
median exceeded the earlier 5% time allowance, and the original optimization
had two reproducible bugs. We discarded both repairs and restored the original
array algorithm, giving up the repeated-splice gain.

## Saved selection membership

For two live selections from the same document, put the singleton on the
right: `saved.is(links.eq(i))`. GroveDOM scans the saved IDs directly for
one ID. The opposite order, `links.eq(i).is(saved)`, builds a set every
time if `saved` contains multiple nodes. This advice concerns node identity;
it does not apply to CSS strings or callbacks.

On December 13, a page with 512 links alternating between local and unmarked
links produced 256 matches. With the singleton on the left, the loop built
512 sets from 131,072 IDs. Reversing the operands on the unchanged library
gave these elapsed-time ratios (original / reversed):

| Backend | `load` | `loadFast` |
|---|---:|---:|
| Pooled Wasm | 9.89× | 14.98× |
| Native | 13.84× | 18.96× |

Each replay parsed the page, selected all links and `.local`, checked
membership at each index, collected matching indices and disposed the
document. We verified the exact ordered indices outside the timer. After
12 warmups per order, all 12 alternating ABBA/BAAB blocks per configuration
favored reversal on Node 24.18.0. This synthetic loop repeatedly checks a
large selection; the ratios do not predict a general page speedup.

We also tried making the library handle either order automatically. The
first singleton shortcut had a noisy general panel (HTML600 1.001 raw,
0.942 after probe filtering; multi-node unchanged control 1.142).
Subsequent focused checks used 24 short mirrored blocks per case, rotating
the baseline, candidate and unchanged copy through all six orders. We used
elapsed time because the host often reported zero thread CPU time. We
required control drift within 10% and allowed the control's median absolute
time deviation up to 5%. Indexing the smaller selection, moving that work
into a helper, scanning up to four IDs, using `indexOf` and comparing two
singleton IDs directly each missed at least one check. For example, the
smaller-set variant took 4.1% longer on fast Wasm with the singleton on
the right (2.0% control noise). The direct comparison had unstable native
controls. We kept no runtime changes. The restored selection suites passed
150 tests per backend.

## Filtering and transfer experiments, 2026-12-13

**We rolled back every candidate.** Profiling found 3,200 repeated name
matches in `removeData`, 160,400 IDs copied for 400 `index()` calls and
194,688 bytes written one at a time for 96 attribute snapshots. Computing
the sibling index in the kernel sped up the focused case by 2.17×, but
the wider checks did not justify an ABI change. Reusing parsed names and
changing ASCII input transfer also missed timing or control limits. Copying
JSON spans helped attribute snapshots but hurt Unicode and edit workloads.

For `filter` and `not`, the most promising variant compared IDs directly
when the target set contained one distinct node. Repeated filtering of 400
nodes improved, but a four-node native case took about 12% longer. Restricting
the path to at least 16 source nodes missed the fast Wasm sitemap check.

The final cutoff checks used pooled Wasm with `load` on Node 24.18.0. Each
case ran 18 mirrored blocks rotating three separate JS graphs through all
six orders. Baseline and control matched the committed source; we excluded
an earlier setup that had copied the experimental branch into both. Each
block timed two replays per version, including parsing and disposal. The
table shows median elapsed-time ratios: baseline / candidate and baseline /
unchanged control. Values below one mean more time. The last two columns
split the candidate ratios by which version ran first.

| Minimum source size | Case | Ratio | Control | Baseline first | Candidate first |
|---:|---|---:|---:|---:|---:|
| 8 | 400 nodes, one filter/exclusion pair | 1.083 | 0.964 | 1.068 | 1.113 |
| 8 | SVG300 transform | 0.936 | 0.995 | 0.950 | 0.833 |
| 256 | 400 nodes, one filter/exclusion pair | 1.093 | 0.984 | 1.074 | 1.108 |
| 256 | Four nodes, 1,200 filter/exclusion pairs | 0.911 | 0.958 | 0.868 | 0.928 |

The SVG and four-node cases took 6.8% and 9.8% longer, respectively. Both
exceeded the control's median absolute time deviation capped at 5%. The
eight-node cutoff also had a one-node control outside the 10% limit (1.130).
SVG does not call the filter directly, and four nodes fall below the larger
cutoff. These timings failed the acceptance rule without establishing that
the new branch caused each slowdown.
See the [checks after rollback](testing.md#december-13-filtering-and-transfer-rollback).

## Library experiments, 2026-12-05

The [four selector experiments](history/library-experiments.md) produced large
focused gains but no accepted production optimization. First-result queries
reduced their fixture time by 49–53%; tag-first has by 40–44%; and nth-of prefix
reuse by 91–92%. The final custom-only combination made the general fast panel
6.1% slower (unchanged control +0.1%) and compatible saved MDN 3.8% slower
(control −1.5%). All optimization paths were removed. Release artifacts rebuilt
identically to the baseline; only diagnostics, regression cases and results stay.

## V8 JIT check, 2026-11-27

On `ba9e3b6`, eight Node 24.18.0 processes traced normal V8 tiering with
rebuilt pooled Wasm (`--trace-opt --trace-deopt --trace-wasm-compilation-times`).
Six exercised a 512-link scan, class callbacks and parent selectors: each
loader alone, then all four combinations of two live documents. Two more ran
the [HTML, sitemap and SVG workloads](../demo/workload.js), one per loader.
`eq`, `attr` and the class-edit helper reached TurboFan. Opening a second
document triggered 9 bailouts with the same loader and 14–18 when switching
loaders. None of the eight traces reported a bailout or code invalidation in
either steady block. The separate final identity check did trigger a Proxy
getter bailout in runs using the compatible loader.

An inlining trace showed that V8 inlined `eq()` into the scan but declined
`attr()`. Moving its object setter to a helper reduced `attr` from 651 to
354 bytecode bytes and let V8 inline it too. On a saved, processed MDN page
with 1,623 links, this split won all four fast-mode comparisons in fresh
processes. In the same-isolate check (12 ABBA/BAAB blocks, opposite warmup
orders), median split/original time was **0.956 fast and 1.138 compatible**;
identical-code controls were **1.046 and 1.131**, respectively. Every href
and all four serialized replay outputs matched Cheerio. The apparent fast
gain and adverse compatible result did not establish a benefit across loaders.
The split was discarded; these measurements do not cover a full crawl.

## Offline consumer comparisons

<a id="complete-mdn-replay-2026-11-26"></a>
<a id="015-usage-informed-optimization-2026-11-25"></a>

The [36-run replay](history/usage-profile.md#complete-mdn-replay-2026-11-26)
measured the [original November 25 candidate](history/usage-profile.md#015-usage-informed-optimization-2026-11-25).
The [49-run follow-up](history/regression-review.md#complete-consumer-replay-with-the-final-kernel)
compared it with the repaired source. Paired application timings favored the
repair by 8.8% with `load` and the preceding candidate by 5.7% with `loadFast`,
with substantial control variation. A [direct fresh-process comparison](history/fast-selection.md#direct-check-against-november-25)
of the later fast selection against November 25 found +0.2% elapsed and +2.8% CPU;
it did not reproduce the 5.7% elapsed slowdown.

## 0.1.4 reported CI

The [November 15 release receipt](history/release-benchmarks.md#014-release-ci)
preserves **36 supplied rows / 800 retained paired blocks**, comparing 0.1.4 with
then-published 0.1.3 and Cheerio 1.2.0. All release CI jobs were reported
passing for the corrected `aaf989b` release before npm publication. The
table itself embeds no commit or artifact identity.

Version 0.1.4 was faster in five of eight paired medians. In the other three,
the elapsed-time ratios (0.1.3 / 0.1.4) were **0.982×** for compatible sitemap,
**0.967×** for fast sitemap and **0.962×** for fast SVG.
All sixteen Cheerio comparisons exceed 3×, ranging from **3.006× to 7.426×**.
Identical-code controls span **0.988–1.054×**. All displayed complete blocks were
retained, and displayed raw/filtered medians agree. These authored-workload
results do not establish universal gains, non-regression or complete-consumer
performance; no control normalization or cross-workload average is supplied.

The [corrected development receipt](history/release-benchmarks.md#014-corrected-development-ci)
retains a separate **36 rows / 844 blocks**, with six favorable version medians
and controls of 0.987–1.121×. The [earlier `5026b83` receipt](history/release-benchmarks.md#014-development-ci)
retains **36 rows / 1,013 blocks** and predates the decoder correction. Each
table keeps its own adverse observations and qualification limits.

## Hosted CI and browser demo

CI compares the verified package, npm latest and pinned Cheerio's default and
htmlparser2 parsers. Both current `load()` and `loadFast()` receive those paired
comparisons and a matching identical-code control; a separate pair measures
compatible/fast directly. The report identifies the current mode in every row.
Both modes and all pairs share the existing job deadline. The browser demo
continues to use compatible `load()`. CI and the demo share `demo/workload.js` and
`demo/comparison.js`: HTML120/600, XML sitemap600 and SVG300, covering parse,
queries, callbacks, edits, traversal, serialization and disposal.

| Setting | CI | Browser demo |
|---|---|---|
| Budget | Two-minute target; measurement ends 105 seconds after the first step; three-minute infrastructure timeout | Thirty seconds, excluding download/initialization |
| Setup | Artifact install, initialization and warmup share the budget; setup exhaustion fails | Versioned jsDelivr Cheerio 1.2.0 URLs; transitive versions can differ from npm |
| Warmup and samples | Twenty replay warmups, 30 probe warmups; two replays per sample | Same paired comparison implementation |
| Output | Every replay verified outside the timer | Every replay verified outside the timer |

The first warmup establishes the expected output. Each mode has two
byte-identical copies of the **complete JS graph** with separate heaps and
feedback. Setup stays outside timing. Ordinary comparisons use one copy per
half of a mirrored block. The graph leading the block rotates independently
of the ABBA/BAAB order. Direct control rows compare the two fixed copies.
The JSON records graph names for both halves in `block.graphs`. All variants
share one process, so GC and compilation can still affect the ratios.

In the three supplied December reports, all 24 filtered identical-code
medians favored the primary graph. With the old schedule each current graph
ran 40 timed replays per case per complete CI round, compared with eight
for its identical control. The revised schedule gives each copy 24, with
16 each for the release and both Cheerio parsers. It preserves the total
work per round. The old counts show unequal exposure, but do not establish
how much of the difference came from warmup, compilation or scheduling.
Compare commits under the same schedule.

Keep all raw and incomplete blocks. Filtering accepts only complete blocks with
positive finite probe readings and independent max/min ≤1.5. Invalid case labels
or nonpositive/nonfinite durations fail. Report paired medians, order breakdowns,
retained counts and controls. CI requires three complete blocks per pair
and case. Its summary also shows [nominal 95% bounds](#reading-noisy-pairs)
for the filtered medians when at least six blocks remain.
There is no control normalization or CI speed threshold. Reports include package
versions, Wasm hashes and the resolved lockfile.

The arithmetic probe is separate from clock calls. A 150-call Node 22/24 check
observed 150 loop-exit deoptimizations before that correction and none afterward.
This repairs the probe without explaining DOM regressions or reclassifying old
results. Hosted diagnostics do not replace fresh-process qualification.

## Short checks

Start with source analysis and CPU/allocation profiles. Use timing to confirm a
concrete finding or fix; an idle host is not a prerequisite for diagnosis.

- Fix inputs, options, groups, batches and stopping rules before measurement.
  Never extend or replace a panel to obtain a pass.
- Include recurring allocation, encoding, callbacks, serialization, disposal and
  in-batch GC. Preload inputs; exclude startup, IPC, disk and network.
- Use matching JS/binaries, independent graphs, mirrored/rotated orders and
  identical-code controls. Keep unrelated work out of timing windows.
- Record activity and inherited affinity. Any admission rule or independent
  probe filter belongs to the declared protocol; quiet admission cannot rule out
  JIT/GC drift, and later unfiltered runs do not rewrite earlier filtered results.
- Preserve raw/incomplete results. Never filter by candidate times, normalize by
  controls or combine protocols. Report raw/filtered ratios, counts, controls,
  order groups and batch duration; invalid controls or incomplete data cannot pass.

The [historical records](history/README.md) identify protocols and thresholds
used at earlier checkpoints. Compare ratios only within the same protocol.

### Reading noisy pairs

The window, short and demo/CI JSON reports count faster, slower and tied
**blocks** separately for raw and filtered results. Ratios above one favor
the candidate (second variant for a local pair, current mode in the demo).
`medianInterval95` uses nominal 95% sign-test bounds on the median ratio,
with at most 2.5% binomial probability per tail. Fewer than six blocks give
`null`; six give the full range. Adjacent blocks can share GC, compilation
and scheduling effects. These are per-comparison diagnostics. A range
spanning 1 leaves direction unresolved and can include a material slowdown.

In 13 of 66 identical-code comparisons from the [December 12 screens](history/transport-review.md#isolated-screens),
the raw median implied over 5% more time. Six were among the 22 comparisons
at or below 15% sibling activity. All 66 six-block intervals included 1.
Multiplying one side's recorded times by 1.10, 1.25 and 1.50 put the
entire interval below 1 in 19, 59 and 65 comparisons respectively. This
checks sensitivity to artificial slowdowns; it does not requalify patches.

Two December 13 HTML120 checks used independent JS graphs, the same pooled
Wasm binary, two replays per batch and 12 blocks each. All passed the probe.
Separate processes (`window`, 12 warmups, 25.3% sibling activity) gave
0.968 [0.878, 1.145]. One process (`short`, 200 warmups) gave 0.940
[0.870, 1.163], with opposite directions by order (0.927 and 1.037).
Both compared identical code.

## Harnesses

The local window and short runners check every warmup and timed output
against the initial output, including changes that preserve the string
length. They time each page through disposal, then verify it before starting
the next page to avoid holding a batch of outputs. Earlier timings used
one timer per batch. Keep the two protocols separate.

- `bench/window.mjs`: default `--busy=record` samples activity once per group,
  pins every variant to the same CPU and runs regardless of load. Set
  `--cycles=1..6` up front (default one; six rotations with two variants give
  12 mirrored blocks). Use 1–3 groups, 1–100 warmups and 1–8 replays per
  batch. The 15% threshold (`--max-busy-percent=0..100`) is informational by
  default. Explicit `--busy=stop`, `--busy=pause --max-pauses=3` and
  `--busy=run` retain the stop, bounded pause and retry policies. Completed
  blocks save atomically. Busy stops exit 2. Each group records the rotated
  import order, including alternating starts for two variants. Malformed
  probe pairs exclude a block from filtered results while preserving it raw.
- `bench/phase-profile.mjs`, `bench/consumer-profile.mjs` and `bench/fragment-profile.mjs`
  attribute work. Native ticks are reference-clock ticks, not retired core cycles.
- `bench/run.mjs`, `bench/process.mjs` and `bench/short.mjs` cover authored and
  historical comparisons. Bound counts and inspect actual release imports/features.
- [Developer diagnostics](../diagnostics/README.md) stay outside packages.
  Keep raw profiles and machine-specific manifests outside Git.
