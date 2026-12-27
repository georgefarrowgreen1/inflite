// The sun on someone's solar panels: the sums (as the first InFlite's own tests have them), what's asked for and of whom, being
// told of it, and what comes across from the older one.
import { after, before, mock, test } from 'node:test'; import assert from 'node:assert/strict';
import type { Actor, AnswerOf } from '@inflite/contract'; import { background, type Handlers } from '@inflite/server'; import { tester } from '@inflite/server/testing.ts';
import { older } from '../../../tools/older/index.mjs'; import * as weather from '../../../tools/older/weather.mjs';
import type { Env } from '../src/env.ts'; import { handlers } from '../src/handlers.ts'; import { addDays, dayAt, startOf } from '../src/views/when.ts'; import { MOST } from '../src/weather/budget.ts';
import { byPlace, nextLook, roofsFrom, saySun, sunDay, sunSoon, type Lit, type Roof, type SunDay } from '../src/weather/solar.ts'; import { ada, add, envWith, home, maya, meteo, online } from './scene.ts';
const ZONE = 'Europe/London', MIN = 6e4, HOUR = 60 * MIN, DAY = 24 * HOUR, D = '2026-10-29', T0 = startOf(ZONE, D), NOW = T0 + 8.5 * HOUR;
const roof = (o: Partial<Roof> = {}): Roof => ({ id: 'a', name: 'Roof', lat: home.lat, lon: home.lon, place: 'Lewes', faces: 's', pitch: 35, kw: null, ...o });
/** Light by the hour it ends in, as it's given: { 12: 343 } is from eleven to twelve. */
const lit = (o: Record<number, number>, from = T0): Lit => ({ zone: ZONE, from, by: Array.from({ length: 72 }, (_, i) => o[i + 1] ?? 0) }), at = (s: string | undefined) => s && s.slice(11, 16), spell = (s: { from: string; to: string } | null | undefined) => s ? `${at(s.from)}-${at(s.to)}` : null, spells = (d: { sunny: { from: string; to: string }[] } | null) => d!.sunny.map(spell).join(' ');
// a grey morning, and sun from 11:00 to 15:00, best in the hour to 13:00; then an east and a west roof, on another day
const GREY = { 8: 4, 9: 28, 10: 74, 11: 157, 12: 343, 13: 627, 14: 548, 15: 367, 16: 138 }, EAST = { 8: 203, 9: 348, 10: 400, 11: 396, 12: 330, 13: 228, 14: 111, 15: 68, 16: 45 }, WEST = { 8: 18, 9: 52, 10: 66, 11: 201, 12: 307, 13: 371, 14: 375, 15: 294, 16: 95 };

