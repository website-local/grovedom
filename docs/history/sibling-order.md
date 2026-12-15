# Sibling ordering and live attributes, December 15, 2026

**Keep the bounded sibling walk, shared attribute proxy methods and cache
fixes.** Compared with `3764dc5`, merging and rewriting 1,024 sibling links
won 288/288 paired blocks. The general page results were mixed. In particular,
seven of eight Wasm demo medians were below one. Neither a general speedup
nor exact performance parity follows from this screen.

## Why earlier trials failed

- [Selector shortcuts](library-experiments.md) saved large amounts of work
  on specific expressions. They rarely helped the saved pages, and the extra
  shared code sometimes came with slower common cases. Reordering predicates
  could also hide errors. Changing a hot loop and measuring an unrelated
  slowdown does not establish its cause.
- [Transport and layout](transport-review.md) experiments often traded fewer
  bytes for another pass or still needed one call per live observation.
  The Lexbor bisects separated a patch context change at `8aaabd7` from
  broken XML qualified names at `cbe77ce`. Earlier revisions also missed
  timing limits. Keep `f4cbbcd`.
- [Splice](../benchmarks.md#selection-splice) broke array and owner semantics.
  The containment rollback had weaker evidence: separate comparisons to a
  released package, without a direct pair. Unequal graph exposure, scheduling
  and JIT order can all obscure small effects. Even identical builds showed
  [apparent regressions](../benchmarks.md#reading-noisy-pairs).

## What changed

On pooled Wasm, `gd_order_compare` took 839 of 1,000 CPU samples on the wide
rewrite. Each comparison could chase sibling pointers again. For an unscoped
union of N distinct IDs, [the kernel](../../native/mutate.c) now visits at
most 2N sibling positions. It links marked IDs backwards using the existing
`order` field and writes the result only after finding all N. A partial walk
leaves the original IDs for the general sort, which resets the ranks. Scoped
queries still use their own ordering rules. No additional buffer, wrapper
or node ID is needed. The node slot remains 12 bytes on wasm32 and 16 on
x86-64. This bounds pointer chasing; no hardware cache misses were measured.

The Wasm binary grew by 464 bytes. V8 emitted 1,176 bytes of Liftoff and
1,440 bytes of TurboFan instructions for the new walk. In a separate
diagnostic run, the wide rewrite still made two queries, one edit, 1,025
reads and 1,024 combined write/read observations. HTML600 made 1,199
combined observations. Neither crossing count nor the private ABI changed.

[Node records](../../src/facade/nodes.js) now start with their own
`dataType` and `attribs` slots. [Document records](../../src/facade/document.js)
own the selector cache and API from creation. Inherited values could previously
redirect a query, substitute another attribute object, misclassify a text
edit or let disposal clear an unrelated map. Two nodes accessed in opposite
orders, an untouched node, and two documents with and without a pseudo query
now shared the same V8 map within each record type. Four wrong-map bailouts
between workloads fell to zero. Neither trace showed a steady-block bailout.

The extra node slots cost space even when unused. A live attribute proxy now
shares six methods instead of creating closures for every node. Over 400
raw-attribute transforms, V8 heap sampling attributed 54.0 MB to anonymous
functions before and 8.7 MB after; samples attributed to `each` grew from
8.2 to 10.0 MB. These are sampled allocations by function name, not retained
heap or RSS. Profiles, disassembly and map checks ran outside timing.

## Paired comparison

Node 24.18.0, normal JIT, O3/ThinLTO release binaries. Each backend and
loader used six fresh processes, one per import order of baseline, candidate
and identical baseline. Each had three independent JS graphs, with matching
Wasm pools or the corresponding native addon. The two native controls shared
the baseline addon. Each process pinned its main thread to the least busy
available sibling group after a one-second sample (5-66% maximum sibling
activity). No idle requirement or replacement runs.

After 16 warmups per arm and case, each process ran 12 blocks rotating all
six arm orders followed by their reverses. A block ratio divides summed
baseline time by summed arm time. Each replay timed parsing through disposal
and checked exact output outside the clock. The [independent probe](../benchmarks.md#short-checks)
ran before, between and after halves. A max/min limit of 1.5 kept 2,273/2,304
blocks. We checked both raw and filtered medians against a 5% time allowance,
flagged nominal 95% bounds wholly below one and required identical-control
times within 10%. No row triggered those flags. Adjacent blocks can share
JIT, GC and load effects. Bounds are descriptive, not a guarantee.

The wide and small cases parsed a main element with alternating link classes,
merged the two class selections with `.add()`, assigned `data-rank` by
callback index and serialized. Sparse used the last 20 of each class on
the wide page. The raw case read 256 links via `this.attribs.href`, rewrote
every fourth link, counted `a:contains(1)` and serialized. The other four
cases use the [demo](../../demo/workload.js).

Cells show **raw / filtered** baseline-to-candidate ratios. Above one
favors the change. The batch column counts complete replays per half.

| Case | Batch | Wasm load | Wasm fast | Native load | Native fast |
|---|---:|---:|---:|---:|---:|
| Wide, 1,024 | 1 | 8.379 / 8.568 | 9.787 / 9.787 | 1.625 / 1.625 | 1.658 / 1.658 |
| Small, 12 | 48 | 1.024 / 1.024 | 0.980 / 0.984 | 1.014 / 1.014 | 1.013 / 1.013 |
| Sparse | 4 | 0.971 / 0.962 | 0.976 / 0.976 | 0.994 / 0.994 | 1.008 / 1.008 |
| Raw attributes | 6 | 1.059 / 1.059 | 1.097 / 1.093 | 1.065 / 1.065 | 1.042 / 1.042 |
| HTML120 | 5 | 0.991 / 0.985 | 0.977 / 0.977 | 0.987 / 0.987 | 0.999 / 0.999 |
| HTML600 | 2 | 0.964 / 0.964 | 0.970 / 0.970 | 0.973 / 0.973 | 0.997 / 0.997 |
| Sitemap600 | 3 | 0.987 / 0.993 | 1.001 / 1.001 | 1.016 / 1.016 | 0.997 / 0.997 |
| SVG300 | 4 | 0.985 / 0.985 | 0.982 / 0.982 | 1.004 / 1.004 | 1.001 / 1.001 |

For the wide case, both execution orders favored the change. Times are
separate batch medians; ratios are medians of paired ratios.

| Loader | Raw nominal 95% bounds | Baseline first / change first | Baseline / control | Batch ms before / after |
|---|---:|---:|---:|---:|
| Wasm load | 7.632-9.321 | 8.568 / 8.183 | 1.041 | 21.753 / 2.376 |
| Wasm fast | 9.504-10.170 | 10.146 / 9.570 | 1.027 | 19.874 / 1.970 |
| Native load | 1.600-1.693 | 1.670 / 1.615 | 1.002 | 3.625 / 2.208 |
| Native fast | 1.623-1.695 | 1.662 / 1.646 | 1.020 | 3.651 / 2.226 |

The worst filtered result was sparse Wasm load: 0.962 [0.937, 1.004],
66/72 retained, control 0.998, or 3.9% more time. The worst raw result,
Wasm load HTML600, was 0.964 [0.920, 1.002] with control 0.939. Both order
medians favored baseline there (0.952 / 0.995). All four raw-attribute
medians improved, but only Wasm fast and native load excluded a tie.

Two earlier panels used the same protocol. Skipping the walk for 32 or
fewer IDs and keeping per-node proxy closures missed small Wasm unions
(0.947 / 0.940 for load / fast). Extending the walk and returning a
non-element sentinel from attribute callback reads removed 1,024 binding
calls on the wide case. That combination lost on Wasm SVG (0.955 / 0.959)
and fast raw attributes (0.923). We discarded the sentinel and shared the
proxy methods. These comparisons do not isolate the cause of each movement.

Beyond the [full suites](../testing.md#december-15-sibling-ordering-and-live-attributes),
4,000 generated unions per backend matched the original identity and order
after moves and removals, across HTML/XML, both loaders and both execution
modes. No downstream adoption or dependency change was tested.
