// Whether something's at a good time, and what's changed lately. Both are asked by assistants, so both are asked here of two worlds: whatever's hidden, the answers are the same.
import test, { describe, mock } from 'node:test'; import assert from 'node:assert/strict';
import type { Actor, NewItem } from '@inflite/contract'; import { testActor, tester } from '@inflite/server/testing.ts';
import { handlers } from '../src/handlers.ts'; import { add, at, envWith, home, meteo, online, shared } from './scene.ts';

const NOW = '2027-01-04T09:00:00Z', MON = '2027-01-04', TUE = '2027-01-05', WED = '2027-01-06', MINUTE = 60e3;
const maya = testActor({ account: 'acc_maya', name: 'Maya', home }), tom = testActor({ account: 'acc_tom', name: 'Tom' }), claude: Actor = { ...maya, via: 'app', access: 'app_claude', app: 'Claude', acts: 'ask', known: true, scopes: ['day:read', 'items:read', 'notes:read', 'rides:read', 'weather:read', 'plans:write'], fresh: false };
const ride = (day: string, from: string, to: string, o: object = {}): NewItem => ({ type: 'activity', title: 'Long ride', starts: at(day, from), ends: at(day, to), data: { sport: 'ride', planned: true }, ...o }) as NewItem, event = (title: string, day: string, from: string, to: string, o: object = {}): NewItem => ({ type: 'event', title, starts: at(day, from), ends: at(day, to), data: {}, ...o }) as NewItem;
async function world(me: Partial<Actor> = {}) {
  const env = envWith(), core = tester('core', handlers, env), app = { ...claude, ...me } as Actor; for (const [id, name] of [['spc_home', 'Home'], ['spc_club', 'Club']] as const) await shared(env, id, name, [[maya, 'owner'], [tom, 'edit']]);
  return { env, core, app, better: (id: string, to?: string, a = app) => core.ok(a, 'items.better', { params: { id }, query: to ? { to } : {} }), news: (since?: string, a = app) => core.ok(a, 'changes.list', { query: since ? { since } : {} }), put: async (i: NewItem, o: { by?: Actor } = {}) => (await core.ok(o.by ?? maya, 'items.make', { body: i })).item };
}
const clocked = (run: (on: (ms: number) => void) => Promise<void>) => async () => { mock.timers.enable({ apis: ['Date'], now: Date.parse(NOW) }); try { await run((ms) => mock.timers.setTime(Date.now() + ms)); } finally { mock.timers.reset(); } };
const rains = <T>(run: () => Promise<T>, ...hours: number[]) => online((u) => u.pathname.includes('forecast') ? meteo('Europe/London', MON, 10, { wet: hours }) : undefined, run);

