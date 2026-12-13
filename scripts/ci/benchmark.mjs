// Setup counts toward the job budget. Never rebuild here or alter the workspace install.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync, appendFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { readRelease } from './artifacts.mjs';
import { compare } from '../../demo/comparison.js';
import { prepareBenchmarkControl } from '../prepare-benchmark-control.mjs';

const [tarballsArg, outputArg] = process.argv.slice(2);
assert(tarballsArg && outputArg, 'Use benchmark.mjs TARBALLS NEW_OUTPUT');
const start = Number(process.env.GROVEDOM_BENCH_JOB_START_MS);
assert(Number.isFinite(start) && start > 0, 'Job start timestamp required');
const deadline = start + 105000; // Reserve about 15 seconds for report upload and job teardown.
const out = resolve(outputArg), tarballs = resolve(tarballsArg);
mkdirSync(out, { recursive: false });
const pkg = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url)));
const manifest = readRelease(tarballs, pkg.version, process.env.GITHUB_SHA);
const current = manifest.packages.find(p => p.name === 'grovedom');
writeFileSync(join(out, 'package.json'), JSON.stringify({ private: true, type: 'module' }));
const remaining = deadline - Date.now();
assert(remaining > 5000, 'Setup exhausted the benchmark job budget');
execFileSync('npm', ['install', '--ignore-scripts', '--no-audit', '--no-fund', '--save-exact',
  `current@file:${join(tarballs, current.file)}`, 'released@npm:grovedom@latest', `cheerio@${pkg.devDependencies.cheerio}`],
{ cwd: out, stdio: 'inherit', timeout: remaining - 3000 });
const metadata = {};
async function wasm(name, entry) {
  const root = join(out, 'node_modules', name);
  const info = JSON.parse(readFileSync(join(root, 'package.json')));
  const bytes = readFileSync(join(root, 'grovedom.wasm'));
  const api = await import(pathToFileURL(entry ?? join(root, 'src/browser.js')).href);
  await api.init({ wasm: bytes, heap: 'pool' });
  metadata[name] = { version: info.version, wasmSha256: createHash('sha256').update(bytes).digest('hex') };
  return api;
}
const currentApi = await wasm('current'), releasedApi = await wasm('released');
const controlEntry = prepareBenchmarkControl(join(out, 'node_modules/current'), join(out, 'control'));
const controlApi = await wasm('current', controlEntry);
// Each mode and its matching control need independent feedback and heaps.
const fastEntry = prepareBenchmarkControl(join(out, 'node_modules/current'), join(out, 'fast'));
const fastControlEntry = prepareBenchmarkControl(join(out, 'node_modules/current'), join(out, 'fast-control'));
const fastApi = await wasm('current', fastEntry), fastControlApi = await wasm('current', fastControlEntry);
assert.equal(typeof fastApi.loadFast, 'function', 'Current package must export loadFast');
assert.equal(typeof fastControlApi.loadFast, 'function', 'Fast control must export loadFast');
const cheerio = await import(pathToFileURL(join(out, 'node_modules/cheerio/dist/esm/index.js')));
const slim = await import(pathToFileURL(join(out, 'node_modules/cheerio/dist/esm/slim.js')));
metadata.cheerio = { version: JSON.parse(readFileSync(join(out, 'node_modules/cheerio/package.json'))).version };
const durationMs = deadline - Date.now();
assert(durationMs >= 1000, 'No measurement time remains in the job budget');
const result = await compare([
  { name: 'current Wasm', mode: 'compatible', load: currentApi.load },
  { name: 'current Wasm fast', mode: 'fast', load: fastApi.loadFast },
  { name: 'released Wasm', load: releasedApi.load },
  { name: 'Cheerio default', load: cheerio.load }, { name: 'Cheerio htmlparser2', load: slim.load },
  { name: 'identical Wasm control', load: controlApi.load, control: true, replicaOf: 'current Wasm' },
  { name: 'identical fast Wasm control', load: fastControlApi.loadFast, control: true, replicaOf: 'current Wasm fast' },
], { durationMs, pairs: [
  ...['released Wasm', 'Cheerio default', 'Cheerio htmlparser2', 'identical Wasm control']
    .map(reference => ['current Wasm', reference]),
  ...['released Wasm', 'Cheerio default', 'Cheerio htmlparser2', 'identical fast Wasm control', 'current Wasm']
    .map(reference => ['current Wasm fast', reference]),
] });
const report = { schema: 2, commit: manifest.commit, metadata, runtime: process.version,
  selectionModes: ['compatible', 'fast'], separateModeGraphs: true,
  heap: 'pool', jobBudgetMs: 120000, measurementBudgetMs: durationMs,
  elapsedSinceFirstStepMs: Date.now() - start, ...result };
writeFileSync(join(out, 'result.json'), JSON.stringify(report, null, 2) + '\n');
let summary = `## Wasm benchmark\n\nCurrent ${metadata.current.version}; latest published ${metadata.released.version}; Cheerio ${metadata.cheerio.version}. Pooled heaps, shared browser workload. Compatible load() and fast loadFast() use separate module graphs in one process.\n\n`;
summary += '| Case | Current mode | Reference/current (paired) | Raw | Probe-filtered | Filtered 95% bounds | Kept/complete blocks |\n| --- | --- | --- | ---: | ---: | ---: | ---: |\n';
const ratio = value => value == null ? 'n/a' : value.toFixed(3) + '×';
for (const row of result.results) {
  const bounds = row.filtered.medianInterval95?.map(ratio).join(' – ') ?? 'n/a';
  summary += `| ${row.case} | ${row.mode} | ${row.reference} | ${ratio(row.raw.pairedSpeedup)} | ${ratio(row.filtered.pairedSpeedup)} | ${bounds} | ${row.filtered.blocks}/${row.raw.blocks} |\n`;
}
summary += '\nRatios above one favor the current mode. The current Wasm reference in fast rows measures compatible/fast directly. Each mode splits ordinary blocks between two identical graphs with separate feedback and heaps. Control rows compare those graphs directly. Ratios are never normalized. Independent CPU-probe max/min ≤1.5 retains whole ABBA/BAAB blocks. Nominal sign-test bounds require six retained blocks. Adjacent blocks can be correlated. A range spanning one leaves the direction unresolved. All raw and incomplete blocks are preserved. Setup, both modes and all cases share one ~2 minute budget. Every replay is checked. Shared-host timings are diagnostic.\n';
writeFileSync(join(out, 'summary.md'), summary);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary);
assert(result.sufficient, 'Fewer than three complete paired blocks per comparison fit in the job budget');
