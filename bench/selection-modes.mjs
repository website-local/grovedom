// Compare both public loaders from one initialized package, in the same V8 isolate.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
import { load as cheerio } from 'cheerio';
import { init, load, loadFast } from '../src/index.js';

const [wasm, page, first = 'compatible'] = process.argv.slice(2);
assert(wasm && page && ['compatible', 'fast'].includes(first),
    'Usage: bench/selection-modes.mjs <release.wasm> <page.html> [compatible|fast]');
init({ wasm });
const html = readFileSync(page, 'utf8'), expectedDOM = cheerio(html), reference = expectedDOM('a[href]');
assert(reference.length > 0, 'Page must contain links');
const expected = reference.get().map(node => expectedDOM(node).attr('href') + '\n').join('');
const documents = [];
function scan(links) {
    let output = '';
    for (let i = 0; i < links.length; i++) output += links.eq(i).attr('href') + '\n';
    return output;
}
try {
    const reverse = Number(first === 'fast');
    const links = [];
    for (const k of [reverse, 1 - reverse]) {
        const $ = [load, loadFast][k](html);
        documents.push($);
        links[k] = $('a[href]');
    }
    for (let round = 0; round < 14; round++) {
        const a = (round + reverse) % 2;
        for (const k of [a, 1 - a]) assert.equal(scan(links[k]), expected);
    }
    const blocks = [], scans = 12;
    for (let round = 0; round < 6; round++) {
        const a = (round + reverse) % 2, totals = [0, 0];
        for (const k of [a, 1 - a, 1 - a, a]) {
            const outputs = new Array(scans), start = performance.now();
            for (let n = 0; n < scans; n++) outputs[n] = scan(links[k]);
            totals[k] += performance.now() - start;
            for (const output of outputs) assert.equal(output, expected);
        }
        blocks.push({ compatibleMs: totals[0] / (2 * scans), fastMs: totals[1] / (2 * scans),
            fastOverCompatible: totals[1] / totals[0] });
    }
    // Embedded newlines make the joined scan ambiguous. Also check membership
    // and each value individually without changing the timed loop or its warmup.
    for (const selected of links) {
        assert.equal(selected.length, reference.length);
        for (let i = 0; i < reference.length; i++) assert.equal(selected.eq(i).attr('href'), reference.eq(i).attr('href'));
    }
    console.log(JSON.stringify({ first, links: reference.length, blocks }));
} finally {
    for (const $ of documents) $.dispose();
}
