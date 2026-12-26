# Optimization revisit, December 20, 2026

The first revisit retained no runtime optimization. A later focused continuation
kept scalar input for `NodeHandle.parent`, `.next` and `.prev`. It keeps the
revert of `2faff8d`. The review reread recent commits and experiment records,
checked approaches used by related DOM/parser libraries, and ran bounded source
screens against authored workloads.

## Wrapper-record follow-up

`2faff8d` changes only `src/facade/nodes.js` relative to `e465348`. It stores
`dataType` and `attribs` defaults on a shared null-prototype object instead of
as own fields on each node record. The first direct comparison used separate
facade module graphs, the same saved Wasm artifact, pooled heaps, Node 24.18.0,
sixteen warmups per arm, and twelve raw pairs per case and loader. Pair order
alternated. The four authored cases were HTML120, HTML600, sitemap600 and
SVG300 in compatible and fast modes. Every timed result and warmup matched the
baseline output. The control and XML-only follow-ups repeated those checks.

A follow-up added an independent identical-code baseline graph and rotated all
three arms through twelve raw samples per case and loader. The candidate was
often faster in SVG pairs, but its direction stayed mixed on HTML and sitemap.
The two unchanged baseline graphs also separated on some samples. A narrower
XML-only prototype left HTML records on their existing object layout, then ran
the same three-arm comparison. Its sitemap and SVG timings still moved in both
directions. Each sample timed one replay. No timing filter, median or control
normalization was applied. The runs establish no broad win or no-regression
result. Keep the revert in `374f3f4`.

The disk artifact used by this pass has SHA-256
`3411907ef5997c90e17e0f30364198be4f96275918fbe8506a2faf82c8ffc613`.
The December 20 handoff corrected an earlier hash prefix.
Both arms used the same artifact, so the direct comparison isolates
the wrapper source change. It does not qualify the hosted release artifact.

Two additional Wasm source screens compared `Buffer.toString()` range decoding
with a reused `TextDecoder`, then extended the ASCII-copy path in
`src/wasm/kernel.js` beyond 128 code units. Each used the four authored cases,
both loaders and twelve raw pairs per cell. Outputs matched. Neither change
produced a consistent improvement, and each had slower samples. Both remain
discarded.

## Scalar NodeHandle traversal

The CPU/allocation profile visited `NodeHandle.parent`, `.children` and `.next`
across 24 authored 120-article replays. It sampled 1,088,720 bytes of JS
allocation sites overall, including 4,448 bytes at `rawAxis` and 144 bytes at
`nodeIds`. This is a narrow facade path, not a dominant whole-page cost.

The retained change adds `kernel.traverseNode()` for one node ID. Existing
`kernel.traverse()` keeps its array path unchanged. `NodeHandle.parent`, `.next`
and `.prev` use the scalar method, while `NodeHandle.children` still passes its
cached ID array because native children timings moved in both directions.
Experimental scalar changes to `closest()`, `index()`, `wrap()` and callback
ancestor traversal were discarded after mixed raw readings.

Same-process pairs used the same document, runtime artifact and 30 repeated
passes per arm. The array arm supplied cached one-ID arrays. The scalar arm
called `traverseNode()`. No filters, medians or control normalization were used.
Selected raw elapsed times are shown below in milliseconds.

| Backend and workload | Axis | Array | Scalar |
| --- | --- | ---: | ---: |
| Wasm, articles-600 compatible | parent | 41.105 | 29.127 |
| Wasm, articles-600 fast | next | 57.087 | 29.910 |
| Wasm, sitemap-600 compatible | next | 11.823 | 12.719 |
| Native, articles-600 compatible | parent | 236.197 | 199.261 |
| Native, sitemap-600 compatible | next | 78.461 | 81.287 |
| Native, articles-120 compatible | parent | 28.089 | 32.844 |

The high-level NodeHandle pairs also favored scalar traversal on most large
HTML, sitemap and SVG inputs, with adverse short-HTML and SVG-parent readings.
Those screens are targeted API evidence only. The Wasm comparisons used the
same saved artifact (`3411907ef5997c90e17e0f30364198be4f96275918fbe8506a2faf82c8ffc613`)
on both arms; its source match is unverified, so they do not qualify a release
artifact. The native candidate was rebuilt from the retained patched Lexbor
tree with the existing Clang 19.1.7 release flags. Its artifact hash was
`6d2d757b9ff7acf0eae5c50169680aeb807cb595655f29436c6d35351c0d5ea1`.

