import { test } from 'node:test'; import assert from 'node:assert/strict';
import { MOVED, at, closePane, go, isOld, isPlace, linkOf, look, ways } from '../src/router.ts';

const says = (url: string, under?: string) => { const w = look(url, under); return [w.list.screen, w.pane?.screen ?? null, w.under]; };
test('every address shows its own screen, with what’s in it', () => {
  assert.deepEqual(says('/'), ['day', null, '/']); assert.deepEqual(look('/day/2026-12-21').list.params, { date: '2026-12-21' }); assert.deepEqual(look('/library?kind=trip').list.query, { kind: 'trip' });
  assert.deepEqual(look('/money/holdings/x').list.params, { rest: 'holdings/x' }); assert.equal(look('/money').wide, true); const m = look('/mail/msg_1', '/mail/box/later?at=a%40b.example'); assert.deepEqual([m.wide, m.under, m.list.params, m.pane?.params], [false, '/mail/box/later?at=a%40b.example', { box: 'later' }, { thread: 'msg_1' }], 'a message sits beside the box it was opened from');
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
test('each of Fitness’s screens has an address, by itself or beside its list', () => {
  const is = (url: string) => { const w = look(url), s = w.pane ?? w.list; return [s.screen, s.params.is, w.pane ? w.under : null, w.wide]; }, own = (url: string, name: string, list: string | null = null) => assert.deepEqual(is(url), ['fitness', name, list && `/fitness/${list}`, true], url);
  assert.deepEqual(look('/fitness').list.params, {}); assert.deepEqual(look('/fitness/act/s1').list.params, { rest: 'act/s1' }, 'anything else is the older one’s own');
  for (const x of ['plan', 'activities', 'workouts', 'progress', 'races', 'gear', 'friends', 'numbers', 'sources', 'routes', 'ride', 'you']) own(`/fitness/${x}`, x);
  own('/fitness/plan/new', 'make-plan'); own('/fitness/session/itm_1', 'session', 'plan'); own('/fitness/workouts/new', 'write-workout', 'workouts'); own('/fitness/workouts/w1', 'workout', 'workouts'); own('/fitness/activities/itm_1', 'activity', 'activities'); own('/fitness/activities/itm_1/review', 'review', 'activities');
  own('/fitness/progress/power', 'part', 'progress'); own('/fitness/progress/year/2026', 'year', 'progress'); own('/fitness/races/r1', 'race', 'races'); own('/fitness/gear/g1', 'one-gear', 'gear'); own('/fitness/friends/sp_1', 'space'); own('/fitness/routes/new', 'route-new'); own('/fitness/routes/itm_1', 'route');
  assert.deepEqual([look('/fitness/progress/year/2026').pane?.params, look('/fitness/activities/itm_1/review').pane?.params, look('/fitness/friends/sp_1').list.params], [{ is: 'year', year: '2026' }, { is: 'review', id: 'itm_1' }, { is: 'space', space: 'sp_1' }]);
  assert.deepEqual(says('/fitness/activities/itm_1', '/fitness/activities?sport=run'), ['fitness', 'fitness', '/fitness/activities?sport=run'], 'beside the list as it was narrowed'); assert.deepEqual(look('/fitness/activities/itm_1', '/fitness').under, '/fitness', 'or whichever of Fitness’s own it was opened from'); assert.deepEqual(says('/fitness/activities/itm_1', '/library'), ['fitness', 'fitness', '/fitness/activities'], 'never beside another place’s');
  assert.deepEqual(look('/fitness/plan?as=month&from=2026-12-01').list.query, { as: 'month', from: '2026-12-01' });
});
test('recording and riding have the whole screen, and the rest of Astra is a place', () => {
  for (const [at, screen] of [['/fitness/record?session=itm_1', 'record'], ['/astra/ride?course=x', 'astra'], ['/astra/garage', 'astra'], ['/astra/phone', 'astra']] as const) { const w = look(at, '/library'); assert.deepEqual([w.list.screen, w.whole, w.pane, w.open], [screen, true, undefined, false], at); }
  assert.deepEqual(says('/item/a', '/fitness/record'), ['day', 'item', '/']); assert.deepEqual([look('/astra').list.screen, look('/astra').list.params, look('/astra').whole, look('/astra').wide], ['astra', {}, false, true]);
  for (const is of ['events', 'times', 'mac']) { const w = look(`/astra/${is}`); assert.deepEqual([w.list.screen, w.list.params, w.whole], ['astra', { is }, false]); } const e = look('/astra/event/ev_1', '/astra/events'); assert.deepEqual([e.pane?.params, e.under], [{ is: 'event', id: 'ev_1' }, '/astra/events']);
  assert.equal(MOVED['/fitness/astra'], '/astra'); assert.equal(look('/astra/nothing').list.screen, 'not-found');
});
test('Fitness’s settings open beside the rest', () => assert.deepEqual([look('/settings/fitness', '/fitness').pane?.params, look('/settings/fitness', '/fitness').under], [{ section: 'fitness' }, '/settings']));
test('an old email address is put back from a letter, by anyone it was sent to', () => { const w = look('/undo#abc'); assert.deepEqual([w.list.screen, w.list.params, w.open, w.bare], ['welcome', { step: 'undo' }, true, true]); });
test('people, and the first InFlite, are parts of Settings; what a letter leads to is the way in', () => {
  for (const part of ['people', 'people/first', 'assistants/everyone']) assert.deepEqual([look(`/settings/${part}`, '/library').pane?.params, look(`/settings/${part}`, '/library').under], [{ section: part }, '/settings']);
  for (const [path, step] of [['back', 'come-back'], ['stop', 'stop']] as const) { const w = look(`/welcome/${path}`); assert.deepEqual([w.list.screen, w.list.params, w.open, w.bare], ['welcome', { step }, true, true]); }
  const c = look('/contact'); assert.deepEqual([c.list.screen, c.open, c.bare], ['contact', true, true]); const s = look('/stayed/hive'); assert.deepEqual([s.list.screen, s.list.params, s.open, s.bare, s.pane], ['stayed', { what: 'hive' }, true, false, undefined]);
});
test('an address that may be from before is known by its look, and none of ours is taken for one', () => {
  for (const old of ['/#files', '/#files=1a2b', '/#notify', '/#go=%2Fnotes%2F', '/#signin-today&then=%2F', '/?from=icon#apps', '/calendar/#week', '/calendar#item=a', '/notes/#item=a&edit', '/people/#item=a', '/weather/#day=2026-12-21', '/markets/#s=ABC', '/fitness/#act=9', '/mail/#thread=a-b_1', '/mail/standalone/#thread=abc', '/mail/standalone#later', '/chats/#open=x', '/chats/in/#reset=x', '/hive/#conversations=a', '/today/#morning', '/os/#x', '/roof/life/x', '/os/x', '/hive/x', '/calendar', '/calendar/', '/hive', '/atlas/', '/tracker', '/today/', '/os', '/nothing/here', '/weather/?lat=1&lon=2&name=Lewes', '/weather?lat=1&lon=2&name=Lewes']) assert.equal(isOld(old), true, old);
  for (const ours of ['/', '/?a=1', '/weather', '/weather/', '/weather?lat=1&lon=2&label=Lewes', '/weather#places=W10', '/#notify=1', '/library?kind=note', '/library/', '/fitness/plan#notify=1', '/join#abcdefgh', '/undo#abc', '/qr/x#abc', '/welcome/back#a.b', '/welcome/stop#a.b', '/people/ask#abcdefgh', '/people/chat/x#y', '/note/itm_1#part', '/mail/g1_x#y', '/mail/standalone', '/mail/standalone/', '/mail/box/later#x', '/notes/', '/chats/']) assert.equal(isOld(ours), false, ours);
  for (const at of [...ways.map((w) => w.at), ...Object.keys(MOVED)]) assert.equal(isOld(at), false, at);
});
test('a screen with nothing round it is never beside anything, or under it', () => {
  ways.unshift({ at: '/try/whole', screen: 'fitness', title: 'Try', whole: true, wide: true });
  try {
    const w = look('/try/whole', '/library'); assert.deepEqual([w.whole, w.bare, w.open, w.pane, w.under], [true, false, false, undefined, '/try/whole']); assert.deepEqual(says('/item/a', '/try/whole'), ['day', 'item', '/'], 'what’s opened from it is where it belongs');
    assert.deepEqual([look('/').whole, look('/item/a').whole, look('/fitness').whole], [false, false, false]);
  } finally { ways.shift(); }
});
test('only what a signed-out person may see is open', () => {
  for (const at of ['/', '/item/a', '/people', '/mail', '/money', '/settings', '/qr/x', '/apps/allow', '/nothing', '/fitness', '/fitness/record', '/astra', '/week', '/month', '/bin', '/settings/people', '/settings/people/first', '/settings/assistants/everyone']) assert.equal(look(at).open, false, at);
  for (const at of ['/welcome', '/join', '/signin', '/recover', '/undo', '/weather', '/privacy', '/contact', '/welcome/back', '/welcome/stop', '/stayed/pigeons']) assert.equal(look(at).open, true, at);
});
test('a plain click on a link in the app stays in the app; anything else is left to the browser', () => {
  Object.assign(globalThis, { location: { href: 'https://2.inflite.ai/library', origin: 'https://2.inflite.ai' } });
  const click = (href: string, e: object = {}, a: { download?: boolean; target?: string } = {}) => linkOf({ button: 0, defaultPrevented: false, target: { closest: () => ({ href: new URL(href, 'https://2.inflite.ai/library').href, target: a.target ?? '', hasAttribute: () => !!a.download, getAttribute: () => href }) }, ...e } as unknown as MouseEvent);
  assert.equal(click('/item/a?b=1#c'), '/item/a?b=1#c'); assert.equal(click('/day'), '/day');
  for (const [href, e, a] of [['https://elsewhere.example/day'], ['/v2/files/x'], ['/icon-192.png'], ['/gen1/x'], ['/auth/#reset=x'], ['/account/'], ['#pane'], ['/day', { metaKey: true }], ['/day', { button: 1 }], ['/day', { defaultPrevented: true }], ['/day', {}, { target: '_blank' }], ['/day', {}, { download: true }]] as [string, object?, object?][]) assert.equal(click(href, e, a), null, href);
  assert.equal(isPlace('/library'), true); assert.equal(isPlace('/hive/roof/x'), false); for (const theirs of ['/auth', '/auth/', '/account/x']) assert.equal(isPlace(theirs), false, theirs); assert.equal(isPlace('/accounts'), true);
});

test('what’s said about a chat is a page in from the chat, and a link to chat isn’t someone called “ask”', () => {
  for (const kind of ['chat', 'group']) {
    const w = look(`/people/${kind}/cht_1/about`); assert.deepEqual([w.list.screen, w.pane?.screen, w.pane?.params, w.under, w.inside], ['people', 'chat', { id: 'cht_1', kind, about: 'yes' }, '/people', `/people/${kind}/cht_1`]);
    const chat = look(`/people/${kind}/cht_1?at=msg_2`); assert.deepEqual([chat.pane?.screen, chat.pane?.params, chat.pane?.query, chat.inside], ['chat', { id: 'cht_1', kind }, { at: 'msg_2' }, undefined]);
  }
  assert.equal(look('/people/chat/a%2Fb/about').inside, '/people/chat/a%2Fb', 'whatever’s in it');
  const ask = look('/people/ask'); assert.deepEqual([ask.list.screen, ask.pane?.screen, ask.under, ask.open, ask.bare], ['people', 'ask-link', '/people', false, false]); assert.equal(look('/people/per_1').pane?.screen, 'person'); assert.equal(look('/people/chat').pane?.screen, 'person', 'only a whole address is a chat’s');
  assert.deepEqual([look('/settings/chats', '/people').pane?.params, look('/settings/chats', '/people').under], [{ section: 'chats' }, '/settings']);
});
test('back from what’s about a chat is the chat, however someone got there, and then the list', () => {
  // (a history the way a browser keeps it: going somewhere drops what was ahead)
  const HOME = 'https://2.inflite.ai', all: { url: string; state: unknown }[] = [{ url: '/people', state: null }]; let n = 0; const loc = { origin: HOME, get href() { return HOME + all[n]!.url; }, get pathname() { return new URL(this.href).pathname; }, get search() { return new URL(this.href).search; }, get hash() { return new URL(this.href).hash; } };
  const move = (by: number) => { n = Math.max(0, n + by); at.value = look(loc.pathname + loc.search, (all[n]!.state as { under?: string } | null)?.under); };
  const was = Object.fromEntries(['location', 'history', 'document', 'scrollY', 'requestAnimationFrame'].map((k) => [k, Object.getOwnPropertyDescriptor(globalThis, k)]));
  const put = (o: object) => { for (const [k, value] of Object.entries(o)) Object.defineProperty(globalThis, k, { value, configurable: true, writable: true }); };
  put({ location: loc, scrollY: 0, document: { querySelector: () => null, title: '' }, requestAnimationFrame: () => 0, history: { get state() { return all[n]!.state; }, pushState(state: unknown, _: string, url: string) { all.splice(++n, all.length, { url, state }); }, replaceState(state: unknown, _: string, url: string) { all[n] = { url, state }; }, back: () => move(-1), go: move } });
  try {
    at.value = look('/people'); go('/people/chat/cht_1'); go('/people/chat/cht_1/about'); closePane(); assert.deepEqual([loc.href, n], [`${HOME}/people/chat/cht_1`, 1], 'the very one it was opened from'); closePane(); assert.deepEqual([loc.href, n], [`${HOME}/people`, 0]);
    go('/people/chat/cht_1?at=msg_2'); go('/people/chat/cht_1/about'); closePane(); assert.deepEqual([loc.href, n], [`${HOME}/people/chat/cht_1?at=msg_2`, 1], 'still at the message it was opened at');
    // (straight there, from a notice or a link)
    all.splice(0, all.length, { url: '/people/group/cht_2/about', state: null }); n = 0; at.value = look('/people/group/cht_2/about'); closePane(); assert.deepEqual([loc.href, n], [`${HOME}/people/group/cht_2`, 0]); closePane(); assert.equal(loc.href, `${HOME}/people`);
    // (from another chat’s: back is this chat, not that one)
    go('/people/chat/cht_1'); go('/people/chat/cht_3/about'); closePane(); assert.equal(loc.pathname, '/people/chat/cht_3');
    // (put right on the way, as an address from the older InFlite is)
    go('/people'); go('/people/chat/old'); go('/people/chat/cht_4', { replace: true }); go('/people/chat/cht_4/about'); go('/people/chat/cht_4/about?photos=yes', { replace: true }); const there = n; closePane(); assert.deepEqual([loc.pathname, n], ['/people/chat/cht_4', there - 1]);
  } finally { for (const [k, d] of Object.entries(was)) if (d) Object.defineProperty(globalThis, k, d); else delete (globalThis as Record<string, unknown>)[k]; }
});
