# Performance evidence

The adoption target is **at least 3× current Cheerio** for the complete required
DOM workload, including bindings, callbacks, serialization and disposal, while
also beating the fastest compatible Cheerio/parse5 or htmlparser2 configuration.
Pooled Wasm on Node is primary. This target does not describe whole-downloader or
browser speed; production input weights remain unvalidated.

## Current result

**Current full-scope non-regression and production adoption remain unverified.**
Experimental 0.1.4 is published; 0.1.5 is under development.
[Correctness qualification](testing.md#current-qualification) and
authored-workload timings answer separate questions.

The [same-VM fast-mode comparison](history/fast-selection.md) used both
loaders from one initialized package. Fast mode used 53% less elapsed time on
the saved 1,645-link scan and 17% less on the saved-page DOM transform; the
XML sitemap was effectively tied. It also finished the warmed full crawl
sooner in both balanced orders, with a wide spread. The earlier **5.7%**
compared two fast-mode builds in separate processes, not the two loaders.
A [direct fresh-process rerun](history/fast-selection.md#direct-check-against-november-25)
against that same November 25 source measured **+0.2% elapsed and +2.8% CPU**
for the November 26 fast mode; the original elapsed slowdown did not reproduce.
These timings predate the November 27 fixes for callback results and inherited
properties. On 64 elements, an `addClass` callback returning `''` or `[]` made
64 node-type reads after the fix, down from 128, with 64 class reads in both
versions. That is an operation count; elapsed performance was not remeasured.

The 0.1.4 [style/wrapper](history/operation-reuse.md),
[kernel](history/kernel-work-reduction.md) and
[namespace/selection](history/selection-and-namespace-reuse.md) records preserve
scoped gains, adverse observations, control drift and incomplete panels.
The direct byte-input shortcut was withdrawn after decoder regressions, so its
earlier speed and capacity benefits no longer apply to current source.

The [regression review](history/regression-review.md#final-kernel-comparison)
measures the corrected 0.1.5 paths. The November 25 candidate buffered class
edits past a required read and could flush too early on a stopped `closest`.
Current source restores both boundaries. On the matched class exercise its
32,000-byte edits used 45% / 34% less elapsed time than that candidate
(compatible / fast); compatible mixed-token edits had a 13% slower median.
Six of eight general medians favored the repair over HEAD; compatible HTML120
and SVG300 were 13.5% and 29.5% slower. The [49-run complete consumer replay](history/regression-review.md#complete-consumer-replay-with-the-final-kernel)
was 8.8% faster / 5.7% slower than the November 25 candidate, with large
identical-code variation. A subsequent JS-only correction to named class
toggling had [slower ordinary-toggle medians](history/regression-review.md#final-named-toggle-correction)
in both modes and block ranges crossing parity. No broad non-regression claim follows.

Keep Cheerio as the consumer default and `loadFast()` opt-in. Published-package
qualification, the complete required DOM comparison and sustained memory remain separate work.
[Bounded MDN evidence](integration.md#bounded-mdn-013-evidence) uses 0.1.3 and
does not qualify the published 0.1.4 package.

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

## Complete MDN replay, 2026-11-26

This panel measured the **November 25 candidate before the regression repair**.
It showed a modest fast-mode improvement and no established compatible-mode
gain. The [follow-up review](history/regression-review.md) records the corrected
source separately. The retained MDN
0.7.5 runtime uses engine `1cb129965d6ffac1793d85437d3906d2ff0f8a94`,
`SingleThreadDownloader`, concurrency 12 and depth 8. It runs twelve roots in
eight stages through one real MDN factory, including its full hook chain,
generated content, DOM processing, serialization, publication and cleanup.
Only the supplied DOM loader changes. Engine `4151d03`, its proposed downstream
optimizations and MDN adoption are **not** measured here.

All **36 timed runs**, plus three preceding profiling runs, pass the frozen
oracle: 145 original responses / 2,673,625 encoded bytes, 197 exact files /
8,021,312 output bytes, 165 publications, 159 outcomes, 2,842 distinct discovery
tuples / 3,155 occurrences and 1,846 frontier URLs. Independent installed-link
checks and complete downloader/transport cleanup pass; there are no live network
calls. These are source-level consumer checks, not installed-package or browser
qualification, a whole-locale crawl, or a network-latency benchmark.

The protocol was fixed before timing: six fresh-process blocks, six variants
per block, no filtering/retries/extensions/control normalization. For variants
A=Cheerio 1.2.0, B=HEAD `load`, C=candidate `load`, D=HEAD `loadFast`, E=candidate
`loadFast`, F=identical HEAD `load` control, the first order is A B F C E D;
each subsequent block advances every letter modulo six. Each variant occupies
every position once. The control uses the same HEAD files in another process.
Both GroveDOM source snapshots reside on the same scratch filesystem.
Node 24.18.0 JIT uses 128/4 MiB V8 spaces, pooled release Wasm, natural GC,
disabled compile cache, inherited CPU-0 affinity, a 45-second runner deadline
and a 512 MiB sampled RSS stop. There is no Inspector, forced GC, disk-cache
flush or idle-host admission during timing. Host activity was recorded, not
used to reject samples. The retained consumer requires the larger V8 setting.

**Application** time is startup-plus-crawl plus downloader disposal: it includes
MDN/parser imports, Wasm initialization, all eight crawl stages and filesystem
publication. The replay's ordinary identity/discovery assertions remain inside
the crawl. **Core** starts at the first downloader `start`, after imports/setup.
**Node to idle** additionally includes static harness imports, fixture preparation,
final output verification, guard cleanup and result writing, through `beforeExit`;
it excludes the last summary write and OS process exit. This extra harness work
is not downloader work. Fixture preparation takes 1.248–1.680 seconds and final
verification 0.121–0.221 seconds across the timed runs. Disposal is 0.87–1.76 ms.

Absolute values are milliseconds, median [minimum–maximum] across six processes;
core shows its median only. CPU is total process CPU, including background
threads, and can exceed wall time. These are descriptive ranges, not confidence
intervals.

| Variant | Application ms | Application CPU ms | Core ms | Node to idle ms |
|---|---:|---:|---:|---:|
| Cheerio | 2916.0 [2795.8–3355.8] | 4593.8 [4437.5–5328.1] | 2428.3 | 4388.0 [4253.3–5049.9] |
| HEAD load | 1773.5 [1568.7–7637.7] | 2468.8 [2343.8–3078.1] | 1264.2 | 3300.1 [3060.7–9179.1] |
| Candidate load | 1949.0 [1562.2–4108.0] | 2531.3 [2390.6–2875.0] | 1375.9 | 3561.5 [3033.7–5634.9] |
| HEAD loadFast | 1738.1 [1608.2–2987.1] | 2593.8 [2328.1–2937.5] | 1204.8 | 3349.2 [3086.8–4916.1] |
| Candidate loadFast | 1642.0 [1535.0–1880.7] | 2421.9 [2250.0–2812.5] | 1111.3 | 3197.1 [3058.8–3418.3] |
| Identical HEAD load control | 1703.2 [1566.5–2938.7] | 2593.8 [2328.1–2812.5] | 1182.1 | 3301.3 [3037.1–4535.7] |

The following are medians [minimum–maximum] of **within-block ratios**, not
ratios of the absolute medians above. Lower favors the numerator. Order columns
show numerator-first / denominator-first application-ratio medians.

| Numerator / denominator | Application ratio | CPU ratio | Core ratio | Node-to-idle ratio | Order medians |
|---|---:|---:|---:|---:|---:|
| Candidate / HEAD load | 1.044 [0.239–2.588] | 0.998 [0.822–1.179] | 0.973 [0.564–3.352] | 1.023 [0.383–1.841] | 0.956 / 1.082 |
| Candidate / HEAD loadFast | 0.941 [0.577–1.004] | 0.954 [0.899–0.993] | 0.914 [0.509–0.994] | 0.948 [0.685–1.004] | 0.954 / 0.887 |
| Identical control / HEAD load | 1.039 [0.217–1.152] | 1.024 [0.843–1.096] | 1.014 [0.515–1.137] | 1.012 [0.351–1.110] | 0.987 / 1.092 |
| Cheerio / candidate load | 1.631 [0.681–1.804] | 1.858 [1.620–2.105] | 1.909 [0.633–2.193] | 1.323 [0.755–1.406] | 1.186 / 1.641 |
| Cheerio / candidate loadFast | 1.823 [1.595–1.949] | 1.920 [1.833–1.993] | 2.224 [1.865–2.398] | 1.392 [1.308–1.499] | 1.927 / 1.798 |
| Candidate loadFast / load | 0.903 [0.378–1.028] | 0.948 [0.873–1.111] | 0.885 [0.292–1.064] | 0.953 [0.544–1.008] | 0.973 / 0.832 |

The observed new/old fast-mode medians use 5.9% less application elapsed time
and 4.6% less CPU; compatible mode is 4.4% slower in elapsed time with nearly
flat CPU. The identical-code control's large range and order differences prevent
a strong small-gain/non-regression claim. Retained adverse observations include
HEAD load's 7.638-second run (5.411 seconds in startup), candidate load's
4.108-second run (3.613 seconds in core), and the first fast pair at 1.004.
No cause for those delays was established. All 36 application readings remain
below so these delays cannot disappear into a favorable aggregate.

| Block | Cheerio ms | HEAD load ms | Candidate load ms | HEAD fast ms | Candidate fast ms | Identical control ms |
|---|---:|---:|---:|---:|---:|---:|
| 1 | 3309.6 | 2550.5 | 2789.5 | 1709.9 | 1717.1 | 2938.7 |
| 2 | 3355.8 | 1912.8 | 2069.0 | 2987.1 | 1722.1 | 2089.1 |
| 3 | 3000.6 | 7637.7 | 1829.0 | 1998.4 | 1880.7 | 1658.5 |
| 4 | 2817.4 | 1634.2 | 1562.2 | 1766.3 | 1566.8 | 1574.9 |
| 5 | 2795.8 | 1587.5 | 4108.0 | 1648.4 | 1552.0 | 1566.5 |
| 6 | 2831.4 | 1568.7 | 1577.4 | 1608.2 | 1535.0 | 1748.0 |

Compared with Cheerio, the paired application ratios favor this candidate's compatible
and fast modes by 1.63× and 1.82× at the median. Including fixture/verification
overhead gives 1.32× and 1.39×. Neither is the complete-DOM 3× adoption metric.
Process peak-RSS medians are 217.9 MiB for Cheerio and 179.7/180.2 MiB for the
two candidate modes; these fresh-process peaks do not establish sustained memory.

Preceding Inspector profiles identify shared module-file lookup, URL parsing/
construction, resource creation and MDN redirect work, alongside GroveDOM queries.
They do not isolate the speed contribution of each library change. The first
candidate diagnostic loaded JS from the checkout and took 7.849 seconds, with
6.551 seconds in startup. A diagnostic after placing both source graphs on the
same scratch filesystem took 1.810 seconds; Cheerio's diagnostic took 3.247
seconds. These instrumented observations were not admitted to the timed panel
and do not establish a filesystem explanation for its delays.

Baseline source is `1209e924d3a161abd9797678c92f4ac57e59dc13`; candidate runtime
diff SHA-256 (`git diff --binary HEAD -- native src`) is
`976ad04dfbb861e611edcf59d2c5f77a053995d6c343a12fd8bdeabe0d2e57ac`.
Fresh O3/ThinLTO Clang 19.1.7 builds use the pinned Lexbor/sysroot inputs.
This panel's Wasm artifacts differ from the earlier panel's hashes:
HEAD 841,704 bytes, `f7aaa171e523125030377b3164aeabe33dec5f99210b7cc0d05587ee14ce8833`;
candidate 845,349 bytes, `3d250478a260fb03de64217e27826989786af260738ffce7c3a36f50d5ae0327`.
The retained dataset SHA-256 is
`ec2ade35e26c9c7c657cc7c19345849558aa1832c134044b66b8d5f73a0b98b2`;
reviewed discovery witness SHA-256 is
`238e440eedc1495d7d4f60afaee8df1720b70e46bfa80d6dc8b42b3c047e2c06`.
The original MDN runtime/data were read only. Task-owned harness copies, builds,
outputs, profiles, raw timings and runner receipts are removed after this record.

## 0.1.5 usage-informed optimization, 2026-11-25

This superseded local candidate is based on `1209e92`, informed by MDN
`eca075b` and engine `4151d03`. It retains three changes: a necessary parent
atom in existing child-selector guards, ordered kernel commands for fixed-string
class additions/small removals, and kernel traversal for string `closest`.
The shared facade, callback ordering, strong wrapper cache and ownership stay
as described in [design](design.md). No out-of-order scheduler was added.

The focused profile used four original English responses from the retained
`pipeline-en-four` HTTP collection: Canvas Drawing_shapes (200,800 decoded
bytes), input/month (212,610), Array/isArray (166,593), and CSS display (375,282).
The slice runs actual MDN removal and new-interactive-example transforms, an
extraction of the current engine source-selection/read/write loop with its
empty-row tag reuse, MDN's link-type hook, deterministic URL replacements,
external-link postprocessing, serialization and disposal. CSS processing is an
identity read/write. Networking, the rest of the hook chain, BCD, generated
playgrounds and offline browsers are excluded. This is not a complete MDN or
engine replay; its results do not qualify a published package.

Diagnostic native profiling preceded uninstrumented Wasm timing. Parent guards
reduced general guard validations from 4,507→1,538 / 7,899→2,012 /
2,938→1,204 / 24,815→5,449 in those four slices. Boundary calls only fell by four
per page (780→776 / 1,586→1,582 / 795→791 / 5,045→5,041).
In repeated exercises, class calls fell 7,204→4 and closest calls 16,803→15;
the interactive-selector exercise fell from 96,980 to 60 guard validations.
These are work counts, not timing multipliers. Some diagnostic query times
rose despite lower counts; no native speed claim follows.

The final panel uses pooled release Wasm, Node 24.18.0 JIT, old/semi spaces
64/4 MiB, a 45-second per-process limit and sampled RSS stop at 192 MiB.
Clang 19.1.7 builds use O3/ThinLTO and matching JS/binaries. Each mode/group has
its own process; original, candidate and byte-identical original control have
separate complete JS graphs and heaps. Imports/initialization/input reads are
outside timing. Each row has sixteen warmups per loader, then six complete
blocks of two opposite-order halves, six full replays per sample. Each half
also measures an original/control pair; pair/control order rotates by block.
All replay outputs are checked against Cheerio 1.2.0 outside timing. There is
no filtering, control normalization, extension or dropped block: all 30 rows /
180 blocks completed. Affinity was inherited CPU 0; host activity and process
CPU readings were recorded, without an idle-host admission rule.

Ratios below are **candidate elapsed / original elapsed** (lower is better),
with median [minimum–maximum] across six blocks. Order medians are original-first
/ comparison-first, separately for candidate and control. Batch ranges include
all timed variants. These are descriptive observations, not confidence intervals.

| Mode / workload | Candidate/original | Identical control/original | Order medians: candidate; control | Six-replay batch ms range |
|---|---:|---:|---:|---:|
| load / Drawing_shapes | 1.022 [0.980–1.051] | 0.985 [0.872–1.166] | 0.994/1.021; 1.045/0.932 | 42.3–69.8 |
| load / month | 0.968 [0.860–1.122] | 1.011 [0.936–1.172] | 0.982/0.962; 0.987/1.101 | 62.8–95.1 |
| load / isArray | 0.970 [0.895–1.085] | 1.034 [0.839–1.166] | 1.080/0.837; 0.979/0.989 | 34.0–52.2 |
| load / display | 0.934 [0.884–0.958] | 1.000 [0.911–1.073] | 0.920/0.947; 0.990/1.002 | 162.3–293.2 |
| load / classLong | 0.583 [0.513–0.642] | 1.008 [0.933–1.051] | 0.574/0.591; 0.994/0.997 | 27.4–66.1 |
| load / classSingle | 0.295 [0.277–0.302] | 0.960 [0.877–1.021] | 0.301/0.288; 0.899/0.998 | 7.1–33.4 |
| load / attributeReads | 0.959 [0.882–1.040] | 1.021 [0.928–1.100] | 1.000/0.919; 1.011/0.998 | 10.2–13.9 |
| load / selectors | 0.354 [0.321–0.396] | 1.002 [0.913–1.063] | 0.359/0.350; 1.005/0.969 | 40.8–149.5 |
| load / classes | 0.155 [0.129–0.174] | 1.069 [0.913–1.109] | 0.133/0.150; 1.090/1.024 | 6.2–63.8 |
| load / closest | 0.249 [0.217–0.274] | 1.067 [0.796–1.311] | 0.226/0.238; 1.081/1.114 | 5.6–35.1 |
| load / scalar | 0.996 [0.770–1.133] | 1.067 [0.830–1.400] | 0.937/1.017; 1.053/1.109 | 11.2–18.6 |
| load / articles-120 | 1.073 [0.580–1.684] | 1.110 [0.730–1.181] | 0.868/1.229; 0.993/1.136 | 8.8–22.4 |
| load / articles-600 | 1.154 [0.897–1.283] | 1.082 [0.917–1.154] | 1.095/1.114; 1.116/0.974 | 41.6–66.5 |
| load / sitemap-600 | 1.175 [0.935–1.282] | 0.907 [0.801–1.359] | 1.187/1.112; 0.892/1.027 | 8.5–24.7 |
| load / svg-300 | 1.090 [0.829–1.208] | 1.095 [0.878–1.193] | 1.106/1.076; 1.065/1.012 | 4.6–10.0 |
| loadFast / Drawing_shapes | 0.988 [0.968–1.122] | 0.950 [0.894–1.103] | 1.011/0.993; 0.933/0.974 | 37.9–53.7 |
| loadFast / month | 0.933 [0.859–0.983] | 0.974 [0.941–1.072] | 0.959/0.923; 0.998/1.033 | 49.2–68.7 |
| loadFast / isArray | 1.017 [0.947–1.069] | 1.016 [0.966–1.062] | 1.046/0.989; 1.034/1.027 | 29.3–39.6 |
| loadFast / display | 0.951 [0.859–0.999] | 1.025 [0.974–1.045] | 0.972/0.927; 1.006/1.054 | 120.6–149.5 |
| loadFast / classLong | 0.543 [0.496–0.660] | 1.069 [0.917–1.146] | 0.599/0.519; 1.052/1.067 | 27.2–67.0 |
| loadFast / classSingle | 0.276 [0.203–0.405] | 0.966 [0.865–1.233] | 0.291/0.269; 0.963/1.036 | 5.1–34.5 |
| loadFast / attributeReads | 1.036 [0.962–1.422] | 0.995 [0.788–1.183] | 1.214/0.881; 1.047/0.901 | 7.0–15.1 |
| loadFast / selectors | 0.375 [0.326–0.419] | 0.966 [0.842–1.065] | 0.394/0.357; 0.981/1.010 | 41.5–200.8 |
| loadFast / classes | 0.184 [0.139–0.205] | 0.985 [0.757–1.185] | 0.175/0.182; 0.948/0.967 | 6.2–54.0 |
| loadFast / closest | 0.232 [0.186–0.329] | 1.001 [0.805–1.114] | 0.250/0.219; 1.054/0.887 | 5.6–34.6 |
| loadFast / scalar | 0.980 [0.895–1.063] | 1.109 [1.016–1.249] | 1.010/0.988; 1.068/1.117 | 7.7–13.8 |
| loadFast / articles-120 | 1.125 [0.729–1.689] | 1.098 [0.922–1.238] | 1.056/1.162; 1.134/1.002 | 8.0–24.9 |
| loadFast / articles-600 | 1.003 [0.889–1.343] | 1.109 [0.784–1.245] | 1.014/0.967; 1.210/0.989 | 38.1–64.7 |
| loadFast / sitemap-600 | 1.063 [0.929–1.247] | 1.010 [0.842–1.223] | 1.067/1.034; 1.017/0.988 | 8.6–12.8 |
| loadFast / svg-300 | 1.054 [0.578–1.440] | 1.032 [0.827–1.321] | 1.040/1.072; 1.032/1.032 | 4.5–15.9 |

The targeted compatible-mode medians correspond to about 2.8× for repeated
interactive filtering, 6.4× for collection class edits and 4.0× for repeated
closest. Long and singleton class exercises also improve. The saved display
slice uses about 5–7% less elapsed time across the two modes; other saved pages
are mixed. **All eight general-workload medians are slower**, by 0.3–17.5%.
Controls and order groups also vary substantially, including a 1.109 fast
scalar control whose entire block range exceeds 1.0. This panel does not
establish general non-regression, a complete-consumer gain or the 3× adoption
target. The adverse general results remain unresolved; they were not discarded
or explained away by the controls.

Exercise definitions: `selectors` filters the saved display page's code nodes
twenty times with MDN's four-branch HTML interactive-example selector; `classes`
updates 300 anchors six times; `closest` walks 100 five-level trees twelve times.
`classLong` edits one 32,000-byte class value twelve times; `classSingle`
performs 1,000 add/remove pairs on one node. `attributeReads` reads href/class
2,000 times; `scalar` alternates 2,000 href reads/writes. General cases are the
unchanged [shared workload](../demo/workload.js). All include parse and disposal;
saved slices and class/general exercises serialize, while the selector, closest
and scalar loops consume numeric results.
The [structure diagnostic](../bench/structure-profile.mjs) now retains small
class/closest/child-guard probes; its 33 checked shapes pass against Cheerio.

Separate screening panels used twelve warmups and eight alternating pairs of
six replays, with no identical-code control. They guided selection and do not
replace the final panel. Each entry below is median [pair minimum–maximum];
unfavorable and inconclusive observations are retained.

| Screen | Reference | Observations |
|---|---|---|
| Parent guard | Original | Drawing 1.009 [0.759–1.194]; month 0.920 [0.822–1.247]; isArray 0.906 [0.702–1.217]; display 0.957 [0.880–1.085]; selectors 0.365 [0.262–0.447] |
| Class/closest fusion | Original | classes 0.184 [0.107–0.252]; closest 0.276 [0.130–0.363] |
| Fusion plus scalar read packed through empty observe | Original | attributeReads 1.160 [0.929–1.362]; scalar 0.964 [0.632–1.099]; packed transport withdrawn; this screen is not an isolated ablation |
| Secondary attribute-value guard | Fusion | Drawing 0.947 [0.890–1.076]; month 1.045 [0.967–1.179]; isArray 0.952 [0.858–1.356]; display 1.115 [0.948–1.256]; selectors 1.053 [0.870–1.123]; withdrawn |
| Separate class dispatch, investigated after the general panel | Fusion | classLong 1.156 [0.814–1.292]; classes 0.958 [0.823–1.324]; HTML120 0.927 [0.750–1.135]; HTML600 1.078 [0.902–1.324]; sitemap 0.962 [0.862–1.379]; SVG 1.008 [0.463–2.600]; withdrawn |

The dispatch experiment tested an inlining hypothesis. Wasm inspection refuted
that explanation: the retained build already inlines the mutation helper;
separating dispatch instead introduced calls. It neither established the cause
of the general slowdown nor produced a consistent improvement. The final
rebuild is byte-identical to the measured fusion candidate. An initial dispatch
screen had a duplicate harness binding and stopped before execution; its fixed
run is the one reported above. Initial corpus preparation selected zero records
and failed its four-page assertion; selection was corrected before profiling
or timing. Neither setup failure produced a DOM result or timing sample.

Release Wasm grew from 841,713 to 845,356 bytes (+0.43%). SHA-256:
original `6a7a718b5dd168776f3d9ac9751495c5c18d4328e41e29b6aa0c2902e83408c7`;
candidate `52bb365f9b6bc217c3b95a7ffc6c8a032d610cb9188774bed712bb7c13b7c544`.
[Correctness checks](testing.md#015-usage-informed-optimization) apply to this
candidate. Per the workspace retention rule, task builds, source copies,
raw profiles/timings and runner receipts are removed after this concise record;
the original MDN HTTP collection remains in its own workspace.

## 0.1.4 reported CI

The [November 15 release receipt](history/release-benchmarks.md#014-release-ci)
preserves **36 supplied rows / 800 retained paired blocks**, comparing 0.1.4 with
then-published 0.1.3 and Cheerio 1.2.0. The user reported all release CI jobs
passing in the corrected `aaf989b` release context, then confirmed npm
publication. The table itself embeds no commit or artifact identity.

Five of eight release/current medians favor current. Compatible sitemap,
fast sitemap and fast SVG retain adverse ratios of **0.982× / 0.967× / 0.962×**.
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

## Earlier evidence

Each record keeps its own protocol, inputs, controls, adverse results and
qualification limits. Do not combine receipts or infer current performance from
historical checkpoints. Full tables and implementation investigations are
indexed in [history](history/README.md).

| Checkpoint | Detailed evidence and limits |
|---|---|
| <a id="013-reported-ci"></a><a id="release-ci-2026-11-02"></a>0.1.3 release CI | [36 rows / 759 retained blocks](history/release-benchmarks.md#013-release-ci); fast sitemap release ratio 0.991×, compatible HTML120/htmlparser2 2.996× |
| <a id="development-ci-2026-11-01"></a>0.1.3 development CI | [36 rows / 1,180 of 1,210 blocks](history/release-benchmarks.md#013-reported-ci); XML/SVG mode differences remain smaller than control offsets |
| <a id="012-read-paths-and-remote-comparisons"></a>0.1.2 read paths and remote comparisons | [711 of 1,024 focused blocks; preceding 120 of 122 comparisons](history/read-performance.md); incomplete groups, near-parity consumer results and unfavorable observations retained |
| <a id="012-reported-ci-runs"></a>0.1.2 CI | [Release receipts](history/release-benchmarks.md#012-reported-ci) and [development receipts](history/development-benchmarks.md#012-reported-ci-runs); SVG/htmlparser2 remains below 3× in the later release table |
| <a id="012-api-optimizations"></a>0.1.2 API optimizations | [55 of 240 blocks](history/development-benchmarks.md#012-api-optimizations); one scoped pass, fifteen inconclusive panels |
| <a id="012-fragment-load-child-and-form-fixes"></a>Fragment/load/child/form | [Zero of 237 blocks](history/development-benchmarks.md#012-fragment-load-child-and-form-fixes); all sixteen panels stop before timing |
| <a id="012-insertion-and-ownership-corrections"></a>Insertion/ownership | [81 of 228 retained blocks](history/development-benchmarks.md#012-insertion-and-ownership-corrections); two passes, fourteen inconclusive |
| <a id="compatibility-review-follow-up"></a>Six-fix review | [Eleven retained blocks](history/development-benchmarks.md#compatibility-review-follow-up); all six panels incomplete |
| <a id="relative-list-resource-correction"></a>Relative-list resources | [12 rather than 40,013 returned IDs](history/development-benchmarks.md#relative-list-resource-correction); repeated replacements plateau, no elapsed-speed claim |
| <a id="html-wrapper-allocation"></a>Wrapper allocation | [Four-process confirmation](history/read-performance.md#html-wrapper-allocation); 1.0352 before/current, 1.0062 control, one unfavorable group; earlier slowdown not fully explained |
| Selected Wasm writer | [Scoped HTML600/seeded p90 gains](history/performance-review.md#selected-writer-summary); separate twenty-panel screen has six passes, one failure, thirteen inconclusive |
| <a id="consumer-bottlenecks-and-bulk-insertion"></a>Bulk insertion | [Parse-once/clone diagnostic](history/release-followups.md#consumer-bottlenecks-and-bulk-insertion); API usage opportunity, not a consumer multiplier |
| <a id="historical-checkpoints"></a>Architecture and insertion | [Scoped passes and inconclusive controls](history/release-followups.md#historical-checkpoints) |
| <a id="scalar-ascii-scan-confirmation"></a>Scalar scan | [Scoped pooled pass](history/release-followups.md#scalar-ascii-scan-confirmation) with narrow selector headroom |
| <a id="historical-adoption-evidence"></a>Pre-refactor adoption | [Aggregate screens](history/release-followups.md#historical-adoption-evidence) on authored/saved inputs; production weights unqualified |
| <a id="011-release-measurements"></a>0.1.1 CI and browser measurements | [40 original rows](history/release-benchmarks.md#011-release-measurements); Firefox exceeds 3× both parsers, Chromium exceeds 3× default Cheerio only on HTML600 |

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

Each block keeps opposite-order halves together. Identical-Wasm controls have
separate heaps and byte-identical copies of the **complete JS graph**; copying and
initialization occur outside timing. CI also uses separate complete graphs for
the two current modes to avoid mixing their facade feedback. All variants still
run in one process; this is not an isolated-process mode comparison. Ordinary GC
and compilation effects remain.

Keep all raw and incomplete blocks. Filtering accepts only complete blocks with
positive finite probe readings and independent max/min ≤1.5. Invalid case labels
or nonpositive/nonfinite durations fail. Report paired medians, order breakdowns,
retained counts and controls; require three complete blocks per pair/case.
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

The [historical short protocols](history/development-benchmarks.md#historical-short-protocols)
retain their 2%/3% thresholds and minimum counts. The
[isolated protocol](history/performance-review.md#best-effort-isolated-optimizations)
uses twelve fresh groups, whole-process bootstrap intervals and family-adjusted
primary p90 tests; secondary medians, p95 or operation counts cannot override it.

## Harnesses

- `bench/window.mjs`: manifest, one to three groups, output file, 1–100 warmups
  and 1–8 replays/batch. Activity defaults to 15%; `--max-busy-percent` accepts
  0–100. `--busy=pause --max-pauses=3` bounds pauses (0–10) across the panel;
  `--busy=run` retains the older retry-and-record behavior. Completed blocks save
  atomically; busy stops exit 2. Changed settings define a separate protocol.
- `bench/phase-profile.mjs`, `bench/consumer-profile.mjs` and `bench/fragment-profile.mjs`
  attribute work. Native ticks are reference-clock ticks, not retired core cycles.
- `bench/run.mjs`, `bench/process.mjs` and `bench/short.mjs` cover authored and
  historical comparisons. Bound counts and inspect actual release imports/features.
- [Developer diagnostics](../diagnostics/README.md) stay outside packages.
  Keep raw profiles and machine-specific manifests outside Git.