The focused Wasm suite passed 88/88 cases. A later six-file Wasm regression run
passed 270/270 after adding permanent scalar/array parity and invalid-ID
coverage. The parallel 64 MiB launch crossed the runner's sampled 192 MiB RSS
stop before producing test output. The serial rerun used 32 MiB and completed
within the same RSS stop. Both backends also passed an additional
eight-combination check across compatible/fast loading, HTML/XML and
buffered/direct execution, including scalar/array parity, five invalid numeric
IDs, a queued mutation before traversal, and disposed-handle behavior. No full
native suite, hosted CI, package-consumer replay or whole-replay speedup was
qualified. The same focused six-file native regression run passed 270/270 on
the rebuilt candidate. The diagnostic kernel wrapper also records
`traverseNode()` calls, and its delegation and call count passed a runner-capped
smoke check.

## Fresh raw regression check

On December 20, a fresh direct-kernel check ran 20 repetitions over every
selected node and all three scalar axes. Each row reports the two raw timings
in milliseconds from `array then scalar` and `scalar then array` order. The
checksum was identical for both arms in every row.

| Backend and workload | Array then scalar | Scalar then array |
| --- | --- | --- |
| Wasm, articles-120 compatible | 2.337 / 1.454 | 2.096 / 2.969 |
| Wasm, articles-120 fast | 2.588 / 1.861 | 1.853 / 1.499 |
| Wasm, articles-600 compatible | 12.769 / 9.769 | 13.316 / 19.553 |
| Wasm, articles-600 fast | 11.422 / 5.204 | 7.117 / 11.296 |
| Wasm, sitemap-600 compatible | 13.461 / 11.240 | 10.549 / 9.283 |
| Wasm, sitemap-600 fast | 6.902 / 10.243 | 5.331 / 11.758 |
| Wasm, svg-300 compatible | 3.626 / 2.289 | 4.045 / 4.284 |
| Wasm, svg-300 fast | 3.346 / 2.323 | 5.266 / 5.382 |
| Native, articles-120 compatible | 10.965 / 7.538 | 6.663 / 7.476 |
| Native, articles-120 fast | 8.644 / 6.420 | 7.517 / 8.097 |
| Native, articles-600 compatible | 56.989 / 44.059 | 39.939 / 43.535 |
| Native, articles-600 fast | 50.825 / 36.323 | 41.668 / 40.126 |
| Native, sitemap-600 compatible | 89.165 / 58.452 | 72.861 / 58.602 |
| Native, sitemap-600 fast | 69.074 / 69.782 | 62.916 / 53.085 |
| Native, svg-300 compatible | 26.791 / 20.291 | 21.171 / 25.440 |
| Native, svg-300 fast | 22.403 / 19.008 | 26.736 / 23.134 |

The scalar arm is faster in most blocks. Wasm sitemap-fast and native
sitemap-fast remain mixed by order, so this check does not support a broad
no-regression claim. It does confirm that the candidate did not change the
returned node IDs for these workloads. The native candidate was rebuilt from
the retained Lexbor tree with Clang 19.1.7 and has SHA-256
`6d2d757b9ff7acf0eae5c50169680aeb807cb595655f29436c6d35351c0d5ea1`.

## Mutation command compaction screen

The facade encodes each queued mutation as six header words (`op`, node count,
two payload offsets and lengths), followed by its ordered node IDs. Opcodes 1
and 2 set and remove an attribute. Opcodes 3–7 set text, set HTML, append HTML,
remove nodes and empty nodes. `gk_execute()` validates each command's IDs and
payload bounds, then applies commands and IDs in input order. A later command
failure leaves earlier effects in place. Duplicate IDs therefore remain
observable to the command loop. At the facade, enqueue clears the attribute
snapshot each time, increments `treeVersion` for structural/text commands,
and flushes at capacity. Direct mode flushes every enqueue. Buffered reads use
`observe()` to apply pending commands before reading.

A temporary diagnostic wrapper captured `execute()` and `observe()` inputs and
their facade call sites. It ran one exact-output replay for each authored case,
loader and execution mode on Wasm and native, comparing every output with
Cheerio. Each backend covered 16 combinations and passed all 16 output checks.
The run captured 15,196 command executions and 12,310 nonempty flushes across
those combinations on each backend. It found no repeated attribute write with
the same attribute name and exact ordered ID list within a submitted queue
segment, including non-adjacent command pairs. The six focused command,
observation, mutation and workload test files passed 202/202 cases on both
backends.

| Workload | Commands per replay | Buffered flushes | Buffered read/query flushes | Direct enqueue flushes |
| --- | ---: | ---: | ---: | ---: |
| articles-120 | 485 | 244 | 239 / 5 | 485 |
| articles-600 | 2,405 | 1,204 | 1,199 / 5 | 2,405 |
| sitemap-600 | 604 | 604 | 600 / 4 | 604 |
| svg-300 | 305 | 304 | 300 / 4 | 305 |

