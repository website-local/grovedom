import { cases, caseSource, caseReplay } from './workload.js';

export function median(values) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b), middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}
// Each ratio represents one complete mirrored block, not individual replays.
// These are nominal sign-test bounds: adjacent blocks can share JIT/GC effects.
export function pairedEvidence(ratios) {
  if (ratios.some(value => !Number.isFinite(value) || value <= 0))
    throw new RangeError('Positive finite paired ratios required');
  const faster = ratios.filter(value => value > 1).length;
  const slower = ratios.filter(value => value < 1).length;
  const n = ratios.length;
  let medianInterval95 = null;
  if (n >= 6) {
    // Trim the largest equal tails with binomial probability <= 2.5% each.
    // Accumulate log probabilities to avoid underflow for large block counts.
    const sorted = [...ratios].sort((a, b) => a - b);
    let logProbability = -n * Math.LN2, tail = 0;
    for (let rank = 0; rank <= n / 2; rank++) {
      tail += Math.exp(logProbability);
      if (tail > 0.025) break;
      medianInterval95 = [sorted[rank], sorted[n - 1 - rank]];
      logProbability += Math.log((n - rank) / (rank + 1));
    }
  }
  return { faster, slower, tied: n - faster - slower, medianInterval95 };
}
export function createProbe(now) {
  let sink = 0;
  function work() {
    let value = sink;
    for (let i = 0; i < 3000000; i++) value = (Math.imul(value ^ i, 1664525) + 1013904223) | 0;
    sink = value;
  }
  function probe() {
    // Keep the cold clock call out of the loop's OSR compilation. Otherwise
    // leaving the optimized loop can repeatedly deoptimize the CPU probe.
    const start = now();
    work();
    return now() - start;
  }
  probe.readSink = () => sink;
  return probe;
}
export function summarize(blocks) {
  const complete = blocks.filter(b => b.complete);
  const kept = complete.filter(b => b.accepted);
  const stats = rows => {
    const ratios = rows.map(b => b.speedup);
    return { blocks: rows.length, pairedSpeedup: median(ratios), ...pairedEvidence(ratios),
      milliseconds: [0, 1].map(i => median(rows.map(b => median(b.milliseconds[i])))) };
  };
  return { raw: stats(complete), filtered: stats(kept),
    byOrder: Object.fromEntries(['ABBA/BAAB', 'BAAB/ABBA'].map(order => [order, stats(complete.filter(b => b.order === order))])) };
}
// The balanced opposite-order halves and probe-only filter match bench/short.mjs.
// A is the current variant in each pair; B is its reference. Ratios B/A > 1 favor A.
export async function compare(variants, { durationMs, now = () => performance.now(),
  yieldControl = async () => {}, selectedCases = cases, warmups = 20, iterations = 2,
  probe = createProbe(now), pairs: requestedPairs } = {}) {
  if (!(durationMs > 0) || !Number.isFinite(durationMs)) throw new Error('Positive finite duration required');
  if (variants.length < 2 || new Set(variants.map(v => v.name)).size !== variants.length)
    throw new Error('At least two uniquely named variants required');
  if (![warmups, iterations].every(n => Number.isSafeInteger(n) && n > 0)) throw new Error('Positive counts required');
  if (!Array.isArray(selectedCases) || !selectedCases.length ||
      selectedCases.some(c => typeof c?.id !== 'string' || !c.id.trim()) ||
      new Set(selectedCases.map(c => c.id)).size !== selectedCases.length)
    throw new Error('Nonempty cases with unique, nonempty IDs required');
  const byName = new Map(variants.map(variant => [variant.name, variant]));
  const names = requestedPairs ?? variants.slice(1).map(reference => [variants[0].name, reference.name]);
  if (!Array.isArray(names) || !names.length || names.some(pair =>
    !Array.isArray(pair) || pair.length !== 2 || pair[0] === pair[1] || pair.some(name => !byName.has(name))) ||
    new Set(names.map(pair => JSON.stringify(pair))).size !== names.length)
    throw new Error('Nonempty, unique pairs of distinct known variants required');
  const pairs = names.map(pair => pair.map(name => byName.get(name)));
  // Only explicitly matched, identical graphs can share a mode's replays.
  // A plain control remains an independent reference.
  const replicas = new Map();
  for (const variant of variants) {
    if (variant.replicaOf === undefined) continue;
    const primary = byName.get(variant.replicaOf);
    if (!variant.control || !primary || primary.control || replicas.has(primary) ||
        !pairs.some(([a, b]) => a === primary && b === variant))
      throw new Error('Expected one matching control pair per replicated mode');
    replicas.set(primary, variant);
  }
  const start = now(), deadline = start + durationMs;
  const inputs = selectedCases.map(c => ({ ...c, source: caseSource(c) }));
  for (const input of inputs) {
    for (let i = 0; i < warmups; i++) for (const variant of variants) {
      if (now() >= deadline) throw new Error('Budget exhausted during warmup');
      const output = caseReplay(variant.load, input.source, input);
      if (i === 0 && variant === variants[0]) input.expected = output;
      else if (output !== input.expected)
        throw new Error(`${variant.name}: ${input.id} output mismatch; timing cancelled`);
      await yieldControl();
    }
  }
  // Warm the independent CPU probe as in the local short paired harness.
  for (let i = 0; i < 30; i++) { if (now() >= deadline) throw new Error('Budget exhausted during probe warmup'); probe(); }
  const panels = inputs.flatMap(input => pairs.map((pair, index) => {
    // Keep direct controls fixed. In every other block each mode's two
    // graphs run one half apiece, including the compatible/fast comparison.
    const alternate = pair[1].control ? pair : pair.map(v => replicas.get(v) ?? v);
    return { input, pair, alternate, index, blocks: [] };
  }));
  let round = 0, stopped = false;
  while (!stopped && now() < deadline) {
    for (let p = 0; p < panels.length; p++) {
      const panel = panels[(p + round) % panels.length];
      const { pair, alternate } = panel, milliseconds = [[], []], probes = [];
      const block = { round, order: round % 2 ? 'BAAB/ABBA' : 'ABBA/BAAB', milliseconds, probes, complete: false, accepted: false };
      // Rotate graph order independently of the alternating ABBA lead.
      const alternateFirst = (panel.index + Math.floor(round / 2)) % 2 === 1;
      const halves = alternateFirst ? [alternate, pair] : [pair, alternate];
      if (replicas.size) block.graphs = halves.map(row => row.map(v => v.name));
      for (let half = 0; half < 2 && !stopped; half++) {
        await yieldControl();
        if (now() >= deadline) { stopped = true; break; }
        probes.push(probe());
        const order = (round + half) % 2 ? [1, 0, 0, 1] : [0, 1, 1, 0];
        for (const index of order) {
          if (now() >= deadline) { stopped = true; break; }
          const variant = halves[half][index];
          const outputs = [];
          const begin = now();
          for (let i = 0; i < iterations; i++) outputs.push(caseReplay(variant.load, panel.input.source, panel.input));
          const elapsed = (now() - begin) / iterations;
          if (!Number.isFinite(elapsed) || elapsed <= 0) throw new Error('Positive finite sample duration required');
          milliseconds[index].push(elapsed);
          if (outputs.some(output => output !== panel.input.expected))
            throw new Error(`${variant.name}: ${panel.input.id} output changed during timing`);
          probes.push(probe());
        }
      }
      block.complete = milliseconds.every(values => values.length === 4);
      if (block.complete) {
        block.probeSpread = Math.max(...probes) / Math.min(...probes);
        block.accepted = probes.every(value => Number.isFinite(value) && value > 0) &&
          Number.isFinite(block.probeSpread) && block.probeSpread <= 1.5;
        const sum = values => values.reduce((a, b) => a + b, 0);
        block.speedup = sum(milliseconds[1]) / sum(milliseconds[0]);
      }
      panel.blocks.push(block);
      if (stopped) break;
    }
    if (!stopped) round++;
  }
  const results = panels.map(({ input, pair: [current, reference], blocks }) => ({ case: input.id,
    current: current.name, mode: current.mode ?? null, reference: reference.name,
    control: Boolean(reference.control), ...summarize(blocks), blocks }));
  return { elapsedMs: now() - start, completeRounds: round,
    sufficient: results.every(r => r.raw.blocks >= 3),
    settings: { warmups, iterations, pairs: names, maximumProbeSpread: 1.5, order: 'ABBA/BAAB alternating with BAAB/ABBA' },
    results };
}
