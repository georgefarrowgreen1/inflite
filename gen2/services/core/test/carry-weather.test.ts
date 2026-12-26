// Weather's places coming across, against the older Weather as staging has it (tools/older/weather.mjs): each comes once,
// nothing's seen until all of it can be, and what they do here afterwards is never undone.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import type { Actor, AnswerOf, Item } from '@inflite/contract'; import { background } from '@inflite/server'; import { tester } from '@inflite/server/testing.ts';
import { older } from '../../../tools/older/index.mjs'; import * as weather from '../../../tools/older/weather.mjs';
import { handlers } from '../src/handlers.ts'; import { giveBack, oldNotify, olderOf, type OldNotify } from '../src/weather/older.ts'; import { keyAt, keysHere } from '../src/weather/places.ts';
import { ada, envWith, home, maya, online, tom } from './scene.ts';
type Said = AnswerOf<'carry.run'>; type Kept = { ver: number; data: { places: unknown[]; settings: Record<string, unknown> | null; notify: OldNotify; iflDefaults?: unknown } };
const people = { maya, tom, ada }, DOWN = { code: 'source_down' }, now = Date.now();

async function across(who: keyof typeof people = 'maya', o: Partial<Actor> = {}) {
  const old = older({ weather }); await old.order({ area: 'weather', do: 'fill' }); const env = envWith({ GEN1: old }), db = env.DB, core = tester('core', handlers, env), me: Actor = { ...people[who], gen1: await old.as(who), ...o }, asks: string[] = [], fetch = old.fetch;
  old.fetch = (r, init) => { asks.push(`${init?.method ?? 'GET'} ${new URL(String(r)).pathname}`); return fetch(r, init); };
  const run = (to: 'copy' | 'here' | 'back' = 'here') => core.ok(background(me, 'connector'), 'carry.run', { body: { area: 'weather', to } });
  /** All the way, as live takes it: what's the account's is put there, and it's asked again at once for as long as it says so. */
  const go = async (to: 'copy' | 'here' = 'here') => { for (let n = 0; n < 12; n++) { const a = await run(to); Object.assign(me, a.account); if (a.next !== 0) return a; } throw new Error('it never ends'); };
  const items = async () => (await core.ok(me, 'items.list', { query: { type: 'place', limit: 100 } })).items, titles = async () => (await items()).map((i) => i.title).sort(), rows = async (sql: string) => (await db.prepare(sql).all<Record<string, unknown>>()).results;
  const save = async (title: string, lat: number, lon: number) => (await core.ok(me, 'items.make', { body: { type: 'place', title, data: { lat, lon, saved: true } } })).item, drop = (i: Item) => core.ok(me, 'items.remove', { params: { id: i.id }, query: { version: i.version } });
  const listed = async () => (await online(() => undefined, () => core.ok(me, 'weather.places'))).places, box = old.state('weather'), kept = () => box.get<Kept>(`${who}/kept`)!, edit = (f: (d: Kept['data']) => void) => { const k = kept() ?? { ver: 0, data: { places: [], settings: {}, notify: { places: [], brief: null, briefAt: '07:00', email: { warn: false, brief: false } } } }; f(k.data); box.put(`${who}/kept`, { ver: k.ver + 1, data: k.data }); };
  return { old, env, db, core, me, asks, run, go, items, titles, rows, save, drop, listed, kept, edit, state: async () => (await rows('SELECT state FROM crossings'))[0]?.state, said: async () => (await core.ok(me, 'journal.list')).entries.map((e) => e.say), chosen: async () => JSON.parse((await db.prepare('SELECT data FROM weather_choices').first<string>('data')) ?? 'null') as Record<string, string[]> | null };
}
type World = Awaited<ReturnType<typeof across>>;
const ROOFS = [{ id: 'z1', name: 'Roof', lat: 50.87, lon: .01, place: 'Lewes', faces: 's', pitch: 35, kw: 3.6 }, { id: 'z2', name: 'Shed', lat: 50.87, lon: .01, place: 'Lewes', faces: 'w', pitch: 20, kw: 1.2 }];
const sides = (a: Said) => a.parts.map((p) => [p.there, p.here]), LONG = weather.PLACES[3]!.name, FIVE = ['56.68, -5.10', 'Taveuni', 'Whitby', 'Whitby harbour', LONG].sort();