/* ---- the sums ---- */
test('a sunny spell is an hour or more with half the day’s best, and the best of it is what’s nearly as good', () => {
  const d = sunDay([{ roof: roof(), lit: lit(GREY) }], ZONE, D)!; assert.deepEqual([d.date, spells(d), spell(d.best), d.kwh], [D, '11:00-15:00', '12:00-14:00', undefined]); assert.deepEqual(d.each, [{ roof: 'a', name: 'Roof', sunny: d.sunny }]);
  assert.deepEqual(d.hours.map((h) => [at(h.at), h.power]), [['08:00', .03], ['09:00', .07], ['10:00', .16], ['11:00', .34], ['12:00', .63], ['13:00', .55], ['14:00', .37], ['15:00', .14]], 'and the shape of it, from first light to last');
  assert.equal(sunDay([{ roof: roof({ kw: 4 }), lit: lit(GREY) }], ZONE, D)!.kwh, 7.3, '2,286 Wh on each square metre, four of them, and a fifth lost on the way'); assert.equal(sunDay([{ roof: roof({ kw: 20 }), lit: lit(GREY) }], ZONE, D)!.kwh, 37);
});
test('a grey day has none, with its hours still there to be seen; and a dark one has nothing', () => {
  const d = sunDay([{ roof: roof(), lit: lit(Object.fromEntries(Object.entries(GREY).map(([h, w]) => [h, Math.min(w, 199)]))) }], ZONE, D)!; assert.deepEqual([d.sunny, d.best, d.each[0]!.sunny], [[], null, []]); assert.equal(Math.max(...d.hours.map((h) => h.power)), .2);
  assert.deepEqual(sunDay([{ roof: roof(), lit: lit({}) }], ZONE, D), { date: D, sunny: [], best: null, hours: [], each: [{ roof: 'a', name: 'Roof', sunny: [] }] });
});
test('cloud in the middle of it makes two', () => { const d = sunDay([{ roof: roof(), lit: lit({ 10: 500, 11: 520, 12: 100, 13: 90, 14: 480 }) }], ZONE, D)!; assert.deepEqual([spells(d), spell(d.best)], ['09:00-11:00 13:00-14:00', '09:00-11:00']); });
test('several together: each has its own, the sun’s out on any, and it’s best when all of them work', () => {
  const two = (a: number | null, b: number | null) => sunDay([{ roof: roof({ id: 'e', name: 'East', kw: a }), lit: lit(EAST) }, { roof: roof({ id: 'w', name: 'West', kw: b }), lit: lit(WEST) }], ZONE, D)!, d = two(2, 2);
  assert.deepEqual([spells(d), spell(d.best), d.each.map((e) => [e.name, spells(e)])], ['07:00-15:00', '10:00-13:00', [['East', '07:00-13:00'], ['West', '10:00-15:00']]]); assert.equal(d.kwh, 6.3); assert.deepEqual([two(null, null).best, two(null, null).kwh], [d.best, undefined], 'of a size with each other, when that isn’t known'); assert.deepEqual([two(6, null).best, two(6, null).kwh], [d.best, undefined]);
  assert.equal(spell(two(9, 1).best), '09:00-12:00', 'the bigger one counts for more');
});
test('what isn’t known isn’t taken for dark, and the clocks going back is one long day', () => {
  const l = lit(GREY); l.by.length = 24; assert.ok(sunDay([{ roof: roof(), lit: l }], ZONE, D)); assert.equal(sunDay([{ roof: roof(), lit: l }], ZONE, addDays(D, 1)), null); assert.equal(sunDay([{ roof: roof(), lit: lit(GREY) }, { roof: roof({ id: 'b' }), lit: { ...l, by: [] } }], ZONE, D), null, 'and one that isn’t would make the rest wrong'); assert.equal(sunDay([], ZONE, D), null);
  const back = '2026-10-25', d = sunDay([{ roof: roof(), lit: lit({ 25: 400 }, startOf(ZONE, back)) }], ZONE, back)!; assert.equal(d.sunny[0]!.from, '2026-10-25T23:00:00.000Z', 'its twenty-fifth hour is still its own'); assert.equal(spells(sunDay([{ roof: roof(), lit: lit({ 13: 400 }, startOf(ZONE, back)) }], ZONE, back)), '11:00-12:00');
});

/* ---- the words ---- */
test('what’s told, before and as it comes out, and when it’s worth telling', () => {
  const d = sunDay([{ roof: roof(), lit: lit(GREY) }], ZONE, D)!, soon = (h: number) => sunSoon(d, T0 + h * HOUR), say = (h: number) => { const s = soon(h)!; return saySun(s, d.best, 'Lewes', ZONE, T0 + h * HOUR); };
  assert.equal(soon(9.4), null); assert.deepEqual(say(9.5), { title: 'Sun on your panels from about 11:00', body: 'Lewes: until about 15:00, at its best 12:00 to 14:00. A good time for the washing machine.' }); assert.deepEqual(say(11.25), { title: 'Sun on your panels now', body: 'Lewes: until about 15:00, at its best 12:00 to 14:00. A good time for the washing machine.' }); assert.equal(soon(11.6), null, 'they’ll have seen it by now'); assert.equal(soon(16), null); assert.equal(sunSoon(undefined, NOW), null);
  assert.equal(saySun(soon(10)!, { from: d.sunny[0]!.to, to: d.sunny[0]!.to }, 'x'.repeat(80), ZONE, NOW).body.length < 140, true); assert.doesNotMatch(saySun(soon(10)!, null, 'Lewes', ZONE, NOW).body, /best/);
});
test('looked for each half hour by day, and by night not until it’s nearly light', () => {
  const next = (h: number, p = home, day = D) => (nextLook(startOf(ZONE, day) + h * HOUR, p) - startOf(ZONE, day)) / HOUR; assert.equal(next(12), 12.5); assert.ok(next(18) > 28.5 && next(18) < 30, `${next(18)}`); assert.equal(next(3), 5.5); assert.equal(next(1, { ...home, lat: 78 }, '2026-12-20'), 13, 'and where it’s dark all day, twice in it');
});
test('panels in one place are told of together', () => { assert.deepEqual(byPlace([roof(), roof({ id: 'b', lat: 54.49, lon: -.61 }), roof({ id: 'c', lat: 50.88 })]).map((g) => g.map((r) => r.id)), [['a', 'c'], ['b']]); });

