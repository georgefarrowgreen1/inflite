// The morning summary where the diary has to come (`must`, in MOVES): it comes over by itself, once a device here can really be told, and there's
// exactly one every morning, whichever minute that is and whatever goes wrong. Nothing's sent from here for it until the older one's is known to be off.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { rowIn, wasOf } from '../src/moving.ts'; import { WHO, clone, ready, said, type There } from './older-morning.ts'; import { browser } from './stand.ts';

const MIN = 60e3, HOUR = 60 * MIN, DAY = 24 * HOUR, FIVE = 5 * MIN;
/** Somebody whose diary has to come, at five on a Tuesday morning, with the older one's own clock beside ours. `late`: how many minutes after its time it gets round to it. */
async function morning(change: (t: There) => void = () => {}, o: { morning?: string | null; device?: boolean; must?: string; late?: number } = {}) {
  const x = await ready(change, { device: false, ...o }), sent: Record<string, string> = {}, came: { day: string; at: string; who: string }[] = []; let outs = 0; x.w.env.MOVES = o.must ?? 'diary:must'; x.w.actors.acc_ada = x.ada;
  const now = () => new Date(x.w.now()).toISOString(), at = () => now().slice(11, 16), mins = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3)), day = () => now().slice(0, 10);
  const its = (): Record<string, number> => { const { today: t, weather: w, fitness: f } = x.there; return { today: t.at, weather: mins(w.briefAt), fitness: f.at ?? 0 }; };
  /** (as the older one's schedulers have it: each once a day, at its time or up to three hours after) */
  const tick = () => { for (const who of x.comes()) { const t = its()[who], m = mins(at()); if (t === undefined || sent[who] === day() || m < t + (o.late ?? 0) || m > t + 180) continue; sent[who] = day(); came.push({ day: day(), at: at(), who }); } x.own.sentToday = sent.today === day(); };
  const step = async (ms: number) => { await x.w.pass(ms); for (; outs < x.w.out.length; outs++) came.push({ day: day(), at: at(), who: 'ours' }); tick(); }, until = async (t: string) => { do await step(FIVE - x.w.now() % FIVE); while (at() !== t); };
  tick(); await until('05:00'); if (o.device !== false) came.length = 0;
  return { ...x, came, until, step, visit: () => x.w.t.ok({ ...x.ada, via: 'system' }, 'live.sync'), on: async () => { await x.w.t.ok(x.ada, 'push.on', { body: (await browser()).sub }); }, row: () => rowIn(x.w.env, 'acc_ada', 'notices', 'morning'),
    /** how many came each day */ days: () => { const n: Record<string, string[]> = {}; for (const c of came) (n[c.day] ??= []).push(c.who); return Object.values(n); } };
}
const one = (all: string[][], days: number, label = '') => { assert.equal(all.length, days, `${label}: ${JSON.stringify(all)}`); for (const d of all) assert.equal(d.length, 1, `${label}: ${JSON.stringify(all)}`); };

