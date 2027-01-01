// A week, checked: an assistant says what it would like, InFlite finds the times, and looks again when it's kept. What it can't see is told
// to the person alone: whatever's hidden, the assistant's answers are the same, and that's asked here of two whole worlds.
import test, { describe, mock } from 'node:test'; import assert from 'node:assert/strict';
import { may, type Actor, type NewItem } from '@inflite/contract'; import { background } from '@inflite/server'; import { testActor, tester } from '@inflite/server/testing.ts';
import { handlers } from '../src/handlers.ts'; import { add, at, envWith, home, meteo, online, shared } from './scene.ts';

const NOW = '2027-01-04T09:00:00Z', MINUTE = 60e3, MON = '2027-01-04', TUE = '2027-01-05', WED = '2027-01-06', THU = '2027-01-07', FRI = '2027-01-08', SUN = '2027-01-10';
const maya = testActor({ account: 'acc_maya', name: 'Maya' }), tom = testActor({ account: 'acc_tom', name: 'Tom' }), claude: Actor = { ...maya, via: 'app', access: 'app_claude', app: 'Claude', acts: 'own', known: true, scopes: ['day:read', 'items:read', 'rides:read', 'weather:read', 'plans:write'], fresh: false, spaces: [] };
/** As the front door asks core's own routes: with what the app may read, and no more. */
const sys = (a: Actor): Actor => ({ ...background(a, 'system'), scopes: a.scopes });
const ride = (o: object = {}) => ({ title: 'Long ride', type: 'activity' as const, sport: 'ride' as const, minutes: 120, from: TUE, to: SUN, around: at(TUE, '10:00'), ...o }), dentist = (o: object = {}) => ({ title: 'Dentist', type: 'event' as const, minutes: 45, from: TUE, to: SUN, around: at(TUE, '15:00'), ...o }), post = (o: object = {}) => ({ title: 'Post the parcel', type: 'task' as const, minutes: 15, from: WED, to: SUN, around: at(WED, '09:00'), ...o }), call = (o: object = {}) => ({ title: 'Call the bank', type: 'event' as const, minutes: 30, from: THU, to: SUN, around: at(THU, '11:00'), ...o });
const four = () => [ride(), dentist(), post(), call()], event = (title: string, day: string, from: string, to: string, o: object = {}): NewItem => ({ type: 'event', title, starts: at(day, from), ends: at(day, to), data: {}, ...o }) as NewItem;
async function world(me: Partial<Actor> = {}) {
  const env = envWith(), core = tester('core', handlers, env), app = { ...claude, ...me }; await shared(env, 'spc_home', 'Home', [[maya, 'owner'], [tom, 'edit']]);
  /** Put to her on a card, as each of these is before she says yes on one. */
  const carded = (a: Actor, id: string) => core.call(sys(a), 'plans.shown', { body: { id, how: 'card' } });
  const wish = (things: object[] = four(), a = app) => core.ok(a, 'plans.wish', { body: { title: 'Next week', things } as never }), told = async (a: Actor, id: string, o: object = {}) => { await carded(a, id); const r = await core.call(sys(a), 'plans.keep', { body: { id, how: 'card', ...o } as never }); if (!r.ok) throw new Error(`${r.error.code}: ${r.error.message}`); return { ...r.body as Awaited<ReturnType<typeof keep>>, told: r.tell ?? [] }; };
  const keep = async (id: string, o: object = {}, a = app) => { await carded(a, id); return core.ok(sys(a), 'plans.keep', { body: { id, how: 'card', ...o } as never }); };
  return { env, core, app, wish, keep, told: (id: string, o: object = {}, a = app) => told(a, id, o), move: (id: string, step: string, start: string, a: Actor = app) => core.ok(a, 'plans.move', { params: { id }, body: { step, start } }), titles: async () => (await core.ok(maya, 'items.list', { query: { limit: 100 } })).items.map((i) => i.title).sort(), items: async () => (await core.ok(maya, 'items.list', { query: { limit: 100 } })).items };
}
type World = Awaited<ReturnType<typeof world>>; type Answer = Awaited<ReturnType<World['wish']>>;
const clocked = (run: (on: (ms: number) => void) => Promise<void>) => async () => { mock.timers.enable({ apis: ['Date'], now: Date.parse(NOW) }); try { await run((ms) => mock.timers.setTime(Date.now() + ms)); } finally { mock.timers.reset(); } };
const when = (r: Pick<Answer, 'offers'>, title: string) => r.offers.find((o) => o.title === title)!.times.map((t) => t.start), first = (r: Pick<Answer, 'offers'>, title: string) => when(r, title)[0], keyOf = (r: Answer, title: string) => r.offers.find((o) => o.title === title)!.key;
const refuses = (p: Promise<unknown>, code: RegExp) => assert.rejects(p, code);