/* ---- from what was kept there ---- */
test('its panels are made ours, and what can’t be right is made the usual', () => {
  const zone = { id: 'z1', name: 'Roof', lat: 50.8739, lon: .0088, place: 'Lewes', faces: 'S', pitch: 35, kw: 3.6 }, of = (o: object) => roofsFrom({ solar: { on: true, alert: true, ...o } }); assert.deepEqual(of({ zones: [zone, { ...zone, id: 'z2', name: 'Shed', faces: 'NW', pitch: 20, kw: null }] }), [{ id: 'z1', name: 'Roof', lat: 50.87, lon: .01, place: 'Lewes', faces: 's', pitch: 35, kw: 3.6 }, { id: 'z2', name: 'Shed', lat: 50.87, lon: .01, place: 'Lewes', faces: 'nw', pitch: 20, kw: null }]);
  assert.deepEqual(of({ zones: [{ lat: 50.8, lon: 1.4, faces: 'up', pitch: '33', kw: -1 }] }), [roof({ id: 'z1', lat: 50.8, lon: 1.4, place: 'Home' })]); assert.deepEqual(of({ lat: 52.8, lon: 1.4, name: 'Cottage', faces: 'SW', pitch: 30 }), [roof({ id: 'z1', lat: 52.8, lon: 1.4, place: 'Cottage', faces: 'sw', pitch: 30 })], 'from before it had several, it had one');
  assert.deepEqual(of({ zones: [{ ...zone, lat: 700 }, null, 'x', zone, zone] }).map((r) => r.id), ['z1', 'z1b']); assert.equal(of({ zones: Array(9).fill(zone) }).length, 6); for (const none of [null, {}, { solar: null }, { solar: { on: false, zones: [zone] } }, { solar: { on: true } }]) assert.deepEqual(roofsFrom(none), []);
});

/* ---- asked for ---- */
const today = () => dayAt(ZONE, Date.now()), sun = (o: Record<number, number>, next: Record<number, number> = {}, now = Date.now()) => { const t0 = startOf(ZONE, dayAt(ZONE, now)) / 1000; return { timezone: ZONE, hourly: { time: Array.from({ length: 72 }, (_, i) => t0 + i * 3600), global_tilted_irradiance: Array.from({ length: 72 }, (_, i) => (i < 25 ? o[i] : next[i - 24]) ?? 0) } }; }, tilted = (u: URL) => u.searchParams.get('hourly') === 'global_tilted_irradiance';
type Ans = (u: URL) => unknown;
/** Ada, and what the sky does. */
async function stage(o: { chose?: object; who?: Actor } = {}) {
  const env = envWith(), core = tester('core', handlers as Handlers<'core', Env>, env), who = o.who ?? ada, is = { sun: (() => sun(GREY, EAST)) as Ans, asked: [] as string[] }, answers: Ans = (u) => tilted(u) ? is.sun(u) : u.pathname === '/v1/forecast' ? meteo(ZONE, addDays(today(), -1), 6) : undefined;
  const quietly = async <T>(run: () => Promise<T>) => { const m = mock.method(console, 'error', () => {}); try { return await online(answers, async (a) => { const r = await run(); await core.settled(); is.asked = a; return r; }); } finally { m.mock.restore(); } };
  const w = { env, core, is, quietly, choose: (body: object, a: Actor = who) => quietly(() => core.ok(a, 'weather.choose', { body })), choices: (a: Actor = who) => quietly(() => core.ok(a, 'weather.choices')), more: (a: Actor | null = who, q: object = {}) => quietly(() => core.ok(a, 'weather.more', { query: { lat: home.lat, lon: home.lon, ...q } })) }; if (o.chose) await w.choose(o.chose); return w;
}
before(() => { mock.timers.enable({ apis: ['Date'], now: NOW }); }); after(() => { mock.timers.reset(); });

