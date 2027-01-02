// A ride indoors, as the iPhone app's own page has it: every state of it from how the ride is, and the made-up ones the app's own tests draw.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { writeFileSync } from 'node:fs'; import { join } from 'node:path';
import type { RideNow, RideStep, TrainerNow } from '../src/native.ts'; import type { Paper, RideShown } from '../src/native/paper.ts'; import type { Now } from '../src/parts/ride/runner.ts'; import { machine } from '../src/parts/ride/machine.ts'; import { stepAt } from '../src/parts/ride/runner.ts'; import { restsSaid, stepsOf, toneOf } from '../src/parts/ride/say.ts';
import { SHARES, barOf, besides, insideBits, insideOf, spanOf, trainerRows, trainerSign, type InsideOf } from '../src/native/inside-paper.ts'; import { between, goingOf, sensorRows, type Near } from '../src/native/record-paper.ts';
import { stopped } from '../src/parts/fit/stopped.ts'; import { restOf } from '../src/parts/fit/workout.ts'; import { startOf } from '../src/screens/fitness/starts.ts'; import { isPaper, madeUp } from './native-good.ts';

/* Ben's session: ten minutes to warm up, five times three minutes hard with four easy between, and six to cool down. 47 minutes */
const WORKOUT = { id: 'thr-5x3-in', sport: 'ride' as const, kind: 'threshold', name: 'Five by three, indoors', about: '', steps: [{ kind: 'warmup' as const, secs: 600, from: .5, to: .75 }, ...Array.from({ length: 5 }, (_, i) => [{ kind: 'work' as const, name: 'Hard', secs: 180, from: 1.02, to: 1.12 }, ...(i < 4 ? [{ kind: 'rest' as const, secs: 240, from: .5 }] : [])]).flat(), { kind: 'cooldown' as const, secs: 360, from: .6, to: .4 }] };
const STEPS: RideStep[] = stepsOf(WORKOUT, { ftp: 250 }, { inside: true }), HARD = STEPS.filter((s) => s.name === 'Hard'); HARD.forEach((s, i) => { s.name = `Hard, ${i + 1} of 5`; });
const MIN = 60e3, AT = 25 * MIN + 18_000, IN = { percent: 100, trainer: 'on' } as NonNullable<RideNow['inside']>, ride = (ms: number, o: Partial<Now> = {}, steps = STEPS): Now => ({ id: 'itm_ride-1785571200000-0123456789ab', sport: 'ride', indoor: true, name: 'Five by three', where: 'phone', state: 'on', ms, moving: ms, metres: 0, climb: 0, spd: null, acc: null, quiet: false, laps: [], lap: { ms, metres: 0 }, step: stepAt(steps, ms), battery: .8, held: 0, hr: 164, pwr: 268, cad: 92, inside: IN, ...o });
/** What they'd have given by then, in the line's own shares. */
const gave = (ms: number, steps = STEPS, all = spanOf(steps, ms)) => Array.from({ length: Math.min(SHARES, Math.floor(all / 5)) }, (_, i, l = Math.min(SHARES, Math.floor(all / 5))) => { const t = (i + .5) * all / l * 1000, s = stepAt(steps, t)?.is.watts; return t > ms ? null : Math.round((s ? (s[0] + s[1]) / 2 : 180) + 7 * Math.sin(i * 1.7)); });
const of = (v: Now, o: Partial<InsideOf> = {}) => insideOf({ v, steps: STEPS, ftp: 250, easier: false, beats: [], line: gave(v.ms), ...o });

