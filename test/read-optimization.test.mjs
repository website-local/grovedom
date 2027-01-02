import test from 'node:test';
import assert from 'node:assert/strict';
import { load as cheerio } from 'cheerio';
import { load, loadFast } from '../diagnostics/index.js';
import { kernel } from '../diagnostics/kernel.js';
import { instrument } from '../diagnostics/instrument-kernel.js';
import { createFacade } from '../src/facade/document.js';
import { decodeInput } from '../src/wasm/node.js';

for (const open of [load, loadFast]) {
  for (const execution of ['buffered', 'direct']) {
    test(`one attribute callback keeps its original target through coercion (${open.name}, ${execution})`, () => {
      const $ = open('<main><i></i><b></b></main>', { execution });
      try {
        const selected = $('i'), original = selected.get(0), replacement = $('b').get(0);
        selected.attr('title', () => ({
          toString() {
            selected.splice(0, 1, replacement);
            selected.attr('title', () => 'nested');
            return 'outer';
          },
        }));
        assert.equal($(original).attr('title'), 'outer');
        assert.equal(selected.get(0), replacement);
        assert.equal(selected.attr('title'), 'nested');
      } finally { $.dispose(); }
    });

    test(`attribute callbacks distinguish absent values from non-elements (${open.name}, ${execution})`, () => {
      const $ = open('<main>text<i></i><!--skip--><b title=""></b></main>', { execution });
      try {
        const [text, i, comment, b] = $('main').contents().get();
        const visits = [];
        $([text, i, comment, b, i]).attr('title', function (index, old) {
          visits.push([index, old]);
          return String(index);
        });
        assert.deepEqual(visits, [[1, undefined], [3, ''], [4, '1']]);
        assert.equal($(i).attr('title'), '4');
        assert.equal($(text).attr('title'), undefined);
        assert.equal($(comment).attr('title'), undefined);
      } finally { $.dispose(); }
    });
  }

  test(`attribute callbacks keep snapshot positions and live values across filter windows (${open.name})`, () => {
    const $ = open('<main><i></i>text<b></b><!--skip--><em></em></main>');
    try {
      const [a, text, b, comment, c] = $('main').contents().get();
      const pattern = [a, text, b, b, comment, c];
      const nodes = Array.from({ length: 4140 }, (_, i) => pattern[i % pattern.length]);
      const selected = $([c, ...nodes]).slice(1);
      const name = 'data-雪';
      $(a).attr(name, 'seed');
      const expected = new Map([[a, 'seed']]);
      const visited = [];
      const result = selected.attr(name, function (index, old) {
        visited.push(index);
        assert.equal(this, nodes[index]);
        assert.equal(old, expected.get(this));
        if (index === 0) {
          selected.splice(0, selected.length, c);
          assert.deepEqual(Object.keys(a.attribs), [name]);
        }
        if (index === 2) {
          assert.equal(a.attribs[name], expected.get(a));
          expected.set(b, 'outer');
          return { toString() {
            $(c).attr(name, () => 'side effect');
            $(b).attr(name, 'inner');
            expected.set(c, 'side effect');
            return 'outer';
          } };
        }
        if (index === 3) {
          expected.delete(b);
          return null;
        }
        const next = index === 5 ? '雪'.repeat(5500) : '🪴' + index;
        expected.set(this, next);
        return next;
      });
      assert.equal(result, selected);
      assert.deepEqual(selected.get(), [c]);
      assert.deepEqual(visited, nodes.flatMap((node, i) => node === text || node === comment ? [] : [i]));
      for (const [node, value] of expected) assert.equal($(node).attr(name), value);
    } finally { $.dispose(); }
  });
}

test('array extraction reads repeated fields in chunks and preserves empty and missing values', () => {
  const trace = instrument(kernel, { queryDetails: true });
  const { load: measured } = createFacade(trace.kernel, decodeInput);
  const source = Array.from({ length: 513 }, (_, i) =>
    '<a' + (i % 3 ? ' title="' + (i % 2 ? '' : '雪' + i) + '"' : '') + '>' +
    (i % 5 ? '\ufeff🪴' + i + '<script>script</script>' : '') + '</a>').join('');
  const fields = {
    text: ['a'], inner: [{ selector: 'a', value: 'innerText' }],
    titles: [{ selector: 'a', value: 'title' }], missing: [{ selector: 'a', value: 'lang' }],
  };
  const $ = measured(source);
  try {
    assert.deepEqual($.extract(fields), cheerio(source).extract(fields));
    const calls = trace.snapshot();
    assert.equal(calls['query:a'].calls, 1);
    const reads = Object.entries(calls).filter(([name]) => name.startsWith('read:'));
    assert.equal(reads.reduce((total, [, row]) => total + row.calls, 0), 12);
  } finally { $.dispose(); }
});

