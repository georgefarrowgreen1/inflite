// What every screen stands on, drawn to text: what each part says, what it's made of, and what it never does.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import type { MenuItem } from '../src/index.ts';
import { every, h, heard, onPhone, text, ui } from './draw.ts';
const { Avatar, Button, Changed, Checklist, Detail, Facts, Figure, Figures, Fold, Glyph, Moment, Person, Row, Say, Select, Thing, Tile, Title, glyphNames, partsOf } = ui, none = () => {};

test('a thing is a tile and a person is a circle', () => {
  const thing = text(h(Thing, { glyph: 'note', title: 'Packing list', detail: '8 of 14 done', href: '/note/1' })), person = text(h(Person, { id: 'm', name: 'Maya', href: '/people/m' }));
  assert.match(thing, /class="i-tile"/); assert.doesNotMatch(thing, /i-av/); assert.match(person, /class="i-av"/); assert.doesNotMatch(person, /i-tile/);
  assert.equal(heard(thing), 'Packing list 8 of 14 done', 'the row says what it is, and the tile adds nothing'); assert.match(text(h(Tile, { glyph: 'file' })), /aria-hidden="true"/);
  const pictured = text(h(Tile, { glyph: 'image', src: '/a.jpg', size: 'large' })); assert.match(pictured, /<img src="\/a.jpg" alt\b/); assert.match(pictured, /data-size="large"/); assert.doesNotMatch(pictured, /<svg/);
  assert.match(text(h(Avatar, { id: 'm', name: 'Maya', src: '/m.jpg' })), /<img/); assert.match(text(h(Avatar, { id: 'm', name: 'Maya' })), />M</);
});

