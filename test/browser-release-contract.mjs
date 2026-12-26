import assert from 'node:assert/strict';
import { reviewCases } from './review-contract.mjs';
import { selectionModeCases } from './selection-mode-contract.mjs';

export function checkBrowserRelease(api) {
  for (const execution of ['buffered', 'direct']) for (const item of reviewCases)
    item.run(api, execution);
  for (const execution of ['buffered', 'direct']) for (const item of selectionModeCases)
    item.run(api, execution);
  // Exercise the release corrections through the actual portable facade, including
  // its encodeInto/finalizer fallbacks. JSON comparisons cross the VM realm boundary.
  for (const execution of ['buffered', 'direct']) for (const xml of [false, true]) {
    const $ = api.load('<main>text<p id="item:first" title="a">A</p><p title="b">B</p></main>', { xml, execution }, false);
    try {
      const roots = $('main'), selected = $('p'), events = [];
      assert.equal(roots.find(selected).end(), roots);
      assert.equal($('#item\\:first:first')[0], selected[0]);
      assert.throws(() => $('main, p:first'), { code: 'ERR_GROVEDOM_UNSUPPORTED' });
      roots.contents().prop('title', function (i, old) { events.push([i, old]); return undefined; });
      assert.deepEqual(events, [[1, 'a'], [2, 'b']]);
      assert.equal(selected.last().attr('title'), 'undefined');
      const first = selected.get(0);
      $([first, first]).attr('data-雪', (i, old) => {
        assert.equal(old, i ? '\ufeff🪴' : undefined);
        return i ? null : '\ufeff🪴';
      });
      assert.equal(selected.first().attr('data-雪'), undefined);
      events.length = 0;
      selected.css({ color(i) { events.push(i); return 'red'; }, display(i) { events.push(i); return 'block'; } });
      assert.deepEqual(events, [0, 1, 0, 1]);
      assert.equal(selected.last().attr('style'), 'color: red; display: block;');
      const extracted = $.extract({ values: [{ selector: 'p', value: node => [$(node).text(), [1], null] }] });
      assert.equal(JSON.stringify(extracted), JSON.stringify({ values: ['A', [1], null, 'B', [1], null] }));
      const repeated = $([selected[0], selected[0], selected[1]]);
      const filtered = repeated.not(index => index === 0);
      assert.equal(filtered.length, 2);
      assert.equal(filtered[0], selected[0]);
      assert.equal(filtered[1], selected[1]);
      assert.equal(filtered.end(), repeated);
      let reads = 0;
      const values = $.extract({ items: [{
        selector: 'p', get value() { reads++; return node => $(node).text(); },
      }] });
      assert.equal(JSON.stringify(values), JSON.stringify({ items: ['A', 'B'] }));
      assert.equal(reads, 1);
      $.extract({ missing: { selector: 'missing', get value() { reads++; return 'textContent'; } } });
      assert.equal(reads, 2);
      const replacement = $('<i>new</i>'), text = roots.contents()[0];
      selected.replaceWith(replacement);
      assert.equal(roots.children().length, 1);
      assert.equal(roots.children()[0], replacement[0]);
      assert.equal(replacement[0].prev, text);
      assert.equal(text.next, replacement[0]);
      assert.equal(replacement.prop('previousSibling'), text);
      assert.equal(replacement.prop('firstChild'), replacement[0].firstChild);
      assert.throws(() => replacement.prop('parent', null), { code: 'ERR_GROVEDOM_UNSUPPORTED' });
      const form = $('<form><input name="upper" type="FILE" value="kept"/>' +
        '<input name="lower" type="file" value="omitted"/></form>');
      assert.equal(JSON.stringify(form.serializeArray()), JSON.stringify(xml ? [{ name: 'upper', value: 'kept' }] : []));
      if (!xml) {
        roots.append('<section id="outer"><template id="t"><div><section id="inner">' +
          '<b id="inside"></b></section></div></template><b id="after"></b></section>');
        const outer = $('#outer')[0], inner = $('#inner')[0];
        assert.equal(JSON.stringify($([outer, inner]).find('b').get().map(node => node.attribs.id)),
          JSON.stringify(['inside', 'after']));
        assert.equal(inner.parent.parent.parent, $('#t')[0]);
      }
      roots.append('<section id="list"><div><p data-\u00a0="old">nested</p></div>' +
        '<p data-a\u2003b="old">child</p></section>');
      const list = $('#list'), retained = list.find('> p, div p'), handles = retained.get();
      for (const selector of ['> p, div p', 'div p, > p']) {
        const found = list.find(selector);
        assert.equal(found.length, 2);
        assert.equal(found[0], handles[0]);
        assert.equal(found[1], handles[1]);
        assert.equal(found.end(), list);
      }
      retained.prop('attribs', { title: 'new' });
      retained.first().prop('attribs', handles[0].attribs);
      for (const handle of handles)
        assert.equal(JSON.stringify({ ...handle.attribs }), JSON.stringify({ title: 'new' }));
      retained.attr('pending', 'kept');
      assert.throws(() => $(':is('.repeat(513) + 'p' + ')'.repeat(513) + '['),
        { code: 'ERR_GROVEDOM_UNSUPPORTED' });
      assert.equal(list.find('p[title="new"][pending="kept"]').length, 2);
      assert.equal(retained[0], handles[0]);
    } finally { $.dispose(); }
  }
  for (const loader of [api.load, api.loadFast]) {
    for (const execution of ['buffered', 'direct']) for (const xml of [false, true]) {
      const $ = loader('<main><p>A</p><p>B</p></main>', { xml, execution }, false);
      try {
        const selected = $('p'), nodes = selected.get(), observed = [], events = [];
        selected.css({
          color: 'red; width: 4px',
          get height() { observed.push(selected.first().css('width')); return '2px'; },
          width(index, old) { events.push([index, old]); return '5px'; },
        });
        assert.deepEqual(observed, ['4px', '5px']);
        assert.deepEqual(events, [[2, '4px'], [2, '4px']]);
        assert.equal(selected.last().attr('style'), 'color: red; width: 5px; height: 2px;');
        assert.equal(selected.wrap('<section><i>discarded</i><b>tail</b></section>'), selected);
        assert.equal($('section').length, 2);
        assert.equal($('section b').text(), 'tailtail');
        assert.equal(selected.get(0), nodes[0]);
        assert.equal(selected.get(1), nodes[1]);
        assert.equal(selected.first().parent().prop('tagName'), 'I');
        const before = $.html();
        selected.wrap(' <aside></aside>');
        assert.equal($.html(), before);
      } finally { $.dispose(); }
    }
  }
  console.log('Portable release contracts passed in HTML/XML and buffered/direct modes.');
}
