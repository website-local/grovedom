# Traversal and selector review, December 25, 2026

**On December 25 we held the combined commit.** Large overlapping
traversals and template searches consistently ran faster, but one dense
Wasm union with an attribute callback took 15.3% longer by paired median.
The source of that loss remains open.
The [correctness checks](../testing.md#traversal-and-selector-review-2026-12-25)
found no remaining output differences in the tested cases. The
[December 26 follow-up](attribute-followup-2026-12-26.md) records the
subsequent fix and the decision to keep the combined change locally.

The [December 24 comparison](performance-review-2026-12-24.md) started from
`bb27b76` plus the [scalar NodeHandle changes](optimization-revisit-2026-12-20.md#scalar-nodehandle-traversal).
Its broad measurements predated the input thresholds. This review compares
the full change with `bb27b76`, including each version's own JavaScript
and rebuilt binary.

## Results against `bb27b76`

Each cell gives the range of raw paired median speed ratios across the named
cases and both loaders. A ratio above one favors the revised build. The
counts show how often it beat the primary baseline across complete blocks.

| Workload | Native | Native wins | Pooled Wasm | Wasm wins |
| --- | ---: | ---: | ---: | ---: |
| 1,024 origins, four overlapping axes | 6.059–10.763 | 144/144 | 1.785–6.014 | 144/144 |
| 512 or 1,024 roots with templates | 2.249–3.456 | 72/72 | 2.325–3.433 | 72/72 |
| Links under 1,566 list items on the saved display page | 2.155–2.170 | 36/36 | 2.245–2.413 | 36/36 |
| Raw parent and neighbor identity, 512 items | 1.177–1.264 | 117/144 | 1.349–1.520 | 129/144 |
| Relative list, 320 roots | 1.130–1.158 | 107/144 | 1.179–1.180 | 126/144 |
| Six offline page transforms | 1.010–1.138 | 150/216 | 1.027–1.281 | 150/216 |
| Eight origins, four overlapping axes | 0.914–1.085 | 145/288 | 0.921–1.051 | 131/288 |
| Nested, dense, sparse and detached unions | 0.957–1.061 | 161/288 | 0.867–2.120 | 162/288 |
| Four demo workloads | 0.981–1.036 | 438/864 | 0.958–1.002 | 394/864 |

The universal filter on 960 IDs gave 10.926 on native and 13.519 on Wasm.
The tag list gave 1.105 and 1.228. The Wasm plain-tag estimate changed
from 0.978 to 1.031 after filtering. Only 253 of 432 Wasm direct blocks
passed the probe. Other work competed for CPU time at process setup.
The saved responses exercise a local transform. They cannot qualify the
published package or show an advantage over Cheerio.

### Slower and unresolved cases

- **Dense Wasm union.** The `load` case joined 512 pairs of sibling links,
  set an attribute from the callback index and serialized the result.
  A/B was 0.867 [0.832, 0.883], with 10/36 wins, A/I 1.026 and I/B
  0.946. All blocks passed the probe. The process medians were 0.841,
  0.870 and 0.870. Both starting orders favored A (0.860 and 0.876).
  The `loadFast` ratio was 0.947 [0.876, 1.046].
- **Attribution.** Both endpoints share a parent, so the new preorder
  walk never runs here. Four instrumented `load` replays spent 0.23 ms
  in baseline ordering and 0.15 ms in revised ordering. Each side made
  4,100 reads and 4,096 combined writes and reads, totaling 23.61 and
  23.35 ms respectively. These short instrumented samples describe the
  work and cannot explain the loss in uninstrumented elapsed time.
  Removing the preorder walk would forfeit the nested Wasm result
  (2.083 and 2.120) without isolating the dense-case cause.
- **Small traversals.** Native `loadFast` siblings gave 0.914
  [0.841, 1.029], with A/I 0.945. Wasm `loadFast` parents gave 0.921
  [0.820, 1.003]. Wasm `prevAll` gave 0.944 and 0.945. These intervals
  include a tie and substantial losses.
- **SVG.** Native `load` gave 1.004 [0.953, 1.034], 55/108 wins and A/I
  0.988. The two starting orders gave 0.983 and 1.016. Native `loadFast`
  gave 0.981 [0.959, 0.999] with all six process medians below one, but
  I/B was 1.017 and A/I was 0.986. Wasm gave 1.002 and 0.983. The
  [earlier negative native result](performance-review-2026-12-24.md#december-24-follow-up-after-the-root-count-gates)
  remains part of the record.

## Repairs

- The new single-ID binding could turn a fractional or out-of-range axis
  into a valid one. For example, native treated `10.25` as a raw parent
  read, and conversion to a 32-bit integer could wrap `2 ** 32 + 10`.
  Both bindings now reject these values before dispatch.
- A scoped query records whether it built the root index. The matcher
  follows that decision. This removes a second copy of the threshold that
  had caused a missing-link bug during the previous review. The test reuses
  handles across reordered lists of 8, 33, 32, 35 and 8 roots, including
  duplicates and a root inside a template.
- The traversal loop separates immediate links, child lists and chains.
  Only unfiltered chains above 32 origins stop on reaching a collected
  element. Unfiltered consecutive sibling walks can fill the previous
  origin's gap. Filters still receive every occurrence.

## Native regression investigation

In the first validation build (`fix1`), the native immediate-next kernel
probe with 128 origins took 5.7% longer by paired median. Moving chains
alone into a helper (`chains`) or moving all four overlap cases
(`overlap`) still left extra checks in the compiled ordinary loop. Both
versions lost all six process medians for immediate next and raw parent.
The revised switch (`dispatch`) moved the decision ahead of the walk.
Each row covers 72 mirrored blocks per operation. A ratio above one
favors the candidate.

| Build | Next A/B | Next A/I | Raw parent A/B | Raw parent A/I |
| --- | ---: | ---: | ---: | ---: |
| First validation | 0.946 | 0.997 | 0.982 | 0.957 |
| Separate chains | 0.896 | 1.000 | 0.925 | 0.984 |
| Separate overlap cases | 0.895 | 0.971 | 0.920 | 0.978 |
| Revised switch | 1.043 | 0.976 | 0.979 | 0.987 |

These probes use typed arrays. The public raw getters use the single-ID
binding. The native `raw512` replay, including load and disposal, measured
1.177 with `load` and 1.264 with `loadFast`. The native document control
structure grew from 1,736 to 1,744 bytes. A 128-paragraph template fixture
reported the same 228 allocation requests and 1,355,200 live backing bytes
on both versions after a list query and navigation.

## Reading the measurements

The [paired blocks](performance-review-2026-12-25.tsv) keep builds separate.
A is `bb27b76`, B is the candidate and I is a second, byte-identical A.
Each fresh Node process loaded three independent module graphs. Imports
rotated through `ABI`, `BIA`, `IAB`, `IBA`, `AIB`, `BAI`, using the first
three for shorter groups. Block zero starts in import order and later
blocks advance through that cycle. Each block runs the order and its
reverse, with two timed batches per arm. Cases rotate within each group.

The raw columns report medians of paired time ratios. `wins` counts blocks
where B beat A. `A-first` and `B-first` split A/B by the first appearance
of each arm. The batch durations are medians of the two-batch mean in
milliseconds. Each group lists block totals in A/B/I order in tenths
of a microsecond. The harness verified that each process ran on its
assigned CPU and used no activity cutoff. The tables omit processor
identifiers and activity readings.

Three independent [CPU probes](../../demo/comparison.js) surround the two
halves. A leading `!` marks a block excluded from the filtered columns
because the probe maximum exceeded 1.5 times the minimum. The raw columns
include every complete block. Both intervals use the project's
[nominal 95% bounds](../benchmarks.md#reading-noisy-pairs). The controls
remain separate. Adjacent blocks can share compilation and GC effects.

The harness checked every warmup and timed result outside the clock.
Public cases included document creation and disposal. Direct probes used
preloaded documents. The [workload descriptions](performance-review-2026-12-24.md#workloads-and-references)
cover the same inputs. The new navigation cases checked parent and neighbor
identity on eight or 512 list items. Direct query cases used a template
and 320 articles. The universal filter received 960 IDs. Traversal probes
used 128 elements separated by comments and text, or the first eight.
The saved cases used preloaded offline responses and checked both output
HTML and ordered resource records.

## Build and verification

All 66 processes per backend completed for the revised build. Each backend
checked 1,545,180 results, including warmup and preflight comparisons.
The probe retained 2,851 of 2,880 native blocks and 2,640 of 2,880 Wasm
blocks. Native and Wasm output hashes matched for every shared workload.
The additional 30 native processes in the TSV cover the three earlier
implementations separately.

The Wasm document control structure grew from 928 to 944 bytes. The same
128-paragraph fixture used 228 allocation requests and 779,228 live backing
bytes in both builds. The control sizes are per document. The backing
measurements refer only to that fixture.

Local release builds used Clang 19.1.7, `-O3`, ThinLTO, the pinned
patched Lexbor revision `f4cbbcd9` and the WASI 25.0 sysroot and builtins.
Native CI uses LLVM 15. The timings used Node 24.18.0 with the JIT and the
[workspace resource limits](../testing.md#traversal-and-selector-review-2026-12-25).

| Artifact | Bytes | SHA-256 |
| --- | ---: | --- |
| Native A and I | 1282400 | `a8b23372ce6b3da55534facc270d985c3d6026019f9b4908872029b3461b3b08` |
| Native B | 1284376 | `82ec5be4b35291f091050a272bee21e2849eb2e5722f8e78bb3f16f15ccf1fdd` |
| Wasm A and I | 779151 | `d915f532753a1e3727be583a9d80442e5f31714a5636b85a3c4ee17df6ce5a9c` |
| Wasm B | 780474 | `036f7cd98ec76db51048df8789e14e7f76c883b3e4668f0b44b27232a370691d` |
