// What's locked on this iPhone is taken out of everything on its way to a page (app/src/native/locks.ts), and nothing else is: by what's in each answer there is, by each page's address, and in the right order.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { registerHooks } from 'node:module'; import { readFileSync } from 'node:fs'; import { join } from 'node:path'; import { signal } from '@preact/signals';
import { CallFailed, sift, sifted } from '@inflite/client'; import { routes, type RouteName } from '@inflite/contract';
import type { Area, LocksNow } from '../src/native/locks.ts';

const disk = { rows: [] as [string, unknown][], all: async () => disk.rows }, stirred = signal(0); Object.assign(globalThis, { pretend: { disk, stirred } });
registerHooks({ resolve: (s, c, next) => /\/native\/locks\.ts/.test(c.parentURL ?? '') && s === '../data.ts' ? { url: 'pretend:data', shortCircuit: true } : next(s, c), load: (u, c, next) => u === 'pretend:data' ? { format: 'module', shortCircuit: true, source: 'export const { disk, stirred } = globalThis.pretend;' } : next(u, c) });
const L = await import('../src/native/locks.ts'), ALL = new Set<Area>(['money', 'mail', 'chats']);

/* ---- made up ---- */
const BILL = { id: 'itm_bill', type: 'money', title: 'Boiler cover £18', kind: 'bill' }, WHOLE = { id: 'itm_bill2', type: 'money', title: 'Boiler cover £18', data: { kind: 'bill', amount: -1800, currency: 'GBP' } };
const LETTER = { id: 'itm_letter', type: 'message', title: 'Whitby cottage', data: { kind: 'mail', thread: 't' } }, CHAT = { id: 'itm_chat', type: 'message', title: 'Bring proper boots', kind: 'chat' }, EITHER = { id: 'itm_msg', type: 'message', title: 'Whitby cottage' };
const ROW = { id: 't1', kind: 'mail', name: 'Jo Reyes', preview: 'Whitby cottage', at: '2026-12-20T09:00:00Z', unread: 1 }, TALK = { ...ROW, kind: 'chat', name: 'Sam', preview: 'Bring proper boots' }, WALK = { id: 'itm_walk', type: 'event', title: 'Walk at Keswick' };
const MARKS = [BILL, WHOLE, LETTER, CHAT, EITHER, ROW, TALK], SAYS = /Boiler|Whitby|boots|£18/, OF: Record<string, Area | null> = { itm_walk: null, itm_bill: 'money', itm_letter: 'mail', itm_chat: 'chats' }, areaOf = (id: string) => OF[id];
const all = L.sieveOf(ALL, areaOf), only = (...a: Area[]) => L.sieveOf(new Set(a), areaOf);

