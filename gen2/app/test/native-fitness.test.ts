// Fitness and Season as the app has them (../src/native/fitness-paper.ts, season-paper.ts): the web's one answer, sums and words, and what each press does.
import assert from 'node:assert/strict'; import { test } from 'node:test'; import type { Fitness, Season, SeasonRace } from '@inflite/contract';
import { TODAY, answers, at, brief, fitness, on, season, session } from './fit-answers.ts';
import { linesOf, trainers } from '../src/screens/fitness/week.ts'; import { fitnessPaper, type Asked } from '../src/native/fitness-paper.ts'; import { climbOf, seasonPaper, type Asked as Year } from '../src/native/season-paper.ts'; import type { Part, Row, Scene } from '../src/native/paper.ts';
const ZONE = 'UTC', NOW = Date.parse(at(TODAY, '09:00')), week = linesOf(answers['fitness.week'], ZONE, TODAY), scene = { view: 'ridge' } as Scene;
const with_ = (today: Partial<Fitness['today']>, o: Partial<Fitness> = {}): Fitness => ({ ...fitness, ...o, today: { ...fitness.today, ...today } });
const paper = (o: Partial<Asked> = {}) => fitnessPaper({ f: fitness, fresh: true, today: TODAY, now: NOW, zone: ZONE, online: true, astra: false, week, ahead: [], weekLost: false, done: [], after: null, kept: false, form: [], sources: null, stopped: [], coming: null, sendSaid: null, waits: false, telling: null, later: false, busy: false, owner: false, guest: false, notes: [], scene, ...o });
const part = (p: { parts: Part[] }, id: string) => p.parts.find((x) => x.id === id), rows = (p: { parts: Part[] }, id: string): Row[] => { const x = part(p, id); return x?.k === 'list' ? x.rows : []; }, buttons = (p: { parts: Part[] }, id: string) => { const x = part(p, id); return x?.k === 'acts' ? x.acts : []; };
const whole = ({ paper: p, does }: { paper: { parts: Part[] }; does: Record<string, unknown> }) => { const ids = p.parts.map((x) => x.id); assert.equal(new Set(ids).size, ids.length, ids.join()); let go = 0; for (const x of p.parts) for (const a of x.k === 'acts' ? x.acts : x.k === 'list' ? [...x.rows.flatMap((r) => r.acts ?? []), ...x.end ? [x.end] : []] : []) { assert.ok(a.href || does[a.id], a.id); if (a.kind === 'go') go++; } assert.ok(go <= 1); };

