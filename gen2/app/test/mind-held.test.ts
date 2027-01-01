// Holding a figure to see where it's from (../src/native/mind-held.ts, ../src/screens/ask/next/where-from.ts): what can be held, the rows that lift off the page, the door to it, and that nobody who can't draw it is told of it. Nobody in it is real.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { life } from './facts-off-asked.ts'; import { SAT_HELD, builtSat, change, minded, reply, seen, talking } from './native-mind-made.ts'; import { isMind, isPaper } from './native-good.ts';
import type { MindParts } from '../src/native/parts-mind.ts'; import type { Minded } from '../src/screens/ask/mind/types.ts';
const R = await import('./mind-rig.ts'), { HELD, figOf, heldOn } = await import('../src/native/mind-held.ts'), { mindPaper } = await import('../src/native/mind-paper.ts'), { heldAnswer } = await import('../src/screens/ask/next/page.ts'), { whereFrom } = await import('../src/screens/ask/next/where-from.ts'), { holds } = await import('../src/native/here.ts'), { FACTS } = await import('../src/screens/ask/next/facts-on.ts'), { ofFigure } = await import('../src/screens/ask/next/sort.ts');
const on = (m: Minded) => heldOn(m, m.reply!.title, m.reply!.says, m.built?.day ?? ''), one = (m: Minded, put: string) => { const x = on(m).find((y) => y.put === put); assert.ok(x, `${put} isn’t held: ${m.reply!.title} / ${m.reply!.says}`); return x; }, rows = (x: { rows: { time?: string; title: string; detail?: string; gap?: number; on?: true }[] }) => x.rows.map((r) => [r.time ?? '', r.title, r.detail ?? '', r.gap ?? 0, ...(r.on ? ['on'] : [])]);
/** (somebody's read her letter, and says it's when she's coming; and says nothing else) */
const asked = async (q: string, o = {}) => { await life(); R.world.small = { there: () => ({ there: 'yes' }) } as never; R.model(...Array.from({ length: 6 }, () => () => null) as never[]); return R.asks(q, o); }, paper = (m: Minded, more = {}) => { const x = mindPaper(seen(m, { ...talking(m), holds: true, ...more })); isPaper({ at: '/ask', ...x.paper }); return { ...x, text: JSON.stringify(x.paper), m: x.paper.parts[0] as MindParts }; };
const LONG = 'Ada’s coming on Saturday. Can I still get my long ride in?', EMAIL = '“I’m on the one that gets in at 11:32.”';

