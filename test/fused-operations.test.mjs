import test from 'node:test';
import assert from 'node:assert/strict';
import { load, loadFast } from '../diagnostics/index.js';
import { load as cheerio } from 'cheerio';

for (const factory of [load, loadFast]) for (const xml of [false, true]) for (const execution of ['buffered', 'direct']) {
  const label = `${factory.name}, xml=${xml}, ${execution}`;
  test(`fixed classes preserve whitespace, duplicate visits and callback observations (${label})`, () => {
    const trace = loader => {
      const $ = loader('<main><i id="a" class=" one\ttwo one "></i><i id="b"></i><i id="c" class="漢字\u00a0base"></i><!-- comment -->text</main>', { xml, execution });
      try {
        const a = $('#a').get(0), b = $('#b').get(0), c = $('#c').get(0);
        const selected = $([a, b, a, c, ...$('main').contents().get().slice(3)]);
        const result = [], requests = ['external', ' two  one ', 'repeat repeat', '\t\n', '\u00a0漢字\u2003new\ufeff', 'x\0y', '🪴'];
        for (const value of requests) {
          assert.equal(selected.addClass(value), selected);
          result.push($.html(), $('.external').length);
          selected.removeClass(value);
          result.push($.html());
        }
        selected.addClass('external').attr('title', 'queued');
        const visits = [];
        selected.addClass(function (i, old) {
          visits.push([i, old, $(this).attr('title')]);
          if (!i) $(c).removeClass('base').addClass('from-callback');
          return 'callback';
        });
        result.push(visits, $.html());
        const detached = $(c).remove();
        detached.addClass('detached').removeClass('callback');
        $('main').append(detached);
        result.push($.html());
        return result;
      } finally { $.dispose?.(); }
    };
    assert.deepEqual(trace(factory), trace(cheerio));
  });

  test(`closest keeps scope, order, duplicates, text origins and selector fallbacks (${label})`, () => {
    const trace = loader => {
      const $ = loader('<main><section id="a" class="one"><p id="p">text</p></section><section id="b"><p id="q">other</p></section>' +
        '<template><section id="inner"><p id="r">inside</p></section></template></main>', { xml, execution });
      const ids = selected => selected.get().map(node => $(node).attr('id') ?? node.name);
      try {
        const p = $('#p').get(0), q = $('#q').get(0), roots = $([q, p, p]);
        const result = [];
        for (const selector of ['section', 'section.one', 'section, main', ':first', ':eq(0)', ':not(.missing)', 'main > section']) {
          const found = roots.closest(selector);
          result.push(ids(found), found.end() === roots);
        }
        result.push(ids($(p.firstChild).closest('section')));
        $('#b').addClass('one');
        result.push(ids(roots.closest('.one')));
        const detached = $('#a').remove();
        result.push(ids($(p).closest('main')), ids($(p).closest('section')));
        $('#b').append(detached);
        result.push(ids($(p).closest('section').closest('main')));
        const inside = $('template').contents().find('p');
        result.push(ids(inside.closest('section')), ids(inside.closest('main')));
        return result;
      } finally { $.dispose?.(); }
    };
    assert.deepEqual(trace(factory), trace(cheerio));
  });
}

test('class requests compare malformed UTF-16 before encoding', () => {
  const $ = load('<i class="\ufffd"></i>');
  try {
    $('i').addClass('\ud800');
    assert.equal($('i').attr('class'), '\ufffd \ufffd');
    $('i').removeClass('\ud800');
    assert.equal($('i').attr('class'), '\ufffd \ufffd');
  } finally { $.dispose(); }
});

test('closest validates only visited origins and retains buffered prior effects on errors', () => {
  const $ = load('<p>text</p><template>inside</template>');
  try {
    const p = $('p'), text = p.contents(), fragment = $('template').contents().get(0);
    p.attr('title', 'before');
    assert.throws(() => text.closest('['), { code: 'ERR_GROVEDOM_SELECTOR' });
    assert.equal(p.attr('title'), 'before');
    assert.equal(p.closest('[', p.get(0)).length, 0);
    assert.equal($.root().closest('[').length, 0);
    assert.equal($('missing').closest('[').length, 0);
    assert.equal(fragment.type, 'root');
    assert.equal($(fragment).closest('[').length, 0);
    text.remove();
    assert.throws(() => text.closest('['), { code: 'ERR_GROVEDOM_SELECTOR' });
  } finally { $.dispose(); }
});

