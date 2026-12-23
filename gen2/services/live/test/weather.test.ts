// Weather's notices, from core to someone's phone: through the account's own clock, once each, and never at a bad time.
import { mock, test } from 'node:test'; import assert from 'node:assert/strict';
import { Refused, type AnswerOf, type Call } from '@inflite/contract';
import type { Note } from '../src/types.ts'; import { browser, world } from './stand.ts';
const MIN = 60e3, HOUR = 60 * MIN, DAY = 24 * HOUR, NOON = '2026-12-21T12:00:00Z', NIGHT = '2026-12-21T23:30:00Z', iso = (t: number) => new Date(t).toISOString();
type Said = AnswerOf<'weather.notices'>; type Notice = Said['notices'][number]; type Reach = AnswerOf<'identity.reach'>;
/** Ada, with a phone, what she's chosen, and what core will say the next times it's asked. */
async function ready(when = NOON, chose: Partial<Reach> = {}, { phone = true } = {}) {
  const o = { chose: { name: 'Ada', email: null, owner: null, zone: 'Europe/London', quiet: null, off: [], ride: null, ...chose } as Reach, riding: null as string | null, next: [] as (Partial<Said> | Error)[], /** what's on, in minutes till the next look; null: nothing */ every: 10 as number | null, asked: [] as { at: string; told: string[]; rain: boolean }[] };
  const w = await world({ at: when, identity: { 'identity.reach': () => o.chose }, core: { 'day.riding': () => ({ until: o.riding }), 'weather.notices': (c: Call) => { const { told, rain } = c.body as unknown as { told: string[]; rain: boolean }; o.asked.push({ at: iso(w.now()).slice(11, 16), told, rain }); const a = o.next.shift() ?? {}; if (a instanceof Error) throw a; return { notices: [], over: [], next: o.every === null ? null : iso(w.now() + o.every * MIN), ...a }; } } });
  const b = await browser(), heard: { at: string; title: string; tag: string | undefined }[] = [], tells: Note[] = [], real = w.env.JOBS.sendBatch.bind(w.env.JOBS); w.env.JOBS.sendBatch = (async (all: { body: { do: string; note?: Note } }[]) => { for (const m of all) if (m.body.do === 'push') tells.push(m.body.note!); return real(all as never); }) as never;
  w.web.answer = async (_u, i) => { const n = await b.read(i.body as Uint8Array<ArrayBuffer>); heard.push({ at: iso(w.now()).slice(11, 16), title: n.title, tag: n.tag }); return new Response('', { status: 201 }); };
  const on = () => w.t.ok(w.ada, 'push.on', { body: b.sub }); if (phone) await on(); const clock = w.object('acc_ada').me as unknown as { due(n: string): number | undefined; timer(n: string, at: number | null): void };
  const changed = (kind = 'account') => w.t.ok({ ...w.ada, via: 'system' }, 'live.tell', { body: { touched: [{ space: 'acc_ada', kind: kind as 'account' }] } });
  return { w, o, on, off: () => w.t.ok(w.ada, 'push.off', { body: { endpoint: b.sub.endpoint } }), heard, tells, changed, due: () => clock.due('weather'), clock, titles: () => heard.map((h) => `${h.at} ${h.title}`), until: (t: string) => w.pass(Date.parse(t) - w.now()) };
}
const note = (id: string, title: string, at: number, x: Partial<Notice> = {}): Notice => ({ id, title, body: 'Home: Met Office. Until 18:00.', url: `/weather?warning=${id}`, tag: 'warn:home:wind', until: iso(at + 12 * HOUR), urgent: false, ...x });
const quietly = async (run: () => Promise<unknown>) => { const m = mock.method(console, 'error', () => {}); try { await run(); } finally { m.mock.restore(); } return m.mock.calls.length; };

