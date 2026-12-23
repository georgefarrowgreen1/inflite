import { test } from 'node:test'; import assert from 'node:assert/strict';
import { MOVED, isPlace, linkOf, look, ways } from '../src/router.ts';

const says = (url: string, under?: string) => { const w = look(url, under); return [w.list.screen, w.pane?.screen ?? null, w.under]; };
test('every address shows its own screen, with what’s in it', () => {
  assert.deepEqual(says('/'), ['day', null, '/']); assert.deepEqual(look('/day/2026-12-21').list.params, { date: '2026-12-21' }); assert.deepEqual(look('/library?kind=trip').list.query, { kind: 'trip' });
  assert.deepEqual(look('/money/holdings/x').list.params, { rest: 'holdings/x' }); assert.equal(look('/money').wide, true); const m = look('/mail/msg_1', '/mail/box/later?at=a%40b.example'); assert.deepEqual([m.wide, m.under, m.list.params, m.pane?.params], [false, '/mail/box/later?at=a%40b.example', { box: 'later' }, { thread: 'msg_1' }], 'a message sits beside the box it was opened from'); assert.deepEqual(look('/astra').list.params, { rest: 'astra' });
  assert.deepEqual(look('/people/mail/a%20b').pane?.params.thread, 'a b'); assert.equal(look('/item/x/').pane?.params.id, 'x');
  assert.equal(look('/nothing/here').list.screen, 'not-found'); assert.equal(look('/item/%E0%A4%A').list.screen, 'not-found', 'an address that can’t be read');
  for (const w of ways) { const got = look(w.at.replace(/[:*]\w+/g, 'x')); assert.equal((got.pane ?? got.list).screen, w.screen, w.at); }
});
test('an item opens beside where it was opened from, or where it belongs', () => {
  assert.deepEqual(says('/item/a'), ['day', 'item', '/']); assert.deepEqual(says('/item/a', '/library?kind=note'), ['library', 'item', '/library?kind=note']); assert.deepEqual(says('/note/a'), ['library', 'note', '/library']);
  assert.deepEqual(says('/item/a', '/item/b'), ['day', 'item', '/'], 'never beside another item'); assert.deepEqual(says('/item/a', '/welcome'), ['day', 'item', '/']); assert.deepEqual(says('/item/a', '/no/such'), ['day', 'item', '/']);
  assert.deepEqual(says('/settings/access', '/library'), ['settings', 'access', '/settings'], 'some always have their own list'); assert.equal(look('/item/a', '/library').place, 'library');
});
test('a week, a month and the Bin are places of their own, and what’s opened from them is beside them', () => {
  for (const by of ['week', 'month']) for (const at of [`/${by}`, `/${by}/2026-12-21`]) { const w = look(at); assert.deepEqual([w.list.screen, w.place, w.wide, w.pane, w.whole], [by, 'day', true, undefined, false], at); assert.deepEqual(w.list.params, at === `/${by}` ? {} : { date: '2026-12-21' }); }
  assert.deepEqual(says('/item/a', '/week/2026-12-21'), ['week', 'item', '/week/2026-12-21']); assert.deepEqual([look('/item/a', '/month').wide, look('/item/a', '/month').place], [true, 'day']);
  const bin = look('/bin?kind=file'); assert.deepEqual([bin.list.screen, bin.list.title, bin.place, bin.pane], ['bin', 'Bin', 'library', undefined]); assert.deepEqual(bin.list.query, { kind: 'file' }, 'narrowed by whatever led to it');
  assert.deepEqual([MOVED['/library/bin'], MOVED['/trash'], MOVED['/storage'], MOVED['/mail/box/bin']], ['/bin', '/bin', '/settings/storage', '/bin?kind=mail']);
  for (const part of ['moved', 'storage', 'running']) assert.deepEqual([look(`/settings/${part}`, '/library').pane?.params, look(`/settings/${part}`, '/library').under], [{ section: part }, '/settings']);
});
test('an old email address is put back from a letter, by anyone it was sent to', () => { const w = look('/undo#abc'); assert.deepEqual([w.list.screen, w.list.params, w.open, w.bare], ['welcome', { step: 'undo' }, true, true]); });
test('a screen with nothing round it is never beside anything, or under it', () => {
  ways.unshift({ at: '/try/whole', screen: 'fitness', title: 'Try', whole: true, wide: true });
  try {
    const w = look('/try/whole', '/library'); assert.deepEqual([w.whole, w.bare, w.open, w.pane, w.under], [true, false, false, undefined, '/try/whole']); assert.deepEqual(says('/item/a', '/try/whole'), ['day', 'item', '/'], 'what’s opened from it is where it belongs');
    assert.deepEqual([look('/').whole, look('/item/a').whole, look('/fitness').whole], [false, false, false]);
  } finally { ways.shift(); }
});
test('only what a signed-out person may see is open', () => {
  for (const at of ['/', '/item/a', '/people', '/mail', '/money', '/settings', '/qr/x', '/apps/allow', '/nothing', '/week', '/month', '/bin']) assert.equal(look(at).open, false, at);
  for (const at of ['/welcome', '/join', '/signin', '/recover', '/undo', '/weather', '/privacy']) assert.equal(look(at).open, true, at);
});
test('a plain click on a link in the app stays in the app; anything else is left to the browser', () => {
  Object.assign(globalThis, { location: { href: 'https://2.inflite.ai/library', origin: 'https://2.inflite.ai' } });
  const click = (href: string, e: object = {}, a: { download?: boolean; target?: string } = {}) => linkOf({ button: 0, defaultPrevented: false, target: { closest: () => ({ href: new URL(href, 'https://2.inflite.ai/library').href, target: a.target ?? '', hasAttribute: () => !!a.download, getAttribute: () => href }) }, ...e } as unknown as MouseEvent);
  assert.equal(click('/item/a?b=1#c'), '/item/a?b=1#c'); assert.equal(click('/day'), '/day');
  for (const [href, e, a] of [['https://elsewhere.example/day'], ['/v2/files/x'], ['/icon-192.png'], ['/gen1/x'], ['#pane'], ['/day', { metaKey: true }], ['/day', { button: 1 }], ['/day', { defaultPrevented: true }], ['/day', {}, { target: '_blank' }], ['/day', {}, { download: true }]] as [string, object?, object?][]) assert.equal(click(href, e, a), null, href);
  assert.equal(isPlace('/library'), true); assert.equal(isPlace('/hive/roof/x'), false);
});