describe('what it finds', () => {
  test('a plan of steps at the times it found, which waits', clocked(async () => {
    const w = await world({ spaces: undefined }), r = await w.wish(); assert.equal(r.plan!.state, 'proposed'); assert.equal(r.plan!.checked, true); assert.equal(r.unseen, false); assert.match(r.say, /^4 new things\. None of them clash\./);
    assert.deepEqual(r.plan!.steps.map((s) => [s.id, s.item!.title, s.item!.type, s.item!.starts ?? (s.item!.data as { due: string }).due]), [['1', 'Long ride', 'activity', at(TUE, '10:00')], ['2', 'Dentist', 'event', at(TUE, '15:00')], ['3', 'Post the parcel', 'task', at(WED, '09:00')], ['4', 'Call the bank', 'event', at(THU, '11:00')]]);
    const [spin] = r.plan!.steps; assert.deepEqual(spin!.item!.data, { sport: 'ride', planned: true, minutes: 120 }); assert.equal(spin!.item!.space, 'me'); assert.equal(spin!.item!.ends, at(TUE, '12:00')); assert.deepEqual(await w.titles(), []);
    assert.ok(r.offers.every((o) => o.times.length > 1 && o.times.length < 4)); assert.equal(r.plan!.said, 'Next week');
  }));
  test('it goes round what’s there, and says why', clocked(async () => { const w = await world(); await add(w.env, maya, event('Physio', TUE, '14:45', '16:00')); const r = await w.wish(); assert.notEqual(first(r, 'Dentist'), at(TUE, '15:00')); assert.equal(r.offers.find((o) => o.title === 'Dentist')!.moved, 'busy'); assert.ok(!JSON.stringify(r).includes('Physio')); }));
  test('it goes by how they like things', clocked(async () => {
    const w = await world(); await w.core.ok(maya, 'likes.set', { body: { before: '10:00', clear: [{ days: [2], from: '14:00', to: '17:00' }] } }); const r = await w.wish(); assert.equal(first(r, 'Long ride'), at(TUE, '10:00')); for (const t of ['Dentist', 'Post the parcel']) assert.equal(r.offers.find((o) => o.title === t)!.moved, 'likes', t);
    assert.ok(first(r, 'Post the parcel')! >= at(WED, '10:00')); assert.ok(when(r, 'Dentist').every((x) => x < at(TUE, '14:00') || x >= at(TUE, '17:00')));
  }));
  test('what it asked for twice is one plan', clocked(async (on) => { const w = await world(), a = await w.wish(), b = await w.wish(); assert.deepEqual(b, a); on(11 * MINUTE); assert.notEqual((await w.wish()).plan!.id, a.plan!.id); }));
  test('something with no time is said to have none, and the rest go on', clocked(async () => { const w = await world(); for (const d of [TUE, WED]) await add(w.env, maya, event('Away day', d, '06:00', '22:00')); const r = await w.wish([dentist({ to: WED }), call()]); assert.deepEqual([r.offers[0]!.none, r.offers[0]!.times], ['full', []]); assert.equal(r.plan!.steps.length, 1); assert.match(r.say, /“Dentist”/); const none = await w.wish([dentist({ to: WED })]); assert.equal(none.plan, undefined); assert.equal(none.offers[0]!.none, 'full'); }));
  test('rain and the way there are looked at, and what couldn’t be is said', clocked(async () => {
    const w = await world({ home }); await add(w.env, maya, { type: 'place', title: 'The surgery', data: { lat: 50.83, lon: -.14, saved: true } } as NewItem); const wet = Array.from({ length: 24 }, (_, h) => 24 + h);
    await online((u) => u.pathname.includes('forecast') ? meteo('Europe/London', MON, 10, { wet }) : undefined, async () => {
      const r = await w.wish([ride(), dentist({ where: 'the surgery' }), dentist({ title: 'Haircut', around: at(FRI, '15:00'), where: 'Somewhere on the High Street' })]); assert.equal(r.offers[0]!.moved, 'wet'); assert.notEqual(first(r, 'Long ride')!.slice(0, 10), TUE); assert.ok(r.offers[0]!.times[0]!.sky);
      assert.ok(r.offers[1]!.times[0]!.leave! < r.offers[1]!.times[0]!.start); assert.deepEqual(r.offers[2]!.unchecked, ['travel']); assert.equal((r.plan!.steps.find((s) => s.item!.title === 'Haircut')!.item!.data as { location: string }).location, 'Somewhere on the High Street');
    });
    const blind = await world(), r = await blind.wish([ride(), dentist({ where: 'home' })]); assert.deepEqual(r.offers.map((o) => o.unchecked), [['weather', 'dark'], ['travel']]); assert.match(r.say, /weather/i);
  }));
  test('no more than twenty, and no more than fourteen days', clocked(async () => { const w = await world(); await assert.rejects(w.wish(Array.from({ length: 21 }, () => post()))); await assert.rejects(w.wish([post({ to: '2027-01-20' })])); await assert.rejects(w.wish([post({ from: SUN, to: WED })])); await w.wish([post({ to: '2027-01-19' })]); }));
  test('it needs to be let put things forward', clocked(async () => { const w = await world({ scopes: ['day:read'] }); await refuses(w.wish(), /not_allowed/); }));
});

