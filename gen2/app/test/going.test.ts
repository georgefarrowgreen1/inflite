// "How's my training going?" has an answer, and InFlite gives it by itself (app/src/screens/ask/next/going-answer.ts). Months of made-up training, each asked about
// on a Monday morning, a Friday at noon and a Sunday night. Nobody here is real.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { R, WHEN, WHO, lived, paper, rain, watched } from './going-life.ts'; import { writes } from './going-off-asked.ts'; import type { Minded } from '../src/screens/ask/mind/types.ts';
const { barsOf } = await import('../src/screens/ask/next/going-bars.ts'), { addDays } = await import('../src/parts/words.ts');
const { GOING } = await import('../src/screens/ask/next/going.ts'), { goingAsks } = await import('../src/screens/ask/next/going-answer.ts'), { dropHow } = await import('../src/screens/ask/next/how-keep.ts');
const GOES = 'How’s my training going?', INKS = new Set(['rest', 'base', 'build', 'race', 'taper', 'easier', 1, 2, 3, 4, 5, 6, 7]), sentences = (s: string) => s.split(/(?<=[.!?])\s+/).filter(Boolean);
type Shown = { title?: string; says?: string; how?: { says: string }; picture?: { p: string; items: { part: number; ink: string | number; label?: string; missed?: true }[]; says: string }; blocks: { id: string; b: string; text?: string; items?: { title: string; detail?: string; href?: string }[] }[] };
const shown = (m: Minded, day: string) => paper(m, day).shown as unknown as Shown, rowsOf = (m: Minded) => (m.reply?.blocks ?? []).flatMap((b) => b.b === 'finds' ? b.items : []), said = (m: Minded) => `${m.reply?.title} | ${m.reply?.says}`;
/** What would be wrong with any page of it, whoever asked. */
function held(m: Minded, day: string, who: string): void {
  const r = m.reply!, rows = rowsOf(m), p = shown(m, day), all = [r.title, r.says ?? '', ...rows.flatMap((x) => [x.title, x.detail ?? '']), ...r.blocks.flatMap((b) => b.b === 'words' ? [b.text] : [])].join(' | ');
  assert.equal(m.state, 'made', who); assert.equal(m.change, undefined, `${who}: nothing's put forward`); assert.equal(r.keep, undefined, who);
  assert.ok(r.title.length <= 48, `${who}: ${r.title}`); assert.doesNotMatch(r.title, /\bupdate|summary|overview\b/i, who); assert.equal(sentences(r.says!).length, 1, `${who}: ${r.says}`); assert.match(r.says!, /\.$/, who); if (who !== 'nothing') assert.match(r.says!, /\d/, `${who}: the line has its figure`);
  assert.ok(rows.length <= 4, `${who}: ${rows.length} rows`); assert.equal(new Set(rows.map((x) => x.href)).size, rows.length, `${who}: each leads to its own page`); assert.equal(new Set(rows.map((x) => x.title)).size, rows.length, who); for (const x of rows) { assert.ok(x.href, x.title); assert.ok(!`${r.title} ${r.says}`.includes(x.title), `${who}: “${x.title}” is said above it`); }
  assert.doesNotMatch(all, /\b(?:load|TSB|CTL|form)\b|undefined|NaN|null|Infinity|well done|great|amazing|should have|only managed|poor\b/i, who); assert.doesNotMatch(all, /\b(?:1 sessions|1 rides|1 days|0 min)\b/, who);
  if (m.picture) { const b = m.picture as NonNullable<Shown['picture']>; assert.equal(b.p, 'bars'); assert.ok(b.items.every((i) => i.part > 0 && i.part <= 1 && INKS.has(i.ink)), who); assert.ok(b.items.some((i) => i.label), who); const at = p.blocks.find((x) => x.b === 'words'); assert.equal(at?.text, b.says, `${who}: what the bars are is on the page`); }
}
for (const [when, [day, time]] of Object.entries(WHEN)) test(`each of them, on ${when}: an answer, why, the bars, and what's new`, async () => {
  const titles: Record<string, string> = {}; for (const [who, x] of Object.entries(WHO)) {
    await lived(x, day, time); const pages: string[] = [], on = async (go: () => void) => { R.wipe(); go(); const { m } = await watched(() => R.asks(GOES), day); held(m, day, who); pages.push(JSON.stringify([m.reply, m.picture])); return m; };
    // (the same with a model that'd say something else, one that says nothing, and none at all)
    const m = await on(() => R.model(writes({ title: 'Training update', says: 'Here it is.' } as never, [['read_training', {}], ['weather', { day: 'today' }]] as never))); assert.equal(R.runs.length, 0, `${who}: no model's asked`); await on(() => R.model(() => { throw new Error('nothing came'); })); await on(() => R.model()); assert.equal(new Set(pages).size, 1, `${who}: the same page each time`); titles[who] = m.reply!.title;
  }
  assert.deepEqual(titles, { 'too much': 'You’re fitter, but tired now', 'steady builder': 'You’re fitter than a month ago', 'no plan': 'Steady, much like the month before', 'missed some': 'Your fitness has slipped a little', 'coming back': 'You’re getting going again', 'just begun': 'There isn’t enough yet to say', 'all three': 'Steady, much like the month before', nothing: 'There isn’t enough yet to say' });
});
test('the bars are the four weeks, with this one marked as not over', async () => {
  for (const [when, n] of [['a Friday noon', 4], ['a Sunday night', 4], ['a Monday morning', 5]] as const) { const [day, time] = WHEN[when]; await lived(WHO['too much']!, day, time); R.model(); const m = await R.asks(GOES), p = m.picture as NonNullable<Shown['picture']>; assert.equal(p.items.length, n, when); assert.equal(p.items.at(-1)!.label, 'Now', when); assert.equal(p.items.at(-1)!.ink, 'rest', `${when}: pale`); assert.ok(p.items.slice(0, -1).every((i) => i.ink === 'build' && (!i.label || /^\d{1,2} \w{3}$/.test(i.label))) && p.items[0]!.label, when); assert.match(p.says, /^Each bar is a week’s training\. The tallest is 11 h 33 min/); assert.equal(Math.max(...p.items.map((i) => i.part)), 1); }
});
test('each thing that matters is there once: what was missed and what those share, what’s next, and nothing twice', async () => {
  const [day, time] = WHEN['a Friday noon']; await lived(WHO['missed some']!, day, time); R.model(); const m = await R.asks(GOES), rows = rowsOf(m); assert.match(said(m), /5 of 16 sessions missed/); assert.deepEqual(rows.map((x) => [x.title, x.detail]), [['4 of the 5 you missed were on a Tuesday', '“Choir” was on then each time'], ['Steady ride', 'Monday 4 January, 1 hour']]);
  // (somebody who's tired is told of the easy one that's next, and never of a hard one)
  await lived({ ...WHO['too much']!, ahead: [{ on: 1, minutes: 60, plan: 'Hill reps', hard: true }] }, day, time); R.model(); const t = await R.asks(GOES); assert.equal(t.reply?.title, 'You’re fitter, but tired now'); assert.ok(!rowsOf(t).some((x) => /Hill reps/.test(x.title)), 'nothing hard for somebody who’s tired');
});
test('whether they’re getting fitter is answered yes, no or can’t tell', async () => {
  const [day, time] = WHEN['a Friday noon'], is: Record<string, RegExp> = { 'too much': /^Yes, you’re fitter, but tired now/, 'steady builder': /^Yes, you’re fitter than a month ago/, 'no plan': /^No, you’re about as fit as a month ago/, 'missed some': /^No, your fitness has slipped a little/, /* (three weeks of training after seven of none is too little to tell by, and Fitness has no form for it) */ 'coming back': /^It’s too early to tell/, 'just begun': /^It’s too early to tell/, nothing: /^It’s too early to tell/ };
  for (const [who, r] of Object.entries(is)) { await lived(WHO[who]!, day, time); R.model(); const m = await R.asks('Am I getting fitter?'); assert.match(said(m), r, who); held(m, day, who); }
  // (faster is another thing, and nothing here says)
  await lived(WHO['steady builder']!, day, time); R.model(); const m = await R.asks('Am I getting faster?'); assert.match(said(m), /^InFlite can’t tell if you’re faster \| You’re fitter, though: your fitness is \d+, up from \d+ a month ago\.$/);
});
test('over the days they say, or of the one sport', async () => {
  const [day, time] = WHEN['a Friday noon']; await lived(WHO['all three']!, day, time); R.model(); const ask = async (q: string) => { R.wipe(); const m = await R.asks(q); held(m, day, q); return m; };
  assert.match(said(await ask('How’s my running going?')), /^Steady, much like the month before \| You’ve done 6 hours in the last four weeks, against 6 hours in the four before/); const nov = await ask('How’s my training been since November?'); assert.match(said(nov), /on 1 November/); assert.ok((nov.picture as NonNullable<Shown['picture']>).items.length > 8);
  const week = await ask('How’s my training been going last week?'), p = week.picture as NonNullable<Shown['picture']>; assert.match(said(week), /^It was much like any other \| That’s 5 h 6 min/); assert.deepEqual(p.items.map((i) => i.label), ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']); assert.match(p.says, /^Each bar is a day’s training/);
  const none = await ask('How’s my swimming been this month?'); assert.match(said(none), /^There’s been no swimming yet \| There’s none today, and the last was/); assert.equal(none.picture, undefined);
});
test('only what the sure reader knows for this, and only of themselves', () => {
  for (const q of [GOES, 'Am I getting fitter?', 'How has my training been since November?', 'How’s the riding going?', 'Am I getting better at running?', 'Am I getting stronger on the bike?', 'How’s my training been this week?']) assert.ok(goingAsks(q, []), q);
  for (const q of ['How’s Ben’s training going?', 'How’s her running going?', 'Am I getting better at cooking?', 'Am I getting better from this cold?', 'How’s my training going and what should I do tomorrow?', 'How’s my training going? Move tomorrow’s ride', 'Write Ben a message about how my training’s going', 'Make a plan, and how’s my training going', 'What’s my training this week?', 'Should I ride today?', 'And last month?', 'How’s it going?', /* (how they are comes first) */ 'I’ve a cold. How’s my training going?']) assert.equal(goingAsks(q, []), null, q);
});
test('somebody who isn’t well has nothing put to them, and no session’s spoken of', async () => {
  const [day, time] = WHEN['a Friday noon']; for (const [who, tell] of [['in Fitness', async () => { await R.route('breaks.set', { params: { id: 'brk_0123456789abcdef' }, body: { revision: 0, kind: 'ill', from: day } }); }], ['said just now', async () => { R.model(() => ({ title: 'Rest, then' })); await R.asks('I’ve got a stinking cold'); }]] as const) {
    await lived(WHO['steady builder']!, day, time); await tell(); R.model(); const m = await R.asks(GOES); assert.equal(m.change, undefined, who); assert.equal(m.reply?.title, 'You’re fitter than a month ago', who); assert.ok(!rowsOf(m).some((x) => /Coffee ride|Hill reps/.test(x.title)), `${who}: no session's spoken of`); assert.ok(!JSON.stringify(m.reply).includes('session/'), who); await dropHow();
  }
  // (and said with it, what's next is the rest it always was)
  await lived(WHO['steady builder']!, day, time); R.model(); const m = await R.asks('I’ve got the flu. How’s my training going?'); assert.ok(!rowsOf(m).some((x) => /Coffee ride|Hill reps/.test(x.title))); await dropHow();
});
test('they can go on from it, with what it was made from', async () => {
  const [day, time] = WHEN['a Friday noon']; await lived(WHO['too much']!, day, time); R.model(async ({ look }) => { await look('looking_back', {}); return { title: 'A steady December', says: 'Fewer hours than this week.' }; }); const m = await R.asks(GOES); assert.ok(m.facts!.length > 5); const n = await R.asks('And the month before that?'); assert.equal(R.runs.length, 1, 'that’s for the model'); assert.match(R.runs[0]!.text, /last seven days/); assert.equal(n.reply?.title, 'A steady December');
  // (nothing of how their body is goes on from it: that's what'd be in a message to Ben)
  assert.ok(!m.facts!.some((f) => /\bfitness\b|\btired\b|slept|heart/i.test(f)), m.facts!.join('\n'));
});
test('what InFlite says they might ask next has an answer, whatever there is to think with', async () => {
  const [day, time] = WHEN['a Friday noon'], from = async (who: string, q: string, next: string) => { await lived(WHO[who]!, day, time); R.model(); const a = await R.asks(q); assert.ok(a.reply!.next.includes(next), a.reply!.next.join()); const m = await R.asks(next); held(m, day, next); return m; };
  const last = await from('too much', GOES, 'And last month?'); assert.match(said(last), /^You got fitter \| Your fitness went from \d+ to \d+ over 1 to 31 December\.$/);
  const run = await from('all three', GOES, 'What about just running?'); assert.match((run.picture as NonNullable<Shown['picture']>).says, /^Each bar is a week’s running/); const before = await from('all three', 'How’s my running going?', 'And last month?'); assert.match((before.picture as NonNullable<Shown['picture']>).says, /running/, 'it’s still of running');
});
test('the labels over the bars have room on an iPhone, whose bars are 34 apart at most', () => {
  const wide = (l: string) => l.length * 6.3; for (const each of ['day', 'week', 'month'] as const) for (let n = 2; n <= 26; n++) for (const so of [true, false]) { const at = (i: number) => addDays('2026-01-05', each === 'day' ? i : each === 'week' ? i * 7 : i * 31), b = barsOf({ each, sport: null, today: at(n - 1), spans: Array.from({ length: n }, (_, i) => ({ from: at(i), to: at(i), minutes: 60 + i, times: 1, so: so && i === n - 1 })) } as never)!; const bar = Math.min(34, 345 / n), named = b.items.flatMap((x, i) => x.label ? [{ i, l: x.label }] : []); assert.ok(named.length > 0 && named[0]!.i === 0, `${each} ${n}`); named.slice(1).forEach((x, k) => { const was = named[k]!; assert.ok((x.i - was.i) * bar >= (wide(x.l) + wide(was.l)) / 2, `${each} ${n}: ${was.l}, ${x.l}`); }); }
});
test('a week in the plan is drawn by what was done, and says which is which', async () => {
  const [day, time] = WHEN['a Friday noon']; const { weekOf } = await import('../src/screens/ask/next/going-bars.ts');
  await lived({ ...WHO['missed some']!, ahead: [{ on: 0, minutes: 45, plan: 'Coffee ride' }, { on: 2, minutes: 90, plan: 'Long ride' }] }, day, time); R.model(async ({ look }) => { await look('read_training', {}); return { title: 'Two to go', says: 'One’s done and one was missed.' }; }); const m = await R.asks('What’s my training this week?'), p = m.picture as NonNullable<Shown['picture']>;
  assert.deepEqual(p.items.map((i) => [i.label, i.ink, !!i.missed]), [['Mon', 'rest', false], ['Tue', 'rest', true], ['Wed', 'rest', false], ['Thu', 'build', false], ['Today', 'base', false], ['Sat', 'rest', false], ['Sun', 'rest', false]]); assert.ok(p.items[6]!.part > p.items[5]!.part, 'what’s to come has its length, and a day with nothing is flat');
  assert.match(p.says, /^This week: 1 hour done on 1 day\. Each bar is a day: green is done, blue is for today, pale is still to come and a dotted one was missed\.$/); assert.equal(shown(m, day).blocks.find((b) => b.b === 'words')?.text, p.says); assert.equal(weekOf(day, day, [], new Map()), null);
});
test('rain isn’t there where it’s nothing to do with it, and is where it is', async () => {
  const [day, time] = WHEN['a Friday noon'], ask = async (q: string, looks: unknown[], x: object) => { await lived(WHO['steady builder']!, day, time); R.world.fail['weather.get'] = rain(day); R.model(writes(x as never, looks as never)); return watched(() => R.asks(q), day); }, wet = (s: unknown) => /Rain from/.test(JSON.stringify(s)), all = [['read_training', {}], ['weather', { day: 'today' }]];
  const a = await ask('Why’s my fitness gone up?', all, { title: 'You’ve done more each week', says: 'It’s 32, up from 28.' }); assert.ok(!a.way.some(wet), 'not at the end, and not on the way'); assert.ok(!wet([a.m.reply, a.m.finds]));
  const b = await ask('Should I ride today?', all, { title: 'Yes, after one', says: 'It’s dry from 13:00.' }); assert.ok(wet(shown(b.m, day)), 'it bears on going out'); const c = await ask('What’s on tomorrow?', [['read_day', { day: 'tomorrow' }], ['weather', { day: 'tomorrow' }]], { title: 'One ride tomorrow', says: 'And that’s all there is.' }); assert.ok(wet(shown(c.m, day)), 'it bears on a day');
});
test('off, it’s asked of the model as it was', async () => { GOING.on = false; try { const [day, time] = WHEN['a Friday noon']; await lived(WHO['too much']!, day, time); R.model(() => ({ title: 'Training update', says: 'You’ve done a lot.' })); await R.asks(GOES); assert.ok(R.runs.length > 0); } finally { GOING.on = true; } });