const place: MenuItem[] = [{ label: 'Everything', href: '/library', on: true }, { label: 'Notes', href: '/library/notes' }, { label: 'Files', href: '/library/files' }];
test('a title’s parts are links, with one current', () => {
  const wide = text(h(Title, { title: 'Library', sections: place })), nav = wide.match(/<nav.*<\/nav>/s)![0];
  assert.match(nav, /class="i-parts" aria-label="Library"/); assert.deepEqual(every(nav, /<a href="([^"]+)"/), ['/library', '/library/notes', '/library/files']); assert.deepEqual(every(nav, /aria-current="page"[^>]*>([^<]+)/), ['Everything']);
  assert.match(wide, /<h1>Library<\/h1>/); assert.doesNotMatch(wide, /aria-haspopup/, 'and there’s nothing left for a menu');
  const phone = onPhone(() => text(h(Title, { title: 'Library', sections: place }))); assert.doesNotMatch(phone, /<nav/); assert.match(phone, /aria-haspopup="menu"[^>]*><h1>Library<\/h1>/, 'on a phone they’re in its title'); assert.equal(every(wide, /<h1/).length, 1); assert.equal(every(phone, /<h1/).length, 1);
});
test('what isn’t a part is never a pill, and is always in one menu or the other', () => {
  const act: MenuItem = { label: 'New conversation', onPick: none }, aside: MenuItem = { label: 'maya@me.example', href: '/mail?at=maya', aside: true };
  for (const [sections, pills, rest] of [[[...place, act], 3, 1], [[act, ...place, aside], 3, 2], [[place[0]!, act, aside], 0, 3], [[act], 0, 1], [[], 0, 0], [place, 3, 0]] as [MenuItem[], number, number][]) {
    const of = partsOf(sections); assert.deepEqual([of.pills.length, of.rest.length], [pills, rest]); assert.deepEqual(new Set([...of.pills, ...of.rest]), new Set(sections), 'nothing’s lost'); assert.ok(of.pills.every((m) => m.href && !m.aside));
    const wide = text(h(Title, { title: 'Ask', sections, end: h(Button, { children: 'You' }) })); assert.equal(every(wide.match(/<nav.*<\/nav>/s)?.[0] ?? '', /<a /).length, pills); assert.equal(wide.includes('aria-label="More for Ask"'), rest > 0); if (rest) assert.ok(wide.indexOf('More for Ask') < wide.indexOf('You<'), 'it’s before the rest of what’s at that end');
    const phone = onPhone(() => text(h(Title, { title: 'Ask', sections }))); assert.equal(phone.includes('aria-label="More for Ask"'), false, 'on a phone the title’s menu has them all'); assert.equal(phone.includes('i-menu-title'), sections.length > 0);
  }
});
test('a place that keeps its parts in a row has them on a phone too, and its menu has only the rest', () => {
  const phone = onPhone(() => text(h(Title, { title: 'Fitness', row: true, sections: [...place, { label: 'Bin', href: '/bin', aside: true }] }))), nav = phone.match(/<nav.*<\/nav>/s)![0]; assert.deepEqual(every(nav, /<a href="([^"]+)"/), ['/library', '/library/notes', '/library/files']); assert.match(nav, /data-row/); assert.match(phone, /i-menu-title/); assert.doesNotMatch(phone, /More for Fitness/);
  const bare = onPhone(() => text(h(Title, { title: 'Fitness', row: true, sections: place }))); assert.doesNotMatch(bare, /aria-haspopup/, 'and there’s no menu with nothing in it'); assert.equal(every(bare, /<h1/).length, 1);
});
test('an open thing has its name and its menu on one line, then what’s most likely to be wanted', () => {
  const d = text(h(Detail, { title: 'Dentist', lead: 'Monday at 09:30', main: h(Button, { kind: 'go', children: 'Open it' }), more: [{ label: 'Change', onPick: none }, { label: 'Remove', onPick: none }], children: h('p', {}, 'The rest') }));
  assert.match(d, /aria-label="More for Dentist"/); assert.ok(d.indexOf('More for Dentist') < d.indexOf('Open it') && d.indexOf('Open it') < d.indexOf('The rest')); assert.doesNotMatch(d, /Remove/, 'which is in the menu, and only there');
  const plain = text(h(Detail, { title: 'Dentist', more: [], actions: h(Button, { children: 'Change' }) })); assert.doesNotMatch(plain, /aria-haspopup/, 'no menu with nothing in it'); assert.match(plain, /i-acts/, 'and a screen that still gives its actions has them');
});
test('a fact given as long has a line to itself', () => {
  const f = text(h(Facts, { items: [['Where', 'The Oak'], ['Notes', 'Bring the blue folder', 'long'], ['Who', 'Maya']] })); assert.deepEqual(every(f, /<div( data-long[^>]*)?><dt>/).map((x) => x.includes('data-long')), [false, true, false]);
  const words = text(h(Facts, { items: [['What it’s for', 'So that the calendar here is the same as the one on the kitchen wall']] })); assert.match(words, /data-long/, 'and so has one that would be a tall thin column of words');
});
test('the main figure is the only one of its size', () => { const f = text(h(Figures, { children: [h(Figure, { main: true, value: '£412', children: 'to pay' }), h(Figure, { value: '£38', children: 'a month' })] })); assert.equal(every(f, /data-main/).length, 1); assert.ok(f.indexOf('data-main') < f.indexOf('£412')); });

