// Being told of a price, and how the day went: what's due, what isn't, what it says, and when to look again.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import type { Actor, ItemData } from '@inflite/contract'; import { background } from '@inflite/server'; import { tester } from '@inflite/server/testing.ts';
import { handlers } from '../src/handlers.ts'; import type { Alert } from '../src/own-alerts.ts'; import type { Chart, Kept, Prices, Quote, Rates } from '../src/prices/index.ts';
import { due, evening, lookAgain, noteOf, passedSince, watchWith } from '../src/views/watch.ts'; import type { Thing } from '../src/views/worth.ts';
import { ada, add as addAt, alter, ctx, envWith, online, shared, tom } from './scene.ts'; import { market } from '../../../tools/older/prices.mjs';

type Money = ItemData['money']; const at = (s: string) => Date.parse(s), MIN = 60e3, HOUR = 60 * MIN;
/** Wednesday 23 December 2026, 14:20 in London, whose market is open. */
const NOW = at('2026-12-23T14:20:00Z'), HOURS = { from: at('2026-12-23T08:00:00Z'), to: at('2026-12-23T16:30:00Z') }, YORK = { currency: 'USD', where: 'Nasdaq', zone: 'America/New_York', hours: { from: at('2026-12-23T14:30:00Z'), to: at('2026-12-23T21:00:00Z') } };
const kept = <T>(value: T, stale = false): Kept<T> => ({ value, at: NOW, stale }), said = (ms: number | null) => ms === null ? null : new Date(ms).toISOString().slice(0, 16);
const quote = (price: number | null, before: number | null, o: Partial<Quote> = {}): Quote => ({ symbol: 'RR.L', name: 'Rolls-Royce', kind: 'share', currency: 'GBP', where: 'London', zone: 'Europe/London', price, before, time: NOW, day: null, year: null, hours: HOURS, ...o });
const alert = (o: Partial<Alert>): Alert => ({ id: 'acc_ada', ...o }), RATES = kept<Rates>({ on: '2026-12-22', per: { USD: .8 } });

/* ---- what's due ---- */
test('a move is told from the figure they gave, either way, and on what it has done today', () => {
  const is = (price: number, pct: number) => due(alert({ pct }), kept(quote(price, 9)), NOW).length > 0;
  assert.deepEqual([is(9.45, 5), is(9.44, 5), is(8.55, 5), is(8.56, 5), is(9, .5)], [true, false, true, false, false]);
  assert.deepEqual(due(alert({ pct: 5, above: 9.4, below: 8 }), kept(quote(9.45, 9)), NOW), ['pct', 'above'], 'each thing they asked for by itself');
});
test('above and below go by the last close and today’s highest and lowest', () => {
  const up = (before: number, price: number, high: number | null) => due(alert({ above: 9 }), kept(quote(price, before, { day: high === null ? null : { low: 8, high } })), NOW).length > 0, down = (before: number, price: number, low: number) => due(alert({ below: 9 }), kept(quote(price, before, { day: { low, high: 10 } })), NOW).length > 0;
  assert.ok(up(8.9, 9.01, 9.01)); assert.ok(up(8.9, 8.94, 9.03), 'crossed and came back'); assert.ok(up(9, 9.01, null), 'closed right on it, and nothing says how high it’s been'); assert.ok(!up(8.9, 9, 9), 'at it isn’t above it'); assert.ok(!up(9.1, 9.2, 9.3), 'it was there already'); assert.ok(!up(8.9, 8.95, 8.99));
  assert.ok(down(9.1, 8.99, 8.9)); assert.ok(down(9.1, 9.05, 8.98), 'crossed and came back'); assert.ok(!down(9.1, 9, 9)); assert.ok(!down(8.9, 8.8, 8.7), 'it was there already');
});
test('an old price tells nobody anything', () => {
  const a = alert({ pct: 1, above: 9 }), q = (o: Partial<Quote>) => quote(9.5, 8.9, { day: { low: 8.9, high: 9.6 }, ...o }), none = (k: Kept<Quote>, now: number, why: string) => assert.deepEqual(due(a, k, now), [], why); assert.equal(due(a, kept(q({})), NOW).length, 2);
  none(kept(q({}), true), NOW, 'the source isn’t answering'); none(kept(q({ time: at('2026-12-22T16:35:00Z') })), NOW, 'yesterday’s'); none(kept(q({ time: at('2026-12-23T08:19:00Z') })), NOW, 'today’s, and six hours old'); none(kept(q({ time: null })), NOW, 'nobody knows when'); none(kept(q({ price: null })), NOW, 'there isn’t one'); none(kept(q({ before: null })), NOW, 'nothing to set it beside');
  const shut = kept(q({ time: at('2026-12-23T16:35:00Z') })); assert.equal(due(a, shut, at('2026-12-23T22:29:00Z')).length, 2, 'six hours after the bell'); none(shut, at('2026-12-23T22:30:00Z'), 'and then it’s dropped');
  assert.equal(due(a, kept(q({ ...YORK, time: at('2026-12-24T00:59:00Z') })), at('2026-12-24T01:30:00Z')).length, 2, 'past midnight here, and still today where it’s sold');
});
test('what it did before they asked isn’t what they asked for', () => {
  const T = (t: string) => at(`2026-12-23T${t}:00Z`), chart = (...points: [string, number][]): Chart => ({ ...quote(points.at(-1)![1], 8.9, { time: T(points.at(-1)![0]) }), range: 'day', points: points.map(([t, price]) => ({ at: T(t), price })) });
  const c = chart(['08:00', 8.95], ['10:00', 9.03], ['12:00', 8.92], ['14:00', 9.02], ['14:20', 9.04]);
  assert.equal(passedSince(c, 'above', 9, T('07:00')), true, 'set before it opened'); assert.equal(passedSince(c, 'above', 9, T('13:00')), true, 'and has again since'); assert.equal(passedSince(c, 'above', 9, T('14:10')), false, 'it was above as they set it'); assert.equal(passedSince(c, 'below', 8.93, T('13:00')), false); assert.equal(passedSince(c, 'below', 8.93, T('11:00')), true);
  assert.equal(passedSince({ ...c, points: [], price: 9.04 }, 'above', 9, T('13:00')), true, 'with nothing but what it is now, it’s told');
});