Counts were the same for compatible and fast loaders and for both backends.
No capacity flush occurred. The command stream largely consists of writes
separated by read barriers, especially per-node callback reads. There is no
representative redundant-write target here, so no compaction code or candidate
timing was added. Exact order, duplicate-ID processing, failure prefixes and
facade cache/version bookkeeping remain reasons to require targeted semantics
tests before considering any future compaction candidate. Diagnostic scripts
and raw logs were removed after recording these counts. No timing regression
was measured because there was no candidate to compare.

## Public getter and full-replay comparison, December 21

This follow-up compared the actual `HEAD` `src/facade/nodes.js` implementation
with the uncommitted scalar implementation. The legacy facade source was loaded
from Git `HEAD`; both facade instances used the current underlying runtime
artifact and ran in one process. It timed 100 passes over all selected nodes,
reading `parent`, `next` and `prev` in order. Each getter block reports legacy
then scalar milliseconds, with four paired blocks alternating starting order.
The replay blocks timed four complete authored replays per arm and report raw
batch totals in the same alternating order. Every navigation output and every
replay output matched exactly. These are unfiltered observations, not medians.

| Backend, workload and mode | Navigation pairs, legacy/scalar ms | Full replay pairs, legacy/scalar ms for four replays |
| --- | --- | --- |
| Wasm, articles-120 compatible | L>C 13.748/8.773; C>L 14.498/9.456; L>C 9.971/8.995; C>L 9.815/8.127 | L>C 7.203/10.226; C>L 7.522/8.840; L>C 7.128/7.670 |
| Wasm, articles-120 fast | L>C 10.882/8.632; C>L 11.144/8.731; L>C 9.968/8.353; C>L 11.887/9.328 | L>C 6.218/7.274; C>L 9.864/12.033; L>C 8.544/6.215 |
| Wasm, articles-600 compatible | L>C 87.118/56.283; C>L 95.302/53.002; L>C 131.339/82.051; C>L 71.795/46.763 | L>C 66.189/49.345; C>L 48.450/50.593; L>C 37.138/42.880 |
| Wasm, articles-600 fast | L>C 60.645/61.583; C>L 59.867/47.584; L>C 58.197/47.543; C>L 59.368/53.751 | L>C 30.384/30.017; C>L 32.295/28.148; L>C 35.386/32.056 |
| Wasm, sitemap-600 compatible | L>C 65.998/47.953; C>L 62.490/46.875; L>C 57.174/55.889; C>L 75.307/48.679 | L>C 6.675/6.199; C>L 6.747/6.435; L>C 6.509/6.568 |
| Wasm, sitemap-600 fast | L>C 66.426/54.698; C>L 74.191/57.295; L>C 69.652/53.900; C>L 68.405/48.543 | L>C 10.270/9.772; C>L 6.826/6.438; L>C 6.352/6.268 |
| Wasm, svg-300 compatible | L>C 41.098/25.911; C>L 26.037/22.396; L>C 25.953/23.257; C>L 34.326/27.361 | L>C 3.658/3.428; C>L 3.522/3.379; L>C 3.313/3.206 |
| Wasm, svg-300 fast | L>C 27.256/31.641; C>L 30.384/21.484; L>C 32.002/24.849; C>L 35.630/22.457 | L>C 3.295/3.302; C>L 4.273/3.999; L>C 3.437/3.855 |
| Native, articles-120 compatible | L>C 102.924/76.535; C>L 77.273/70.614; L>C 62.636/55.289; C>L 70.796/58.338 | L>C 11.413/12.211; C>L 11.259/11.247; L>C 6.199/6.883 |
| Native, articles-120 fast | L>C 72.825/69.131; C>L 67.476/66.927; L>C 71.859/71.232; C>L 60.693/59.325 | L>C 5.017/8.888; C>L 10.664/10.359; L>C 5.606/8.751 |
| Native, articles-600 compatible | L>C 683.920/505.607; C>L 433.555/412.632; L>C 374.670/274.824; C>L 315.694/221.927 | L>C 43.829/54.217; C>L 39.395/43.444; L>C 152.176/85.341 |
| Native, articles-600 fast | L>C 577.868/496.239; C>L 1057.449/557.683; L>C 1043.674/927.880; C>L 708.428/664.198 | L>C 33.657/32.482; C>L 31.599/50.060; L>C 52.608/50.176 |
| Native, sitemap-600 compatible | L>C 562.687/509.969; C>L 415.329/386.547; L>C 376.567/404.294; C>L 448.085/377.980 | L>C 11.823/14.828; C>L 21.259/18.148; L>C 30.542/15.349 |
| Native, sitemap-600 fast | L>C 353.608/347.024; C>L 493.007/302.749; L>C 446.113/478.127; C>L 495.873/528.914 | L>C 13.178/15.350; C>L 16.057/14.740; L>C 11.142/11.899 |
| Native, svg-300 compatible | L>C 186.814/228.263; C>L 196.146/166.075; L>C 156.421/149.209; C>L 172.208/145.066 | L>C 6.131/3.655; C>L 4.131/3.475; L>C 4.569/3.688 |
| Native, svg-300 fast | L>C 232.023/184.240; C>L 180.142/197.023; L>C 184.617/139.500; C>L 218.407/160.036 | L>C 4.635/4.866; C>L 3.691/5.108; L>C 3.334/4.061 |