describe('what it can’t see', () => {
  /** The whole of what one hears, from asking to undoing, in one world. */
  async function hears(hidden: (w: World) => Promise<void>, me: Partial<Actor> = {}) {
    const w = await world(me), out: unknown[] = [], told: string[] = []; await hidden(w); const say = <T>(x: T): T => { out.push(x); return x; }, one = (id: string) => w.core.ok(sys(w.app), 'plans.one', { params: { id } }).then(say), week = (id: string) => w.core.ok(sys(w.app), 'plans.week', { params: { id } }).then(say);
    const r = say(await w.wish([...four(), dentist({ title: 'Lunch', where: 'The Hub', from: FRI, to: FRI, around: at(FRI, '12:00') })])), id = r.plan!.id; await one(id); await week(id); say(await w.wish([...four(), dentist({ title: 'Lunch', where: 'The Hub', from: FRI, to: FRI, around: at(FRI, '12:00') })]));
    const m = say(await w.move(id, '2', when(r, 'Dentist')[1]!)), now = m.plan!.id; await one(now); await one(id); for (const step of ['1', '9']) say(await w.core.call(w.app, 'plans.move', { params: { id: now }, body: { step, start: at(TUE, '10:15') } }));
    // (something it can see comes along since, so that there's a plan of the rest as well)
    await add(w.env, maya, event('Physio', WED, '08:45', '09:30')); const { told: tells, ...k } = await w.told(now); say(k); told.push(...tells.map((t) => t.title)); await one(now); await week(now); const { told: _, ...twice } = await w.told(now); say(twice); await one(k.rest!.id);
    const { told: more, ...rest } = await w.told(k.rest!.id); say(rest); told.push(...more.map((t) => t.title)); if (may(w.app, 'items:read')) { say(await w.core.ok(w.app, 'items.list', { query: { limit: 100 } })); for (const s of k.plan!.results) say(await w.core.ok(w.app, 'items.get', { params: { id: s.item! } })); } say(await w.core.ok(w.app, 'day.get', { query: { from: TUE, days: 7 } as never }));
    say(await w.core.ok(sys(w.app), 'plans.back', { body: { id: now } })); const ids = new Map<string, string>(); return { told, said: JSON.stringify(out, null, 1).replace(/\b([a-z]{3})_[0-9a-z]{20}\b/g, (x, p: string) => { if (!ids.has(x)) ids.set(x, `${p}_${ids.size}`); return ids.get(x)!; }) };
  }
  const HOUSE = async (w: World) => {
    for (const [day, from, to] of [[TUE, '10:30', '11:30'], [TUE, '15:00', '16:00'], [WED, '09:00', '20:00'], [THU, '07:00', '21:00'], [FRI, '12:00', '13:00'], [SUN, '08:00', '18:00']] as const) await add(w.env, tom, event('Birthday tea', day, from, to, { space: 'spc_home' }));
    await add(w.env, tom, { type: 'place', title: 'The Hub', space: 'spc_home', data: { lat: 50.83, lon: -.14, saved: true } } as NewItem);
  };
  test('two worlds, one with a household full of things at those times: it hears the same, byte for byte, and only she’s told', clocked(async () => {
    for (const me of [{ spaces: [] }, { spaces: ['spc_other'], home }, { spaces: undefined, scopes: ['day:read', 'plans:write'] as Actor['scopes'] }]) {
      const quiet = await online(() => undefined, () => hears(async () => {}, me)), full = await online(() => undefined, () => hears(me.spaces ? HOUSE : async (w) => { await add(w.env, maya, { type: 'activity', title: 'Birthday spin', starts: at(TUE, '10:30'), ends: at(TUE, '11:30'), data: { sport: 'ride', planned: true } } as NewItem); }, me));
      // (what it can read may be told apart by its count in a list of what it was let read, and nothing hidden is in one)
      assert.equal(full.said, quiet.said); assert.deepEqual(quiet.told, []); assert.ok(full.told.length > 0, 'she’s told'); assert.ok(!full.said.includes('Birthday')); assert.ok(quiet.said.length > 5000);
    }
  }));
  test('she’s told which and where, and not what: it may be read on a locked phone', clocked(async () => {
    const w = await world(); await add(w.env, tom, event('Birthday tea', TUE, '10:30', '11:30', { space: 'spc_home' })); const { told } = await w.told((await w.wish()).plan!.id); assert.equal(told.length, 1); assert.equal(told[0]!.title, 'Your ride on Tuesday runs into something at Home.'); assert.equal(told[0]!.account, 'acc_maya'); assert.equal(told[0]!.kind, 'reminder'); /* (but for what it's numbered, which is chance) */ assert.ok(!JSON.stringify(told).replace(/[a-z]{3}_\w+/g, '').includes('tea'));
    const all = await world({ spaces: undefined }), r = await all.wish(); assert.deepEqual((await all.told(r.plan!.id)).told, []);
    const own = await world({ spaces: undefined, scopes: ['day:read', 'plans:write'] }); await add(own.env, maya, { type: 'activity', title: 'Hills', starts: at(TUE, '10:30'), ends: at(TUE, '11:30'), data: { sport: 'ride', planned: true } } as NewItem); assert.equal((await own.told((await own.wish()).plan!.id)).told[0]!.title, 'Your ride on Tuesday runs into something else of yours.');
  }));
  test('while it can’t see everything it’s never told that nothing clashes', clocked(async () => {
    const w = await world(), r = await w.wish(); assert.equal(r.unseen, true); assert.ok(!r.say.includes('None of them clash')); assert.match(r.say, /None clash with what Claude can see\. I can’t see your shared spaces, so check these against them\./);
    // (and that's so of someone who shares nothing, or whether there's anything there would be plain)
    const alone = await world(); await alone.env.DB.prepare('DELETE FROM members').run(); assert.deepEqual((await alone.wish()).say, r.say); const blind = await world({ spaces: undefined, scopes: ['plans:write'] }), b = await blind.wish(); assert.equal(b.unseen, true); assert.match(b.say, /I can’t see what’s in your day/);
  }));
  test('without the weather it can’t work out where she lives, or what she likes without her day', clocked(async () => {
    const at2 = { label: 'Lewes', lat: 50.874, lon: .008 }, north = { label: 'Wick', lat: 58.44, lon: -3.09 }, things = [ride({ around: at(TUE, '15:00') }), dentist({ where: 'Lewes' }), dentist({ title: 'Haircut', where: 'Wick', around: at(WED, '15:00') }), dentist({ title: 'Vet', where: 'home', around: at(THU, '15:00') }), dentist({ title: 'Cuttings', where: 'The surgery', around: at(FRI, '15:00') })], sky = (u: URL) => u.pathname.includes('forecast') ? meteo('Europe/London', MON, 10, {}) : undefined;
    const from = async (home: object | undefined, scopes: Actor['scopes'], likes = false) => { const w = await world({ home, scopes } as Partial<Actor>); await add(w.env, maya, { type: 'place', title: 'The surgery', data: { lat: 50.83, lon: -.14, saved: true } } as NewItem); if (likes) await w.core.ok(maya, 'likes.set', { body: { before: '11:00', clear: [{ days: [2], from: '14:00', to: '17:00' }] } }); const { plan, ...r } = await online(sky, () => w.wish(things)); return { r: JSON.stringify([plan!.steps, r]), offers: r.offers }; };
    for (const scopes of [['plans:write'], ['items:read', 'plans:write'], ['day:read', 'items:read', 'plans:write']] as Actor['scopes'][]) { const a = await from(at2, scopes); assert.equal((await from(north, scopes)).r, a.r); assert.equal((await from(undefined, scopes)).r, a.r); assert.ok(a.offers.every((o) => o.times.every((t) => !t.leave && !t.sky))); assert.deepEqual(a.offers[1]!.unchecked, ['travel']); }
    assert.ok((await from(at2, claude.scopes)).offers[4]!.times[0]!.leave, 'and with it, it has the way there'); const blind: Actor['scopes'] = ['items:read', 'weather:read', 'plans:write']; assert.equal((await from(at2, blind, true)).r, (await from(at2, blind)).r);
  }));
  test('let know when she’s busy, it has the times and nothing else', clocked(async () => {
    const w = await world({ busy: true }); await add(w.env, tom, event('Birthday tea', TUE, '10:00', '12:00', { space: 'spc_home', data: { location: 'Grandad’s' } })); await add(w.env, maya, event('Physio', TUE, '14:45', '16:00')); const r = await w.wish(); assert.equal(r.unseen, false); assert.equal(r.offers[0]!.moved, 'busy'); assert.notEqual(first(r, 'Long ride'), at(TUE, '10:00')); assert.match(r.say, /None of them clash/);
    const gaps = await w.core.ok(w.app, 'day.gaps', { query: { from: TUE, to: TUE, minutes: 60 } as never }), k = await w.keep(r.plan!.id); assert.ok(gaps.gaps.every((g) => g.end <= at(TUE, '10:00') || g.start >= at(TUE, '12:00'))); for (const x of [r, gaps, k]) for (const word of ['Birthday', 'Grandad', 'Tom', 'Home', 'spc_', 'acc_']) assert.ok(!JSON.stringify(x).includes(word), word);
    const off = await world(); await add(off.env, tom, event('Birthday tea', TUE, '10:00', '12:00', { space: 'spc_home' })); assert.equal((await off.core.ok(off.app, 'day.gaps', { query: { from: TUE, to: TUE, minutes: 60 } as never })).gaps.length, 1);
  }));
  test('a yes on a card is only for one that was put to her on a card, and what’s offered again is asked about again', clocked(async () => {
    const w = await world(), keep = (id: string, o: Partial<Actor> = {}) => w.core.ok(sys({ ...w.app, ...o }), 'plans.keep', { body: { id, how: 'card' } } as never), on = (id: string, how: 'card' | 'link') => w.core.ok(sys(w.app), 'plans.shown', { body: { id, how } });
    const one = (await w.wish()).plan!.id; assert.equal((await keep(one)).state, 'proposed', 'never put to her'); await on(one, 'card'); for (const o of [{ known: false }, { held: 'person' as const }]) assert.equal((await keep(one, o)).state, 'proposed'); assert.deepEqual(await w.titles(), []);
    await add(w.env, maya, event('Physio', TUE, '14:45', '16:00')); const { rest, state } = await keep(one); assert.equal(state, 'part-done'); assert.equal((await keep(rest!.id)).state, 'proposed', 'at new times'); assert.ok(!(await w.titles()).includes('Dentist')); await on(rest!.id, 'link'); await on(rest!.id, 'card'); assert.equal((await keep(rest!.id)).state, 'proposed', 'as a link'); assert.ok(!(await w.titles()).includes('Dentist'));
  }));
  test('core won’t guess what an app may read', clocked(async () => { const w = await world(), r = await w.wish(), real = console.error; console.error = () => {}; try { await refuses(w.core.ok(background(w.app, 'system'), 'plans.keep', { body: { id: r.plan!.id, how: 'card' } }), /broken/); } finally { console.error = real; } assert.deepEqual(await w.titles(), []); }));
});

