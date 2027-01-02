// A session as the app draws it from 14 on (../src/native/deep-session.ts): its shape, what it comes to, why it's there, and everything that can be done with it. Written with WRITE=1. Nobody in them is real.
import assert from 'node:assert/strict'; import { test } from 'node:test';
import type { Session, Workout } from '@inflite/contract';
import { TODAY, at, fitness, on, session, tomorrow, workout, yesterday } from './fit-answers.ts'; import { fixture, renamed } from './native-fit-made.ts'; import { isPaper } from './native-good.ts'; import { isDeep } from './native-deep-good.ts';
import { sessionPaper, goneSession, type Shown } from '../src/native/deep-session.ts'; import { lost } from '../src/native/page-bits.ts'; import type { Part, Paper } from '../src/native/paper.ts'; import type { Deep, DeepFacts, DeepSay, DeepSplit } from '../src/native/parts-deep.ts';

const AT = '/fitness/session/ses_today', NOW = Date.parse(at(TODAY, '09:00')), MENU = ['Move', 'Shorter', 'Easier', 'Another workout', 'Rest today', 'I did this without recording it', 'Ask someone along', 'Change your numbers'].map((label, i) => ({ label, ...(i === 7 ? { href: '/fitness/numbers' } : {}) }));
const made = (o: Partial<Shown> = {}) => sessionPaper({ s: session, numbers: fitness.numbers, known: true, best: null, today: TODAY, now: NOW, zone: 'UTC', waits: false, menu: MENU, start: { label: 'Start', href: '/fitness/record?session=ses_today' }, send: 'Send to your Garmin', after: false, older: false, route: null, notes: [], ...o });
const page = (o: Partial<Shown> = {}, where = AT): Paper => { const p = { at: where, ...made(o).paper }; isPaper(p); isDeep(p); return p; }, part = <T,>(p: Paper, id: string) => p.parts.find((x) => x.id === id) as unknown as T;
const with_ = (o: Partial<Session>): Session => ({ ...session, ...o }), fours: Workout = { ...workout, id: 'vo2-5x4', kind: 'vo2', name: 'Five by four', about: 'Short and very hard, with as long to get over each.', steps: [{ kind: 'warmup', secs: 900, from: .5, to: .75 }, { repeat: 5, steps: [{ kind: 'work', secs: 240, from: 1.1 }, { kind: 'rest', secs: 180, from: .5 }] }, { kind: 'cooldown', secs: 600, from: .6, to: .4 }] };
const strong: Workout = { id: 'strength-heavy', sport: 'strength', kind: 'strength', name: 'Heavy strength', about: 'Heavy, few, and never to failure.', steps: [{ kind: 'work', secs: 300, from: 0, name: 'Squats', note: 'Three sets of five.' }, { kind: 'work', secs: 300, from: 0, name: 'Step-ups' }] } as Workout;

