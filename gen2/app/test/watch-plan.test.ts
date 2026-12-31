// The next week's sessions for their Watch (src/native/watch-plan.ts): what a plan is made of, and when it's given to the app.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { app, at, fresh, live, me, settle, signIn } from './native-world.ts';
import type { Hello } from '../src/native.ts';
const native = await import('../src/native.ts'), { AFTER, plansOf, setWatch, watchOn, weeksFor } = await import('../src/native/watch-plan.ts'), { plug } = await import('./native-world.ts');

const ZONE = 'Europe/London', TODAY = '2026-12-24', num = (value: number) => ({ value, how: 'said', on: TODAY });
const fit = (numbers: object = { ftp: num(250), run: num(300) }, usual: (string | null)[] = [null, null, null, null, null, null, null]) => ({ numbers, settings: { at: usual } }) as unknown as Parameters<typeof plansOf>[1];
const item = (id: string, day: string, x: object = {}, top: object = {}) => ({ id, type: 'activity', title: 'Four hard ones', space: 'me', version: 1, allDay: day, data: { sport: 'ride', planned: true, minutes: 60, ...x }, ...top });
const STEPS = [{ kind: 'warmup', secs: 600, from: .4, to: .56 }, { repeat: 4, steps: [{ kind: 'work', secs: 240, from: 1, to: 1 }, { kind: 'rest', secs: 180, from: .5 }] }, { kind: 'free' , secs: 300, from: 0 }, { kind: 'cooldown', secs: 300, from: .5, to: .4 }];
const session = (id: string, day: string, sport = 'ride', steps: object[] = STEPS, x: object = {}) => ({ id, day, starts: null, sport, workout: { id: 'w', sport, kind: 'x', name: 'Hard', about: '', steps }, is: { minutes: 60, load: 60, intensity: .8, hard: true }, state: 'planned', activity: null, ...x });
type Week = Parameters<typeof plansOf>[0][number];
const week = (from: string, all: [string, string, string?, object[]?, object?, object?][]) => ({ from, days: all.map(([id, date, sport = 'ride', steps, top, x]) => ({ date, planned: [item(id, date, { sport }, top)], done: [], sessions: [session(id, date, sport, steps, x)] })) }) as unknown as Week;
const plans = (all: Parameters<typeof week>[1], f = fit()) => plansOf([week('2026-12-21', all)], f, ZONE, TODAY), one = (steps: object[], sport = 'ride', f = fit()) => plans([['itm_a', '2026-12-25', sport, steps]], f)[0]!.steps[0];

test('a ride by power: every part, its target in its name too, and a repeat kept as one', () => {
  const [p, ...rest] = plans([['itm_a', '2026-12-25']]); assert.deepEqual(rest, []);
  assert.deepEqual(p, { id: 'itm_a', title: 'Four hard ones', sport: 'ride', day: '2026-12-25', steps: [
    { kind: 'warmup', name: 'Warm up, 100 to 140 W', secs: 600, watts: [100, 140] },
    { repeat: 4, steps: [{ kind: 'work', name: '4 min, 250 W', secs: 240, watts: [238, 263] }, { kind: 'rest', name: 'Easy, 125 W', secs: 180, watts: [119, 131] }] },
    { kind: 'free', name: 'As you like', secs: 300 }, { kind: 'cooldown', name: 'Cool down, 125 to 100 W', secs: 300, watts: [100, 125] }] });
});
test('a run by pace, slowest first; and one with nothing to go by says how hard as a share', () => {
  assert.deepEqual(one([{ kind: 'steady', metres: 5000, from: .8, to: .9 }], 'run'), { kind: 'steady', name: '5 km, 6:15 to 5:33 a km', metres: 5000, speed: [2.667, 3] });
  assert.deepEqual(one([{ kind: 'work', secs: 240, from: .95 }], 'ride', fit({})), { kind: 'work', name: '4 min, 95%', secs: 240 });
  assert.deepEqual(one([{ kind: 'steady', metres: 5000, from: .8, to: .9 }], 'run', fit({ ftp: num(250) })), { kind: 'steady', name: '5 km, 80 to 90%', metres: 5000 });
  assert.deepEqual(one([{ kind: 'work', name: 'Up the hill', from: 1 }]), { kind: 'work', name: 'Up the hill, 250 W', secs: 60, watts: [238, 263] }, 'one that says no length is a minute');
});
test('seven days, over two weeks, with no swims, no strength and nothing that’s over', () => {
  assert.deepEqual(weeksFor(TODAY), ['2026-12-21', '2026-12-28']); assert.deepEqual(weeksFor('2026-12-21'), ['2026-12-21']);
  const all = plansOf([week('2026-12-21', [['itm_past', '2026-12-23'], ['itm_now', TODAY], ['itm_swim', '2026-12-25', 'swim'], ['itm_gym', '2026-12-26', 'strength'], ['itm_skip', '2026-12-27', 'ride', STEPS, {}, { state: 'skipped' }], ['itm_did', '2026-12-27', 'ride', STEPS, {}, { state: 'done' }], ['itm_none', '2026-12-27', 'ride', []]]), week('2026-12-28', [['itm_last', '2026-12-30', 'run'], ['itm_after', '2026-12-31']])], fit(), ZONE, TODAY);
  assert.deepEqual(all.map((p) => p.id), ['itm_now', 'itm_last']);
  const many = plans(Array.from({ length: 20 }, (_, i) => [`itm_${i}`, '2026-12-26'] as [string, string])); assert.equal(many.length, 15);
});
test('it’s there at its own time, or else when they usually start that day', () => {
  const usual = fit(undefined, [null, null, null, null, '18:30', null, null]);
  assert.deepEqual(plans([['itm_a', '2026-12-25', 'ride', STEPS, { allDay: undefined, starts: '2026-12-25T07:15:00Z' }]], usual).map((p) => [p.starts, p.day]), [['2026-12-25T07:15:00.000Z', undefined]]);
  assert.deepEqual(plans([['itm_a', '2026-12-25'], ['itm_b', '2026-12-26']], usual).map((p) => [p.starts, p.day]), [['2026-12-25T18:30:00.000Z', undefined], [undefined, '2026-12-26']]);
});