test('large extraction arrays retain URL resolution, booleans and synthesized values', () => {
  const source = '<a href="next">link</a><input type="checkbox" checked><input type="radio">'.repeat(9);
  const options = { baseURI: 'https://example.test/guide/' };
  const fields = {
    urls: [{ selector: 'a', value: 'href' }],
    names: [{ selector: 'a', value: 'name' }],
    checked: [{ selector: 'input', value: 'checked' }],
    values: [{ selector: 'input', value: 'value' }],
  };
  const expected = cheerio(source, options).extract(fields);
  for (const open of [load, loadFast]) {
    const $ = open(source, options);
    try { assert.deepEqual($.extract(fields), expected); }
    finally { $.dispose(); }
  }
});

test('embedded NULs and values beyond the packed byte limit survive extraction and disposal', () => {
  const large = '🪴'.repeat(16385);
  const $ = load('<p></p>'.repeat(514));
  let result;
  try {
    const nodes = $('p');
    nodes.eq(2).text('a\0b').attr('title', '\0');
    nodes.eq(256).text(large).attr('title', large);
    nodes.eq(513).attr('title', '').text('end');
    result = $.extract({ titles: [{ selector: 'p', value: 'title' }], text: ['p'] });
  } finally { $.dispose(); }
  assert.deepEqual(result.titles, ['\0', large, '']);
  const text = new Array(514).fill('');
  text[2] = 'a\0b';
  text[256] = large;
  text[513] = 'end';
  assert.deepEqual(result.text, text);
});

test('a dense sibling union checks element types once and still reads each callback value', () => {
  const trace = instrument(kernel, { queryDetails: true });
  const { load: measured } = createFacade(trace.kernel, decodeInput);
  const $ = measured('<main>' + '<a class="a"></a><a class="b"></a>'.repeat(512) + '</main>');
  try {
    const links = $('.b').add($('.a'));
    trace.reset();
    links.attr('data-order', i => i);
    const calls = trace.snapshot();
    assert.equal(calls['query:*'].calls, 1);
    assert.equal(calls['read:6'], undefined);
    assert.equal(calls['read:1'].calls, 1);
    const step = process.env.GROVEDOM_BACKEND === 'napi' ? 'observe:1' : 'observeAttribute';
    assert.equal(calls[step].calls, 1023);
    assert.equal(links.last().attr('data-order'), '1023');
  } finally { $.dispose(); }
});

