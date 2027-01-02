import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from '../diagnostics/index.js';
import { kernel } from '../diagnostics/kernel.js';
import { load as cheerio } from 'cheerio';

const names = ($, selection) => selection.map((_, node) => $(node).attr('id') ?? node.name).get();

test('universal filtering keeps duplicate elements and validates the entire snapshot', () => {
  const owner = kernel.create('<main>text<i></i><!--more--><b></b></main>', true, false);
  try {
    const main = kernel.query(owner, 'main', Uint32Array.of(1), false);
    const [text, i, comment, b] = kernel.traverse(owner, main, 3);
    const selected = Uint32Array.of(1, b, text, i, comment, b);
    const result = kernel.query(owner, '*', selected, true);
    assert.deepEqual(Array.from(result), [b, i, b]);
    assert.equal(kernel.matches(owner, '*', selected), 1);
    assert.equal(kernel.matches(owner, '*', Uint32Array.of(1, text, comment)), 0);
    assert.equal(kernel.matches(owner, '*', new Uint32Array()), 0);
    const invalid = Uint32Array.of(i, 0);
    assert.throws(() => kernel.query(owner, '*', invalid, true), { code: 'ERR_GROVEDOM_HANDLE' });
    assert.throws(() => kernel.matches(owner, '*', invalid), { code: 'ERR_GROVEDOM_HANDLE' });
    selected.fill(0);
    assert.deepEqual(Array.from(result), [b, i, b]);
  } finally { kernel.dispose(owner); }
});

test('tag and attribute presence queries resolve new names and recheck live elements', () => {
  const trace = open => {
    const $ = open('<main><a id="old" href></a><a id="new"><i href id="child"></i></a>' +
      '<nav></nav><section><a id="nested" href="#"></a></section></main>');
    try {
      const selectors = ['a[href]', 'A[HREF]', 'a[hre\\66]', 'a[href=""]', 'a [href]',
        'a[href][id]', 'a[data-added]', 'future-tag[data-added]'];
      const roots = $('nav, section');
      const observe = () => selectors.map(selector => [
        names($, $(selector)), names($, roots.find(selector)),
      ]);
      const result = [observe()];
      $('#old').removeAttr('href');
      $('#new').attr('href', '').attr('data-added', 'yes');
      result.push(observe());
      $('nav').append('<future-tag id="late" data-added></future-tag><a id="first" href></a>');
      result.push(observe());
      const section = $('section').remove();
      result.push(observe(), names($, section.find('a[href]')), names($, $('main').find('a[href]')));
      return result;
    } finally { $.dispose?.(); }
  };
  assert.deepEqual(trace(load), trace(cheerio));
});

test('previously absent HTML tags appear after renames, fragment creation and insertion', () => {
  const $ = load('<main><i title="old"></i></main>');
  try {
    assert.equal($('aside').length, 0);
    assert.equal($('aside[title="old"]').length, 0);
    $('i').prop('tagName', 'aside');
    assert.equal($('aside').length, 1);
    assert.equal($('aside[title="old"]').length, 1);
    assert.equal($('aside[title="new"]').length, 0);
    assert.equal($('video[src]').length, 0);
    const fragment = $('<section><video src="v"></video></section>');
    assert.equal(fragment.find('video[src]').length, 1);
    assert.equal($('video').length, 0);
    $('main').append(fragment.clone());
    assert.equal($('video[src]').attr('src'), 'v');
    $('aside').html('<audio src="a"></audio>');
    assert.equal($('audio[src="a"]').length, 1);
  } finally { $.dispose(); }
});

test('tag lists keep exact names and reactivate non-tag branches', () => {
  const trace = open => {
    const $ = open('<main><div id="a"></div><template><b id="b"></b></template>' +
      '<i id="c" data-x></i><span id="d"></span></main>');
    const selector = 'a, b, script[src], future-one, future-two, i[data-x], img, .later, aside';
    try {
      const result = [names($, $(selector))];
      $('#a').addClass('later');
      $('main').append('<future-two id="tag"></future-two><future-other id="miss"></future-other>');
      result.push(names($, $(selector)), names($, $('main').find(selector)));
      $('#a').removeClass('later');
      $('#c').removeAttr('data-x');
      result.push(names($, $(selector)), names($, $('*').filter(selector)));
      return result;
    } finally { $.dispose?.(); }
  };
  assert.deepEqual(trace(load), trace(cheerio));
});