test('it comes by itself once a device here can be told, at the time it had there, and theirs is off in the same step', async () => {
  const x = await morning(), was = clone(x.there); await x.visit(); await x.step(HOUR); assert.deepEqual([x.there, x.morning(), await x.row()], [was, null, null], 'with nothing here to tell them, the older one goes on'); assert.deepEqual(await x.older(), { at: '07:15', from: 'today', email: true, brought: false, self: true });
  await x.on(); await x.step(MIN); assert.deepEqual([x.comes(), x.morning()], [['ours'], '07:15']); assert.deepEqual([x.there.weather.brief, x.there.weather.email.brief, x.there.weather.email.warn, x.there.weather.places.length], [null, false, true, 1], 'and only the morning’s: its warnings are Weather’s'); assert.deepEqual(await x.older(), { at: '07:15', from: 'today', email: true, brought: true, self: true });
});
test('exactly one each morning, at whichever minute it changes over, and whichever of the three it was', async () => {
  for (const [who, c] of Object.entries(WHO)) for (const late of who === 'today' ? [0, 40] : [0]) for (const n of late ? [0, 9, 12, 16, 20, 24, 30] : [0, 6, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 20, 24]) {
    // (only Today says whether it has sent today’s: the other two are given ten minutes)
    const x = await morning(c, { late }); await x.visit(); await x.step(HOUR); for (let i = 0; i < n; i++) await x.step(FIVE); await x.on(); await x.until('09:30'); await x.until('09:30'); const [first, ...then] = x.days(), label = `${who}, ${late} late, ${n}: ${JSON.stringify(first)}`;
    // (with neither of the others off, somebody without Today’s had two there every day, a quarter of an hour apart)
    assert.ok(first!.length === 1 || !first!.includes('ours') && String(first) === 'weather,fitness', label); assert.deepEqual([then, x.comes()], [[['ours']], ['ours']], label);
  }
});
test('nothing’s sent from here until the older one’s is known to be off, and it’s tried again by itself; then there’s one', async () => {
  for (const how of [{ down: true }, { stopAfter: 0 }, { stopAfter: 1 }, { stopAfter: 2 }, { lose: true }]) for (const deaf of [false, true]) for (const from of ['05:30', '07:40']) {
    const x = await morning(), label = JSON.stringify([how, deaf, from]); await x.until(from); x.set(how); x.each.on = () => { assert.ok(x.comes().length <= 1, `${label}: never both`); if (deaf && x.sent.length) x.set({ down: true }); }; await x.on(); await x.step(MIN);
    if (deaf || how.down) { await x.step(20 * MIN); assert.equal(x.morning(), null, label); assert.ok(!x.came.some((m) => m.who === 'ours'), label); } x.each.on = undefined; x.set({}); await x.until('23:55'); await x.until('23:55'); one(x.days(), 2, label); assert.deepEqual(x.comes(), ['ours'], label);
  }
});
test('it went quiet there before its time and couldn’t say so till after: today’s comes from here then, late, as nobody else sent it', async () => {
  const x = await morning(); await x.until('06:30'); x.each.on = () => { if (!x.there.today.on) x.set({ down: true }); }; await x.on(); await x.step(MIN); assert.deepEqual([x.comes(), x.morning()], [[], null]); await x.until('08:00'); assert.equal(x.came.length, 0);
  x.each.on = undefined; x.set({}); await x.until('23:55'); assert.deepEqual(x.came.map((m) => m.who), ['ours']); assert.ok(x.came[0]!.at < '10:15'); await x.until('23:55'); one(x.days(), 2); assert.equal(x.came[1]!.at, '07:15');
});
test('somebody who had it off there has it off here', async () => {
  const x = await morning((t) => { t.today.on = false; t.weather.brief = null; t.weather.email.brief = false; t.fitness.morning = false; }), was = clone(x.there); await x.visit(); await x.on(); await x.until('23:55'); assert.deepEqual([x.there, x.morning(), x.came, x.sent, await x.older()], [was, null, [], [], null]);
});
test('a time they’d chosen here already is kept, and that day has one all the same', async () => {
  for (const [ours, on] of [['08:30', '07:40'], ['06:30', '06:45'], ['08:30', '06:00']] as const) { const x = await morning(() => {}, { morning: ours }); await x.until(on); await x.on(); await x.step(MIN); assert.deepEqual([x.morning(), x.comes()], [ours, ['ours']]); await x.until('23:55'); assert.equal(x.came.length, 1, `${ours}, ${on}: ${JSON.stringify(x.came)}`); await x.until('23:55'); one(x.days(), 2, ours); }
});
test('whoever has pressed for it already is left as they are: brought here, turned off since, or gone back to the older one', async () => {
  const x = await morning(() => {}, { must: '' }); await x.on(); assert.equal(said(await x.bring()), 'done'); x.choose(null); x.w.env.MOVES = 'diary:must'; const was = clone(x.there), n = x.sent.length; await x.visit(); await x.step(HOUR); assert.deepEqual([x.there, x.morning(), x.sent.length], [was, null, n]);
  const y = await morning(() => {}, { must: '' }), had = clone(y.there); await y.on(); await y.bring(); await y.leave(); y.w.env.MOVES = 'diary:must'; await y.visit(); await y.step(DAY); assert.deepEqual([y.there, y.morning(), y.comes()], [had, null, ['today']]); assert.deepEqual(await y.older(), { at: '07:15', from: 'today', email: true, brought: false }, 'and may still bring it');
  assert.equal(said(await y.bring()), 'done'); assert.deepEqual([y.comes(), y.morning()], [['ours'], '07:15']); await y.until('23:55'); assert.equal((await y.older())!.self, true);
});
test('nobody goes back to the older one', async () => {
  const x = await morning(); await x.on(); await x.step(MIN); const was = clone(x.there); assert.match(said(await x.leave()), /kept here now/); assert.deepEqual([x.there, x.morning()], [was, '07:15']); x.w.env.MOVES = 'diary:all'; assert.equal(said(await x.leave()), 'done', 'where it doesn’t have to be here, they may');
});
test('pressed as it’s about to come: it says when, and it comes by itself all the same', async () => {
  const x = await morning(); await x.until('07:10'); const go = x.on(); await go; assert.match(said(await x.bring()), /today’s about now/); assert.deepEqual(x.comes(), ['today']); await x.until('07:30'); assert.deepEqual([x.comes(), x.came.map((m) => m.who)], [['ours'], ['today']]);
  const y = await morning(); y.set({ down: true }); await y.on(); assert.match(said(await y.bring()), /tried again by itself/); y.set({}); await y.step(HOUR); assert.deepEqual(y.comes(), ['ours']);
});
test('stopped between the older one going quiet and this one being on, it goes on from there', async () => {
  const x = await morning(), real = x.w.identity['me.change']!; let fail = 2; x.w.identity['me.change'] = (c) => { if (fail-- > 0) throw new Error('stopped'); return real(c); }; const say = console.error; console.error = () => {}; try { await x.on(); await x.step(MIN); assert.deepEqual([x.comes(), x.morning()], [[], null]); await x.step(HOUR); } finally { console.error = say; } assert.deepEqual([x.comes(), x.morning()], [['ours'], '07:15']); await x.until('23:55'); one(x.days(), 1);
});
test('only where it has to come; not to a device that fails; and not for a guest', async () => {
  const x = await morning(() => {}, { must: 'diary:all,weather:must' }), was = clone(x.there); await x.visit(); await x.on(); await x.step(DAY); assert.deepEqual([x.there, x.morning()], [was, null]); assert.equal((await x.older())!.self, undefined);
  const y = await morning(); await y.on(); await y.w.env.DB.prepare('UPDATE devices SET failing = 1').run(); await y.step(HOUR); assert.deepEqual(y.comes(), ['today']); await y.w.env.DB.prepare('UPDATE devices SET failing = NULL').run(); await y.visit(); await y.step(MIN); assert.deepEqual(y.comes(), ['ours']);
});
test('asking to leave, it’s all told of there again; and if they stay, from here once more', async () => {
  const x = await morning(), was = clone(x.there), stays = x.ada; await x.on(); await x.step(MIN); assert.deepEqual(x.comes(), ['ours']); const still = clone(x.there); x.w.actors.acc_ada = null; await x.w.t.ok({ ...stays, via: 'system' }, 'live.end', { body: { keep: stays.access } }); await x.step(20 * MIN); assert.deepEqual(x.there, was); x.w.actors.acc_ada = stays; await x.visit(); await x.step(2 * MIN); assert.deepEqual(x.there, still); assert.equal(wasOf((await x.row())!).hushed, true);
});