/* ---- when it's given ---- */
const pass = { account: 'acc_ada', id: 'tok_9', expires: new Date(Date.now() + 300 * 864e5).toISOString() }, keeps = () => app.asked('watch.keep'), offs = () => app.asked('watch.off');
const sends = async () => { app.says({ t: 'state', hello: app.hello as unknown as Hello }); await settle(); await settle(); };
const comes = async (x: { can?: boolean; pass?: boolean; role?: string; on?: boolean } = {}) => {
  await fresh(); plug(); native.begin(); AFTER.ms = 0; at.answers['fitness.get'] = () => ({ home: 'here', ...fit() }); at.answers['fitness.week'] = () => ({ from: '2026-12-21', days: [] });
  if (x.on) at.kept.set('watch', true); if (x.pass !== false) app.hello.pass = pass; app.hello = { ...app.hello, can: { ...app.hello.can, ...(x.can === false ? {} : { watch: true }) } } as typeof app.hello; await signIn({ role: x.role ?? 'member', zone: ZONE } as object); await sends();
};
test('off to begin with, and nothing’s asked for till it’s turned on', async () => {
  await comes(); assert.equal(watchOn.value, false); assert.equal(keeps().length, 0); assert.equal(at.called.filter((c) => c.name === 'fitness.week').length, 0);
  await setWatch(true); assert.equal(watchOn.value, true); assert.equal(at.kept.get('watch'), true); assert.deepEqual(keeps(), [{ v: 1, do: 'watch.keep', account: 'acc_ada', plans: [] }]);
  for (const f of live) f({ t: 'changed', kind: 'fitness' }); await settle(); await settle(); assert.equal(keeps().length, 2, 'their training’s changed'); for (const f of live) f({ t: 'changed', kind: 'mail' }); await settle(); assert.equal(keeps().length, 2);
  await setWatch(false); assert.equal(watchOn.value, false); assert.equal(at.kept.get('watch'), false); assert.equal(offs().length, 1); for (const f of live) f({ t: 'changed', kind: 'fitness' }); await settle(); assert.equal(keeps().length, 2);
});
test('on already, it’s given as they come in; but not in an app that can’t, or to a guest', async () => {
  await comes({ on: true }); assert.equal(watchOn.value, true); assert.equal(keeps().length, 1); await sends(); assert.equal(keeps().length, 1, 'once');
  await comes({ on: true, can: false }); assert.equal(keeps().length, 0); await comes({ on: true, role: 'guest' }); assert.equal(keeps().length, 0);
  await comes({ on: true }); at.answers['fitness.get'] = () => ({ home: 'older', ...fit() }); at.called.length = 0; for (const f of live) f({ t: 'changed', kind: 'fitness' }); await settle(); await settle(); assert.deepEqual(keeps().at(-1)!.plans, []); assert.equal(at.called.filter((c) => c.name === 'fitness.week').length, 0);
});
test('iOS says no, so it stays off and says why; and with no pass here one’s made first', async () => {
  await comes(); app.does['watch.keep'] = () => { throw new Error('blocked'); }; await assert.rejects(setWatch(true), /iPhone|Settings/); assert.equal(watchOn.value, false); assert.notEqual(at.kept.get('watch'), true);
  await comes({ pass: false }); app.hello.pass = null; me.value = { ...me.peek()!, fresh: false }; native.hello.value = { ...native.hello.peek()!, pass: null }; await setWatch(true); assert.ok(app.heard.some((m) => m.do === 'token.set')); assert.equal(keeps().at(-1)!.account, 'acc_ada'); assert.equal(watchOn.value, true);
});
test('turned off while they’re being fetched, they don’t come back', async () => {
  await comes({ on: true }); const n = keeps().length; const waits: (() => void)[] = []; at.answers['fitness.week'] = () => new Promise((r) => { waits.push(() => r({ from: '2026-12-21', days: [] })); }); for (const f of live) f({ t: 'changed', kind: 'fitness' }); await settle();
  assert.ok(waits.length); await setWatch(false); for (const go of waits) go(); await settle(); await settle(); assert.equal(keeps().length, n); await fresh();
});