test('it all comes: home and units where there were none, and a place here for each of the others', async () => {
  const w = await across(), a = await w.go(); assert.deepEqual([a.state, sides(a), a.stuck, a.next], ['on', [[6, 6]], 0, null]); assert.deepEqual(w.me.home, { label: 'Lewes', lat: 50.8739, lon: .0088 }); assert.deepEqual(w.me.units, { temp: 'f', speed: 'mph', rain: 'mm', distance: 'mi', pressure: 'hpa' });
  assert.deepEqual(await w.titles(), FIVE); for (const i of await w.items()) { assert.ok(i.type === 'place' && i.data.saved && i.source === 'inflite' && i.space === 'me' && i.ref === undefined, i.title); } const line = (await w.items()).find((i) => i.title === 'Taveuni')!; assert.equal(line.type === 'place' && line.data.lon, 179.999, 'as exactly as it was');
  assert.deepEqual(await w.said(), ['Brought 5 places from the older InFlite'], 'and one line says so'); assert.deepEqual(await w.chosen(), { rain: [], warn: [], outings: ['run', 'walk', 'ride', 'swim'], also: ['washing', 'sunset'], roofs: ROOFS, page: { order: ['map'], off: [] } }); assert.deepEqual(w.old.noted(), {}); assert.ok(w.asks.every((x) => x === 'GET /api/weather/me'), 'and nothing there is touched');
  const { kept, revision, counted } = (await w.rows('SELECT kept, revision, counted FROM crossings'))[0]!; assert.deepEqual([JSON.parse(kept as string), revision, JSON.parse(counted as string)], [{ settings: w.kept().data.settings }, 7, { there: 6, here: 6 }], 'their settings are kept whole, solar panels and all');
  assert.deepEqual(a.left, ['The older Weather still tells you of rain and warnings, until you have InFlite do it. That’s in Weather here.', 'The older Weather still tells you when the sun’s coming out on your solar panels, until you have InFlite do it. That’s in Weather here, under Solar panels.']);
});
test('copying twice brings nothing twice', async () => { const w = await across(); await w.go(); const had = await w.items(); for (let i = 0; i < 3; i++) assert.deepEqual(sides(await w.go()), [[6, 6]]); assert.deepEqual(await w.items(), had); assert.equal((await w.said()).length, 1); });
test('nothing shows until it’s switched', async () => {
  const w = await across(); for (let n = 0; ; n++) { const a = await w.run(); Object.assign(w.me, a.account); if (a.state === 'on') break; assert.ok(n < 6); assert.deepEqual([await w.items(), await w.said(), await w.chosen()], [[], [], null], `after ${n + 1}`); assert.equal(a.next, 0); }
  assert.equal((await w.items()).length, 5);
});
test('asked only to copy, it never switches, and what was copied goes on from there', async () => {
  const w = await across(), a = await w.go('copy'); assert.deepEqual([a.state, sides(a), a.next], ['checked', [[6, 6]], null]); for (let i = 0; i < 3; i++) assert.equal((await w.run('copy')).state, 'checked'); assert.deepEqual(await w.items(), []); assert.equal((await w.go()).state, 'on'); assert.equal((await w.run('copy')).state, 'on', 'nor goes back');
});
test('something changed there while it was being copied: it’s copied again before it’s switched', async () => {
  const w = await across(); await w.go('copy'); w.edit((d) => { d.places.splice(1, 1); d.places.push({ name: 'Keswick', region: '', lat: 54.6, lon: -3.13 }); }); const a = await w.run(); assert.deepEqual([a.state, a.next], ['checked', 0]); assert.equal((await w.go()).state, 'on'); assert.deepEqual(await w.titles(), [...FIVE.filter((t) => t !== 'Whitby'), 'Keswick'].sort());
});
test('a place removed here isn’t brought back, and is said', async () => {
  const w = await across(); await w.go(); await w.drop((await w.items()).find((i) => i.title === 'Taveuni')!); let a = await w.go(); assert.deepEqual([a.state, sides(a)], ['on', [[5, 5]]]); assert.ok(a.left.includes('1 you’ve removed here is left out.'), a.left.join(' ')); assert.ok(!(await w.titles()).includes('Taveuni'));
  await w.run('back'); a = await w.go(); assert.deepEqual([a.state, sides(a), (await w.items()).length], ['on', [[5, 5]], 4], 'and going back and coming again doesn’t either');
});
test('a place taken off here is one they’ve removed, though it’s kept: it doesn’t count, and nothing looks unfinished', async () => {
  const w = await across(); await w.go(); const i = (await w.items()).find((x) => x.title === 'Taveuni')!, saved = async (saved: boolean) => { const { version } = (await w.items()).find((x) => x.id === i.id)!; await w.core.ok(w.me, 'items.change', { params: { id: i.id }, body: { version, data: { saved } } }); };
  await saved(false); let a = await w.go(); assert.deepEqual([a.state, a.next, sides(a)], ['on', null, [[5, 5]]]); assert.ok(a.left.includes('1 you’ve removed here is left out.'), a.left.join(' ')); await w.run('back'); a = await w.go(); assert.deepEqual([a.state, sides(a), (await w.items()).length], ['on', [[5, 5]], 5]); await saved(true); a = await w.go(); assert.deepEqual([sides(a), a.left.some((l) => /removed/.test(l))], [[[6, 6]], false]);
});
test('stopped half way, it carries on: at every write, and at every answer', async () => {
  const want = async (w: World, why: string) => { const a = await w.go(); assert.deepEqual([a.state, sides(a), await w.titles(), await w.said()], ['on', [[6, 6]], FIVE, ['Brought 5 places from the older InFlite']], why); };
  for (let stop = 1; stop < 14; stop++) for (const kept of [false, true]) {
    const w = await across(), batch = w.db.batch.bind(w.db); let n = 0; w.db.batch = (async (all: D1PreparedStatement[]) => { if (++n !== stop) return batch(all); if (kept) await batch(all); throw new Error('gone'); }) as typeof w.db.batch;
    try { await w.go(); } catch (e) { assert.match((e as Error).message, /broken/); } w.db.batch = batch; await want(w, `${kept ? 'just after' : 'at'} batch ${stop}`);
  }
  for (const as of ['503', '429', '401', '409', 'half', 'lost', 'list']) for (const after of [0, 1, 2]) { const w = await across(); await w.old.order({ area: 'weather', do: 'stop', as, after }); await assert.rejects(w.go(), Error, as); assert.deepEqual(await w.items(), []); await w.old.order({ area: 'weather', do: 'back' }); await want(w, `${as} after ${after}`); }
});
test('one that looked before another had brought them, and writes after, leaves them here', async () => {
  const w = await across(), batch = w.db.batch.bind(w.db); let first = true; w.db.batch = (async (all: D1PreparedStatement[]) => { if (first) { first = false; await w.go(); } return batch(all); }) as typeof w.db.batch;
  const a = await w.run(); assert.deepEqual([...new Set((await w.rows('SELECT state FROM carried')).map((r) => r.state))], ['here']); assert.deepEqual([sides(a), await w.titles(), await w.said()], [[[6, 6]], FIVE, ['Brought 5 places from the older InFlite']]);
});
test('one that looked once a place had gone from there, and writes after another has brought it, leaves it as brought', async () => {
  const w = await across(); await w.go('copy'); const box = w.old.state('weather'), before = structuredClone(w.kept()); w.edit((d) => { d.places = d.places.filter((p) => (p as { name: string }).name !== 'Whitby'); }); const after = structuredClone(w.kept());
  // (the other read it there before it went, and brings it between this one's look and its writing)
  const batch = w.db.batch.bind(w.db); let first = true; w.db.batch = (async (all: D1PreparedStatement[]) => { if (first) { first = false; box.put('maya/kept', before); await w.run(); box.put('maya/kept', after); } return batch(all); }) as typeof w.db.batch;
  const a = await w.go(); assert.deepEqual([a.state, sides(a), await w.titles(), (await w.rows("SELECT ref FROM carried WHERE state = 'here'")).length], ['on', [[5, 6]], FIVE, 6]);
});
test('two of them at once bring one of each', async () => {
  const w = await across(); await w.go('copy'); const done = await Promise.allSettled([w.run(), w.run('copy'), w.run(), w.run('copy')]); assert.equal(await w.state(), 'on'); assert.ok(done.some((d) => d.status === 'fulfilled' && d.value.state === 'on')); for (const d of done) if (d.status === 'rejected') assert.match(String(d.reason), /busy/); await w.go(); assert.deepEqual(await w.titles(), FIVE); assert.equal((await w.said()).length, 1);
});
test('gone back while it was looking there: it stays back, and nothing more comes', async () => {
  const w = await across(); await w.go(); await w.old.order({ area: 'weather', do: 'late' }); const fetch = w.old.fetch; let n = 0; w.old.fetch = async (r, i) => { const a = await fetch(r, i); if (!n++) await w.run('back'); return a; };
  await assert.rejects(w.run(), /busy/); assert.deepEqual([await w.state(), await w.titles()], ['back', FIVE]); n = 0; w.old.fetch = fetch; await w.go(); assert.ok((await w.titles()).includes('Keswick')); w.old.fetch = async (r, i) => { const a = await fetch(r, i); if (!n++) await w.run('back'); return a; }; await w.run(); assert.equal(await w.state(), 'back', 'nor with nothing new there');
});
test('an answer that isn’t a list, or isn’t theirs, changes nothing', async () => {
  const w = await across(); await w.go(); await w.old.order({ area: 'weather', do: 'late' }); const was = [await w.titles(), await w.rows('SELECT * FROM carried ORDER BY ref'), await w.rows('SELECT state, counted, revision FROM crossings')], real = w.old.fetch;
  for (const [what, a] of [['a word', 'x'], ['nothing', null], ['empty', {}], ['no data', { signedIn: true, ver: 1 }], ['a list of nothing in particular', { signedIn: true, ver: 9, data: { places: {} } }], ['nobody', { signedIn: false }], ['somebody else', { signedIn: true, id: 'another', ver: 9, data: { places: [], settings: {} } }]] as const) {
    w.old.fetch = async () => Response.json(a); await assert.rejects(w.go(), /source_(down|signed_out)/, what); assert.deepEqual([await w.titles(), await w.rows('SELECT * FROM carried ORDER BY ref'), await w.rows('SELECT state, counted, revision FROM crossings')], was, what);
  }
  w.old.fetch = real; assert.ok((await w.go()).state === 'on' && (await w.titles()).includes('Keswick'), 'and it goes on once it’s asked again');
});
test('an empty answer doesn’t count as moved, when it’s only that it couldn’t be read', async () => {
  const w = await across('ada'); await assert.rejects(w.go(), /cannot: What the older InFlite keeps for Weather couldn’t be read, so it stays there for now\./); assert.deepEqual(await w.rows('SELECT * FROM crossings'), []);
  const m = await across(); await m.go('copy'); await m.old.order({ area: 'weather', do: 'stop', as: 'none', after: 0 }); await assert.rejects(m.go(), /cannot/); assert.deepEqual([await m.state(), await m.items()], ['checked', []]);
  const e = await across(); e.edit((d) => { d.places = []; }); const a = await e.go(); assert.deepEqual([a.state, sides(a)], ['on', [[0, 0]]], 'but one they emptied themselves is empty');
});
test('someone who never used it: there was nothing there, so it’s done, and what they save there later still comes', async () => {
  const w = await across('tom'), a = await w.go(); assert.deepEqual([a.state, sides(a), a.left, a.next], ['on', [[0, 0]], [], null]); assert.deepEqual([w.me.home, w.me.units, await w.items(), await w.said(), await w.chosen()], [undefined, undefined, [], [], null]);
  const real = w.old.fetch; w.old.fetch = async () => Response.json({ signedIn: true, id: w.me.gen1!.id, data: { places: [], settings: null } }); assert.equal((await w.go()).state, 'on', 'nor does it say which version it is'); w.old.fetch = real;
  w.edit((d) => { d.places.push({ name: 'Ely', region: '', lat: 52.4, lon: .26 }); }); assert.deepEqual(sides(await w.go()), [[1, 1]]); assert.deepEqual([await w.titles(), await w.said()], [['Ely'], ['Brought “Ely” from the older InFlite']]);
});
test('one already here within 2 km isn’t doubled, and it’s said when it goes by another name', async () => {
  const w = await across(), mine = await w.save('Gran’s', 54.487, -.618), a = await w.go(); assert.deepEqual([a.state, sides(a)], ['on', [[6, 6]]]); assert.deepEqual(await w.titles(), ['56.68, -5.10', 'Gran’s', LONG, 'Taveuni'].sort()); assert.ok(a.left.includes('“Whitby” and “Whitby harbour” are here already, by other names.'), a.left.join(' '));
  assert.deepEqual((await w.items()).find((i) => i.id === mine.id), mine, 'and it’s as it was'); const one = await across(); await one.save('The wharf', -16.79, 179.99); assert.ok((await one.go()).left.includes('“Taveuni” is here already, as “The wharf”.'));
});
test('home is set only where there’s none, and isn’t listed as a place as well', async () => {
  const w = await across(); await w.go(); assert.deepEqual((await w.listed()).map((p) => [p.label, !!p.home, !!p.id]), [['Lewes', true, false], ...(await w.titles()).sort((a, b) => a.localeCompare(b)).map((t) => [t, false, true])], 'home once, and each of the others once');
  const own = { label: 'Home', lat: 51.45, lon: -2.58 }, m = await across('maya', { home: own }), a = await m.run(); assert.deepEqual(a.account, { units: { temp: 'f', speed: 'mph', rain: 'mm', distance: 'mi', pressure: 'hpa' } }, 'one that’s set is never touched'); await m.go(); assert.deepEqual(m.me.home, own); assert.ok((await m.titles()).includes('Lewes'), 'and the first place there is a place like any other');
  const near = await across('maya', { home }), b = await near.go(); assert.deepEqual([sides(b), await near.titles()], [[[6, 6]], FIVE], 'unless that is home already');
});
test('units go across only where they were chosen there, and never here', async () => {
  const units = { temp: 'c', speed: 'kn', rain: 'mm', distance: 'km', pressure: 'hpa' } as const, w = await across('maya', { units }); await w.go(); assert.deepEqual(w.me.units, units); const n = await across(); n.edit((d) => { d.settings = {}; }); await n.go(); assert.equal(n.me.units, undefined);
  const k = await across(); k.edit((d) => { d.settings = { wind: 'kmh', temp: 'kelvin', precip: 'in' }; }); await k.go(); assert.deepEqual(k.me.units, { temp: 'c', speed: 'kmh', rain: 'in', distance: 'km', pressure: 'hpa' });
});
test('with nowhere to put home, it waits rather than goes round and round', async () => { const w = await across(); for (let i = 0; i < 3; i++) assert.equal((await w.run()).next, 0); const a = await w.run(); assert.deepEqual([a.state, a.next, sides(a)], ['copying', 300, [[6, 5]]], 'home isn’t here yet'); assert.deepEqual(await w.items(), []); });
test('what they like to be outside for comes, unless they’ve chosen here, and what InFlite hasn’t got is named', async () => {
  const w = await across(); await w.db.prepare("INSERT INTO weather_choices (account, data, updated) VALUES ('acc_maya', '{\"outings\":[\"golf\"],\"left\":true}', 1)").run(); w.edit((d) => { (d.settings!.activities as object[]).push({ id: 'my1', name: 'Kite flying', on: true }, { id: 'my2', name: 'Rafting', on: false }); }); const a = await w.go();
  assert.deepEqual(await w.chosen(), { rain: [], warn: [], outings: ['golf'], also: ['washing', 'sunset'], roofs: ROOFS, page: { order: ['map'], off: [] }, left: true }); assert.ok(a.left.includes('“Kite flying” is an activity InFlite hasn’t got, so it stays in the older Weather.'), a.left.join(' ')); assert.ok(a.left.every((l) => l.length <= 300));
});
test('when they travel and how they’d arranged the page come too, in this one’s parts, and only what they’d set', async () => {
  const all = ['nowcast', 'solar', 'hourly', 'right-now', 'daily', 'radar', 'insights-card', 'windows', 'climate'], of = async (layout: object | null, commute: object | null) => { const w = await across(); w.edit((d) => { Object.assign(d.settings!, { layout, commute }); }); await w.go(); return w; }, got = async (w: World) => { const { commute, page } = (await w.core.ok(w.me, 'weather.choices')).choices; return { commute, page }; };
  const w = await of({ order: ['daily', 'radar', 'hourly', 'nowcast', 'solar', 'right-now', 'insights-card', 'windows', 'climate', 'toString'], off: ['climate'] }, { on: true, am: '07:40', pm: '16:15', days: [1, 2] }); assert.deepEqual(await got(w), { commute: { on: true, am: '07:40', pm: '16:15' }, page: { order: ['days', 'map', 'strip', 'hours', 'panels', 'detail', 'tips', 'good', 'usual'], off: ['usual'] } });
  assert.deepEqual(await got(await of({ order: all, off: [] }, { on: false, am: '08:00', pm: '17:30' })), { commute: null, page: null }); assert.deepEqual(await got(await of({ order: all, off: ['radar'] }, { on: true, am: 'x' })), { commute: null, page: { order: [], off: ['map'] } });
  // (chosen here, it's as it is here; and someone who moved before there were any has theirs at the next look)
  await w.core.ok(w.me, 'weather.choose', { body: { page: { order: [], off: [] }, commute: { on: false, am: '08:00', pm: '17:30' } } }); await w.run(); assert.deepEqual(await got(w), { commute: { on: false, am: '08:00', pm: '17:30' }, page: { order: [], off: [] } }); await w.db.prepare("UPDATE weather_choices SET data = json_remove(data, '$.page', '$.commute')").run(); await w.run(); assert.equal((await got(w)).commute!.am, '07:40'); assert.equal((await got(w)).page!.order[0], 'days');
});
test('one that doesn’t say where it is stays, by name, and holds nothing up', async () => {
  const w = await across(); w.edit((d) => { d.places.push({ name: 'The boat', lat: null, lon: 3 }, { name: 'Mars', lat: 700, lon: 3 }); }); const a = await w.go(); assert.deepEqual([a.state, sides(a), a.stuck], ['on', [[6, 6]], 2]); assert.equal(a.left[0], '“The boat” and “Mars” don’t say where they are, so they stay in the older InFlite.'); w.edit((d) => { d.places[6] = { name: 'The boat', lat: 57, lon: -3 }; }); assert.deepEqual(sides(await w.go()), [[7, 7]], 'and comes once it does');
});
test('not switched until its own count is right, and then only what’s missing is made', async () => {
  const w = await across(); await w.go('copy'); const batch = w.db.batch.bind(w.db); w.db.batch = (async (all: D1PreparedStatement[]) => { const r = await batch(all); if (all.length > 5) await w.db.prepare("DELETE FROM items WHERE title = 'Taveuni'").run(); return r; }) as typeof w.db.batch;
  const a = await w.run(); assert.deepEqual([a.state, sides(a), a.next], ['checked', [[6, 5]], 60]); assert.deepEqual((await w.rows('SELECT state, error, switched FROM crossings'))[0], { state: 'checked', error: 'short', switched: null }); w.db.batch = batch; const had = (await w.items()).map((i) => i.id);
  assert.equal((await w.go()).state, 'on'); assert.deepEqual(await w.titles(), FIVE); assert.ok(had.every((id) => id) && (await w.items()).filter((i) => had.includes(i.id)).length === 4, 'the rest are the same ones');
});
test('one saved there afterwards comes within its next look; one removed there stays here', async () => {
  const w = await across(); await w.go(); await w.old.order({ area: 'weather', do: 'late' }); w.edit((d) => { d.places.splice(1, 1); }); const a = await w.go(); assert.deepEqual([a.state, sides(a)], ['on', [[6, 7]]], 'seven are here'); assert.deepEqual(await w.titles(), [...FIVE, 'Keswick'].sort()); assert.deepEqual((await w.said()).sort(), ['Brought 5 places from the older InFlite', 'Brought “Keswick” from the older InFlite']);
  w.me.home = { label: 'New house', lat: 53, lon: -1 }; w.edit((d) => { d.settings = { ...d.settings, temp: 'c' }; }); const b = await w.go(); assert.equal(b.account, undefined, 'and home, units and outings are theirs from now on'); assert.deepEqual((await w.chosen())!.outings, ['run', 'walk', 'ride', 'swim']);
});
test('once it’s here nothing more is read there to show them, and until then it is', async () => {
  const w = await across('maya', { home, units: { temp: 'c', speed: 'mph', rain: 'mm', distance: 'mi', pressure: 'hpa' } }), names = async () => (await w.listed()).map((p) => [p.label, !!p.id]); assert.equal((await names()).filter(([, id]) => !id).length, 5, 'home, and those read there, where only one of two so near each other is listed'); await w.go(); w.asks.length = 0; assert.deepEqual((await names()).filter(([, id]) => !id), [['Lewes', false]]); assert.deepEqual(w.asks, []);
  await w.db.prepare("DELETE FROM items WHERE title = 'Taveuni'").run(); await w.run('back'); assert.deepEqual((await names()).filter(([, id]) => !id), [['Lewes', false], ['Taveuni', false]], 'and gone back, it’s read there again at once');
});
test('back again, nothing shows twice, and moving again makes none twice', async () => {
  const w = await across(); await w.go(); const had = await w.items(), b = await w.run('back'); assert.deepEqual([b.state, b.next, await w.state()], ['back', null, 'back']); assert.deepEqual(await w.items(), had, 'what came stays'); const all = (await w.listed()).map((p) => p.label); assert.equal(all.length, 6); assert.equal(new Set(all).size, 6);
  assert.equal((await w.run('back')).state, 'back', 'twice is once'); const a = await w.go(); assert.deepEqual([a.state, sides(a)], ['on', [[6, 6]]]); assert.deepEqual(await w.items(), had); assert.equal((await w.said()).length, 1);
  const c = await across(); await c.go('copy'); await c.run('back'); assert.deepEqual([await c.rows('SELECT * FROM carried'), await c.items()], [[], []], 'before it’s switched there’s only what was read to forget'); assert.equal((await (await across()).run('back')).state, 'back', 'or nothing at all');
});
test('with the account there gone, what had been read still comes', async () => {
  const w = await across(); await w.go('copy'); delete w.me.gen1; w.me.gen1gone = true; const a = await w.go(); assert.deepEqual([a.state, sides(a)], ['on', [[6, 6]]]); assert.deepEqual([await w.titles(), (await w.chosen())!.outings], [FIVE, ['run', 'walk', 'ride', 'swim']]); assert.deepEqual(sides(await w.go()), [[6, 6]], 'and stays');
  const none = await across(); delete none.me.gen1; none.me.gen1gone = true; assert.deepEqual(sides(await none.go()), [[0, 0]]); delete none.me.gen1gone; await assert.rejects(none.go(), /source_signed_out/);
});