describe('keeping it', () => {
  test('four things, one a ride, by a yes on the card', clocked(async () => { const w = await world(), r = await w.wish(), k = await w.keep(r.plan!.id); assert.deepEqual([k.state, k.once, k.did.length, k.rest, k.offers], ['done', 2, 4, undefined, undefined]); assert.deepEqual(await w.titles(), ['Call the bank', 'Dentist', 'Long ride', 'Post the parcel']); }));
  test('a yes on the card is only for what it may do, from one that may ask there, with all of it said', clocked(async () => {
    const w = await world(), r = await w.wish(), none = async (a: World['app'] = w.app) => { const k = await w.keep(r.plan!.id, {}, a); assert.deepEqual([k.state, k.did], ['proposed', []]); assert.deepEqual(await w.titles(), []); }; await none({ ...w.app, acts: 'ask' }); const set = (to: number | null) => w.env.DB.prepare('UPDATE plans SET whole = ?2 WHERE id = ?1').bind(r.plan!.id, to).run(), whole = (id: string) => w.env.DB.prepare('SELECT whole FROM plans WHERE id = ?1').bind(id).first<number>('whole');
    assert.equal(await whole(r.plan!.id), 1); await set(0); await none(); await set(1); const m = await w.move(r.plan!.id, '2', when(r, 'Dentist')[1]!); assert.equal(await whole(m.plan!.id), 1, 'one in its place has it as well'); assert.equal((await w.keep(m.plan!.id, {}, { ...w.app, acts: 'chat' })).state, 'done');
  }));
  test('when adding stops halfway she’s told of what was added, and the rest is kept', clocked(async () => {
    const real = console.error; console.error = () => {}; try {
      const w = await world(), r = await w.wish(), down = (title: string) => w.env.DB.prepare(`CREATE TRIGGER down BEFORE INSERT ON items WHEN new.title = '${title}' BEGIN SELECT RAISE(ABORT, 'down'); END`).run(), up = () => w.env.DB.prepare('DROP TRIGGER down').run(); await add(w.env, tom, event('Birthday tea', TUE, '10:30', '11:30', { space: 'spc_home' })); await add(w.env, maya, event('Physio', TUE, '14:45', '16:00'));
      await down('Post the parcel'); const k = await w.told(r.plan!.id); assert.deepEqual([k.state, k.did], ['part-done', ['1']]); assert.deepEqual(k.told.map((t) => t.title), ['Your ride on Tuesday runs into something at Home.']); assert.deepEqual(k.rest!.steps.map((s) => s.item!.title).sort(), ['Call the bank', 'Dentist', 'Post the parcel']); assert.deepEqual(k.offers!.map((o) => o.title), ['Dentist', 'Post the parcel', 'Call the bank']);
      await up(); const again = await w.told(r.plan!.id); assert.deepEqual([again.told, again.rest!.id], [[], k.rest!.id]); assert.equal((await w.keep(k.rest!.id)).state, 'done'); assert.deepEqual(await w.titles(), ['Birthday tea', 'Call the bank', 'Dentist', 'Long ride', 'Physio', 'Post the parcel']);
      // (none of it, and it’s all still there to say yes to)
      const v = await world(), q = await v.wish([post()]); await v.env.DB.prepare("CREATE TRIGGER down BEFORE INSERT ON items BEGIN SELECT RAISE(ABORT, 'down'); END").run(); await refuses(v.keep(q.plan!.id), /broken/); await v.env.DB.prepare('DROP TRIGGER down').run(); const now = await v.keep(q.plan!.id); assert.deepEqual([now.state, now.rest, now.offers], ['done', undefined, undefined]);
    } finally { console.error = real; }
  }));
  test('if InFlite itself stops halfway, asking again tells her and keeps the rest', clocked(async (on) => {
    const w = await world(), r = await w.wish(), db = w.env.DB; await add(w.env, tom, event('Birthday tea', TUE, '10:30', '11:30', { space: 'spc_home' })); const real = console.error; console.error = () => {};
    // (what's left when it goes in the middle: the first is added, and nothing after it is written)
    try { await db.prepare("CREATE TRIGGER down BEFORE INSERT ON items WHEN new.title = 'Dentist' BEGIN SELECT RAISE(ABORT, 'down'); END").run(); await db.prepare("CREATE TRIGGER gone BEFORE UPDATE OF results ON plans WHEN new.results <> '[]' BEGIN SELECT RAISE(ABORT, 'down'); END").run(); await w.keep(r.plan!.id).catch(() => {}); } finally { console.error = real; await db.prepare('DROP TRIGGER down').run(); await db.prepare('DROP TRIGGER gone').run(); }
    assert.deepEqual(await w.titles(), ['Birthday tea', 'Long ride']); on(MINUTE); const k = await w.told(r.plan!.id); assert.deepEqual([k.state, k.did, k.told.length, k.rest!.steps.length], ['part-done', ['1'], 1, 3]); assert.equal((await w.keep(k.rest!.id)).state, 'done'); assert.equal((await w.titles()).length, 5); assert.equal((await w.told(r.plan!.id)).told.length, 0);
  }));
  test('on a card, by the same rule as any other plan: not while a training plan would make way, and not when its words were cut', clocked(async () => {
    const w = await world(), chat = (await w.wish()).plan!.id; assert.deepEqual((await w.keep(chat, { how: 'card' })).once, 2);
    const x = await world(), id = (await x.wish()).plan!.id; await x.core.env.DB.prepare('UPDATE plans SET whole = 0 WHERE id = ?1').bind(id).run(); assert.equal((await x.keep(id, { how: 'card' })).state, 'proposed'); assert.deepEqual(await x.titles(), []);
  }));
  test('at once, only what may be done at once: a ride waits', clocked(async () => { const w = await world(), r = await w.wish(); assert.equal((await w.keep(r.plan!.id, { how: 'once' })).state, 'proposed'); assert.deepEqual(await w.titles(), []); const own = await w.keep(r.plan!.id, { how: 'once', steps: ['2', '3'] }); assert.deepEqual([own.state, own.once, own.did], ['part-done', 1, ['2', '3']]); assert.deepEqual(await w.titles(), ['Dentist', 'Post the parcel']); }));
  test('one that doesn’t fit any more is offered again, and the rest are kept', clocked(async () => {
    const w = await world(), r = await w.wish(); await add(w.env, maya, event('Physio', TUE, '14:45', '16:00')); const k = await w.keep(r.plan!.id); assert.deepEqual([k.state, k.did], ['part-done', ['1', '3', '4']]); assert.deepEqual(await w.titles(), ['Call the bank', 'Long ride', 'Physio', 'Post the parcel']);
    assert.deepEqual([k.rest!.state, k.rest!.steps.length, k.rest!.steps[0]!.item!.title, k.offers!.length, k.offers![0]!.moved], ['proposed', 1, 'Dentist', 1, 'busy']); assert.notEqual(k.rest!.steps[0]!.item!.starts, at(TUE, '15:00')); assert.equal(k.rest!.steps[0]!.item!.starts, k.offers![0]!.times[0]!.start);
    // (it's a plan by itself: what was kept is what the first one says)
    const one = await w.core.ok(sys(w.app), 'plans.one', { params: { id: r.plan!.id } }); assert.deepEqual([one.state, one.did], ['part-done', ['1', '3', '4']]); assert.equal((await w.keep(r.plan!.id)).rest!.id, k.rest!.id); assert.equal((await w.titles()).length, 4); assert.equal((await w.keep(k.rest!.id)).state, 'done'); assert.equal((await w.titles()).length, 5);
    const row = await w.env.DB.prepare('SELECT app, app_name, by, wishes FROM plans WHERE id = ?1').bind(k.rest!.id).first<Record<string, string>>(); assert.deepEqual([row!.app, row!.app_name, row!.by], ['app_claude', 'Claude', 'app']); assert.ok(row!.wishes);
  }));
  test('when none of it fits it’s all offered again, and nothing’s added', clocked(async () => { const w = await world(), r = await w.wish([dentist()]); await add(w.env, maya, event('Physio', TUE, '14:45', '16:00')); const k = await w.keep(r.plan!.id); assert.deepEqual([k.state, k.did], ['proposed', []]); assert.deepEqual(await w.titles(), ['Physio']); assert.equal(k.rest!.steps[0]!.item!.title, 'Dentist'); assert.equal((await w.keep(k.rest!.id)).state, 'done'); }));
  test('two yeses at once add nothing twice: of one plan, or of two for the same time', clocked(async () => {
    const w = await world(), r = await w.wish(), both = await Promise.all([w.keep(r.plan!.id), w.keep(r.plan!.id)]); assert.deepEqual(both.map((k) => k.did.length), [4, 4]); assert.equal((await w.titles()).length, 4);
    const v = await world(), a = await v.wish([dentist()]), b = await v.wish([dentist({ title: 'Vet' })]); assert.equal(first(a, 'Dentist'), first(b, 'Vet')); const [x, y] = await Promise.all([v.keep(a.plan!.id), v.keep(b.plan!.id)]); assert.equal(x.did.length + y.did.length, 1); assert.equal((await v.titles()).length, 1); assert.equal([x, y].filter((k) => k.rest).length, 1);
  }));
  test('what was left unticked is left', clocked(async () => { const w = await world(), r = await w.wish(), k = await w.keep(r.plan!.id, { steps: ['2'] }); assert.deepEqual([k.did, k.rest], [['2'], undefined]); assert.deepEqual(await w.titles(), ['Dentist']); await refuses(w.keep((await w.wish([post()])).plan!.id, { steps: ['7'] }), /bad_request/); }));
  test('another app’s isn’t there, and one with no times of InFlite’s is done as any is', clocked(async () => {
    const w = await world(), r = await w.wish(), other = { ...w.app, access: 'app_other', app: 'Other' }; await refuses(w.keep(r.plan!.id, {}, other), /not_found/); await refuses(w.core.ok(sys(other), 'plans.week', { params: { id: r.plan!.id } }), /not_found/); await refuses(w.core.ok(w.app, 'plans.keep' as never, { body: { id: r.plan!.id, how: 'card' } } as never), /not_found/);
    const { plan } = await w.core.ok(w.app, 'plans.make', { body: { title: 'x', steps: [{ id: 'a', do: 'create', say: 'x', item: { type: 'task', title: 'Milk', space: 'me', data: {} } }] } as never }); assert.equal((await w.keep(plan.id, { how: 'once' })).state, 'done');
  }));
});