for (const xml of [false, true]) for (const execution of ['buffered', 'direct']) {
  const options = { xml, execution }, label = `xml=${xml}, ${execution}`;
  test(`first-node getters preserve order, empty reads and aggregate observations (${label})`, () => {
    const run = factory => {
      const $ = factory('<main><p title="first">A<b>B</b></p><p title="last">C</p></main>', options);
      try {
        const nodes = $('p').get(), selected = $([nodes[1], nodes[0], nodes[1]]);
        selected.attr('data-pending', 'flushed');
        const first = [selected.attr('title'), Object.entries(selected.attr()), selected.html(),
          selected.prop('outerHTML'), selected.prop('tagName')];
        const aggregates = [selected.text(), $.text(selected), selected.toString(),
          $.html(selected.get()), $.xml(selected.get()), $.html(selected.get(), { xml: true })];
        const empty = $('missing');
        selected.attr('title', 'after');
        const emptyReads = [empty.attr('title'), empty.attr(), empty.html(), empty.prop('outerHTML'),
          empty.prop('textContent'), empty.prop('innerText'), empty.text(), $.xml(empty.get())];
        return [first, aggregates, emptyReads, selected.attr('title'),
          $.contains($('main')[0], nodes[0]), $.contains(nodes[0], nodes[1]), $.html()];
      } finally { $.dispose?.(); }
    };
    assert.deepEqual(run(load), run(cheerio));
  });

  test(`raw child arrays retain identity and independent snapshots across edits (${label})`, () => {
    const run = factory => {
      const $ = factory('<main>start<!--gap--><p>one</p><template><b>inside</b></template></main>', options);
      try {
        const main = $('main')[0], first = main.children, alias = main.childNodes;
        assert.deepEqual(first, alias);
        assert.equal(first[0], main.firstChild);
        const retained = first.slice(), paragraph = $('p')[0];
        assert.equal(paragraph.prev, first[1]);
        assert.equal(first[1].previousSibling, first[0]);
        assert.equal(first[1].nextSibling, paragraph);
        $('main').append('<i>later</i>');
        const after = main.children;
        assert.equal(after.length, retained.length + 1);
        for (let i = 0; i < retained.length; i++) assert.equal(after[i], retained[i]);
        $('p').remove();
        assert.equal(paragraph.parent, null);
        assert.equal(paragraph.prev, null);
        assert.equal(paragraph.next, null);
        assert.equal(retained[1].next, retained[3]);
        assert.equal(retained[3].parentNode, main);
        assert(retained.includes(paragraph));
        assert(!main.childNodes.includes(paragraph));
        const describe = node => [node.type, node.name ?? null, node.data ?? null];
        const template = $('template')[0], contents = template.children;
        const templateShape = contents.map(node => [describe(node), (node.children ?? []).map(describe)]);
        return [retained.map(describe), main.children.map(describe), templateShape, $(paragraph).text(), $.html()];
      } finally { $.dispose?.(); }
    };
    assert.deepEqual(run(load), run(cheerio));
    const $ = load('<main><p>retained</p></main>', options), node = $('main')[0];
    // GroveDOM exposes array snapshots; Cheerio exposes its live children array.
    const first = node.children, second = node.childNodes, child = first[0];
    assert.notEqual(first, second);
    first.splice(0, first.length);
    assert.equal(node.children[0], child);
    assert.equal(second[0], child);
    $.dispose();
    assert.throws(() => node.children, { code: 'ERR_GROVEDOM_DISPOSED' });
    assert.throws(() => node.childNodes, { code: 'ERR_GROVEDOM_DISPOSED' });
  });

  test(`scalar text properties and option fallback observe only the first node (${label})`, () => {
    const run = factory => {
      const $ = factory('<main><p>A<b>B</b><script>C</script></p><p>D</p>' +
        '<select><option>first</option><option>second</option></select></main>', options);
      try {
        const paragraphs = $('p'), options = $('option');
        const initial = [paragraphs.prop('textContent'), paragraphs.prop('innerText'), options.attr('value')];
        paragraphs.text('changed');
        const changed = paragraphs.prop('textContent');
        options.text('new value');
        return [initial, changed, options.attr('value'), paragraphs.text(), options.text(), $.html()];
      } finally { $.dispose?.(); }
    };
    assert.deepEqual(run(load), run(cheerio));
  });

  test(`nested wrapping preserves callbacks, first-child descent and retained handles (${label})`, () => {
    const run = factory => {
      const $ = factory('<main><p id="a">A</p><p id="b">B</p></main>', options);
      try {
        const original = $('p').get(), events = [];
        $('p').wrap(function (i, node) {
          events.push(['wrap', i, this === original[i], node === this, $(this).text()]);
          if (!i) $('#b').attr('data-side', 'seen');
          return '<section><div>before<em><strong></strong><i></i></em><aside></aside></div></section>';
        });
        $('p').wrapInner(function (i) {
          events.push(['inner', i, this === original[i], $(this).attr('data-side') ?? null]);
          return '<span><b></b><i></i></span>';
        });
        assert.deepEqual($('p').get(), original);
        return [events, $.html()];
      } finally { $.dispose?.(); }
    };
    assert.deepEqual(run(load), run(cheerio));
  });
}

test('first-node getter operands stay bounded as selections grow', () => {
  const observed = Object.fromEntries(Object.getOwnPropertyNames(kernel).map(key => [key, kernel[key]]));
  const reads = [];
  for (const name of ['read', 'observe']) observed[name] = (...args) => {
    reads.push({ operation: args[1], count: typeof args[2] === 'number' ? 1 : args[2].length });
    return kernel[name](...args);
  };
  const { load: measured } = createFacade(observed, decodeInput);
  for (const size of [1, 128]) {
    const $ = measured('<main>' + '<p title="first">text</p>'.repeat(size) + '</main>');
    try {
      const selection = $('p');
      reads.length = 0;
      assert.equal(selection.attr('title'), 'first');
      assert.deepEqual(selection.attr(), { title: 'first' });
      assert.equal(selection.html(), 'text');
      assert.equal(selection.prop('outerHTML'), '<p title="first">text</p>');
      assert.equal(selection.prop('tagName'), 'P');
      selection.attr('data-pending', 'flushed');
      assert.equal(selection.attr('data-pending'), 'flushed');
      assert(reads.length > 0);
      assert(reads.every(row => row.count === 1));
      reads.length = 0;
      assert.equal(selection.text(), 'text'.repeat(size));
      assert.equal(reads.at(-1).count, size);
    } finally { $.dispose(); }
  }
});
