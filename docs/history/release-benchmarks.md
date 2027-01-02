# Release measurements

These reported CI and browser runs retain each checkpoint's publication status.
See the [current summary](../benchmarks.md) for readiness.

## 0.1.5 development CI before publication

Both reports compare pooled Wasm with then-published 0.1.4 and Cheerio
1.2.0 on the [shared workloads](../benchmarks.md#hosted-ci-and-browser-demo).
The [CI script](../../scripts/ci/benchmark.mjs) uses 0.1.4 `load()` as the
reference for **both** 0.1.5 modes. The last column compares 0.1.5 `load()`
with 0.1.5 `loadFast()` directly. Each control compares two copies of the
same mode.

Each cell gives the median of paired reference/current elapsed-time ratios.
Values above one favor the current mode. Parentheses give nominal 95% bounds
for the Wasm pairs. Both runs retained every complete block. The displayed
raw and filtered medians agree. The supplied tables omit release artifact
hashes, timing samples and order breakdowns. Each run used a separate CI job.

### Later 0.1.5 run

The last report before publication covered 36 comparisons with 37 or 38
blocks each (1,352 total). The supplied table omitted the commit ID.

| Case | 0.1.5 mode | 0.1.4 `load` | Cheerio default | Cheerio htmlparser2 | Identical control | 0.1.5 `load` |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| articles-120 | compatible | 1.078 (1.070–1.088) | 4.508 | 3.156 | 0.996 (0.988–1.003) | — |
| articles-120 | fast | 1.142 (1.139–1.152) | 4.787 | 3.420 | 0.999 (0.992–1.005) | 1.110 (1.090–1.116) |
| articles-600 | compatible | 1.070 (1.030–1.109) | 7.436 | 5.708 | 0.998 (0.967–1.026) | — |
| articles-600 | fast | 1.161 (1.111–1.172) | 7.773 | 6.028 | 1.000 (0.979–1.029) | 1.080 (1.058–1.123) |
| sitemap-600 | compatible | 1.054 (0.991–1.119) | 4.545 | 4.686 | 1.003 (0.988–1.024) | — |
| sitemap-600 | fast | 0.990 (0.978–1.016) | 4.357 | 4.630 | 1.028 (1.010–1.055) | 1.030 (1.024–1.046) |
| svg-300 | compatible | 1.234 (1.214–1.257) | 3.597 | 3.558 | 1.009 (0.996–1.015) | — |
| svg-300 | fast | 1.139 (1.126–1.153) | 3.583 | 3.587 | 0.957 (0.951–0.967) | 1.034 (1.031–1.048) |

The article and SVG intervals favored 0.1.5 over 0.1.4. Both sitemap
intervals included one. Even two identical fast builds showed differences
on the sitemap and SVG, so interpret small differences with caution.

### `ed97966`

This earlier run covered 36 comparisons with 26 or 27 blocks each
(962 total).

| Case | 0.1.5 mode | 0.1.4 `load` | Cheerio default | Cheerio htmlparser2 | Identical control | 0.1.5 `load` |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| articles-120 | compatible | 1.066 (1.046–1.090) | 4.523 | 3.299 | 0.985 (0.975–0.993) | — |
| articles-120 | fast | 1.134 (1.110–1.144) | 4.816 | 3.396 | 0.990 (0.922–1.010) | 1.084 (1.062–1.099) |
| articles-600 | compatible | 1.073 (1.023–1.108) | 8.046 | 5.917 | 1.020 (0.967–1.041) | — |
| articles-600 | fast | 1.151 (1.122–1.173) | 8.346 | 6.332 | 1.004 (0.992–1.051) | 1.051 (1.041–1.121) |
| sitemap-600 | compatible | 1.029 (0.989–1.066) | 4.358 | 4.730 | 0.907 (0.795–1.007) | — |
| sitemap-600 | fast | 0.987 (0.973–0.993) | 4.546 | 4.803 | 1.077 (0.989–1.233) | 1.011 (0.991–1.066) |
| svg-300 | compatible | 1.204 (1.165–1.256) | 3.380 | 3.381 | 1.000 (0.988–1.015) | — |
| svg-300 | fast | 1.158 (1.150–1.174) | 3.481 | 3.492 | 0.987 (0.975–0.999) | 1.012 (1.002–1.034) |

The earlier fast sitemap interval favored 0.1.4. That result did not
repeat in the later run. The Cheerio default ratios on 600 articles
fell from 8.046 to 7.436 for compatible and 8.346 to 7.773 for fast
between runs. The shared 0.1.4 comparison moved little on that workload.
Separate runs cannot establish which implementation changed speed.

## 0.1.5 supplied CI reports for `3764dc5`, `e465348` and `2faff8d`

All three supplied reports identify current 0.1.5, latest published 0.1.4 and
Cheerio 1.2.0. They use pooled Wasm heaps and the shared browser workload, with
compatible `load()` and fast `loadFast()` in separate module graphs. Ratios are
reference/current elapsed time. Values above one favor the current mode. The
reports did not include run URLs, artifact hashes, raw timing slots or order
breakdowns. Keep them separate; their intervals are per-run diagnostics and do
not qualify the source change between runs. The `3764dc5` report is transcribed
below from the supplied table.

### `3764dc5`

| Case | Current mode | Reference/current (paired) | Raw | Probe-filtered | Filtered 95% bounds | Kept/complete blocks |
| --- | --- | --- | ---: | ---: | ---: | ---: |
| articles-120 | compatible | released Wasm | 1.012× | 1.012× | 0.999× – 1.023× | 21/21 |
| articles-120 | compatible | Cheerio default | 4.310× | 4.310× | 4.198× – 4.397× | 21/21 |
| articles-120 | compatible | Cheerio htmlparser2 | 2.964× | 2.964× | 2.927× – 3.077× | 21/21 |
| articles-120 | compatible | identical Wasm control | 0.998× | 0.998× | 0.978× – 1.090× | 21/21 |
| articles-120 | fast | released Wasm | 1.085× | 1.085× | 1.038× – 1.108× | 21/21 |
| articles-120 | fast | Cheerio default | 4.545× | 4.545× | 4.426× – 4.674× | 21/21 |
| articles-120 | fast | Cheerio htmlparser2 | 3.209× | 3.209× | 3.113× – 3.354× | 21/21 |
| articles-120 | fast | identical fast Wasm control | 0.988× | 0.988× | 0.963× – 1.008× | 21/21 |
| articles-120 | fast | current Wasm | 1.088× | 1.088× | 1.081× – 1.108× | 21/21 |
| articles-600 | compatible | released Wasm | 1.033× | 1.033× | 0.980× – 1.048× | 21/21 |
| articles-600 | compatible | Cheerio default | 7.075× | 7.075× | 6.761× – 7.222× | 21/21 |
| articles-600 | compatible | Cheerio htmlparser2 | 5.354× | 5.354× | 5.137× – 5.493× | 21/21 |
| articles-600 | compatible | identical Wasm control | 0.959× | 0.959× | 0.952× – 0.995× | 21/21 |
| articles-600 | fast | released Wasm | 1.097× | 1.097× | 1.056× – 1.128× | 21/21 |
| articles-600 | fast | Cheerio default | 7.499× | 7.499× | 7.361× – 7.719× | 21/21 |
| articles-600 | fast | Cheerio htmlparser2 | 5.755× | 5.755× | 5.594× – 5.910× | 21/21 |
| articles-600 | fast | identical fast Wasm control | 1.021× | 1.021× | 0.963× – 1.036× | 21/21 |
| articles-600 | fast | current Wasm | 1.099× | 1.099× | 1.053× – 1.120× | 21/21 |
| sitemap-600 | compatible | released Wasm | 0.953× | 0.953× | 0.870× – 1.057× | 21/21 |
| sitemap-600 | compatible | Cheerio default | 4.378× | 4.378× | 4.007× – 4.591× | 21/21 |
| sitemap-600 | compatible | Cheerio htmlparser2 | 4.535× | 4.535× | 3.941× – 4.592× | 21/21 |
| sitemap-600 | compatible | identical Wasm control | 0.989× | 0.989× | 0.983× – 1.154× | 22/22 |
| sitemap-600 | fast | released Wasm | 0.954× | 0.954× | 0.945× – 1.080× | 22/22 |
| sitemap-600 | fast | Cheerio default | 4.196× | 4.196× | 3.785× – 4.442× | 22/22 |
| sitemap-600 | fast | Cheerio htmlparser2 | 4.419× | 4.419× | 3.686× – 4.543× | 22/22 |
| sitemap-600 | fast | identical fast Wasm control | 0.990× | 0.988× | 0.840× – 1.000× | 21/22 |
| sitemap-600 | fast | current Wasm | 1.035× | 1.035× | 1.014× – 1.155× | 22/22 |
| svg-300 | compatible | released Wasm | 0.927× | 0.927× | 0.857× – 1.006× | 22/22 |
| svg-300 | compatible | Cheerio default | 3.076× | 3.076× | 2.810× – 3.158× | 22/22 |
| svg-300 | compatible | Cheerio htmlparser2 | 3.109× | 3.109× | 3.010× – 3.172× | 22/22 |
| svg-300 | compatible | identical Wasm control | 0.997× | 0.997× | 0.989× – 1.006× | 22/22 |
| svg-300 | fast | released Wasm | 0.861× | 0.861× | 0.839× – 0.946× | 22/22 |
| svg-300 | fast | Cheerio default | 3.107× | 3.107× | 2.775× – 3.173× | 22/22 |
| svg-300 | fast | Cheerio htmlparser2 | 3.120× | 3.120× | 2.741× – 3.160× | 22/22 |
| svg-300 | fast | identical fast Wasm control | 1.000× | 1.000× | 0.987× – 1.019× | 22/22 |
| svg-300 | fast | current Wasm | 1.030× | 1.030× | 1.011× – 1.407× | 21/21 |

### `e465348`

| Case | Current mode | Reference/current (paired) | Raw | Probe-filtered | Filtered 95% bounds | Kept/complete blocks |
| --- | --- | --- | ---: | ---: | ---: | ---: |
| articles-120 | compatible | released Wasm | 0.983× | 0.983× | 0.941× – 1.005× | 30/30 |
| articles-120 | compatible | Cheerio default | 4.821× | 4.821× | 4.647× – 4.911× | 30/30 |
| articles-120 | compatible | Cheerio htmlparser2 | 3.257× | 3.257× | 3.112× – 3.309× | 30/30 |
| articles-120 | compatible | identical Wasm control | 0.987× | 0.987× | 0.973× – 0.995× | 29/29 |
| articles-120 | fast | released Wasm | 1.071× | 1.071× | 1.065× – 1.083× | 29/29 |
| articles-120 | fast | Cheerio default | 4.884× | 4.884× | 4.809× – 5.056× | 29/29 |
| articles-120 | fast | Cheerio htmlparser2 | 3.448× | 3.448× | 3.388× – 3.522× | 29/29 |
| articles-120 | fast | identical fast Wasm control | 0.990× | 0.990× | 0.976× – 0.996× | 29/29 |
| articles-120 | fast | current Wasm | 1.107× | 1.107× | 1.100× – 1.118× | 29/29 |
| articles-600 | compatible | released Wasm | 1.019× | 1.019× | 0.970× – 1.058× | 29/29 |
| articles-600 | compatible | Cheerio default | 7.871× | 7.871× | 7.633× – 8.020× | 29/29 |
| articles-600 | compatible | Cheerio htmlparser2 | 6.047× | 6.047× | 5.916× – 6.204× | 29/29 |
| articles-600 | compatible | identical Wasm control | 1.031× | 1.031× | 0.966× – 1.045× | 29/29 |
| articles-600 | fast | released Wasm | 1.093× | 1.093× | 1.040× – 1.112× | 29/29 |
| articles-600 | fast | Cheerio default | 8.367× | 8.367× | 8.223× – 8.607× | 29/29 |
| articles-600 | fast | Cheerio htmlparser2 | 6.463× | 6.463× | 6.327× – 6.616× | 29/29 |
| articles-600 | fast | identical fast Wasm control | 0.997× | 0.997× | 0.973× – 1.043× | 29/29 |
| articles-600 | fast | current Wasm | 1.101× | 1.101× | 1.054× – 1.138× | 29/29 |
| sitemap-600 | compatible | released Wasm | 1.008× | 1.008× | 0.969× – 1.066× | 29/29 |
| sitemap-600 | compatible | Cheerio default | 4.499× | 4.499× | 4.058× – 4.676× | 29/29 |
| sitemap-600 | compatible | Cheerio htmlparser2 | 4.592× | 4.592× | 4.484× – 4.665× | 29/29 |
| sitemap-600 | compatible | identical Wasm control | 0.997× | 0.997× | 0.994× – 1.020× | 29/29 |
| sitemap-600 | fast | released Wasm | 1.000× | 1.000× | 0.965× – 1.134× | 29/29 |
| sitemap-600 | fast | Cheerio default | 4.128× | 4.128× | 3.814× – 4.333× | 29/29 |
| sitemap-600 | fast | Cheerio htmlparser2 | 4.355× | 4.355× | 3.694× – 4.606× | 29/29 |
| sitemap-600 | fast | identical fast Wasm control | 0.978× | 0.978× | 0.846× – 0.998× | 29/29 |
| sitemap-600 | fast | current Wasm | 1.029× | 1.029× | 1.016× – 1.159× | 29/29 |
| svg-300 | compatible | released Wasm | 0.977× | 0.977× | 0.925× – 1.016× | 29/29 |
| svg-300 | compatible | Cheerio default | 3.192× | 3.192× | 3.144× – 3.296× | 29/29 |
| svg-300 | compatible | Cheerio htmlparser2 | 3.260× | 3.260× | 3.179× – 3.298× | 30/30 |
| svg-300 | compatible | identical Wasm control | 0.996× | 0.996× | 0.989× – 1.011× | 30/30 |
| svg-300 | fast | released Wasm | 0.957× | 0.957× | 0.923× – 0.985× | 30/30 |
| svg-300 | fast | Cheerio default | 3.291× | 3.291× | 3.224× – 3.341× | 30/30 |
| svg-300 | fast | Cheerio htmlparser2 | 3.251× | 3.251× | 3.185× – 3.291× | 30/30 |
| svg-300 | fast | identical fast Wasm control | 0.993× | 0.993× | 0.988× – 1.001× | 30/30 |
| svg-300 | fast | current Wasm | 1.038× | 1.038× | 1.030× – 1.057× | 30/30 |

### `2faff8d`

| Case | Current mode | Reference/current (paired) | Raw | Probe-filtered | Filtered 95% bounds | Kept/complete blocks |
| --- | --- | --- | ---: | ---: | ---: | ---: |
| articles-120 | compatible | released Wasm | 1.020× | 1.020× | 1.009× – 1.034× | 33/33 |
| articles-120 | compatible | Cheerio default | 4.311× | 4.373× | 3.945× – 4.550× | 32/33 |
| articles-120 | compatible | Cheerio htmlparser2 | 3.027× | 3.032× | 2.834× – 3.130× | 32/33 |
| articles-120 | compatible | identical Wasm control | 1.004× | 1.004× | 0.996× – 1.019× | 33/33 |
| articles-120 | fast | released Wasm | 1.105× | 1.105× | 1.087× – 1.110× | 33/33 |
| articles-120 | fast | Cheerio default | 4.710× | 4.710× | 4.586× – 4.736× | 32/33 |
| articles-120 | fast | Cheerio htmlparser2 | 3.253× | 3.253× | 3.220× – 3.342× | 33/33 |
| articles-120 | fast | identical fast Wasm control | 0.995× | 0.995× | 0.975× – 1.011× | 32/33 |
| articles-120 | fast | current Wasm | 1.092× | 1.092× | 1.084× – 1.097× | 33/33 |
| articles-600 | compatible | released Wasm | 1.013× | 1.013× | 0.979× – 1.061× | 33/33 |
| articles-600 | compatible | Cheerio default | 8.114× | 8.114× | 7.843× – 8.272× | 33/33 |
| articles-600 | compatible | Cheerio htmlparser2 | 5.716× | 5.716× | 5.664× – 5.874× | 33/33 |
| articles-600 | compatible | identical Wasm control | 0.975× | 0.975× | 0.965× – 1.056× | 33/33 |
| articles-600 | fast | released Wasm | 1.129× | 1.129× | 1.074× – 1.136× | 32/32 |
| articles-600 | fast | Cheerio default | 8.523× | 8.523× | 8.274× – 8.808× | 32/32 |
| articles-600 | fast | Cheerio htmlparser2 | 6.176× | 6.176× | 5.952× – 6.271× | 32/32 |
| articles-600 | fast | identical fast Wasm control | 1.000× | 1.000× | 0.952× – 1.046× | 32/32 |
| articles-600 | fast | current Wasm | 1.061× | 1.061× | 1.034× – 1.124× | 32/32 |
| sitemap-600 | compatible | released Wasm | 0.970× | 0.987× | 0.935× – 1.127× | 31/32 |
| sitemap-600 | compatible | Cheerio default | 4.413× | 4.422× | 3.905× – 4.576× | 31/32 |
| sitemap-600 | compatible | Cheerio htmlparser2 | 4.615× | 4.615× | 4.519× – 4.663× | 32/32 |
| sitemap-600 | compatible | identical Wasm control | 1.001× | 1.001× | 0.984× – 1.050× | 32/32 |
| sitemap-600 | fast | released Wasm | 0.976× | 0.977× | 0.870× – 1.042× | 31/32 |
| sitemap-600 | fast | Cheerio default | 4.069× | 4.069× | 3.561× – 4.306× | 32/32 |
| sitemap-600 | fast | Cheerio htmlparser2 | 4.597× | 4.597× | 4.432× – 4.678× | 32/32 |
| sitemap-600 | fast | identical fast Wasm control | 0.980× | 0.980× | 0.812× – 0.999× | 32/32 |
| sitemap-600 | fast | current Wasm | 1.025× | 1.025× | 0.999× – 1.069× | 32/32 |
| svg-300 | compatible | released Wasm | 1.007× | 1.017× | 0.906× – 1.039× | 31/32 |
| svg-300 | compatible | Cheerio default | 2.915× | 2.915× | 2.746× – 3.068× | 32/32 |
| svg-300 | compatible | Cheerio htmlparser2 | 3.083× | 3.061× | 2.952× – 3.114× | 30/32 |
| svg-300 | compatible | identical Wasm control | 0.984× | 0.984× | 0.971× – 1.017× | 32/32 |
| svg-300 | fast | released Wasm | 0.954× | 0.954× | 0.872× – 1.061× | 32/32 |
| svg-300 | fast | Cheerio default | 3.134× | 3.134× | 2.727× – 3.190× | 33/33 |
| svg-300 | fast | Cheerio htmlparser2 | 3.158× | 3.158× | 3.105× – 3.192× | 33/33 |
| svg-300 | fast | identical fast Wasm control | 1.005× | 1.004× | 0.985× – 1.028× | 32/33 |
| svg-300 | fast | current Wasm | 1.030× | 1.030× | 1.023× – 1.050× | 33/33 |

### Displayed medians across the three reports

The cells below list the probe-filtered reference/current point estimates in
report order. These are comparisons of displayed medians only, not before/after
timing ratios. Against `3764dc5`, `2faff8d` has higher displayed point estimates in
six of eight Cheerio-default rows, seven of eight Cheerio-htmlparser2 rows and
seven of eight released-Wasm rows. Against `e465348`, the displayed
Cheerio-default and htmlparser2 ratios for articles-120 and both SVG modes are
lower in the `2faff8d` report. Articles-600 Cheerio-default ratios are higher,
while its htmlparser2 ratios are lower. Sitemap default-Cheerio ratios are
lower, while sitemap htmlparser2 ratios are higher. These cross-run patterns
are useful to identify where to focus a same-source benchmark. They do not
establish that the wrapper change caused the movement.

| Case | Mode | Released Wasm, 3764 / e465 / 2faff | Cheerio default, 3764 / e465 / 2faff | Cheerio htmlparser2, 3764 / e465 / 2faff |
| --- | --- | ---: | ---: | ---: |
| articles-120 | compatible | 1.012 / 0.983 / 1.020 | 4.310 / 4.821 / 4.373 | 2.964 / 3.257 / 3.032 |
| articles-120 | fast | 1.085 / 1.071 / 1.105 | 4.545 / 4.884 / 4.710 | 3.209 / 3.448 / 3.253 |
| articles-600 | compatible | 1.033 / 1.019 / 1.013 | 7.075 / 7.871 / 8.114 | 5.354 / 6.047 / 5.716 |
| articles-600 | fast | 1.097 / 1.093 / 1.129 | 7.499 / 8.367 / 8.523 | 5.755 / 6.463 / 6.176 |
| sitemap-600 | compatible | 0.953 / 1.008 / 0.987 | 4.378 / 4.499 / 4.422 | 4.535 / 4.592 / 4.615 |
| sitemap-600 | fast | 0.954 / 1.000 / 0.977 | 4.196 / 4.128 / 4.069 | 4.419 / 4.355 / 4.597 |
| svg-300 | compatible | 0.927 / 0.977 / 1.017 | 3.076 / 3.192 / 2.915 | 3.109 / 3.260 / 3.061 |
| svg-300 | fast | 0.861 / 0.957 / 0.954 | 3.107 / 3.291 / 3.134 | 3.120 / 3.251 / 3.158 |

| Case | Mode | Identical-code control, 3764 / e465 / 2faff | Current Wasm, 3764 / e465 / 2faff |
| --- | --- | ---: | ---: |
| articles-120 | compatible | 0.998 / 0.987 / 1.004 | — |
| articles-120 | fast | 0.988 / 0.990 / 0.995 | 1.088 / 1.107 / 1.092 |
| articles-600 | compatible | 0.959 / 1.031 / 0.975 | — |
| articles-600 | fast | 1.021 / 0.997 / 1.000 | 1.099 / 1.101 / 1.061 |
| sitemap-600 | compatible | 0.989 / 0.997 / 1.001 | — |
| sitemap-600 | fast | 0.988 / 0.978 / 0.980 | 1.035 / 1.029 / 1.025 |
| svg-300 | compatible | 0.997 / 0.996 / 0.984 | — |
| svg-300 | fast | 1.000 / 0.993 / 1.004 | 1.030 / 1.038 / 1.030 |

The lower Cheerio point estimates on articles-120 and SVG in the `2faff8d`
report warranted review. Identical-code controls also moved between reports.
The only runtime change in `2faff8d` removed own `dataType` and `attribs`
defaults from each node record and placed them on a shared prototype. A raw
same-process comparison of parent and candidate blocks was mixed, and a second
constructor and repeated-input trial also failed to produce a consistent raw
advantage. Commit `374f3f4` reverts the wrapper-record change, restoring the
runtime source from `e465348`. This local result is not a new hosted benchmark;
CI must qualify `374f3f4` before release.

## 0.1.4 release CI

Reported on 2026-11-15 in the corrected `aaf989b` release context. The user
reported all release CI jobs passing, with npm initially pending, then confirmed
npm publication the same day. Commit attribution follows the conversation;
the table embeds no commit hash, run URL or artifact identity. No independent
hosted status or package integrity check is inferred.

Current **0.1.4** is compared with then-published Wasm **0.1.3** and Cheerio
**1.2.0**. Pooled heaps and the shared browser workload are used. Compatible
`load()` and fast `loadFast()` use separate module graphs in one process.
Ratios are reference/current elapsed time; values above one favor current.
Fast/current-Wasm rows directly compare compatible/fast.

| Case | Current mode | Reference/current (paired) | Raw | Probe-filtered | Kept/complete blocks |
| --- | --- | --- | ---: | ---: | ---: |
| articles-120 | compatible | released Wasm | 1.024× | 1.024× | 22/22 |
| articles-120 | compatible | Cheerio default | 4.167× | 4.167× | 22/22 |
| articles-120 | compatible | Cheerio htmlparser2 | 3.103× | 3.103× | 22/22 |
| articles-120 | compatible | identical Wasm control | 1.028× | 1.028× | 22/22 |
| articles-120 | fast | released Wasm | 1.107× | 1.107× | 22/22 |
| articles-120 | fast | Cheerio default | 4.373× | 4.373× | 22/22 |
| articles-120 | fast | Cheerio htmlparser2 | 3.330× | 3.330× | 22/22 |
| articles-120 | fast | identical fast Wasm control | 1.034× | 1.034× | 22/22 |
| articles-120 | fast | current Wasm | 1.078× | 1.078× | 22/22 |
| articles-600 | compatible | released Wasm | 1.045× | 1.045× | 22/22 |
| articles-600 | compatible | Cheerio default | 6.748× | 6.748× | 22/22 |
| articles-600 | compatible | Cheerio htmlparser2 | 5.250× | 5.250× | 22/22 |
| articles-600 | compatible | identical Wasm control | 0.988× | 0.988× | 22/22 |
| articles-600 | fast | released Wasm | 1.095× | 1.095× | 22/22 |
| articles-600 | fast | Cheerio default | 7.426× | 7.426× | 22/22 |
| articles-600 | fast | Cheerio htmlparser2 | 5.764× | 5.764× | 22/22 |
| articles-600 | fast | identical fast Wasm control | 1.011× | 1.011× | 22/22 |
| articles-600 | fast | current Wasm | 1.113× | 1.113× | 22/22 |
| sitemap-600 | compatible | released Wasm | 0.982× | 0.982× | 22/22 |
| sitemap-600 | compatible | Cheerio default | 4.501× | 4.501× | 22/22 |
| sitemap-600 | compatible | Cheerio htmlparser2 | 4.559× | 4.559× | 22/22 |
| sitemap-600 | compatible | identical Wasm control | 1.054× | 1.054× | 22/22 |
| sitemap-600 | fast | released Wasm | 0.967× | 0.967× | 23/23 |
| sitemap-600 | fast | Cheerio default | 4.405× | 4.405× | 23/23 |
| sitemap-600 | fast | Cheerio htmlparser2 | 4.492× | 4.492× | 23/23 |
| sitemap-600 | fast | identical fast Wasm control | 1.052× | 1.052× | 23/23 |
| sitemap-600 | fast | current Wasm | 0.990× | 0.990× | 23/23 |
| svg-300 | compatible | released Wasm | 1.049× | 1.049× | 23/23 |
| svg-300 | compatible | Cheerio default | 3.006× | 3.006× | 23/23 |
| svg-300 | compatible | Cheerio htmlparser2 | 3.045× | 3.045× | 23/23 |
| svg-300 | compatible | identical Wasm control | 1.048× | 1.048× | 22/22 |
| svg-300 | fast | released Wasm | 0.962× | 0.962× | 22/22 |
| svg-300 | fast | Cheerio default | 3.082× | 3.082× | 22/22 |
| svg-300 | fast | Cheerio htmlparser2 | 3.061× | 3.061× | 22/22 |
| svg-300 | fast | identical fast Wasm control | 1.047× | 1.047× | 22/22 |
| svg-300 | fast | current Wasm | 1.008× | 1.008× | 22/22 |

All **800/800** displayed complete paired blocks were retained; raw and filtered
columns agree. Five of eight release medians favor current. Compatible sitemap,
fast sitemap and fast SVG retain adverse **0.982×/0.967×/0.962×** observations.
All sixteen Cheerio ratios exceed 3× (3.006–7.426×), while identical-code controls
span **0.988–1.054×**. Direct compatible/fast ratios are 1.078, 1.113, 0.990 and
1.008 for HTML120, HTML600, sitemap and SVG respectively.

No raw timing slots, order details, confidence intervals or artifact hashes
were supplied. Keep this receipt separate from both development runs below.
Do not normalize by controls, divide ratios across runs or average workloads.
Universal gains, non-regression and complete-consumer 3× remain unproven.

## 0.1.4 corrected development CI

Reported after `aaf989b` was pushed on 2026-11-15, before the separate release
run above. The user reported CI passing. This commit association follows the
conversation; the table embeds no commit hash, run URL or artifact identity.
Current **0.1.4**, published Wasm **0.1.3** and Cheerio **1.2.0** use pooled heaps
and the shared browser workload, with separate compatible/fast module graphs
in one process. Ratios follow the same reference/current convention.

| Case | Current mode | Reference/current (paired) | Raw | Probe-filtered | Kept/complete blocks |
| --- | --- | --- | ---: | ---: | ---: |
| articles-120 | compatible | released Wasm | 1.021× | 1.021× | 24/24 |
| articles-120 | compatible | Cheerio default | 4.684× | 4.684× | 24/24 |
| articles-120 | compatible | Cheerio htmlparser2 | 3.286× | 3.286× | 24/24 |
| articles-120 | compatible | identical Wasm control | 1.025× | 1.025× | 23/23 |
| articles-120 | fast | released Wasm | 1.088× | 1.088× | 23/23 |
| articles-120 | fast | Cheerio default | 4.872× | 4.872× | 23/23 |
| articles-120 | fast | Cheerio htmlparser2 | 3.485× | 3.485× | 23/23 |
| articles-120 | fast | identical fast Wasm control | 1.004× | 1.004× | 23/23 |
| articles-120 | fast | current Wasm | 1.091× | 1.091× | 23/23 |
| articles-600 | compatible | released Wasm | 1.012× | 1.012× | 23/23 |
| articles-600 | compatible | Cheerio default | 8.310× | 8.310× | 23/23 |
| articles-600 | compatible | Cheerio htmlparser2 | 5.968× | 5.968× | 23/23 |
| articles-600 | compatible | identical Wasm control | 0.987× | 0.987× | 23/23 |
| articles-600 | fast | released Wasm | 1.115× | 1.115× | 23/23 |
| articles-600 | fast | Cheerio default | 9.052× | 9.052× | 23/23 |
| articles-600 | fast | Cheerio htmlparser2 | 6.746× | 6.746× | 23/23 |
| articles-600 | fast | identical fast Wasm control | 1.023× | 1.023× | 23/23 |
| articles-600 | fast | current Wasm | 1.061× | 1.061× | 23/23 |
| sitemap-600 | compatible | released Wasm | 1.055× | 1.055× | 23/23 |
| sitemap-600 | compatible | Cheerio default | 5.046× | 5.046× | 23/23 |
| sitemap-600 | compatible | Cheerio htmlparser2 | 4.972× | 4.972× | 23/23 |
| sitemap-600 | compatible | identical Wasm control | 1.057× | 1.057× | 23/23 |
| sitemap-600 | fast | released Wasm | 0.999× | 0.999× | 23/23 |
| sitemap-600 | fast | Cheerio default | 4.786× | 4.786× | 24/24 |
| sitemap-600 | fast | Cheerio htmlparser2 | 4.940× | 4.940× | 24/24 |
| sitemap-600 | fast | identical fast Wasm control | 1.121× | 1.121× | 24/24 |
| sitemap-600 | fast | current Wasm | 1.006× | 1.006× | 24/24 |
| svg-300 | compatible | released Wasm | 1.031× | 1.031× | 24/24 |
| svg-300 | compatible | Cheerio default | 3.363× | 3.363× | 24/24 |
| svg-300 | compatible | Cheerio htmlparser2 | 3.172× | 3.172× | 24/24 |
| svg-300 | compatible | identical Wasm control | 1.040× | 1.040× | 24/24 |
| svg-300 | fast | released Wasm | 0.979× | 0.979× | 24/24 |
| svg-300 | fast | Cheerio default | 3.467× | 3.467× | 24/24 |
| svg-300 | fast | Cheerio htmlparser2 | 3.335× | 3.335× | 24/24 |
| svg-300 | fast | identical fast Wasm control | 1.046× | 1.046× | 24/24 |
| svg-300 | fast | current Wasm | 1.030× | 1.030× | 24/24 |

All **844/844** displayed complete paired blocks were retained; raw and filtered
columns agree. Six of eight release medians favor current. Fast sitemap and SVG
retain adverse **0.999×/0.979×** observations. All sixteen Cheerio ratios exceed
3× (3.172–9.052×); identical-code controls span **0.987–1.121×**. Direct
compatible/fast ratios are 1.091, 1.061, 1.006 and 1.030 in the same case order.

Raw timing slots, order details and artifact hashes were not supplied. No
control normalization, cross-run inference or complete-consumer qualification
is supplied. The older `5026b83` receipt below predates the decoder correction.

## 0.1.4 development CI

Reported on 2026-11-15 for commit `5026b83`. Current is development **0.1.4**;
the published reference is **0.1.3**, with Cheerio **1.2.0**. Pooled heaps and
the shared browser workload are used. Compatible `load()` and fast `loadFast()`
use separate module graphs in one process.

The user separately confirmed that all hosted jobs and the required gate passed
for this commit, including macOS. That is a user-reported result, not an
independently fetched status. Raw slots, order details and artifact hashes were
not supplied. The later byte-decoding correction is outside this receipt.

Ratios are reference elapsed time divided by current elapsed time; values above
one favor current. Fast/current-Wasm rows directly compare compatible/fast.
All 36 supplied rows follow without pooling with earlier measurements.

| Case | Current mode | Reference/current (paired) | Raw | Probe-filtered | Kept/complete blocks |
| --- | --- | --- | ---: | ---: | ---: |
| articles-120 | compatible | released Wasm | 1.030× | 1.030× | 28/28 |
| articles-120 | compatible | Cheerio default | 4.999× | 4.999× | 28/28 |
| articles-120 | compatible | Cheerio htmlparser2 | 3.328× | 3.328× | 28/28 |
| articles-120 | compatible | identical Wasm control | 1.041× | 1.041× | 28/28 |
| articles-120 | fast | released Wasm | 1.097× | 1.097× | 28/28 |
| articles-120 | fast | Cheerio default | 5.295× | 5.295× | 28/28 |
| articles-120 | fast | Cheerio htmlparser2 | 3.603× | 3.603× | 28/28 |
| articles-120 | fast | identical fast Wasm control | 1.021× | 1.021× | 28/28 |
| articles-120 | fast | current Wasm | 1.107× | 1.107× | 28/28 |
| articles-600 | compatible | released Wasm | 1.050× | 1.050× | 28/28 |
| articles-600 | compatible | Cheerio default | 8.300× | 8.300× | 28/28 |
| articles-600 | compatible | Cheerio htmlparser2 | 6.204× | 6.204× | 28/28 |
| articles-600 | compatible | identical Wasm control | 1.011× | 1.011× | 28/28 |
| articles-600 | fast | released Wasm | 1.107× | 1.107× | 28/28 |
| articles-600 | fast | Cheerio default | 9.189× | 9.189× | 28/28 |
| articles-600 | fast | Cheerio htmlparser2 | 6.868× | 6.868× | 28/28 |
| articles-600 | fast | identical fast Wasm control | 1.000× | 1.000× | 28/28 |
| articles-600 | fast | current Wasm | 1.132× | 1.132× | 28/28 |
| sitemap-600 | compatible | released Wasm | 1.089× | 1.089× | 28/28 |
| sitemap-600 | compatible | Cheerio default | 4.800× | 4.800× | 28/28 |
| sitemap-600 | compatible | Cheerio htmlparser2 | 4.720× | 4.720× | 28/28 |
| sitemap-600 | compatible | identical Wasm control | 1.064× | 1.064× | 28/28 |
| sitemap-600 | fast | released Wasm | 0.976× | 0.976× | 28/28 |
| sitemap-600 | fast | Cheerio default | 4.760× | 4.760× | 28/28 |
| sitemap-600 | fast | Cheerio htmlparser2 | 4.751× | 4.751× | 28/28 |
| sitemap-600 | fast | identical fast Wasm control | 1.050× | 1.050× | 28/28 |
| sitemap-600 | fast | current Wasm | 1.024× | 1.024× | 28/28 |
| svg-300 | compatible | released Wasm | 1.021× | 1.021× | 28/28 |
| svg-300 | compatible | Cheerio default | 3.384× | 3.384× | 29/29 |
| svg-300 | compatible | Cheerio htmlparser2 | 3.322× | 3.322× | 29/29 |
| svg-300 | compatible | identical Wasm control | 1.059× | 1.059× | 29/29 |
| svg-300 | fast | released Wasm | 0.990× | 0.990× | 29/29 |
| svg-300 | fast | Cheerio default | 3.400× | 3.400× | 29/29 |
| svg-300 | fast | Cheerio htmlparser2 | 3.369× | 3.369× | 28/28 |
| svg-300 | fast | identical fast Wasm control | 1.067× | 1.067× | 28/28 |
| svg-300 | fast | current Wasm | 1.037× | 1.037× | 28/28 |

All **1,013/1,013** displayed complete paired blocks were retained; raw and
filtered columns agree. Six of eight release medians favor current. Fast sitemap
and SVG retain their unfavorable 0.976×/0.990× observations. All sixteen Cheerio
ratios exceed 3×, while identical-code controls span 1.000–1.067×. Do not
normalize by controls or average workloads. Complete-consumer performance,
sustained memory and general non-regression remain unqualified.

## 0.1.3 release CI

Reported on 2026-11-02 for the 0.1.3 release; publication was subsequently
reported the same day. The benchmark used **current 0.1.3**, then-published
Wasm **0.1.2** and Cheerio **1.2.0**. Its release reference remains 0.1.2.
Pooled heaps and the shared browser workload are unchanged. Compatible
`load()` and fast `loadFast()` use separate module graphs in one process.

All 36 supplied rows are retained. Ratios are reference elapsed time divided
by current elapsed time; fast/current-Wasm rows directly measure compatible/fast.
No raw blocks, run link, exact commit, order breakdown or artifact hashes were
supplied. This receipt does not independently establish the full hosted-matrix
status. It remains separate from the November 1 development CI receipt below.

| Case | Current mode | Reference/current (paired) | Raw | Probe-filtered | Kept/complete blocks |
| --- | --- | --- | ---: | ---: | ---: |
| articles-120 | compatible | released Wasm | 1.092× | 1.092× | 21/21 |
| articles-120 | compatible | Cheerio default | 4.070× | 4.070× | 21/21 |
| articles-120 | compatible | Cheerio htmlparser2 | 2.996× | 2.996× | 21/21 |
| articles-120 | compatible | identical Wasm control | 1.025× | 1.025× | 21/21 |
| articles-120 | fast | released Wasm | 1.183× | 1.183× | 21/21 |
| articles-120 | fast | Cheerio default | 4.381× | 4.381× | 21/21 |
| articles-120 | fast | Cheerio htmlparser2 | 3.191× | 3.191× | 21/21 |
| articles-120 | fast | identical fast Wasm control | 1.026× | 1.026× | 21/21 |
| articles-120 | fast | current Wasm | 1.082× | 1.082× | 21/21 |
| articles-600 | compatible | released Wasm | 1.131× | 1.131× | 21/21 |
| articles-600 | compatible | Cheerio default | 6.816× | 6.816× | 21/21 |
| articles-600 | compatible | Cheerio htmlparser2 | 5.385× | 5.385× | 21/21 |
| articles-600 | compatible | identical Wasm control | 1.039× | 1.039× | 21/21 |
| articles-600 | fast | released Wasm | 1.194× | 1.194× | 21/21 |
| articles-600 | fast | Cheerio default | 7.545× | 7.545× | 21/21 |
| articles-600 | fast | Cheerio htmlparser2 | 5.871× | 5.871× | 21/21 |
| articles-600 | fast | identical fast Wasm control | 1.023× | 1.023× | 21/21 |
| articles-600 | fast | current Wasm | 1.071× | 1.071× | 21/21 |
| sitemap-600 | compatible | released Wasm | 1.009× | 1.009× | 21/21 |
| sitemap-600 | compatible | Cheerio default | 4.458× | 4.458× | 21/21 |
| sitemap-600 | compatible | Cheerio htmlparser2 | 4.444× | 4.444× | 21/21 |
| sitemap-600 | compatible | identical Wasm control | 1.036× | 1.036× | 22/22 |
| sitemap-600 | fast | released Wasm | 0.991× | 0.991× | 22/22 |
| sitemap-600 | fast | Cheerio default | 4.462× | 4.462× | 22/22 |
| sitemap-600 | fast | Cheerio htmlparser2 | 4.461× | 4.461× | 21/21 |
| sitemap-600 | fast | identical fast Wasm control | 1.067× | 1.067× | 21/21 |
| sitemap-600 | fast | current Wasm | 1.014× | 1.014× | 21/21 |
| svg-300 | compatible | released Wasm | 1.042× | 1.042× | 21/21 |
| svg-300 | compatible | Cheerio default | 3.087× | 3.087× | 21/21 |
| svg-300 | compatible | Cheerio htmlparser2 | 3.113× | 3.113× | 21/21 |
| svg-300 | compatible | identical Wasm control | 1.040× | 1.040× | 21/21 |
| svg-300 | fast | released Wasm | 1.016× | 1.016× | 21/21 |
| svg-300 | fast | Cheerio default | 3.175× | 3.175× | 21/21 |
| svg-300 | fast | Cheerio htmlparser2 | 3.159× | 3.159× | 21/21 |
| svg-300 | fast | identical fast Wasm control | 1.056× | 1.056× | 21/21 |
| svg-300 | fast | current Wasm | 1.016× | 1.016× | 21/21 |

All **759/759** complete blocks are retained; raw and probe-filtered rounded
ratios agree in every row. Direct compatible/fast ratios are **1.082×/1.071×**
for HTML120/600, about **7.6%/6.6% less elapsed time** with fast mode. Matching
compatible/fast controls are 1.025×/1.026× and 1.039×/1.023×.

Sitemap/SVG direct ratios are **1.014×/1.016×**, smaller than their control
offsets of 1.036×/1.067× and 1.040×/1.056×. They do not establish a dependable
fast-mode gain. Preserve the unfavorable sitemap release/fast **0.991×**.
SVG release/fast is **1.016×**, below both identical-code offsets.

Fast mode exceeds 3× both Cheerio configurations at all four supplied authored-case
medians. Compatible articles-120 is **2.996×** against htmlparser2, slightly below
3×; its other case medians exceed 3× both configurations. Complete current-consumer
performance, sustained memory and adoption remain unqualified. Keep fast mode
opt-in and the consumer's Cheerio default. Controls are diagnostics, not
normalization factors or confidence bounds. Independent pair medians need not
be transitive; do not divide separate pairs or receipts into new speedups.

## 0.1.3 reported CI

Reported on 2026-11-01 after
[`887268c`](https://github.com/website-local/grovedom/commit/887268c294aae51d4d1b70511036dfa910a0f7e9)
was pushed to main; CI was subsequently reported passing. Version 0.1.3 was
unreleased at this checkpoint. The report compares current **0.1.3**, published
Wasm **0.1.2** and Cheerio **1.2.0**, using pooled heaps and the shared browser
workload. Compatible `load()` and fast `loadFast()` have separate complete module
graphs in one process. This is not an isolated-process mode comparison.

All 36 supplied rows are retained below. Ratios are reference elapsed time
divided by current elapsed time; the fast/current-Wasm rows directly measure
compatible/fast. Raw blocks, run link, order breakdown and artifact hashes were
not supplied, so these summaries cannot be independently recomputed.

| Case | Current mode | Reference/current | Raw | Probe-filtered | Kept/complete |
|---|---|---|---:|---:|---:|
| articles-120 | compatible | released Wasm | 1.109× | 1.109× | 34/34 |
| articles-120 | compatible | Cheerio default | 4.489× | 4.489× | 34/34 |
| articles-120 | compatible | Cheerio htmlparser2 | 3.116× | 3.115× | 33/34 |
| articles-120 | compatible | identical Wasm control | 1.029× | 1.029× | 33/34 |
| articles-120 | fast | released Wasm | 1.177× | 1.177× | 33/34 |
| articles-120 | fast | Cheerio default | 4.636× | 4.638× | 33/34 |
| articles-120 | fast | Cheerio htmlparser2 | 3.276× | 3.276× | 34/34 |
| articles-120 | fast | identical fast Wasm control | 1.017× | 1.017× | 34/34 |
| articles-120 | fast | current Wasm | 1.086× | 1.086× | 33/34 |
| articles-600 | compatible | released Wasm | 1.064× | 1.064× | 34/34 |
| articles-600 | compatible | Cheerio default | 7.281× | 7.281× | 34/34 |
| articles-600 | compatible | Cheerio htmlparser2 | 5.503× | 5.503× | 34/34 |
| articles-600 | compatible | identical Wasm control | 1.011× | 1.008× | 33/34 |
| articles-600 | fast | released Wasm | 1.212× | 1.212× | 34/34 |
| articles-600 | fast | Cheerio default | 7.787× | 7.787× | 34/34 |
| articles-600 | fast | Cheerio htmlparser2 | 5.807× | 5.874× | 32/34 |
| articles-600 | fast | identical fast Wasm control | 1.017× | 1.014× | 32/34 |
| articles-600 | fast | current Wasm | 1.114× | 1.119× | 31/34 |
| sitemap-600 | compatible | released Wasm | 1.062× | 1.062× | 34/34 |
| sitemap-600 | compatible | Cheerio default | 4.602× | 4.602× | 33/33 |
| sitemap-600 | compatible | Cheerio htmlparser2 | 4.560× | 4.560× | 33/33 |
| sitemap-600 | compatible | identical Wasm control | 1.040× | 1.040× | 33/33 |
| sitemap-600 | fast | released Wasm | 0.967× | 0.967× | 33/33 |
| sitemap-600 | fast | Cheerio default | 4.442× | 4.442× | 33/33 |
| sitemap-600 | fast | Cheerio htmlparser2 | 4.438× | 4.465× | 32/33 |
| sitemap-600 | fast | identical fast Wasm control | 1.033× | 1.034× | 32/33 |
| sitemap-600 | fast | current Wasm | 1.025× | 1.024× | 32/33 |
| svg-300 | compatible | released Wasm | 1.045× | 1.045× | 32/33 |
| svg-300 | compatible | Cheerio default | 3.179× | 3.188× | 32/33 |
| svg-300 | compatible | Cheerio htmlparser2 | 3.178× | 3.178× | 33/33 |
| svg-300 | compatible | identical Wasm control | 1.085× | 1.086× | 32/33 |
| svg-300 | fast | released Wasm | 0.993× | 0.991× | 31/33 |
| svg-300 | fast | Cheerio default | 3.200× | 3.198× | 32/33 |
| svg-300 | fast | Cheerio htmlparser2 | 3.181× | 3.181× | 32/34 |
| svg-300 | fast | identical fast Wasm control | 1.054× | 1.054× | 30/34 |
| svg-300 | fast | current Wasm | 1.026× | 1.026× | 32/34 |

The filter retains **1,180/1,210** complete blocks (97.5%), with at least 30
retained in every row. Direct compatible/fast ratios are **1.086×/1.119×** for
HTML120/600: about **7.9%/10.6% less elapsed time**, calculated from the rounded
filtered ratios. Matching compatible/fast controls are 1.029×/1.017× and
1.008×/1.014×. This supports a scoped HTML benefit without confidence bounds.

XML/SVG direct gains of 1.024×/1.026× are smaller than their compatible/fast
control offsets of 1.040×/1.034× and 1.086×/1.054×, so no dependable fast-mode
gain is established there. Unfavorable release/fast pairs remain: **0.967×**
for sitemap and **0.991×** for SVG. Independently sampled pair medians need not
be transitive; dividing release rows is not a substitute for the direct mode
comparison. Controls are diagnostics, not normalization factors.

Both modes exceed 3× both Cheerio configurations at every reported authored-case
median. Complete consumer performance, sustained memory and adoption remain
unqualified. Keep `loadFast()` opt-in and evaluate it on the consumer workload;
these results do not reopen the completed architecture or callback experiments.

## 0.1.1 release measurements

Experimental 0.1.1 was released on 2026-10-17 from
[`cb2c8e9`](https://github.com/website-local/grovedom/commit/cb2c8e947864c05e3308c4afe8aa2dfffea4b43a).
These reported summaries cover the release CI run and browser demo runs in
**Firefox 150** and **Chromium 140**, using pooled Wasm and the same four authored
workloads. Ratios retain their supplied precision. Raw per-block samples and
order breakdowns were not supplied for these runs, so the summaries have not
been independently recomputed. They remain separate from the earlier audited CI
run and from controlled local comparisons.

All ratios are reference time divided by GroveDOM time; larger values favor
GroveDOM. Counts show probe-retained / complete blocks. The demo checks output
equality during replay; these timings do not run the full browser correctness
suite or establish a production workload distribution. Separate reported
[correctness-page runs](../testing.md#reported-browser-runs) pass the selected suite
in Firefox 150 and Chromium 140.

### Release CI

The Node CI benchmark selected npm Wasm **0.1.0** before publishing **0.1.1**,
so its released/current labels correctly differ. Cheerio is **1.2.0**.

| Case | Reference / GroveDOM | Raw | Probe-filtered | Kept / complete |
|---|---|---:|---:|---:|
| articles-120 | released Wasm | 1.084× | 1.084× | 49/49 |
| articles-120 | Cheerio default | 3.776× | 3.776× | 48/48 |
| articles-120 | Cheerio htmlparser2 | 2.791× | 2.791× | 48/48 |
| articles-120 | identical Wasm control | 1.012× | 1.012× | 47/48 |
| articles-600 | released Wasm | 1.039× | 1.039× | 48/48 |
| articles-600 | Cheerio default | 6.276× | 6.273× | 47/48 |
| articles-600 | Cheerio htmlparser2 | 4.910× | 4.910× | 48/48 |
| articles-600 | identical Wasm control | 0.993× | 0.993× | 48/48 |
| sitemap-600 | released Wasm | 1.022× | 1.024× | 47/48 |
| sitemap-600 | Cheerio default | 4.530× | 4.530× | 47/48 |
| sitemap-600 | Cheerio htmlparser2 | 4.456× | 4.456× | 48/48 |
| sitemap-600 | identical Wasm control | 1.068× | 1.068× | 48/48 |
| svg-300 | released Wasm | 1.040× | 1.040× | 48/48 |
| svg-300 | Cheerio default | 3.039× | 3.039× | 48/48 |
| svg-300 | Cheerio htmlparser2 | 3.041× | 3.041× | 48/48 |
| svg-300 | identical Wasm control | 1.053× | 1.053× | 48/48 |

The displayed counts retain **765/769** complete blocks. Article ratios favor
0.1.1 in this run. The smaller sitemap/SVG improvements over 0.1.0 remain
inconclusive against controls of 1.068×/1.053×. SVG's 3.039×/3.041× Cheerio
medians have little margin above 3×. An earlier independently audited run at
the same commit reported 2.911×/2.910× for SVG, with a 1.050× control; preserve
that result separately. These summaries do not establish a robust per-case or
full-workload adoption pass.

### Firefox 150

Reported from the hosted 0.1.1 demo. Browser comparisons use Cheerio 1.2.0's
versioned CDN modules; dependency resolution can differ from CI's npm install.

| Case | Reference / GroveDOM | Raw | Probe-filtered | Kept / complete |
|---|---|---:|---:|---:|
| articles-120 | Cheerio default | 4.80× | 4.80× | 10/10 |
| articles-120 | Cheerio htmlparser2 | 3.62× | 3.62× | 10/10 |
| articles-120 | identical Wasm control | 1.03× | 1.03× | 10/10 |
| articles-600 | Cheerio default | 6.20× | 6.20× | 10/10 |
| articles-600 | Cheerio htmlparser2 | 4.59× | 4.61× | 9/10 |
| articles-600 | identical Wasm control | 1.05× | 1.05× | 10/10 |
| sitemap-600 | Cheerio default | 7.06× | 7.15× | 8/9 |
| sitemap-600 | Cheerio htmlparser2 | 6.61× | 6.64× | 8/9 |
| sitemap-600 | identical Wasm control | 1.06× | 1.09× | 8/9 |
| svg-300 | Cheerio default | 5.00× | 5.00× | 10/10 |
| svg-300 | Cheerio htmlparser2 | 5.08× | 5.08× | 10/10 |
| svg-300 | identical Wasm control | 1.11× | 1.10× | 9/10 |

The displayed counts retain **112/117** complete blocks. All four workload
medians exceed 3× against both Cheerio configurations in this report. Raw
controls range from 1.03× to 1.11×, and filtered controls from 1.03× to 1.10×;
these offsets limit precision and are not formal error bars.

### Chromium 140

A separate reported browser-demo run gives smaller relative gains:

| Case | Reference / GroveDOM | Raw | Probe-filtered | Kept / complete |
|---|---|---:|---:|---:|
| articles-120 | Cheerio default | 2.33× | 2.33× | 6/6 |
| articles-120 | Cheerio htmlparser2 | 1.72× | 1.72× | 5/5 |
| articles-120 | identical Wasm control | 1.00× | 1.00× | 5/5 |
| articles-600 | Cheerio default | 3.89× | 3.89× | 5/5 |
| articles-600 | Cheerio htmlparser2 | 2.88× | 2.88× | 5/5 |
| articles-600 | identical Wasm control | 1.02× | 1.01× | 5/6 |
| sitemap-600 | Cheerio default | 2.77× | 2.77× | 6/6 |
| sitemap-600 | Cheerio htmlparser2 | 2.98× | 2.98× | 6/6 |
| sitemap-600 | identical Wasm control | 1.03× | 1.03× | 6/6 |
| svg-300 | Cheerio default | 1.96× | 1.96× | 6/6 |
| svg-300 | Cheerio htmlparser2 | 1.92× | 1.92× | 6/6 |
| svg-300 | identical Wasm control | 1.02× | 1.02× | 6/6 |

The displayed counts retain **67/68** complete blocks. GroveDOM is faster than
both Cheerio configurations in every reported case, but only articles-600
exceeds 3× against Cheerio default. Raw and filtered controls stay within
1.00×–1.03×. These lower ratios remain part of the evidence.

The browser reports do not establish matched host conditions, and their
relative ratios do not measure absolute engine speed. Do not average the two
browsers or divide their ratios by the controls. Browser-wide 3× performance,
broader browser API qualification and production adoption remain unverified.

## 0.1.2 reported CI

Experimental 0.1.2 was released on 2026-10-24 from
[`25faa49`](https://github.com/website-local/grovedom/commit/25faa49448ff783e0736ebcc1a819f169ef5136f).
Both npm packages are published at 0.1.2; the Git tag and deployed demo manifest
identify that commit. Full CI, including its final gate, is reported passing.

The two supplied summaries below use **current 0.1.2, published Wasm 0.1.1 and
Cheerio 1.2.0**, with pooled heaps and the shared browser workload running in CI.
The second report also states that CI passed. Neither table embeds a run ID,
commit or artifact hash; raw timings, order breakdowns and Node versions were
not supplied. Keep the reports separate and retain their displayed precision.
They are not new browser-engine or complete-consumer qualifications.

### First reported run

| Case | Reference/current (paired) | Raw | Probe-filtered | Kept/complete blocks |
| --- | --- | ---: | ---: | ---: |
| articles-120 | released Wasm | 1.019× | 1.019× | 46/46 |
| articles-120 | Cheerio default | 3.876× | 3.876× | 46/46 |
| articles-120 | Cheerio htmlparser2 | 2.873× | 2.873× | 46/46 |
| articles-120 | identical Wasm control | 1.013× | 1.013× | 46/46 |
| articles-600 | released Wasm | 1.065× | 1.065× | 46/46 |
| articles-600 | Cheerio default | 6.123× | 6.123× | 46/46 |
| articles-600 | Cheerio htmlparser2 | 4.951× | 4.951× | 45/45 |
| articles-600 | identical Wasm control | 0.967× | 0.967× | 45/45 |
| sitemap-600 | released Wasm | 1.049× | 1.049× | 45/45 |
| sitemap-600 | Cheerio default | 4.532× | 4.532× | 45/45 |
| sitemap-600 | Cheerio htmlparser2 | 4.458× | 4.458× | 45/45 |
| sitemap-600 | identical Wasm control | 1.040× | 1.040× | 45/45 |
| svg-300 | released Wasm | 1.030× | 1.030× | 45/45 |
| svg-300 | Cheerio default | 2.959× | 2.959× | 46/46 |
| svg-300 | Cheerio htmlparser2 | 2.996× | 2.996× | 46/46 |
| svg-300 | identical Wasm control | 1.042× | 1.042× | 46/46 |

The reported counts retain **729/729** complete blocks. Released/current medians
are 1.019, 1.065, 1.049 and 1.030; identical controls are 1.013, 0.967, 1.040 and
1.042. SVG remains below 3× both Cheerio configurations in this report.

### Later reported run

| Case | Reference/current (paired) | Raw | Probe-filtered | Kept/complete blocks |
| --- | --- | ---: | ---: | ---: |
| articles-120 | released Wasm | 1.024× | 1.024× | 47/47 |
| articles-120 | Cheerio default | 3.833× | 3.833× | 47/47 |
| articles-120 | Cheerio htmlparser2 | 2.864× | 2.864× | 47/47 |
| articles-120 | identical Wasm control | 1.018× | 1.018× | 47/47 |
| articles-600 | released Wasm | 1.014× | 1.014× | 47/47 |
| articles-600 | Cheerio default | 6.355× | 6.355× | 47/47 |
| articles-600 | Cheerio htmlparser2 | 5.027× | 5.027× | 47/47 |
| articles-600 | identical Wasm control | 0.980× | 0.980× | 47/47 |
| sitemap-600 | released Wasm | 1.006× | 1.006× | 47/47 |
| sitemap-600 | Cheerio default | 4.507× | 4.507× | 47/47 |
| sitemap-600 | Cheerio htmlparser2 | 4.378× | 4.378× | 47/47 |
| sitemap-600 | identical Wasm control | 1.061× | 1.061× | 47/47 |
| svg-300 | released Wasm | 1.039× | 1.039× | 47/47 |
| svg-300 | Cheerio default | 3.022× | 3.022× | 46/46 |
| svg-300 | Cheerio htmlparser2 | 2.998× | 2.998× | 47/47 |
| svg-300 | identical Wasm control | 1.044× | 1.044× | 47/47 |

The reported counts retain **751/751** complete blocks. Released/current medians
are 1.024, 1.014, 1.006 and 1.039; identical controls are 1.018, 0.980, 1.061 and
1.044. The sitemap ratio of 1.006 with a 1.061 control does not establish a precise
improvement. SVG is 3.022× default Cheerio and 2.998× htmlparser2, with a 1.044
control; small HTML is below 3× htmlparser2 in both reports.

All released/current medians favor 0.1.2, but control drift limits small gain
claims. Do not normalize by controls, combine the runs or treat these near-threshold
medians as a complete-workload 3× adoption pass. Published-package integration
and representative consumer measurements remain the next qualification work.