describe('moving one', () => {
  test('to a time on offer, with the others worked out again', clocked(async () => {
    const w = await world(), r = await w.wish(), to = when(r, 'Dentist')[1]!, m = await w.move(r.plan!.id, '2', to); assert.notEqual(m.plan!.id, r.plan!.id); assert.equal(first(m, 'Dentist'), to); assert.equal(m.plan!.steps.find((s) => s.id === '2')!.item!.starts, to); assert.equal(first(m, 'Long ride'), first(r, 'Long ride')); assert.deepEqual(m.offers.map((o) => o.key), ['1', '2', '3', '4']);
    const day = to.slice(0, 10), span = m.offers.find((o) => o.title === 'Dentist')!.times[0]!; for (const o of m.offers) if (o.title !== 'Dentist') for (const t of o.times) if (t.start.slice(0, 10) === day) assert.ok(t.end <= span.start || t.start >= span.end, o.title);
    assert.equal((await w.core.ok(sys(w.app), 'plans.one', { params: { id: r.plan!.id } })).plan!.id, m.plan!.id); assert.equal((await w.keep(m.plan!.id)).state, 'done'); const it = (await w.items()).find((i) => i.title === 'Dentist')!; assert.equal(it.starts, to);
  }));
  test('a time that wasn’t offered is refused, in the same words whatever’s there', clocked(async () => { const w = await world(), r = await w.wish(), say = async (start: string, step = '2') => { const x = await w.core.call(w.app, 'plans.move', { params: { id: r.plan!.id }, body: { step, start } }); return x.ok ? 'ok' : `${x.error.code} ${x.error.message}`; }; const a = await say(at(TUE, '03:00')); assert.match(a, /^bad_request/); assert.equal(await say(at(FRI, '19:45')), a); assert.equal(await say(when(r, 'Dentist')[1]!, '1'), a); }));
  test('another app’s is not there, and one she’s changed is hers', clocked(async () => {
    const w = await world(), r = await w.wish(), to = when(r, 'Dentist')[1]!; await refuses(w.move(r.plan!.id, '2', to, { ...w.app, access: 'app_other' }), /not_found/); await refuses(w.move(r.plan!.id, '2', to, tom), /not_found/);
    const hers = await w.move(r.plan!.id, '2', to, maya); assert.equal(first(hers, 'Dentist'), to); await refuses(w.move(r.plan!.id, '2', to), /changed_elsewhere/); await refuses(w.move(hers.plan!.id, keyOf(hers, 'Dentist'), first(hers, 'Dentist')!), /not_found/); assert.equal((await w.move(hers.plan!.id, keyOf(hers, 'Dentist'), when(hers, 'Dentist')[1]!, maya)).plan!.state, 'proposed');
  }));
  test('the same move asked for twice is made once', clocked(async () => { const w = await world(), r = await w.wish(), to = when(r, 'Dentist')[1]!, a = await w.move(r.plan!.id, '2', to), b = await w.move(r.plan!.id, '2', to); assert.equal(b.plan!.id, a.plan!.id); await refuses(w.move(r.plan!.id, '2', when(r, 'Dentist')[2]!), /changed_elsewhere/); }));
  test('a time that’s gone since stays where it was, with new ones to choose from', clocked(async () => { const w = await world(), r = await w.wish(), to = when(r, 'Dentist')[1]!; await add(w.env, maya, { type: 'event', title: 'Physio', starts: to, ends: new Date(Date.parse(to) + 60 * MINUTE).toISOString(), data: {} } as NewItem); const m = await w.move(r.plan!.id, '2', to); assert.equal(first(m, 'Dentist'), first(r, 'Dentist')); assert.ok(!when(m, 'Dentist').includes(to)); }));
  test('one put in its place with times InFlite didn’t choose has none to choose from', clocked(async () => { const w = await world(), r = await w.wish(), to = when(r, 'Dentist')[1]!, { plan } = await w.core.ok(w.app, 'plans.make', { body: { title: 'Mine', instead: r.plan!.id, steps: [{ id: 'a', do: 'create', say: 'x', item: { type: 'task', title: 'Milk', space: 'me', data: {} } }] } as never }); await refuses(w.move(r.plan!.id, '2', to), /changed_elsewhere/); await refuses(w.move(plan.id, 'a', to), /cannot/); const again = await w.wish(); assert.ok(again.plan && again.plan.id !== r.plan!.id && again.plan.id !== plan.id, 'what was changed for another isn’t what it asks for now'); }));
  test('one that’s been answered can’t be', clocked(async () => { const w = await world(), r = await w.wish(); await w.keep(r.plan!.id); await refuses(w.move(r.plan!.id, '2', when(r, 'Dentist')[1]!), /already_done/); }));
});

