import test from 'node:test';
import assert from 'node:assert/strict';
import { load as cheerio } from 'cheerio';
import { load, loadFast } from '../diagnostics/index.js';

test('splice preserves array bounds, coercion order and snapshots in both selection modes', () => {
  for (const open of [load, loadFast]) {
    const $ = open('<i>A</i><i>B</i><i>C</i><i>D</i>');
    try {
      const nodes = $('i').get(), [a, b, c, d] = nodes;
      for (const args of [[], [undefined], [1], [1, undefined], [-2.9, 1.5, a, a],
        [-Infinity, 2], [Infinity, 5, b], [NaN, -1, d], [2, Infinity], [2 ** 32, 1]]) {
        const list = $(nodes), snapshot = list.slice(), expected = nodes.slice();
        assert.deepEqual(list.splice(...args), expected.splice(...args));
        assert.deepEqual(list.get(), expected);
        assert.deepEqual(snapshot.get(), nodes);
      }
      const list = $(nodes), events = [];
      const start = { valueOf() { events.push('start'); list.splice(0, 2); return 1; } };
      const count = { valueOf() { events.push('count'); return 2; } };
      assert.throws(() => list.splice(start, count, {}), /Expected nodes/);
      assert.deepEqual(events, []);
      assert.deepEqual(list.splice(start, count, a), [b, c]);
      assert.deepEqual(events, ['start', 'count']);
      assert.deepEqual(list.get(), [a, a, d]);
      assert.throws(() => list.splice(1n), TypeError);
      assert.throws(() => list.splice(0, Symbol()), TypeError);
      assert.deepEqual(list.get(), [a, a, d]);
    } finally { $.dispose(); }
  }
});

test('splice creates own array entries even with inherited numeric properties', () => {
  for (const open of [load, loadFast]) {
    const $ = open('<i>A</i><i>B</i><i>C</i>');
    try {
      const list = $('i'), [a, b, c] = list.get();
      const prior = Object.getOwnPropertyDescriptor(Array.prototype, '1');
      let removed, setters = 0;
      try {
        Object.defineProperty(Array.prototype, '1', { configurable: true, set() { setters++; } });
        removed = list.splice(0, 2);
      } finally {
        if (prior) Object.defineProperty(Array.prototype, '1', prior);
        else delete Array.prototype[1];
      }
      assert.equal(setters, 0);
      assert.deepEqual(removed, [a, b]);
      assert.deepEqual(list.get(), [c]);
    } finally { $.dispose(); }
  }
});

test('splice does not call typed-array species hooks after validating the owner', () => {
  for (const open of [load, loadFast]) {
    for (const [start, count] of [[0, 1], [0, 3], [1, 2], [3, 1]]) {
      const $ = open('<i>A</i><i>B</i><i>C</i><i>D</i>');
      try {
        const list = $('i'), expected = list.get();
        const prior = Object.getOwnPropertyDescriptor(Uint32Array, Symbol.species);
        const index = { valueOf() {
          Object.defineProperty(Uint32Array, Symbol.species, {
            configurable: true, get() { $.dispose(); return Uint32Array; },
          });
          return start;
        } };
        let removed;
        try { removed = list.splice(index, count); }
        finally {
          if (prior) Object.defineProperty(Uint32Array, Symbol.species, prior);
          else delete Uint32Array[Symbol.species];
        }
        assert.deepEqual(removed, expected.splice(start, count));
        assert.deepEqual(list.get(), expected);
      } finally { $.dispose(); }
    }
  }
});

test('draining a selection in batches keeps earlier views intact and releases oversized storage', () => {
  const $ = load('<i></i>'.repeat(256));
  try {
    const list = $('i'), nodes = list.get(), middle = list.slice(120, 136);
    for (let i = 0; i < 15; i++) {
      assert.deepEqual(list.splice(0, 8), nodes.slice(i * 8, i * 8 + 8));
      assert.deepEqual(list.splice(-8), nodes.slice(248 - i * 8, 256 - i * 8));
    }
    assert.deepEqual(list.get(), nodes.slice(120, 136));
    assert(list._state.ids.buffer.byteLength <= 2 * list._state.ids.byteLength);
    list[0] = nodes[0];
    assert.deepEqual(middle.get(), nodes.slice(120, 136));
  } finally { $.dispose(); }
});

