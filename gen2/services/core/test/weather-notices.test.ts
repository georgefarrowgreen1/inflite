// What someone's told of the weather: rain on its way, and warnings as they come, are made worse and are lifted. And what they choose.
import { after, before, mock, test } from 'node:test'; import assert from 'node:assert/strict'; import { registerHooks } from 'node:module';
import { Refused, type Actor } from '@inflite/contract'; import { background, type Handlers } from '@inflite/server'; import { tester } from '@inflite/server/testing.ts';
import type { Env } from '../src/env.ts'; import type { OldNotify, Older } from '../src/weather/older.ts'; import { alert, box, feeds, flood, type Alert } from './feeds.ts'; import { ada, add, at, envWith, gen1, maya, meteo, online, shared, tom } from './scene.ts';
// (the first InFlite, as somebody else's file will have it: what it tells someone, and changing that. So everything that asks it is opened after this)
interface Old { now: OldNotify | null; ready: boolean; /** how the next changes go: refused before or after they're made, or a change of theirs just before */ fails: ('before' | 'after' | (() => void))[]; down: boolean; asked: number }
const old: Old = { now: null, ready: true, fails: [], down: false, asked: 0 }, on = (n: OldNotify) => n.places.some((p) => p.rain || p.warn) || n.email.warn;
(globalThis as { old?: unknown }).old = {
  async of(): Promise<Older> { if (old.down) throw new Refused('source_down'); const n = old.now; return n && on(n) ? { rain: n.places.filter((p) => p.rain).map((p) => p.name), warn: n.places.filter((p) => p.warn).map((p) => p.name), emails: n.email.warn, ready: old.ready } : null; },
  async notify(change: (n: OldNotify) => Partial<OldNotify>): Promise<OldNotify> { if (old.down) throw new Refused('source_down'); let set = change(structuredClone(old.now!)); if (!Object.keys(set).length) return structuredClone(old.now!); const how = old.fails.shift(); if (how === 'before') throw new Refused('source_down'); if (typeof how === 'function') { how(); set = change(structuredClone(old.now!)); } const was = structuredClone(old.now!); old.now = { ...old.now!, ...set }; old.asked++; if (how === 'after') throw new TypeError('cut off'); return was; },
};
registerHooks({ resolve: (s, c, next) => /\/older\.ts$/.test(s) && /\/weather\//.test(c.parentURL ?? '') ? { url: 'data:text/javascript,export const olderOf = () => globalThis.old.of(); export const oldNotify = (_, __, change) => globalThis.old.notify(change); export const theirs = () => { throw new Error("asked only with nobody pressing"); }; export const saidOf = theirs;', shortCircuit: true } : next(s, c) });
const { handlers } = await import('../src/handlers.ts'), { comingRain, sayFall, sayWarning, subjectOf } = await import('../src/weather/notices.ts');

const MIN = 60e3, HOUR = 60 * MIN, DAY = 24 * HOUR, NOW = Date.parse('2026-12-17T14:05:00Z'), HERE = box(50.7, -.3, 51, .3), BRISTOL = { lat: 51.45, lon: -2.59 }, THERE = box(51.3, -2.8, 51.6, -2.4);
before(() => { mock.timers.enable({ apis: ['Date'], now: NOW }); }); after(() => { mock.timers.reset(); });
/** A forecast whose quarters, from the one it's in, have these mm in them. */
const sky = (mm: number[], o: { snow?: true; zone?: string } = {}) => { const from = Math.floor(Date.now() / (15 * MIN)) * 900, n = [...mm, ...Array(20 - mm.length).fill(0) as number[]]; return { ...meteo(o.zone ?? 'Europe/London', '2026-12-16', 5), minutely_15: { time: [...n, 0].map((_, i) => from + i * 900), precipitation: [0, ...n], weather_code: [0, ...n.map((x) => x ? o.snow ? 73 : 61 : 3)] } }; };
const wind = (id: string, o: Alert = {}) => alert(id, NOW, { event: 'Yellow wind warning', onset: NOW + HOUR, expires: NOW + 9 * HOUR, polygon: HERE, headline: 'Strong winds may cause some disruption', ...o }), AMBER: Alert = { level: '3; orange; Severe', event: 'Amber wind warning' }, RED: Alert = { level: '4; red; Extreme', event: 'Red wind warning' }, RAIN: Alert = { type: '10; Rain', event: 'Yellow rain warning', headline: 'Heavy rain may lead to flooding' };
type Ans = (u: URL) => unknown;
/** Ada, at home in Lewes, and what's in the sky and in force there. */
async function ready(chose: object = {}, who: Actor = ada) {
  const env = envWith(), core = tester('core', handlers as Handlers<'core', Env>, env), is = { rain: [] as number[], uk: [] as unknown[] | null, floods: [] as unknown[] | null, sky: null as Ans | null }, asked: string[] = [], me = background(who, 'system');
  const answers: Ans = (u) => { const own = is.sky?.(u); if (own !== undefined) return own; if (u.pathname === '/v1/forecast') return sky(is.rain); return feeds(Date.now(), { uk: is.uk ? { warnings: is.uk } : null, floods: is.floods ? { items: is.floods } : null })(u); };
  const quietly = async <T>(run: () => Promise<T>) => { const m = mock.method(console, 'error', () => {}); try { return await online(answers, async (a) => { const r = await run(); await core.settled(); asked.push(...a); return r; }); } finally { m.mock.restore(); } };
  let has: string[] = [];
  const w = { env, core, is, asked, quietly, choose: (body: object, a: Actor = who) => quietly(() => core.ok(a, 'weather.choose', { body })),
    /** Core's answer, as live asks for it: it says what it took last time. `took: false`: live stopped before it could. */
    async look({ rain = true, took = true } = {}) { asked.length = 0; await env.DB.prepare('DELETE FROM cache').run(); const r = await quietly(() => core.ok(me, 'weather.notices', { body: { told: has, rain } })); has = took ? r.notices.map((n) => n.id) : has; return r; },
    async after(ms: number, o?: { rain?: boolean; took?: boolean }) { mock.timers.setTime(Date.now() + ms); return w.look(o); }, titles: async (ms = 0, o?: { rain?: boolean; took?: boolean }) => (await w.after(ms, o)).notices.map((n) => n.title) };
  mock.timers.setTime(NOW); if (Object.keys(chose).length) await w.choose(chose); return w;
}

/* ---- rain ---- */
test('rain on its way: when it starts and when it’s over, in words, and only what’s worth a buzz', () => {
  const say = (mm: number[], o: { snow?: true } = {}, now = NOW) => { const from = Math.floor(now / (15 * MIN)) * 15 * MIN, f = comingRain(mm.map((x, i) => ({ at: new Date(from + i * 15 * MIN).toISOString(), time: '', mm: x, ...o })), null, now); if (!f) return null; const s = sayFall(f, 'Home', 'Europe/London', now); return `${s.title}. ${s.body}`; };
  assert.equal(say([0, 0, 1.2, .4, 0, 0, 0]), 'Heavy rain in about 25 min. Home: around 14:30, clearing around 15:00.'); assert.equal(say([0, .3, .3, 0, 0]), 'Rain in about 10 min. Home: around 14:15, clearing around 14:45.'); assert.equal(say([0, .3, .3, 0, 0], {}, NOW + 7 * MIN), 'Rain in a few minutes. Home: around 14:15, clearing around 14:45.');
  assert.equal(say([0, .12, 0, .1, 0, 0]), 'Light rain in about 10 min. Home: around 14:15, clearing around 15:00.', 'a dry quarter in the middle of it isn’t the end'); assert.equal(say([0, 0, 0, 0, .5, .5]), 'Rain in about 55 min. Home: around 15:00.', 'and with no end in sight none is given'); assert.equal(say([0, 0, 0, 0, .5], {}, NOW - 5 * MIN), 'Rain in about an hour. Home: around 15:00.'); assert.equal(say([0, .5, .5, 0, 0], { snow: true }), 'Snow in about 10 min. Home: around 14:15, clearing around 14:45.');
  assert.equal(say([.3, .3, 1]), null, 'it’s raining already'); assert.equal(say([0, 0, 0, 0, 0, 1]), null, 'more than an hour off'); assert.equal(say([0, .06, .09, 0, 0, 0]), null, 'a trace'); assert.equal(say([0, .06, 0, 0, .3, 0, 0]), 'Rain in about 55 min. Home: around 15:00, clearing around 15:15.', 'but not what comes after it'); assert.equal(say([]), null); assert.equal(say([0, 0, 0]), null);
});
test('the radar leads where it sees, and the forecast stands where it doesn’t', () => {
  const soon = (mm: number[]) => mm.map((x, i) => ({ at: new Date(NOW - 5 * MIN + i * 15 * MIN).toISOString(), time: '', mm: x })), steps = (mmh: number, from: number, seen = 1) => Array.from({ length: 25 }, (_, i) => ({ lead: i * 5, mmh: i * 5 >= from ? mmh : 0, snow: false, seen }));
  assert.equal(comingRain(soon([0, 0, 0, 0, 0, 0]), { at: NOW, steps: steps(6, 30) }, NOW)!.from, NOW + 25 * MIN); assert.equal(comingRain(soon([0, 1, 1, 0, 0, 0]), { at: NOW, steps: steps(0, 0) }, NOW), null, 'the forecast has it, and the radar sees that it isn’t coming'); assert.equal(comingRain(soon([0, 0, 0, 0]), { at: NOW, steps: steps(6, 0) }, NOW), null, 'it sees it’s raining'); assert.equal(comingRain(soon([0, 1, 1, 0, 0]), { at: NOW, steps: steps(0, 0, .2) }, NOW)!.from, NOW + 10 * MIN);
});
test('rain is told once, an hour ahead at most, and not again for three hours', async () => {
  const w = await ready({ rain: ['home'] }); w.is.rain = [0, 0, 0, 0, 0, 0, 1, 1]; assert.deepEqual(await w.look(), { notices: [], over: [], next: '2026-12-17T14:15:00.000Z' });
  const { notices: [n], next } = await w.after(30 * MIN); assert.deepEqual(n, undefined); assert.equal(next, '2026-12-17T14:45:00.000Z'); w.is.rain = [0, 0, 1.2, .5, 0, 0];
  const { notices } = await w.look(); assert.deepEqual(notices.map(({ id: _, ...x }) => x), [{ title: 'Heavy rain in about 25 min', body: 'Lewes: around 15:00, clearing around 15:30.', url: '/weather/map', tag: 'rain:home', until: '2026-12-17T15:00:00.000Z', urgent: false }]);
  assert.deepEqual(await w.titles(10 * MIN), []); assert.ok(!w.asked.some((u) => /open-meteo|rainviewer/.test(u)), 'nor is it looked for'); assert.deepEqual(await w.titles(2 * HOUR), []); assert.deepEqual(await w.titles(HOUR), ['Heavy rain in about 30 min']);
});
test('rain that’s most of an hour off is news for half an hour, and no longer', async () => { const w = await ready({ rain: ['home'] }); w.is.rain = [0, 0, 0, 0, 1, 0, 0]; assert.equal((await w.look()).notices[0]!.until, '2026-12-17T14:35:00.000Z'); });
test('told not to look for rain, it asks Open-Meteo and the radar nothing', async () => {
  const w = await ready({ rain: ['home'], warn: ['home'] }); w.is.rain = [0, 1, 1]; assert.deepEqual(await w.look({ rain: false }), { notices: [], over: [], next: '2026-12-17T14:20:00.000Z' }); assert.ok(w.asked.some((u) => u.includes('meteoalarm'))); assert.ok(!w.asked.some((u) => /open-meteo|rainviewer/.test(u)));
  await w.choose({ warn: [] }); assert.equal((await w.look({ rain: false })).next, null, 'and with only rain on, there’s nothing to come back for until live says so'); assert.equal((await w.look()).notices.length, 1);
});
test('a forecast that can’t be had says nothing, and it’s looked for again', async () => { const w = await ready({ rain: ['home'] }); w.is.sky = (u) => u.pathname === '/v1/forecast' ? new Response('', { status: 503 }) : undefined; assert.deepEqual(await w.look(), { notices: [], over: [], next: '2026-12-17T14:15:00.000Z' }); });

/* ---- warnings ---- */
test('what it’s a warning of: by its number, or else by its name', () => {
  const of = (event: string, type: number | null = null, via: 'MeteoAlarm' | null = null) => subjectOf({ event, type, via }); assert.deepEqual([of('Yellow wind warning', 1, 'MeteoAlarm'), of('Coastal event', 7, 'MeteoAlarm'), of('Yellow snow warning', 2, 'MeteoAlarm')], ['wind', 'coast', 'snow']);
  assert.deepEqual(['Flood alert', 'Severe flood warning', 'Wind Advisory', 'Severe Thunderstorm Warning', 'Winter Storm Watch', 'Red Flag Warning', 'Rip Current Statement', 'Freeze Watch', 'Dense Fog Advisory', 'Special Weather Service Notice', '…'].map((e) => of(e)), ['flood', 'flood', 'wind', 'storm', 'snow', 'fire', 'rip-current-statement', 'frost', 'fog', 'special-weather-service-notice', '-']);
});
test('turning a place on says nothing of what’s already in force', async () => {
  const w = await ready({ warn: ['home'] }); w.is.uk = [wind('a', AMBER)]; assert.deepEqual(await w.look(), { notices: [], over: [], next: '2026-12-17T14:20:00.000Z' }); assert.deepEqual(await w.titles(15 * MIN), []);
  w.is.uk.push(wind('b', RAIN)); assert.deepEqual(await w.titles(15 * MIN), ['Yellow rain warning']); await w.choose({ warn: [] }); assert.deepEqual(await w.look(), { notices: [], over: ['warn:home:rain'], next: null }, 'and what’s waiting of a place turned off isn’t wanted');
  w.is.uk.push(wind('c', { ...RED, type: '3; Storm', event: 'Red storm warning' })); await w.choose({ warn: ['home'] }); assert.deepEqual(await w.titles(), []); assert.deepEqual(await w.titles(15 * MIN), []);
});
test('one source not answering as it’s turned on: what it had already isn’t news when it does', async () => {
  const w = await ready({ warn: ['home'] }), f = [flood('054WAFARAWY', 3, NOW)]; w.is.sky = (u) => u.pathname.endsWith('/floodAreas') ? { items: [{ notation: '054WAFARAWY', lat: 50.87, long: 0 }] } : u.pathname.endsWith('/polygon') ? { type: 'Polygon', coordinates: [[[-.1, 50.8], [.1, 50.8], [.1, 50.95], [-.1, 50.95], [-.1, 50.8]]] } : undefined; w.is.floods = null; w.is.uk = [wind('a')]; assert.deepEqual(await w.titles(), []); assert.deepEqual(await w.titles(15 * MIN), []);
  w.is.floods = f; assert.deepEqual(await w.titles(15 * MIN), []); w.is.floods = [flood('054WAFARAWY', 2, NOW)]; const { notices: [n] } = await w.after(15 * MIN); assert.deepEqual([n!.title, n!.body, n!.urgent, n!.tag], ['Flood warning', 'Lewes: Environment Agency. In force now. Flooding is expected: act now.', true, 'warn:home:flood']);
  const x = await ready({ warn: ['home'] }); x.is.sky = w.is.sky; x.is.floods = null; await x.look(); x.is.floods = f; assert.deepEqual(await x.titles(3 * HOUR), ['Flood alert'], 'and one that’s been silent for hours is believed');
  const y = await ready({ warn: ['home'] }); y.is.uk = null; y.is.floods = null; assert.deepEqual(await y.look(), { notices: [], over: [], next: '2026-12-17T14:20:00.000Z' }); y.is.uk = [wind('a')]; y.is.floods = []; assert.deepEqual(await y.titles(15 * MIN), [], 'nothing answered, so it hasn’t been looked at yet');
});
test('a new warning, in full: amber and red are urgent, yellow and rain aren’t', async () => {
  const w = await ready({ warn: ['home'] }); await w.look(); w.is.uk = [wind('urn:oid:2.49.a b&c', { onset: Date.parse(at('2026-12-18', '03:00')), expires: Date.parse(at('2026-12-18', '15:00')) })];
  const { notices } = await w.look(); assert.deepEqual(notices, [{ id: 'warn:home:urn:oid:2.49.a b&c:2', title: 'Yellow wind warning', body: 'Lewes: Met Office. From 03:00 to 15:00 tomorrow. Strong winds may cause some disruption.', url: '/weather?warning=urn%3Aoid%3A2.49.a+b%26c', tag: 'warn:home:wind', until: '2026-12-18T02:05:00.000Z', urgent: false }]);
  for (const [o, urgent] of [[AMBER, true], [RED, true]] as const) { const x = await ready({ warn: ['home'] }); await x.look(); x.is.uk = [wind('a', o)]; assert.equal((await x.look()).notices[0]!.urgent, urgent); }
  const long = sayWarning({ w: { event: 'Yellow wind warning', via: 'MeteoAlarm', level: 2, issuer: 'Met Office', headline: 'Gusts of fifty miles an hour are likely. '.repeat(9), text: null, onset: null, expires: null } as never, raised: false }, 0, 'Home', 'Europe/London', NOW).body; assert.ok([...long].length <= 240 && long.endsWith('…'), long);
});
test('a yellow one that’ll wait for the morning names its days, and is still worth saying however long they’re quiet for', async () => {
  const w = await ready({ warn: ['home'] }); await w.look({ rain: false }); w.is.uk = [wind('a', { onset: Date.parse(at('2026-12-18', '03:00')), expires: Date.parse(at('2026-12-18', '15:00')) })]; const { notices: [n] } = await w.look({ rain: false });
  assert.deepEqual([n!.body, n!.until], ['Lewes: Met Office. From 03:00 to 15:00 on Friday. Strong winds may cause some disruption.', '2026-12-18T14:05:00.000Z'], 'read on Friday, “tomorrow” would be Saturday'); w.is.uk = [wind('b', { ...AMBER, onset: NOW - HOUR, expires: Date.parse(at('2026-12-18', '15:00')) })]; assert.match((await w.look({ rain: false })).notices[0]!.body, /Until 15:00 tomorrow\./, 'an amber one comes now');
});
test('raised is news, reissued isn’t, and nor is lowered', async () => {
  const w = await ready({ warn: ['home'] }); await w.look(); w.is.uk = [wind('a')]; assert.deepEqual(await w.titles(), ['Yellow wind warning']); w.is.uk = [wind('b')]; assert.deepEqual(await w.titles(15 * MIN), []); w.is.uk = [wind('b', AMBER)]; const { notices: [n], over } = await w.after(15 * MIN);
  assert.deepEqual([n!.title, n!.urgent, n!.tag, over], ['Raised to amber: wind warning', true, 'warn:home:wind', []], 'it takes the yellow one’s place'); w.is.uk = [wind('c')]; assert.deepEqual(await w.titles(15 * MIN), []); w.is.uk = [wind('d', RED)]; assert.deepEqual(await w.titles(15 * MIN), ['Raised to red: wind warning']);
});
test('several at once are one notice, of the worst, and the rest aren’t told again', async () => {
  const w = await ready({ warn: ['home'] }); await w.look(); w.is.uk = [wind('a'), wind('b', { ...RAIN, level: '3; orange', event: 'Amber rain warning' }), wind('c', { type: '4; Fog', event: 'Yellow fog warning' }), wind('d', { expires: NOW + 20 * HOUR })];
  assert.deepEqual(await w.titles(), ['Amber rain warning (and 2 more)']); assert.deepEqual(await w.titles(15 * MIN), []); w.is.uk = [w.is.uk[0]]; assert.deepEqual(await w.look(), { notices: [], over: ['warn:home:rain'], next: '2026-12-17T14:35:00.000Z' });
});
test('a warning withdrawn is named in `over`, for a day', async () => {
  const w = await ready({ warn: ['home'] }); await w.look(); w.is.uk = [wind('a')]; await w.look(); assert.deepEqual((await w.after(15 * MIN)).over, []); w.is.uk = []; assert.deepEqual((await w.after(15 * MIN)).over, ['warn:home:wind']); assert.deepEqual((await w.after(HOUR)).over, ['warn:home:wind']); assert.deepEqual((await w.after(DAY)).over, []);
  const x = await ready({ warn: ['home'] }); await x.look(); x.is.uk = [wind('a')]; await x.look(); x.is.uk = []; await x.after(15 * MIN); x.is.uk = [wind('b')]; const { notices, over } = await x.after(15 * MIN); assert.deepEqual([notices.map((n) => n.title), over], [['Yellow wind warning'], []], 'and another after it is news'); assert.deepEqual((await x.after(15 * MIN)).over, []);
  x.is.uk = []; await x.after(15 * MIN); x.is.uk = [wind('b')]; const { notices: [again] } = await x.after(15 * MIN); assert.equal(again!.title, 'Yellow wind warning', 'the very one, back again'); assert.notEqual(again!.id, notices[0]!.id, 'by a name live hasn’t had');
});
test('nothing’s called off while a source is missing', async () => {
  const w = await ready({ warn: ['home'] }); await w.look(); w.is.uk = [wind('a')]; await w.look(); w.is.uk = null; assert.deepEqual((await w.after(15 * MIN)).over, []); w.is.uk = []; w.is.floods = null; assert.deepEqual((await w.after(15 * MIN)).over, []); w.is.floods = []; assert.deepEqual((await w.after(15 * MIN)).over, ['warn:home:wind']);
});
test('one only counted in a notice that’s called off is told of by itself', async () => {
  const w = await ready({ warn: ['home'] }); await w.look(); const rain = wind('b', { ...RAIN, onset: NOW + 2 * HOUR }); w.is.uk = [wind('a'), rain]; assert.deepEqual(await w.titles(), ['Yellow wind warning (and 1 more)']); await w.after(15 * MIN);
  w.is.uk = [rain]; const { notices, over } = await w.after(15 * MIN); assert.deepEqual([notices.map((n) => n.title), over], [['Yellow rain warning'], ['warn:home:wind']]); assert.deepEqual(await w.titles(15 * MIN), []);
  const x = await ready({ warn: ['home'] }); await x.look(); x.is.uk = [wind('a', AMBER), rain]; await x.look(); x.is.uk = [rain]; assert.deepEqual(await x.titles(15 * MIN), [], 'an amber one went at once, so they’ve had it');
});
test('raised in a notice of something worse, the milder one still waiting isn’t told later', async () => {
  const w = await ready({ warn: ['home'] }); await w.look(); w.is.uk = [wind('a')]; await w.look(); w.is.uk = [wind('a2', AMBER), wind('r', { ...RAIN, level: '4; red', event: 'Red rain warning' })]; const { notices, over } = await w.after(15 * MIN); assert.deepEqual([notices.map((n) => n.title), over], [['Red rain warning (and 1 more)'], ['warn:home:wind']]);
});
test('a note not acknowledged is offered again with the same id', async () => {
  const w = await ready({ rain: ['home'], warn: ['home'] }); await w.look(); w.is.uk = [wind('a'), wind('b', RAIN)]; w.is.rain = [0, 0, 1, 0, 0]; const one = await w.after(0, { took: false }); w.is.rain = [0, 1, 0, 0]; const two = await w.after(5 * MIN);
  assert.equal(one.notices.length, 2); assert.deepEqual(two.notices.map((n) => n.id), one.notices.map((n) => n.id)); assert.equal(two.notices[0]!.title, 'Yellow wind warning (and 1 more)'); assert.deepEqual(two.notices[1]!.title, 'Heavy rain in a few minutes', 'said as it is now'); assert.deepEqual((await w.after(5 * MIN)).notices, []);
});
test('a flood that’s listed for days is told once, and what’s over is forgotten', async () => {
  const w = await ready({ warn: ['home'] }); w.is.sky = (u) => u.pathname.endsWith('/floodAreas') ? { items: [{ notation: '054WAFARAWY', lat: 50.87, long: 0 }] } : u.pathname.endsWith('/polygon') ? { type: 'Polygon', coordinates: [[[-.1, 50.8], [.1, 50.8], [.1, 50.95], [-.1, 50.95], [-.1, 50.8]]] } : undefined; await w.look(); w.is.floods = [flood('054WAFARAWY', 3, NOW)]; assert.deepEqual(await w.titles(), ['Flood alert']); for (let i = 0; i < 16; i++) assert.deepEqual(await w.titles(5 * HOUR), []);
  w.is.floods = []; await w.titles(HOUR); await w.titles(2 * DAY); assert.deepEqual((await w.env.DB.prepare('SELECT id FROM weather_told').all()).results, [{ id: 'base:home' }]);
});
test('each place by itself, on its own clocks, and one that can’t be read takes nothing from the rest', async () => {
  const w = await ready(), p = await add(w.env, ada, { type: 'place', title: 'Gran’s', data: { ...BRISTOL, saved: true } }); await w.choose({ rain: ['home', p.id], warn: ['home', p.id] }); await w.look({ rain: false }); w.is.uk = [wind('a'), wind('b', { ...AMBER, polygon: THERE, onset: NOW - HOUR })];
  w.is.sky = (u) => u.pathname === '/v1/forecast' && u.searchParams.get('latitude') === '51.45' ? sky([0, 1, 0, 0], { zone: 'Europe/Paris' }) : u.pathname === '/v1/forecast' ? new Response('', { status: 500 }) : undefined; const { notices } = await w.look();
  assert.deepEqual(notices.map((n) => [n.title, n.body, n.url, n.tag]), [['Yellow wind warning', 'Lewes: Met Office. From 15:05 to 23:05. Strong winds may cause some disruption.', '/weather?warning=a', 'warn:home:wind'], ['Amber wind warning', 'Gran’s: Met Office. Until 00:05 tomorrow. Strong winds may cause some disruption.', `/weather?place=${p.id}&warning=b`, `warn:${p.id}:wind`], ['Heavy rain in about 10 min', 'Gran’s: around 15:15, clearing around 15:30.', `/weather/map?place=${p.id}`, `rain:${p.id}`]]);
  assert.equal(w.asked.filter((u) => u.includes('feeds-united-kingdom')).length, 1, 'and one feed is asked for once');
});
test('with nothing chosen, nothing’s asked and there’s nothing to come back for', async () => { const w = await ready(); assert.deepEqual(await w.look(), { notices: [], over: [], next: null }); assert.deepEqual(w.asked, []); });
test('at the most places there can be, everything’s still written', async () => {
  const w = await ready(), ids = await Promise.all(Array.from({ length: 11 }, async (_, i) => (await add(w.env, ada, { type: 'place', title: `Place ${i}`, data: { lat: 50.8 + i / 100, lon: 0, saved: true } })).id)); await w.choose({ rain: ['home', ...ids], warn: ['home', ...ids] }); await w.look({ rain: false }); w.is.uk = [wind('a', { ...AMBER, polygon: box(50, -1, 52, 1) })]; w.is.rain = [0, 1, 0, 0]; assert.equal((await w.look()).notices.length, 24); assert.equal((await w.after(10 * MIN)).notices.length, 0);
});

/* ---- choosing ---- */
test('what someone chooses: a part at a time, only of places they have, and their clock is told', async () => {
  const w = await ready(), p = await add(w.env, ada, { type: 'place', title: 'Allotment', data: { ...BRISTOL, saved: true } }); await add(w.env, ada, { type: 'place', title: 'Not kept', data: BRISTOL }); old.now = null;
  const none = { choices: { rain: [], warn: [], outings: ['run', 'walk', 'ride'], also: [], roofs: [], sun: false, commute: null, page: null }, places: [{ key: 'home', label: 'Lewes' }, { key: p.id, label: 'Allotment' }], older: null, olderSun: null }; assert.deepEqual(await w.quietly(() => w.core.ok(ada, 'weather.choices')), none, 'all off, for someone new');
  assert.deepEqual((await w.choose({ rain: [p.id, 'home', p.id] })).choices, { ...none.choices, rain: [p.id, 'home'] }); assert.deepEqual((await w.choose({ outings: ['swim'], also: ['stars'] })).choices, { ...none.choices, rain: [p.id, 'home'], outings: ['swim'], also: ['stars'] }); assert.deepEqual((await w.choose({ outings: [] })).choices.outings, [], 'none is a choice too');
  const r = await w.quietly(() => w.core.call(ada, 'weather.choose', { body: { warn: ['home'] } })); assert.ok(r.ok && r.touched?.some((t) => t.space === 'acc_ada' && t.kind === 'account'));
  await w.core.ok(ada, 'items.remove', { params: { id: p.id }, query: { version: p.version } }); assert.deepEqual((await w.choose({ rain: [p.id, 'home'] })).choices.rain, ['home'], 'one that’s gone is let go of');
  const refused = async (rain: string[], who: Actor = ada) => { const x = await w.quietly(() => w.core.call(who, 'weather.choose', { body: { rain } })); return x.ok ? null : [x.error.code, x.error.message]; }; assert.deepEqual(await refused(['home', 'itm_nobodys']), ['not_found', 'That place isn’t here any more.']); assert.deepEqual(await refused(['home'], maya), ['cannot', 'Set your home first, then choose what to be told about it.']); assert.deepEqual((await w.quietly(() => w.core.ok(ada, 'weather.choices'))).choices.rain, ['home']);
  await assert.rejects(w.choose({ rain: Array.from({ length: 13 }, (_, i) => `itm_${i}`) }));
});
test('a home that’s only known from the older InFlite isn’t lost while that doesn’t answer', async () => {
  const w = await ready(), me: Actor = { ...maya, gen1: { id: 'x', cookie: 'y' } }, there = (up: boolean) => { w.env.GEN1 = gen1(up ? { '/api/weather/me': { data: { places: [{ name: 'Whitby', lat: 50.87, lon: .01 }] } } } : {}) as never; }, look = async (told: string[] = [], a = me) => { await w.env.DB.prepare('DELETE FROM cache').run(); return w.quietly(() => w.core.ok(background(a, 'system'), 'weather.notices', { body: { told, rain: true } })); };
  const choose = async (body: object) => { await w.env.DB.prepare('DELETE FROM cache').run(); return w.choose(body, me); }, p = await add(w.env, me, { type: 'place', title: 'Gran’s', data: { ...BRISTOL, saved: true } }); there(true); await choose({ rain: ['home'], warn: ['home'] }); await look(); w.is.uk = [wind('a')]; const { notices: [n] } = await look(); assert.equal(n!.title, 'Yellow wind warning');
  there(false); assert.deepEqual(await look([n!.id]), { notices: [], over: [], next: '2026-12-17T14:15:00.000Z' }, 'nothing’s called off, and it’s looked at again'); const a = await choose({ rain: ['home', p.id] }); assert.deepEqual([a.choices.rain, a.choices.warn, a.places], [['home', p.id], ['home'], [{ key: 'home', label: 'Home' }, { key: p.id, label: 'Gran’s' }]]); assert.deepEqual((await choose({ rain: [p.id] })).choices.rain, [p.id], 'and it can be turned off');
  there(true); assert.deepEqual((await look()).notices, []); assert.deepEqual((await choose({})).choices.warn, ['home']); assert.deepEqual((await look([], maya)).over, ['warn:home:wind'], 'someone who has none has none');
});
test('two devices at once, each changing its own part, both have what they chose', async () => { const w = await ready(); await w.quietly(() => Promise.all([w.core.ok(ada, 'weather.choose', { body: { rain: ['home'] } }), w.core.ok(ada, 'weather.choose', { body: { warn: ['home'] } })])); const { choices } = await w.choose({}); assert.deepEqual([choices.rain, choices.warn], [['home'], ['home']]); });
test('a place in a space they’ve left is no longer theirs to be told of, or to choose', async () => {
  const w = await ready({}, tom); await shared(w.env, 'spc_home', 'Home', [[maya, 'owner'], [tom, 'view']]); const p = await add(w.env, maya, { type: 'place', title: 'The hall', space: 'spc_home', data: { lat: 50.87, lon: .01, saved: true } }), own = await add(w.env, maya, { type: 'place', title: 'Mine', data: { ...BRISTOL, saved: true } });
  await w.choose({ rain: [p.id] }); await assert.rejects(w.choose({ rain: [own.id] }), /not_found/); w.is.rain = [0, 1, 0, 0]; assert.deepEqual((await w.look()).notices.map((n) => n.body), ['The hall: around 14:15, clearing around 14:30.']); await w.env.DB.prepare("DELETE FROM members WHERE account = 'acc_tom'").run(); assert.deepEqual(await w.after(4 * HOUR), { notices: [], over: [], next: null }); assert.deepEqual((await w.quietly(() => w.core.ok(tom, 'weather.choices'))).choices.rain, []);
});

/* ---- from the first InFlite ---- */
const HOME = { name: 'Home', lat: 50.875, lon: .012 }, GRAN = { name: 'Gran’s', ...BRISTOL }, SHED = { name: 'The shed', lat: 55, lon: -3 }, both = { rain: true, warn: true }, was = (o: Partial<OldNotify> = {}): OldNotify => ({ places: [{ ...HOME, ...both }, { ...GRAN, rain: false, warn: true }], brief: { ...HOME }, briefAt: '07:00', email: { warn: true, brief: true }, ...o });
/** Ada, whose places have come across, and what's kept of that. */
async function across(there: OldNotify | null = was()) {
  Object.assign(old, { now: there, ready: true, fails: [], down: false, asked: 0 }); const w = await ready(), p = await add(w.env, ada, { type: 'place', title: 'Gran’s', data: { ...BRISTOL, saved: true } }); await w.env.DB.prepare("INSERT INTO crossings (account, area, state, kept, started, switched) VALUES ('acc_ada', 'weather', 'on', '{\"units\":{\"temp\":\"c\"}}', 1, 1)").run();
  return { ...w, p, bring: (yes = true) => w.quietly(() => w.core.call(ada, 'weather.bring', { body: { yes } })), chosen: async () => (await w.quietly(() => w.core.ok(ada, 'weather.choices'))).choices, kept: async () => JSON.parse((await w.env.DB.prepare('SELECT kept FROM crossings').first<string>('kept'))!) as { units: object; notices?: OldNotify } };
}
test('told from here and not from there: its places matched, its emails stopped, and its morning left as it was', async () => {
  const w = await across(); assert.deepEqual((await w.quietly(() => w.core.ok(ada, 'weather.choices'))).older, { rain: ['Home'], warn: ['Home', 'Gran’s'], emails: true, ready: true, left: false }); const r = await w.bring(); assert.ok(r.ok); const a = r.body as { choices: { rain: string[]; warn: string[] }; older: unknown };
  assert.deepEqual([a.choices.rain, a.choices.warn, a.older], [['home'], ['home', w.p.id], null]); assert.ok(r.touched?.some((t) => t.kind === 'account')); assert.deepEqual(old.now, was({ places: [], email: { warn: false, brief: true } })); assert.deepEqual(await w.kept(), { units: { temp: 'c' }, notices: was() }, 'what was on is kept, for putting back');
  w.is.uk = [wind('a', AMBER)]; assert.deepEqual(await w.titles(), [], 'they were told of this by the older one'); assert.equal((await w.bring()).ok, true); assert.equal(old.asked, 1, 'pressed twice, it’s done once');
});
test('with no places across yet it’s refused, and nothing’s changed there or here', async () => { const w = await across(); old.ready = false; const r = await w.bring(); assert.ok(!r.ok && r.error.code === 'cannot', 'refused'); assert.deepEqual([old.now, await w.chosen(), (await w.kept()).notices], [was(), { rain: [], warn: [], outings: ['run', 'walk', 'ride'], also: [], roofs: [], sun: false, commute: null, page: null }, undefined]); });
test('if the older one doesn’t answer, nothing has changed', async () => {
  const w = await across(); await w.choose({ rain: [w.p.id] }); for (const how of ['down', 'before'] as const) {
    old.down = how === 'down'; old.fails = how === 'before' ? ['before'] : []; const r = await w.bring(); assert.ok(!r.ok); assert.deepEqual([r.error.code, r.error.message], ['source_down', 'The older InFlite didn’t answer, so nothing has changed.']); old.down = false; const { rain, warn } = await w.chosen(); assert.deepEqual([old.now, rain, warn, await w.kept()], [was(), [w.p.id], [], { units: { temp: 'c' } }], how);
  }
  const r = await w.bring(); assert.ok(r.ok); assert.deepEqual((await w.chosen()).rain, [w.p.id, 'home'], 'and it can be pressed again');
});
test('if it did it and couldn’t say so, it’s done; and if that can’t be known, they’re told by both and not by neither', async () => {
  const w = await across(); old.fails = ['after']; assert.equal((await w.bring()).ok, true); assert.deepEqual((await w.chosen()).rain, ['home']); assert.equal(old.now!.places.length, 0);
  const x = await across(); old.fails = [() => { old.down = true; throw new Error('gone'); }]; const r = await x.bring(); assert.equal(r.ok, true); old.down = false; assert.deepEqual((await x.chosen()).rain, ['home']); assert.deepEqual((await x.kept()).notices, was());
});
test('changed there as it was being turned off: the latest is what’s brought, and kept', async () => {
  const w = await across(), then = was({ places: [{ ...GRAN, rain: true, warn: false }], email: { warn: false, brief: true } }); old.fails = [() => { old.now = structuredClone(then); }]; assert.equal((await w.bring()).ok, true); assert.deepEqual((await w.chosen()).rain, [w.p.id]); assert.deepEqual((await w.chosen()).warn, []); assert.deepEqual((await w.kept()).notices!.places, then.places);
});
test('somewhere that isn’t a place here stays on there, and says what to do', async () => {
  const w = await across(was({ places: [{ ...HOME, ...both }, { ...SHED, ...both }] })), r = await w.bring(); assert.ok(r.ok); assert.deepEqual((r.body as { older: unknown }).older, { rain: ['The shed'], warn: ['The shed'], emails: true, ready: true, left: false, stays: true }); assert.deepEqual(old.now!.places, [{ ...SHED, ...both }]);
  const again = await w.bring(); assert.ok(!again.ok); assert.equal(again.error.message, 'The shed isn’t one of your places here. Save it first, then try again.'); assert.deepEqual((await w.chosen()).rain, ['home']);
  const p = await add(w.env, ada, { type: 'place', title: 'Shed', data: { lat: 55.004, lon: -3, saved: true } }); assert.equal((await w.bring()).ok, true); assert.deepEqual((await w.chosen()).rain, ['home', p.id]); assert.deepEqual(old.now, was({ places: [], email: { warn: false, brief: true } })); assert.deepEqual((await w.kept()).notices, { ...was(), places: [{ ...SHED, ...both }, { ...HOME, ...both }] }, 'and both are kept');
});
test('of two places close together, it’s the one that’s called the same, whichever is nearer', async () => {
  const there = (name: string, lat: number, lon: number) => ({ name, lat, lon, rain: true, warn: false }), w = await across(was({ places: [there('Whitby harbour', 54.49, -.61), there('Beach', 50.87, .02), there('Old town', 54.49, -.62)] })), put = (title: string, lat: number, lon: number) => add(w.env, ada, { type: 'place', title, data: { lat, lon, saved: true } });
  const [harbour, , beach, near] = [await put('Whitby Harbour', 54.4935, -.6135), await put('Whitby', 54.4895, -.6105), await put('Beach', 50.874, .024), await put('Church', 54.4902, -.6195)]; assert.equal((await w.bring()).ok, true); assert.deepEqual((await w.chosen()).rain, [harbour!.id, beach!.id, near!.id]);
});
test('left as it is: nothing changes there, and that’s remembered', async () => {
  const w = await across(), r = await w.bring(false); assert.ok(r.ok); assert.deepEqual(old.now, was()); const kept = async () => JSON.parse((await w.env.DB.prepare('SELECT data FROM weather_choices').first<string>('data'))!) as object; assert.equal((r.body as { older: { left: boolean } }).older.left, true, 'on every device'); assert.deepEqual(await kept(), { left: true }); await w.choose({ also: ['stars'] }); assert.deepEqual(await kept(), { left: true, also: ['stars'] }); old.fails = ['before']; assert.equal((await w.bring()).ok, false); assert.deepEqual(await kept(), { left: true, also: ['stars'], rain: [], warn: [] }, 'nor does a try that failed forget it'); await w.bring(); assert.deepEqual(await kept(), { also: ['stars'], rain: ['home'], warn: ['home', w.p.id] });
});
test('the older one being down takes nothing from what they’ve chosen here', async () => { const w = await across(); await w.choose({ rain: ['home'] }); old.down = true; const r = await w.quietly(() => w.core.ok(ada, 'weather.choices')); old.down = false; assert.deepEqual([r.choices.rain, r.older], [['home'], null]); });
test('nobody but InFlite itself asks what’s to be told', async () => { const w = await ready({ rain: ['home'] }); assert.equal((await w.core.call(ada, 'weather.notices', { body: { told: [], rain: true } })).ok, false); });