test('single class and ID queries see edits after a document summary was built', () => {
  const $ = load('<main><template><b></b></template><p></p></main>');
  try {
    const p = $('p');
    const check = count => {
      // A list can build a fresh summary before the single-name queries.
      $('.missing, #other');
      assert.equal($('.later').length, count);
      assert.equal($('#added').length, count);
    };
    check(0);
    p.addClass('later').attr('id', 'added');
    check(1);
    p.remove();
    check(0);
    assert.equal(p.is('.later'), true);
    assert.equal(p.is('#added'), true);
    $('main').append(p);
    assert.equal($('.later').get(0), p.get(0));
    assert.equal($('#added').get(0), p.get(0));
    p.removeClass('later').removeAttr('id');
    check(0);
  } finally { $.dispose(); }
});

for (const xml of [false, true]) test(`child guards observe current parents, names and attributes (xml=${xml})`, () => {
  const trace = loader => {
    const $ = loader('<main><section class="code-example"><pre class="html interactive-example"><code id="a"/></pre>' +
      '<pre class="css"><code id="b"/></pre></section><template><pre class="html"><code id="c"/></pre></template></main>', { xml });
    try {
      const selectors = ['.code-example > .html.interactive-example > code, .code-example > .css > code',
        '.future > code, unknown-parent > code', '[data-parent] > code', 'pre > code',
        'section code, .html + pre > code', ':not(.missing) > code'];
      const observe = () => selectors.map(s => [names($, $(s)), names($, $('code').filter(s))]);
      const result = [observe()];
      $('#b').parent().attr('class', 'html interactive-example future').attr('data-parent', '');
      result.push(observe());
      $('#b').parent().prop('tagName', 'unknown-parent');
      result.push(observe());
      const detached = $('#a').parent().remove();
      result.push(observe(), names($, detached.find('[data-parent] > code')));
      detached.attr('data-parent', 'yes');
      result.push(names($, detached.children().filter('[data-parent] > code')));
      $('main').append(detached);
      $('#b').parent().removeAttr('data-parent').removeClass('future');
      result.push(observe(), $.html());
      return result;
    } finally { $.dispose?.(); }
  };
  assert.deepEqual(trace(load), trace(cheerio));
});

const misses = '#missing-a, .missing-b, absent-c, .missing-d, #missing-e, absent-f, .missing-g';

test('document selector summaries reactivate cached branches after insertion and scope changes', () => {
  const trace = loader => {
    const $ = loader('<main><p id="old" class="old"></p><template><i class="inside"></i></template></main>');
    const selector = '.future > .child, #new.child, future-tag[data-new], .absent';
    try {
      const observe = () => names($, $(selector));
      const result = [observe()];
      const detached = $('<section class="future"><b id="new" class="child"></b></section>');
      result.push(observe(), names($, detached.find(selector)), detached.children().is(selector));
      $('main').append(detached);
      result.push(observe());
      detached.children().removeAttr('class').removeAttr('id');
      result.push(observe());
      detached.children().attr({ id: 'new', class: 'child' });
      result.push(observe());
      detached.remove();
      result.push(observe(), names($, detached.find(selector)));
      $('main').prepend(detached);
      $('main').append('<future-tag id="tag" data-new=""></future-tag>');
      result.push(observe());
      // Cache reset and an ordinary scoped query must not preserve a root miss.
      for (let i = 0; i < 40; i++) $('.missing' + i + ' > p');
      result.push(observe(), names($, $('main').find(selector)), $.html());
      return result;
    } finally { $.dispose?.(); }
  };
  assert.deepEqual(trace(load), trace(cheerio));
});