test('a phone starts it, what changes on the account brings it forward, and with no phone left it stops', async () => {
  const x = await ready(NOON, {}, { phone: false }); await x.changed(); await x.w.pass(HOUR); assert.deepEqual([x.due(), x.o.asked], [undefined, []], 'no devices, no timer'); await x.on(); assert.equal(x.due(), x.w.now()); x.o.every = null; await x.w.pass(1000); assert.equal(x.o.asked.length, 1); assert.equal(x.due(), undefined, 'nothing chosen, nothing to come back for');
  await x.changed('items'); assert.equal(x.due(), undefined); await x.changed(); assert.equal(x.due(), x.w.now() + 2000); x.o.every = 10; await x.w.pass(HOUR + 5000); assert.deepEqual(x.o.asked.map((a) => a.at), ['13:00', '13:00', '13:10', '13:20', '13:30', '13:40', '13:50', '14:00']);
  await x.changed(); await x.w.pass(3000); assert.equal(x.o.asked.length, 9, 'and it’s asked at once'); await x.off(); assert.equal(x.due(), undefined); await x.w.pass(HOUR); assert.equal(x.o.asked.length, 9);
});
test('every weather note goes through `notices.ts`, with its kind', async () => {
  const x = await ready(), t = x.w.now(); x.o.next = [{ notices: [note('a', 'Amber wind warning', t, { urgent: true }), note('r', 'Heavy rain in about 25 min', t, { tag: 'rain:home', url: '/weather/map', until: iso(t + 25 * MIN) })] }]; await x.w.pass(1000);
  assert.deepEqual(x.tells, [{ title: 'Amber wind warning', body: 'Home: Met Office. Until 18:00.', url: '/weather?warning=a', tag: 'warn:home:wind', kind: 'weather', urgent: true, until: iso(t + 12 * HOUR) }, { title: 'Heavy rain in about 25 min', body: 'Home: Met Office. Until 18:00.', url: '/weather/map', tag: 'rain:home', kind: 'weather', until: iso(t + 25 * MIN) }]); assert.deepEqual(x.titles().sort(), ['12:00 Amber wind warning', '12:00 Heavy rain in about 25 min']);
});
test('core is asked as the person, and told what was taken', async () => {
  const x = await ready(), t = x.w.now(); x.o.next = [{ notices: [note('a', 'A', t), note('b', 'B', t, { tag: 'warn:home:rain' })] }]; await x.w.pass(21 * MIN); assert.deepEqual(x.o.asked, [{ at: '12:00', told: [], rain: true }, { at: '12:10', told: ['a', 'b'], rain: true }, { at: '12:20', told: [], rain: true }]); assert.ok(x.w.asked('weather.notices').every((c) => c.actor!.account === 'acc_ada' && c.actor!.via === 'system'));
});
test('told twice by core, sent once; and what was taken as core stopped answering is still said to have been', async () => {
  const x = await ready(), a = note('a', 'Yellow wind warning', x.w.now()); x.o.next = [{ notices: [a] }, new Refused('source_down'), { notices: [a] }]; await quietly(() => x.w.pass(30 * MIN)); assert.deepEqual(x.titles(), ['12:00 Yellow wind warning']); assert.deepEqual(x.o.asked.map((q) => [q.at, q.told]).slice(0, 4), [['12:00', []], ['12:10', ['a']], ['12:15', ['a']], ['12:25', ['a']]]);
});
test('stopped as it was being sent on: it’s sent, and only then said to have been', async () => {
  const x = await ready(NOON, {}, { phone: false }), t = x.w.now(), both = { notices: [note('a', 'A', t), note('b', 'B', t, { tag: 'warn:home:rain' })] }, real = x.w.env.JOBS.sendBatch; let n = 0; x.w.env.JOBS.sendBatch = (async (all: never) => { if (JSON.stringify(all).includes('"B"') && !n++) throw new Error('gone'); return real.call(x.w.env.JOBS, all); }) as never;
  await x.on(); x.o.next = [both, both]; await quietly(() => x.w.pass(6 * MIN)); assert.deepEqual(x.titles(), ['12:00 A', '12:05 B']); assert.deepEqual(x.o.asked.map((q) => q.told), [[], []]);
});
test('a yellow held overnight and withdrawn by morning is never sent', async () => {
  const x = await ready(NIGHT), t = x.w.now(); x.o.next = [{ notices: [note('a', 'Yellow wind warning', t)] }, {}, { over: ['warn:home:wind'] }]; await x.until('2026-12-22T09:00:00Z'); assert.deepEqual(x.titles(), []); assert.equal(await x.w.env.DB.prepare('SELECT count(*) n FROM missed').first('n'), 0, 'nor is it in what they missed');
  const y = await ready(NIGHT); y.o.next = [{ notices: [note('a', 'Yellow wind warning', t)] }, {}, { over: ['warn:home:rain'] }]; await y.until('2026-12-22T09:00:00Z'); assert.deepEqual(y.titles(), ['07:00 Yellow wind warning'], 'and one that’s still so comes then');
});
test('raised to amber in the night, it’s sent then, and the yellow isn’t later', async () => {
  for (const chose of [{}, { quiet: '22:00-07:00' }]) { const x = await ready(NIGHT, chose), t = x.w.now(); x.o.next = [{ notices: [note('a', 'Yellow wind warning', t)] }, {}, {}, { notices: [note('b', 'Raised to amber: wind warning', t, { urgent: true })] }]; await x.until('2026-12-22T09:00:00Z'); assert.deepEqual(x.titles(), ['00:00 Raised to amber: wind warning']); }
});
test('never chosen quiet hours: no rain at three in the morning, and it isn’t looked for until seven', async () => {
  const x = await ready('2026-12-22T03:00:00Z'); await x.w.pass(HOUR); assert.ok(x.o.asked.length > 3 && x.o.asked.every((a) => !a.rain)); x.o.next = []; await x.until('2026-12-22T07:00:00Z'); assert.deepEqual(x.o.asked.at(-1), { at: '07:00', told: [], rain: true });
  const y = await ready('2026-12-22T03:00:00Z'); y.o.every = null; await y.until('2026-12-22T06:59:00Z'); assert.equal(y.o.asked.length, 1, 'with only rain on, nothing’s asked in between'); y.o.every = 10; await y.until('2026-12-22T07:11:00Z'); assert.deepEqual(y.o.asked.map((a) => [a.at, a.rain]), [['03:00', false], ['07:00', true], ['07:10', true]]);
  const z = await ready('2026-12-22T03:00:00Z', { quiet: '' }); await z.w.pass(MIN); assert.equal(z.o.asked[0]!.rain, true, 'someone who’s said they want none has none');
});
test('out on a ride: rain isn’t looked for, and is the moment they’re home', async () => { const x = await ready(NOON), t = x.w.now(); x.o.riding = iso(t + 25 * MIN); await x.w.pass(HOUR); assert.deepEqual(x.o.asked.slice(0, 5).map((a) => [a.at, a.rain]), [['12:00', false], ['12:10', false], ['12:20', false], ['12:25', true], ['12:35', true]]); });
test('home sooner than was thought, rain’s looked for within ten minutes; and away for days on the bike, warnings still come', async () => {
  const x = await ready(NOON), t = x.w.now(); x.o.riding = iso(t + 5 * HOUR); x.o.every = null; await x.w.pass(HOUR); assert.deepEqual(x.o.asked.filter((a) => a.rain), []); x.o.riding = null; await x.w.pass(10 * MIN); assert.equal(x.o.asked.at(-1)!.rain, true);
  const y = await ready(NOON); y.o.riding = iso(t + 2 * DAY); y.o.next = [{}, { notices: [note('a', 'Amber wind warning', t, { urgent: true })] }]; await y.w.pass(HOUR); assert.deepEqual(y.titles(), ['12:10 Amber wind warning']);
});
test('a rain note past its time isn’t sent', async () => {
  const x = await ready(), t = x.w.now(); x.o.next = [{ notices: [note('r', 'Rain in about 10 min', t, { tag: 'rain:home', until: iso(t + 10 * MIN) })] }]; await x.w.object('acc_ada').me.alarm(); assert.equal(x.tells.length, 1); for (const q of x.w.queue) q.at = t + 11 * MIN; await x.w.pass(HOUR); assert.deepEqual(x.titles(), []);
});
test('weather turned off: core isn’t asked at all, and turned on again it is', async () => {
  const x = await ready(NOON, { off: ['weather'] }); await x.changed(); await x.w.pass(HOUR); assert.deepEqual(x.o.asked, []); x.o.chose.off = []; await x.changed(); await x.w.pass(3000); assert.equal(x.o.asked.length, 1);
  const y = await ready(NIGHT); y.o.next = [{ notices: [note('a', 'Yellow wind warning', y.w.now())] }]; await y.w.pass(MIN); y.o.chose.off = ['weather']; await y.changed(); await y.until('2026-12-22T09:00:00Z'); assert.deepEqual(y.titles(), [], 'and what was waiting doesn’t come');
});
test('a slow core doesn’t hold up a reminder', async () => {
  const x = await ready(NOON, {}, { phone: false }), t = x.w.now(); let slow = true; const real = x.w.core['weather.notices']!; x.w.core['weather.notices'] = (c) => slow ? new Promise(() => {}) : real(c); x.w.core['day.alerts'] = () => ({ alerts: x.w.now() >= t ? [{ id: 'rem', at: iso(t), title: 'Take the bread out', url: '/' }] : [], next: null });
  await x.on(); mock.timers.enable({ apis: ['setTimeout'] }); try { let over = false; const ring = quietly(() => x.w.object('acc_ada').me.alarm()).then(() => { over = true; }); for (let i = 0; i < 200 && !x.tells.length; i++) await new Promise((ok) => setImmediate(ok)); assert.deepEqual(x.tells.map((n) => n.title), ['Take the bread out'], 'it had gone before the weather was asked for'); for (let i = 0; i < 200 && !x.w.asked('weather.notices').length; i++) await new Promise((ok) => setImmediate(ok)); for (let i = 0; i < 20; i++) await new Promise((ok) => setImmediate(ok)); assert.equal(over, false); mock.timers.tick(20e3); await ring; } finally { mock.timers.reset(); }
  assert.equal(x.due(), t + 5 * MIN, 'it’s given up on, and asked again in five minutes'); slow = false; await x.w.pass(6 * MIN); assert.equal(x.o.asked.length, 1);
});
test('someone who’s gone is told nothing', async () => { const x = await ready(NOON, {}, { phone: false }); await x.on(); x.w.actors.acc_ada = null; await x.w.pass(HOUR); assert.deepEqual([x.o.asked, x.due()], [[], undefined]); });