/* ---- what it says ---- */
test('it says what it did, what it sells for and when by their own clock, and gives no reason', () => {
  const say = (a: Partial<Alert>, what: 'pct' | 'above' | 'below', q: Quote, title = 'Rolls-Royce', zone = 'Europe/London') => { const n = noteOf({ id: 'itm_1', title }, alert(a), what, q, zone); return [n.title, n.body]; };
  assert.deepEqual(say({ pct: 5 }, 'pct', quote(9.14, 8.688)), ['Rolls-Royce is up 5.2%', '£9.14 at 14:20. You asked to hear about 5% or more.']); assert.deepEqual(say({ pct: 2.5 }, 'pct', quote(8.55, 9)), ['Rolls-Royce is down 5%', '£8.55 at 14:20. You asked to hear about 2.5% or more.']);
  assert.deepEqual(say({ above: 9 }, 'above', quote(9.14, 8.98)), ['Rolls-Royce is above £9', '£9.14 at 14:20, up 1.8% today.']); assert.deepEqual(say({ above: 9 }, 'above', quote(8.94, 8.9, { day: { low: 8.9, high: 9.03 } })), ['Rolls-Royce went above £9', 'It’s been as high as £9.03 today, and was £8.94 at 14:20.']);
  assert.deepEqual(say({ below: 8.5 }, 'below', quote(8.51, 9, { day: { low: 8.4, high: 9 } })), ['Rolls-Royce went below £8.50', 'It’s been as low as £8.40 today, and was £8.51 at 14:20.']);
  assert.deepEqual(say({ above: 9 }, 'above', quote(9.001, 9)), ['Rolls-Royce is above £9', '£9.001 at 14:20.'], 'never “£9.00” when it’s past £9'); assert.deepEqual(say({ below: .72 }, 'below', quote(.7191, .7301), 'Vodafone'), ['Vodafone is below 72p', '71.91p at 14:20, down 1.5% today.'], 'as the screens say it'); assert.deepEqual(say({ below: .72 }, 'below', quote(.71995, .7301), 'Vodafone')[1], '71.995p at 14:20, down 1.4% today.', 'never “72p” when it’s under it');
  assert.deepEqual(say({ above: .00001234 }, 'above', quote(.00001301, .0000121, { kind: 'crypto', currency: 'USD' }), 'Pebble'), ['Pebble is above $0.00001234', '$0.00001301 at 14:20, up 7.5% today.'], 'never as nothing'); assert.deepEqual(say({ pct: 5 }, 'pct', quote(.0025, .0023), 'Tiny')[1], '0.25p at 14:20. You asked to hear about 5% or more.');
  assert.deepEqual(say({ above: 200 }, 'above', quote(201.5, 190, YORK), 'Kestrel', 'America/New_York'), ['Kestrel is above $200', '$201.50 at 09:20, up 6.1% today.']); assert.deepEqual(say({ above: 8400 }, 'above', quote(8412.6, 8390, { kind: 'index' }), 'FTSE 100'), ['FTSE 100 is above 8,400', '8,412.60 at 14:20, up 0.3% today.']);
  assert.ok(say({ pct: 5 }, 'pct', quote(9.14, 8.688), 'A name '.repeat(28))[0]!.length < 120);
});
test('a note’s name is the same all day, and another for another figure or another day', () => {
  const id = (a: Partial<Alert>, what: 'pct' | 'above', q = quote(9.14, 8.688)) => noteOf({ id: 'itm_1', title: 'x' }, alert(a), what, q, 'Europe/London'); assert.equal(id({ pct: 5 }, 'pct').id, 'price:RR.L:pct:5:2026-12-23'); assert.equal(id({ pct: 5 }, 'pct', quote(9.3, 8.688, { time: NOW + HOUR })).id, 'price:RR.L:pct:5:2026-12-23'); assert.notEqual(id({ above: 9 }, 'above').id, id({ above: 9.1 }, 'above').id);
  assert.deepEqual([id({ pct: 5 }, 'pct').url, said(at(id({ pct: 5 }, 'pct').until))], ['/money/held/itm_1', '2026-12-23T22:30']); const coin = quote(9.14, 8.688, { kind: 'crypto', zone: 'UTC', hours: { from: at('2026-12-23T00:00:00Z'), to: at('2026-12-24T00:00:00Z') } }); assert.equal(said(at(id({ pct: 5 }, 'pct', coin).until)), '2026-12-23T20:20', 'what never shuts is news for as long after its price');
});

