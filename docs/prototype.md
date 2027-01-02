# Setup and packages

This guide covers builds and package assembly for **0.1.6 (unreleased)**
on `main`. The current experimental release is [0.1.5](../CHANGELOG.md#015).
Use existing Node, Clang/LLVM, CMake/Ninja and reviewed Lexbor/WASI libraries.
Builds install no toolchains. Put temporary files, caches and outputs in a
disk-backed scratch location appropriate for your environment.

## Build

Developer scripts accept environment variables; **shipped runtime code does not**.
Set `TMPDIR` to disk-backed scratch and `GROVEDOM_LEXBOR_SOURCE` to the pristine
[reviewed Lexbor tree](../native/dependency.json). The selected LLVM major
versions and runner images, plus the exact WASI SDK release, archive names and
SHA-256 pins, are recorded in
[`native/toolchain.json`](../native/toolchain.json). The Wasm build also requires
`GROVEDOM_WASI_SYSROOT` and `GROVEDOM_WASM_BUILTINS`; native requires Linux
and Node-API headers (`NODE_INCLUDE_DIR` overrides the default). The commands
below use the default output directories, `build/native` and `build/wasm`.
If you set `GROVEDOM_BUILD_DIR` or `GROVEDOM_WASM_BUILD_DIR`, pass those
paths to package assembly as well.

```sh
npm ci
npm run build:native
npm run build:wasm
node scripts/package-targets.mjs --out=./build/packages --wasm=./build/wasm --native=./build/native
```

Use a **new** output directory. Packaging creates independent `grovedom` and
`grovedom-native` directories plus a demo. It copies the same Wasm binary for Node
and browser use and bakes build constants into ESM. Native packages contain no
Wasm runtime; the main package contains no addon or native loader. Neither ships
diagnostics, source/build JSON manifests or environment-based runtime loaders.
Nothing is published by these commands. `npm pack --pack-destination=DIR` can
produce a tarball from either generated package.

Default assembly preserves `private: true`. The explicit `--publishable` mode
validates release binaries and enables publishing only in the generated packages.
The [CI/release workflow](releasing.md) packs and tests those tarballs before a
manual GitHub release or optional npm publish.

Both packages include GroveDOM's [MIT license](../LICENSE) and the
[third-party notices](../THIRD_PARTY_NOTICES.md) for the reviewed linked libraries.
Recheck those notices when changing the build's dependency revisions or libraries.

Neither package has runtime or peer dependencies. Declarations define GroveDOM's
supported options, callbacks and helpers locally, so TypeScript consumers do not
need Cheerio. The repository retains Cheerio only for development comparisons.
The [Wasm package README](../packages/wasm/README.md) and
[native package README](../packages/native/README.md) are copied unchanged into
their respective packages. Their documentation links work from npm as well as
the repository; development setup stays on this page.

Release defaults: O3/ThinLTO, optional source target features off, 1 MiB initial
Wasm memory, 32 KiB linear stack, 16 KiB transfer scratch. Compiler flags remain
build-time choices. A build emits an ESM constants file used during packaging;
release loading does not inspect metadata or compare package versions.

## Runtime initialization

```js
import { init, load } from 'grovedom';
init({ wasm: './assets/grovedom.wasm', heap: 'pool' });
const $ = load('<p>Hello</p>');
try { console.log($('p').text()); } finally { $.dispose(); }
```

Node `init` is synchronous. Omitting it loads the bundled Wasm on first DOM use.
`wasm` accepts a local path, file URL, byte array, ArrayBuffer or compiled module.
Pool defaults are eight idle instances and 16 MiB total idle memory. `poolSize`
and `poolMaxBytes` are nonnegative integers; zero disables idle retention.
`heap` may be `pool`, `global` or `document`.

```js
import { init, load } from 'grovedom-native';
init({ addon: './native/grovedom.node' }); // optional custom location
```

Native defaults to its bundled addon. Package entries own independent state and
handle brands. Configuration cannot change after successful initialization,
including implicit initialization through `load`, `loadFast`, `contains` or `merge`.
Recursive initialization from option getters or a browser fetch is rejected;
the entry is reserved before those callbacks run. Failed initialization releases
that reservation and can be retried. No package metadata compatibility check is
performed: distribute the matching JS and artifact together.

`loadFast()` uses the same initialization and options as `load()`.
It selects plain collections for each document; `load()` keeps numeric-index
Proxies. Nested `$.load()` retains the selection mode. Browsers require the same
awaited `init()` before either factory. See [selection modes](compatibility.md#selection-modes)
for access methods, types and cross-document contexts.

## Browser and demo

```js
import { init, load } from 'grovedom/browser';
await init({ wasm: new URL('./grovedom.wasm', import.meta.url) });
```

The browser entry fetches a URL, compiles supplied bytes, or uses a supplied
`WebAssembly.Module` directly. Initialization is asynchronous in all three cases;
URL loading needs neither streaming compilation nor a specific Wasm MIME type.
DOM calls are synchronous afterward. Concurrent or repeated init calls are
rejected; await the original call. URL fetching follows browser CORS
and CSP rules. Support is best-effort: reported Firefox 150 and Chromium 140
[correctness-page runs](testing.md#reported-browser-runs) pass the selected suite,
while WebKit and broader browser API coverage remain unqualified.

```sh
node scripts/serve-demo.mjs ./build/packages 8080
```

Open the printed loopback URL. The demo compares pooled Wasm with Cheerio 1.2.0's
default and htmlparser2 parsers using the same 120- and 600-article, 600-entry XML
sitemap and 300-group SVG workloads as CI. Parsing, queries, callbacks, edits,
serialization and disposal share a thirty-second browser budget, with balanced
ABBA/BAAB pairs and exact output checks on every replay. The authored workload is
shared with local benchmarks.
Raw and independent-probe-filtered paired medians include a separate identical
Wasm instance control. Cheerio loads from versioned jsDelivr ESM
URLs, whose transitive dependency versions can differ from npm's. CDN loading
and Wasm initialization are excluded from browser timing.
Loading failures disable the comparison and allow retry by reloading. This does
not add a package dependency or establish an adoption multiplier.

## Checks

See [correctness testing](testing.md) for the current matrix, pinned reference
suites and browser correctness page.

`npm test` defaults to pooled Wasm. To run the native suite after both builds,
use `GROVEDOM_BACKEND=napi npm test`. Developer diagnostics select the backend and heap with
`GROVEDOM_BACKEND=napi|wasm` and `GROVEDOM_WASM_HEAP=pool|global|document`.
Build locations use the variables above. `GROVEDOM_TEST_BROWSER=1` exercises the
portable byte path under Node. `node --experimental-vm-modules
test/browser-sandbox.mjs` checks the browser ESM graph without Node globals; it
is not a browser-engine test.

`npm run test:types` reuses an existing compiler (`GROVEDOM_TSC`).
After package assembly, `node scripts/check-package-types.mjs ./build/packages`
checks isolated downstream Node and browser imports with no third-party types;
set `TMPDIR` for its temporary project. Declaration checking stays enabled.
`npm run test:fuzz` runs deterministic mutation replays; use disk-backed
`GROVEDOM_FUZZ_DIR` for reproducers. Native sanitizer builds use a separate build
directory and `GROVEDOM_SANITIZE=1`. `scripts/check-faults.mjs` tests owned buffer
allocation failures with sanitizers and a separate `GROVEDOM_FAULT_BUILD_DIR`.
See [benchmarks](benchmarks.md) for short measurement rules and
[compatibility](compatibility.md) for supported versus best-effort behavior.