test('class-heavy lists preserve case modes, escapes, whitespace and current values', () => {
  for (const prefix of ['', '<!doctype html>']) {
    const trace = loader => {
      const $ = loader(prefix + '<main><p id="one" class="Alpha\tBeta\n漢字 a+b"></p><p id="two" class="alpha"></p><template><p id="three" class="Beta"></p></template></main>');
      const selector = Array.from({ length: 16 }, (_, i) => '.absent-' + i).join(',') + ', .Alpha, .Beta, .漢字, .a\\+b';
      try {
        const selected = $(selector), result = [names($, selected), names($, $('main').find(selector))];
        $('#one').attr('class', '');
        $('#two').attr('class', 'Beta');
        result.push(names($, $(selector)), names($, selected));
        return result;
      } finally { $.dispose?.(); }
    };
    assert.deepEqual(trace(load), trace(cheerio));
  }
});

test('short template selector lists and attribute guards observe mutation and detached scopes', () => {
  const trace = loader => {
    const $ = loader('<!doctype html><main><p id="one" class="a" data-v="first"></p><template><p id="two" class="b" data-v="second"></p></template><p id="three"></p></main>');
    const selectors = ['p.a, p.b', 'main > .a', 'p[data-v]', '[data-v]', '[data-v="first"]', '[style][style]', '[future-value]', 'main *[data-v]'];
    try {
      const observe = () => selectors.map(selector => [names($, $(selector)), names($, $('main').find(selector)), names($, $('template').contents().find(selector))]);
      const result = [observe()], retained = $('p[data-v]');
      $('#one').removeAttr('data-v').attr('class', 'b');
      $('#three').attr('data-v', 'first').attr('style', '').attr('future-value', 'new');
      result.push(observe(), names($, retained));
      const detached = $('template').remove();
      detached.contents().find('p').attr('data-v', 'first');
      result.push(names($, detached.contents().find('[data-v="first"]')), observe());
      $('main').append('<template><p id="new" future-value="later"></p></template>');
      result.push(observe(), $.html());
      return result;
    } finally { $.dispose?.(); }
  };
  assert.deepEqual(trace(load), trace(cheerio));
});

test('tag queries preserve nested template scopes, overlapping roots and snapshots', () => {
  const trace = loader => {
    const $ = loader('<main><section><mark id="a"></mark><template><mark id="b"></mark><template><mark id="c"></mark></template></template></section><mark id="d"></mark></main>');
    try {
      const snapshot = $('mark');
      const result = [names($, snapshot), names($, $('main, section').find('mark')),
        names($, $('template').find('mark')), names($, $('template').contents().find('mark')),
        names($, $('*').filter('mark'))];
      $('section').append('<mark id="new"></mark>');
      result.push(names($, snapshot), names($, $('mark')), $.html());
      return result;
    } finally { $.dispose?.(); }
  };
  assert.deepEqual(trace(load), trace(cheerio));
});

test('XML tag queries resolve cached misses and retain case through cache churn and renaming', () => {
  const trace = loader => {
    const $ = loader('<Root><Group><Thing id="a"/></Group><Thing id="b"/><thing id="c"/></Root>', { xml: true });
    try {
      const snapshot = $('Thing'), detached = snapshot.first();
      const result = [names($, $('Later')), names($, $('Renamed'))];
      $('Group').append('<Later id="later"/><Thing id="new"/>');
      $('thing')[0].name = 'Thing';
      $('#b')[0].name = 'Renamed';
      result.push(names($, $('Thing')), names($, $('Later')), names($, $('Renamed')));
      for (let i = 0; i < 40; i++) $('Missing' + i + '[data-missing]');
      detached.remove();
      result.push(names($, $('Root, Group').find('Thing')), names($, snapshot),
        detached.is('Thing'), names($, $('*').filter('Thing')), $.xml());
      return result;
    } finally { $.dispose?.(); }
  };
  assert.deepEqual(trace(load), trace(cheerio));
});