/* ---- when to look ---- */
test('it’s looked at often while its market’s open and until its last price is in, then not before it opens', () => {
  const next = (q: Partial<Quote>, now: string, stale = false) => said(lookAgain(kept(quote(9, 9, q), stale), at(now)));
  assert.equal(next({}, '2026-12-23T14:20:00Z'), '2026-12-23T14:30'); assert.equal(next({ time: at('2026-12-23T16:20:00Z') }, '2026-12-23T16:32:00Z'), '2026-12-23T16:42', 'the auction may still take it past'); assert.equal(next({ time: at('2026-12-23T16:35:00Z') }, '2026-12-23T16:42:00Z'), '2026-12-24T08:05'); assert.equal(next({ time: at('2026-12-23T15:00:00Z') }, '2026-12-23T17:16:00Z'), '2026-12-24T08:05', 'nobody bought or sold any at the end');
  const friday = { time: at('2026-12-18T16:35:00Z'), hours: { from: at('2026-12-18T08:00:00Z'), to: at('2026-12-18T16:30:00Z') } }; assert.equal(next(friday, '2026-12-19T10:00:00Z'), '2026-12-21T08:05', 'over the weekend'); assert.equal(next(friday, '2026-12-21T08:05:00Z'), '2026-12-21T08:35', 'it ought to be open, and says nothing of today'); assert.equal(next(friday, '2026-12-21T17:00:00Z'), '2026-12-22T08:05', 'so it was a holiday');
  assert.equal(next({ hours: { from: at('2026-12-24T08:00:00Z'), to: at('2026-12-24T12:30:00Z') } }, '2026-12-24T07:00:00Z'), '2026-12-24T08:05', 'today’s hours are known already'); assert.equal(next({}, '2026-12-23T18:00:00Z', true), '2026-12-23T18:10', 'the source isn’t answering'); assert.equal(next({ hours: null }, '2026-12-23T14:20:00Z'), '2026-12-23T14:50'); assert.equal(next({ kind: 'crypto' }, '2026-12-20T03:00:00Z'), '2026-12-20T03:10');
  assert.equal(said(lookAgain(undefined, NOW)), '2026-12-23T14:30'); assert.equal(said(lookAgain(null, NOW)), '2026-12-24T14:20', 'there’s no such thing');
});

