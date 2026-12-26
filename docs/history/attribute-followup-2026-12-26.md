# Attribute setters and command buffers, December 26, 2026

**Keep the combined change on the local branch.**
The [first callback fix](attribute-callbacks-2026-12-26.md) left three
slower observations. Against the same reference versions, the constant
setter and native one-node callback improved. The 600-article result
remains uncertain.

The dense Wasm `load` callback ran faster than the rebuilt `bb27b76`
baseline in all six processes. That addresses the slowdown that held
up the [December 25 commit](performance-review-2026-12-25.md). The
[correctness checks](../testing.md#attribute-follow-up-2026-12-26) passed.
The final comparisons cover selected workloads. Verify small inputs,
full article transforms and SVG on release hosts.

## Local comparisons

Each row covers 108 mirrored blocks over six processes. A and I are
independent copies of the reference. B includes the follow-up. A/B above
one favors B. Percentages use the reciprocal of the paired median.
[Nominal 95% intervals](../benchmarks.md#reading-noisy-pairs) apply to
individual comparisons.

| Case | Reference | A/B [95%] | B wins | A/I | I/B |
| --- | --- | ---: | ---: | ---: | ---: |
| Wasm `load`, 1,024 links, constant setter | `bb27b76` | 1.029 [1.002, 1.052] | 65 | 0.998 | 1.029 |
| Wasm `load`, 1,024 links, callback | `bb27b76` | 1.256 [1.214, 1.320] | 98 | 0.996 | 1.283 |
| Wasm `load`, 600 articles in the demo | Dec 25 | 1.007 [0.955, 1.045] | 55 | 1.001 | 0.994 |
| Native `loadFast`, one missing attribute | Dec 25 | 1.104 [1.059, 1.168] | 72 | 0.965 | 1.085 |
| Wasm `load`, SVG in the demo | First callback fix | 0.946 [0.916, 0.974] | 39 | 0.956 | 0.969 |

- The constant setter took 2.9% less time. Both starting orders favored
  the change, but two process medians favored the reference. After the
  probe filter the lower bound was 0.99974. Without the name slots the
  ratio was 0.994 [0.978, 1.025]. The dense callback took 20.4% less time.
- The native one-node case took 9.4% less time in the small-input panel.
  All six processes favored the follow-up. The native dense callback
  also improved against December 25, with A/B of 1.243 [1.210, 1.277].
- Against December 25 the 600-article demo gave 0.981 and 1.029 by
  starting order. A separate three-case panel gave 1.060 [1.012, 1.091].
  The full demo result allows about 4.7% more time or 4.3% less.
- Wasm SVG took 5.7% longer than the first fix and 8.0% less time than
  December 25. The identical-code control also moved. Separate comparisons
  on the full SVG transform gave 1.056 for the JavaScript change and
  0.970 [0.952, 1.025] for the Wasm change. XML never uses the HTML name
  slots. The slowdown remains unexplained.
- On short tags, adding just the name slots gave 0.983 [0.954, 0.99977].
  The complete change against the first fix gave 0.975 [0.947, 1.017].
  All six process medians favored the first fix on both short tags
  and SVG. Neither comparison used `bb27b76` as its baseline.

## Decisions and [paired blocks](attribute-followup-2026-12-26.tsv)

A CPU profile of 650 constant-setter replays attributed 16 of 644 samples
to qualified attribute name lookup. A command inserting the same key on
1,024 links repeated that lookup for every target. Wasm now borrows two
document-owned intern entries and checks the exact spelling. Each new
attribute retains its own namespace and value.

Scalar reads and writes no longer capture arguments for object-valued
setters and HTML callbacks. A single-node callback reuses its original
selection IDs. The first queue allocation fell from 2,048 to 92 bytes
of typed-array capacity. Growing a buffer clears its cached view.
Across 50 Wasm article replays, sampled JavaScript allocations fell from
53,220,632 to 44,825,368 bytes including collected objects. This sample
does not measure retained memory or RSS.

| Panel | Comparison |
| --- | --- |
| `scalar` | First fix to callback and argument changes only |
| `buffer`, `views` | Against `scalar`, try 16 words and 64 bytes, then seven words and 64 bytes with view invalidation. Keep the latter. The first version lost 2.9% on native dense callbacks. |
| `tags`, `zero` | Against the first fix, group tag output or specialize short copies and zero fills. Discard both after slower article and plain HTML results. |
| `command`, `bulk` | Against the first fix, reuse a name within a command or split multi-target setters into a separate loop. Discard both after dense Wasm callback losses. |
| `names`, `isolate` | Add the two name slots to the first fix or to the retained JavaScript respectively |
| `source`, `old` | Retained JavaScript alone against `bb27b76` or December 25 respectively |
| `cached`, `original` | Complete change against `bb27b76` with `load` or `loadFast` respectively |
| `cachedold`, `prior` | Complete change against December 25 |
| `fix` | Complete change against the first December 26 fix |
| `facade`, `module` | XML diagnostics isolating JavaScript and Wasm respectively |

The [earlier definitions and TSV format](attribute-callbacks-2026-12-26.md#reading-the-paired-blocks)
apply. Here `class` replaces an existing class, `noSort` sets a constant
on all links, `plain` just loads and serializes, and `empty1` queries one
element without writing. `tags` updates 240 italic elements among short
tags, `escaped` mixes entities and SVG, `deep` nests 200 divs, and
`nested` updates headings and paragraphs in 200 articles. The SVG
diagnostics keep just parsing and serialization, the link callback, or
the remaining edits in `svgRead`, `svgLinks` and `svgEdits` respectively.
The [authored demos](../../demo/workload.js) run unchanged.

All 2,701,260 warmup and timed outputs matched Cheerio 1.2.0 outside the
clock. Across 228 processes, 14,688 blocks completed and 14,482 passed
the independent probe. The TSV retains both sets. The harness used
no activity cutoff. Compare each panel separately.

The rebuilt `bb27b76` matched the previous hash excluding only custom
function names. The two builds of the retained Wasm change used in
timings likewise matched outside that section. The final 780,806-byte
module reproduced byte for byte with SHA-256
`2868053faa3c28cb3ba9ffd19fe321fca62f268c2971ec9921075f8b8f2dc725`.
The native binary stayed unchanged. See the
[test results](../testing.md#attribute-follow-up-2026-12-26).