test('riding a part of a session: what it is, how long’s left, and their watts against what to aim for', () => {
  const x = of(ride(AT)); assert.deepEqual([x.title, x.tone, x.left, x.main.value, x.main.unit, x.aim], ['Hard, 3 of 5', 'hard', '1:42 to go', '268', 'watts', 'Aim for 255 to 280']); assert.deepEqual(x.figures.map((f) => [f.value, f.unit]), [['164', 'beats'], ['92', 'turns a minute'], ['25:18', 'so far']]);
  assert.equal(x.bits.length, 11); assert.ok(Math.abs(x.bits.reduce((n, b) => n + b.wide, 0) - 1) < .001); assert.deepEqual([...new Set(x.bits.map((b) => b.tone))], ['easy', 'hard', 'rest']); assert.equal(x.at, Math.round(AT / (47 * MIN) * 1e4) / 1e4); assert.equal(x.says, '47 minutes in all, 25 minutes done. Then easy, 4 minutes'); assert.deepEqual([x.turns!.less, x.turns!.more, x.turns!.says], [{ id: 'easier', label: 'Easier' }, { id: 'harder', label: 'Harder' }, '100% of the session']);
  // (steadied, it's that which is shown)
  assert.equal(of(ride(AT), { watts: 261.4 }).main.value, '261');
});
test('− makes what’s asked less from here on, and at either end there’s no more of it', () => {
  const at = (percent: number, o: Partial<InsideOf> = {}) => of(ride(AT, { inside: { ...IN, percent } }), o); assert.deepEqual([at(97).aim, at(97).turns!.says], ['Aim for 247 to 272', '97% of the session']); assert.deepEqual([at(70).turns!.less.off, at(70).turns!.more!.off, at(110).turns!.less.off, at(110).turns!.more!.off], [true, undefined, undefined, true]);
  const ill = at(100, { easier: true }); assert.deepEqual([ill.turns!.more, ill.turns!.less.off], [undefined, undefined], 'nobody who’s ill is offered harder'); assert.deepEqual(between(stepAt(STEPS, 300e3)!, 90), [133, 149], 'a slope as well');
});
test('the bar: the aim in the middle, and where they are stops at its ends', () => {
  const b = barOf(255, 280, 268); assert.ok(Math.abs((b.from + b.to) / 2 - .5) < 1e-3 && b.now! > .5 && b.now! < .51); assert.ok(Math.abs(b.to - b.from - 1 / 4.2) < 1e-3); assert.deepEqual([barOf(255, 280, 40).now, barOf(255, 280, 900).now, barOf(255, 280).now], [0, 1, undefined]); const narrow = barOf(198, 202); assert.ok(Math.abs(narrow.to - narrow.from - .05) < 1e-3, 'never less than forty watts either way');
});
test('with no session, and with one but no numbers, there’s nothing to aim for and nothing to turn', () => {
  const v = ride(12 * MIN, { step: null }), x = insideOf({ v, steps: [], easier: false, beats: [], line: gave(12 * MIN, []) }); assert.deepEqual([x.title, x.left, x.aim, x.bar, x.turns, x.bits, x.at], ['Indoors', undefined, undefined, undefined, undefined, [], 0]); assert.equal(x.main.value, '268'); assert.equal(x.line!.length, 144); assert.ok(x.line!.every((n) => n !== null), 'it fills the width'); assert.equal(x.says, 'Your watts so far');
  const bare = stepsOf(WORKOUT, {}, { inside: true }), y = insideOf({ v: ride(AT, {}, bare), steps: bare, easier: false, beats: [] }); assert.deepEqual([y.title, y.left, y.aim, y.bar, y.turns, y.tone], ['Hard', '1:42 to go', bare[5]!.cue, undefined, undefined, 'hard']); assert.match(y.aim!, /^Zone \d, /); assert.deepEqual(insideBits(bare).map((b) => b.high), insideBits(STEPS).map((b) => b.high), 'and it’s drawn the same');
});
test('a part that’s as they like: − and + stay where they are, and wait', () => {
  const steps: RideStep[] = [STEPS[0]!, { name: 'Sprint', seconds: 60, cue: 'As hard as you like', tone: 'mid', high: .6 }, STEPS[1]!], x = insideOf({ v: ride(630e3, {}, steps), steps, ftp: 250, easier: false, beats: [] }); assert.deepEqual([x.aim, x.bar, x.tone, x.turns!.less.off, x.turns!.more!.off], ['As hard as you like', undefined, 'mid', true, true]);
});
test('with nothing to say their watts, the big one is how long’s left; with only the clock that’s all there is', () => {
  const none = { pwr: undefined, inside: { ...IN, trainer: 'none' as const } }, x = of(ride(AT, none)); assert.deepEqual([x.main.value, x.main.unit, x.left, x.line, x.bar, x.turns, x.aim], ['1:42', 'to go', undefined, undefined, undefined, undefined, 'Aim for 255 to 280 watts']); assert.deepEqual(x.figures.map((f) => f.id), ['hr', 'cad', 'time']);
  const clock = of(ride(AT, { ...none, hr: undefined, cad: undefined })); assert.deepEqual(clock.figures.map((f) => f.id), ['time']); const free = insideOf({ v: ride(AT, { ...none, hr: undefined, cad: undefined, step: null }), steps: [], easier: false, beats: [] }); assert.deepEqual([free.main.value, free.main.unit, free.figures, free.says], ['25:18', 'so far', [], undefined]);
  // (a meter that's been heard, and a trainer that's gone quiet, keep their place while they're found again)
  const lost = of(ride(AT, { ...none, hr: undefined }), { beats: ['pwr', 'hr'] }); assert.deepEqual([lost.main.value, lost.figures[0]!.value, lost.bar!.now], ['–', '–', undefined]); assert.equal(of(ride(AT, { pwr: undefined, inside: { ...IN, trainer: 'away' } })).main.value, '–');
});
test('paused by hand the figures stay; paused because they stopped, it says how to go on', () => {
  const hand = of(ride(AT, { state: 'paused', paused: 72e3 })), legs = of(ride(AT, { state: 'paused', paused: 5e3, pwr: 0, cad: 0, inside: { ...IN, waits: true } })); assert.deepEqual([hand.title, hand.aim, hand.left, hand.figures.length, hand.turns], ['Paused', undefined, '1:42 to go', 3, undefined]); assert.deepEqual([legs.title, legs.aim], ['Paused', 'Pedal to carry on']);
});
test('once the last part’s over it isn’t finished for them', () => { const x = of(ride(47 * MIN + 5000)); assert.deepEqual([x.title, x.aim, x.left, x.at, x.turns, x.bar, x.says], ['Done', 'Ride on or finish', undefined, 1, undefined, undefined, '47 minutes in all, all done.']); });
test('a trainer that can’t hold watts has nothing to turn, and the aim’s still said', () => { const x = of(ride(AT, { inside: { ...IN, trainer: 'cannot' } })); assert.deepEqual([x.turns, x.aim], [undefined, 'Aim for 255 to 280']); });
test('the line’s over the right parts after ten minutes’ pause in the middle', () => {
  const m = machine({ sport: 'ride', indoor: true, started: 0 }); m.mark({ at: 0, is: 'start' }); let wall = 0; const go = (from: number, to: number) => { for (let s = from + 1; s <= to; s++) { wall += 1000; m.take({ ms: wall, pwr: Math.round((stepAt(STEPS, s * 1000)?.is.watts?.[0] ?? 0)) }); } };
  go(0, 700); m.mark({ at: wall, is: 'pause' }); wall += 600e3; m.mark({ at: wall, is: 'resume' }); go(700, 1500); const n = 94, all = 47 * 60, w = m.watts(n, all); assert.equal(w.length, n);
  for (const [i, x] of w.entries()) { const t = (i + .5) * all / n; if (t > 1500) assert.equal(x, null, `${t}`); else { const s = stepAt(STEPS, t * 1000)!, edge = s.left < 16_000 || s.is.seconds * 1000 - s.left < 16_000; if (!edge) assert.equal(x, s.is.watts![0], `${t}`); } } assert.deepEqual(machine({ sport: 'ride', indoor: true, started: 0 }).watts(3, 0), [null, null, null]);
});
test('each part in its colour: a warm-up is easy however it ends, a rest is a rest, and what’s as they like is in the middle', () => {
  assert.deepEqual([toneOf('warmup', .9), toneOf('cooldown', .5), toneOf('rest', .5), toneOf('free', 0), toneOf('steady', .65), toneOf('steady', .85), toneOf('work', .95), toneOf('work', 1.3)], ['easy', 'easy', 'rest', 'mid', 'easy', 'mid', 'hard', 'hard']); assert.ok(STEPS.every((s) => s.high! >= .2 && s.high! <= 1)); assert.equal(Math.max(...STEPS.map((s) => s.high!)), 1);
  assert.ok(stepsOf(WORKOUT, { ftp: 250 }).every((s) => !('tone' in s) && !('high' in s)), 'nothing else’s parts change');
});
test('resting in the app, nothing’s said of a place it never asked for', () => { assert.equal(restsSaid({ sport: 'ride', paused: 9e5, inside: IN }), 'Your ride is all kept. Your sensors and trainer are off, and come back on as you carry on.'); assert.match(restsSaid({ sport: 'ride', paused: 9e5 }), /Location and your sensors are off/); });