test('its own shape, every part of it there to be landed on, opening at the first hard one', () => {
  const p = page({ s: with_({ workout: fours }) }), d = part<Deep>(p, 'shape'); assert.equal(p.title, 'Five by four'); assert.equal(d.mark, 'blocks'); assert.equal(d.stops.length, 12); assert.equal(d.big, true);
  const first = d.stops.find((s) => s.id === d.rest)!; assert.equal(first.top, 'First of five'); assert.deepEqual(first.figs, ['275 W']); assert.equal(first.beside, '4 min'); assert.deepEqual(first.left, ['4 min left', '3 min left', '2 min left', '1 min left']); assert.equal(first.title, undefined, 'the page’s own words are said at rest');
  assert.deepEqual([d.title, d.text], ['Why', session.why]); const bare = part<Deep>(page({ s: with_({ workout: fours, why: undefined } as Partial<Session>) }), 'shape'); assert.deepEqual([bare.title, bare.text], ['Five times 4 minutes, hard', fours.about]); assert.equal(p.says, 'Today, 12:30, 1 h 8'); const second = d.stops[3]!; assert.equal(second.top, 'Second of five'); assert.match(second.said, /^Second of five, 4 minutes at 275 W/); assert.equal(d.stops[2]!.ink, .03); assert.ok(first.ink! > .8);
  // (it goes to the end, and no part's over another)
  const last = d.stops.at(-1)!; assert.ok(last.at + last.wide! <= 1 && last.at + last.wide! > .99); assert.deepEqual(d.stops[0]!.figs, ['125 to 188 W']); assert.ok(d.stops[0]!.values[1]! > d.stops[0]!.values[0]!); assert.equal(d.scale.unit, 'watts');
});
test('an easy hour doesn’t stand as high as a hard one, and says so', () => {
  const e = part<Deep>(page({ s: { ...tomorrow, day: TODAY, why: undefined } as unknown as Session }), 'shape'); assert.ok(e.stops[0]!.values[0]! < .6); assert.equal(e.title, 'Easy, all the way'); assert.equal(e.stops.length, 1); assert.equal(e.stops[0]!.top, undefined);
});
test('without the number it goes by it’s in shares of it, and says where that’s put', () => {
  const p = page({ numbers: {} }); assert.deepEqual(part<Deep>(p, 'shape').stops[1]!.figs, ['88 to 92%']); assert.match(JSON.stringify(part(p, 'lacks')), /shares of what you could hold for an hour.*\/fitness\/numbers/); assert.equal(part<Deep>(p, 'shape').scale.unit, '%'); assert.equal(part(page(), 'lacks'), undefined);
  // (nor is it said before it's known whether they have one)
  assert.equal(part(page({ numbers: undefined, known: false }), 'lacks'), undefined);
});
test('what it comes to, by the web’s own sums', () => {
  const f = part<Deep>(page(), 'shape').facts!; assert.deepEqual(f.map((x) => [x.value, x.label]), [['36 min', 'Hard'], ['32 min', 'Easy'], ['72', 'Load'], ['0.80', 'Intensity'], ['745 kJ', 'Work']]); assert.equal(f[1]!.said, '32 minutes easy'); assert.equal(part(page(), 'facts'), undefined);
  const z = part<DeepSplit>(page(), 'zones'); assert.ok(Math.abs(z.items.reduce((n, x) => n + x.part, 0) - 1) < .01); assert.ok(z.items.every((x) => /min|h/.test(x.value)));
});
test('the best time for it, and putting it there, only where it isn’t there already', () => {
  const best = { from: at(TODAY, '17:30'), say: 'Dry, 9°, and light until 19:10' } as Shown['best'], p = page({ best }), m = made({ best }); assert.match(JSON.stringify(part(p, 'best')), /Best at 17:30.*Dry, 9°.*Put it at 17:30/); assert.deepEqual(m.does.put, { put: '17:30' });
  assert.equal(made({ best, s: with_({ starts: at(TODAY, '17:30') }) }).does.put, undefined); assert.doesNotMatch(JSON.stringify(part(page({ best, now: Date.parse(at(TODAY, '18:00')) }), 'best')), /Best at/);
});
test('one that was made easier says why still, and so does one that’s far off', () => {
  const eased = { was: 'Threshold, 3 by 10', say: 'Threshold is an easy hour today: you slept badly.' }; assert.equal(part<DeepSay>(page({ s: with_({ eased }) }), 'eased').text, eased.say); assert.match(page({ s: with_({ day: on(9), light: true } as Partial<Session>) }).says!, /Your plan may still change it/);
});
test('what can be done, all of it, and one thing that stands out', () => {
  const m = made(), p = page(), foot = part<Extract<Part, { k: 'acts' }>>(p, 'do'); assert.equal(foot.acts[1]!.glyph, 'play'); assert.deepEqual(foot.acts.map((a) => [a.id, a.kind]), [['send', undefined], ['start', 'go']]); assert.equal(foot.acts[1]!.href, '/fitness/record?session=ses_today'); assert.deepEqual(p.acts![0]!.acts!.map((a) => a.label), MENU.map((x) => x.label)); assert.deepEqual(m.does['more:0'], { menu: 0 }); assert.equal(m.does['more:7'], undefined); assert.equal(m.does.send, 'send');
  const done = page({ s: with_({ state: 'done', activity: 'itm_loop' }), menu: [], start: null, send: null }); assert.match(done.says!, /Done\./); assert.equal(part<Extract<Part, { k: 'acts' }>>(done, 'do').acts[0]!.href, '/fitness/activities/itm_loop'); assert.equal(done.acts, undefined);
  assert.match(page({ s: with_({ day: on(-1), state: 'planned' }), start: null, send: null }).says!, /Not done\./); assert.match(page({ s: with_({ state: 'reduced' }), start: null, send: null }).says!, /cut short/); assert.match(page({ s: with_({ state: 'skipped' }), start: null, send: null }).says!, /Skipped/); assert.match(page({ waits: true }).says!, /Waiting for a connection/);
});
test('a strength session has no shape, and has all it asks', () => {
  const heavy = page({ s: with_({ sport: 'strength', workout: strong, is: { minutes: 20, load: 23, intensity: .9, hard: true } }), send: null }); assert.deepEqual(part<DeepFacts>(heavy, 'facts').items.map((x) => [x.value, x.label]), [['23', 'Load']], 'as the web has it: how hard is only said of what’s ridden or run');
  const p = page({ s: with_({ sport: 'strength', workout: strong, is: { minutes: 20, load: 0, intensity: 0, hard: true } }), send: null }); assert.equal(part(p, 'shape'), undefined); assert.equal(part(p, 'zones'), undefined); assert.match(JSON.stringify(part(p, 'steps')), /Squats.*Three sets of five/); assert.ok(part<DeepSay>(p, 'why').text!.includes(session.why!));
});
test('a route for it: what it has, one that’s gone, and how to give it one', () => {
  const had = page({ route: { title: 'River loop', says: '42 km, 310 m climbing', line: '_p~iF~ps|U_ulLnnqC_mqNvxq`@', href: '/fitness/routes/itm_river', may: true, gone: false } }); assert.match(JSON.stringify(had.parts.filter((x) => x.id.startsWith('route'))), /River loop.*Plan another.*Use a different one/); assert.match(JSON.stringify(page({ route: { title: null, says: '', href: null, may: true, gone: true } })), /isn’t here any more/); assert.match(JSON.stringify(page({ route: { title: null, says: '', href: null, may: true, gone: false } })), /Plan a route for it.*Use one you have/);
});
test('eating, what goes well after it, and the older Astra', () => {
  const long = with_({ workout: { ...workout, steps: [{ kind: 'steady', secs: 9000, from: .7 }] }, is: { minutes: 150, load: 120, intensity: .7, hard: false } }); assert.ok(part(page({ s: long }), 'food')); assert.match(JSON.stringify(part(page({ after: true }), 'after')), /strength-heavy/); assert.match(JSON.stringify(part(page({ older: true }), 'older')), /Astra still uses your older plan/);
});
test('nothing’s left of one that’s over: it’s how long it was for', () => {
  const was = (o: Partial<Session>) => part<Deep>(page({ s: with_({ workout: fours, ...o }), menu: [], start: null, send: null }), 'shape').stops, done = was({ state: 'done', activity: 'itm_loop' }); assert.ok(done.every((s) => s.left === undefined)); assert.equal(done[1]!.beside, 'for 4 min');
  for (const o of [{ state: 'reduced' }, { state: 'skipped' }, { state: 'missed' }, { state: 'planned', day: on(-1) }] as Partial<Session>[]) { const s = was(o); assert.ok(s.every((x) => x.left === undefined), `${o.state}`); assert.equal(s[1]!.beside, '4 min'); }
  assert.equal(was({})[1]!.left!.length, 4);
});
test('the made-up ones the app draws', () => {
  const best = { from: at(TODAY, '17:30'), say: 'Dry, 9°, and light until 19:10' } as Shown['best'];
  fixture('deep-session', page({ s: with_({ workout: fours, is: { minutes: 60, load: 76, intensity: .87, hard: true } }), best }));
  fixture('deep-session-first', page({ s: { ...tomorrow, day: TODAY }, numbers: {}, menu: MENU.slice(0, 5) }));
  fixture('deep-session-done', renamed(page({ s: { ...yesterday }, menu: [], start: null, send: null }, '/fitness/session/ses_done')));
  fixture('deep-session-strength', page({ s: with_({ sport: 'strength', workout: strong, is: { minutes: 20, load: 23, intensity: 0, hard: true } }), send: null }));
  fixture('deep-session-none', { at: AT, ...goneSession() }); fixture('deep-session-late', { at: AT, ...lost('This session', { code: 'busy', message: 'InFlite took too long to answer.' }, true, { up: { href: '/fitness/plan', label: 'Your plan' } }) });
  fixture('deep-session-long', page({ s: with_({ workout: { ...fours, name: 'Five by four minutes as hard as can be held, round the head of the lake', steps: [{ kind: 'warmup', secs: 900, from: .5, to: .75 }, { repeat: 20, steps: [{ kind: 'work', secs: 240, from: 1.3 }, { kind: 'rest', secs: 180, from: .5 }] }] }, why: `${session.why} `.repeat(4).trim(), is: { minutes: 155, load: 244, intensity: .97, hard: true } }), best, after: true, older: true, route: { title: 'Round the head of the lake and home by the old railway', says: '142 km, 2,310 m climbing', line: '_p~iF~ps|U_ulLnnqC_mqNvxq`@', href: '/fitness/routes/itm_river', may: true, gone: false } }));
});
