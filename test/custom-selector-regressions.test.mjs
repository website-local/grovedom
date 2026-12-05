import test from 'node:test';
import assert from 'node:assert/strict';
import { load, loadFast } from '../diagnostics/index.js';
import { load as cheerio } from 'cheerio';

const ids = ($, selection) => selection.map((_, node) => $(node).attr('id')).get();
for (const [mode, loader] of Object.entries({ load, loadFast })) {
  for (const xml of [false, true]) {
    test(`expensive predicates retain relative, nested and foreign-name semantics (${mode}, xml=${xml})`, () => {
      const trace = create => {
        const $ = create('<main><article id="one"><span>needle</span></article><aside><span>needle</span></aside><article id="two"><b></b></article><template><article id="inner"><span>needle</span></article></template><svg><linearGradient id="gradient"><text>needle</text></linearGradient></svg></main>', { xml });
        try {
          return ['article:contains(needle)', 'article:has(span)', 'article:has(> span)', 'article:has(+ aside)',
            'article:has(:is(span, b))', 'article:not(:has(.missing))', 'linearGradient:contains(needle)',
            'lineargradient:contains(needle)'].map(selector => [ids($, $(selector)), ids($, $('*').filter(selector))]);
        } finally { $.dispose?.(); }
      };
      assert.deepEqual(trace(loader), trace(cheerio));
    });

    test(`tag rejection preserves errors in other predicates (${mode}, xml=${xml})`, () => {
      const $ = loader('<aside><span>needle</span></aside>', { xml });
      try {
        const nested = ':is('.repeat(64) + '*' + ')'.repeat(64);
        for (const suffix of [':contains(needle)', ':has(span)']) {
          assert.throws(() => $('article' + nested + suffix), { code: 'ERR_GROVEDOM_UNSUPPORTED' });
          assert.equal($('span').text(), 'needle');
        }
      } finally { $.dispose(); }
    });

    test(`nth-of counts remain query-local across order, duplicates and mutations (${mode}, xml=${xml})`, () => {
      const $ = loader('<main>' + Array.from({ length: 36 }, (_, i) => `<p id="p${i}" class="${i % 3 ? 'other' : 'target'}">${i}</p><!--gap-->`).join('') + '</main>', { xml });
      try {
        const observe = () => {
          const children = $('main').children(), targets = children.filter('.target').toArray();
          const expected = targets.filter((_, i) => (i + 1) % 3 === 0).filter(node => $(node).is(':contains(1)'));
          const selector = 'p:contains(1):nth-child(3n of .target)';
          assert.deepEqual(ids($, $(selector)), ids($, $(expected)));
          const shuffled = [30, 0, 12, 12, 3, 24].map(index => children.get(index));
          assert.deepEqual(ids($, $(shuffled).filter(selector)), ids($, $(shuffled.filter(node => expected.includes(node)))));
          assert.deepEqual(ids($, $('main').find(selector)), ids($, $(expected)));
          const reverse = targets.filter((_, i) => (targets.length - i) % 3 === 0).filter(node => $(node).is(':contains(1)'));
          assert.deepEqual(ids($, $('p:contains(1):nth-last-child(3n of .target)')), ids($, $(reverse)));
        };
        observe();
        $('#p0').removeClass('target');
        $('#p1').addClass('target');
        observe();
        $('main').prepend($('#p33'));
        observe();
        $('#p9').remove();
        for (let i = 0; i < 40; i++) $('.absent-' + i + ':contains(x)');
        observe();
      } finally { $.dispose(); }
    });

    test(`nth-of matching separates parents, selector lists and relative contexts (${mode}, xml=${xml})`, () => {
      const $ = loader('<main><section id="a"><p id="a1" class="x">x</p><p id="a2">x</p><p id="a3" class="x">x</p></section>' +
        '<section id="b"><p id="b1" class="x">x</p><p id="b2" class="x">x</p><p id="b3">x</p></section></main>', { xml });
      try {
        const x = 'p:contains(x):nth-child(2 of .x)', all = 'p:contains(x):nth-child(2 of p)';
        assert.deepEqual(ids($, $(x)), ['a3', 'b2']);
        assert.deepEqual(ids($, $(x + ', ' + all)), ['a2', 'a3', 'b2']);
        const reordered = ['b2', 'a3', 'a1', 'b2', 'a2'].map(id => $('#' + id).get(0));
        assert.deepEqual(ids($, $(reordered).filter(x)), ['b2', 'a3', 'b2']);
        assert.deepEqual(ids($, $('section:has(> p:nth-child(2 of .x))')), ['a', 'b']);
        assert.deepEqual(ids($, $('p:contains(x):nth-child(2 of :is(.x))')), ['a3', 'b2']);
        assert.deepEqual(ids($, $('p:contains(x):nth-last-child(2 of .x)')), ['a1', 'b1']);
      } finally { $.dispose(); }
    });
  }
}