/* ---- the trainer ---- */
const TRAINER: TrainerNow = { found: [{ id: 't1', name: 'Kestrel 5', state: 'on', steers: true }, { id: 't2', name: 'Spare', state: 'found', steers: false }], watts: 121, range: [0, 1500] }, NEAR: Near = { bluetooth: 'on', sensors: [{ id: 'a1', name: 'Chest strap', gives: ['hr'], state: 'on', mine: true, now: { hr: 88 } }, { id: 't1', name: 'Kestrel 5', gives: ['pwr'], state: 'found' }] };
test('the trainer’s one of the signs and a row, and one that’s a power meter too is there once', () => {
  assert.deepEqual(trainerSign(TRAINER), [{ id: 'trainer', glyph: 'gauge', text: 'Kestrel 5' }]); const away: TrainerNow = { found: [{ ...TRAINER.found[0]!, state: 'away' }] }; assert.deepEqual([trainerSign(away)[0]!.text, trainerSign(away)[0]!.waits, trainerSign({ found: [TRAINER.found[1]!] })[0]!.press, trainerSign(null), trainerSign({ found: [] })], ['Finding your trainer', true, 'trainer:use:t2', [], []]);
  const rows = trainerRows(TRAINER); assert.deepEqual(rows.map((r) => [r.title, r.value, r.act!.id]), [['Kestrel 5', '121 W', 'trainer:forget:t1'], ['Spare', undefined, 'trainer:use:t2']]); assert.match(trainerRows(away)[0]!.detail!, /Close any other app/); assert.equal(trainerRows({ found: [TRAINER.found[0]!] })[0]!.detail, 'It can’t hold watts, so set it yourself'); assert.deepEqual(trainerRows(TRAINER, '', true).map((r) => [r.id, r.act]), [['trainer:t1', undefined]], 'the ride has it');
  assert.deepEqual(sensorRows(besides(NEAR, TRAINER), { had: new Set() }).sensors.map((s) => s.id), ['a1']); assert.equal(besides(NEAR, null)!.sensors.length, 2);
});