test('out by 7:30: the morning it makes, in order, with every minute of it there and the letter at the foot', async () => {
  const x = one(await asked(LONG), '7:30'); assert.equal(x.in, 'title'); assert.equal(x.heard, '7:30. Where it’s from'); assert.equal(x.says, '2 minutes to spare'); assert.deepEqual(x.line, { words: 'Say more about 7:30', less: ['More about 7:30', 'Say more'], about: '7:30' });
  assert.deepEqual(rows(x), [['7:30', 'Out', 'Long ride is 3 hours', 180, 'on'], ['10:30', 'Home', 'Afterwards, allowing 30 minutes', 30], ['11:00', 'Leave', 'Getting there, allowing 30 minutes', 30], ['11:30', 'There', '', 2], ['11:32', 'Ada’s email', EMAIL, 0]]);
  assert.equal(x.open!.label, 'Open Ada’s email'); assert.match(x.open!.href, /^\/mail\//);
});
test('asked in words, it’s the same rows that it has when it’s held', async () => {
  for (const q of [LONG, 'How long until the Whitby trip?', 'When must I leave for the dentist?', 'What’s on Friday?']) { const m = await asked(q), x = on(m)[0]!, a = heldAnswer(m.built!, x.id)!, from = a.blocks.find((b) => b.b === 'rows'); assert.deepEqual(from?.b === 'rows' ? from.items.map((r) => [r.title, r.detail ?? '']) : [], x.rows.length > 1 ? x.rows.map((r) => [r.title, r.detail ?? '']) : [], q); assert.match(JSON.stringify(a.blocks), new RegExp(x.open ? x.open.href.replace(/[/?]/g, '.') : '')); }
});
test('each thing there is to hold, in the words there are', async () => {
  const is = async (q: string, put: string, want: unknown[][], open?: string) => { const x = one(await asked(q), put); assert.deepEqual(rows(x), want, `${q} ${put}`); assert.equal(x.open?.label, open, q); };
  await is('When’s the dentist?', '10:00', [['', 'Dentist at 10:00 on Thursday', 'In your diary', 0, 'on']], 'Open Dentist');
  await is('What’s on Thursday?', 'Dentist', [['', 'Dentist', 'In your diary on Thursday', 0, 'on']], 'Open Dentist');
  await is('Am I free on Friday afternoon?', '12:30', [['9:30', 'Workshop', 'Until 12:30, in your diary', 180], ['12:30', 'Free', '', 0, 'on']], 'Open Workshop');
  await is('When must I leave for the dentist?', '10:00', [['', 'Dentist at 10:00 on Thursday', 'In your diary', 0, 'on']], 'Open Dentist');
  await is('When am I free on Thursday?', '7:00', [['', 'Free from 7:00', 'Where InFlite starts a day', 0, 'on']]);
  await is('How long until the Whitby trip?', '17 days', [['', 'Today', 'Tuesday 12 January', 0], ['', 'Whitby trip', 'Friday 29 January', 0], ['', '17 days until Whitby trip (2 weeks and 3 days)', '', 0, 'on']], 'Open Whitby trip');
  await is('How old is Jo?', '37', [['', 'Jo was born', '3 February 1989', 0], ['', 'Jo is 37', '', 0, 'on']], 'Open their page');
});
test('whatever’s asked, what’s held can be drawn, is in its words, and leads nowhere else', async () => {
  for (const q of [LONG, 'What’s on Thursday?', 'When’s the dentist?', 'Am I free on Friday afternoon?', 'Am I free at ten on Thursday?', 'Am I free on Saturday morning?', 'What’s next?', 'How long until the Whitby trip?', 'How old is Jo?', 'How many days between the dentist and Whitby?', 'When am I seeing Jo?', 'Is there anything on Sunday?', 'What’s on this week?', 'How long is the dentist?', 'Where’s the dentist?', 'What’s on Friday?', 'Whose birthday is next?', 'What’s on tonight?']) { const m = await asked(q), x = paper(m, talking(m, '2027-01-12')); isMind(x.m); assert.ok(x.m.held?.length, q); for (const h of x.m.held!) assert.deepEqual(x.does[figOf(h.id)], { fig: h.id }); assert.doesNotMatch(JSON.stringify(x.m.held), /undefined|NaN|[—!]|Today is today/, q); }
});
test('a figure that isn’t in the words as they’re shown isn’t there, and nor is any that’s another day’s', () => {
  const t = SAT_HELD.reply!.title, s = SAT_HELD.reply!.says, D = '2027-03-18'; assert.deepEqual(heldOn(SAT_HELD, t, s, D).map((x) => [x.put, x.in]), [['7:30', 'title'], ['Ada’s email', 'says'], ['11:32', 'says']]);
  assert.deepEqual(heldOn(SAT_HELD, 'Yes, if you’re out early', s, D).map((x) => x.put), ['Ada’s email', '11:32']); assert.deepEqual(heldOn(SAT_HELD, t, 'Something else at 11:32.', D).map((x) => x.put), ['7:30']); assert.deepEqual(heldOn(SAT_HELD, t, undefined, D).map((x) => x.put), ['7:30']);
  assert.deepEqual(heldOn(SAT_HELD, t, s, '2027-03-19'), []); assert.deepEqual(heldOn({}, t, s, D), []); assert.equal(whereFrom(builtSat(), 'f99'), null);
  // (one that's the same letters as something that comes before it would be found there, and not where it is)
  const p = builtSat(), twice = { ...SAT_HELD, built: { ...p, title: { ...p.title, text: ['At 7:30, or ', { f: 'f13' }] } } }; assert.deepEqual(heldOn(twice, 'At 7:30, or 7:30', undefined, D), []);
});
test('no more than four of them, eight rows, or as many letters as there’s room for', () => {
  const p = builtSat(), long = 'x'.repeat(600), names = Array.from({ length: 12 }, (_, i) => ({ id: `n${i}`, kind: 'item' as const, value: { name: `${i} ${long}` }, put: `Thing ${i}`, says: `Thing ${i}, ${long}`, from: { look: 'read_day', thing: `itm_${i}`, href: `/item/itm_${i}`, quote: long }, use: 1 })), sum = { id: 'c', kind: 'count' as const, value: { n: 12, of: 'things' }, put: 'Twelve things', says: 'Twelve things on Saturday', from: { sum: 'count' as const, of: names.map((x) => x.id) }, use: 1 };
  const built = { ...p, facts: [...names, sum], title: { ...p.title, text: [{ f: 'c' }, ...names.slice(0, 5).flatMap((x) => [', ', { f: x.id }])] } }, title = `Twelve things, ${names.slice(0, 5).map((x) => x.put).join(', ')}`, all = heldOn({ built }, title, undefined, p.day);
  assert.equal(all.length, HELD.figures); assert.ok(all[0]!.rows.length <= HELD.rows); assert.equal(all[0]!.rows.at(-1)!.title, 'Twelve things on Saturday'); assert.equal(all[0]!.rows.at(-2)!.title, 'And 7 more'); for (const r of all.flatMap((x) => x.rows)) { assert.ok(r.title.length <= HELD.title); assert.ok((r.detail?.length ?? 0) <= HELD.detail); } assert.match(all[1]!.rows[0]!.detail!, /^“x+…”$/, 'somebody’s words end as they began');
  isMind(paper(minded({ built, reply: reply({ title }) })).m);
});
test('nothing’s held while it’s looking or writing, once it’s been kept, or where it says who to ring', () => {
  const m = SAT_HELD, r = m.reply!; assert.equal(paper(m).m.held?.length, 3); assert.equal(paper({ ...m, state: 'look', busy: 'Looking' }).m.held, undefined);
  assert.equal(paper({ ...m, state: 'done', undo: async () => {}, after: { title: 'Out at 7:30', says: 'Long ride’s moved.', next: [] } }).m.held, undefined); assert.equal(paper({ ...m, reply: { ...r, blocks: [{ id: 'care-now', b: 'words', text: 'Ring 999 now.' }] } }).m.held, undefined);
});
test('an app that doesn’t say it can is given the very page it had, letter for letter', () => {
  const was = (m: Minded) => { const { built: _, ...rest } = m; return rest as Minded; };
  for (const talk of [true, false]) { const more = talk ? talking(SAT_HELD) : {}, page = (m: Minded, x = {}) => JSON.stringify(mindPaper(seen(m, { ...more, ...x }))); assert.equal(page(SAT_HELD), page(was(SAT_HELD))); assert.ok(!page(SAT_HELD).includes('"held"')); if (talk) { const { held, ...rest } = paper(SAT_HELD).m, { held: none, ...old } = JSON.parse(page(SAT_HELD)).paper.parts[0]; assert.ok(held); assert.equal(none, undefined); assert.deepEqual(rest, old, 'and nothing else of it’s any different'); } }
  const hello = (globalThis as unknown as { pretend: { native: { hello: { value: unknown } } } }).pretend.native.hello, had = hello.value, says = (can: object) => { hello.value = { can }; return holds(); }; try { assert.equal(says({ mind: true, native: 11, talk: true }), false); assert.equal(says({ mind: true, native: 11, held: true }), false, 'it has no line to say it in'); assert.equal(says({ mind: true, native: 11, talk: true, held: true }), true); } finally { hello.value = had; }
});
test('with facts off there’s nothing to hold', async () => { FACTS.on = false; try { const m = await asked(LONG); assert.equal(m.built, undefined); assert.equal(paper(m, talking(m, '2027-01-12')).m.held, undefined); } finally { FACTS.on = true; } });
test('what’s said of it while it’s held is about it, and anything else is the question it always was', async () => {
  const m = await asked(LONG), fig = m.built!.title.of.at(-1)!, n = R.runs.length; await R.D.press({ fig }, m, 'Where’s that from?'); const got = R.last(); assert.equal(got.reply!.title, 'Out by 7:30'); assert.equal(R.runs.length, n); await R.D.press({ fig }, m, ''); assert.equal(R.last().id, got.id, 'nothing said is nothing asked');
  const k = await asked(LONG); await R.D.press({ fig }, k, 'What’s on Thursday?'); assert.match(R.last().reply!.title, /^Thursday/); assert.ok(R.M.minded.peek().some((x) => x.change), 'and what waited is still there');
});
test('only the asking is about the figure: another day, or anything that’s looked up, is a question of its own', () => {
  const f = builtSat().facts.at(-1)!, c = { today: '2027-01-12', now: Date.parse('2027-01-12T09:00:00Z'), zone: 'Europe/London' } as Parameters<typeof ofFigure>[2];
  for (const q of ['Why?', 'Where’s that from?', 'Where’s this from?', 'How come?', 'Why 7:30?', 'Why’s that?', 'Why out by 7:30?', 'Says who?']) assert.equal(ofFigure(q, f, c), true, q);
  for (const q of ['What’s on Thursday?', 'And if it rains?', 'What about Friday?', 'What’s on tonight?', 'Is it cold?', 'And tomorrow?', 'Will it be dark by then?', 'What’s next?', 'Am I free tonight?', 'Will it be wet?']) assert.equal(ofFigure(q, f, c), false, q); assert.equal(ofFigure('Why?', undefined, c), false);
});
test('what it’s about can still be kept from the page it’s held on', () => { const x = paper({ ...SAT_HELD, change: change({}) }); assert.ok(x.m.held && x.m.pill.keep && x.does.keep === 'keep'); });
