# Consumer integration

Keep Cheerio as the consumer default. Opt into GroveDOM by supplying the
application's synchronous loader; the engine does not initialize parsers or
configure Wasm pools. The [engine adapter guide](https://github.com/website-local/website-scrap-engine/blob/master/docs/grovedom.md)
and [migration guide](https://github.com/website-local/website-scrap-engine/blob/master/docs/MIGRATION-0.10.0.md)
describe the consumer API.

The [local replay adapter](../integration/engine-adapter.mjs) tracks nested
documents in an async scope for offline tests. Applications using the engine's
loader hook should follow the ownership rules below.

## Adoption steps

1. Initialize the main Wasm package in the application's options module.
   Supply `load` as `loadHtml`, or opt into `loadFast` after checking numeric
   indexing, callback behavior and types. Each worker imports the options
   module and owns its documents. Do not pass a loader function through
   structured-cloned worker overrides.
2. When a hook calls the engine's exported `loadHtml`, pass parse options as the
   second argument and the application options containing the loader as the
   fourth. Omitting the fourth uses Cheerio. On engine `4151d03`, hooks use
   the exported `logger` namespace or their own logger.
3. Submit generated HTML as `child.body` with `submit(child)`. Serialize and
   dispose any temporary document first. The engine manages `res.meta.doc` once
   processing begins; a caller-created document on a rejected or cleared queued
   resource remains the caller's responsibility. Return asynchronous status
   work so managed cleanup can wait for it. Dispose standalone loads in `finally`.
4. Keep engine source, package, lockfile and the MDN pin aligned. Replay
   original responses on the same revision with Cheerio and both GroveDOM
   loaders. Compare exact files, ordered discoveries, link targets and cleanup;
   profile the complete DOM workload and sustained memory before adopting a
   default. Include the agreed locale/archive, assets and browser checks.

## Engine qualification

Published GroveDOM **0.1.2** passed installed-consumer qualification with engine
`3a84caa` on Node 22.22.2 and 24.18.0. Both downloaders, all 16 ownership/pool
cases per runtime, strict declarations and the engine's 1,138 tests passed.
This qualification was for pooled Wasm; it does not transfer to the native
package, a later engine revision or a later GroveDOM release.

## Bounded MDN 0.1.3 evidence

The retained MDN 0.7.5 / engine 0.10.0 replay with published GroveDOM **0.1.3**
matched 145 original responses, 197 exact output files and 2,842 distinct
discovery tuples with Cheerio. Both GroveDOM loaders were tested. Finite
checks collected all twelve documents, 3,790 resources and the downloader;
the endpoint (about 37.6 MiB JS heap, 5.0625 MiB idle Wasm) does not measure
sustained memory. Only one timing block included all three parsers.
Seven of nine cells were valid; within the complete block, Cheerio/GroveDOM
startup-plus-crawl ratios were 1.752 (`load`) and 1.765 (`loadFast`). A later
fast pair was 1.064. Archive, locale and offline-browser coverage was bounded.

## Development source replay, 2026-11-26

These runs used **development source** and retained engine `1cb1299`. All
[80 same-isolate crawls](history/fast-selection.md#whole-offline-crawl) and
[49 comparison runs](history/regression-review.md#complete-consumer-replay-with-the-final-kernel)
matched their output and cleanup oracles. Order effects and control variation
limit elapsed-time conclusions. The November 27 facade fixes were not replayed
in the consumer.

## GroveDOM 0.1.5

The [0.1.5 checks](testing.md#published-015) did not cover engine `4151d03`
or a live crawl. Replay the original responses with the published package
and the engine revision MDN will use. Measure [DOM work](benchmarks.md#current-result)
and whole-downloader time separately.