describe('a better time', () => {
  test('one that’s dry, light and clear is fine when it is', clocked(async () => { const w = await world(), { id } = await w.put(ride(TUE, '10:00', '12:00')); await rains(async () => { const r = await w.better(id); assert.equal(r.fine, true); assert.equal(r.say, '“Long ride” is fine when it is.'); assert.deepEqual(r.now, { start: at(TUE, '10:00'), end: at(TUE, '12:00') }); assert.equal(r.times[0]!.start, at(TUE, '10:00')); }); }));
  test('a wet one has a dry time that day, and never moves itself', clocked(async () => {
    const w = await world(), { id } = await w.put(ride(TUE, '10:00', '12:00')); await rains(async () => {
      const r = await w.better(id); assert.equal(r.fine, false); assert.equal(r.moved, 'wet'); assert.match(r.say, /better at another time: it’s wet then\. change_item moves it\.$/); assert.ok(r.times.length); for (const t of r.times) { assert.equal(t.start.slice(0, 10), TUE); assert.ok(t.end <= at(TUE, '10:00') || t.start >= at(TUE, '13:00'), t.start); }
      assert.equal((await w.core.ok(maya, 'items.get', { params: { id } })).item.starts, at(TUE, '10:00')); }, 34, 35, 36);
  }));
  test('with rain all that day, it says so, and looks further only when it’s asked to', clocked(async () => { const w = await world(), { id } = await w.put(ride(TUE, '10:00', '12:00')), all = Array.from({ length: 24 }, (_, h) => 24 + h); await rains(async () => { const r = await w.better(id); assert.deepEqual([r.fine, r.none, r.times], [false, 'wet', []]); assert.match(r.say, /^There’s no better time for “Long ride” that day: /); const on = await w.better(id, WED); assert.equal(on.times[0]!.start.slice(0, 10), WED); }, ...all); }));
  test('it isn’t in its own way, and what else is on is', clocked(async () => { const w = await world(), { id } = await w.put(ride(TUE, '10:00', '12:00')); await w.put(event('Physio', TUE, '11:00', '12:00')); await rains(async () => { const r = await w.better(id); assert.equal(r.fine, false); assert.equal(r.moved, 'busy'); assert.ok(!JSON.stringify(r).includes('Physio')); }); }));
  test('one indoors doesn’t mind the rain', clocked(async () => { const w = await world(), { id } = await w.put(ride(TUE, '10:00', '12:00', { data: { sport: 'ride', planned: true, indoor: true } })); await rains(async () => assert.equal((await w.better(id)).fine, true), 34, 35, 36); }));
  test('without the forecast, it says it hasn’t looked', clocked(async () => { const w = await world({ scopes: ['day:read', 'items:read', 'rides:read'] }), { id } = await w.put(ride(TUE, '10:00', '12:00')); await rains(async () => { const r = await w.better(id); assert.ok(r.unchecked?.includes('weather')); assert.match(r.say, /I couldn’t check /); assert.ok(!/wet/.test(r.say)); }, 34, 35, 36); }));
  test('what has no time, repeats or has begun is said, and one it can’t see isn’t there', clocked(async () => {
    const w = await world({ spaces: [] }), get = (id: string) => w.core.call(w.app, 'items.better', { params: { id } }), said = async (i: NewItem) => { const r = await get((await w.put(i)).id); return r.ok ? '' : r.error.message; };
    assert.match(await said({ type: 'task', title: 'Post', data: { due: TUE } } as NewItem), /no time to look at/); assert.match(await said(event('Choir', TUE, '19:00', '20:00', { data: { repeat: { every: 'week' } } })), /repeats/); assert.match(await said(event('Early', MON, '08:00', '10:00')), /begun already/);
    const hid = await get((await w.put(event('ZEBRA', TUE, '10:00', '11:00', { space: 'spc_home' }))).id), none = await get('itm_nowhere'); assert.ok(!hid.ok && !none.ok); assert.deepEqual([hid.error.code, hid.error.message], [none.error.code, none.error.message]);
  }));
  test('one that’s planned for a day with no time has a best one, that day or up to another, and keeps clear of what else is on', clocked(async () => {
    const w = await world(), { id } = await w.put({ type: 'activity', title: 'Easy spin', allDay: TUE, data: { sport: 'ride', planned: true, minutes: 90 } } as NewItem); await w.put(event('Work', TUE, '09:00', '13:00')); await rains(async () => {
      const r = await w.better(id); assert.equal(r.now, undefined); assert.equal(r.fine, false); assert.equal(r.moved, undefined); assert.ok(r.times[0]); assert.ok(r.times[0].start >= at(TUE, '13:00') || r.times[0].end <= at(TUE, '09:00'), r.times[0].start); assert.equal(Date.parse(r.times[0].end) - Date.parse(r.times[0].start), 90 * MINUTE); assert.match(r.say, /^“Easy spin” has no time yet\. .*change_item gives it one/);
      assert.equal((await w.better(id, WED)).times.length, 2);
      // and that time can be given to it
      const it = (await w.core.ok(maya, 'items.get', { params: { id } })).item, now = (await w.core.ok(maya, 'items.change', { params: { id }, body: { version: it.version, starts: r.times[0].start, ends: r.times[0].end } })).item; assert.deepEqual([now.starts, now.allDay], [r.times[0].start, undefined]); assert.equal((await w.better(id)).fine, true);
    }); }));
  test('a holiday, one that’s done and one whose day has gone have none to find', clocked(async () => { const w = await world(), said = async (i: object) => { const r = await w.core.call(w.app, 'items.better', { params: { id: (await w.put(i as NewItem)).id } }); return r.ok ? '' : r.error.message; };
    assert.match(await said({ type: 'event', title: 'Away', allDay: TUE, data: {} }), /no time to look at/); assert.match(await said({ type: 'activity', title: 'Rode', allDay: MON, data: { sport: 'ride', planned: false, done: true } }), /no time to look at/); assert.match(await said({ type: 'activity', title: 'Missed', allDay: '2027-01-02', data: { sport: 'ride', planned: true } }), /That day has gone/); }));
  test('what’s hidden from it changes nothing but that it may not see it all', clocked(async () => {
    const said = async (hidden: boolean) => { const w = await world({ spaces: ['spc_club'] }), { id } = await w.put(ride(TUE, '10:00', '12:00')); if (hidden) await w.put(event('ZEBRA', TUE, '10:00', '12:00', { space: 'spc_home' })); return rains(async () => { const { id: _, ...r } = await w.better(id); return r; }); };
    const a = await said(false), b = await said(true); assert.deepEqual(a, b); assert.equal(a.unseen, true); assert.match(a.say, /I may not see all of their day/);
  }));
});