test('fast eq retains its member across edits and reads the replacement after splice or merge', () => {
  const $ = loadFast('<main><i title="a"></i><i title="b"></i><option>label</option><input type="checkbox"></main>');
  const rows = $('i'), a = rows.get(0), b = rows.get(1), picked = rows.eq(-1);
  try {
    rows.splice(1, 1, a);
    assert.equal(picked.attr('title'), 'b');
    $(b).attr('title', 'live').remove();
    assert.equal(picked.attr('title'), 'live');
    assert.equal(picked.end(), rows);
    assert.deepEqual(picked.splice(0, 1, a), [b]);
    assert.equal(picked.attr('title'), 'a');
    assert.deepEqual(picked.splice(0, 1), [a]);
    assert.equal(picked.attr('title'), undefined);
    $.merge(picked, [b, a]);
    assert.equal(picked.attr('title'), 'live');
    assert.deepEqual(picked.get(), [b, a]);
    assert.equal($('option').first().attr('value'), 'label');
    assert.equal($('input').first().attr('value'), 'on');
    assert.equal(rows.eq(99).attr('value'), undefined);
  } finally { $.dispose(); }
  assert.throws(() => picked.attr('title'), {code: 'ERR_GROVEDOM_DISPOSED'});
});

test('fast eq ignores inherited read-only record fields during capture and replacement', () => {
  const $ = loadFast('<i title="a"></i><i title="b"></i>');
  try {
    const items = $('i'), first = items.get(0);
    for (const key of ['list', 'state', 'previous']) {
      const prior = Object.getOwnPropertyDescriptor(Object.prototype, key);
      let captured, replaced, parent;
      try {
        Object.defineProperty(Object.prototype, key, { value: null, writable: false, configurable: true });
        const last = items.last();
        captured = last.attr('title');
        parent = last.end();
        last.splice(0, 1, first);
        replaced = last.attr('title');
      } finally {
        if (prior) Object.defineProperty(Object.prototype, key, prior);
        else delete Object.prototype[key];
      }
      assert.deepEqual([captured, replaced], ['b', 'a']);
      assert.equal(parent, items);
    }
  } finally { $.dispose(); }
});

for (const open of [load, loadFast]) {
  test(`${open.name} keeps node attributes and text edits independent of inherited cache values`, () => {
    const $ = open('<i title="own">before</i>');
    const element = $('i').get(0), text = element.firstChild;
    const attribs = Object.getOwnPropertyDescriptor(Object.prototype, 'attribs');
    const dataType = Object.getOwnPropertyDescriptor(Object.prototype, 'dataType');
    try {
      Object.defineProperties(Object.prototype, {
        attribs: { value: { title: 'inherited' }, configurable: true },
        dataType: { value: 1, configurable: true },
      });
      text.data = 'after';
      assert.equal(element.attribs.title, 'own');
      assert.equal($('i').text(), 'after');
    } finally {
      if (attribs) Object.defineProperty(Object.prototype, 'attribs', attribs);
      else delete Object.prototype.attribs;
      if (dataType) Object.defineProperty(Object.prototype, 'dataType', dataType);
      else delete Object.prototype.dataType;
      $.dispose();
    }
  });

  test(`${open.name} whole-class toggles ignore inherited saved classes`, () => {
    const $ = open('<i></i><b class="original"></b>');
    const previous = Object.getOwnPropertyDescriptor(Object.prototype, 'savedClass');
    try {
      Object.defineProperty(Object.prototype, 'savedClass', {
        value: 'unrelated', configurable: true, writable: false,
      });
      const empty = $('i'), named = $('b');
      assert.equal(empty.toggleClass().attr('class'), '');
      assert.equal(named.toggleClass(false).attr('class'), '');
      assert.equal(empty.toggleClass(() => true).attr('class'), '');
      assert.equal(named.toggleClass(() => true).attr('class'), 'original');
      assert.equal(named.toggleClass(() => false).toggleClass(true).attr('class'), 'original');
    } finally {
      if (previous) Object.defineProperty(Object.prototype, 'savedClass', previous);
      else delete Object.prototype.savedClass;
      $.dispose();
    }
  });

  test(`${open.name} does not consult or clear an inherited selector cache`, () => {
    const previous = Object.getOwnPropertyDescriptor(Object.prototype, 'selectorAliases');
    const inherited = new Map([['i:contains(A)', 'b']]);
    try {
      Object.defineProperty(Object.prototype, 'selectorAliases', { value: inherited, configurable: true });
      const $ = open('<i>A</i><b>B</b>');
      let selected;
      try { selected = $('i:contains(A)').text(); }
      finally { $.dispose(); }
      assert.equal(selected, 'A');
      assert.equal(inherited.get('i:contains(A)'), 'b');
    } finally {
      if (previous) Object.defineProperty(Object.prototype, 'selectorAliases', previous);
      else delete Object.prototype.selectorAliases;
    }
  });
}