test('simple selectors preserve duplicate IDs, escapes, fragments and changed names', () => {
  const trace = loader => {
    const $ = loader('<!doctype html><main><p id="dup" class="a+b\fplain">one</p><p id="dup" class="plain">two</p><template><p class="plain">three</p></template></main>');
    try {
      const result = [$('#dup').length, $('.a\\+b').length, $('.plain').length,
        $('main').find('.plain').length, $('not-yet-known').length];
      $('p').first()[0].name = 'not-yet-known';
      result.push($('not-yet-known').text(), $('p').length, $('*').filter('#dup').length);
      return result;
    } finally { $.dispose?.(); }
  };
  assert.deepEqual(trace(load), trace(cheerio));
});

test('long selector lists preserve compounds, classes, IDs, scopes and snapshots', () => {
  const trace = loader => {
    const $ = loader('<!doctype html><main><section id="one" class="Alpha\tBeta\nGamma"><i id="child" class="target"></i></section><section id="two" class="alpha"><i id="hidden" class="target" data-hidden></i></section><template><i id="fragment" class="target"></i></template><i id="outside" class="target"></i></main>');
    const query = `${misses}, section.Alpha > i.target:not([data-hidden]), #two, .Gamma`;
    try {
      const selected = $(query);
      const result = [names($, selected), names($, $('main').find(`${misses}, .target`)),
        names($, $(`${misses}, .target`)), names($, $('i, section').filter(query))];
      $('#one').attr('class', 'gone');
      $('#two').attr('id', 'changed');
      result.push(names($, $(query)), names($, selected));
      $('main').append('<section id="three" class="Gamma"></section>');
      result.push(names($, $(query)));
      return result;
    } finally { $.dispose?.(); }
  };
  assert.deepEqual(trace(load), trace(cheerio));
});

test('cached long XML lists discover names introduced by insertion and renaming', () => {
  const trace = loader => {
    const $ = loader('<Root><Item id="first" class="Alpha"/></Root>', { xml: true });
    const query = `${misses}, FutureName, Renamed, .Alpha`;
    try {
      const result = [names($, $(query))];
      $('Root').append('<FutureName id="new"/>');
      result.push(names($, $(query)));
      $('Item')[0].name = 'Renamed';
      $('Renamed').removeAttr('class');
      result.push(names($, $(query)), names($, $('Root').find(query)));
      return result;
    } finally { $.dispose?.(); }
  };
  assert.deepEqual(trace(load), trace(cheerio));
});

test('dense matches followed by sparse matches stay ordered and deduplicated', () => {
  const trace = loader => {
    const $ = loader('<!doctype html><main>' + Array.from({ length: 160 }, (_, i) =>
      `<p id="n${i}" class="${i < 100 || i === 159 ? 'hit' : 'other'}"></p>`).join('') + '</main>');
    try {
      const query = `${misses}, .hit`;
      return [names($, $(query)), names($, $('main, body').find(query))];
    } finally { $.dispose?.(); }
  };
  assert.deepEqual(trace(load), trace(cheerio));
});

test('plain and general tag queries preserve options and recover after a selector failure', () => {
  for (const xml of [false, true, { lowerCaseTags: true, lowerCaseAttributeNames: true }]) {
    const trace = loader => {
      const $ = loader('<Root><Thing data-x="a">one</Thing><thing data-x="b">two</thing><X-Y/><x_y/><h2/></Root>', { xml });
      try {
        const result = [];
        for (const selector of ['Thing', ':is(Thing)', 'Thing:contains(one)', 'Thing', '[data-x]', 'X-Y', 'x_y', 'h2', '\\54 hing', '*:not(Thing)', 'Thing']) {
          result.push(names($, $(selector)));
        }
        assert.throws(() => $('['));
        result.push(names($, $('Thing')), names($, $('Future')));
        $('Root').append('<Future data-x="new"/>');
        result.push(names($, $('Future')), names($, $(':is(Future)')), $.html());
        return result;
      } finally { $.dispose?.(); }
    };
    assert.deepEqual(trace(load), trace(cheerio));
  }
});
