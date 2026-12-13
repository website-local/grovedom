import fs from 'node:fs';
import { fork, spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import { checkHost } from './host-load.mjs';
import { median, pairedEvidence } from '../demo/comparison.js';
const args = Object.fromEntries(process.argv.slice(2).map(value => { const [key, ...rest] = value.split('='); return [key.replace(/^--/, ''), rest.join('=')]; }));
if (!args.manifest)
    throw new Error('Use --manifest=FILE [--groups=1..3] [--cycles=1..6] [--warmups=1..100] [--iterations=1..8] [--out=FILE] [--busy=record|stop|pause|run] [--max-pauses=0..10] [--max-busy-percent=0..100]');
const manifest = JSON.parse(fs.readFileSync(args.manifest));
const groups = Number(args.groups ?? 1);
const warmups = Number(args.warmups ?? 20);
const iterations = Number(args.iterations ?? 1);
const busy = args.busy ?? 'record';
const requireQuiet = busy === 'stop' || busy === 'pause';
const cycles = Number(args.cycles ?? 1);
if (!Number.isInteger(cycles) || cycles < 1 || cycles > 6)
    throw new RangeError('Expected --cycles=1..6.');
const maxBusyPercent = Number(args['max-busy-percent'] ?? 15);
if (!Number.isFinite(maxBusyPercent) || maxBusyPercent < 0 || maxBusyPercent > 100)
    throw new RangeError('Expected --max-busy-percent=0..100.');
if (!['record', 'stop', 'pause', 'run'].includes(busy))
    throw new Error('Expected --busy=record, --busy=stop, --busy=pause or --busy=run.');
const maxPauses = Number(args['max-pauses'] ?? (busy === 'pause' ? 3 : 0));
if (!Number.isInteger(maxPauses) || maxPauses < 0 || maxPauses > 10 || (busy !== 'pause' && maxPauses !== 0))
    throw new Error('Only --busy=pause accepts --max-pauses=0..10.');
if (!Number.isInteger(groups) || groups < 1 || groups > 3)
    throw new Error('Short screens allow one to three fixed groups.');
if (!Number.isInteger(warmups) || warmups < 1 || warmups > 100 ||
    !Number.isInteger(iterations) || iterations < 1 || iterations > 8)
    throw new Error('Short screens allow up to 100 warmups and eight replays per batch.');
const variants = manifest.variants;
if (!Array.isArray(variants) || variants.length < 2 ||
    variants.some(v => typeof v?.name !== 'string' || !v.name.trim()) ||
    new Set(variants.map(v => v.name)).size !== variants.length)
    throw new Error('Expected at least two uniquely named variants.');
const n = variants.length, blocks = n * cycles, results = [];
const pauses = [];
let expected, inputs, stopped = null;
function message(child) { return new Promise((resolve, reject) => { function end(code) { reject(Error('Child exited ' + code)); } child.once('exit', end); child.once('error', reject); child.once('message', m => { child.off('exit', end); child.off('error', reject); resolve(m); }); }); }
function pin(child, cpu) { const r = spawnSync('taskset', ['-pc', String(cpu), String(child.pid)], { encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); }
const comparisons = paired => variants.slice(1).map((variant, index) => {
    const ratio = block => median(block.milliseconds[0]) / median(block.milliseconds[index + 1]);
    const raw = paired.map(ratio);
    const filtered = paired.filter(block => block.accepted).map(ratio);
    return { candidate: variant.name, raw: median(raw), filtered: median(filtered),
        rawEvidence: pairedEvidence(raw), filteredEvidence: pairedEvidence(filtered) };
});
const hostPolicy = {
    record: 'Sample CPU and sibling activity once per group. Pin every variant to the selected CPU regardless of activity. Blocks report the initial sample.',
    pause: `Check activity before setup and each block. Above ${maxBusyPercent}%, pause for one second before rechecking. Stop incomplete when the panel pause budget runs out.`,
    stop: `Check activity before setup and each block. Stop immediately above ${maxBusyPercent}%. No retries or replacement groups.`,
    run: `Check activity before setup and each block. Above ${maxBusyPercent}%, retry twice at two-second intervals. Run and flag persistent load.`,
};
function report() {
    return {
        scope: 'Separate persistent processes. Two batches per sample. Sum page times for each preloaded corpus replay in milliseconds, including disposal. Verification, IPC, setup and warmups excluded. Rotate and mirror variants in each block and vary import order. Ratios above one favor the candidate.',
        settings: { groups, cycles, blocks, warmups, batches: 2, iterations, busy, maxPauses, maxBusyPercent },
        node: process.versions.node,
        variants: variants.map(v => v.name),
        corpus: inputs,
        hostPolicy: hostPolicy[busy],
        filterPolicy: 'Keep all raw samples. Filter on positive finite independent probes with max/min at most 1.5. No control normalization. A stopped panel is incomplete.',
        results, pauses, stopped,
    };
}
function save() {
    if (!args.out) return;
    // Preserve the preceding checkpoint if interrupted while writing the next.
    fs.writeFileSync(args.out + '.pending', JSON.stringify(report(), null, 2));
    fs.renameSync(args.out + '.pending', args.out);
}
async function hostCheck(location) {
    let host = await checkHost({ maxAttempts: busy === 'run' ? 3 : 1, maxBusy: maxBusyPercent / 100 });
    while (busy === 'pause' && !host.quiet && pauses.length < maxPauses) {
        // The decision uses only independent host activity. Completed samples
        // never affect the budget, ordering or whether this block is attempted.
        pauses.push({ ...location, host });
        save();
        console.error(JSON.stringify({ ...location, pause: pauses.length, maxPauses }));
        await new Promise(resolve => setTimeout(resolve, 1000));
        host = await checkHost({ maxAttempts: 1, maxBusy: maxBusyPercent / 100 });
    }
    return host;
}
for (let replication = 0; replication < groups; replication++) {
    const children = [], samples = [], paired = [], initialHost = await hostCheck({ replication, stage: 'initial' });
    const group = { replication, initialHost, paired, samples, comparisons: [], complete: false };
    results.push(group);
    if (requireQuiet && !initialHost.quiet) {
        stopped = { replication, stage: 'initial', host: initialHost };
        break;
    }
    try {
        // Start each group with a different variant. Reversing a rotated
        // two-variant list would otherwise put the baseline first every time.
        const imports = variants.map((_, i) => (replication + i) % n);
        group.imports = imports;
        for (const index of imports) {
            const v = variants[index], env = { ...process.env, ...v.env, GROVEDOM_PROCESS_ENTRY: pathToFileURL(v.entry).href, GROVEDOM_REPLAY_ENTRY: v.entry, GROVEDOM_PROCESS_FIXTURE: pathToFileURL(manifest.workload ?? process.cwd() + '/test/fixtures.mjs').href, GROVEDOM_PROCESS_CONFIG: JSON.stringify({ rows: 120, batches: 2, iterations, warmups, consumer: manifest.consumer, corpus: manifest.corpus, options: v.options }) };
            const child = fork(new URL('./window-child.mjs', import.meta.url), [], { env, stdio: ['ignore', 'ignore', 'pipe', 'ipc'] });
            children[index] = child;
            child.stderr.on('data', b => process.stderr.write(b));
            const ready = message(child);
            pin(child, initialHost.chosen.cpu);
            let report = await ready;
            if (report.kind === 'loaded') {
                const warmed = message(child);
                child.send('warmup');
                report = await warmed;
            }
            assert.equal(report.kind, 'ready');
            expected ??= report.expected;
            inputs ??= report.corpus;
            assert.deepEqual(report.expected, expected);
            assert.deepEqual(report.corpus, inputs);
        }
        for (let block = 0; block < blocks; block++) {
            // Keep the default paired blocks adjacent, on the CPU chosen before warmup.
            const host = busy === 'record' ? initialHost : await hostCheck({ replication, block, stage: 'block' });
            if (requireQuiet && !host.quiet) {
                stopped = { replication, block, stage: 'block', host };
                break;
            }
            if (busy !== 'record') {
                for (const child of children) pin(child, host.chosen.cpu);
            }
            const forward = variants.map((_, i) => (i + block + replication) % n);
            const order = [...forward, ...forward.toReversed()];
            const milliseconds = variants.map(() => []), probes = [];
            let completeProbes = true;
            for (const index of order) {
                const pending = message(children[index]);
                children[index].send('sample');
                const r = await pending;
                assert.equal(r.kind, 'sample');
                assert(r.samples.length === 2 && r.samples.every(value => Number.isFinite(value) && value > 0),
                    'Expected two positive finite sample durations');
                const ms = median(r.samples);
                milliseconds[index].push(ms);
                if (Array.isArray(r.controls) && r.controls.length === 2 &&
                    r.controls.every(pair => Array.isArray(pair) && pair.length === 2))
                    probes.push(...r.controls.flat());
                else completeProbes = false;
                samples.push({ block, variant: variants[index].name, medianMilliseconds: ms, ...r });
            }
            const accepted = completeProbes &&
                probes.every(value => Number.isFinite(value) && value > 0) && Math.max(...probes) / Math.min(...probes) <= 1.5;
            paired.push({ order, milliseconds, host, accepted });
            group.comparisons = comparisons(paired);
            save();
            console.error(JSON.stringify({ replication, block, preflightQuiet: host.quiet, siblingBusy: host.chosen.siblingMax, probeAccepted: paired.at(-1).accepted }));
        }
        group.complete = paired.length === blocks;
    }
    finally {
        await Promise.all(children.filter(Boolean).map(child => new Promise(resolve => { child.once('exit', resolve); if (child.exitCode !== null)
            resolve();
        else if (child.connected)
            child.send('stop');
        else
            child.kill(); })));
    }
    save();
    if (stopped) break;
}
save();
console.log(JSON.stringify(report(), null, 2));
if (stopped) process.exitCode = 2;
