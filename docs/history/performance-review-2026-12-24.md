# Traversal, selector and parser review, December 24, 2026

This review measured a candidate that stopped repeated walks along the same
chain, ordered large connected selections with a bounded tree walk and reused
root and selector information. The clearest savings came from wide selections
and from searching many roots in an HTML document with templates. Small
operations and complete page transforms still include slower runs. These
measurements cannot guarantee that every application gets faster.

## What changed

- [Traversal](../../native/nodes.c) uses the collected result count to detect
  an already collected element on unfiltered `nextAll`, `prevAll` or `parents`
  when the input contains more than 32 IDs. Smaller and filtered traversals
  keep the per-origin walk because callbacks can observe each occurrence.
  Consecutive `siblings` walks on the same parent need only fill the preceding
  origin's gap. This follows the existing `until` logic and the idea behind
  [domutils' ancestor tracking](https://github.com/fb55/domutils/blob/master/src/helpers.ts).
- [Ordering](../../native/mutate.c) retains the sibling walk. With different
  endpoint parents and more than 32 unscoped results, a preorder walk links
  marked IDs using existing scratch. It stops once misses exceed both 32 and
  four times the hits. For a shared parent, the sibling walk falls back as
  soon as misses exceed the result count. Neither walk writes the result array
  until it finds every ID. The fallback ranks disconnected roots as before.
- [Template queries](../../native/query.c) can use the reverse root index
  during scoped matching when the root list has more than 32 entries. The
  selector's `within_scope` check uses the same threshold, so smaller scoped
  template lists retain linear membership checks throughout matching. A
  template's fragment child cannot cover an explicit inner search root. The
  unscoped template evaluator can borrow the index field to emit its matches
  and keeps the linear check.
  Filtering a snapshot with exactly `*` now tests node types after validating
  every ID, including any invalid trailing ID on a boolean query.
- [Selector guards](../../native/selectors.c) partition active branches in
  one pass. When multiple active branches all require a tag, a 32-bit mask rejects impossible element
  names before the per-branch loop. Collisions still require exact matching.
  A class, ID or attribute alternative admits every tag. A single class or ID
  lookup on the whole document can consult a current summary without triggering
  a new tree scan. [Stylo's selector map](https://github.com/servo/stylo/blob/main/style/selector_map.rs)
  illustrates how tag names narrow candidate lists. This implementation uses
  one mask per document and keeps the existing plan cache and mutation rules.

No changes to the Lexbor pin, compiler options, public API, Cheerio default
in consumers, opt-in `loadFast`, strong node-wrapper cache or explicit disposal.

## Work that motivated the changes

The starting build included the pending December 20 scalar NodeHandle work on
top of `bb27b76`. Both comparison arms include it. Eight diagnostic replays
of 1,024 siblings spent 183.48 ms in traversal and 160.92 ms in edits on
global-heap Wasm. Native spent 206.39 and 29.47 ms respectively. On 1,024
nested elements the native edit phase alone took 206.63 ms. Diagnostic
counters include instrumentation costs.

A separate pooled-Wasm CPU profile of the saved English display page placed
58 of 197 samples in query execution and guard checks. Five of six saved
pages reduced the cleanup list to 24 tag branches covering only `meta`,
`link` and `script`. The sixth retained a class branch. Looking up links
under the same page's 1,566 list items returned 1,451 matches and put 86 of
148 samples in the query and chain matcher. On the 320-root relative case,
`relativeListQuery` took 38 of 208 samples and Lexbor's match and found-check
functions took 23. Profiles guide the choice of experiments. The times
below use release binaries.

## Broad comparison before the final gates

[Raw batches](performance-review-2026-12-24.tsv) contain the original full
comparison and native reference runs. Its broad candidate predates the final
small-input gates and fallback corrections documented below. Every timing cell
is a triple of batch totals in milliseconds, rounded to three decimal places.
Each batch adds the elapsed time of each complete replay, including disposal
where supported. The harness checked exact results after each clock stop and
during warmup. The six columns preserve execution order. In GroveDOM rows each
triple reads `A/B/I`, always in that order, while execution rotates through
`ABI`, `IBA`, `BIA`, `AIB`, `IAB`, `BAI`. A is the rebuilt starting checkout,
B is the initial candidate, and I is an independent byte-identical copy of A.
Separate module graphs loaded the same facade files. The direct operation
probes shared the facade code, or called the kernels directly. The runs
used no idle threshold, timing filters, medians or control normalization.
Conflicting affinity reports left CPU pinning unverified. Absolute times
varied even between identical builds.

The counts show how often B took less time than A. Each backend includes
both loaders unless a row says otherwise. The table groups workloads by
what they exercise. A direction count cannot establish a latency bound.

| B faster than A | Native | Pooled Wasm |
| --- | ---: | ---: |
| Wide traversal | 48/48 | 48/48 |
| Large template queries | 36/36 | 36/36 |
| Small and ordinary roots | 13/36 | 20/36 |
| Relative selectors | 8/12 | 11/12 |
| Dense nested union | 8/12 | 11/12 |
| Dense, sparse and detached link unions | 23/36 | 15/36 |
| Eight-node traversal | 25/48 | 26/48 |
| Demo transforms | 17/48 | 24/48 |
| Saved-page transforms | 54/72 | 53/72 |
| Repeated class and ID queries | 20/24 | 19/24 |
| Raw handle reads (shared facade) | 6/12 | 6/12 |
| Three tag-heavy lists (direct) | 18/18 | 17/18 |
| Universal filter (direct) | 6/6 | 6/6 |

The first compatible-loader `parents()` replay on 1,024 nested elements took
29.842 / 3.921 / 25.004 ms on native and 15.056 / 2.838 / 16.184 ms on
Wasm (A/B/I). Searching under the saved display page's list items took
18.516 / 12.618 / 24.339 ms on native and 30.847 / 11.383 / 25.987 ms on
Wasm in the first order. Both changes won every order on both loaders.

**Regression risk remains.** In the initial candidate, B was slower than A on
all six native `load` SVG300 batches. Five of six eight-node Wasm `load`
`prevAll()` batches were slower than both A and I. Direct Wasm plain-tag
searches and 128-root immediate next and raw parent traversals lost all six
against A. The independent controls also varied. The final-source follow-up
remeasured selected traversal axes and retained the native SVG and small-root
cases as unresolved. No general speed or release non-regression claim follows.
Verify the adverse cases on the intended release hosts before shipping.

## Workloads and references

- **Wide and small** use 1,024 or eight `i` siblings interleaved with text and
  comments, or as many nested `div` elements for `parents`. Each replay loads,
  traverses, marks the result, serializes and disposes. The ordering group
  repeats the two sorted axes and merges `p` and `h3` from 200 articles or two
  alternating classes from 1,024 sibling anchors. Sparse uses the last 20 of
  each class. Detached combines the last 48 of one class with a removed
  footer's child. The attribute callback writes each result's index.
- **Roots** covers the list-item search on the saved display page and
  `find('a')` on 1,024 articles. The ordered variant uses
  `find('> span, p > a')` on 512 articles. Few uses eight. Ordinary cases
  omit the template. The separate **relative** workload finds
  `> a, > span` under 320 articles 12 times, writing a new attribute each time.
  The **summary** case queries missing and present class and ID names on the
  saved drawing and display pages, changes a class, then queries again.
- **Authored** runs the [demo transforms](../../demo/workload.js). **Saved**
  runs the original offline MDN removal function and website-scrap-engine
  0.10.0 HTML processing with deterministic URL and resource hooks. Both
  serialized HTML and ordered discovery records must match. Page keys are
  the first eight hex digits of SHA-256 of the decompressed body. English
  drawing, month, isArray and display are `d21d10a1`, `aa43c4a3`, `d416ca20`,
  `6ecca4d2`. Chinese isArray and display are `e1cb04d0`, `4003a6dc`.
  These are offline slices. They do not qualify the published package in a crawler.
- **Relations** reads raw parent, previous and next handles from eight or
  512 elements in an already loaded document and checks identity counts.
  **Kernel** rows time previously prepared inputs with exact result checks.

The local review included the installed Cheerio 1.2.0, domutils, css-select
and parse5 sources, the pinned Lexbor tree, and native parser alternatives.
External comparisons also covered [html5ever's tokenizer](https://github.com/servo/html5ever/blob/main/html5ever/src/tokenizer/mod.rs),
[Blink's fragment parser](https://github.com/chromium/chromium/blob/main/third_party/blink/renderer/core/html/parser/html_document_parser_fastpath.cc)
and [WebKit's fast path](https://github.com/WebKit/WebKit/blob/main/Source/WebCore/html/parser/HTMLDocumentParserFastPath.cpp).
Streaming rewriters, tokenizers, arena parsers and extraction-only APIs cannot
by themselves replay synchronous callback mutations on retained node handles.
Only the following native Node APIs ran as external timing arms. They are
local comparisons, with no claim of a worldwide ranking.

### Native comparisons

- [Rusteerio 2.0.0](https://github.com/context-dot-dev/rusteerio) used its
  synchronous native `load` with one thread configured. The Node process used
  32/4 MiB for this comparison. The exact Cheerio 1.2.0 outputs matched for
  four demos, six saved transforms and four 320-element traversal cases.
  Both GroveDOM loaders used here were the compatible `load` entry on their
  respective backends. Each was faster than Rusteerio in all 84 batches.
  Rusteerio owns its reclamation schedule. GroveDOM explicitly disposed
  each document. Triples read Rusteerio / native / Wasm.
- [Parsec 0.4.0](https://docs.parsec.tools/node/) used `parsec-web` with
  the native backend, scripting on and explicit document release. Triples
  read Parsec / native / Wasm. `4efd6da6` and `fed8f8f1` are the 120- and
  600-article inputs. Parsing and reading the title favored Parsec in
  20 of 24 comparisons against native and all 24 against Wasm. For the
  authored link lists GroveDOM was faster in 3/12 native and 2/12 Wasm
  comparisons. The matched rewrite changed link targets, order and rel,
  marked images and headings, removed obsolete nodes and serialized.
  GroveDOM won 11/12 native and 12/12 Wasm comparisons there. The saved
  month and display link counts differed (487 vs 493 and 1,636 vs 1,645),
  and the two serialized rewrites also differed. The harness reported
  those four mismatches before timing. Only their title tasks were comparable.

### Other experiments

The profile and timing reviews kept the slower observations. An initial
generalization of the sibling loop cost time on dense unions. A later
version restarted sparse searches from the root and lost all six Wasm
`load` sparse comparisons. The retained version chooses a single walk and
checks the tag mask only for multiple active guards. One intermediate build
lost five of six native HTML600 samples in each loader against both controls.
The final HTML600 results are still mixed.

Two `tag[attr]` variants improved direct `a[href]` tests but had adverse
saved-page and demo runs. One lost all six Wasm `loadFast` month samples
against both controls. Moving foreign-attribute checks into the tree walk
lost 10 of 12 Wasm HTML120 title comparisons. A separate raw-navigation
loop improved bulk calls while winning only 8 of 24 public getter batches.
All four changes were removed.

A temporary Clang overlay changed one Lexbor tokenizer source. Rebuilding
the unchanged object and both 213-object archives reproduced the original
bytes. Skipping an empty text scan before an immediate `<` won 43/48
authored title batches. It also lost five of six native `loadFast` HTML600
rewrite batches against both controls. Calling the next state directly
won only seven of 24 HTML600 rewrite comparisons against A. Each experiment
matched 6,330 document, fragment and setter outputs per backend. Both were
discarded. The pinned [Lexbor tokenizer](https://github.com/lexbor/lexbor/blob/f4cbbcd91359a0ec9499e3ce7e263de629482d61/source/lexbor/html/tokenizer/state.c#L231-L270)
and the existing three patches remain unchanged.

### Reproduction notes

The original comparison used Node 24.18.0 with JIT, pooled Wasm and the local
guarded runner. Each process had a unique label, the shared lock, 45 seconds,
64/4 MiB V8 by default and a 192 MiB sampled group RSS stop. Sampling cannot
enforce a hard cap. Worker checks use 32 MiB old space. One initial selector
group ran a worker with the 64 MiB default. It was repeated at 32 MiB. An early
control hash mismatch stopped that launch before timing. The original combined
sanitizer compiler process hit the RSS stop at 200,872 KiB. Compiling the same
units separately and using a single link job stayed below the stop.

Both local targets used Clang 19.1.7, `-O3`, ThinLTO, one build job,
the project's pinned Lexbor and verified WASI 25.0 sysroot and builtins
for Wasm. Native CI pins LLVM 15. The official scripts rebuilt the release
binaries. Their bytes matched the experimental links using the same
verified archives. The original shared Wasm artifact had a different name
section, so the A side used a fresh build.

| Artifact | Bytes | SHA-256 |
| --- | ---: | --- |
| Initial A Wasm | 779145 | `092740e94ec357ea137790105ec62e4acde6b453ae1c6a2ad7c2c20087f457b2` |
| Initial B Wasm | 780041 | `6bd324413461714c30bd5476ddf0b20c97050e2d4f46f4c69b5a6acec535fc2c` |
| Initial A native | 1283144 | `6d2d757b9ff7acf0eae5c50169680aeb807cb595655f29436c6d35351c0d5ea1` |
| Initial B native | 1284632 | `23b4aacae8f57accb8d084f7b6b0a1bd4b303a318150de77f377297b2b996017` |

In the raw file `core` queries use preloaded documents. Guard cases cover
the MDN cleanup list, source and media tag lists, footer branches,
`a[href]`, a footer class, a button ID and `link`. Relative filter cases
use 960 existing element IDs. Direct `axis` cases cover contents (3),
next (4), prevAll (7), siblings (8), parents (9) and raw parent (10).
The last number in the case name is the number of roots. Each public
workload has separate `load` and `loadFast` runs. The third column marks
the shared-facade relation tests and the direct kernel probes.

## December 24 follow-up after the root-count gates

The full comparison above uses an earlier B build. The following measurements
and checks used the December 24 source and rebuilt artifacts. That version kept
the broad work reductions while gating the shared traversal tail and
template-root index at more than 32 IDs. Selector scope membership uses the
same template threshold. Unscoped tree ordering remains limited to more than
32 results, and a same-parent sparse walk falls back when skipped nodes exceed
the result count.

An eight-root template regression exposed a real correctness issue in the
intermediate threshold change. The query loop had retained the linear path
while `within_scope` still used the root index, causing native `find('a')` to
return one link instead of eight. Both paths now share the threshold. The
regression test compares eight template-bearing article roots against Cheerio
in buffered and direct execution. The large overlapping-chain and sparse
reverse-union tests cover their corresponding fallback paths.

The raw file adds `final2-axis128`, `final2-union` and `final2-rootfew` rows.
In the final 128-root direct runs, unfiltered `prevAll`, `siblings` and
`parents` were faster than both A and I in all six execution orders on both
backends. The eight-root direct `prevAll` samples were mixed, and the dense and
sparse union samples varied by backend and order. The four final `few` root
replays produced matching outputs under `load` and `loadFast` for Wasm and
native. These narrow runs do not replace the broad comparison or establish a
general non-regression result.

The first SVG300 retest paired the `bb27b76` native addon with the pending
scalar facade. That build lacked the new binding and differed from the
December 24 starting build. Exclude its nine blocks (A/B 0.626).

The corrected native SVG300 panel used the scalar NodeHandle baseline.
Both baseline copies used the same artifact, and the
candidate matched the recorded final native artifact. The panel ran three
groups of six cycles with 40 warmups and eight replays per timed batch. All
54 mirrored blocks passed their independent probe checks and exact-output
checks. The baseline artifact was 1,283,144 bytes with SHA-256
`6d2d757b9ff7acf0eae5c50169680aeb807cb595655f29436c6d35351c0d5ea1`. The
candidate was 1,285,080 bytes and matches the December 24 hash below.
The primary median A/B was **0.972** (25/54 faster for B). The three
process medians were 0.909, 0.900 and 1.140. Comparing the independent
baseline copy with the candidate gave I/B 0.956 (26/54 faster for B).
The identical-code control A/I was 1.036. Both baseline comparisons
favored the starting build overall, with a reversal in the third process.
The earlier six-cell slowdown remains an adverse observation. This retest
cannot establish a general performance bound or measure the whole change
from `bb27b76`.

The final source passed all 93 test files, covering 3,030 cases per backend.
Pooled Wasm passed 2,979 with 51 skips. Native passed 2,967 with 63 skips.
The 214 focused traversal, root, selector and mutation tests passed on each
backend. Each backend also completed 400 seeded cases across seeds 1738742569
and 2523425963, including template generation for the second seed. Both
portable browser VM configurations passed 810 cases with 35 skips. These runs
used the final Wasm artifact. No live documents or backing bytes remained at
the end of the fuzz runs. The final native source also passed the
AddressSanitizer and UndefinedBehaviorSanitizer allocation-fault harness. A
single compiler invocation hit the sampled RSS stop. Compiling translation
units separately and linking with one LLD job completed below the stop.

An initial direct process launch hit the sampled RSS stop during Node startup
before it printed test output. Final verification used a 100 ms launcher delay
before executing Node 24.18.0. The normal 45-second timeout, shared lock,
64/4 MiB settings and 192 MiB sampled group RSS stop remained active. Worker
tests used 32 MiB old space. The wide-form test needs 64 MiB and passed with
test isolation disabled after an exploratory 32 MiB run reached the V8 heap
limit.

| Final-source artifact | Bytes | SHA-256 |
| --- | ---: | --- |
| Wasm | 780285 | `4f08a278d8d49f78e79f1956ca31f32caf8332aef9eddccbda5ce03c70bd8e8e` |
| Native | 1285080 | `b2f09aa3088e56ffa725131baba857f8e91c6f4c6c60cf33a6838d63286e8313` |

Hosted CI, actual browser engines, registry installation and qualification
against a published-package consumer remain unverified.
