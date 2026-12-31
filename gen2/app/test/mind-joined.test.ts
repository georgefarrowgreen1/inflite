// Where the parts of Ask's mind meet: look-ups that put things forward at once, one that comes back too late, what's read and never kept
// on the device, and InFlite saying nothing by itself while Ask's being tried. ./ask-world.ts is the life it's asked about, and it's made up.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { figuresIn } from '../src/screens/ask/mind/check.ts';
import { offerFirst, setFirst } from '../src/screens/ask/mind/first.ts';
import { LOOKING, longFor, lookTokens } from '../src/screens/ask/mind/brain.ts';
import { choose, everyLook, likely, type Group } from '../src/screens/ask/mind/looks.ts';
import { mind, minded, type Tried } from '../src/screens/ask/mind/mind.ts';
import { readerOver } from '../src/screens/ask/mind/reading.ts';
import { trying } from '../src/screens/ask/mind/store.ts';
import type { Args, Brain, Read, Run } from '../src/screens/ask/mind/types.ts';
import { records } from './ask-world.ts';

const read = (async (name: string) => { throw new Error(`nobody reads ${name}`); }) as unknown as Read;
/** A model that does this, and then the same again if it's asked twice. */
const doing = (go: (o: Run) => Promise<unknown>): Brain & { runs: Run[] } => { const runs: Run[] = []; return { size: 'large', room: 8192, name: 'stand-in', runs, async run(o) { runs.push(o); const json = await go(o); return { text: JSON.stringify(json), json }; } }; };
const use = async (o: Run, name: string, a: Args) => { const l = o.looks!.find((x) => x.name === name); assert.ok(l, `it has no ${name}`); return l.run(a, o.ctx!); };
const tried = (brain: Brain, o: Partial<Tried> = {}): Tried => ({ r: records(), brain, read, known: [], ...o });
beforeEach(() => { minded.value = []; trying.value = false; });