/* ---- what's round it ---- */
test('ill or hurt, a hard one waits, and when it’s got worse everything does', () => {
  const hard = { sport: 'ride' as const, is: { minutes: 47, load: 60, intensity: .85, hard: true } }, easy = { ...hard, is: { ...hard.is, hard: false } }; assert.deepEqual([stopped({ kind: 'ill' } as never, hard), stopped({ kind: 'ill' } as never, easy), stopped({ kind: 'ill', worse: true } as never, easy), stopped({ kind: 'hurt', sports: ['run'] } as never, hard), stopped({ kind: 'holiday' } as never, hard), stopped(null, hard)], [true, false, true, false, false, false]);
});
test('on in Astra from where they’d got to: what’s left of it, with the part they were in cut there', () => {
  const rest = restOf(WORKOUT, AT / 1000, { ftp: 250 })!, secs = rest.steps.reduce((n, s) => n + ('secs' in s ? s.secs ?? 0 : 0), 0); assert.equal(secs, 47 * 60 - AT / 1000); assert.deepEqual([rest.id, rest.steps.length, (rest.steps[0] as { secs: number }).secs], [WORKOUT.id, 6, 102]); const warm = restOf(WORKOUT, 300)!.steps[0] as { secs: number; from: number; to: number }; assert.deepEqual([warm.secs, warm.from, warm.to], [300, .625, .75], 'a slope from half-way up it'); assert.equal(restOf(WORKOUT, 48 * 60), null); assert.equal((restOf({ ...WORKOUT, steps: [{ repeat: 3, steps: [{ kind: 'work', secs: 60, from: 1 }, { kind: 'rest', secs: 60, from: .5 }] }] }, 150)!.steps).length, 4);
});
test('an indoor session begins here where the app has one, in Astra where it hasn’t, and a road ride’s where it was', () => {
  const s = { id: 'itm_s1', day: '2026-06-02', starts: null, sport: 'ride' as const, workout: WORKOUT as never, is: {} as never }; assert.deepEqual(startOf(s, true, true), { label: 'Start', href: '/fitness/record?session=itm_s1&indoor=1' }); assert.deepEqual(startOf(s, true), { label: 'Ride it in Astra', href: '/astra/ride?session=itm_s1' }); assert.deepEqual(startOf({ ...s, workout: { ...WORKOUT, id: 'thr-5x3' } as never }, true, true), { label: 'Start', href: '/fitness/record?session=itm_s1' });
});