L>C means legacy ran first, then candidate. C>L reverses that order. The getter
timings more often favor scalar traversal on the larger article workloads, but
short HTML and SVG blocks include adverse observations. Complete-replay blocks
also move both ways, including cases that do not invoke the NodeHandle getters.
They do not establish an end-to-end speedup or a no-regression result. The
Wasm source match remains unverified. Native uses the rebuilt candidate
artifact recorded above.

## Related-library research

- [css-select](https://github.com/fb55/css-select/blob/master/src/pseudo-selectors/subselects.ts)
  uses query-local caching for subtree-dependent selector work and sorts some
  compound rules by cost in
  [its selector helpers](https://github.com/fb55/css-select/blob/master/src/helpers/selectors.ts).
  GroveDOM already caches parsed selectors, uses necessary-atom guards and has
  a bounded simple-compound `:has()` path. The recent profile put only 8 of 745
  samples in `lxb_selectors_find`. Nested-pseudo memoization remains a targeted
  lead only if a current consumer profile shows repeated nested scans.
- [LinkeDOM](https://github.com/WebReflection/linkedom#cached-vs-not-cached)
  documents that its cached mode retains query results and invalidates document
  caches on mutation. This supports the existing decision against broad
  persistent selector-result caches for GroveDOM's mutation workload.
- [htmlparser2](https://github.com/fb55/htmlparser2/blob/master/src/Tokenizer.ts)
  fast-forwards across ordinary text when entity decoding permits it. GroveDOM
  already delegates HTML tokenization and tree construction to Lexbor's C
  parser. A parser replacement would need to preserve the current HTML5 and
  Cheerio compatibility surface.
- GroveDOM's [pinned Lexbor parser](https://github.com/lexbor/lexbor/blob/f4cbbcd91359a0ec9499e3ce7e263de629482d61/source/lexbor/html/interfaces/document.c#L1686)
  already calls `lxb_html_tokenizer_keep_duplicate_set(..., true)` during
  document parser preparation. The tokenizer option skips duplicate-attribute
  checks because the tree builder resolves duplicates, so this optimization
  is already active in the pinned implementation.
- SIMD HTML scanning is an active research direction. The cited
  [paper](https://arxiv.org/abs/2503.01662) reports large scanner-only gains on
  ARM, while describing vectorized classification techniques that require
  parser-level integration. GroveDOM's existing
  profile puts tokenizer work at 113 of 745 samples, but the reviewed build
  inputs do not include the approved WASI sysroot and builtins needed to
  qualify a C scanner on Wasm. No scanner patch was built.
- [Lexbor v3](https://github.com/lexbor/lexbor/releases/tag/v3.0.0) records an
  API and ABI transition with breaking DOM and callback changes. Keep the
  current pin until a compatibility campaign establishes behavior across those
  changes.

The recent XML profile placed 17 of 444 samples in GroveDOM's XML serializer.
Coalescing tag output might reduce append calls, but that profile does not
support it as a broad optimization. A C-side serializer trial also needs
matching Wasm and native builds before retention.

## Reading the supplied CI reports

The supplied `3764dc5`, `e465348` and `2faff8d` reports remain separate hosted
runs. The `e465348` report improves most displayed Cheerio ratios over
`3764dc5`, while its released-Wasm ratios move down for both article sizes and
up for sitemap and SVG. The interval widths, control movement, different block
counts and intervening source changes prevent attribution to any one commit.

The `2faff8d` report is also mixed against `e465348`. It improves some
released-Wasm ratios and the articles-600 Cheerio-default ratios while lowering
several articles-120 and SVG Cheerio ratios. The identical-code controls move
as well. These cross-run changes motivated the same-source follow-up above,
but do not override its mixed raw direction.

Previously retained targeted work remains as documented in
[`benchmarks.md`](../benchmarks.md), including stable `has()`, `closest()` and
`index()` target reuse and the bounded `index(array)` copy avoidance.
