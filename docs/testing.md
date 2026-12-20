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

### Unreleased 0.1.5 (`ba9e3b6`, November 27)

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
November 15. Those passes do not cover unreleased 0.1.5. See the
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
