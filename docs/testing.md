# Correctness tests

`npm test` runs deterministic Node tests against the backend selected in
[setup](prototype.md#checks). The suite needs no external network, browser or
benchmark run. The demo-server test uses loopback. DOM cases dispose
their documents, including on failure.

| Source | What is checked |
|---|---|
| Cheerio 1.2.0 | Attributes, traversal, mutation, forms, CSS, extraction, static helpers and loading; fixed parser trees and differential API behavior |
| jQuery 3.7.1 | Selected whitespace/class, fragment insertion, mixed content and callback-index regressions |
| WPT / DOM, HTML and CSS standards | Selector order/scope/identity, escapes, static snapshots, duplicate IDs, foreign fragment CDATA and formatting-element parsing |
| GroveDOM regressions | Buffered observations, callbacks, handles/disposal, worker ownership, Wasm growth/pools, options, faults and standalone declarations |
| Balanced generated corpus | 48 seeded HTML/XML/SVG inputs covering width, depth, Unicode, long values, namespaces, malformed input, templates, forms and retained selections |

The [Cheerio/jQuery](../test/upstream/README.md) and [WPT](../test/web-platform/README.md)
manifests identify sources, licenses, adaptations and exclusions. Imported WPT
assertions are fixed upstream data. Independent tree checks verify reciprocal
links, acyclic structure and stable handle identity; exclusions do not count as passes.

## Current qualification

### Published 0.1.5

The maintainer reported the experimental 0.1.5 release on 2027-01-02.
The [local checks](#extraction-and-html-tag-searches-2027-01-02) cover the
runtime at `5630e36`. The next two commits through `7b4a92c` updated only
Node type declarations and GitHub Actions.

The [reported CI comparisons](benchmarks.md#015-reported-ci) cover pooled
Wasm on four shared workloads. The tables do not identify the release
artifacts or report the other jobs. The portable checks below exercise
browser modules under Node. Actual browsers and [MDN qualification with
the published package](integration.md#grovedom-015) remain open.

### Extraction and HTML tag searches, 2027-01-02

[Read tests](../test/read-optimization.test.mjs) cover repeated fields,
empty and absent attributes, URL resolution, boolean properties, synthesized
values, Unicode, embedded NULs and values larger than the packed output limit. [Selection tests](../test/selection-reuse.test.mjs)
check changes from getters and callbacks, root replacement and disposal.
[Selector tests](../test/selector-guards.test.mjs) cover tag names introduced
by renames and inserted or detached fragments. Rebuild both backends with
the matching facade before testing the new private read operations.

| Configuration | Passed | Skipped |
| --- | ---: | ---: |
| Pooled Wasm | 2,934 | 51 |
| Global Wasm | 2,933 | 52 |
| Per-document Wasm | 2,933 | 52 |
| Native | 2,925 | 60 |

The local run covered 87 of 93 files, with zero failures or cancellations.
The table excludes child-process fixtures for lifecycle, insertion,
selector nesting and Wasm memory. Those passed separately. Each configuration
also passed 400 seeded inputs (seed 30122617) with buffered and direct
execution and no live documents or backing bytes at exit.

Both portable browser VM modes passed 810 cases with 35 skips each.
The browser decoder passed 139 focused tests. The [native fault harness](../test/faults.c)
passed without sanitizers, including recovery after partial output growth
failed in all three list reads. See the [performance comparison](benchmarks.md#extraction-and-html-tag-searches-2027-01-02).
The local run excluded six CI and command-line files.

### Forms, class toggles and Wasm diagnostics, 2026-12-30

[Form tests](../test/consumer-semantics.test.mjs) compare HTML and XML
control filtering and multi-element `val()` with Cheerio 1.2.0. A local
comparison matched all 192 serialization outputs per configuration across
both loaders and execution modes. It included repeated forms, detached
controls and edits.
The [wide-form test](../test/form-width.test.mjs) checks that 130,000
disabled inputs leave the wrapper cache unchanged. Its isolated native
run used about 121 MiB peak sampled RSS, down from 173 MiB.
[Whole-class toggles](../test/selection-reuse.test.mjs) ignore inherited
saved values in scalar and callback calls.

The local run covered 87 of 93 test files in bounded groups, with no
failures or cancellations. The totals below exclude child-process fixtures
for lifecycle, repeated insertions, selector nesting and Wasm memory. Those
passed separately. Six CI and command-line files remain for hosted testing.

| Configuration | Passed | Skipped |
| --- | ---: | ---: |
| Pooled Wasm | 2,926 | 51 |
| Global Wasm | 2,925 | 52 |
| Per-document Wasm | 2,925 | 52 |
| Native | 2,917 | 60 |

Each configuration also completed 400 seeded cases (seed 30122617) in both
execution modes. All ended with zero live documents and backing bytes.
With a fresh Wasm heap per document, weak references in development
diagnostics kept discarded runtimes alive throughout the synchronous run.
The run exceeded the 192 MiB sampled RSS limit. Tracking the owner directly
interfered with finalization when reading counters. A detachable diagnostic
record fixed both problems. The full run then completed in one process
at about 90 MiB sampled peak. [Owner tests](../test/wasm-owner-state.test.mjs)
check live counts and the diagnostic reference after disposal.

The rebuilt native binary matched the reviewed one exactly. The Wasm
build differed only in compiler-generated function name suffixes. Staged
Node, browser-module, native and worker contracts passed. All 64 packaged
demo outputs matched both Cheerio configurations. The standard and fallback
browser VMs each passed 810 cases with 35 skips. This local run excluded
hosted builds, npm archive installs, real browsers and downstream checks.
See the [paired measurements](benchmarks.md#form-serialization-and-class-toggles-2026-12-30).

### Local 0.1.5 package rehearsal

The runtime at `abb9db0` passed 92 release, CI and benchmark checks
plus 166 package, compatibility and workload checks on each backend.
The local build hashes matched the binaries used in the
[demo comparison](benchmarks.md#local-015-candidate). All 37 Wasm and
32 native package files matched their expected inputs and manifests.

We used local test archives to exercise release integrity checks and
Pages assembly. An isolated consumer without Cheerio passed the Node,
browser-module, native and worker contracts. Across both loaders and
execution modes, 64 demo outputs from the packages, Pages and its
control matched both Cheerio configurations. The two browser VM modes
each passed 810 cases with 35 skips.

The [hosted workflow](releasing.md#verification) covers builds, type checks,
packing and installation. The local rehearsal used its own archives and
did not cover real browsers or downstream applications.

### HTML attribute presence queries, 2026-12-26

The [selector regression test](../test/selector-guards.test.mjs) compares
cached `tag[attr]` queries with Cheerio across two roots. The first starts
empty, then gains a previously unknown tag. The test checks attribute edits
and repeats the search after detaching the second root. It distinguishes
attribute presence from an empty value and a descendant combinator.

All 93 files passed on each backend. Pooled Wasm passed 2,992 cases with
51 skips and native passed 2,979 with 64 skips. Each backend completed
400 seeded cases in both execution modes with zero live documents or
backing bytes at exit. In a local extension of the native fault harness,
a 300-match `p[data-x]` query recovered from five injected allocation
failures. A second query recovered from three failures while collecting
240 matches across 60 roots in reverse order plus a duplicate. Retrying
preserved the order even when the result generation counter wrapped.
Staged packages passed the Node, worker and browser-module contracts.
Both browser VM modes passed 810 cases with 35 skips each.

### Attribute follow-up, 2026-12-26

The [queue and name changes](history/attribute-followup-2026-12-26.md)
passed all 93 test files twice on both backends. Each run covered 3,042
cases with zero failures or cancellations under the [same resource limits](#attribute-callbacks-2026-12-26).
The table shows counts per run and the higher sampled peak of the two runs.

| Backend | Passed | Skipped | Peak sampled group RSS |
| --- | ---: | ---: | ---: |
| Native | 2,978 | 64 | 178,412 KiB |
| Pooled Wasm | 2,991 | 51 | 176,516 KiB |

New tests replace a one-node selection during value coercion and reuse
equal-length names across removal and fragment replacement. Existing
tests cover buffer growth with unchanged UTF-8 submission lengths.

- Native, pooled Wasm and global Wasm each matched the first fix and a
  Cheerio reference on 928 generated cases. These include two documents,
  nested writes, repeated targets, object values, Unicode, growing buffers,
  both loaders and both execution modes. Cheerio treated a function passed
  to `.html()` as text, so the reference used `.each()` for that transform.
- Each backend completed 400 cases with the two December 25 fuzz seeds
  and zero live documents and backing bytes at exit. Six focused files
  passed 92 cases with the document heap and 91 with the global heap.
  The global heap skipped the individual heap release check.
- Two additional seeds, 20261226 and 20261227, covered 500 cases each
  per backend in both execution modes. The second enabled templates.
  Across both seeds, 890 cases matched Cheerio and 110 exercised malformed
  input. Repeated XML cloning in case 379 of the second seed exhausted the
  64 MiB V8 heap when both results were held together. Running Cheerio
  separately let both backends match each observation, callback event
  and selector result within the limit. No live documents or backing
  bytes remained.
- Native and all three Wasm heap modes each passed 2,600 additional
  traversal, filtering, root query and ordering checks. Each also passed
  72 callback scenarios with 127,560 visits, including repeated and
  detached targets, nested writes and selections of up to 8,193 entries.
  With diagnostics and a separate Wasm heap per document, two synchronous
  runs crossed the 192 MiB sampled RSS stop. Smaller groups passed, as
  did one process yielding between cases. The staged package completed
  the synchronous run without diagnostics at a sampled peak of 92,632 KiB.
- The browser dependency check flagged a Node global's name in a comment.
  After rewording that comment and restaging the packages, the Node,
  browser-module, native and worker contracts passed. Each browser VM
  configuration passed 810 cases with 35 skips. Real browsers, registry
  installation and hosted CI remain unverified.

The local Wasm build used Clang 19.1.7, ThinLTO, `-O3`, WASI 25.0 and the
pinned patched Lexbor source. Its imports, exports and target features
matched the original module. The C changes for this follow-up apply
only to Wasm. The December 25 native sanitizer results do not cover the new
Wasm path. The [full type checks](#traversal-and-selector-review-2026-12-25)
remain open.

### Attribute callbacks, 2026-12-26

The [callback fix](history/attribute-callbacks-2026-12-26.md) passed all
93 test files on both backends. Each suite ran 3,034 cases with no
failures or cancellations.

| Backend | Passed | Skipped | Peak sampled group RSS |
| --- | ---: | ---: | ---: |
| Native | 2,970 | 64 | 176,476 KiB |
| Pooled Wasm | 2,983 | 51 | 181,672 KiB |

The new tests check the 1,024-link callback sequence, mixed selections
across the 4,096-ID boundary, repeated handles, membership changes,
attribute snapshots, nested writes during coercion and Unicode names
and values. Wasm tests also check invalid operands, disposal and writes
that succeed before a subsequent read fails.

- Each backend matched the previous build in 1,400 additional HTML and
  XML callback cases across both loaders and execution modes. The two
  [December 25 fuzz seeds](#traversal-and-selector-review-2026-12-25)
  ran 400 cases per backend in both execution modes, with zero live
  documents and bytes at exit.
- Six focused files passed 93 cases with the document heap and 92 with
  the global heap. The global heap skipped the check for releasing an
  individual Wasm heap buffer.
- A two-document stress check ran 65,896 callback visits on each Wasm
  heap policy and on native. String conversion wrote large Unicode text
  to the other document while a selection crossed two filter boundaries.
  All values matched, including after global heap growth. No live
  documents or backing bytes remained after disposal.
- Locally staged packages passed the Node, browser-module, native and
  worker contracts. The portable VM passed the release checks with and
  without `TextEncoder.encodeInto`. Each configuration also passed 810
  standards cases with 35 skips. Real browser engines and registry
  packages remain unverified for this change.

Node 24.18.0 ran with the JIT, 64/4 MiB V8 settings, a shared lock,
a 45-second timeout and a 192 MiB sampled group RSS stop. Workers used
32 MiB old space. The wide-form case ran without test isolation. The
benchmark harness unit test ran with optional host metadata unavailable.
This JavaScript change reused the verified December 25 binaries.

### Traversal and selector review, 2026-12-25

The [revised build](history/performance-review-2026-12-25.md) passed all
93 test files on both backends. The suite covers 3,030 cases per backend
with no failures or cancellations. The [December 24 tests](history/performance-review-2026-12-24.md#december-24-follow-up-after-the-root-count-gates)
used the earlier bindings and traversal loop.

| Backend | Passed | Skipped | Peak sampled group RSS |
| --- | ---: | ---: | ---: |
| Native | 2,967 | 63 | 176,048 KiB |
| Pooled Wasm | 2,979 | 51 | 175,140 KiB |

Node 24.18.0 used the JIT, 64/4 MiB V8 settings, a shared lock, a 45-second
timeout and a 192 MiB sampled group RSS stop. Worker tests used 32 MiB old
space. The wide-form test used 64 MiB with test isolation disabled.

The six focused files passed 214 cases per backend. They cover single-ID
validation, repeated callbacks, root lists on both sides of the index
threshold, detached unions and selector guards after edits. Each backend
also ran 200 fuzz cases per seed (1738742569 and 2523425963), in buffered
and direct modes, with templates on the second seed. No live documents
or backing bytes remained after any run.

Additional local checks per backend covered 27,416 HTML and XML comparisons
with `bb27b76`, 30,732 checks of the 12 axes against tree links, 25,920
ordering checks and 28,000 selector checks after mutations and cache
turnover. The native allocation-fault harness and 108 additional injected
failures passed with AddressSanitizer and UndefinedBehaviorSanitizer on both
the kernel and patched Lexbor.

Locally assembled packages passed the Node, native, browser-module and
worker consumer checks. Both portable browser VM configurations passed 810
cases with 35 skips each. Real browser engines, hosted CI, registry
installation and published-package consumer qualification remain open.

The full workspace and standalone package TypeScript checks exhausted the
64 MiB heap. A narrower compiler API check of the three project declarations
and `test/types.ts` passed with ES2022 and a subset of Node declarations.
The public declarations did not change. The full type checks remain open.

### 0.1.5 CI regression review and rollback, 2026-12-20

The supplied CI reports for `e465348` and `2faff8d` show lower Cheerio ratios
on articles-120 and SVG in the latter run. They are separate hosted runs, and
their identical-code controls also moved. A local raw parent/candidate replay
did not show a consistent direction. The only runtime change in `2faff8d`
removed two own cache defaults from every node record in favor of a shared
prototype. Commit `374f3f4` reverts that unqualified change and restores the
runtime source at `e465348`. Keep both reports separate in the
[release benchmark history](history/release-benchmarks.md#015-supplied-ci-reports-for-3764dc5-e465348-and-2faff8d).

The restored source passed all 3,020 local Wasm cases (2,969 passed, 51
skipped) and native cases (2,957 passed, 63 skipped), with no failures. The
wide-form native case ran under the reviewed larger memory cap. Portable
browser checks passed 810 cases with 35 skips in both current and fallback
modes, and 170 release contracts passed. Hosted CI for `374f3f4` remains
unconfirmed. This rollback does not establish a performance gain or qualify
the current-package MDN adoption gate.

### December 17 bounded `index(array)` optimization

All 93 test files passed individually against the updated JavaScript façade.
Pooled Wasm passed 2,969 of 3,020 cases with 51 skips. Native passed 2,957 of
3,020 with 63 skips. Neither backend had failures. Worker tests used the
reviewed 32 MiB V8 heap. The focused array-iteration file also passed 21 cases
on each backend, including getter order, foreign-node validation, changing and
coercible proxy lengths and disposal during array access.

The standalone TypeScript check could not finish under the workspace's 64 MiB
V8 heap limit. No declaration files changed in this optimization.

### December 15 sibling ordering and live attributes

The [review](history/sibling-order.md) added checks for dense, sparse,
disconnected and reordered siblings, mixed text and element callbacks, and
inherited node and selector cache values. The four inheritance cases failed
on the previous Wasm build. The final 93 files ran in bounded groups on
Node 24.18.0 with rebuilt release artifacts. Of 3,019 cases per backend,
pooled Wasm passed 2,968 with 51 skips and native passed 2,956 with 63
skips. Neither had failures or cancellations.

Each backend also completed 200 seeded fuzz cases (400 executions, seed
1738742569), with zero live documents and zero live bytes at exit. Normal
and fallback portable module sandboxes each passed 810 cases with 35
skips. These local checks do not cover hosted CI, actual browsers or a
published-package consumer replay.

The December 16 dense-run follow-up added middle, gap-fallback and end-of-list
ordering cases. The experimental artifacts ran all 3,019 suite cases per
backend with the same skip counts and no failures. Four thousand seeded union
comparisons per backend also matched after moves and removals. Performance
controls did not qualify the change, so the new helper was withdrawn. These
full-suite counts describe that discarded candidate.

### December 13 selection splice

The [typed-ID splice trial](benchmarks.md#selection-splice) passed the original
316 focused checks and 3,600 seeded edits per backend. Two new
[regression cases](../test/selection-reuse.test.mjs) exposed lost array entries
with inherited setters and a disposal hook during typed-array slicing.
Both loaders now use the `992cf3a` implementation again. Tests also cover
argument coercion, omitted counts, validation order, snapshots and bounded
buffer retention.

After restoration, all 93 test files ran in bounded groups on Node 24.18.0
using rebuilt release artifacts and Lexbor `f4cbbcd`. Each backend ran
3,009 cases. Pooled Wasm passed 2,958 with 51 skips and native passed 2,946
with 63 skips. Neither had failures or cancellations. The four files covering
selection reuse, byte input, read optimizations and transfers also passed
with global heaps (96 passed, one skip) and document heaps (97 passed).
The combined document-heap run hit the 192 MiB sampled RSS stop. Running
the four files separately kept the same limit and peaked at 131,684 KiB.
Both the standard and fallback browser-module sandboxes passed their release
contracts and 810 conformance cases each, with 35 skips each.

The benchmark tests cover equal exposure of identical graphs, complete
and interrupted blocks, probe shape, import order, async initialization and
output changes within a batch. An offline CI simulation verified all 36
rows, including eight controls and the summary bounds, using reduced inputs,
a deterministic clock and the local build in both package slots. This checks
reporting only. Hosted CI and actual browsers were not rerun for this review.

### December 13 filtering and transfer rollback

After rolling back the [filtering and transfer experiments](benchmarks.md#filtering-and-transfer-experiments-2026-12-13),
the restored source passed 215 focused tests on each of pooled Wasm and
native, with no skips or failures. They covered selection membership,
callbacks, ownership, compatibility, byte input, attribute JSON and command
boundaries. Both builds used Lexbor `f4cbbcd`.

The 130,000-control XML form test also passed separately on both backends.
An earlier native run with a test-runner process hit the 192 MiB sampled RSS
stop. Running the same file directly on the restored code kept the limit in
place and peaked at 172,708 KiB native and 151,824 KiB Wasm. These are
focused restoration checks, not a full release qualification.

### December 12 experiment restoration

The [layout, transport and Lexbor review](history/transport-review.md) retained
no runtime changes. Both release binaries rebuilt from the checkout matched
the measured `992cf3a` binaries byte for byte. Of 219 focused cases, pooled
Wasm passed all 219; native passed 213 with six Wasm-only skips. These cover
input and command boundaries, observations, ownership, raw links, XML names,
foreign content and selectors. The new checks exercise UTF-8 tails around a
64 KiB reservation, queued attribute names at and beyond the 16 KiB transfer
boundary, invalid trailing IDs, and sibling identity after removal.

The earlier 3,001-case runs per backend, fuzzing, memory and sanitizer checks
covered the discarded combined experiment. The upstream Lexbor trial had its
own [compatibility checks](history/transport-review.md#lexbor). Neither
qualifies a new release or downstream integration.

### December 5 experiment restoration

The [library experiments](history/library-experiments.md) retained no production
optimization. Release Wasm and native artifacts rebuilt byte-identically to
their experiment baselines. The final suites covered 93 files and 2,999 cases
per backend: pooled Wasm passed 2,948 with 51 exclusions; native passed 2,936
with 63 exclusions. Both had zero failures. The 16 added cases cover custom
pseudo-selector error ordering, contexts, mutation and nth-of ordinal behavior.

The ordinary suites used the 64 MiB V8 old-space limit; worker checks used
32 MiB. Two earlier grouped attempts exhausted 32 MiB and are not passing
evidence. These checks do not add published-package consumer or actual-browser
qualification to the November results below.

### 0.1.5 development build (`ba9e3b6`, November 27)

<a id="unreleased-015-ba9e3b6-november-27"></a>

Three new cases failed on the November 26 Wasm build and passed after the
facade fixes. Both loaders now resolve a class callback's return value before
observing writes it queued. No-op results leave a buffered XML error for the
next DOM read; real edits still observe it. Fast `eq()` also retains and
replaces its member when the host defines read-only properties on `Object.prototype`.

| Final local check | Result |
|---|---|
| Full suites, 92 files and 2,983 cases per backend | Pooled Wasm: 2,932 passed, 51 excluded. Native: 2,920 passed, 63 excluded. Zero failures. |
| Seeded fuzz, each backend | Seed 1738742569: 200 cases / 400 executions; no live documents or backing bytes at exit. |
| Additional Cheerio comparisons, each backend | 5,280 class cases and 1,280 selector cases matched across both loaders, HTML/XML and buffered/direct execution. All 33 structural cases also matched on Wasm. |
| Selection, traversal and transfer tests on other Wasm heaps | Document: 96 passed. Global: 95 passed, one excluded. |
| Assembled packages and portable VM | 76 public contracts per Node, browser and native entry and per package worker. Normal and fallback browser VMs each passed 810 with 35 excluded. |
| Native allocation failures | The kernel and patched Lexbor were rebuilt with ASan/UBSan. The fault harness passed, including partial class edits and recovery. |

TypeScript 6.0.3 passed the standalone Node/native and browser fixtures with
strict library checks. The workspace fixture passed with ES2022 and Node types;
all four project files also passed diagnostics with the original configuration.
The one-shot workspace run, which also checks external declarations together,
exceeded the local memory budget. No declaration signatures changed.

The [November 26 consumer and timing results](history/fast-selection.md) predate
these fixes. After discarding the scalar-write experiment, all 183 focused
pooled-Wasm tests passed on the restored runtime. Hosted CI, actual browsers
and the consumer using a published package were outside these local checks.

### Published 0.1.4

The full local suites at `5026b83` covered 2,946 cases per backend, **before**
the Node/Wasm decoder correction. The correction passed 146 focused checks across
backends, heaps and portable transport, plus package and VM contracts. Development
and release CI were reported passing for `aaf989b` before npm publication on
November 15. See the
[decoder and release record](history/selection-and-namespace-reuse.md#decoder-correction).

## Browser entry

Build matching Wasm, then serve the repository root:

```sh
node scripts/serve-demo.mjs . 8080
```

Open `http://127.0.0.1:8080/test/browser-correctness.html`. By default the
page loads `/build/wasm/grovedom.wasm`; for a different build, supply
`?wasm=/path/to/grovedom.wasm` pointing to a file the server can serve.
The page runs the selected 845 WPT-derived cases through async initialization
and reports passes, failures, exclusions and known failures separately. It
makes no benchmark or CDN request. A resolved known failure requires review.

### Reported browser runs

The supplied 2026-10-17 results match the 0.1.1 suite; binary hashes were not supplied:

| Browser | Passed | Failed | Skipped | Known failures |
|---|---:|---:|---:|---:|
| Firefox 150 | 810 | 0 | 35 | 0 |
| Chromium 140 | 810 | 0 | 35 | 0 |

Both skip lists match the pinned manifests. The 845 cases comprise 721 selector,
68 escape and 28 additional DOM cases in both execution modes. The 35 skips are
33 scope/compatibility exclusions and two lone-surrogate escapes. These selected
transformations do not cover the entire API, WebKit or broader browser fallback
behavior; browser support remains best-effort.

### Portable checks

```sh
node --experimental-vm-modules test/browser-sandbox.mjs
GROVEDOM_BROWSER_FALLBACK=1 node --experimental-vm-modules test/browser-sandbox.mjs
```

These run under Node with no Node globals in the browser module context. They
exercise the portable graph, not a browser engine. Optional `PACKAGE_ROOT TEST_ROOT`
arguments select an assembled package and its matching fixtures. Pages checks
use fixtures from the same release as the binary.

## Additional checks

[Setup](prototype.md#checks) covers standalone declarations, separate sanitizer
builds and owned-buffer fault injection. Fault tests recreate the document for
each countdown, then check retries, another live owner and idempotent disposal.
They cover input/transfer/output/result growth, query mark rollover, fragment-parent
restoration, scoped ordering, child IDs and `until` traversal. They do not inject
every Lexbor or host allocation failure.

[Memory budgets](memory.md#verification-scope) require the authored corpus;
custom manifests disable the fixed budgets. Dependency tests verify upstream,
patch and cached-tree fingerprints without changing the supplied upstream tree.
Mock release commands omit sanitizer preload because they load no addon; native
DOM and worker checks retain it. Fault checks still run after a failing sanitizer
suite if the build succeeded. [CI](releasing.md) also checks artifact integrity
and publication failures using mock commands without registry credentials.

## Offline corpus checks

The [balanced generator](../bench/balanced-fixtures.mjs) supplies sixteen families
in each of HTML, XML and SVG. The [workload](../bench/corpus-workload.mjs) checks
serialization, 27 selectors, raw relations, callbacks, seeded edits and retained
snapshots. Four malformed XML/SVG inputs check rejection/lifecycle safety.

An earlier run added 48 saved public responses to the 48 generated inputs.
The sample included redirects, error pages and a duplicate, and no MDN pages.
The combined check produced 92 exact matches and four explicit rejections on
native, every Wasm heap and the portable Node entry, including sanitizer and
direct-mode checks. This was a convenience sample; it is not shipped with the suite.

The offline [checker](../bench/check-corpus.mjs) fetches nothing. Its manifest
`entries` contain `id`, `group`, `mode` (`html`/`xml`/`svg`), relative UTF-8 `file`,
`sha256`, and deterministic `seed` or explicit `operations`:

```sh
node --expose-gc bench/check-corpus.mjs \
  --manifest=./corpus/manifest.json --out=./reports/corpus.json
```

Mismatches/exceptions exit 2; reports preserve phase hashes and lifecycle counters.
Raw inputs and local reports remain outside Git.

## Seeded fuzzing

`npm run test:fuzz` compares buffered/direct execution with Cheerio and checks
callbacks, partial effects, queued writes, retained selections and tree invariants.
Every ninth generated input is corrupted for safety checks; malformed recovery is
not compared with Cheerio. Rejected inputs must leave later documents usable.
Version 3 also covers repeated existing-node arrays/selections, duplicate traversals
and foreign contexts using GroveDOM's one-physical-node and ownership contracts.

Set disk-backed `TMPDIR` and `GROVEDOM_FUZZ_DIR` before running:

| Option | Behavior |
|---|---|
| `GROVEDOM_FUZZ_SEED` | Unsigned 32-bit seed; invalid values fail explicitly |
| `GROVEDOM_FUZZ_CASES` | Positive case count; default 1,000 |
| `GROVEDOM_FUZZ_MALFORMED=0` / `1` | Force differential-only / malformed-safety cases |
| `GROVEDOM_FUZZ_TEMPLATES=1` | Include templates in every HTML case |
| `GROVEDOM_FUZZ_CASE_FILE` | Replay one saved input, independently of generator state |

`active.json` and `stage.json` preserve the last input/operation if a process
crashes. Ordinary failures save a named reproducer and actual/expected observations.
Reports distinguish requested/matched actions, accepted/rejected safety cases and
live allocations. Older unversioned/version 2 inputs remain replayable. CI runs
200 cases per backend and 64 sanitized cases, uploading failures. This is bounded
seeded testing, not coverage-guided fuzzing.