test('each page’s address is of the same areas here as in the app', () => {
  for (const [path, of] of JSON.parse(readFileSync(join(import.meta.dirname, '../../ios/Fixtures/lock-paths.json'), 'utf8')) as [string, Area[]][]) assert.deepEqual(L.areasOf(path), of, path);
});
test('a day with a bill, a letter, a message and a walk has only the walk; each by itself; and with nothing shut it’s the very same one', () => {
  const day = { days: [{ date: '2026-12-31', moments: [{ ...BILL, slot: 'all-day' }, { ...LETTER, slot: 'timed', data: undefined, kind: 'mail' }, { ...CHAT, slot: 'timed' }, { ...WALK, slot: 'timed' }] }], missing: [] }, of = (x: unknown) => (x as typeof day).days[0]!.moments.map((m) => m.id);
  assert.deepEqual(of(all('day.get', day)), ['itm_walk']); assert.deepEqual(of(only('money')('day.get', day)), ['itm_letter', 'itm_chat', 'itm_walk']); assert.deepEqual(of(only('mail')('day.get', day)), ['itm_bill', 'itm_chat', 'itm_walk']); assert.deepEqual(of(only('chats')('day.get', day)), ['itm_bill', 'itm_letter', 'itm_walk']);
  assert.equal(only()('day.get', day), day); assert.equal(day.days[0]!.moments.length, 4, 'nothing’s changed in place'); const f = () => 1, same = { days: [{ moments: [WALK], f }] }; assert.equal(all('day.get', same), same); const blob = new Blob(['x']), had = { rows: [blob] }; assert.equal(all('files.room', had), had);
  // (a message that doesn't say which it is, by either)
  const bare = { results: [EITHER, WALK] }; for (const a of ['mail', 'chats'] as const) assert.deepEqual(only(a)('search', bare), { results: [WALK] }); assert.equal(only('money')('search', bare), bare);
});
test('one item, what couldn’t be saved, and whether Mail’s theirs', () => {
  assert.equal(all('item', WHOLE), null); assert.equal(all('item', LETTER), null); assert.equal(only('chats')('item', LETTER), LETTER); assert.equal(all('item', WALK), WALK); assert.equal(all('item', undefined), undefined); assert.equal(all('mail', true), false); assert.equal(all('mail', undefined), false); assert.equal(only('money', 'chats')('mail', true), true);
  const P = [{ n: '1', id: 'itm_bill', message: 'Boiler cover couldn’t be saved.', mine: WHOLE }, { n: '2', id: 'itm_walk', message: 'Walk at Keswick couldn’t be saved.', mine: WALK }, { n: '3', id: 'itm_gone', message: 'Boiler cover was removed.' }, { n: '4', id: 'itm_walk', message: 'x', theirs: LETTER }];
  assert.deepEqual((all('problems', P) as typeof P).map((p) => p.n), ['2']); assert.deepEqual((only('mail')('problems', P) as typeof P).map((p) => p.n), ['1', '2']);
});
test('Money’s and Mail’s own answers aren’t there; somebody waiting for one is told; and what’s been done is never said not to have been', () => {
  const x = { whole: 1 }; assert.equal(all('money.get', x), undefined); assert.throws(() => all('>money.get', x), (e) => e instanceof CallFailed && e.code === 'cannot' && e.message === 'Money is locked.'); assert.throws(() => all('>mail.list', x), { message: 'Mail is locked.' }); assert.equal(only('mail')('>money.get', x), x);
  for (const name of ['>mail.send', '>mail.left', 'mail.access', '>mail.change', '>money.plan', '>chat.sync', '>plans.approve', '>items.make']) assert.equal(all(name, x), x, name); assert.equal(all('moves.aside', { items: [] }), undefined);
  for (const name of ['me.export', '>me.export']) assert.throws(() => only('chats')(name, x), { message: 'Open what’s locked first. A copy has all of it.' });
  const one = { item: WHOLE, linked: [], history: [] }; assert.equal(all('items.get', one), undefined); assert.throws(() => all('>items.get', one), (e) => e instanceof CallFailed && e.code === 'not_found');
});
test('what’s been done, put forward, missed or opened by an assistant names nothing that’s shut, nor what can’t be told', () => {
  const at = '2026-12-20T09:00:00Z', done = (id: string, item?: string, more = {}) => ({ id, at, by: 'you', who: 'Ada', say: `Changed ${id}`, ...(item ? { item } : {}), ...more }), ids = (x: unknown) => (x as { entries: { id: string }[] }).entries.map((e) => e.id);
  assert.deepEqual(ids(all('journal.list', { entries: [done('a', 'itm_walk'), done('b', 'itm_bill'), done('c', 'itm_new'), done('d')] })), ['a']); assert.deepEqual(ids(all('changes.list', { entries: [done('a', 'itm_new', { type: 'event' }), done('b', 'itm_new', { type: 'money' })] })), ['a']);
  const plan = (id: string, ...steps: object[]) => ({ id, title: id, steps, state: 'proposed' }), P = { plans: [plan('walk', { do: 'create', item: WALK }), plan('bill', { do: 'create', item: WALK }, { do: 'create', item: WHOLE }), plan('write', { do: 'draft', draft: { via: 'mail', to: [] } }), plan('message', { do: 'draft', draft: { via: 'chat', to: [] } }), plan('pay', { do: 'change', target: 'itm_bill' }), plan('who', { do: 'remove', target: 'itm_new' }), plan('move', { do: 'change', target: 'itm_walk' }), plan('ride', { do: 'move-session', target: 'ses_1' })] };
  assert.deepEqual((all('plans.list', P) as typeof P).plans.map((p) => p.id), ['walk', 'move', 'ride']); const workout = { workouts: [{ id: 'w', steps: [{ kind: 'work', from: 1 }] }] }; assert.equal(all('workouts.list', workout), workout);
  assert.deepEqual(all('bin.list', { items: [], kinds: [{ kind: 'money', count: 2, mine: 2 }, { kind: 'note', count: 1, mine: 1 }] }), { items: [], kinds: [{ kind: 'note', count: 1, mine: 1 }] });
  assert.deepEqual(all('access.did', { did: [{ at, say: 'Opened 2 things', titles: ['Boiler cover', 'Whitby cottage'] }] }), { did: [{ at, say: 'Opened 2 things', titles: [] }] }); assert.deepEqual(all('jobs.list', { jobs: [{ id: 'j', runs: [{ id: 'r', put: 1, note: 'Boiler cover is due' }] }] }), { jobs: [{ id: 'j', runs: [{ id: 'r', put: 1 }] }] });
  const missed = (url: string) => ({ id: url, at, title: 'x', url }); assert.deepEqual((all('push.list', { devices: [1], missed: ['/', '/money', '/item/itm_1', '/people/mail/x', '/weather', '/welcome/stop', '/settings/chats', '/settings/access'].map(missed) }) as { missed: { url: string }[] }).missed.map((m) => m.url), ['/weather', '/welcome/stop', '/settings/access']);
  // (the notices there are to choose from, and what somebody's said they like, aren't any of these)
  const off = { kinds: [{ kind: 'mail', on: true }, { kind: 'chat', on: false }], words: [{ id: 'l', say: 'Early rides', by: 'person' }] }; assert.equal(all('likes.get', off), off);
});

