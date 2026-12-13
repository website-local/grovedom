import test from 'node:test';
import assert from 'node:assert/strict';
import { load, loadFast } from '../diagnostics/index.js';

const disposed = { code: 'ERR_GROVEDOM_DISPOSED' };
const markup = '<main><section id="left"><i id="a" class="alpha beta">A</i></section>'
  + '<section id="right"><i id="b" class="gamma">B</i></section><i id="c">C</i></main>';

for (const open of [load, loadFast]) {
  test(`node containment keeps raw ancestry, duplicate occurrences and snapshots (${open.name})`, () => {
    const $ = open('<main><template><b>text</b></template><aside></aside></main>');
    try {
      const main = $('main'), template = $('template'), fragment = template.contents();
      const b = fragment.children(), text = b.contents().get(0), aside = $('aside');
      const roots = $([b.get(0), template.get(0), main.get(0), b.get(0), aside.get(0)]);
      const targets = $([text, main.get(0), fragment.get(0), text, template.get(0)]);
      const found = roots.find(targets), kept = roots.has(targets);
      assert.equal(found.end(), roots);
      assert.equal(kept.end(), roots);
      assert.deepEqual(found.get(), [text, fragment.get(0), text, template.get(0)]);
      assert.deepEqual(kept.get(), roots.get().slice(0, 4));
      assert.equal($.root().find(targets).length, 5);
      assert.equal(template.find(template).length, 0);
      assert.equal(b.has(b).length, 0);
      template.remove();
      assert.equal(main.find(targets).length, 0);
      assert.equal(fragment.has(text).length, 1);
      aside.append(b);
      assert.deepEqual(roots.has(text).get(), [b.get(0), main.get(0), b.get(0), aside.get(0)]);
      assert.equal(template.find(text).length, 0);
      assert.equal(found.get(0), text);
      assert.equal(kept.get(1), template.get(0));
    } finally { $.dispose(); }
  });

  test(`node containment validates inputs before observing pending edits (${open.name})`, () => {
    const $ = open('<r><a><i/></a><b><x/></b></r>', { xml: true }), other = open('<i/>');
    try {
      const a = $('a'), b = $('b'), i = $('i'), empty = $('missing'), foreign = other('i');
      for (const method of ['find', 'has']) {
        b.attr('title', method).html('<x></y>');
        assert.throws(() => a[method](foreign), /another document/);
        assert.equal(empty[method](i).length, 0);
        assert.equal(a[method](empty).length, 0);
        assert.throws(() => a[method](i), { code: 'ERR_GROVEDOM_MUTATION' });
        assert.equal(b.attr('title'), method);
      }
      assert.equal(empty.has(foreign).length, 0);
      assert.throws(() => empty.find(foreign), /another document/);
      const target = i.get(0);
      const changing = Object.defineProperty([], 0, { get() {
        a.splice(0, 1, b.get(0));
        return target;
      } });
      assert.deepEqual(a.find(changing).get(), [target]);
      assert.equal(a.find(i).length, 0);
      let reads = 0;
      const changingTargets = Object.defineProperty([], 0, { get() {
        return ++reads === 1 ? $('i').get(0) : $('x').get(0);
      } });
      changingTargets.length = 1;
      const roots = $([$('a').get(0), $('b').get(0)]);
      assert.deepEqual(roots.has(changingTargets).get(), roots.get());
      assert.equal(reads, 2);
      const closing = Object.defineProperty([], 0, { get() { $.dispose(); return target; } });
      assert.throws(() => a.find(closing), disposed);
    } finally { $.dispose(); other.dispose(); }
  });

  test(`late containment matches survive repeated roots, moves and large transfers (${open.name})`, () => {
    const $ = open(markup);
    try {
      const [a, b, c] = $('i').get(), [left, right] = $('section').get();
      const roots = $([right, left, left]), targets = $([a, ...Array(4096).fill(c), b]);
      assert.deepEqual(roots.has(targets).get(), [right, left, left]);
      assert.deepEqual(roots.find(targets).get(), [a, b]);
      $(b).remove();
      assert.deepEqual(roots.has(targets).get(), [left, left]);
      assert.deepEqual(roots.find(targets).get(), [a]);
      $(right).append(c);
      assert.equal(roots.find(targets).length, 4097);
      assert.deepEqual(roots.has(targets).get(), [right, left, left]);
    } finally { $.dispose(); }
  });

  test(`has compounds match per-root queries across overlap and edits (${open.name})`, () => {
    for (const xml of [false, true]) {
      const $ = open(markup, { xml });
      try {
        const [left, right] = $('section').get(), main = $('main').get(0);
        const roots = $([right, main, ...Array(300).fill(left), $.root().get(0)]);
        const check = () => {
          for (const selector of ['*', 'i', 'i.alpha[id]', '.gamma', '#a', '[missing]', 'main i', '> i', 'i:last']) {
            const expected = roots.get().filter(node => $(node).find(selector).length);
            const actual = roots.has(selector);
            assert.equal(actual.end(), roots);
            assert.deepEqual(actual.get(), expected, selector);
          }
        };
        check();
        $(right).append($('#a'));
        $(right).remove();
        check();
        $(left).append('<template><i class="alpha" id="inside"></i></template>');
        check();
      } finally { $.dispose(); }
    }
  });
}