/* ---- the evening ---- */
const thing = (title: string, symbol: string, units: number, o: Partial<Money> = {}): Thing => ({ id: `itm_${symbol}`, title, said: NOW, data: { kind: 'holding', amount: 0, currency: 'GBP', symbol, units, ...o } });
const shut = (symbol: string, price: number, before: number, o: Partial<Quote> = {}) => quote(price, before, { symbol, time: at('2026-12-23T16:35:00Z'), ...o }), by = (...all: Quote[]) => new Map(all.map((q) => [q.symbol, kept(q)] as const)), SIX = at('2026-12-23T18:00:00Z');
const rr = thing('Rolls-Royce', 'RR.L', 200), vod = thing('Vodafone', 'VOD.L', 1000), kes = thing('Kestrel', 'KSTL', 10);
const told = (held: Thing[], q: Parameters<typeof evening>[1], now = SIX) => { const { note, next } = evening(held, q, RATES, now, true); return [note && [note.title, note.body], said(next)]; };
test('how the day went is said once every market they hold that traded today has shut', () => {
  const q = by(shut('RR.L', 9.24, 9), shut('VOD.L', .7215, .7301)), hers = [rr, vod], NEXT = '2026-12-24T16:35';
  // 200 × 0.24 = £48, and 1000 × −0.0086 = −£8.60
  assert.deepEqual(told(hers, q), [['Your investments are up £39 today', 'Rolls-Royce did most of it.'], NEXT]); assert.deepEqual(told(hers, q, at('2026-12-23T16:34:00Z')), [null, '2026-12-23T16:35'], 'not before then'); assert.deepEqual(told(hers, by(shut('RR.L', 9.24, 9, { time: at('2026-12-23T16:20:00Z') })), at('2026-12-23T16:35:00Z')), [null, '2026-12-23T16:40'], 'nor before its last price is in');
  const both = [rr, kes], us = by(shut('RR.L', 9.24, 9), quote(180, 190, { ...YORK, symbol: 'KSTL', time: SIX })); assert.deepEqual(told(both, us), [null, '2026-12-23T21:05'], 'New York’s still open'); assert.deepEqual(told(both, by(shut('RR.L', 9.24, 9), quote(180, 190, { ...YORK, symbol: 'KSTL', time: at('2026-12-23T21:00:00Z') })), at('2026-12-23T21:05:00Z')), [['Your investments are down £32 today', 'Kestrel did most of it.'], NEXT], '10 × −$10 at 80p');
  assert.equal(evening(hers, q, RATES, SIX, true).note!.id, 'evening:2026-12-23'); assert.equal(said(at(evening(hers, q, RATES, SIX, true).note!.until)), '2026-12-24T00:00'); assert.equal(told(hers, q, at('2026-12-26T18:00:00Z'))[1], '2026-12-28T16:35', 'not at a weekend');
  assert.equal(said(at(evening(hers, by(shut('RR.L', 9.24, 9, { time: at('2026-07-01T15:35:00Z'), hours: { from: at('2026-07-01T07:00:00Z'), to: at('2026-07-01T15:30:00Z') } }), shut('VOD.L', 1, 1, { time: null })), RATES, at('2026-07-01T16:00:00Z'), true).note!.until)), '2026-07-01T23:00', 'London’s midnight, in summer');
});
test('small days are said as they were, and what isn’t in it is named', () => {
  assert.deepEqual(told([rr], by(shut('RR.L', 9.24, 9)))[0], ['Your investments are up £48 today', ''], 'there’s only one, so nothing did most of it'); assert.deepEqual(told([rr], by(shut('RR.L', 8.979, 9)))[0], ['Your investments are down £4.20 today', '']); assert.deepEqual(told([rr, vod], by(shut('RR.L', 9.001, 9), shut('VOD.L', .7301, .7301)))[0], ['Your investments have barely moved today', '']);
  assert.deepEqual(told([rr, thing('Acme', 'ACME', 5)], new Map([...by(shut('RR.L', 9.24, 9)), ['ACME', null]]))[0], ['Your investments are up £48 today', 'Rolls-Royce did most of it. This leaves out Acme, which InFlite couldn’t price.']);
});
test('a holiday says nothing, and an old price never stands for today’s', () => {
  const was = { time: at('2026-12-22T16:35:00Z'), hours: { from: at('2026-12-22T08:00:00Z'), to: at('2026-12-22T16:30:00Z') } }, coin = quote(97e3, 95e3, { symbol: 'BTC-USD', kind: 'crypto', currency: 'USD', zone: 'UTC', time: SIX }), btc = thing('Bitcoin', 'BTC-USD', .01), NEXT = '2026-12-24T16:35';
  assert.deepEqual(told([rr], by(shut('RR.L', 9.24, 9, was))), [null, NEXT]); assert.deepEqual(told([rr, btc], by(shut('RR.L', 9.24, 9, was), coin)), [null, NEXT], 'and what never shuts doesn’t speak for the rest'); assert.deepEqual(told([btc], by(coin)), [['Your investments are up £16 today', ''], NEXT], 'unless it’s all there is');
  const old = new Map([['RR.L', kept(shut('RR.L', 9.24, 9))], ['VOD.L', kept(shut('VOD.L', 2, .7), true)]]); assert.deepEqual(told([rr, vod], old, at('2026-12-23T17:00:00Z')), [null, '2026-12-23T17:10'], 'one’s late'); assert.deepEqual(told([rr, vod], old)[0], ['Your investments are up £48 today', 'Rolls-Royce did most of it. This leaves out Vodafone, which InFlite couldn’t price.'], 'after an hour it’s left out');
  assert.equal(told([rr], by(shut('RR.L', 9.24, 9, { hours: { from: at('2026-12-24T08:00:00Z'), to: at('2026-12-24T12:30:00Z') } })))[0]?.length, 2, 'tomorrow’s hours, already'); assert.deepEqual(told([rr], new Map()), [null, '2026-12-23T18:10'], 'nothing’s known: it goes on asking'); assert.deepEqual(told([rr], new Map(), at('2026-12-23T23:55:00Z')), [null, NEXT], 'until the day’s over');
});
test('one that’s late just now doesn’t have the day told without it while its market’s open', () => {
  const both = [rr, kes], us = (o: Partial<Quote> = {}) => new Map([...by(shut('RR.L', 9.24, 9)), ['KSTL', kept(quote(180, 190, { ...YORK, symbol: 'KSTL', time: SIX, ...o }), true)] as const]), was = { time: at('2026-12-22T21:00:00Z'), hours: { from: at('2026-12-22T14:30:00Z'), to: at('2026-12-22T21:00:00Z') } };
  assert.deepEqual(told(both, us(), at('2026-12-23T18:10:00Z')), [null, '2026-12-23T21:05']); assert.deepEqual(told(both, us(was), at('2026-12-23T18:10:00Z')), [null, '2026-12-23T21:05'], 'by its usual hours, when there’s nothing of today'); assert.deepEqual(told(both, us(), at('2026-12-23T21:10:00Z')), [null, '2026-12-23T21:20'], 'and then it has its hour, as any has');
  assert.deepEqual(told(both, us(), at('2026-12-23T22:00:00Z'))[0], ['Your investments are up £48 today', 'Rolls-Royce did most of it. This leaves out Kestrel, which InFlite couldn’t price.']);
});
test('without the rates to put it in pounds it waits for them, and never says that nothing moved', () => {
  const none = kept<Rates>({ on: '2026-12-22', per: { GBP: 1 } }, true), us = quote(180, 190, { ...YORK, symbol: 'KSTL', time: at('2026-12-23T21:00:00Z') }), go = (held: Thing[], q: ReturnType<typeof by>, now: string, rates = none) => { const { note, next } = evening(held, q, rates, at(now), true); return [note && [note.title, note.body], said(next)]; };
  assert.deepEqual(go([kes], by(us), '2026-12-23T21:05:00Z'), [null, '2026-12-23T21:15']); assert.deepEqual(go([kes], by(us), '2026-12-23T22:30:00Z'), [null, '2026-12-23T22:40'], 'however long they are'); assert.deepEqual(go([kes], by(us), '2026-12-23T22:40:00Z', RATES)[0], ['Your investments are down £80 today', '']);
  assert.deepEqual(go([rr, kes], by(shut('RR.L', 9.24, 9), us), '2026-12-23T21:05:00Z'), [null, '2026-12-23T21:15']); assert.deepEqual(go([rr, kes], by(shut('RR.L', 9.24, 9), us), '2026-12-23T22:05:00Z')[0], ['Your investments are up £48 today', 'Rolls-Royce did most of it. This leaves out Kestrel, which InFlite couldn’t price.']);
});
test('on a locked phone it says no amounts, until they say it may', () => { const { note } = evening([rr], by(shut('RR.L', 9.24, 9)), RATES, SIX); assert.deepEqual([note!.title, note!.body], ['Your investments today are ready to see', 'Open Money for how the day went.']); });