/* ---- every route there is ---- */
/** Something in each shape the contract has, with what's in `marks` put at the end of every list of things. */
function sample(z: unknown, marks: unknown[], key = ''): unknown {
  const t = (z as { _zod: { def: Record<string, any> } })._zod.def; switch (t.type) {
    case 'object': return Object.fromEntries(Object.entries(t.shape as Record<string, unknown>).filter(([k]) => k !== 'draft').map(([k, v]) => [k, sample(v, marks, k)]));
    case 'array': { const one = sample(t.element, marks, key); return one && typeof one === 'object' && !Array.isArray(one) ? [one, ...marks] : [one]; }
    case 'optional': case 'nullable': case 'default': case 'readonly': case 'prefault': case 'nonoptional': return sample(t.innerType, marks, key); case 'pipe': return sample(t.in, marks, key); case 'lazy': return null;
    case 'union': return sample(t.options[0], marks, key); case 'enum': return Object.values(t.entries as object)[0]; case 'literal': return t.values[0]; case 'record': return {}; case 'tuple': return (t.items as unknown[]).map((i) => sample(i, marks, key)); case 'number': case 'int': return 1; case 'boolean': return true;
    case 'string': return key === 'item' || key === 'target' ? 'itm_walk' : key === 'url' ? '/weather' : 'Keswick'; default: return null;
  }
}
/** What goes from it for a reason of its own, and is looked at above. */
const OWN: readonly string[] = ['me.export', 'access.did', 'jobs.list', 'moves.aside'];
test('every answer there is: nothing in it of what’s shut, and everything else that was', () => {
  let n = 0, marked = 0; for (const [name, r] of Object.entries(routes) as [RouteName, { method: string; raw?: string; output?: unknown; access: string }][]) {
    if (r.access === 'internal' || r.method !== 'GET' || r.raw || !r.output) continue; n++; const bare = sample(r.output, []), put = sample(r.output, MARKS); if (SAYS.test(JSON.stringify(put))) marked++;
    if (/^(money|mail)\./.test(name) && name !== 'mail.access' && name !== 'mail.left') { assert.equal(all(name, put), undefined, name); continue; } if (name.startsWith('chat.') || name === 'mail.left') continue;
    if (OWN.includes(name)) { if (name !== 'me.export') assert.doesNotMatch(JSON.stringify(all(name, put) ?? null), SAYS, name); continue; } const got = all(name, put); assert.doesNotMatch(JSON.stringify(got), SAYS, name); assert.deepEqual(got, bare, `${name} has lost something else`); if (name !== 'push.list') assert.equal(all(name, bare), bare, `${name} isn’t the same one`);
  }
  assert.ok(n > 120 && marked > 60, `${n} ${marked}`);
});

