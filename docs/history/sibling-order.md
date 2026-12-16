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

## December 16 follow-up: dense middle runs

**Withdraw the new run helper and retain the `1ae2ad9` runtime.** One
identical-build control failed the validity gate, and a comparison to the
older baseline exceeded the latency allowance. The checkpoint `93db531`
records the experiment, not a qualified optimization. The ordering tests
and this review remain.

The earlier wide rewrite profile attributed 839 of 1,000 CPU samples to
`gd_order_compare`, which repeatedly chased sibling links. This follow-up
targeted a different shape: all selected nodes form one contiguous run after a
large unselected prefix. Once the bounded scan crosses more misses than the
result count before its first match, a cold helper checked the adjacent marks,
walked back to the run start and verified the complete run before rewriting the
existing result array. A sparse selection with no marked neighbor falls
through to the general sort. No node slot, temporary buffer, JS/Wasm boundary
call or command ABI was added. The helper sat after the existing hot
functions to limit layout disturbance; source order does not guarantee final
code placement under ThinLTO. The Wasm and native artifacts grew by 520 and
472 bytes from `1ae2ad9`.

The new test covers a reversed middle run, a run plus a separated node, and a
run at the end of its parent. The focused facade tests passed 27/27 per
backend. Four thousand seeded ordering comparisons per backend matched the
`3764dc5` through HTML/XML, both loaders, direct/buffered execution,
moves and removals. The full 93-file suite passed 3,019 cases on each backend:
pooled Wasm 2,968 passed / 51 skipped, native 2,956 / 63, with no failures.

For performance, six arms compared `3764dc5`, `1ae2ad9`, the follow-up and an
identical copy of each. Each backend/loader used six fresh processes and 48
paired blocks per workload. The harness admitted 24 processes after 161 load
samples; sibling activity was 6–15%. The probe retained 1,148 of 1,152 rows.
Ratios below are current-head time / follow-up time, with nominal 95% bounds;
above one favors the follow-up.

| Workload | Wasm `load` | Wasm `loadFast` | Native `load` | Native `loadFast` |
|---|---:|---:|---:|---:|
| Contiguous middle run | 3.247 [3.135, 3.413] | 3.322 [3.046, 3.619] | 1.535 [1.473, 1.637] | 1.659 [1.536, 1.700] |
| Sitemap600 | 0.999 [0.945, 1.076] | 1.018 [0.977, 1.059] | 0.988 [0.958, 1.025] | 1.026 [0.981, 1.063] |

The other ordinary cases had raw medians from 0.959 to 1.041 and raw intervals
that included one. The worst point estimates were 4.3% more time for Wasm
`load` prefix and 3.0% more for Wasm `loadFast` holes (3.7% after filtering);
neither crossed the 5% gate.
The checker found no threshold misses against `1ae2ad9` in this reduced panel.
However, the Wasm `loadFast` small-selection candidate-copy control differed
by more than 10%, so that lane is inconclusive. The Wasm `loadFast` holes comparison also
missed the 5% gate against the older `3764dc5` baseline; it was within the
gate against `1ae2ad9`. Invalid controls cannot pass qualification. The final
candidate was therefore discarded without a replacement timing run.

The earlier version without the adjacent-mark guard had already completed
before the restart: 24 quiet-window processes, 72 blocks per case, 4,025 of
4,032 rows retained, admitted sibling activity 4–14.9%. It improved the middle
run 3.70× on Wasm and 1.60× on native, but the comparison against `1ae2ad9`
flagged sitemap, prefix and wrapper-access rows. An earlier unbalanced
six-arm schedule did not expose every pair equally; those results cannot
qualify a change. The corrected schedule balanced the leads, yet ordinary
slowdowns or invalid controls still prevented acceptance.

The same pre-restart panel directly compared `3764dc5` with the unchanged
`1ae2ad9`. The previous Wasm HTML600 slowdown did not recur: ratios were
0.998 [0.975, 1.015] for `load` and 1.006 [0.990, 1.022] for `loadFast`.
Native `load` sparse and repeat access, plus `loadFast` HTML600, still had raw
intervals below one, with median ratios 0.978–0.981. The direct comparison's
identical controls were within 10%. These smaller adverse observations remain
unresolved; the run does not establish that all earlier regressions are clear.

An 80-transform V8 trace for each backend and loader showed normal tiering and
no deopt or bailout messages. The JS `add`, `read` and `edit` methods reached
Maglev on native; V8 also recorded ordinary TurboFan Wasm compilation. This
diagnostic does not measure the helper alone or qualify a consumer workload.

## Why other optimization paths were rejected

The cache trial replaced the strong wrapper `Map` with a null-prototype
indexed object and shared typed-array slabs for singleton IDs. It reduced
measured retained bytes, but first wrapper access and ordinary lookups took
longer, so the changes were restored. The HTML template walk and fused
serializer also lost on ordinary work; the XML writer's control drift
prevented a valid pass.
Earlier selector shortcuts reduced work on narrow fixtures but added checks
that slowed saved pages. Transport and allocation changes saved copies or
capacity while adding passes, command costs or encoding work. The Lexbor
upgrade changed XML qualified-name and selector behavior, required extra
compatibility patches and had no timing case. These failures do not prove
those areas have no opportunity; they show that the saved bytes, avoided
visits or isolated fixture gains did not outweigh their costs in the tested
workloads. Keep the prior wrapper-cache shape, explicit disposal and Lexbor
`f4cbbcd` pin.