test('attribute reads on ordinary selections ignore inherited IDs', () => {
  for (const loader of [load, loadFast]) {
    const $ = loader('<i title="a"></i><i title="b"></i>');
    const items = $('i'), last = items.last(), prior = Object.getOwnPropertyDescriptor(Object.prototype, 'id');
    try {
      Object.defineProperty(Object.prototype, 'id', { value: 1, configurable: true, writable: true });
      assert.equal(items.attr('title'), 'a');
      assert.equal(last.attr('title'), 'b');
    } finally {
      if (prior) Object.defineProperty(Object.prototype, 'id', prior);
      else delete Object.prototype.id;
      $.dispose();
    }
  }
});

for (const [mode, loader] of [['compatible', load], ['fast', loadFast]]) {
  for (const execution of ['buffered', 'direct']) {
    const label = `${mode}, ${execution}`;

    for (const xml of [false, true]) {
      test(`simple scalar compounds preserve matching and mutation semantics (${label}, xml=${xml})`, () => {
        const source = '<main><p id="a" class="on extra" data-x=""></p><p id="b" class="off"></p><Item id="c" class="on" data-x="yes"/></main>';
        const $ = loader(source, { execution, xml }), expected = cheerio(source, { xml });
        const selectors = ['*', 'p', '.on', '#a', '[data-x]', 'p.on[data-x]', '*#a.extra',
          '[data-x].on', 'Item.on', 'item.on', '.missing', '[missing]', 'p:first', 'p:last',
          'p, Item', ':is(.on,.off)', '[data-x="yes"]', '.o\\6e', ':not(.on)'];
        const compare = () => {
          for (const list of ['main > *', '#a', '#b', '#c', '.missing']) {
            for (const selector of selectors) {
              assert.equal($(list).is(selector), expected(list).is(selector), `${list}: ${selector}`);
            }
          }
        };
        try {
          compare();
          for (const open of [$, expected]) open('#b').attr('class', 'on').attr('data-x', 'new');
          compare();
          for (const open of [$, expected]) open('#a').removeAttr('class data-x');
          compare();
        } finally { $.dispose(); }
      });

      test(`direct has keeps find semantics, duplicate roots and chain history (${label}, xml=${xml})`, () => {
        const $ = loader('<main><section id="a"><b>A</b></section><section id="b"></section>' +
          '<template><section id="c"><b>C</b></section></template></main>', { execution, xml });
        try {
          const roots = $('section').get(), list = $([roots[0], ...roots.slice().reverse(), roots[0]]);
          for (const selector of ['', 'b', '> b', ':scope > b', 'b:first', ':contains(A)', 'b, i', '[missing]']) {
            const expected = list.filter(function () { return $(this).find(selector).length > 0; });
            const actual = list.has(selector);
            assert.deepEqual(actual.get().map(n => n.attribs.id), expected.get().map(n => n.attribs.id), selector);
            assert.ok(actual.end() === list);
          }
          assert.equal($('.absent').has('[').length, 0);
          assert.throws(() => list.has('['), { code: 'ERR_GROVEDOM_SELECTOR' });
        } finally { $.dispose(); }
      });
    }

    test(`select values observe sparse lists and coercion before resolving options (${label})`, () => {
      const options = Array.from({ length: 80 }, (_, i) => `<option id="o${i}"${i % 9 ? ` value="v${i}"` : ''}>${i}</option>`).join('');
      const source = `<select id="a" multiple>${options}</select><select id="b" multiple>${options.replaceAll('id="o', 'id="b')}</select>`;
      const run = $ => {
        const list = $('#a'), values = new Array(64), events = [];
        values[0] = { toString() {
          events.push('convert');
          list.splice(0, 1, $('#b').get(0));
          $('#b').append('<option id="late" value="late">later</option>');
          return 'late';
        } };
        Object.defineProperty(values, 2, { get() { events.push('get2'); return 'v2'; } });
        values[63] = 'v79';
        const returned = list.val(values);
        assert.ok(returned === list);
        return { events, selected: $('option[selected]').get().map(n => n.attribs.id) };
      };
      const $ = loader(source, { execution });
      // GroveDOM preserves sparse undefined membership; Cheerio instead builds
      // a selector per value. Keep the existing GroveDOM contract explicit.
      try { assert.deepEqual(run($), { events: ['convert', 'get2'],
        selected: ['b0', 'b2', 'b9', 'b18', 'b27', 'b36', 'b45', 'b54', 'b63', 'b72', 'b79', 'late'] }); }
      finally { $.dispose(); }
    });

    test(`select value loops retain object, callback and small-list behavior (${label})`, () => {
      const source = '<select><option value="a" selected>A</option><option value="b">B</option></select>' +
        '<select multiple><option value="a">A</option><option value="b">B</option></select><textarea>old</textarea>';
      const run = $ => {
        $('select').first().val(['b']);
        $('select').last().val(['a', 'b', 'a']);
        $('select').val(function (i, value) { return i ? ['b'] : value; });
        $('textarea').val({ toString() { return 'new'; } });
        return { selected: $('option').get().map(n => n.attribs.selected !== undefined), text: $('textarea').text() };
      };
      const $ = loader(source, { execution });
      // Value callbacks are a supported convenience extension.
      try { assert.deepEqual(run($), { selected: [true, false, false, true], text: 'new' }); }
      finally { $.dispose(); }
    });

    test(`array extraction preserves descriptors, flattening, callbacks and nested values (${label})`, () => {
      const source = '<main><article id="a"><a href="one">A<b>bold</b></a></article>' +
        '<article id="b"><a href="two">B</a></article></main>';
      const run = $ => {
        const events = [], inherited = { inherited: ['article'] };
        const map = Object.assign(Object.create(inherited), {
          title: { selector: 'main', value: 'textContent' },
          links: [{ get selector() { events.push('selector'); return 'a'; },
            get value() { events.push('value'); return 'href'; } }],
          nested: [{ selector: 'article', value: { text: 'a', inner: { selector: 'a', value: 'innerHTML' } } }],
          callbacks: [{ selector: 'article', value(node, key, result) {
            events.push([node.attribs.id, key, result.title]);
            $(node).remove();
            return node.attribs.id === 'a' ? [null, undefined, false, 'A'] : 'B';
          } }],
          empty: ['article'],
        });
        return { output: $.extract(map), events };
      };
      const $ = loader(source, { execution, baseURI: 'https://example.test/base/' });
      try { assert.deepEqual(run($), run(cheerio(source, { baseURI: 'https://example.test/base/' }))); }
      finally { $.dispose(); }
    });

    test(`repeated extraction sees changed attributes, edits and replacement roots (${label})`, () => {
      const $ = loader('<main><section><a href="a">A</a><a>B</a></section><section><a href="c">C</a></section></main>', { execution });
      try {
        const roots = $('section'), selector = 'a[href]';
        const result = roots.extract({
          initial: [selector],
          get added() {
            $('a').eq(1).attr('href', 'b');
            return [selector];
          },
          visits: [{ selector, value(node) {
            const text = $(node).text();
            if (text === 'A') $(node).remove();
            return text;
          } }],
          after: [selector],
          last: [{ get selector() { roots.splice(0, 1); return selector; }, value: 'href' }],
          first: selector,
          beforeClass: ['a.marked'],
          get afterClass() { roots.find('a').addClass('marked'); return ['a.marked']; },
        });
        assert.deepEqual(result, {
          initial: ['A', 'C'], added: ['A', 'B', 'C'], visits: ['A', 'B', 'C'],
          after: ['B', 'C'], last: ['c'], first: 'C', beforeClass: [], afterClass: ['C'],
        });
        assert.throws(() => roots.extract({
          first: selector,
          get second() { $.dispose(); return selector; },
        }), { code: 'ERR_GROVEDOM_DISPOSED' });
      } finally { $.dispose(); }
    });

    test(`extraction rechecks disposal between callbacks and preserves a final callback result (${label})`, () => {
      for (const count of [1, 2]) {
        const $ = loader('<p>one</p>'.repeat(count), { execution });
        let calls = 0;
        try {
          const run = () => $.extract({ values: [{ selector: 'p', value() { calls++; $.dispose(); return 'kept'; } }] });
          if (count === 1) assert.deepEqual(run(), { values: ['kept'] });
          else assert.throws(run, { code: 'ERR_GROVEDOM_DISPOSED' });
          assert.equal(calls, 1);
        } finally { $.dispose(); }
      }
    });

    test(`closest preserves first occurrence order across large distinct and duplicate results (${label})`, () => {
      const $ = loader('<main>' + Array.from({ length: 96 }, (_, i) => `<section id="s${i}"><b></b><i></i></section>`).join('') + '</main>', { execution });
      try {
        const nodes = $('b,i').get().reverse(), list = $([...nodes, ...nodes]);
        const result = list.closest('section');
        assert.deepEqual(result.get().map(n => n.attribs.id), Array.from({ length: 96 }, (_, i) => `s${95 - i}`));
        assert.ok(result.end() === list);
        assert.equal(list.closest('section', $('section').last().get(0)).length, 95);
      } finally { $.dispose(); }
    });

    test(`large class removal preserves duplicate tokens, per-node getters and unchanged spelling (${label})`, () => {
      const tokens = Array.from({ length: 64 }, (_, i) => `c${i}`), requested = tokens.slice(0, 40);
      const source = `<p class="  ${tokens.concat(tokens.slice(0, 4)).join('  ')}  "></p>`.repeat(2);
      const run = $ => {
        const list = $('p'), events = [];
        const missing = requested.map(x => `missing-${x}`).join(' ');
        list.removeClass(missing);
        const unchanged = list.first().attr('class');
        const value = requested.slice();
        Object.defineProperty(value, 0, { get() { events.push('read'); return events.length === 1 ? 'c60' : 'c61'; } });
        list.removeClass(value);
        list.removeClass(tokens.slice(40).join(' '));
        return { unchanged, events, classes: list.get().map(n => n.attribs.class) };
      };
      const $ = loader(source, { execution });
      // Array class inputs extend Cheerio's string/callback API.
      try { assert.deepEqual(run($), { unchanged: '  ' + tokens.concat(tokens.slice(0, 4)).join('  ') + '  ',
        events: ['read', 'read'], classes: ['c0 c0', 'c0 c0'] }); }
      finally { $.dispose(); }
    });

    test(`large callback filters keep snapshots and duplicate visits across selection edits (${label})`, () => {
      const $ = loader('<p id="a"></p><p id="b"></p><p id="c"></p>', { execution });
      try {
        const [a, b, c] = $('p').get(), list = $(Array.from({ length: 128 }, (_, i) => i % 2 ? b : a));
        const visits = [];
        const result = list.filter(function (i, node) {
          assert.ok(this === node);
          visits.push(node.attribs.id);
          if (i === 0) list.splice(0, 128, c);
          return i % 31 === 0;
        });
        assert.deepEqual(visits, Array.from({ length: 128 }, (_, i) => i % 2 ? 'b' : 'a'));
        assert.deepEqual(result.get().map(n => n.attribs.id), ['a', 'b', 'a', 'b', 'a']);
        assert.ok(result.end() === list);
        assert.deepEqual(list.get().map(n => n.attribs.id), ['c']);
        assert.equal(result.not(() => true).length, 0);
      } finally { $.dispose(); }
    });
  }
}

for (const execution of ['buffered', 'direct']) {
  test(`no-op numeric assignment still validates ownership and snapshots (${execution})`, () => {
    const $ = load('<p id="a"></p><p id="b"></p>', { execution }), other = load('<p/>');
    try {
      const list = $('p'), first = list.first(), [a, b] = list.get(), events = [];
      list[0] = a;
      assert.ok(first.get(0) === a);
      list[0] = b;
      assert.ok(first.get(0) === a && list.get(0) === b);
      const incoming = [];
      Object.defineProperty(incoming, 0, { get() { events.push('get'); list.splice(0, 1, a); return b; } });
      list[0] = incoming;
      assert.deepEqual(events, ['get']);
      assert.ok(list.get(0) === b && first.get(0) === a);
      assert.throws(() => { list[0] = other('p').get(0); }, TypeError);
      assert.throws(() => { list[9] = b; }, TypeError);
      assert.throws(() => { list[0] = []; }, TypeError);
    } finally { $.dispose(); other.dispose(); }
  });
}