for (const xml of [false, true]) for (const execution of ['buffered', 'direct']) {
  const options = { xml, execution }, label = `xml=${xml}, ${execution}`;

  test(`attribute maps retain occurrence and per-node key snapshots (${label})`, () => {
    const $ = load(markup, options);
    try {
      const a = $('#a')[0], b = $('#b')[0], c = $('#c')[0], selected = $([a, b, a]);
      let visits = 0;
      const values = {
        get 'data-visit'() {
          if (++visits === 1) {
            selected[1] = c;
            selected.splice(2, 1);
            delete values['data-deleted'];
            values['data-added'] = 'later';
          }
          return visits;
        },
        'data-deleted': 'initial',
      };
      assert.equal(selected.attr(values) === selected, true);
      assert.equal(visits, 3);
      assert.equal(selected.length, 2);
      assert.equal($(a).attr('data-visit'), '3');
      assert.equal($(b).attr('data-visit'), '2');
      assert.equal($(c).attr('data-visit'), undefined);
      assert.equal($(a).attr('data-deleted'), 'undefined');
      assert.equal($(b).attr('data-deleted'), undefined);
      assert.equal($(a).attr('data-added'), 'later');
      assert.equal($(b).attr('data-added'), 'later');
    } finally { $.dispose(); }
  });

  test(`map coercion keeps nested callback writes on their own nodes (${label})`, () => {
    const $ = load(markup, options);
    try {
      const a = $('#a'), b = $('#b'), events = [];
      const value = { toString() {
        events.push('coerce');
        b.attr('title', function (i, old) {
          events.push([i, old ?? null, this === b[0]]);
          return 'inner';
        });
        return 'outer';
      } };
      a.attr({ title: value, 'data-null': null, 'data-undefined': undefined });
      assert.equal(a.attr('title'), 'outer');
      assert.equal(b.attr('title'), 'inner');
      assert.equal(a.attr('data-null'), undefined);
      assert.equal(a.attr('data-undefined'), 'undefined');
      a.prop({ title: value, 'data-null': null, 'data-undefined': undefined });
      assert.equal(a.attr('title'), 'outer');
      assert.equal(b.attr('title'), 'inner');
      assert.equal(a.attr('data-null'), 'null');
      assert.equal(a.attr('data-undefined'), 'undefined');
      assert.deepEqual(events, ['coerce', [0, null, true], 'coerce', [0, 'inner', true]]);
    } finally { $.dispose(); }
  });

  test(`map setters preserve disposal and invalid-name coercion boundaries (${label})`, () => {
    for (const method of ['attr', 'prop']) {
      const $ = load(markup, options), selected = $('#a'), events = [];
      try {
        const values = { get title() {
          events.push('get');
          $.dispose();
          return { toString() { events.push('coerce'); return 'value'; } };
        } };
        assert.throws(() => selected[method](values), disposed);
        assert.deepEqual(events, method === 'attr' ? ['get', 'coerce'] : ['get']);
      } finally { $.dispose(); }
      const live = load(markup, options), invalidEvents = [];
      try {
        assert.throws(() => live('#a')[method]({ 'bad name': {
          toString() { invalidEvents.push('coerce'); return 'value'; },
        } }), /Invalid attribute name/);
        assert.deepEqual(invalidEvents, method === 'attr' ? ['coerce'] : []);
      } finally { live.dispose(); }
    }
  });

  test(`property maps preserve ordinary, boolean and structural writes (${label})`, () => {
    const $ = load(markup, options);
    try {
      const selected = $('#a, #b'), nodes = selected.get();
      selected.prop({ title: 'first', hidden: true, checked: false, tagName: 'em', textContent: 'new' });
      assert.equal($(nodes[0]).attr('title'), 'first');
      assert.equal($(nodes[1]).attr('hidden'), xml ? 'true' : 'hidden');
      assert.equal($(nodes[1]).attr('checked'), xml ? 'false' : undefined);
      assert.equal($(nodes[0]).prop('tagName'), 'EM');
      assert.equal(selected.text(), 'newnew');
      let visits = 0;
      const values = { get title() {
        if (++visits === 1) selected.splice(1, 1);
        return visits;
      } };
      selected.prop(values);
      assert.equal(visits, 2);
      assert.equal($(nodes[1]).attr('title'), '2');
      const error = new Error('property getter');
      assert.throws(() => selected.prop({ 'data-before': 'kept', get title() { throw error; } }), e => e === error);
      assert.equal(selected.attr('data-before'), 'kept');
    } finally { $.dispose(); }
  });

  test(`whole-class toggles share saved values with callback toggles (${label})`, () => {
    const $ = load(markup, options);
    try {
      const a = $('#a')[0], b = $('#b')[0], selected = $([a, b, a]);
      assert.equal(selected.toggleClass() === selected, true);
      assert.equal($(a).attr('class'), 'alpha beta');
      assert.equal($(b).attr('class'), '');
      selected.toggleClass();
      assert.equal($(a).attr('class'), 'alpha beta');
      assert.equal($(b).attr('class'), 'gamma');
      $('#a, #b').toggleClass(function () { return undefined; }).toggleClass(true);
      assert.equal($(a).attr('class'), 'alpha beta');
      assert.equal($(b).attr('class'), 'gamma');
      $(a).toggleClass(false).toggleClass(false).toggleClass();
      assert.equal($(a).attr('class'), 'alpha beta');
      const text = a.firstChild;
      $(text).toggleClass();
      assert.equal(text.data, 'A');
    } finally { $.dispose(); }
  });

  test(`string wrapping clones wrappers and preserves selected identities (${label})`, () => {
    const $ = load(markup, options);
    try {
      const selected = $('#a, #b'), nodes = selected.get();
      assert.equal(selected.wrap('<article><div><b></b><strong>tail</strong></div></article>') === selected, true);
      assert.equal($('article').length, 2);
      assert.equal($('article strong').text(), 'tailtail');
      assert.equal($('article b').eq(0).children()[0] === nodes[0], true);
      assert.equal($('article b').eq(1).children()[0] === nodes[1], true);
      $('main').append('<aside id="wrapper"><em></em></aside>');
      const original = $('#wrapper')[0];
      $('#c').wrap('#wrapper');
      assert.equal($(original).find('#c').length, 0);
      assert.equal($('#c').parent()[0] === original.firstChild, false);
      assert.equal($('#c').parent().prop('tagName'), 'EM');
      const before = $.html();
      $.root().wrap('<div></div>');
      assert.equal($.html(), before);
    } finally { $.dispose(); }
  });

  test(`closest retains order, identity, context and live predicate traversal (${label})`, () => {
    const $ = load(markup, options);
    try {
      const left = $('#left')[0], right = $('#right')[0], a = $('#a')[0], b = $('#b')[0];
      const selected = $([b, a, a]), result = selected.closest('section');
      assert.equal(result.length, 2);
      assert.equal(result[0] === right, true);
      assert.equal(result[1] === left, true);
      assert.equal(result.end() === selected, true);
      assert.equal($(a).closest('section', left).length, 0);
      const seen = [];
      const moved = $(a).closest(function (i, node) {
        seen.push([i, node.attribs.id, this === node]);
        if (node === a) { $(right).append(a); return false; }
        return node === right;
      });
      assert.deepEqual(seen, [[0, 'a', true], [0, 'right', true]]);
      assert.equal(moved[0] === right, true);
    } finally { $.dispose(); }
  });

  test(`has nodes preserves duplicate roots, excludes self and resolves per visit (${label})`, () => {
    const $ = load(markup, options);
    try {
      const left = $('#left')[0], right = $('#right')[0], a = $('#a')[0], b = $('#b')[0];
      const selected = $([right, left, left]), targets = [a, b];
      const result = selected.has(targets);
      assert.equal(result.length, 3);
      assert.equal(result[0] === right, true);
      assert.equal(result[1] === left, true);
      assert.equal(result[2] === left, true);
      assert.equal(result.end() === selected, true);
      assert.equal($(left).has(left).length, 0);
      let visits = 0;
      const changing = [];
      Object.defineProperty(changing, 0, { get() {
        visits++;
        if (visits === 1) selected.splice(1, 1);
        return visits === 2 ? left : a;
      } });
      const changed = selected.has(changing);
      assert.equal(visits, 3);
      assert.equal(changed.length, 1);
      assert.equal(changed[0] === left, true);
    } finally { $.dispose(); }
  });

  test(`direct method paths reject disposed empty selections (${label})`, () => {
    const $ = load(markup, options), empty = $('missing');
    $.dispose();
    assert.throws(() => empty.attr({ title: 'x' }), disposed);
    assert.throws(() => empty.prop({ title: 'x' }), disposed);
    assert.throws(() => empty.toggleClass(), disposed);
    assert.throws(() => empty.wrap(''), disposed);
    assert.throws(() => empty.closest(''), disposed);
    assert.throws(() => empty.has(null), disposed);
  });

  test(`has checks disposal after resolving an empty array input (${label})`, () => {
    const $ = load(markup, options), selected = $('section');
    try {
      const input = new Proxy([], { get(target, key, receiver) {
        if (key === 'length') $.dispose();
        return Reflect.get(target, key, receiver);
      } });
      assert.throws(() => selected.has(input), disposed);
    } finally { $.dispose(); }
  });
}