test('there’s one answer for today, with what it is and what can be done about it', () => {
  const got = paper(), { paper: p, does } = got; whole(got); assert.equal(p.title, 'Go hard'); assert.equal(p.says, 'You slept as you usually do, and yesterday was easy.'); assert.deepEqual(rows(p, 'what').map((r) => [r.title, r.href, r.detail]), [['Three by twelve, 1 h 8 at 12:30', '/fitness/session/ses_today', 'Dry until three, with a light wind.']]);
  assert.deepEqual(buttons(p, 'today').map((b) => [b.label, b.href, b.kind]), [['Start', '/fitness/record?session=ses_today', 'go'], ['Change', undefined, undefined], ['Put it at 12:00', undefined, undefined]]); assert.deepEqual((does.move as { move: { to: string } }).move.to, '12:00'); assert.equal(p.look, 'full');
  const inside = paper({ astra: true, f: with_({ session: { ...session, workout: { ...session.workout, id: 'tempo-in' } } }) }).paper; assert.equal(buttons(inside, 'today')[0]!.label, 'Ride it in Astra'); assert.deepEqual(rows(p, 'why').map((r) => r.title), ['Sleep', 'Resting heart rate', 'Your last week']);
});
test('one that’s been made easier can be put back, and it says where the hard one went', () => {
  const s = { ...session, eased: { was: 'Three by twelve', say: 'You slept badly' }, is: { ...session.is, hard: false } }, got = paper({ f: with_({ session: s }), ahead: [{ ...session, id: 'ses_later', day: on(2) }] }); whole(got); assert.equal(got.paper.title, 'Go easy'); assert.deepEqual(got.does.hard, { back: 'ses_today' }); assert.match(rows(got.paper, 'moves')[0]!.title, /^Three by twelve moves to /);
});
test('done, it’s the ride and what it did, and how it felt is a press', () => {
  const did = { ...brief, id: 'itm_now', day: TODAY, starts: at(TODAY, '08:00') }, f = with_({ session: { ...session, state: 'done', activity: did.id }, done: [did.id] }), after = { ...answers['fitness.after'] }, got = paper({ f, done: [did], after }); whole(got); assert.deepEqual((got.does.felt as object), { felt: 'itm_now' }); const felt = part(got.paper, 'felt') as Extract<Part, { k: 'choose' }>; assert.equal(felt.on, '4');
  assert.match(`${got.paper.title} ${got.paper.says ?? ''}`, /Three by twelve, done/); assert.ok(!part(paper({ f, done: [did], after, online: false }).paper, 'felt') || part(paper({ f, done: [did], after, online: false }).paper, 'felt')!.k === 'say');
});
test('ill, it’s rest, and there’s a way to say it’s over', () => {
  const off = { id: 'brk_1', revision: 1, kind: 'ill' as const, from: on(-2), asks: TODAY }, got = paper({ f: with_({ session: null, off }) }); whole(got); assert.equal(got.paper.title, 'Rest'); assert.deepEqual(rows(got.paper, 'off')[0]!.acts!.map((x) => x.label), ['I’m better', 'Still ill', 'It’s got worse']); assert.deepEqual(got.does.over, { over: off }); assert.equal(got.does.worse, 'ill');
  assert.ok(rows(paper({ f: with_({ session: null, off }), online: false }).paper, 'off')[0]!.acts!.every((x) => x.off));
});
test('they’re asked how they are, a thing at a time, and it’s saved once all three are said', () => {
  const f = with_({ check: null, night: null }), a = paper({ f }); whole(a); assert.equal((part(a.paper, 'sleep') as { on: string }).on, ''); assert.equal(buttons(a.paper, 'told')[0]!.off, true); const b = paper({ f, telling: { sleep: 2, legs: 1, mood: 0 } }).paper; assert.equal((part(b, 'legs') as { on: string }).on, '1'); assert.equal(buttons(b, 'told')[0]!.off, undefined); assert.equal(part(paper({ f, later: true }).paper, 'sleep'), undefined);
});
test('the week is bars, and form is there once there’s enough to go by', () => {
  const { paper: p } = paper({ form: [40, 41, 41].map((fitness, i) => ({ day: on(i - 2), load: 1, fitness, fatigue: 40, form: 0 })) }), w = part(p, 'week') as Extract<Part, { k: 'bars' }>; assert.equal(w.rows.length, 7); assert.ok(w.rows.every((r) => r.part >= 0 && r.part <= 1)); assert.deepEqual((part(p, 'fit') as { points: number[] }).points, [40, 41, 41]); assert.equal(rows(paper({ f: with_({}, { form: null }) }).paper, 'form')[0]!.title, 'Not enough to go on yet');
  assert.deepEqual([rows(p, 'race')[0]!.href, rows(paper({ owner: true }).paper, 'race')[0]!.href], [undefined, '/fitness/races/rac_etape']);
});
test('somebody with nothing here yet is shown the ways to begin', () => {
  const f = with_({ session: null, check: null, night: null }, { count: 0, next: null, race: null, settings: { ...fitness.settings, plan: { is: 'none' } } as Fitness['settings'] }), got = paper({ f, week: [], sources: trainers([]) }); whole(got); assert.equal(got.paper.title, 'Your training, in one place'); assert.equal(rows(got.paper, 'begin').length, 3);
});

const race = (o: Partial<SeasonRace>): SeasonRace => ({ ...season.races[0]!, ...o }), yr = (o: Partial<Season>): Season => ({ ...season, ...o }), year = (o: Partial<Year> = {}) => seasonPaper({ s: season, trying: null, tried: null, week, weekLost: false, race: null, today: TODAY, online: true, busy: false, owner: false, notes: [], scene, ...o });
test('the season’s a way up to the race, and how far they are is how long they’ve been at it', () => {
  const got = year(), { paper: p } = got; whole(got); assert.deepEqual([p.title, p.says], [season.title, season.say]); const c = p.scene!.climb!; assert.ok(c.done > 0 && c.done < 1); assert.equal(c.reach, 1); assert.equal(part(p, 'peaks')!.k, 'peaks'); assert.equal((part(p, 'if') as { on: string }).on, 'plan'); assert.ok(rows(p, 'coming').length > 0); assert.equal((part(p, 'figures') as { items: unknown[] }).items.length, 2);
  assert.ok(climbOf(yr({ races: [race({ wants: 'time' })] }))!.reach < 1); assert.equal(climbOf(yr({ races: [] })), undefined);
});
test('what if: they’d get less far, by what it costs them, and it’s theirs to make so', () => {
  const r = season.races[0]!, less = yr({ races: [race({ fitness: r.fitness - 5 })] }), got = year({ trying: 'off', tried: { season: less, says: ['You’d lose a little.'] } }); whole(got); const c = got.paper.scene!.climb!; assert.ok(c.reach < 1 && c.reach >= c.done); assert.match(rows(got.paper, 'then')[0]!.title, /^It costs you/); assert.equal(got.does.real, 'real'); assert.ok((part(got.paper, 'then:is') as Extract<Part, { k: 'figures' }>).items[0]!.detail!.startsWith('Not '));
  assert.equal((part(year({ trying: 'ill' }).paper, 'then') as { text: string }).text, 'Working it out.'); assert.equal(year({ trying: 'ill', tried: { season: less, says: [] } }).does.real, undefined, 'nobody makes it so that they’re ill'); assert.equal(year({ s: yr({ races: [], breaks: [] }) }).paper.parts.some((x) => x.id === 'peaks' || x.id === 'if'), false);
});