test('what’s put forward while a job’s on is the job’s, by whichever way it came in, and is still left an hour after', clocked(async (on) => {
  const w = await world(), now = Date.now(); await w.env.DB.prepare("INSERT INTO runs (id, job, account, app, app_name, started, waits) VALUES ('run_1', 'job_1', 'acc_maya', 'app_claude', 'Claude', ?1, ?2)").bind(now, now + 4 * 60 * MINUTE).run(); const other = await w.wish([dentist({ title: 'Vet' })], { ...w.app, access: 'app_other', app: 'Other' });
  const r = await w.wish(), { plan } = await w.core.ok(w.app, 'plans.make', { body: { title: 'x', steps: [{ id: 'a', do: 'create', say: 'x', item: { type: 'task', title: 'Milk', space: 'me', data: {} } }] } as never }), runs = async () => Object.fromEntries((await w.core.ok(maya, 'plans.list')).plans.map((p) => [p.id, p.run])); assert.deepEqual(await runs(), { [r.plan!.id]: 'run_1', [plan.id]: 'run_1', [other.plan!.id]: undefined });
  on(MINUTE); await w.env.DB.prepare('UPDATE runs SET ended = ?1, waits = ?2').bind(Date.now(), Date.now() + 60 * MINUTE).run(); on(61 * MINUTE); for (const id of [r.plan!.id, plan.id]) for (const how of ['once', 'card'] as const) assert.equal((await w.keep(id, { how })).state, 'proposed'); assert.deepEqual(await w.titles(), []); const next = await w.wish([dentist({ title: 'Haircut' })]); assert.equal((await runs())[next.plan!.id], undefined);
}));
test('how many another app has waiting is nothing to this one', clocked(async () => {
  const w = await world(), fill = (app: string) => w.env.DB.prepare("INSERT INTO plans (id, account, title, steps, state, results, created, updated, by, app) SELECT ?1 || value, 'acc_maya', 'x', '[]', 'proposed', '[]', ?2, ?2, 'app', ?1 FROM generate_series(1, 50)").bind(app, Date.now()).run().catch(async () => { for (let i = 0; i < 50; i++) await w.env.DB.prepare("INSERT INTO plans (id, account, title, steps, state, results, created, updated, by, app) VALUES (?1, 'acc_maya', 'x', '[]', 'proposed', '[]', ?2, ?2, 'app', ?3)").bind(`${app}${i}`, Date.now(), app).run(); });
  await fill('app_other'); assert.ok((await w.wish([post()])).plan); await fill('app_claude'); await refuses(w.wish([dentist()]), /cannot/);
}));
test('times found in a job are left by that job; once it’s finished the app neither moves them nor keeps them, and she may', clocked(async () => {
  const w = await world(), job = { ...w.app, waits: true, job: 'run_1' }, r = await w.wish(four(), job), id = r.plan!.id, key = keyOf(r, 'Long ride'), runs = async () => (await w.core.ok(maya, 'plans.list')).plans.filter((p) => p.state === 'proposed').map((p) => p.run); assert.deepEqual(await runs(), ['run_1']);
  const m = await w.move(id, key, when(r, 'Long ride')[1]!, job); assert.deepEqual(await runs(), ['run_1']); const now = m.plan!.id, was = first(m, 'Long ride');
  await refuses(w.move(now, key, when(m, 'Long ride')[1]!), /cannot/); const full = first(m, 'Dentist')!.slice(0, 10), free = when(m, 'Long ride').find((t) => t !== was && t.slice(0, 10) !== full)!; await add(w.env, maya, event('Physio', full, '00:00', '23:00')); const k = await w.keep(now); assert.equal(k.state, 'proposed'); assert.equal(k.plan?.id, now); assert.deepEqual(await runs(), ['run_1']); assert.deepEqual(await w.titles(), ['Physio']);
  const hers = await w.move(now, key, free, maya); assert.equal(first(hers, 'Long ride'), free); assert.deepEqual(await runs(), ['run_1']);
}));