/* ---- through the route ---- */
/** Prices, made up. One that isn't there isn't answering. */
function core(env: ReturnType<typeof envWith>, all: Record<string, Quote>, now: () => number, points: [string, number][] = []) {
  const asked: string[] = [], prices = { credit: 'Made up.', news: false, quotes: async (s: readonly string[]) => { asked.push(...s); return new Map(s.flatMap((x) => all[x] ? [[x, kept(all[x])] as const] : [])); }, chart: async (s: string, range: 'day') => { asked.push(`chart ${s}`); return kept({ ...all[s]!, range, points: points.map(([t, price]) => ({ at: at(`2026-12-23T${t}:00Z`), price })) }); }, rates: async () => RATES } as unknown as Prices;
  const go = watchWith(() => prices)['money.watch'], watch = async (who: Actor) => { const { notes, next, evening } = await go({ ...ctx(env, background(who, 'system'), now()) } as never) as { notes: { id: string; title: string; body: string }[]; next: string | null; evening?: { title: string; body: string } | null }; waits = evening; return { notes, next, titles: notes.map((n) => n.title) }; }; let waits: { title: string; body: string } | null | undefined;
  return { watch, asked, still: () => waits };
}
const DAWN = at('2026-12-23T07:00:00Z'), item = (o: Partial<Money> = {}, title = 'Rolls-Royce') => ({ type: 'money' as const, title, data: { kind: 'holding' as const, amount: 0, currency: 'GBP', symbol: 'RR.L', units: 10, ...o } }), add = (env: ReturnType<typeof envWith>, who: Actor, i: ReturnType<typeof item>, x: object = {}) => addAt(env, who, i, x, at('2026-12-20T09:00:00Z'));
test('only another service may ask, and with nothing to look for nothing is asked and there’s no next time', async () => {
  const env = envWith(), t = tester('core', handlers, env), r = await t.call(ada, 'money.watch', {}); assert.ok(!r.ok && r.error.code === 'not_found'); await add(env, ada, item()); assert.deepEqual(await t.ok(background(ada, 'system'), 'money.watch'), { notes: [], evening: null, next: null });
  await add(env, ada, item({ symbol: undefined, alerts: [alert({ pct: 3 })] })); const c = core(env, {}, () => NOW); assert.deepEqual(await c.watch(ada), { notes: [], next: null, titles: [] }); assert.deepEqual(c.asked, []);
});
test('Ada’s alert on what Tom shares goes to Ada, and his to him', async () => {
  const env = envWith(); await shared(env, 'spc_home', 'Home', [[tom, 'owner'], [ada, 'edit']]); const it = await add(env, tom, { ...item({ alerts: [{ id: 'acc_tom', above: 20 }] }), space: 'spc_home' } as never), c = core(env, { 'RR.L': quote(9.14, 8.688) }, () => NOW); assert.deepEqual((await c.watch(ada)).next, null);
  await alter(env, ada, it.id, { version: 1, data: { alerts: [alert({ pct: 5 })] } }, {}, at('2026-12-21T10:00:00Z')); const hers = await c.watch(ada); assert.deepEqual(hers.titles, ['Rolls-Royce is up 5.2%']); assert.equal(hers.next, '2026-12-23T14:30:00.000Z'); assert.deepEqual((await c.watch(tom)).titles, []);
  await env.DB.prepare("DELETE FROM members WHERE account = 'acc_ada'").run(); assert.deepEqual(await c.watch(ada), { notes: [], next: null, titles: [] }, 'she can’t see it any more');
});
test('something followed is told of too, and the same asked twice of one thing is said once', async () => {
  const env = envWith(); await shared(env, 'spc_home', 'Home', [[tom, 'owner'], [ada, 'edit']]); await add(env, ada, item({ kind: 'watch' as never, units: undefined, alerts: [alert({ above: 9 })] })); await add(env, ada, { ...item({ alerts: [alert({ above: 9, pct: 4 })] }, 'Rolls'), space: 'spc_home' } as never);
  assert.deepEqual((await core(env, { 'RR.L': quote(9.14, 8.688) }, () => NOW).watch(ada)).titles.sort(), ['Rolls is above £9', 'Rolls is up 5.2%']);
});
test('nor is it said again when it’s the other of the two that says it', async () => {
  const env = envWith(); await shared(env, 'spc_home', 'Home', [[tom, 'owner'], [ada, 'edit']]); await add(env, ada, { ...item({ alerts: [alert({ above: 9 })] }, 'Rolls'), space: 'spc_home' } as never); const own = await add(env, ada, item({ kind: 'watch' as never, units: undefined }, 'Engines')), day: [string, number][] = [['08:00', 8.95], ['10:00', 9.03], ['12:00', 8.92]], q = quote(8.94, 8.9, { day: { low: 8.9, high: 9.03 } });
  await alter(env, ada, own.id, { version: 1, data: { alerts: [alert({ above: 9 })] } }, {}, at('2026-12-23T12:30:00Z')); const first = await core(env, { 'RR.L': q }, () => NOW, day).watch(ada), later = await core(env, { 'RR.L': quote(9.14, 8.9) }, () => NOW, [...day, ['14:10', 9.05]]).watch(ada);
  assert.deepEqual([first.titles, later.titles], [['Rolls went above £9'], ['Engines is above £9']]); assert.deepEqual(later.notes.map((n) => n.id), first.notes.map((n) => n.id), 'so live, which has told the one, doesn’t tell the other');
});
test('one set today is told of only if it goes past after that, and one put higher is another', async () => {
  const env = envWith(), it = await add(env, ada, item()), q = quote(8.94, 8.9, { day: { low: 8.9, high: 9.03 } }), day: [string, number][] = [['08:00', 8.95], ['10:00', 9.03], ['12:00', 8.92]]; await alter(env, ada, it.id, { version: 1, data: { alerts: [alert({ above: 9 })] } }, {}, at('2026-12-23T12:05:00Z'));
  assert.deepEqual((await core(env, { 'RR.L': q }, () => NOW, day).watch(ada)).titles, [], 'it was up there at ten, before they asked'); await alter(env, ada, it.id, { version: 2, title: 'Rolls' }, {}, at('2026-12-23T14:10:00Z')); const later = [...day, ['14:05', 9.01] as [string, number]];
  assert.deepEqual((await core(env, { 'RR.L': q }, () => NOW, later).watch(ada)).titles, ['Rolls went above £9'], 'calling it something else since doesn’t count as setting it'); const higher = (now: string, level: number, version: number) => alter(env, ada, it.id, { version, data: { alerts: [alert({ above: level })] } }, {}, at(`2026-12-23T${now}:00Z`));
  await higher('14:12', 9.005, 3); assert.deepEqual((await core(env, { 'RR.L': q }, () => NOW, later).watch(ada)).titles, ['Rolls went above £9.005'], 'what they saw as they set it can be a quarter of an hour old'); await higher('14:19', 9.02, 4); assert.deepEqual((await core(env, { 'RR.L': quote(9.14, 8.9) }, () => NOW, later).watch(ada)).titles, ['Rolls is above £9.02']);
});
test('what the first InFlite still has, it tells of itself; from the switch it’s told from here, and after going back it isn’t', async () => {
  const env = envWith(), gen: Actor = { ...ada, gen1: { id: 'g1', cookie: 'c' } }, c = core(env, { 'RR.L': shut('RR.L', 9.14, 8.688), 'VOD.L': shut('VOD.L', .8, .7) }, () => SIX); await add(env, gen, item({ alerts: [alert({ pct: 5 })] }), { source: 'gen1-markets', ref: 'holding:RR.L' }); await env.DB.prepare("INSERT INTO money_plans (account, evening, updated) VALUES ('acc_ada', 1, 1)").run();
  assert.deepEqual(await c.watch(gen), { notes: [], next: null, titles: [] }); await add(env, gen, item({ symbol: 'VOD.L', alerts: [alert({ pct: 5 })] }, 'Vodafone')); assert.deepEqual((await c.watch(gen)).titles, ['Vodafone is up 14.3%'], 'one that’s only here is only told of here; the evening is still there');
  const money = async () => (await tester('core', handlers, env).ok({ ...gen, gen1: undefined } as unknown as Actor, 'money.get')).older; assert.equal(await money(), true, 'and Money says whose the evening is');
  const move = (back: number | null) => env.DB.prepare("INSERT INTO homes (account, part, at, back) VALUES ('acc_ada', 'gen1-markets', 1, ?1) ON CONFLICT DO UPDATE SET back = ?1").bind(back).run(); await move(null); assert.deepEqual((await c.watch(gen)).titles, ['Rolls-Royce is up 5.2%', 'Vodafone is up 14.3%', 'Your investments today are ready to see']); assert.equal(await money(), undefined); await move(5); assert.equal(await money(), true); assert.deepEqual((await c.watch(gen)).titles, ['Vodafone is up 14.3%']);
});
test('the evening is for whoever asked for it, and its prices are only asked for then', async () => {
  const env = envWith(); await add(env, ada, item()); let now = DAWN; const c = core(env, { 'RR.L': shut('RR.L', 9.24, 9) }, () => now); assert.equal((await c.watch(ada)).next, null); await env.DB.prepare("INSERT INTO money_plans (account, evening, updated) VALUES ('acc_ada', 1, 1), ('acc_tom', 1, 1)").run();
  assert.deepEqual([(await c.watch(ada)).next, c.asked], ['2026-12-23T16:35:00.000Z', []]); now = SIX; const r = await c.watch(ada); assert.deepEqual([r.titles, r.next], [['Your investments today are ready to see'], '2026-12-24T16:35:00.000Z']); assert.deepEqual(await c.watch(tom), { notes: [], next: null, titles: [] }, 'he has nothing');
});
/** Every word of a notice that anyone could read on a locked phone. */
const words = (notes: { title: string; body: string }[]) => notes.map((n) => `${n.title} ${n.body}`).join(' ');
test('nobody’s holdings are in the words that are sent: not how many, what they come to, or what they made, until that one person says so', async () => {
  const env = envWith(); for (const who of [ada, tom]) { await add(env, who, item({ units: 200, cost: 123456, trades: [{ id: 'a', on: '2024-03-01', units: 200, price: 6.17 }], alerts: [alert({ id: who.account, pct: 1, above: 9.1 })] } as Partial<Money>)); await add(env, who, item({ symbol: 'VOD.L', units: 1000 }, 'Vodafone')); await env.DB.prepare('INSERT INTO money_plans (account, evening, updated) VALUES (?1, 1, 1)').bind(who.account).run(); }
  const c = core(env, { 'RR.L': shut('RR.L', 9.24, 9), 'VOD.L': shut('VOD.L', .7215, .7301) }, () => SIX), plan = (amounts: boolean) => tester('core', handlers, env).ok(ada, 'money.plan', { body: { amounts } });
  const QUIET = ['Rolls-Royce is up 2.7% £9.24 at 16:35. You asked to hear about 1% or more.', 'Rolls-Royce is above £9.10 £9.24 at 16:35, up 2.7% today.', 'Your investments today are ready to see Open Money for how the day went.'], said = async (who: Actor) => (await c.watch(who)).notes.map((n) => words([n]));
  // 200 at £9.24 and 1000 at 72.15p: £1,848, £721.50, £2,569.50 together, and £48, £8.60 and £39.40 of change
  assert.deepEqual(await said(ada), QUIET); assert.doesNotMatch(words((await c.watch(ada)).notes), /1,?848|721|2,?569|£48|8\.60|£39|£4\d|200|1,?000|1,?234|6\.17|most of it/);
  await plan(true); assert.deepEqual(await said(ada), [...QUIET.slice(0, 2), 'Your investments are up £39 today Rolls-Royce did most of it.'], 'the prices they asked of are said the same'); assert.deepEqual(await said(tom), QUIET, 'hers says nothing for him'); await plan(false); assert.deepEqual(await said(ada), QUIET);
});
test('what one that’s still waiting is to say goes by what they’ve chosen, whether or not there’s a price to go by', async () => {
  const env = envWith(); await add(env, ada, item()); const c = core(env, {}, () => SIX), put = (body: object) => tester('core', handlers, env).ok(ada, 'money.plan', { body }), still = async () => { assert.deepEqual((await c.watch(ada)).notes, []); return c.still(); };
  assert.equal(await still(), null, 'they aren’t told of an evening'); await put({ evening: true }); assert.deepEqual(await still(), { title: 'Your investments today are ready to see', body: 'Open Money for how the day went.' }); await put({ amounts: true }); assert.equal(await still(), undefined, 'what it said'); await put({ evening: false }); assert.equal(await still(), null);
});
test('on the worst day, a day that barely moved, and with one that has no price, the words are the same', () => {
  for (const [held, q] of [[[rr], by(shut('RR.L', 1, 9))], [[rr], by(shut('RR.L', 9, 9))], [[rr, thing('Acme', 'ACME', 5)], new Map([...by(shut('RR.L', 9.24, 9)), ['ACME', null]])]] as [Thing[], Parameters<typeof evening>[1]][]) assert.equal(words([evening(held, q, RATES, SIX).note!]), 'Your investments today are ready to see Open Money for how the day went.');
});
test('the morning says nothing of investments', async () => {
  const env = envWith(); await add(env, ada, item({ units: 200, amount: 184800, alerts: [alert({ pct: 1 })] })); await add(env, ada, { type: 'money', title: 'Paid into your ISA', allDay: '2026-12-23', data: { kind: 'isa', amount: 500000, currency: 'GBP' } } as never); await add(env, ada, { type: 'money', title: 'Rainy day', data: { kind: 'account', amount: 984321, currency: 'GBP' } } as never); await tester('core', handlers, env).ok(ada, 'money.plan', { body: { evening: true, amounts: true } });
  const m = await tester('core', handlers, env).ok(background(ada, 'system'), 'day.morning'); assert.doesNotMatch(JSON.stringify(m), /Rolls|ISA|Rainy|invest|£|\d,\d{3}/i);
});
test('through the whole of it, with the source stood in for: told while it answers, and not from what’s kept once it doesn’t', async () => {
  const env = envWith(), t = tester('core', handlers, env), m = market({ open: true }), sys = background(ada, 'system'); await addAt(env, ada, item({ symbol: 'HVL.L', alerts: [alert({ pct: 1.5, above: 8.9 })] }, 'Harbour & Vale'), {}, Date.now() - 40 * 24 * HOUR);
  await online((u) => { const a = m.answer(u.href); return a ? new Response(a.text, { status: a.status, headers: { 'content-type': a.type } }) : undefined; }, async () => {
    const { notes, next } = await t.ok(sys, 'money.watch'); assert.deepEqual(notes.map((n) => n.title), ['Harbour & Vale is up 1.9%', 'Harbour & Vale is above £8.90']); assert.match(notes[0]!.body, /^£8\.94 at \d\d:\d\d\. You asked/); assert.ok(at(next!) > Date.now() + 9 * MIN && at(next!) < Date.now() + 11 * MIN);
    await env.DB.prepare("UPDATE prices SET until = 1 WHERE key LIKE 'chart:%'").run(); m.goes(503); const err = console.error; console.error = () => {}; try { assert.deepEqual((await t.ok(sys, 'money.watch')).notes, []); } finally { console.error = err; }
  });
});
