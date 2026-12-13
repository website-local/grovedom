# Document layout, transport and Lexbor review, December 12, 2026

**Keep the runtime and Lexbor pin from `992cf3a`.** Faster raw walks and lower
peak capacity came with slower workloads elsewhere. Eleven of twelve follow-up
screens missed at least one timing limit. The last had an unstable control.
The restored Wasm and native binaries matched the measured baseline byte for
byte. The [regression tests](../testing.md#december-12-experiment-restoration)
and this review are the retained changes.

## Where the work went

- **Facade and private ABI.** On four saved MDN pages, 20,350 nodes produced
  40,700 raw parent or sibling requests. Scalar reads avoided 30,961 result
  arrays and 20,350 cached singleton arrays. The original version changed the
  common read dispatcher and callback `closest`. A separate version returned
  a number through the existing raw traversal axes, leaving ordinary reads
  alone. A third changed only the facade's input scratch. The walk benefited,
  but none qualified. Raw links must remain live across edits, including
  removal inside a predicate. Keep strong wrapper identity and explicit disposal.
- **Commands and I/O.** HTML600 used 2,405 commands, 4,801 targets, 19,231
  words and 35,730 payload bytes. Of 600 named observations, 599 applied
  queued edits. Moving those reads can change callback values and partial
  effects on failure. Keep the [six-word header](../design.md#commands-and-reads),
  command order and 16,384-word / 65,536-byte flush limits. Borrowing names
  from the Wasm transfer reduced post-parse input calls on the 1,645-link
  `display` scan from 3,292 to two. It still required a binding call per
  read. Scan and rewrite ratios were 1.033 and 1.039; sitemap lost time.
- **Encoding and allocation.** Measuring UTF-8 length first at 16,384 code
  units saved 256–1,536 KiB of fresh Wasm capacity per saved page. This is
  neither RSS nor a saving guaranteed on pooled heaps. The extra pass lost
  time even when limited to document creation. Lazy commands avoided 2,048
  bytes on read-only documents; keeping the old first payload size did not
  rescue edits. Skipping copies after a flush saved just 1,024 bytes on each
  of the three large authored transforms and the saved rewrite. A stress case
  with seven growing writes saved 127 KiB but had a 0.855 control.
- **Structs and caches.** Moving 32 plans to Lexbor's rule arena shrank the
  document record from 928 to 296 bytes on wasm32 and 1,736 to 464 on x86-64.
  The initial string-arena placement added two native allocations and 4,208
  bytes. Packing a native plan from 40 to 32 bytes without moving the table
  helped one repeated selector (1.090) but lost on 32. Initializing only
  assigned node slots left the slot size at 12 / 16 bytes. These are layout
  observations, not hardware cache-miss measurements.

## Isolated screens

We compared one change at a time to `992cf3a` with Node 24.18.0, JIT,
release O3/ThinLTO builds and the compatible loader. Pooled Wasm went first,
except for the native packing experiment. A failed or inconclusive first
screen stopped that candidate. These are rejection checks, not results for
untested loaders or backends.

Each process loaded independent baseline, candidate and unchanged-control
JS graphs with matching binaries. It pinned the main thread to the least
busy sibling group in CPUs 0–7 after one second of sampling. Sibling maxima
were 8–63%; no activity cutoff. Inputs were preloaded. Each replay included
parse, work, serialization where applicable and disposal. Outputs had to
match baseline outside the clock. Each arm warmed 12 times per case and
the CPU probe warmed 30 times. Cases rotated for six mirrored ABBA/BAAB
blocks per pair, alternating the leading order. Windows took 9.0–18.1 s
(limit 21.5 s). All 792 blocks across 66 case comparisons completed; 756
passed the independent probe spread limit of 1.5.

The pre-set gate required all six blocks and at least four probe-filtered
blocks on each side. For each case, both raw and filtered control medians
had to be within 10% of baseline time. The permitted increase in candidate
time was the median absolute time deviation of the corresponding control
blocks, capped at 5%. Both raw and filtered results had to pass. No control
normalization, averaging across cases or replacement runs. Control ratios
ranged from 0.855 to 1.130 before filtering. A missed limit is a reason to
discard a change, not proof that it caused every observed difference.

One deciding case per screen follows. Ratios are median **baseline time /
arm time** using the sums of the four samples per side in each block.
Above 1 favors the arm. Cells show candidate / unchanged control, including
counts kept out of six. Order splits use all complete blocks. The last
column is separate median batch time for candidate / baseline. Batches were
one replay for the walk, display parse and HTML600, two for the isArray
parse and sitemap, 10 for 32 keys, 12 for rollover, 24 for a single repeated
key and 36 for the small edit.

| Candidate · case | Raw | Filtered | Kept | ABBA first | BAAB first | Batch ms |
|---|---:|---:|---:|---:|---:|---:|
| CSS arena table · single hit | 0.888 / 0.977 | 0.871 / 0.977 | 5 / 6 | 0.871 / 0.986 | 0.906 / 0.968 | 3.06 / 2.60 |
| Packed inline plans (native) · 32 keys | 0.875 / 1.035 | 0.875 / 1.035 | 6 / 6 | 1.046 / 1.116 | 0.841 / 0.897 | 2.12 / 2.03 |
| Initialize only assigned slots · sitemap | 0.892 / 0.996 | 0.866 / 0.996 | 5 / 6 | 0.852 / 0.847 | 0.931 / 1.170 | 3.64 / 3.43 |
| Borrow attribute names · sitemap | 0.912 / 1.016 | 0.901 / 1.016 | 5 / 6 | 0.879 / 0.963 | 0.927 / 1.087 | 3.83 / 3.31 |
| Size all large inputs · display parse | 0.921 / 1.009 | 0.921 / 0.981 | 6 / 4 | 0.855 / 0.955 | 0.986 / 1.064 | 7.81 / 7.34 |
| Size only at creation · isArray parse | 0.935 / 0.989 | 0.935 / 0.989 | 6 / 6 | 0.925 / 0.982 | 0.946 / 0.997 | 3.31 / 3.16 |
| Lazy queue, 256-byte payload · sitemap | 0.891 / 1.011 | 0.891 / 1.011 | 6 / 6 | 0.872 / 1.047 | 0.895 / 0.974 | 3.54 / 3.25 |
| Lazy queue, 1,024-byte payload · edit | 0.820 / 0.997 | 0.820 / 0.997 | 6 / 6 | 0.796 / 0.983 | 0.840 / 1.010 | 1.28 / 1.06 |
| Skip stale copies alone · HTML600 | 0.921 / 0.987 | 0.907 / 0.987 | 5 / 6 | 0.966 / 0.964 | 0.886 / 1.016 | 8.32 / 7.93 |
| Scalar traversal · sitemap | 0.942 / 0.990 | 0.962 / 0.990 | 5 / 6 | 0.921 / 0.851 | 0.962 / 1.113 | 3.39 / 3.28 |
| Shared raw ID only · walk | 1.252 / 1.016 | 1.252 / 1.116 | 6 / 5 | 1.324 / 1.205 | 1.179 / 0.916 | 3.75 / 4.57 |
| Adapted Lexbor · rollover | 0.876 / 1.016 | 0.876 / 1.016 | 6 / 6 | 1.038 / 0.999 | 0.865 / 1.059 | 3.15 / 2.91 |

The scalar traversal walk measured 1.466, but the raw sitemap ratio
corresponds to 6.2% additional time. The JS-only scratch walk improved in
both orders. Its filtered control (1.116) took 10.4% less time than identical
code, outside the control limit. That screen was inconclusive.

## Lexbor

The highest [tag](https://github.com/lexbor/lexbor/tags) found was
[`v3.0.1`](https://github.com/lexbor/lexbor/blob/v3.0.1/version).
Both the [pin](https://github.com/lexbor/lexbor/blob/f4cbbcd91359a0ec9499e3ce7e263de629482d61/version)
and [December 10 head](https://github.com/lexbor/lexbor/blob/a3ef34984689fe514716ccc561234a5a8266db4d/version)
identify as 3.1.0 development sources. We tested the latter, `a3ef349`.
The foreign-text and element-sibling patches applied; the Cheerio hooks
needed two context updates.

1. The pin passed 130 targeted Wasm tests. Upstream with the rebased hooks
   failed 29. GroveDOM sets the public XML attribute spelling and then an
   encoded local key. The new [attribute setter](https://github.com/lexbor/lexbor/blob/a3ef34984689fe514716ccc561234a5a8266db4d/source/lexbor/dom/interfaces/attr.c#L142)
   clears the qualified name on that second call. A serialized `ID` became
   the internal key `\x014944`.
2. Saving and restoring the qualified name left 21 failures. The new
   [selector checks](https://github.com/lexbor/lexbor/blob/a3ef34984689fe514716ccc561234a5a8266db4d/source/lexbor/selectors/selectors.c#L1417)
   also compare the public spelling against the encoded key. In the trial,
   XML used the exact interned IDs for both element and attribute matches.
   The two adaptations together passed 130/130 and the wider suite passed
   1,427 with 49 skipped.
3. The adapted Wasm binary grew from 845,320 to 875,207 bytes. Rollover
   took 14.1% more time by paired median, with opposite directions by order.
   There is no performance case for taking on the XML changes and a fourth
   downstream patch. This screen did not qualify the new dependency on native.

## Earlier comparisons

These used separate protocols. The combined diff matched Cheerio on 84
offline replays. Across Wasm and native, each with `load` and `loadFast`,
the raw walk won all 16 blocks (1.403–2.404). Wasm rollover lost seven of
eight (0.831 / 0.883); fast rewrites measured 0.916 / 0.924 on Wasm / native.
The four-block, single-replay check kept 209/224 blocks; controls spanned
0.885–1.138. The isolated arena table later measured 1.004 on rollover,
so the combined loss cannot be assigned to that change alone.

Scalar reads alone through the shared read dispatcher won every walk block
(1.676–2.603) but measured 0.826 / 0.846 on Wasm sitemap and 0.821 on native
fast rewrite. That check kept 213/224 blocks, controls 0.849–1.225. A separate
hash index against the combined diff cut plan comparisons from 826 to 26
but measured 0.955 / 0.923 on Wasm rollover (controls 0.926 / 0.912; 92/96
blocks kept). None of these comparisons establishes a general speedup.

## December 13 follow-up

We fetched the 145 commits from the pin through `a3ef349`. Two source
bisects found different boundaries:

- [8aaabd7](https://github.com/lexbor/lexbor/commit/8aaabd76b9531c2cfa309e84815a218390bdb9ee)
  (104) removes `static` from a token callback declaration. The Cheerio
  hook needs one context line changed. This is a patch failure, not an XML
  failure. Upstream [f48fe72](https://github.com/lexbor/lexbor/commit/f48fe72b262209ade1735e97b07e024b5fb1f2a8)
  already guards foreign text, so a bump past it can retire that patch.
- [cbe77ce](https://github.com/lexbor/lexbor/commit/cbe77cede0f0bf4a72194f2310028fa95d0fa7aa)
  (137) clears the qualified name. Applying its only production change to
  its parent took `xml.test.mjs` from 14 passes to eight passes and six
  failures. The parent, `3d31a87`, requires no XML adaptation.

We screened selected revisions against a freshly built pin. Timing is not
monotonic; the bisects locate source changes, not a guaranteed fastest commit.
Each revision below passed 1,756 selected Wasm tests with 49 skips. We ran
the imported suite separately because running it in the same process left
live bytes at two XML assertions on **both** the pin and candidate. Native
also passed the split suite at `3d31a87`.

| Commits past pin | Revision | Selected paired results (candidate / unchanged control) |
| ---: | --- | --- |
| 1 | `730b667` | Paragraphs 0.915 / 0.978; sitemap 0.922 / 0.987 |
| 4 | `f6c1d06` | HTML600 0.912 / 0.956 |
| 22 | `69b6b9a` | Rollover 0.868 / 0.974 |
| 68 | `fee6564` | Rollover 0.928 / 0.922 (filtered 0.914 / 0.922) |
| 103 | `db86778` | Rollover 0.876 / 0.933; SVG 0.874 / 1.025 |
| 136 | `3d31a87` | Native rollover 0.947 / 0.967; native SVG 0.941 / 0.975; native paragraphs 1.270 / 0.979 |

Across the dependency and form screens, 707 of 744 blocks passed the CPU
probe. Ratios are baseline time divided by arm time, raw unless specified. We used
the six-block gate above, pinning each window to the CPU with the most idle
time over the preceding second. Each block paired ABBA with BAAB, alternating
which came first. The panels used the four demo transforms, 40 selectors
twice over 64 paragraphs, and 500 repetitions of a paragraph followed by a
block. Outputs matched before timing. Results are pooled Wasm `load` unless
marked otherwise. Today's baseline Wasm was 845,487 bytes, not byte-identical
to the previous build; we did not pool measurements across days.

At `3d31a87`, both Wasm loaders passed with the redundant foreign-text
patch still applied (872,391 bytes). Filtered fast rollover was close to
the limit at 0.952. Native without that patch missed two limits even
excluding sitemap, whose control was unstable (0.865). We stopped there;
these are distinct builds, not a comparison of the patch itself.

### Form serialization

A form with 100 groups of a named input, disabled input, checked checkbox
and textarea produced 300 values, 701 tag reads, 1,600 attribute reads and
401 cached wrappers. Reading ordinary controls by ID while keeping the
existing select logic measured 1.496 on the full mixed transform. Unchanged
controls on select-only and small forms were 0.905 and 0.902, outside the
10% time limit. Expanding forms directly into IDs also avoided all 401
wrappers and measured 1.760, but only three mixed candidate blocks passed
the probe. SVG measured 0.937 / 0.989 and several controls were unstable.
Neither screen qualifies a change. Keep the existing facade and pin.
