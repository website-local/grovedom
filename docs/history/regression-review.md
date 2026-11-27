# Buffered class and general-workload review, 2026-11-26

The previous candidate changed two public error boundaries. With a nonempty
selection, a fixed class edit must observe an earlier failing buffered XML
mutation. The candidate queued the class edit and postponed the error. Conversely,
when every origin of `closest(selector, context)` is the context, it must return
an empty selection before any DOM read; the candidate flushed and threw. Both
differences reproduce against `1209e92`. Effects preceding the failing mutation
must remain applied. Empty class selections continue to read nothing.

The review also found older Cheerio differences. A class callback could
replace its own element's class and then have its return value applied to the
stale, pre-callback string. And removing a whitespace-only request from a
nonempty, all-whitespace class left it untouched instead of setting it to the
empty string. The missing attribute must remain missing. The
[regression tests](../../test/fused-operations.test.mjs) distinguish these cases,
live reads after array getters, repeated IDs and failures pending at a context
boundary. The native [fault check](../../test/faults.c) also exercises a class
scratch allocation failure on the second node of a collection. The last
[named-toggle check](#final-named-toggle-correction) found a related, older
whitespace mismatch in the JavaScript fallback.

Class strings now use one synchronous collection edit after any pending writes;
ordinary attribute/text/markup writes use their original command set. The class
edit reuses the attribute it already looked up and the existing spelling,
namespace and value replacement logic. JavaScript callbacks apply their results
to the live node. No parser, wrapper cache, loader default or public API changed.

## Where the previous slowdown could occur

Fresh Wasm operation profiles on HTML120, HTML600, sitemap600 and SVG300 had
**identical** binding calls, opcodes and exact serialized output on HEAD and
the previous candidate. None used class edits or `closest`; the XML workloads
only queried plain tag names. Single-node writes accounted for **481/485,
2,401/2,405, 601/604 and 303/305** buffered commands. Inspector samples over
110 replays of each case included `enqueue`, `observe`, `gk_execute`, HTML/XML
parsing and serialization on both builds. They did not isolate a cause for the
historical time difference.

There was a concrete shared-path cost: disassembly showed the class
read/modify/write implementation inside the ordinary Wasm command executor.
Its code span was 6,087 bytes versus 3,947 at HEAD. Moving class operations
out of that dispatcher reduced the span to 3,314 bytes (the shared attribute
setter is now separate). The facade now writes one ID directly in the common
case and only replaces a command buffer when it grows. Code size and work
counts explain what changed, not how much wall time the changes caused.

The 2026-11-25 harness used one process per group/mode, three JS graphs and
twice as many timed baseline samples as candidate or control samples. General
replays called the same workload functions with all three graphs. The same-day
MDN panel used fresh processes and also had unusually long startup/core delays.
Neither establishes that one optimization caused the original eight slow medians.
Those [measurements remain recorded](usage-profile.md#015-usage-informed-optimization-2026-11-25).

## Isolated repair comparison

HEAD, the previous candidate, the first corrected build and a byte-identical
HEAD control each ran in a separate Node 24.18.0 JIT process, on the same scratch
filesystem and with a distinct Wasm heap. Eight blocks rotated the four variants
through all positions in both directions, alternated loader order and rotated
the first workload. All 64 processes finished. There was no timing filter,
extension, control normalization or idle-host admission. Pooled release Wasm,
64/4 MiB old/semi spaces, 45 s per process and a sampled 192 MiB RSS stop.

Each row used ten warmups and four measured batches per process. Per-batch
replay counts in table order: 24, 8, 24, 32, 3, 4, 16, 12, 8 and 4.
Setup and Cheerio comparison were outside the timer; parse, operations,
serialization where applicable, and disposal were inside. Every measured return
value matched Cheerio 1.2.0. Rows below are medians of eight within-block ratios
of median batch times; lower is faster. Each cell is **load / loadFast**.

| Workload | Previous / HEAD | Repair / HEAD | Repair / previous | Identical / HEAD |
|---|---:|---:|---:|---:|
| HTML120 | .946 / .965 | .920 / .979 | 1.043 / .978 | .903 / .951 |
| HTML600 | 1.031 / 1.001 | 1.008 / .998 | .976 / .941 | .993 / 1.063 |
| Sitemap600 | 1.037 / 1.018 | 1.031 / .915 | 1.013 / .917 | 1.023 / 1.138 |
| SVG300 | .998 / .972 | 1.014 / .891 | .876 / .931 | 1.017 / 1.074 |
| Saved MDN display slice | 1.076 / .876 | 1.026 / .871 | .961 / .898 | 1.048 / .920 |
| Child-selector exercise | .389 / .371 | .383 / .379 | 1.020 / 1.016 | .994 / .976 |
| Collection class edits | .152 / .180 | .162 / .167 | 1.044 / .953 | .996 / .955 |
| Closest exercise | .237 / .240 | .267 / .250 | 1.192 / .895 | .946 / 1.026 |
| Singleton class edits | .267 / .294 | .334 / .392 | 1.184 / 1.677 | .956 / .983 |
| Long class value | .650 / .639 | .694 / .694 | 1.036 / 1.221 | .976 / .970 |

For the eight general rows, repair/HEAD block ratios ranged from .541 to
3.064, with identical controls from .313 to 1.602. General repair/HEAD order
medians and controls changed direction; e.g. compatible HTML120 was 1.005
when the repair ran first and .860 when HEAD ran first. Compatible sitemap,
SVG and HTML600 medians still favored HEAD. The original all-slower pattern
did not reproduce; a general non-regression or a specific percentage recovery
is **not established**. The singleton class cost against the superseded
buffered implementation motivated a separate correction below.

Fresh Wasm SHA-256: HEAD
`71756a96deb9cdb7141daeaec277b03c792ff7a6bb48c3e85aa89f8cf5e45ec9`,
previous `dca53df121dfbd8c71ee3a928f0588884172e8f272d301e0971a34a93b11464a`,
repair `72501d769e040b0d397838038be4ddab962c866ae3edffb1662b327e3219ad21`.
Same Clang 19.1.7 O3/ThinLTO, verified Lexbor and pinned WASI libraries for all
three. The first repair's runtime diff hash was
`67a116ac050c98ed4bda6f2c46084bc768d5df00c295daeec61e470d8fced4db`.

## Complete MDN comparison for that repair

The retained MDN 0.7.5 / engine `1cb1299` replay ran six blocks of six fresh
processes. Labels 0–5 below were cycled modulo six from initial order
0,1,5,2,4,3. Each cell occupied every position once. The
[dataset and application timer](usage-profile.md#complete-mdn-replay-2026-11-26)
were unchanged. Both source graphs were on the same filesystem; all 36 runs
matched 145 responses, 197 exact files, 2,842 distinct discovery tuples,
publication/link oracles and complete cleanup. All elapsed times, including
the two long runs, are retained here. No filtering or retries.

| Variant | Application median ms | CPU median ms | Application ms, blocks 1–6 |
|---|---:|---:|---|
| 0 Previous load | 2,380 | 3,273 | 11,256; 3,344; 2,295; 2,098; 1,961; 2,466 |
| 1 Repair load | 2,598 | 3,500 | 2,570; 2,416; 2,741; 2,627; 2,317; 2,722 |
| 2 Previous fast | 2,309 | 3,258 | 2,482; 2,413; 2,196; 2,205; 2,061; 2,697 |
| 3 Repair fast | 2,319 | 3,188 | 2,988; 2,400; 2,239; 2,214; 2,052; 2,685 |
| 4 Identical previous load | 2,567 | 3,656 | 3,108; 2,675; 2,460; 1,936; 2,886; 2,332 |
| 5 Cheerio | 4,156 | 6,445 | 4,303; 4,516; 3,884; 17,801; 4,009; 3,925 |

Paired repair/previous elapsed and CPU medians were **1.143 / 1.092** for
load and **1.000 / 1.007** for fast. Load elapsed ranged .228–1.252; the
identical load control was .934 (.276–1.472), CPU 1.067. Cheerio/repair
application ratios were 1.70× and 1.81×. The compatible-mode observation is
adverse, fast mode is near parity, and neither is a release or sustained-memory
qualification. Do not combine this revision or these trials with later checks.

## Cost of preserving the class read boundary

The first repair did one immediate edit per class call. Even one ASCII token
was split into an array and joined back into the original string, then sent
through a binding intended for two ID lists and a returned result. On the
1,000 add/remove-pair exercise, that meant 2,000 redundant token arrays/joins
and empty second-list transfers per replay. A second JS revision sends an
already-normalized single token directly, and an ordinary class edit copies
one ID list and checks success without decoding an unused result. Pending
writes still flush before a nonempty class edit; the Wasm binary was unchanged.

A separate eight-block, 64-process comparison used the same rotation and
control scheme, twelve warmups, and five batches per process. The four variants
were the previous candidate, first repair, identical first-repair control and
revised JS. Per-batch counts were 32 singleton, 24 collection, 12 mixed-token
and 6 long-value replays. Every result matched Cheerio. Medians (load / fast):

| Case | Revised JS / first repair | Revised JS / previous | Identical / first repair |
|---|---:|---:|---:|
| Singleton | .652 / .678 | .744 / .746 | 1.033 / .937 |
| Collection | .979 / .992 | .895 / .935 | 1.021 / .982 |
| Mixed tokens, Unicode and fallbacks | .932 / .988 | 1.021 / .994 | .952 / 1.149 |
| Long class | .946 / 1.028 | 1.135 / 1.143 | .940 / 1.024 |

Singleton revised/first-repair ratios were below parity in all eight blocks
for each mode (.487–.749 / .476–.823). Long values still had slower medians
than the superseded buffered implementation. Unlike the singleton, this case
repeatedly trims and tokenizes a 32,000-byte attribute.

## Final kernel comparison

This is the measured build after the general/class repairs. The subsequent
[named-toggle correction](#final-named-toggle-correction) changed only a
JavaScript fallback; its own checks and timings are reported separately.

The final kernel trims only the edges of an added class value, stepping over
complete UTF-8 code points from each end. For a single requested removal it
compares length and bytes directly instead of repeatedly splitting the same
request for each old token. The regression test checks ECMAScript whitespace,
multibyte non-whitespace and repeated edits against Cheerio.

The class panel used four fresh-process blocks with the same workload, warmups
and batches as the preceding class comparison. Each of the four sources
occupied each trial position once per loader; the control was identical to the
preceding JS revision. No trials were excluded. Median paired elapsed ratios
(load / fast; lower is better):

| Exercise | Final / previous candidate | Final / preceding JS | Identical / preceding JS |
|---|---:|---:|---:|
| Singleton | .714 / .638 | .960 / .748 | .899 / .748 |
| Collection | .746 / .714 | .785 / .693 | 1.016 / .903 |
| Mixed tokens, Unicode and fallbacks | 1.132 / .978 | 1.119 / .957 | .878 / 1.008 |
| 32,000-byte class | .549 / .661 | .529 / .597 | 1.029 / .965 |

The long-value result improved against the previous candidate in all four
blocks of both modes (.444–.690 / .557–.727). The compatible mixed-token
median was 13.2% slower (.914–1.526); fast was near parity (.597–1.435).
Compatible singleton also had one slower block. The final kernel revision
should not be credited with the entire singleton gain: its fast comparison
against the preceding JS has the same median as the identical control.

Final release Wasm: 845,488 bytes, SHA-256
`c23735a9bd2b75059b210d39c0951438d4ae652d11ba10aed38bdf7f3071c9c4`.
Runtime diff for these timing panels (`git diff --binary HEAD -- native src`):
`27f88914cc09f251aa0ca970a42ed5edad5f5e47086657d9d8c94117764249cb`.

The final general comparison used another 32 fresh processes: four rotations,
HEAD, previous candidate, identical HEAD and final, each in both modes. It
used the same ten workloads, warmups, batch counts and Cheerio oracles as the
first repair. These are within-block elapsed ratios, not ratios of independently
pooled times. The two class panels have different schedules and controls.

| Workload | Final / HEAD (load / fast) | Final / previous (load / fast) | Identical / HEAD (load / fast) |
|---|---:|---:|---:|
| HTML120 | 1.135 / .968 | .954 / .971 | 1.100 / .944 |
| HTML600 | .905 / .820 | .942 / .871 | 1.030 / 1.016 |
| Sitemap600 | .928 / .923 | .984 / .918 | 1.040 / 1.116 |
| SVG300 | 1.295 / .747 | 1.033 / 1.117 | 1.017 / .875 |
| Saved MDN display | .956 / .858 | .885 / .963 | 1.088 / .867 |
| Child selectors | .350 / .309 | .805 / .895 | .955 / .869 |
| Collection classes | .117 / .151 | .615 / .807 | 1.070 / .953 |
| Closest | .230 / .207 | .887 / .945 | .924 / .854 |
| Singleton classes | .171 / .219 | .477 / .747 | .748 / .923 |
| Long class value | .363 / .368 | .618 / .670 | .875 / 1.052 |

Six of eight general medians favored final versus HEAD. Compatible HTML120
and SVG300 used 13.5% and 29.5% more elapsed time; their paired CPU ratios
were 1.045 and 1.125. Against the previous candidate both SVG medians were
slower (3.3% / 11.7%). Across general cases the block ratios for final/HEAD
were .531–1.687, and identical/HEAD .534–1.700. Compatible SVG's final/HEAD
order medians were 1.487 and .822. These observations do not support declaring
the broad performance regression either universal or resolved. The large
selector, collection-class and closest improvements over HEAD survived in
every block in both modes.

## Complete consumer replay with the final kernel

The retained MDN application used the same [frozen responses, oracles and
application timer](usage-profile.md#complete-mdn-replay-2026-11-26). Seven
blocks each compared seven fresh processes. The initial variant order was
0,1,6,2,5,3,4; labels advanced modulo seven after each block. All 49 runs
completed, with 145 responses, 197 exact files, 2,842 distinct discovery tuples,
matching publications, outcomes and installed links, and complete cleanup.
No retries, filtering or control normalization. No Cheerio process was timed
in this panel; the frozen exact outputs and discovery witness still apply.

| Variant | Application median ms | CPU median ms | Application ms in block order |
|---|---:|---:|---|
| 0 HEAD load | 2,561 | 3,578 | 5,993; 2,290; 3,961; 2,621; 2,561; 1,832; 2,226 |
| 1 Previous load | 2,238 | 3,422 | 2,215; 2,238; 2,006; 2,635; 2,680; 2,327; 1,855 |
| 2 Repaired load | 2,208 | 3,453 | 1,858; 2,636; 1,793; 2,263; 2,589; 2,208; 1,692 |
| 3 HEAD fast | 2,411 | 3,375 | 2,706; 2,521; 1,642; 2,411; 2,482; 1,997; 1,623 |
| 4 Previous fast | 2,164 | 3,266 | 2,171; 1,667; 2,604; 2,566; 2,107; 2,164; 1,666 |
| 5 Repaired fast | 2,227 | 3,344 | 1,872; 2,157; 2,751; 2,361; 2,342; 2,108; 2,227 |
| 6 Identical HEAD load | 2,205 | 3,328 | 2,351; 1,698; 3,471; 2,141; 3,406; 2,205; 2,100 |

| Paired comparison | Elapsed median [range] | CPU median [range] |
|---|---:|---:|
| Repaired / previous load | .912 [.839–1.178] | .933 [.836–1.067] |
| Repaired / previous fast | 1.057 [.862–1.337] | 1.004 [.825–1.273] |
| Repaired / HEAD load | .863 [.310–1.206] | .983 [.524–1.182] |
| Repaired / HEAD fast | .979 [.692–1.675] | .949 [.690–1.494] |
| Identical / HEAD load | .876 [.392–1.330] | .934 [.718–1.112] |

The compatible median favored the repair over the previous candidate; fast
elapsed favored the previous candidate while CPU was close. Even the identical
control appeared 12.4% faster than HEAD at the median. Process peak-RSS medians
were 176.4 / 181.2 MiB for the repair. These fresh-process results are neither
a durable end-to-end speed claim nor a sustained-memory qualification.

## Final named-toggle correction

Cheerio's `splitNames` yields one empty token for a nonempty whitespace-only
class. The JS toggle path instead discarded that token: toggling `x` produced
`"x"` rather than `" x"`. This reproduced on the assembled package. The
fix preserves the empty token only for named toggling; whole-class toggles
keep their existing save/restore behavior. A differential test covers four
initial class states, three requests and all three force values in both loaders.
Final runtime diff SHA-256: `ce55972799d7782150175a7ad1b1aafccfa0a8cc729cf5983c9e37d4813c52dd`;
the native and Wasm binaries are unchanged.

The first toggle workload checked only the result of a pair of toggles and
missed the difference; its checker stopped and produced no comparison.
The corrected workload snapshots the first toggle and the final state.
Inspector samples on 36 elements and 15 pairs per replay showed the existing
class-token and attribute-read paths; the old and fixed builds returned different
results only on the intended edge. Three rotations compared the preceding JS,
an identical control and the fix in separate processes in each mode (18
processes; six warmups, four batches of eight, no filtering). On ordinary
named toggles, paired fixed/preceding elapsed medians were **1.222 / 1.105**
(load / fast); controls were **1.034 / .887**. Both fixed/preceding ranges
crossed parity (.799–1.315 / .828–1.139). With whitespace-only values included,
medians were **1.146 / .872**, controls **1.174 / .610**. Only the fix returned
the correct intermediate result on that row. The ordinary medians are adverse;
these data do not establish a speed improvement or isolate a toggle overhead.

The complete retained consumer made **zero** calls to `toggleClass` in a
counted compatible replay. Separate uninstrumented checks of the final JS
passed all output and cleanup oracles for both loaders (application 7.872 /
5.105 seconds). These were unpaired correctness runs, not additions to the
49-run comparison. See [the final suite results](../testing.md#current-qualification).
