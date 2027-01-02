# GroveDOM

GroveDOM parses, queries, edits and serializes HTML and XML with a Cheerio-shaped
JavaScript API. The main package uses a C/Lexbor kernel compiled to WebAssembly.
It has no runtime dependencies or native installation step.

[GroveDOM 0.1.5](CHANGELOG.md#015) is the current **experimental** release.
This checkout targets [unreleased 0.1.6](CHANGELOG.md#016-unreleased). Check the
[compatibility guide](docs/compatibility.md) before replacing Cheerio.

## Getting started

Install `grovedom` on Node.js 22 or later:

```sh
npm install grovedom
```

Save as `example.mjs` and run `node example.mjs`:

```js
import { load } from 'grovedom';

const $ = load('<main><a href="/guide">Guide</a><p class="ad">Ad</p></main>');
try {
  $('a').attr('target', '_blank').addClass('external');
  $('.ad').remove();
  console.log($('main').html());
} finally {
  $.dispose();
}
```

`load()` parses a full HTML document by default. Use `load(markup, {}, false)`
for an HTML fragment or `load(markup, { xml: true })` for XML. Inputs are
strings or UTF-8 byte arrays; decode other encodings first. DOM calls are
synchronous. Serialize or extract the values you need before disposal. Disposal
discards pending writes and invalidates the document's selections and node handles.

## Selection modes

Use `load()` if your code expects numeric indexing such as `links[0]`.
Opt into `loadFast()` if it uses `links.get(0)`, `links.eq(0)`, or iteration.
The two factories share DOM methods, callbacks and ownership rules. Each
document keeps its mode through chains and nested `$.load()` calls. Generic
values returned by `.map()` still support numeric indexing in both modes.

Selections snapshot node membership; reads see later edits to those nodes.
Pass markup or extracted values between documents and workers. Keep undocumented
fields such as `_state` private to the library. See [context and lifetime rules](docs/compatibility.md#selection-modes).

## What it supports

CSS queries and traversal; attributes, classes, styles, text and data; insertion,
cloning and wrapping; templates, XML, forms and extraction. Both packages ship
standalone TypeScript declarations. GroveDOM does not execute scripts, implement
browser layout, fetch document resources, or silently fall back to Cheerio.

## Configuration

Node loads the bundled Wasm on first use. To configure it, call `init()` before
`load`, `loadFast`, `contains` or `merge`:

```js
import { init } from 'grovedom';

init({ heap: 'pool', poolSize: 8, poolMaxBytes: 16 * 1024 * 1024 });
```

These defaults limit the number and total linear memory of **idle** instances;
they do not cap live documents or process memory. The optional `wasm` setting
accepts a local path, file URL, bytes or compiled module matching the JS build.
See [heap modes and retention](docs/memory.md).

## Browser usage

Copy `node_modules/grovedom/grovedom.wasm` to a served asset directory and
pass its deployed URL to `init()`. Await it before either loader:

```js
import { init, load } from 'grovedom/browser';

await init({ wasm: '/assets/grovedom.wasm' });
const $ = load('<p>Hello, browser</p>');
try { console.log($('p').text()); } finally { $.dispose(); }
```

The browser entry uses the same Wasm as Node and works on its own documents.
For unbundled ESM, serve the whole package, import its `src/browser.js`, and
use `await init()` to resolve the binary from the package root.
[Browser setup](docs/prototype.md#browser-and-demo) · [Hosted demo](https://website-local.github.io/grovedom/).

## Packages and platform support

| Entry | Scope |
|---|---|
| [grovedom](packages/wasm/README.md) | Primary. CI covers Node 22 and 24 on Linux and Node 24 on Windows. |
| `grovedom/browser` | Best-effort. [Reported browser runs](docs/testing.md#reported-browser-runs) cover selected Firefox and Chromium cases; WebKit is unqualified. |
| [grovedom-native](packages/native/README.md) | Separate Node-API package for Linux x64 with glibc 2.35+. No Wasm fallback. |

## Performance and validation

Fast selections can help link-heavy code; the [measured results](docs/benchmarks.md#current-result)
also show near ties and slower cases. Measure your complete workload against
the fastest compatible Cheerio configuration, including load, callbacks, serialization
and disposal. [Qualification in the MDN consumer](docs/integration.md#grovedom-015)
remains open for 0.1.5.

When checking one link against a saved selection from the same document,
use `saved.is(links.eq(i))`. This [membership check](docs/benchmarks.md#saved-selection-membership)
avoids building a new set of saved IDs for each link.
When you can keep the original selection intact, [process batches with
`links.slice(i, i + size)`](docs/benchmarks.md#batching-with-the-existing-api)
to avoid repeatedly copying the remaining links with `splice()`.

## Development

Start with [build and test setup](docs/prototype.md). The
[architecture](docs/design.md), [correctness checks](docs/testing.md),
[roadmap](docs/roadmap.md) and [release guide](docs/releasing.md) cover
maintainer decisions and verification. Pushes to `main` and pull requests
run CI; publishing requires a manual release.

## License

[MIT](LICENSE). Bundled libraries retain their [licenses and notices](THIRD_PARTY_NOTICES.md).