/* ---- what the app's own tests draw ---- */
const MORE = { ...sensorRows(besides(NEAR, TRAINER), { had: new Set() }), laps: [], turns: [] }, shown = { ...MORE, sensors: [...trainerRows(TRAINER, '', true), ...MORE.sensors] }, PAUSE = [{ id: 'pause', label: 'Pause', glyph: 'pause', kind: 'go' as const }], GO_ON = [{ id: 'finish', label: 'Finish' }, { id: 'carryOn', label: 'Carry on', glyph: 'play', kind: 'go' as const }], TV = { id: 'tv', label: 'On the TV', glyph: 'tv' };
const page = (v: Now, o: Partial<InsideOf> & Partial<RideShown> = {}): RideShown => { const { note, line = gave(v.ms, [...o.steps ?? STEPS]), beats = [] } = o, steps = [...o.steps ?? STEPS]; return { ...goingOf({ v, steps, ftp: 250, zones: null, beats, state: null, climbs: true }), one: 'ride', inside: insideOf({ v, steps, ftp: 250, easier: false, beats, line }), ...(v.state === 'on' ? { tv: TV } : {}), ...(note ? { note } : {}), more: shown, acts: v.state === 'on' ? PAUSE : GO_ON }; };
const QUIET = { hr: undefined, pwr: undefined, cad: undefined, inside: { percent: 100, trainer: 'none' as const } };
const PAGES: Record<string, RideShown> = {
  on: page(ride(AT)), paused: page(ride(AT, { state: 'paused', paused: 72e3 })), waits: page(ride(AT, { state: 'paused', paused: 5e3, pwr: 0, cad: 0, inside: { ...IN, percent: 97, waits: true } })), free: page(ride(12 * MIN, { step: null }), { steps: [] }),
  clock: page(ride(AT, QUIET), { note: { text: 'Keep this open. With no sensor, your iPhone puts InFlite to sleep when it’s locked.', acts: [{ id: 'got', label: 'OK' }] } }), taken: page(ride(AT, { inside: { ...IN, trainer: 'taken' } }), { note: { text: 'Your trainer’s been let go. Your ride goes on.', acts: [{ id: 'take', label: 'Hold it again' }] } }),
};
test('the made-up pages the app’s own tests draw are what’s said here', () => {
  for (const [name, r] of Object.entries(PAGES)) { const paper: Paper = { at: '/fitness/record', title: 'Five by three', look: 'plain', parts: [{ k: 'ride', id: 'ride', ...r }] }, json = JSON.parse(JSON.stringify(paper)) as Paper; isPaper(json); if (process.env.WRITE) writeFileSync(join(import.meta.dirname, `../../ios/Fixtures/papers/paper-inside-${name}.json`), `${JSON.stringify(json)}\n`); assert.deepEqual(madeUp(`inside-${name}`), json, name); }
});