test('two changes looked for at once are both there to be kept', async () => {
  const b = doing(async (o) => { await Promise.all([use(o, 'move_thing', { what: 'Long ride', to: 'Saturday 07:20' }), use(o, 'remove_thing', { what: 'Dentist' })]); return { title: 'Both are ready' }; });
  const m = await mind('Move my long ride to Saturday at 07:20 and cancel the dentist', { on: '/', trial: tried(b) }); const steps = JSON.stringify(m.change!.steps); assert.equal(m.change!.steps.length, 2, steps); assert.match(steps, /T07:20/);
});
test('what comes back too late is never put forward', async (t) => {
  let late: ((x: unknown) => void) | undefined, said = ''; const slow = ((name: string) => { assert.equal(name, 'mail.access'); return new Promise((ok) => { late = ok; }); }) as unknown as Read;
  const b = doing(async (o) => { const f = use(o, 'write_message', { to: ['Ada'], say: 'I’ll be late' }); for (let i = 0; i < 50 && !late; i++) await new Promise((ok) => setImmediate(ok)); assert.ok(late, 'it’s being looked up'); /* (what has something written waits for the writing) */ assert.ok(longFor('write_message') > LOOKING); t.mock.timers.tick(longFor('write_message')); said = (await f).text; late({ on: true }); for (let i = 0; i < 50; i++) await new Promise((ok) => setImmediate(ok)); return { title: 'I couldn’t write that just now' }; });
  t.mock.timers.enable({ apis: ['setTimeout'] }); const m = await mind('Email Ada that I’ll be late', { on: '/', trial: tried(b, { read: slow }) }); assert.match(said, /couldn’t be looked up/); assert.equal(m.change, undefined); assert.equal(m.reply!.keep, undefined);
});
test('what’s only tried is asked for each time, with a way to stop it, and never kept on the device', async () => {
  const log: string[] = [], stop = new AbortController(), d = { answer: async (n: string) => { log.push(`kept ${n}`); return { data: n }; }, call: async (n: string, a: { signal?: AbortSignal }) => { assert.equal(a.signal, stop.signal); log.push(`asked ${n}`); return n; } } as unknown as Parameters<typeof readerOver>[0], r = readerOver(d, stop.signal) as unknown as (n: string, a: object) => Promise<unknown>;
  for (const n of ['season.try', 'plan.preview', 'routes.find', 'fitness.streams', 'chat.sync', 'mail.access']) assert.equal(await r(n, {}), n); assert.deepEqual(log, ['asked season.try', 'asked plan.preview', 'asked routes.find', 'asked fitness.streams', 'asked chat.sync', 'kept mail.access']);
  stop.abort(); await assert.rejects(r('mail.access', {})); assert.equal(log.length, 6);
});
test('InFlite says nothing by itself while Ask’s being tried', async () => {
  setFirst(true); trying.value = true; const b = doing(async () => ({ title: 'The water bill’s due', says: 'It’s due soon.' })); assert.equal(await offerFirst(records(), { brain: b, read }), null); assert.equal(b.runs.length, 0); assert.equal(minded.value.length, 0);
});
test('a day after a time is that day', () => {
  const its = figuresIn('Tuesday 22 December at 10:00 and Wednesday 23 December at 11:00'); assert.deepEqual(its.figs.filter((x) => x.is === 'time').length, 2); assert.equal(its.days.length, 2); assert.ok(!JSON.stringify(its.days).includes('-12-00'), JSON.stringify(its.days));
});
test('what’s plainly asked for is among what it’s given, however little room there is', async () => {
  const all = await everyLook(); for (const [asked, name] of [['Make me a hill session for the day after tomorrow', 'make_session'], ['Give me an hour of threshold on the trainer', 'make_session'], ['Make me a plan for the Fell Hundred', 'make_plan'], ['My knee hurts', 'life_in_the_way'], ['I’m away in Whitby from next week', 'life_in_the_way'], ['I’ve got a cold', 'life_in_the_way'], ['That ride felt awful', 'after_ride'], ['How’s my training been going?', 'looking_back'], ['Swap today’s ride with tomorrow’s and tell Ada', 'swap_days'], ['Swap today’s ride with tomorrow’s and tell Ada', 'write_message'], ['Write me a note about the boiler', 'write_note'], ['Plan my week', 'plan_week'], ['What should I pack for Whitby?', 'pack_for']] as const)
    for (const room of [900, 2457]) { const { looks } = choose(likely({ asked, on: '/', before: [] }).groups, all, room, { asked }); assert.ok(looks.some((l) => l.name === name), `${room} ${asked}: ${looks.map((l) => l.name).join(' ')}`); assert.ok(looks.reduce((n, l) => n + lookTokens(l), 0) < room); }
  for (const asked of ['It’s cold out, do I need a coat?', 'Move the dentist to Friday', 'Is there anything on tonight?']) assert.notEqual(likely({ asked, on: '/', before: [] }).groups[0], 'training', asked);
});
test('asked for more of a group, it’s given what it hasn’t had, until it’s had it all', async () => {
  const all = await everyLook(); for (const opened of Object.keys(all) as Group[]) { if (opened === 'picture') continue; const had = new Set<string>(); for (let i = 0; i < 3; i++) { const { looks } = choose(['days', 'finding', 'changes', 'letters'], all, 940, { asked: 'x', had, ...(i ? { opened } : {}) }); looks.forEach((l) => had.add(l.name)); } const never = all[opened].filter((l) => !had.has(l.name)).map((l) => l.name); assert.ok(never.length <= (all[opened].length > 8 ? 3 : 0), `${opened}: never given ${never.join(', ')}`); }
  let went = 0; const b: Brain & { runs: Run[] } = { size: 'small', room: 4096, name: 'stand-in', runs: [], async run(o) { b.runs.push(o); if (!o.looks?.some((l) => l.name === 'make_plan')) { if (o.looks?.some((l) => l.name === 'look_in')) { went++; await use(o, 'look_in', { group: 'training' }); } return null; } const json = { title: 'I can lay that out with you' }; return { text: JSON.stringify(json), json }; } };
  const m = await mind('What about the thing we said on Tuesday?', { on: '/', trial: tried(b) }); assert.ok(went >= 1 && went <= 3, `${went}`); assert.equal(m.state, 'made'); assert.equal(m.reply!.title, 'I can lay that out with you');
});