test('kept as they’re chosen, to a kilometre, and nobody else’s to see', async () => {
  const w = await stage(), a = await w.choose({ roofs: [roof({ lat: 50.87391, lon: .00881, kw: 3.6 }), roof({ id: 'b', name: ' Shed ', faces: 'w' })] }); assert.deepEqual(a.choices.roofs, [roof({ kw: 3.6 }), roof({ id: 'b', name: 'Shed', faces: 'w' })]); assert.deepEqual([a.choices.sun, a.olderSun], [false, null]); await w.choose({ rain: [] }); assert.equal((await w.choices()).choices.roofs.length, 2, 'and choosing something else leaves them'); assert.deepEqual((await w.choices(maya)).choices.roofs, []);
  assert.equal((await w.choose({ sun: true })).choices.sun, true); assert.equal((await w.choose({ roofs: [roof()] })).choices.sun, true); assert.equal((await w.choose({ roofs: [] })).choices.sun, false); assert.equal((await w.choose({ roofs: [roof()] })).choices.sun, false, 'the ones they add another day aren’t those'); assert.equal((await w.choose({ roofs: [roof(), roof({ name: 'Again' })] })).choices.roofs.length, 1);
  for (const bad of [{ name: ' ' }, { pitch: 91 }, { pitch: 12.5 }, { kw: 0 }, { kw: 51 }, { faces: 'up' }, { lat: 91 }, { name: 'x'.repeat(25) }]) await assert.rejects(w.choose({ roofs: [{ ...roof(), ...bad }] }), JSON.stringify(bad)); await assert.rejects(w.choose({ roofs: Array.from({ length: 7 }, (_, i) => roof({ id: `r${i}` })) }));
});
test('what an answer from the version before leaves out is no panels, and what’s sent without them leaves them be', async () => {
  const { routes } = await import('@inflite/contract'); const before = { choices: { rain: [], warn: [], outings: [], also: [] }, places: [], older: null }, got = routes['weather.choices'].output!.parse(before) as AnswerOf<'weather.choices'>; assert.deepEqual([got.choices.roofs, got.choices.sun, got.olderSun], [[], false, null]); assert.deepEqual(routes['weather.choose'].body!.parse({ rain: [] }), { rain: [] });
  assert.equal((routes['weather.more'].output!.parse({ best: [], none: [], also: [], changed: null, normal: null }) as AnswerOf<'weather.more'>).solar, null);
});
test('today and tomorrow, beside the forecast where they are, and nowhere else', async () => {
  const w = await stage({ chose: { roofs: [roof({ kw: 4 })] } }), a = await w.more(), [now, next] = a.solar!.days as [SunDay, SunDay]; assert.deepEqual([now.date, spells(now), now.kwh, next.date, spells(next)], [D, '11:00-15:00', 7.3, addDays(D, 1), '07:00-13:00']); assert.ok(!a.missing.includes('solar'));
  const [u] = w.is.asked.filter((x) => tilted(new URL(x))).map((x) => new URL(x).searchParams); assert.deepEqual([u!.get('tilt'), u!.get('azimuth'), u!.get('latitude'), u!.get('longitude')], ['35', '0', '50.85', '0.00'], 'roughly where, and nothing of who'); assert.equal((await w.more(ada, { lat: 50.88 })).solar!.days.length, 2, 'half a mile off is still there'); assert.ok(!w.is.asked.some((x) => tilted(new URL(x))), 'and it’s kept');
  for (const [who, q] of [[maya, {}], [null, {}], [ada, { lat: 54.49, lon: -.61 }]] as const) { const none = await w.more(who, q); assert.deepEqual([none.solar, none.missing.includes('solar')], [null, false]); assert.ok(!w.is.asked.some((x) => tilted(new URL(x)))); }
});
test('each way is asked for as it’s turned, west ahead of south', async () => {
  const want = { n: 180, ne: -135, e: -90, se: -45, s: 0, sw: 45, w: 90, nw: 135 } as const; for (const [faces, azimuth] of Object.entries(want)) { const w = await stage({ chose: { roofs: [roof({ faces: faces as Roof['faces'], pitch: 20 })] } }); await w.more(); assert.ok(w.is.asked.some((x) => x.includes(`tilt=20&azimuth=${azimuth}&`)), faces); }
});
test('one that can’t be had is said to be missing, and holds nothing else up', async () => {
  const w = await stage({ chose: { roofs: [roof(), roof({ id: 'b', faces: 'w' })] } }); w.is.sun = (u) => u.searchParams.get('azimuth') === '90' ? new Response('', { status: 503 }) : sun(GREY); const a = await w.more(); assert.deepEqual([a.solar, a.missing.includes('solar'), a.missing.includes('best')], [null, true, false]); w.is.sun = () => ({ timezone: ZONE, hourly: { time: [T0 / 1000], global_tilted_irradiance: [null] } }); assert.equal((await w.more()).solar, null); w.is.sun = () => sun(GREY); assert.equal((await w.more()).solar!.days[0]!.each.length, 2);
  mock.timers.setTime(NOW + 3 * HOUR); w.is.sun = () => new Response('', { status: 503 }); assert.equal((await w.more()).solar!.days.length, 2, 'what was kept does while it’s down'); mock.timers.setTime(NOW);
});
test('it’s asked for as something of theirs is, from what’s held back for that', async () => {
  const w = await stage({ chose: { roofs: [roof({ lat: 54.49, lon: -.61 })] } }), key = `asked:${new Date().toISOString().slice(0, 10)}`; await add(w.env, ada, { type: 'place', title: 'Whitby', data: { lat: 54.49, lon: -.61, saved: true } }); await w.env.DB.prepare('INSERT INTO cache (key, value, until) VALUES (?1, ?2, ?3)').bind(`${key}:in`, String(MOST.in), NOW + DAY).run(); assert.ok((await w.more(ada, { lat: 54.49, lon: -.61 })).solar); assert.ok(Number(await w.env.DB.prepare('SELECT value FROM cache WHERE key = ?1').bind(`${key}:held`).first('value')) >= 2);
});

