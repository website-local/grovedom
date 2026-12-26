import test from 'node:test';
import assert from 'node:assert/strict';
import { load, loadFast } from '../diagnostics/index.js';
import { load as cheerio } from 'cheerio';

for (const open of [load, loadFast]) {
  test(`${open.name} keeps tree order across overlapping chains and partially detached unions`, () => {
    const $ = open('<main>' + '<div>'.repeat(64) + '<p>end</p>' + '</div>'.repeat(64) +
      '</main><aside><b></b></aside>');
    try {
      const ancestors = $('div').get();
      const leaf = $('p').get(0);
      const expected = $(leaf).parents().get();
      const actual = $([ancestors[20], leaf, ancestors[56], leaf]).parents();
      assert.equal(actual.length, expected.length);
      expected.forEach((node, i) => assert.equal(actual.get(i), node));

      const aside = $('aside').remove();
      const child = aside.find('b').get(0);
      const merge = () => $(leaf).add([child, ...ancestors.slice().reverse(), aside.get(0)]);
      // A walk down the first root can see all but two results. The sort
      // must still group those two by root and put their parent first.
      const detached = merge();
      const ordered = [...ancestors, leaf, aside.get(0), child];
      assert.equal(detached.length, ordered.length);
      ordered.forEach((node, i) => assert.equal(detached.get(i), node));
      $('main').prepend(aside);
      const reattached = merge();
      assert.equal(reattached.length, ordered.length);
      [aside.get(0), child, ...ancestors, leaf].forEach((node, i) => assert.equal(reattached.get(i), node));
    } finally { $.dispose(); }
  });

  test(`${open.name} orders dense sibling unions and preserves partial scans on fallback`, () => {
    const $ = open('<main>' + '<i></i> '.repeat(200) + '</main><aside><b></b></aside>');
    try {
      const children = $('main').contents().get();
      const items = $('i').get(), other = $('b').get(0);
      const sparse = items.filter((_, index) => index % 10 === 0);
      const reversed = items.slice(0, 80).reverse();
      const sameNodes = (actual, expected) => {
        assert.equal(actual.length, expected.length);
        expected.forEach((node, i) => assert.equal(actual.get(i), node));
      };
      sameNodes($(reversed).add(reversed), items.slice(0, 80));
      sameNodes($(sparse.slice().reverse()).add(sparse), sparse);
      const middle = children.slice(180, 220);
      sameNodes($(middle[20]).add(middle.slice().reverse()), middle);
      sameNodes($(middle[20]).add([...middle, children[250]]), [...middle, children[250]]);
      sameNodes($(children.at(-1)).add(children.slice(-40)), children.slice(-40));
      sameNodes($(children.slice(0, 33).reverse()).add(children[0]), children.slice(0, 33));
      sameNodes($(reversed).add(items[199]), [...items.slice(0, 80), items[199]]);
      sameNodes($(reversed).add([other, items[80]]), [...items.slice(0, 81), other]);
      $(items[10]).remove();
      sameNodes($(reversed).add(items[80]), [...items.slice(0, 10), ...items.slice(11, 81), items[10]]);
      $('main').prepend(items[10]);
      sameNodes($(reversed).add(items[80]), [items[10], ...items.slice(0, 10), ...items.slice(11, 81)]);
    } finally { $.dispose(); }
  });
}

for (const xml of [false, true]) {
  for (const execution of ['buffered', 'direct']) {
    test(`multi-root queries preserve caller order through duplicates, edits and sorts, xml=${xml}, ${execution}`, () => {
      const trace = loader => {
        const $ = loader('<main>' + Array.from({ length: 320 }, (_, i) =>
          `<section id="s${i}"><div><b id="b${i}">value</b></div></section>`).join('') + '</main>', { xml, execution });
        try {
          const roots = $('section').get(), records = [];
          const output = selection => selection.get().map(node => $(node).attr('id'));
          const lists = [roots, [...roots].reverse(), [roots[5], roots[1], roots[8], roots[5]],
            roots.filter((_, i) => i % 3 === 0), [roots[7], $('main')[0], roots[1]]];
          for (const list of lists) for (const selector of ['b', 'div > b', 'section b', ':is(section) b', ':not(main b)', 'div:has(> b) b'])
            records.push(output($(list).find(selector)));

          // Reuse roots in a different order after detached-tree sorting has
          // borrowed the same native scratch field. Existing handles stay live.
          $(roots[0]).remove();
          $(roots[2]).remove();
          records.push(output($(roots[2]).add(roots[0]).add(roots[1])));
          records.push(output($([roots[2], roots[0], roots[1], roots[2]]).find('div > b')));
          $(roots[4]).append(roots[6]);
          records.push(output($([roots[6], roots[4], roots[5], roots[4]]).find('b')));
          records.push(output($([roots[4], roots[6]]).find(':is(section) b')));
          records.push(output($([roots[5], roots[3]]).find('main b')));

          // A later template switches the document to its fragment-aware path.
          $('main').append('<template><i id="inside">template</i></template>');
          records.push(output($([roots[8], roots[3], roots[8]]).find('b')));
          records.push(output($('main').find('template')));
          return records;
        } finally { $.dispose?.(); }
      };
      assert.deepEqual(trace(load), trace(cheerio));
    });
  }
}