describe('for her alone', () => {
  const see = { id: 'app_claude', scopes: claude.scopes as never, spaces: [] as string[] };
  test('what it runs into, with what it is', clocked(async (on) => {
    const w = await world(); await add(w.env, tom, event('Birthday tea', TUE, '10:30', '11:30', { space: 'spc_home' })); const r = await w.wish(), of = (app = see, a: Actor = maya) => w.core.ok(background(a, 'system'), 'plans.clashes', { body: { id: r.plan!.id, apps: [app] } });
    assert.deepEqual((await of()).clashes, [{ step: '1', space: 'Home', title: 'Birthday tea', start: at(TUE, '10:30') }]); on(MINUTE); await add(w.env, maya, event('Physio', TUE, '15:00', '16:00'), {}, Date.now()); assert.deepEqual((await of()).clashes[1], { step: '2', space: '', title: 'Physio', start: at(TUE, '15:00'), seen: true, since: true });
    // (one that was there first wasn't added since, whatever's put over it)
    const { plan } = await w.core.ok(w.app, 'plans.make', { body: { title: 'Vet', steps: [{ id: 'a', do: 'create', say: 'x', item: { type: 'event', title: 'Vet', space: 'me', starts: at(TUE, '15:15'), ends: at(TUE, '15:45'), data: {} } }] } as never }); assert.deepEqual((await w.core.ok(background(maya, 'system'), 'plans.clashes', { body: { id: plan.id, apps: [see] } })).clashes, [{ step: 'a', space: '', title: 'Physio', start: at(TUE, '15:00'), seen: true }]);
    assert.deepEqual((await w.core.ok(background(maya, 'system'), 'plans.clashes', { body: { id: r.plan!.id, apps: [] } })).clashes.map((x) => x.seen), [undefined, undefined], 'one that’s been ended sees nothing'); await refuses(of(see, tom), /not_found/); await refuses(w.core.ok(w.app, 'plans.clashes' as never, { body: { id: r.plan!.id, apps: [see] } } as never), /not_found/);
  }));
  test('what was checked, and what Claude had first', clocked(async () => {
    const w = await world(); await add(w.env, maya, event('Physio', TUE, '14:45', '16:00')); const r = await w.wish(), c = await w.core.ok(maya, 'plans.checked', { params: { id: r.plan!.id } }), d = c.things.find((t) => t.title === 'Dentist')!; assert.deepEqual([c.unseen, c.from, c.to, c.things.length], [true, TUE, SUN, 4]); assert.deepEqual([d.had, d.why, d.into], [at(TUE, '15:00'), ['busy'], { title: 'Physio', start: at(TUE, '14:45') }]); assert.equal(c.things.find((t) => t.title === 'Long ride')!.had, undefined);
    await refuses(w.core.ok(w.app, 'plans.checked', { params: { id: r.plan!.id } }), /not_allowed/); await refuses(w.core.ok(tom, 'plans.checked', { params: { id: r.plan!.id } }), /not_found/); const out = await w.core.ok(background(maya, 'system'), 'core.export') as unknown as { plans: { wishes?: unknown }[] }; assert.ok(out.plans[0]!.wishes);
  }));
});
