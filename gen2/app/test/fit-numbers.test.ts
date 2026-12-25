// Your numbers, in words (screens/fitness/numbers-said.ts), and the ones changed with no connection (numbers-wait.ts): what's typed, what's wrong
// with it, what a change will do, the zones, and that each goes once there's a connection, and once.
import { beforeEach, test } from 'node:test'; import assert from 'node:assert/strict';
import { CallFailed } from '@inflite/client'; import { NumberName, type NumberEntry } from '@inflite/contract';
import * as s from '../src/screens/fitness/numbers-said.ts'; import { waiter, type Held, type Saved } from '../src/screens/fitness/numbers-wait.ts'; import { METRIC, units } from '../src/parts/words.ts'; import { TODAY, answers, on } from './fit-answers.ts';

const e = (what: NumberName, day: string, value: number, how: NumberEntry['how'] = 'you'): NumberEntry => ({ what, day, value, how }), ALL = [e('ftp', '2026-10-04', 250), e('ftp', '2026-06-01', 242, 'older'), e('ftp', '2025-03-09', 230, 'seen'), e('weight', '2026-12-01', 64.5), e('run', '2026-12-10', 260)];
beforeEach(() => { units.value = METRIC; });

test('each is said, and typed, in the units it’s read in', () => {
  const said = (what: NumberName, v: number) => s.valueSaid(what, v); assert.deepEqual([said('ftp', 245), said('heart', 168), said('weight', 68), said('weight', 64.5), said('height', 178), said('run', 260), said('swim', 108)], ['245 W', '168', '68 kg', '64.5 kg', '178 cm', '4:20 a km', '1:48 for 100 m']);
  assert.deepEqual([s.readNumber('ftp', ' 252 '), s.readNumber('ftp', '252.4'), s.readNumber('weight', '64,5'), s.readNumber('run', '4:20'), s.readNumber('run', '4.20'), s.readNumber('swim', '2')], [252, 252, 64.5, 260, 260, 120]); for (const bad of ['', 'lots', '4:70', '-3', '1e3']) assert.equal(s.readNumber('run', bad), null, bad); assert.equal(s.readNumber('ftp', '1e3'), null);
  units.value = { ...METRIC, distance: 'mi' }; assert.equal(said('run', 260), '6:58 a mile'); assert.equal(s.readNumber('run', '6:58'), 259.7, 'and it’s kept for a kilometre'); for (let n = 300; n < 720; n++) { const typed = `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`; assert.equal(s.typedOf('run', s.readNumber('run', typed)!), typed, 'and comes back as it was typed'); } assert.equal(said('swim', 108), '1:48 for 100 m', 'a pool is in metres'); assert.equal(s.fieldOf('run'), 'Minutes and seconds a mile');
});
test('what’s wrong with one is said as InFlite would say it, before it’s sent', () => {
  assert.equal(s.wrongIn('ftp', '49'), 'FTP is usually between 50 and 600 W.'); assert.equal(s.wrongIn('ftp', '601'), 'FTP is usually between 50 and 600 W.'); assert.equal(s.wrongIn('ftp', '50'), null); assert.equal(s.wrongIn('heart', '20'), 'Threshold heart rate is usually between 80 and 230.'); assert.equal(s.wrongIn('run', '20:00'), 'Threshold pace is usually between 2:00 and 15:00 a km.');
  assert.equal(s.wrongIn('ftp', ''), 'Write a number first.'); assert.equal(s.wrongIn('ftp', 'x'), 'Write it as a number.'); assert.equal(s.wrongIn('swim', '1:7'), 'Write it as minutes and seconds, such as 4:20.'); assert.equal(s.wrongDay(on(1), TODAY), 'That day hasn’t come yet. Choose today, or one before it.'); assert.equal(s.wrongDay('', TODAY), 'Choose a day.'); assert.equal(s.wrongDay(TODAY, TODAY), null);
});
test('those there are, since when and how each is known; and the rest to add, each with what it’s for', () => {
  const { known, missing } = s.standing(ALL, [], TODAY); assert.deepEqual(known.map((k) => [k.what, k.value, s.sinceSaid(k, TODAY)]), [['ftp', 250, 'Since 4 October'], ['weight', 64.5, 'Since 1 December'], ['run', 260, 'Since 10 December']]); assert.deepEqual(missing, ['heart', 'max', 'rest', 'swim', 'height']);
  assert.equal(s.sinceSaid({ ...e('heart', TODAY, 168, 'seen'), waits: false }, TODAY), 'Since today, seen in what you did'); assert.equal(s.sinceSaid({ ...e('ftp', '2025-03-09', 242, 'older'), waits: false }, TODAY), 'Since 9 March 2025, from the older InFlite'); for (const w of NumberName.options) { assert.match(s.whyOf(w), /^[A-Z].*\.$/); assert.ok(s.ORDER.includes(w)); }
  assert.deepEqual(s.standing([], [], TODAY).known, []); assert.equal(s.standing([e('ftp', on(3), 300)], [], TODAY).known.length, 0, 'one that hasn’t begun isn’t theirs yet');
});
test('one changed with no connection shows at once, and says that the sums are still to come', () => {
  const waits: Held[] = [{ what: 'ftp', day: TODAY, value: 255 }, { what: 'weight', day: '2026-12-01', value: null }], { known, missing } = s.standing(ALL, waits, TODAY); assert.deepEqual([known[0]!.value, s.sinceSaid(known[0]!, TODAY)], [255, 'Since today. Worked out when you’re back online']); assert.ok(missing.includes('weight'), 'taken out here'); assert.equal(s.laid(ALL, waits).length, 5);
  const max = s.standing(ALL, [{ what: 'max', day: TODAY, value: 188 }], TODAY).known.find((k) => k.what === 'max')!; assert.equal(s.sinceSaid(max, TODAY), 'Since today. Goes to InFlite when you’re back online', 'nothing’s worked out from that one'); assert.deepEqual([s.zonesWait(waits), s.zonesWait([waits[1]!])], [true, false]);
});
test('how one has been: every change, the last first, and a chart that goes up as they get better', () => {
  assert.deepEqual(s.historyOf(ALL, 'ftp', TODAY).map((h) => [h.title, h.detail]), [['250 W', 'From 4 October'], ['242 W', 'From 1 June, from the older InFlite'], ['230 W', 'From 9 March 2025, seen in what you did']]);
  const c = s.chartOf(ALL, 'ftp', TODAY)!; assert.deepEqual(c.points.map((p) => [p.at, p.value, p.said]), [['9 March 2025', 230, '230 W'], ['1 June', 242, '242 W'], ['4 October', 250, '250 W']]); assert.equal(c.summary, '250 W now, 20 W more than on 9 March 2025.'); assert.equal(s.chartOf(ALL, 'weight', TODAY), null, 'one reading is no chart'); assert.equal(s.chartOf([], 'ftp', TODAY), null);
  const r = s.chartOf([e('run', '2026-06-01', 280), e('run', '2026-12-01', 260)], 'run', TODAY)!; assert.ok(r.points[1]!.value! > r.points[0]!.value!); assert.equal(r.format(r.points[1]!.value!), '4:20'); assert.equal(r.summary, '4:20 a km now, 20 seconds quicker than on 1 June.');
});
test('what saving it will do, and what it did', () => {
  const will = (o: object, what: NumberName = 'ftp') => s.willSaid(what, { day: '2026-12-14', until: null, today: TODAY, online: true, ...o }); assert.equal(will({ n: 14 }), 'Up to 14 rides since then will be worked out again.'); assert.equal(will({ n: 14 }, 'run'), '14 runs since then will be worked out again.'); assert.equal(will({ n: 1 }), '1 ride since then may be worked out again.'); assert.equal(will({ n: 0 }), 'Nothing you’ve done since then goes by it, so nothing’s worked out again.'); assert.equal(will({}), 'What you’ve done since then will be worked out again.');
  assert.equal(will({ n: 3, day: '2026-06-01', until: '2026-10-04' }), 'Up to 3 rides from then to 4 October will be worked out again.'); assert.equal(s.untilOf(ALL, 'ftp', '2026-06-01'), '2026-10-04'); assert.equal(s.untilOf(ALL, 'ftp', '2026-10-04'), null); assert.equal(will({ online: false, n: 3 }), 'Worked out when you’re back online.'); assert.equal(will({ n: 3 }, 'weight'), 'It counts from that day on. Nothing you’ve done is worked out again.');
  assert.equal(s.doneSaid('ftp', 252, TODAY, TODAY, 14), 'FTP is 252 W from today, with 14 rides worked out again'); assert.equal(s.doneSaid('weight', 64.5, '2026-12-14', TODAY, 0), 'Weight is 64.5 kg from 14 December'); assert.equal(s.doneSaid('ftp', 252, TODAY, TODAY, null), 'FTP is 252 W from today. The rest is worked out when you’re back online'); assert.equal(s.doneSaid('weight', 64, TODAY, TODAY, null), 'Weight is 64 kg from today. It goes to InFlite when you’re back online');
});
test('not now is kept to until what their rides say has moved by 2%', () => {
  const of = (value: number) => ({ what: 'ftp' as const, value, say: `Your last six weeks say your FTP is about ${value} W.` }); assert.ok(s.suggestedOf(of(252), null)); assert.equal(s.suggestedOf(of(252), undefined), null, 'nothing’s shown until it’s known what they said'); assert.equal(s.suggestedOf(of(252), 252), null); assert.equal(s.suggestedOf(of(257), 252), null, '1.98%'); assert.ok(s.suggestedOf(of(258), 252)); assert.ok(s.suggestedOf(of(246), 252)); assert.equal(s.suggestedOf(null, null), null);
  assert.equal(s.suggestedOf(of(252), null, [{ what: 'ftp', day: TODAY, value: 252 }]), null, 'it’s been used, and is on its way'); assert.ok(s.suggestedOf(of(252), null, [{ what: 'weight', day: TODAY, value: 64 }]));
});
test('the zones that come of them, with no gap and no beat in two', () => {
  const [power, heart, run] = s.zoneTables(answers['fitness.numbers'].zones); assert.equal(power!.rows.length, 7); assert.deepEqual([power!.rows[0], power!.rows[3], power!.rows[6]], [['1, Recovery', 'Up to 137 W'], ['4, Threshold', '225 to 262 W'], ['7, Sprint', '375 W and over']]); assert.deepEqual([heart!.rows.length, heart!.rows[1], heart!.rows[4]], [5, ['2, Aerobic', '136 to 150'], ['5, Max', '168 and over']]);
  assert.deepEqual(run!.rows, [['1, Easy', 'Slower than 6:00'], ['2, Steady', '6:00 to 5:30'], ['3, Tempo', '5:30 to 5:00'], ['4, Threshold', '5:00 to 4:45'], ['5, Fast', '4:45 and faster']]); assert.deepEqual(s.zoneTables({ power: null, heart: null, run: null }), []);
});