/* ---- being told ---- */
async function telling(chose: object = {}) {
  mock.timers.setTime(NOW); const w = await stage({ chose: { roofs: [roof()], sun: true, ...chose } }), me = background(ada, 'system'); let has: string[] = [];
  const look = async (h: number, { rain = true, took = true } = {}) => { mock.timers.setTime(T0 + h * HOUR); const r = await w.quietly(() => w.core.ok(me, 'weather.notices', { body: { told: has, rain } })); has = took ? r.notices.map((n) => n.id) : has; return r; }; return { ...w, look, titles: async (h: number, o?: { rain?: boolean; took?: boolean }) => (await look(h, o)).notices.map((n) => n.title) };
}
test('told once for a spell, an hour and a half ahead at most, and no longer than it’s news', async () => {
  const w = await telling(); assert.deepEqual(await w.look(9), { notices: [], over: [], next: '2026-10-29T09:30:00.000Z' }); const { notices } = await w.look(9.5); assert.deepEqual(notices, [{ id: `sun:50.87,0.01:${T0 + 11 * HOUR}`, title: 'Sun on your panels from about 11:00', body: 'Lewes: until about 15:00, at its best 12:00 to 14:00. A good time for the washing machine.', url: '/weather', tag: 'sun:50.87,0.01', until: '2026-10-29T11:30:00.000Z', urgent: false }]);
  for (const h of [10, 11, 13, 16]) assert.deepEqual(await w.titles(h), []); w.is.sun = () => sun({ 12: 100, 13: 400, 14: 500, 15: 400 }); await w.env.DB.prepare("DELETE FROM cache WHERE key LIKE 'panels:%'").run(); assert.deepEqual(await w.titles(11.5), [], 'and it’s the same one when the forecast moves it'); await w.env.DB.prepare('DELETE FROM cache').run(); w.is.sun = () => sun(GREY); assert.deepEqual(await w.titles(34.5), ['Sun on your panels from about 11:00'], 'and tomorrow is another');
});
test('what live hadn’t taken is offered again, as the same one', async () => { const w = await telling(), a = await w.look(9.5, { took: false }), b = await w.look(11.25); assert.equal(a.notices[0]!.id, b.notices[0]!.id); assert.equal(b.notices[0]!.title, 'Sun on your panels now'); assert.deepEqual(await w.titles(11.4), []); });
test('twice a day at most', async () => { const w = await telling(); w.is.sun = () => sun({ 10: 500, 11: 90, 12: 90, 13: 500, 14: 90, 15: 90, 16: 500 }); assert.deepEqual([await w.titles(8.5), await w.titles(11), await w.titles(14)], [['Sun on your panels from about 09:00'], ['Sun on your panels from about 12:00'], []]); });
test('a grey day says nothing, nor does one that can’t be had, and neither does the night', async () => { const w = await telling(); w.is.sun = () => new Response('', { status: 503 }); assert.deepEqual(await w.look(10), { notices: [], over: [], next: '2026-10-29T10:30:00.000Z' }); w.is.sun = () => sun({ 12: 150 }); assert.deepEqual(await w.titles(10.5), []); });
test('while a notice would only wait it isn’t looked for, and with nothing else on there’s nothing to come back for', async () => { const w = await telling(); assert.deepEqual(await w.look(9.5, { rain: false }), { notices: [], over: [], next: null }); assert.deepEqual(w.is.asked, []); assert.deepEqual(await w.titles(9.75), ['Sun on your panels from about 11:00']); });
test('beside rain and warnings, it’s looked at when the first of them is; and turned off, not at all', async () => {
  const w = await telling({ rain: ['home'] }); assert.equal((await w.look(9)).next, '2026-10-29T09:10:00.000Z'); await w.choose({ rain: [], sun: false }); assert.deepEqual(await w.look(9.5), { notices: [], over: [], next: null }); assert.deepEqual(w.is.asked, []);
});
test('each place has its own, called what they call it, and opens there', async () => {
  const w = await telling({ sun: false }), p = await add(w.env, ada, { type: 'place', title: 'The allotment', data: { lat: 54.4911, lon: -.6112, saved: true } }); await w.choose({ roofs: [roof(), roof({ id: 'b', lat: 54.49, lon: -.61, place: 'Whitby' }), roof({ id: 'c', lat: 40.4, lon: -3.7, place: 'Madrid' })], sun: true }); const { notices } = await w.look(10); assert.deepEqual(notices.map((n) => [n.body.split(':')[0], n.url]), [['Lewes', '/weather'], ['The allotment', `/weather?place=${p.id}`], ['Madrid', '/weather?lat=40.4&lon=-3.7&label=Madrid']]);
});