/* ---- what it tells them of ---- */
const told = (w: World) => { const { places, brief, briefAt, email } = w.kept().data.notify; return { rain: places.filter((p) => p.rain).map((p) => p.name), warn: places.filter((p) => p.warn).map((p) => p.name), brief: brief && brief.name, briefAt, email }; };
const FIRST = { rain: ['Lewes'], warn: ['Lewes', 'Whitby'], brief: 'Lewes', briefAt: '06:45', email: { warn: true, brief: true } }, OFF = { ...FIRST, rain: [], warn: [], email: { warn: false, brief: true } };
/** Told from here instead, as weather.bring leaves it. */
const brought = async () => { const w = await across(); await w.go(); const was = await oldNotify(w.env, w.me, (n) => ({ places: [], email: { ...n.email, warn: false } })), whitby = (await w.items()).find((i) => i.title === 'Whitby')!.id; await w.db.batch([w.db.prepare("UPDATE crossings SET kept = json_set(kept, '$.notices', json(?1))").bind(JSON.stringify(was)), w.db.prepare("UPDATE weather_choices SET data = json_patch(data, ?1)").bind(JSON.stringify({ rain: ['home', 'plc_other'], warn: ['home', whitby] })), ...['home', whitby, 'plc_other'].map((p) => w.db.prepare("INSERT INTO weather_told (account, id, place, kind, offered, until) VALUES ('acc_maya', ?1, ?2, 'base', 1, 9e12)").bind(`base:${p}`, p))]); return w; };
test('what it still tells them is said by the places’ own names, and nothing is when nothing reaches them', async () => {
  const w = await across(), older = (at = now) => olderOf(w.env, w.me, at); assert.deepEqual(await older(), { rain: ['Lewes'], warn: ['Lewes', 'Whitby'], emails: true, ready: false }); await w.go(); assert.equal((await older())!.ready, true);
  w.old.state('weather').put('maya/devices', []); assert.deepEqual(await older(now + 36e5), { rain: [], warn: ['Lewes', 'Whitby'], emails: true, ready: true }, 'with no device, only its emails come'); w.edit((d) => { d.notify.email.warn = false; }); assert.equal(await older(now + 72e5), null);
  assert.equal(await olderOf(w.env, tom, now), null); const t = await across('tom'); assert.equal(await olderOf(t.env, t.me, now), null); await t.old.order({ area: 'weather', do: 'stop', after: 0 }); await assert.rejects(olderOf(t.env, t.me, now + 9e7), DOWN, 'not known isn’t none');
});
test('only what’s asked for there is changed, and only if it takes', async () => {
  const w = await across(), before = w.kept(), off = (n: OldNotify) => ({ places: [], email: { ...n.email, warn: false } }), was = await oldNotify(w.env, w.me, off); assert.deepEqual(was, before.data.notify); assert.deepEqual(told(w), OFF); assert.deepEqual({ ...w.kept(), ver: 7, data: { ...w.kept().data, notify: 0 } }, { ...before, data: { ...before.data, notify: 0 } }, 'and all the rest is as it was');
  const ver = w.kept().ver; await oldNotify(w.env, w.me, off); assert.equal(w.kept().ver, ver, 'nothing to change is no change');
  // changed on a phone in between: it's taken up, and tried once more
  const c = await across(); let n = 0; await oldNotify(c.env, c.me, (x) => { if (!n++) c.edit((d) => { d.places.push({ name: 'Ely', region: '', lat: 52.4, lon: .26 }); }); return off(x); }); assert.deepEqual([n, told(c), c.kept().data.places.length], [2, OFF, 7]);
  await assert.rejects(oldNotify(c.env, c.me, () => { c.edit(() => {}); return { briefAt: '09:00' }; }), { code: 'changed_elsewhere' });
  // done, and never said: it's read again to be sure
  const l = await across(), real = l.old.fetch; l.old.fetch = async (r, i) => { const a = await real(r, i); return i?.method === 'PUT' ? new Response('', { status: 504 }) : a; }; await oldNotify(l.env, l.me, off); assert.deepEqual(told(l), OFF); l.old.fetch = async (r, i) => i?.method === 'PUT' ? new Response('', { status: 504 }) : real(r, i); await assert.rejects(oldNotify(l.env, l.me, () => ({ briefAt: '09:00' })), DOWN); assert.equal(told(l).briefAt, '06:45');
  // what can't be read there is never written over
  const a = await across('ada'); await assert.rejects(oldNotify(a.env, a.me, () => ({ briefAt: '09:00' })), { code: 'cannot' }); assert.equal(a.kept().ver, 3);
});
test('going back puts them on, and leaves the briefing as it is', async () => {
  const w = await brought(); assert.deepEqual(told(w), OFF); w.edit((d) => { d.notify.brief = null; d.notify.briefAt = '08:00'; }); await w.run('back');
  assert.deepEqual(told(w), { ...FIRST, brief: null, briefAt: '08:00' }, 'the morning may have moved here since'); const { rain, warn, outings } = (await w.chosen())!; assert.deepEqual([rain, warn, outings], [['plc_other'], [], ['run', 'walk', 'ride', 'swim']], 'and those are told of from there again, and one chosen only here still is from here');
  assert.deepEqual((await w.rows('SELECT place FROM weather_told')).map((r) => r.place), ['plc_other']); assert.ok(!('notices' in JSON.parse((await w.rows('SELECT kept FROM crossings'))[0]!.kept as string))); assert.equal(await w.state(), 'back');
});
test('and if the older one doesn’t answer, it hasn’t gone back, and they’re still told from here', async () => {
  for (const as of ['503', '401', '429', 'lost', 'half', 'list']) for (const after of [0, 1]) {
    const w = await brought(), had = [await w.chosen(), await w.rows('SELECT place FROM weather_told'), await w.rows('SELECT kept FROM crossings')]; await w.old.order({ area: 'weather', do: 'stop', as, after }); await assert.rejects(w.run('back'), Error, `${as} ${after}`); assert.deepEqual([await w.chosen(), await w.rows('SELECT place FROM weather_told'), await w.rows('SELECT kept FROM crossings'), await w.state()], [...had, 'on'], `${as} ${after}`);
    await w.old.order({ area: 'weather', do: 'back' }); await w.run('back'); assert.deepEqual([told(w), await w.state()], [FIRST, 'back'], 'and it goes back when it does');
  }
  const w = await brought(); w.edit((d) => { d.notify.places = [{ name: 'Lewes', lat: 50.87, lon: .01, rain: false, warn: true }, { name: 'Ely', lat: 52.4, lon: .26, rain: true, warn: false }]; }); await giveBack(w.env, w.me, now); assert.deepEqual(told(w), { ...FIRST, rain: ['Lewes', 'Ely'], warn: ['Lewes', 'Whitby'] }, 'with whatever they’ve turned on there since');
});
test('what’s told of only here stays told of here: another kind at the same place, and what there’s no room for there', async () => {
  const w = await brought(), whitby = (await w.items()).find((i) => i.title === 'Whitby')!.id; await w.db.prepare("UPDATE weather_choices SET data = json_set(data, '$.rain', json(?1))").bind(JSON.stringify(['home', whitby])).run(); await w.run('back'); assert.deepEqual([told(w), (await w.chosen())!.rain, (await w.chosen())!.warn], [FIRST, [whitby], []], 'rain at Whitby never was told of there');
  const f = await brought(), sea = (await f.items()).find((i) => i.title === 'Whitby')!.id; f.edit((d) => { d.notify.places = Array.from({ length: 11 }, (_, i) => ({ name: `Hill ${i}`, lat: 57, lon: -i - 1, rain: true, warn: false })); }); const a = await f.run('back'); assert.deepEqual([told(f).rain.length, told(f).warn, (await f.chosen())!.rain, (await f.chosen())!.warn, a.parts[1]!.there], [12, ['Lewes'], ['plc_other'], [sea], 1], 'it takes twelve');
});
test('a place there is ours by where it is: by name if it can be, then home, then the nearest', async () => {
  const w = await across('maya', { home }), near = await w.save('Near', 50.88, .012), far = await w.save('Far', 51, .01), nearer = await w.save('Nearer', 51.001, .01), all = await keysHere(w.env, w.me); assert.deepEqual(all.map((p) => p.key), ['home', far.id, near.id, nearer.id]); assert.equal(keyAt(all, { lat: 50.875, lon: .011 })?.key, 'home'); assert.equal(keyAt(all, { lat: 51.002, lon: .01 })?.key, nearer.id); assert.equal(keyAt(all, { name: ' far', lat: 51.002, lon: .01 })?.key, far.id, 'unless one is called the same'); assert.equal(keyAt(all, { lat: 40, lon: .01 }), undefined);
});