/* ---- as the app says it ---- */
const NOW = (n: number, shut: Area[], on: Area[] = ['money', 'chats']): LocksNow => ({ n, on, shut, again: 'minute', how: 'face' }), still = () => new Promise<void>((ok) => setTimeout(ok, 5));
test('what’s shut is out of everything before the app’s told so, and what was drawn just before has gone by then', async () => {
  const order: string[] = [], told: number[] = [], tell = async (n: number) => { order.push(`known ${n}`); told.push(n); }, hear = () => { order.push('let go'); }; L.shutting.add(hear);
  assert.equal(sift.value, null); assert.equal(L.isOpenLock(), false); await L.take(NOW(1, []), tell); assert.equal(sift.value, null, 'nothing shut, nothing taken out'); assert.equal(L.isOpenLock(), true); assert.deepEqual(L.openLocks(), ['money', 'chats']);
  order.length = 0; disk.rows = [['itm_bill', WHOLE], ['itm_walk', { ...WALK, data: {} }]]; const going = L.take(NOW(2, ['money']), tell); assert.ok(L.isShut('money') && !L.isShut('chats')); assert.equal(sifted('money.get', 1), undefined, 'at once'); assert.deepEqual(order, ['let go']);
  // (a page that was drawn a moment ago says itself now, and that's before the app will believe what comes)
  void Promise.resolve().then(() => order.push('drawn before')); setTimeout(() => order.push('and its effects'), 0); await going; assert.deepEqual(order, ['let go', 'drawn before', 'and its effects', 'known 2']); await still(); assert.equal(L.areaOf('itm_bill'), 'money'); assert.equal(L.areaOf('itm_walk'), null); assert.equal(L.areaOf('itm_new'), undefined);
  // (one that's from before is nothing, and one that changes again before it's been said isn't said)
  await L.take(NOW(1, []), tell); assert.ok(L.isShut('money')); const a = L.take(NOW(3, ['money', 'chats']), tell), b = L.take(NOW(4, ['chats']), tell); await Promise.all([a, b]); assert.deepEqual(told, [1, 2, 4]); assert.equal(sifted('money.get', 1), 1, 'open again, with nothing asked for'); const was = L.turned.peek(); await L.take(NOW(5, []), tell); assert.equal(L.turned.peek(), was + 1); assert.equal(sift.value, null); L.shutting.delete(hear);
});
test('each page is said again once the app’s been told, and not before: it has let go of what it had, and believes nothing until then', async () => {
  const order: string[] = [], stop = L.turned.subscribe(() => { order.push('again'); }); order.length = 0; const tell = async (n: number) => { order.push(`telling ${n}`); await still(); order.push(`told ${n}`); };
  await L.take(NOW(6, ['money']), tell); assert.deepEqual(order, ['telling 6', 'told 6', 'again']); order.length = 0; await L.take(NOW(7, ['money'], ['money']), tell); assert.deepEqual(order, ['telling 7', 'told 7']); order.length = 0;
  // (one that opens just as another’s shutting: it’s the last to be told that says them)
  const a = L.take(NOW(8, ['money', 'chats']), tell), b = L.take(NOW(9, ['chats']), tell); await Promise.all([a, b]); assert.deepEqual(order, ['telling 9', 'told 9', 'again']); await L.take(NOW(10, []), tell); stop();
});
test('turning one on lets go of what was said before it was, though it’s open still', async () => { const went: Area[][] = [], hear = (shut: Area[], on: Area[]) => { went.push(shut, on); }; L.shutting.add(hear); await L.take(NOW(11, [], ['money', 'chats']), async () => {}); await L.take(NOW(12, [], ['money', 'chats', 'mail']), async () => {}); assert.deepEqual(went, [[], ['mail']]); await L.take(NOW(13, [], ['money']), async () => {}); assert.equal(went.length, 2); L.shutting.delete(hear); });