/* ---- from the older InFlite ---- */
type Kept = { ver: number; data: { settings: { solar?: { on: boolean; alert: boolean; zones?: object[] } } & Record<string, unknown> } };
async function across(o: { edit?: (s: Kept['data']['settings']) => void; go?: boolean } = {}) {
  mock.timers.setTime(NOW); const old = older({ weather }); await old.order({ area: 'weather', do: 'fill' }); const env = envWith({ GEN1: old }), core = tester('core', handlers, env), me: Actor = { ...maya, gen1: await old.as('maya') }, box = old.state('weather'), kept = () => box.get<Kept>('maya/kept')!, edit = (f: (s: Kept['data']['settings']) => void) => { const k = kept(); f(k.data.settings); box.put('maya/kept', { ver: k.ver + 1, data: k.data }); }; if (o.edit) edit(o.edit);
  const asks: string[] = [], real = old.fetch; old.fetch = (r, i) => { asks.push(`${i?.method ?? 'GET'} ${new URL(String(r)).pathname}`); return real(r, i); };
  const run = async (to: 'here' | 'back' = 'here') => { for (let n = 0; n < 12; n++) { const r = await core.call(background(me, 'connector'), 'carry.run', { body: { area: 'weather', to } }); if (!r.ok) throw new Error(r.error.code); const a = r.body as AnswerOf<'carry.run'>; Object.assign(me, a.account); if (a.next !== 0) return { ...a, touched: r.touched }; } throw new Error('it never ends'); };
  const w = { old, env, me, edit, asks, run, kept, alert: () => kept().data.settings.solar!.alert, wait: () => { mock.timers.setTime(Date.now() + 11 * MIN); }, chosen: () => core.ok(me, 'weather.choices'), choose: (body: object) => core.ok(me, 'weather.choose', { body }), bring: () => core.ok(me, 'weather.bring', { body: { yes: true } }), was: async () => JSON.parse((await env.DB.prepare('SELECT kept FROM crossings').first<string>('kept'))!) as { sun?: true } }; if (o.go !== false) await run(); return w;
}
const TWO = [{ id: 'z1', name: 'Roof', lat: 50.87, lon: .01, place: 'Lewes', faces: 's', pitch: 35, kw: 3.6 }, { id: 'z2', name: 'Shed', lat: 50.87, lon: .01, place: 'Lewes', faces: 'w', pitch: 20, kw: 1.2 }], YES = { ready: true }, STILL = /still tells you when the sun’s coming out on your solar panels/;
test('their panels come across with their places, and work at once; and the older one goes on telling them until they say', async () => {
  const w = await across(), a = await w.chosen(); assert.deepEqual([a.choices.roofs, a.choices.sun, a.olderSun], [TWO, false, YES]); assert.equal(w.alert(), true); assert.match((await w.run()).left.join(' '), STILL); const more = await online((u) => tilted(u) ? sun(GREY) : u.pathname === '/v1/forecast' ? meteo(ZONE, addDays(D, -1), 6) : undefined, () => tester('core', handlers, w.env).ok(w.me, 'weather.more', { query: { lat: 50.87, lon: .01 } })); assert.deepEqual(more.solar!.days[0]!.each.map((e) => e.name), ['Roof', 'Shed']);
});
test('told from here, it’s stopped there, and nothing else of theirs is touched', async () => {
  const w = await across(), was = w.kept(); const a = await w.choose({ sun: true }); assert.deepEqual([a.choices.sun, a.olderSun, w.alert()], [true, null, false]); assert.deepEqual({ ...w.kept().data, settings: 0 }, { ...was.data, settings: 0 }); assert.deepEqual({ ...w.kept().data.settings, solar: 0 }, { ...was.data.settings, solar: 0 }); assert.equal((await w.was()).sun, true); assert.doesNotMatch((await w.run()).left.join(' '), STILL); await w.choose({ sun: false }); assert.equal(w.alert(), false, 'turned off here it’s off, not back there');
});
test('if it can’t be stopped there they’re told by both, which is said at once, and it can be tried again', async () => {
  const w = await across(); await w.chosen(); await w.old.order({ area: 'weather', do: 'stop', as: '503', after: 0 }); const m = mock.method(console, 'error', () => {}); const a = await w.choose({ sun: true }); assert.deepEqual([a.choices.sun, a.olderSun, w.alert()], [true, YES, true]); await w.old.order({ area: 'weather', do: 'back' }); m.mock.restore(); assert.deepEqual((await w.chosen()).olderSun, YES); assert.equal((await w.choose({ sun: true })).olderSun, null); assert.equal(w.alert(), false);
});
test('having the weather told from here brings this with it', async () => { const w = await across(), a = await w.bring(); assert.deepEqual([a.choices.sun, a.olderSun, a.older, w.alert()], [true, null, null, false]); });
test('going back, it tells them again and this stops; and if it can’t, nothing has', async () => {
  const w = await across(); await w.choose({ sun: true }); await w.old.order({ area: 'weather', do: 'stop', as: '503', after: 0 }); await assert.rejects(w.run('back')); assert.deepEqual([(await w.env.DB.prepare("SELECT json_extract(data, '$.sun') s FROM weather_choices").first('s')), w.alert(), (await w.was()).sun], [1, false, true]); await w.old.order({ area: 'weather', do: 'back' }); await w.run('back'); const a = await w.chosen(); assert.deepEqual([a.choices.sun, a.choices.roofs, w.alert(), (await w.was()).sun], [false, TWO, true, undefined], 'and the panels stay, as the places do');
  const own = await across({ edit: (s) => { s.solar!.alert = false; } }); await own.choose({ sun: true }); await own.run('back'); assert.deepEqual([own.alert(), (await own.chosen()).choices.sun], [false, true], 'what it never told them of isn’t turned on there');
});
test('no device there is told, or it’s off, or there are none: nothing’s said, and it isn’t asked about', async () => {
  const quiet = await across(); quiet.old.state('weather').put('maya/devices', []); quiet.wait(); assert.equal((await quiet.chosen()).olderSun, null); const off = await across({ edit: (s) => { s.solar!.on = false; } }); off.asks.length = 0; const a = await off.chosen(); assert.deepEqual([a.choices.roofs, a.olderSun], [[], null]); assert.ok(!off.asks.some((x) => x.includes('notify'))); assert.doesNotMatch((await off.run()).left.join(' '), STILL);
});
test('someone whose places came before panels could has theirs at the next look, once, unless they’ve chosen here', async () => {
  const w = await across(); await w.env.DB.prepare("UPDATE weather_choices SET data = json_remove(data, '$.roofs')").run(); const r = await w.run(); assert.deepEqual((await w.chosen()).choices.roofs, TWO); assert.ok(r.touched?.some((t) => t.kind === 'account')); await w.choose({ roofs: [] }); await w.run(); assert.deepEqual((await w.chosen()).choices.roofs, [], 'taken off here, they stay off'); const mine = [{ ...TWO[0]!, id: 'own', name: 'Garage', kw: null }]; await w.choose({ roofs: mine }); await w.run(); assert.deepEqual((await w.chosen()).choices.roofs, mine);
  const before = await across({ go: false }); await before.env.DB.prepare("INSERT INTO weather_choices (account, data, updated) VALUES ('acc_maya', ?1, 1)").bind(JSON.stringify({ roofs: mine })).run(); await before.run(); assert.deepEqual((await before.chosen()).choices.roofs, mine);
});
test('before their places come, and once they’ve gone back, the older one isn’t stopped, and it’s said that both tell them', async () => {
  const w = await across({ go: false }), a = await w.choose({ roofs: TWO.slice(0, 1), sun: true }); assert.deepEqual([a.choices.sun, a.olderSun, w.alert()], [true, { ready: false }, true]); await w.run(); assert.deepEqual([(await w.chosen()).olderSun, (await w.choose({ sun: true })).olderSun, w.alert()], [YES, null, false]); await w.run('back'); assert.deepEqual([(await w.choose({ sun: true })).olderSun, w.alert()], [{ ready: false }, true]);
});
test('with no panels here there’s nothing to be told of, so it isn’t stopped there', async () => {
  const w = await across(); await w.choose({ roofs: [] }); await assert.rejects(w.choose({ sun: true }), /Add your solar panels first/); await assert.rejects(w.choose({ roofs: [], sun: true }), /Add your solar panels first/); assert.deepEqual([w.alert(), (await w.chosen()).choices.sun], [true, false]); assert.equal((await w.choose({ roofs: TWO, sun: true })).choices.sun, true); assert.equal(w.alert(), false);
});
test('gone back with everything it told them, and brought again: all of it goes, and all of it comes', async () => {
  const w = await across(), told = () => w.old.state('weather').get<{ data: { notify: { places: object[] } } }>('maya/kept')!.data.notify.places.length, was = told(); await w.bring(); assert.deepEqual([told(), w.alert()], [0, false]); await w.run('back'); await w.run('back'); assert.deepEqual([told(), w.alert(), (await w.chosen()).choices.sun], [was, true, false]); await w.run(); const a = await w.bring(); assert.deepEqual([told(), w.alert(), a.choices.sun, a.choices.warn.length], [0, false, true, 2]);
});
