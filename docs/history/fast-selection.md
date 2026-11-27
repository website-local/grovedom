# Fast selections on saved MDN links, 2026-11-26

The earlier [5.7% slowdown](regression-review.md#complete-consumer-replay-with-the-final-kernel)
compared two versions of fast mode in separate Node processes. It did not
compare `loadFast()` with `load()`. On the November 26 source, using both loaders
from **one package, one Wasm pool and one V8 isolate**, the median scan of
1,645 saved links took **53% less elapsed time** in fast mode. The saved-page
transform took **17% less**; the XML sitemap was effectively tied.

## What changed

The engine reads links with `elements.eq(i).attr(name)`. A compatible scan
hit the selection Proxy's `get` trap 9,872 times; a fast scan hit it zero
times even before the fix. Both still made 1,645 one-element typed-array
views in `eq()`, only for the attribute getter to unpack the first node ID.
Inspector samples included `eq`, attribute reads, the Wasm kernel and GC.

Fast `eq()` now saves the ID and previous selection directly. A string
attribute read passes the ID through the existing live read, including any
pending writes. A collection operation materializes the ID list on demand;
`splice` or `merge` replaces its membership. The link scan now creates **zero**
one-element arrays. In the saved-page transform 1,542 of the 1,645 views still
need a list, mainly for writes. No attribute values or wrappers are newly
cached. An experiment reusing the last Wasm input name had adverse callback
and sitemap timings and was discarded.

## DOM measurements

Ratios are paired elapsed times (below 1 favors the numerator). Each cell
has 12 unfiltered ABBA/BAAB blocks across two Node 24.18.0 JIT processes
with opposite warmup orders. Both sides of each block share one V8 isolate.
After 14 warmups per side the timer encloses equal-sized batches; every result
is checked against Cheerio outside the timer. Each source comparison uses its
own module graph and pool per side, with the same compiled Wasm. The first
column additionally shares the same package instance and pool.

| Workload | Fast / compatible, same package [range] | Fast / compatible, separate graphs | Final / previous fast | Final / previous compatible | Identical fast / fast |
|---|---:|---:|---:|---:|---:|
| Saved link scan | .471 [.380–1.122] | .540 | .892 | 1.035 | .882 |
| Saved callback scan | — | .792 | .980 | .968 | 1.020 |
| Saved-page transform | .828 [.655–.959] | .896 | 1.050 | 1.036 | 1.132 |
| HTML 120 | — | 1.008 | 1.017 | 1.026 | .955 |
| HTML 600 | — | .984 | .941 | 1.003 | 1.034 |
| XML sitemap 600 | 1.010 [.754–1.153] | .963 | .925 | 1.032 | .945 |
| SVG 300 | — | 1.095 | 1.004 | 1.034 | 1.008 |

Fast won 11/12 same-package link blocks, all 12 saved-page blocks and 6/12
sitemap blocks. Before the change, fast / compatible already measured .580
on links in separate graphs. Final / previous fast on links ranged from
.456 to 1.427; identical fast copies ranged from .464 to 1.771. The avoided
allocations are attributable to the fix; the full fast-versus-compatible
advantage is not. The saved-page transform includes parse, deterministic local
link rewriting, the real MDN external-link hook, HTML serialization and
disposal. The scan times just the read loop on a parsed page. Compatible
sitemap processing hit the selection Proxy only 14 times in total.

The [standalone scan](../../bench/selection-modes.mjs) takes a matching release
Wasm path, a saved HTML file and the first mode (`compatible` or `fast`). Run
it once in each order, e.g. `node bench/selection-modes.mjs <wasm> <html> fast`
and again with `compatible`. It prints six blocks per order
and checks every returned href against Cheerio. The check of this driver
measured .546 [.445–.975]. The retained CSS `display` response was 375,282
bytes, SHA-256 `6ecca4d2c00ad6f1f0bb651005636d514696e47c303276ce94d270f353438adf`.

## Whole offline crawl

MDN 0.7.5, engine `1cb1299`, the saved responses and all output oracles were
held fixed. Both parser exports and the engine modules were loaded before
timing. Application time includes downloader construction, all eight stages,
publication and downloader disposal. Fixture preparation and final validation
are outside it. These are **preloaded** application timings; the older
fresh-process timings also included imports and parser initialization.

The first paired panel put two complete crawls in each VM, reversing order
twice. Fast / compatible had a .949 median [.596–1.180], and final / previous
fast had a **1.157** median [.691–1.468]. In both comparisons **the second
crawl always won**, including when the winner was the previous fast code.
Identical fast graphs also showed this order effect (median 1.058).

To address it, each VM next ran a full warmup crawl per side before four timed
crawls in ABBA or BAAB order. The table gives the ratio of the two elapsed-time
sums within each block and the corresponding total process CPU ratios. Both
modes used one package instance for the direct comparison.

| Comparison | Application, ABBA / BAAB | Process CPU, ABBA / BAAB |
|---|---:|---:|
| Final fast / final compatible | .952 / .555 | .798 / .996 |
| Final fast / previous fast | .923 / .736 | .961 / 1.043 |
| Final compatible / previous compatible | .999 / .995 | 1.005 / .975 |
| Identical previous fast graphs | 1.150 / 1.020 | .989 / 1.134 |

All **80** completed panel crawls (32 initial, 32 balanced timed, 16 warmups)
matched 145 original responses, 197 files, 2,842 distinct discovery tuples,
the publication/outcome/link oracles and cleanup. An earlier harness setup
attempt reused a closed fixture dataset on its second crawl and yielded no
pair; each subsequent crawl opened and closed its own fixture. The retained
consumer was not modified. The second panel favors fast in elapsed time;
the order sensitivity, two balanced blocks, control variation and CPU results
do not establish a fixed application speedup or release-wide non-regression.

Local runtime diff from `1209e92` (`git diff --binary HEAD -- native src`):
`58b7626f01d0622efdc33f5871c45032ef6aa8aaa9f8073a897101504a81780a`.
Pooled release Wasm SHA-256:
`5f58aea19b1176b1916bd8681dad043131aa2168d9b2e798e9fd0ea52ae87eb7`.
See [correctness qualification](../testing.md#current-qualification).

## Direct check against November 25

The original **5.7% elapsed slowdown did not reproduce** on the complete MDN
crawl. This comparison uses the actual November 25 source as the denominator,
rather than the fast build immediately preceding the selection change above.
The recovered runtime diff matched its [recorded SHA-256](usage-profile.md#complete-mdn-replay-2026-11-26):
`976ad04dfbb861e611edcf59d2c5f77a053995d6c343a12fd8bdeabe0d2e57ac`.
Both revisions were rebuilt with identical release flags, compiler, verified
Lexbor library and WASI inputs. A third entry was a byte-identical copy of the
rebuilt November 25 JS and Wasm.

Each of six blocks ran today's fast build, November 25 fast and the identical
control, one fresh Node 24.18.0 process per crawl. All six possible orders
were used once. The original application timer includes engine/parser imports,
Wasm initialization, the eight crawl stages, publication and downloader
disposal. There was no preload, warmup, filtering or retry.

| Paired median [min–max] | Application elapsed | Process CPU | Crawl core elapsed |
|---|---:|---:|---:|
| Current fast / November 25 fast | **1.002** [.322–1.032] | **1.028** [.925–1.162] | 1.007 [.946–1.019] |
| Identical control / November 25 fast | .999 [.326–1.057] | 1.000 [.936–1.131] | .990 [.967–1.042] |

Current fast used less elapsed time in three blocks and more in three. The
outlying first November 25 process spent 3.719 s in startup; the current build
and identical control spent .476 and .473 s there in the same block. All 18
runs matched 145 responses, 197 exact files, 2,842 distinct discovery tuples,
the publication/outcome/link checks and cleanup. The measured elapsed
difference was +0.2%; CPU was +2.8%. This result applies to the retained crawl.
Rebuilt Wasm SHA-256: November 25
`f7d97bcccb9887182bb203606b177d22aaf9ae71a99546f8c7ded8e97a2001e7`;
current `27464c0491d0452b58ce75cab47c3ad7a844812ad499d9ec50dc32165b821101`.

## Writing through a fast selection, 2026-11-27

On `a8ac7c1`, reading `links.eq(i).attr('href')` uses the captured ID, but
setting the attribute asks for a one-element array. On the original MDN
CSS `display` response described above, 1,542 of 1,645 hrefs started with
`/` and were rewritten. A candidate passed the ID to the shared command
writer for named scalar setters. The fast loop went from 1,542 calls to
`Uint32Array.of` to zero; both versions matched Cheerio on every href and
the complete serialized page. On the already processed copy of the page,
only one of 1,623 links needed a rewrite in a separate baseline check.

The timing panel used the original response and no allocation instrumentation.
Each loader ran six blocks in fresh Node 24.18.0 JIT processes with the same
rebuilt pooled Wasm. Each block ran the baseline, candidate and identical
baseline control in one of the six possible orders (36 processes total).
Workload order rotated. Per case and process: eight warmups and five batches
of three replays. All serialized outputs matched Cheerio outside the timer.
The table gives medians of within-block ratios of median batch times;
below one means less elapsed time. All blocks are included.

| Workload | Candidate / baseline, load | Control / baseline, load | Candidate / baseline, fast | Control / baseline, fast |
|---|---:|---:|---:|---:|
| Rewrite links and flush, page already parsed | 1.052 | .973 | .855 | .987 |
| Parse, rewrite, run the MDN external-link hook, serialize and dispose | .975 | .980 | .998 | .978 |
| HTML120 | 1.028 | .950 | .986 | .906 |
| HTML600 | .941 | .981 | 1.111 | .941 |
| Sitemap600 | .996 | .989 | 1.124 | 1.011 |
| SVG300 | .934 | .695 | 1.156 | .960 |

The fast rewrite ratio ranged from .653 to 1.070 (control .855–1.119).
The avoided allocations are attributable to the change. The full saved-page
transform was near parity in fast mode, three general fast medians were
adverse, and the controls varied. The candidate was discarded. This panel
did not measure a full crawl or qualify a published package.