test('every glyph named is drawn, once', () => {
  for (const n of ['emoji', 'calendar', 'video', 'locate', 'larger', 'minus', 'up', 'fell', 'record', 'bike', 'shoes', 'lap', 'flag'] as const) assert.ok(glyphNames.includes(n), n);
  const by = new Map<string, string[]>(); for (const name of glyphNames) { const g = text(h(Glyph, { name })), inside = g.replace(/^<svg[^>]*>|<\/svg>$/g, ''); assert.match(inside, /^<(path|circle|rect)/, name); assert.match(g, /viewBox="0 0 24 24"/); assert.doesNotMatch(inside, /NaN|undefined|fill=|stroke=/, name); by.set(inside, [...by.get(inside) ?? [], name]); }
  assert.deepEqual([...by.values()].filter((x) => x.length > 1), [['weather', 'cloud']], 'only Weather’s own is a cloud');
  assert.match(text(h(Glyph, { name: 'lock', label: 'Sealed' })), /role="img" aria-label="Sealed"/);
});
test('no glyph goes outside its square', () => { for (const name of glyphNames) for (const n of text(h(Glyph, { name })).replace(/^<svg[^>]*>/, '').match(/(?<=[MHVLm ,(])\d+(?:\.\d+)?(?=[ ,)"HVLCzaMhvlc-])/g) ?? []) assert.ok(Number(n) <= 24, `${name}: ${n}`); });

const said = (state?: 'done' | 'now' | 'waiting' | 'stuck') => text(h(Checklist, { title: 'Coming across', items: [{ id: 'a', title: 'Your calendar', state }] }));
test('a checklist’s state is a word as well as a shape', () => {
  for (const [state, word] of [['done', 'Done'], ['now', 'Now'], ['waiting', 'Waiting'], ['stuck', 'Needs you']] as const) { assert.match(heard(said(state)), new RegExp(`Your calendar ${word}$`)); assert.match(said(state), /<svg/); }
  assert.equal(new Set((['done', 'now', 'waiting', 'stuck'] as const).map((s) => said(s).match(/i-checks-is.*?<\/span>/s)![0].replace(/data-state="\w+"/, ''))).size, 4, 'and each shape is its own'); assert.doesNotMatch(said(), /i-checks-is/); const opens = (more: object) => text(h(Checklist, { title: 'Next', items: [{ id: 'a', title: 'Your photo', ...more }] })).includes(text(h(Glyph, { name: 'next' }))); assert.deepEqual([opens({ href: '/x' }), opens({ onOpen: none }), opens({}), opens({ href: '/x', state: 'now' }), opens({ href: '/x', end: 'Today' }), opens({ href: '/x', tick: { on: false, onChange: none } })], [true, true, false, false, false, false], 'one that opens says so, unless its end says something else');
});
test('a checklist is a list under a heading that says how many are left', () => {
  const c = text(h(Checklist, { title: 'Finish setting up', detail: 'In any order.', action: h(Button, { children: 'Not now' }), items: [{ id: 'a', title: 'Add a passkey', href: '/settings/access' }, { id: 'b', title: 'Your photo', state: 'done' }, { id: 'c', title: 'Milk', tick: { on: true, onChange: none } }, { id: 'd', title: 'Stamps', tick: { on: false, onChange: none } }] }));
  assert.match(heard(c), /^Finish setting up In any order\. Add a passkey/); assert.match(c, /<h2 id="([^"]+)" aria-label="Finish setting up, 2 things left">.*<ul role="list" aria-labelledby="\1">/s); assert.equal(every(c, /<li/).length, 4); assert.deepEqual(every(c, /<input[^>]*aria-label="([^"]+)"/), ['Milk', 'Stamps']); assert.match(c, /Not now/);
  const say = (more: object) => every(text(h(Checklist, { title: 'To do', items: [{ id: 'a', title: 'Milk', tick: { on: false, onChange: none } }], ...more } as never)), /<h2[^>]*aria-label="([^"]+)"/)[0]; assert.equal(say({}), 'To do, 1 thing left'); assert.equal(say({ left: 9 }), 'To do, 9 things left', 'when only some of them are shown'); assert.equal(say({ items: [{ id: 'a', title: 'Milk', state: 'done' }] }), 'To do, nothing left'); assert.equal(say({ items: [] }), undefined, 'nothing to do is for the screen to say');
});
test('what’s past is one line with no buttons', () => {
  const m = { time: '09:30', dateTime: '2026-12-21T09:30:00Z', title: 'Dentist', detail: 'With Ada', source: 'Home calendar', actions: h(Button, { children: 'Done' }) }, over = text(h(Moment, { ...m, href: '/item/1', past: true })), next = text(h(Moment, { ...m, href: '/item/1' }));
  assert.equal(heard(over), '09:30 Dentist'); assert.doesNotMatch(over, /<button|i-src|<p>/); assert.match(over, /<a class="i-open" href="\/item\/1">/); assert.equal(heard(next), '09:30 Dentist With Ada Done Home calendar');
  assert.match(text(h(Moment, { ...m, href: '/item/1', past: true, sealed: true })), /aria-label="Sealed"/, 'a lock stays');
  assert.equal(heard(text(h(Moment, { ...m, past: true }))), '09:30 Dentist With Ada Done Home calendar', 'with nothing to open, nothing is taken away');
});
test('what was changed is a line and never a card', () => { const c = text(h(Changed, { onUndo: none, children: 'Moved from 17:30.' })); assert.doesNotMatch(c, /i-card/); assert.equal(heard(c), 'Moved from 17:30. Undo'); assert.doesNotMatch(text(h(Changed, { children: 'Moved.' })), /<button/); });
test('what opens and shuts is an arrow, and never a plus', () => { for (const open of [true, false]) { const f = text(h(Fold, { label: 'History', open, onToggle: none, children: 'All of it' })), down = text(h(Glyph, { name: 'down' })); assert.ok(f.includes(down)); assert.match(f, new RegExp(`aria-expanded="${open}"`)); assert.equal(f.includes('All of it'), open); } });
test('a button that’s been pressed looks it, whatever it’s in', () => { assert.match(text(h(Button, { pressed: true, children: 'Cafés' })), /data-kind="on".*aria-pressed="true"/); assert.match(text(h(Button, { pressed: false, children: 'Cafés' })), /aria-pressed="false"/); assert.doesNotMatch(text(h(Button, { pressed: false, children: 'Cafés' })), /data-kind/); });
test('a row’s own buttons are always there to be found', () => { const r = text(h(Row, { title: 'Dinner', end: '19:00', later: h(Button, { children: 'Archive' }) })); assert.ok(r.indexOf('Archive') > 0); assert.match(r, /class="i-later"/); assert.match(text(h(Row, { title: 'Dinner', later: h(Button, { children: 'Archive' }) })), /i-li-end/); });
test('a box for words sends with its own button, or with what’s given in its place', () => {
  const s = { label: 'Message', value: 'Hello', onInput: none, onSend: none }; assert.match(text(h(Say, s)), /aria-label="Send"/); assert.match(text(h(Say, { ...s, value: ' ' })), /aria-label="Send"[^>]*disabled/); assert.doesNotMatch(text(h(Say, { ...s, value: '', ready: true })), /disabled/, 'a photo’s enough by itself');
  const own = text(h(Say, { ...s, sendEnd: h(Button, { children: 'Send, or later' }) })); assert.doesNotMatch(own, /aria-label="Send"/); assert.match(own, /Send, or later/);
});
test('a choice from many has our arrow, and is still the browser’s own', () => { const s = text(h(Select<string>, { label: 'Space', value: 'a', onChange: none, options: [{ value: 'a', label: 'Home' }] })); assert.match(s, /<span class="i-sel"><select[^>]*>.*<\/select><svg/s);
  assert.match(text(h(Select<string>, { label: 'Space', value: '', onChange: none, options: [], error: 'Say which' })), /aria-invalid.*Say which/s, 'and says what’s wrong with it'); });
test('one of a few that hasn’t been chosen yet says so, and Tab still comes to it', () => {
  const at = (value: '' | 'a' | 'b') => { const x = text(h(ui.Choice<'a' | 'b'>, { label: 'Sleep', value, onChange() {}, options: [{ value: 'a', label: 'Poor' }, { value: 'b', label: 'Good' }] })); return [every(x, /aria-checked="(\w+)"/), every(x, /tabindex="(-?\d)"/i)]; };
  assert.deepEqual([at(''), at('a'), at('b')], [[['false', 'false'], ['0', '-1']], [['true', 'false'], ['0', '-1']], [['false', 'true'], ['-1', '0']]]);
});