for (const factory of [load, loadFast]) {
  test(`class callback results are resolved before observing buffered XML edits (${factory.name})`, () => {
    const $ = factory('<r><i class="old"/></r>', { xml: true, execution: 'buffered' });
    try {
      const item = $('i'), failure = { code: 'ERR_GROVEDOM_MUTATION' };
      for (const method of ['addClass', 'removeClass', 'toggleClass']) {
        for (const [result, edits] of [['', false], [[], false], [['  '], false], ['new', true], [['new'], true]]) {
          let reads = 0;
          const run = () => item[method](() => {
            item.attr('title', method).html('<a></b>');
            if (!Array.isArray(result) || !result.length) return result;
            return Object.defineProperty([], 0, { get() { reads++; return result[0]; } });
          });
          if (edits) assert.throws(run, failure);
          else {
            assert.equal(run(), item);
            assert.throws(() => item.attr('title'), failure);
          }
          assert.equal(reads, Array.isArray(result) ? result.length : 0);
          assert.equal(item.attr('title'), method);
          assert.equal(item.attr('class'), 'old');
        }
      }
    } finally { $.dispose(); }
  });

  test(`class edits and closest preserve pending failure boundaries (${factory.name})`, () => {
    const $ = factory('<r><i>text</i><b/></r>', { xml: true });
    try {
      const i = $('i'), node = i.get(0), text = i.contents(), empty = $('missing'), b = $('b');
      const stopped = $([node, node]), mixed = $([node, b.get(0)]);
      const pending = () => b.attr('title', 'kept').html('<a></b>');
      const error = { code: 'ERR_GROVEDOM_MUTATION' };
      for (const op of [() => i.addClass('new'), () => i.removeClass('old'), () => text.addClass('new'),
        () => mixed.closest('[', node)]) {
        pending();
        assert.throws(op, error);
        assert.equal(b.attr('title'), 'kept');
        assert.equal(i.attr('class'), undefined);
      }
      pending();
      assert.equal(empty.addClass('new').length, 0);
      assert.equal(stopped.closest('[', node).length, 0);
      assert.throws(() => b.attr('title'), error);
      assert.equal(b.attr('title'), 'kept');
    } finally { $.dispose(); }
  });

  for (const execution of ['buffered', 'direct']) test(`class callbacks edit the live value (${factory.name}, ${execution})`, () => {
    function trace(loader) {
      const $ = loader('<i class="before remove"></i>', { execution });
      try {
        const i = $('i'), seen = [], results = [];
        for (const method of ['addClass', 'removeClass', 'toggleClass']) {
          i.attr('class', 'before remove');
          $([i.get(0), i.get(0)])[method](function (index, previous) {
            seen.push(previous);
            if (!index) $(this).attr('class', 'inside remove');
            return method === 'addClass' ? 'new' : 'remove';
          });
          results.push(i.attr('class'));
        }
        return [seen, results];
      } finally { $.dispose?.(); }
    }
    assert.deepEqual(trace(factory), trace(cheerio));
  });
}

test('class array getters can replace the current class before their tokens apply', () => {
  const $ = load('<i class="before remove"></i>');
  try {
    const i = $('i');
    const names = [Object.defineProperty([], 0, { get() { i.attr('class', 'inside remove'); return 'remove'; } })];
    i.removeClass(names);
    assert.equal(i.attr('class'), 'inside');
  } finally { $.dispose(); }
});

test('removing whitespace alone distinguishes a whitespace class from a missing one', () => {
  function trace(loader) {
    const $ = loader('<i class=" &#9; "></i><i class=" word "></i><i></i><i class=""></i>');
    try {
      $('i').removeClass('\u2003');
      return $.html();
    } finally { $.dispose?.(); }
  }
  assert.equal(trace(load), trace(cheerio));
});

test('toggling a named class distinguishes a whitespace-only value from a missing one', () => {
  function trace(loader) {
    const $ = loader('<i></i>');
    try {
      const i = $('i'), result = [];
      for (const old of [undefined, '', '\t\u00a0', ' word ']) {
        for (const name of ['new', ' new ', '\u2003']) for (const force of [undefined, true, false]) {
          if (old === undefined) i.removeAttr('class');
          else i.attr('class', old);
          i.toggleClass(name, force);
          result.push(i.attr('class'));
        }
      }
      return result;
    } finally { $.dispose?.(); }
  }
  const expected = trace(cheerio);
  for (const loader of [load, loadFast]) assert.deepEqual(trace(loader), expected);
});

test('class additions trim only whole whitespace code points at the edges', () => {
  function trace(loader) {
    const $ = loader('<i></i>');
    try {
      const i = $('i'), result = [];
      for (const middle of ['a\u2003b', '雪', '🪴', '\u200b', '']) {
        for (const edge of [' ', '\u00a0', '\u1680', '\u2003', '\ufeff']) {
          i.attr('class', edge + middle + edge).addClass(' ');
          result.push(i.attr('class'));
        }
      }
      return result;
    } finally { $.dispose?.(); }
  }
  assert.deepEqual(trace(load), trace(cheerio));
});
