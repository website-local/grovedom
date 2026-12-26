# Attribute callbacks on sibling unions, December 26, 2026

**Keep the callback change and the existing sibling sort.** On 1,024
sibling links, pooled Wasm `load` took 17.7% less time than `bb27b76`
and 20.1% less than the December 25 build by paired median. All six
process medians favored the fix in each comparison. The
[December 25 slowdown](performance-review-2026-12-25.md#slower-and-unresolved-cases)
of 15.3% did not repeat when we compared the two older versions again.
Its cause remains unresolved.

## Dense workload

Each replay loads a `main` containing 512 copies of
`<a class="a"></a><a class="b"></a>`, followed by a `footer` with an
empty `b`. It runs `$('.b').add($('.a')).attr('data-order', i => i)`,
serializes the document and disposes it. Each timed batch has three
replays. The table gives raw paired time ratios A/B with
[nominal 95% bounds](../benchmarks.md#reading-noisy-pairs). Above one
favors B. I runs a second copy of A. All rows cover 72 mirrored blocks.

| A | B | Backend and loader | A/B | B wins | A/I | I/B |
| --- | --- | --- | ---: | ---: | ---: | ---: |
| `bb27b76` | Dec 25 | Wasm `load` | 1.029 [0.974, 1.046] | 40 | 1.040 | 0.985 |
| `bb27b76` | Dec 25 | Wasm `loadFast` | 0.994 [0.950, 1.037] | 35 | 1.030 | 0.971 |
| `bb27b76` | Fix | Wasm `load` | 1.215 [1.147, 1.316] | 61 | 1.011 | 1.248 |
| `bb27b76` | Fix | Wasm `loadFast` | 1.199 [1.154, 1.235] | 63 | 0.947 | 1.295 |
| Dec 25 | Fix | Wasm `load` | 1.252 [1.165, 1.299] | 57 | 0.990 | 1.235 |
| Dec 25 | Fix | Wasm `loadFast` | 1.279 [1.158, 1.388] | 62 | 0.986 | 1.318 |
| Dec 25 | Fix | Native `load` | 1.167 [1.105, 1.217] | 65 | 0.960 | 1.160 |
| Dec 25 | Fix | Native `loadFast` | 1.146 [1.093, 1.163] | 55 | 0.976 | 1.160 |

For Wasm `load` against `bb27b76`, the two starting orders gave 1.204
and 1.226. The independent probe retained 70 blocks with a median of
1.204. Against December 25, the two orders gave 1.269 and 1.211.
Only 53 blocks passed the probe there, giving 1.283. Absolute batch
times varied substantially across runs. Each comparison uses its own
baseline and includes every complete block in the raw estimate.

## What changed

Removing `.add()` gave the same output and exposed the same repeated
attribute work. Before the fix, each replay performed 1,024 separate
node-type reads, plus 1,024 live attribute reads. A Wasm CPU profile of
300 replays also showed time in command packing and the combined write
and read operation. The two groups of links share a parent, so the new
preorder sort never runs here.

The callback now filters element IDs once on this input. The
[bounded filter](../design.md) preserves order, repeated elements and
original indices while every value stays live. On Wasm, 1,023 writes
share their encoded name with the following read in the existing
`gk_observe` call. The final write stays in the ordinary queue. A
callback or string conversion that queues a mutation keeps that queue
in order. The public API, kernel ABI and binaries are unchanged from
December 25.

## Other results and limits

The [attribute follow-up](attribute-followup-2026-12-26.md) revisits
the slower cases below with smaller command buffers and name reuse.

- Against `bb27b76`, Wasm callbacks on `$('a')` without sorting gave
  1.245 and 1.285. Nested unions gave 2.348 and 2.501. Sparse and
  detached unions gave 0.982–0.993 with all four intervals crossing one.
  SVG gave 1.126 and 1.107.
- The constant setter on Wasm `load` gave 0.985 against `bb27b76`
  [0.975, 0.99998]. Against December 25 it gave 0.956 [0.903, 1.011]
  with A/I 0.958. Both callback pilots also showed slower constant
  setters in some processes.
- Wasm `load` on 600 articles gave 0.980 [0.953, 0.996] against
  December 25 and 1.019 [0.987, 1.046] against `bb27b76`. Restoring
  only the old input encoder gave 0.995 [0.971, 1.011] against the fix.
- One native `loadFast` callback on a single node gave 0.938
  [0.892, 0.998] against December 25. With one- and four-node cases
  isolated, the one-node result was 1.036 [0.966, 1.088]. The two
  orders gave 1.078 and 0.944. Retain both observations.

These results cover local synthetic cases. The broader traversal,
selector and consumer evidence still has the limits described in the
[previous review](performance-review-2026-12-25.md).

## Reading the [paired blocks](attribute-callbacks-2026-12-26.tsv)

| Panel | A and I | B |
| --- | --- | --- |
| `batch` | Dec 25 | Bounded element checks with the existing callback loop |
| `pair` | Dec 25 | Direct iteration and paired Wasm writes before the short-string limit |
| `bounded`, `singleton` | Dec 25 | Retained fix |
| `encoder` | Retained fix | Restore only the original Wasm input encoder |
| `original` | `bb27b76` | Retained fix |
| `recheck` | `bb27b76` | Dec 25 |

The first pilot gave 1.014 [0.986, 1.054] for dense Wasm and 1.179
[1.139, 1.226] for native. The second gave 1.214 and 1.148. The
retained path pairs at most 128 UTF-16 code units of name and value.

The [union inputs](performance-review-2026-12-24.md#workloads-and-references)
and [demo cases](../../demo/workload.js) retain the earlier definitions.
`noSort` selects all links, `constant` writes a fixed string, `present`
replaces the class, and `direct` disables buffering. `mixed` uses 256
link pairs interleaved with comments and text. Numbered cases update
that many `i` elements with a missing attribute (`new`), a present
title (`old`) or a title missing only on the last element (`late`).
`onePlain` sets a constant on a single element.

Each process loaded independent module graphs in one of six orders
(`ABI`, `BIA`, `IAB`, `IBA`, `AIB`, `BAI`). The first block used
the import order, then its reverse. Subsequent blocks advanced one
order and rotated the case list. The union runs against `bb27b76`
alternated which comparison ran first. Each process ran on a single CPU.
The harness used no activity cutoff. The tables omit processor identifiers
and activity readings.

The `r0`–`r5` columns give A/B/I two-batch totals in tenths of a
microsecond. A leading `!` marks a block excluded only from the filtered
columns because the maximum of three independent probes exceeded 1.5
times the minimum. Across 180 processes, all 11,088 blocks completed
and 10,648 passed the probe. All 1,458,504 warmup and timed results
matched Cheerio 1.2.0 outside the clock. The dense result's JSON
SHA-256 was `dc47fc4e4e06ecd63ab2c30caf287374e778653be086bf708701608d8bcd606c`.

The [December 25 binaries](performance-review-2026-12-25.md#build-and-verification)
served both sides of the JavaScript comparison. The Wasm rebuild used
Clang 19.1.7, ThinLTO, `-O3`, WASI 25.0 and the verified patched Lexbor
tree. The current rebuild matched every section of the saved module
except the custom function names. The rebuilt `bb27b76` module had
779,305 bytes and SHA-256 `ab122267c016d31beae7e1beb2753a59e8154f049a251012b1b6260446ae5e31`.
Excluding only the name section gave `57532430a6602ed01489db504ddb8cca72b9e772399b276be5aae7ecf80854f9`.
See [validation and resource limits](../testing.md#attribute-callbacks-2026-12-26).