describe('what’s changed', () => {
  test('each thing once, as it was last changed, newest first, and by whom', clocked(async (on) => {
    const w = await world(), a = await w.put(event('Choir', TUE, '19:00', '20:00', { space: 'spc_home' })); on(MINUTE); const b = await w.put({ type: 'task', title: 'Milk', data: {} } as NewItem); on(MINUTE); await w.core.ok(tom, 'items.change', { params: { id: a.id }, body: { version: 1, starts: at(TUE, '20:00'), ends: at(TUE, '21:00') } }); on(MINUTE); await w.core.ok(maya, 'items.remove', { params: { id: b.id }, query: { version: 1 } });
    const { changes, more } = await w.news(); assert.equal(more, 0); assert.deepEqual(changes.map((c) => [c.title, c.item, c.by, c.who, c.gone, c.times]), [['Milk', b.id, 'you', undefined, true, 2], ['Choir', a.id, 'member', 'Tom', undefined, 2]]); assert.match(changes[1]!.say, /“Choir”/);
  }));
  test('the last two days, or since when it’s asked, and thirty days at most', clocked(async (on) => {
    const w = await world(); await w.put({ type: 'task', title: 'Old', data: {} } as NewItem); on(3 * 1440 * MINUTE); await w.put({ type: 'task', title: 'New', data: {} } as NewItem); const titles = async (since?: string) => (await w.news(since)).changes.map((c) => c.title);
    assert.deepEqual(await titles(), ['New']); assert.deepEqual(await titles(MON), ['New', 'Old']); assert.deepEqual(await titles('2027-01-04T10:00:00+01:00'), ['New', 'Old']); assert.equal((await w.news('2020-01-01')).since, new Date(Date.now() - 30 * 1440 * MINUTE).toISOString());
  }));
  test('nothing from a space it wasn’t given, nor that has come from one, nor a file, nor how anybody answered', clocked(async () => {
    const w = await world({ spaces: ['spc_club'] }); await w.put(event('ZEBRA dinner', TUE, '19:00', '20:00', { space: 'spc_home' })); const moved = await w.put(event('ZEBRA trip', TUE, '19:00', '20:00', { space: 'spc_home' })); await w.core.ok(maya, 'items.change', { params: { id: moved.id }, body: { version: 1, space: 'spc_club', title: 'Trip' } });
    await add(w.env, maya, { type: 'document', title: 'ZEBRA.pdf', data: { kind: 'file', file: 'x', mime: 'application/pdf', size: 3 } } as NewItem, { file: true } as never, NOW); await add(w.env, maya, { type: 'document', title: 'ZEBRA lanes', data: { kind: 'route' } } as NewItem, {}, NOW); await w.put(event('Club night', TUE, '19:00', '20:00', { space: 'spc_club' }));
    const r = await w.news(); assert.ok(!JSON.stringify(r).includes('ZEBRA'), JSON.stringify(r)); assert.ok(r.changes.some((c) => c.title === 'Club night')); assert.equal(r.more, 0); assert.ok((await w.news(undefined, maya)).changes.some((c) => c.title === 'ZEBRA.pdf'), 'and it’s there for her');
  }));
  test('a new number of hers is told to one that sees her training, and to nothing else', clocked(async () => {
    const w = await world(); await w.env.DB.prepare("INSERT INTO homes (account, part, at) VALUES ('acc_maya', 'gen1-fitness', 1)").run(); await w.core.ok(maya, 'fitness.number.set', { params: { what: 'ftp', day: MON }, body: { value: 262 } } as never);
    const seen = async (scopes: Actor['scopes']) => JSON.stringify((await w.news(undefined, { ...w.app, scopes } as Actor)).changes.map((c) => c.say)); assert.equal(await seen(['rides:read']), '["Set your FTP from today"]', 'and not what it is'); assert.equal(await seen(['items:read', 'notes:read']), '[]');
  }));
  test('and only of what it may read', clocked(async () => {
    const w = await world({ scopes: ['notes:read'] }); await w.put(event('Choir', TUE, '19:00', '20:00')); await w.put({ type: 'document', title: 'Packing', data: { kind: 'note', body: '<p>Socks</p>' } } as NewItem); await w.put({ type: 'money', title: 'ZEBRA', data: { kind: 'bill', amount: -100, currency: 'GBP' } } as NewItem);
    assert.deepEqual((await w.news()).changes.map((c) => c.title), ['Packing']); const all = await w.news(undefined, claude); assert.deepEqual(all.changes.map((c) => c.title).sort(), ['Choir', 'Packing']);
  }));
});