/* ---- with no connection ---- */
function device() {
  const w = { disk: undefined as Held[] | undefined, online: true, there: new Map<string, number | null>(), calls: 0, gone: 0, no: [] as (string | null)[], refused: [] as string[], timers: [] as (() => void)[], who: 'maya' as string | undefined, theirs: true, during: null as (() => void) | null }; let last: Promise<unknown> = Promise.resolve();
  const tab = () => waiter({ who: () => w.who, same: async () => w.theirs, read: async () => structuredClone(w.disk), write: async (all) => { w.disk = structuredClone(all); }, online: () => w.online, later: (go) => { w.timers.push(go); }, lock: (go) => { const p = last.then(go); last = p.catch(() => {}); return p; }, gone: () => { w.gone++; }, refused: (h, why) => { w.refused.push(`${h.what}: ${why.message}`); },
    async call(h) { w.calls++; const no = w.no.shift(); w.during?.(); if (no) throw new CallFailed((no === 'leaving' ? 'cannot' : no) as 'offline', 'No.', no === 'leaving' ? { field: 'leaving' } : {}); w.there.set(`${h.what} ${h.day}`, h.value); return { entries: [], zones: { power: null, heart: null, run: null }, suggest: null, redone: 3 } satisfies Saved; } }); return Object.assign(w, { tab });
}
test('with a connection it goes at once, and what InFlite says is wrong with it is said', async () => {
  const w = device(), q = w.tab(); assert.equal((await q.put({ what: 'ftp', day: TODAY, value: 252 }))?.redone, 3); assert.deepEqual([w.disk, q.all.value], [undefined, []]); w.no = ['cannot']; await assert.rejects(q.put({ what: 'ftp', day: TODAY, value: 260 }), /No\./); assert.equal(w.disk, undefined, 'one that’s refused isn’t kept');
});
test('without one it’s kept here, the last said for each day is what goes, and a second tab or a page opened again sends it', async () => {
  const w = device(), q = w.tab(); w.online = false; assert.equal(await q.put({ what: 'ftp', day: TODAY, value: 252 }), null); await q.put({ what: 'ftp', day: TODAY, value: 255 }); await q.put({ what: 'weight', day: TODAY, value: 64 }); assert.equal(w.calls, 0); assert.deepEqual(q.all.value.map((h) => h.value), [255, 64]);
  const next = w.tab(); await next.open(); assert.equal(next.all.value.length, 2); w.online = true; await Promise.all([next.send(), q.send()]); assert.deepEqual([...w.there], [[`ftp ${TODAY}`, 255], [`weight ${TODAY}`, 64]]); assert.equal(w.calls, 2, 'each went once'); assert.deepEqual([w.disk, next.all.value, q.all.value, w.gone], [undefined, [], [], 1]);
});
test('a connection that goes part way loses nothing; one InFlite won’t have is said and let go of; and one that’s busy is tried again', async () => {
  const w = device(), q = w.tab(); w.no = ['offline']; assert.equal(await q.put({ what: 'ftp', day: TODAY, value: 252 }), null, 'it was thought to be there'); w.online = false; for (const what of ['heart', 'max'] as const) await q.put({ what, day: TODAY, value: 170 }); w.online = true; w.no = [null, 'offline']; await q.send(); assert.deepEqual(q.all.value.map((h) => h.what), ['heart', 'max']);
  w.no = ['busy']; await q.send(); assert.equal(w.timers.length, 1); assert.equal(q.all.value.length, 2); w.no = ['cannot', null]; w.timers.shift()!(); await q.open(); assert.deepEqual([q.all.value, w.refused, [...w.there.keys()]], [[], ['heart: No.'], [`ftp ${TODAY}`, `max ${TODAY}`]]);
});
test('one that’s on its way as everything’s asked to go, and InFlite’s too busy for, goes again before that’s done', async () => {
  const w = device(), q = w.tab(); w.online = false; await q.put({ what: 'ftp', day: TODAY, value: 252 }); w.online = true; w.no = ['busy']; let flushed: Promise<void> | undefined; w.during = () => { w.during = null; flushed = q.send(); }; await q.send(); await flushed; assert.deepEqual([w.calls, w.disk, w.there.get(`ftp ${TODAY}`)], [2, undefined, 252]);
});
test('one changed again with a connection isn’t undone by what was waiting', async () => { const w = device(), q = w.tab(); w.online = false; await q.put({ what: 'ftp', day: TODAY, value: 240 }); w.online = true; await q.put({ what: 'ftp', day: TODAY, value: 252 }); await q.send(); assert.equal(w.there.get(`ftp ${TODAY}`), 252); assert.equal(w.calls, 1); });
test('someone else signed in here is never shown, or sent, what the last one left waiting', async () => {
  const w = device(), q = w.tab(); w.online = false; await q.put({ what: 'ftp', day: TODAY, value: 240 }); await q.put({ what: 'weight', day: TODAY, value: 64 }); const hers = w.disk; w.online = true;
  // (half way through hers, she's signed out and he's signed in. Each has their own on the disk)
  w.during = () => { w.during = null; w.who = 'tom'; w.disk = undefined; }; await q.send(); assert.deepEqual([w.calls, w.disk, w.refused, w.gone], [1, undefined, [], 0], 'her second isn’t sent as his, or kept for him');
  w.disk = [{ what: 'max', day: TODAY, value: 190 }]; const opened = q.open(); assert.deepEqual(q.all.value, [], 'and from the first moment'); await opened; assert.deepEqual((q.all.value as Held[]).map((h) => h.what), ['max']); w.who = 'maya'; w.disk = hers; await q.send(); assert.equal(w.there.get(`weight ${TODAY}`), 64, 'hers go when she’s back');
  w.online = false; await q.put({ what: 'max', day: TODAY, value: 180 }); w.online = true; w.theirs = false; const { calls } = w; await q.send(); assert.equal(w.calls, calls, 'nor once another tab is somebody else’s'); assert.equal(w.disk?.length, 1);
});
test('one that InFlite can’t manage doesn’t hold up the rest, and one refused because they’re leaving waits', async () => {
  const w = device(), q = w.tab(); w.online = false; for (const what of ['heart', 'max'] as const) await q.put({ what, day: TODAY, value: 170 }); w.online = true; w.no = ['broken', null]; await q.send(); assert.deepEqual([q.all.value.map((h) => h.what), w.timers.length, w.refused], [['heart'], 1, []]);
  w.no = ['leaving']; await q.send(); assert.deepEqual([q.all.value.length, w.refused], [1, []]);
});
