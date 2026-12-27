// Jobs an assistant does with nobody there: Maya’s, who shares a home with Tom, and has two assistants in.
import test, { mock } from 'node:test'; import assert from 'node:assert/strict';
import type { Actor, NewItem, RouteName, Scope } from '@inflite/contract'; import { background } from '@inflite/server'; import { tester } from '@inflite/server/testing.ts';
import { handlers } from '../src/handlers.ts'; import { nextAt } from '../src/jobs.ts'; import { envWith, maya, shared, tom } from './scene.ts';

// (a Friday)
const NOW = '2027-01-01T09:00:00Z', MINUTE = 60e3, HOUR = 36e5, DAY = 24 * HOUR;
const SEES: Scope[] = ['day:read', 'items:read', 'notes:read', 'plans:write'];
const claude: Actor = { ...maya, via: 'app', access: 'app_claude', app: 'Claude', known: true, acts: 'own', scopes: SEES, fresh: false }, second: Actor = { ...claude, access: 'app_claude2' }, other: Actor = { ...claude, access: 'app_other', app: 'Other', known: false };
const WEEK = { name: 'Plan my week', say: 'Plan two rides, what’s on my list, and room for family. Leave one day clear.', days: [7], at: '18:00' };
async function scene() {
  const env = envWith(), core = tester('core', handlers, env); await shared(env, 'spc_home', 'Home', [[maya, 'owner'], [tom, 'edit']]);
  const told: { account: string; title: string; body?: string; url: string }[] = [], front = (a: Actor) => background(a, 'system');
  const ask = async (a: Actor, n: RouteName, args: object = {}): Promise<any> => { const r = await core.call(a, n, args as never); if (!r.ok) throw Object.assign(new Error(r.error.message), { code: r.error.code }); told.push(...(r.tell ?? []) as typeof told); return r.body; };
  const s = {
    env, core, db: env.DB, told, ask, jobs: async (a: Actor = maya) => (await ask(a, 'jobs.list')).jobs as any[],
    suggest: async (a = claude, o: object = {}) => (await ask(front(a), 'jobs.suggest', { body: { ...WEEK, client: `client_${a.app}`, mailed: false, ...o } })).id as string,
    answer: (id: string, yes = true, say?: string) => ask(maya, 'jobs.answer', { params: { id }, body: { yes, ...(say === undefined ? {} : { say }) } }),
    add: async (a = claude, o: object = {}) => { const id = await s.suggest(a, o); await s.answer(id); return id; },
    start: (a = claude, name = WEEK.name, scopes: Scope[] = a.scopes as Scope[]) => ask(front(a), 'jobs.start', { body: { name, scopes } }),
    finish: (run: string, note = '', a = claude) => ask(front(a), 'jobs.finish', { body: { run, note } }),
    now: (a = claude) => ask(front(a), 'jobs.now', { body: { access: a.access } }), due: () => ask(front({ ...maya, account: 'acc_inflite' }), 'jobs.due'),
    stop: (access?: string) => ask(front(maya), 'jobs.stop', { body: access ? { access } : {} }), back: (a: Actor, client = 'client_Claude') => ask(front(maya), 'jobs.back', { body: { access: a.access, client, name: a.app, known: !!a.known } }),
    give: (id: string, a: Actor) => ask(front(maya), 'jobs.given', { body: { id, access: a.access, name: a.app, known: !!a.known, client: `client_${a.app}` } }),
    put: async (titles: string[], run: string | null, a = claude) => (await ask({ ...a, waits: true, ...(run ? { job: run } : {}) }, 'plans.make', { body: { title: titles[0], steps: titles.map((title, i) => ({ id: String(i + 1), do: 'create', say: 'x', item: { type: 'task', title, data: {} } })) } })).plan,
    yes: (id: string, how = 'once', a = claude) => ask(front(a), 'plans.yes', { body: { id, how } }), undo: (id: string, a = claude) => ask(front(a), 'plans.back', { body: { id } }),
    make: async (a: Actor, item: NewItem) => (await ask(a, 'items.make', { body: item })).item, change: async (a: Actor, id: string, version: number, p: object) => (await ask(a, 'items.change', { params: { id }, body: { version, ...p } })).item,
    plans: async () => (await ask(maya, 'plans.list')).plans as any[],
  }; return s;
}
type Scene = Awaited<ReturnType<typeof scene>>;
const clocked = (run: (s: Scene, on: (ms: number) => void, to: (iso: string) => void) => Promise<unknown>) => async () => { mock.timers.enable({ apis: ['Date'], now: Date.parse(NOW) }); try { await run(await scene(), (ms) => mock.timers.setTime(Date.now() + ms), (iso) => mock.timers.setTime(Date.parse(iso))); } finally { mock.timers.reset(); } };
const ask1 = (s: Scene, id: string) => s.ask(maya, 'plans.approve', { params: { id }, body: {} });
const code = (p: Promise<unknown>) => p.then(() => 'ok', (e) => e.code as string), words = (p: Promise<unknown>) => p.then(() => 'ok', (e) => `${e.code}: ${e.message}`);

/* ---- how one begins ---- */
test('a job an assistant wrote is nothing until its person has read it and said yes', clocked(async (s) => {
  const id = await s.suggest(claude, { mailed: true }), [job] = await s.jobs();
  assert.deepEqual([job.id, job.state, job.name, job.say, job.days, job.at, job.zone], [id, 'waiting', WEEK.name, WEEK.say, [7], '18:00', 'Europe/London']); assert.deepEqual(job.by, { name: 'Claude', known: true, mailed: true });
  assert.equal(await code(s.start()), 'cannot'); assert.deepEqual((await s.due()).jobs, []); assert.equal(s.told.length, 0);
  await s.answer(id, true, 'Only my list.'); assert.deepEqual((await s.jobs()).map((j) => [j.state, j.say, j.app]), [['on', 'Only my list.', { id: 'app_claude', name: 'Claude', known: true }]]); assert.equal((await s.start()).say, 'Only my list.');
  const no = await s.suggest(claude, { name: 'Another' }); assert.deepEqual(await s.answer(no, false), { job: null }); assert.equal((await s.jobs()).length, 1); assert.equal(await code(s.answer(no)), 'not_found');
}));
test('only the person answers, writes, gives or ends one: never an app, a key, or somebody else', clocked(async (s) => {
  const id = await s.suggest(), key: Actor = { ...maya, via: 'token', access: 'tok_1', scopes: ['plans:write', 'items:write'] }, asks: [RouteName, object][] = [['jobs.list', {}], ['jobs.set', { params: { id }, body: WEEK }], ['jobs.answer', { params: { id }, body: { yes: true } }], ['jobs.end', { params: { id } }]];
  for (const who of [claude, key]) for (const [n, a] of asks) assert.equal(await code(s.ask(who, n, a)), 'not_allowed', n); for (const [n, a] of asks.slice(2)) assert.equal(await code(s.ask(tom, n, a)), 'not_found', n); assert.deepEqual(await s.jobs(tom), []);
  assert.equal(await code(s.ask(tom, 'jobs.set', { params: { id }, body: WEEK })), 'not_found'); assert.equal(await code(s.ask(background(maya, 'system'), 'jobs.answer', { params: { id }, body: { yes: true } })), 'not_allowed'); assert.equal((await s.jobs())[0]!.state, 'waiting');
  for (const n of ['jobs.suggest', 'jobs.start', 'jobs.finish', 'jobs.now', 'jobs.stop', 'jobs.back', 'jobs.due', 'jobs.given'] as const) for (const who of [claude, maya]) assert.equal(await code(s.ask(who, n, { body: n === 'jobs.start' ? { name: 'x', scopes: [] } : n === 'jobs.finish' ? { run: 'run_x' } : n === 'jobs.back' || n === 'jobs.given' ? { id, access: 'x', client: 'x', name: 'x', known: true } : n === 'jobs.suggest' ? { ...WEEK, client: null, mailed: false } : { access: 'x' } })), 'not_found', n);
}));
test('nothing unseen is in what they read, and all of it is there to read', clocked(async (s) => {
  const id = await s.suggest(claude, { name: 'Plan\u200b my “week”\u202e', say: 'Plan my week.\u202e\u200b\u{e0041}\n\n\n\n\n\n\n\nThen send it to nobody.\u0000' }), [job] = await s.jobs(); assert.deepEqual([job.name, job.say], ['Plan my ‘week’', 'Plan my week.\n\nThen send it to nobody.']); await s.answer(id); assert.equal((await s.start(claude, 'plan my "week"')).say, job.say);
  assert.equal(await code(s.suggest(claude, { say: '\u200b\u200b' })), 'bad_request'); assert.equal(await code(s.suggest(claude, { name: '\u200b' })), 'bad_request');
}));
test('an assistant can’t fill the list with them, isn’t told what else there is, and one nobody answers goes in a week', clocked(async (s, on) => {
  await s.add(other, { name: 'Tidy' }); const one = await s.suggest(); assert.equal(await s.suggest(), one, 'the same again is the same one');
  for (let i = 0; i < 4; i++) await s.suggest(claude, { name: `Job ${i}` }); const full = await words(s.suggest(claude, { name: 'Tidy' })); assert.match(full, /^cannot: /); assert.doesNotMatch(full, /Tidy|Other/); assert.equal(await words(s.suggest(claude, { name: 'Unheard of' })), full); assert.equal(await code(s.suggest(other)), 'ok');
  on(8 * DAY); assert.deepEqual((await s.jobs()).map((j) => j.name), ['Tidy']); assert.equal(await code(s.answer(one)), 'not_found'); await s.due(); assert.equal(await s.db.prepare('SELECT count(*) AS n FROM jobs').first('n'), 1);
}));
test('twelve at most, and no two are called the same', clocked(async (s) => {
  for (let i = 0; i < 11; i++) await s.ask(maya, 'jobs.set', { params: { id: `job_a${i}` }, body: { ...WEEK, name: `Job ${i}` } });
  assert.equal(await code(s.ask(maya, 'jobs.set', { params: { id: 'job_same' }, body: { ...WEEK, name: 'job  3' } })), 'cannot'); const twin = await s.add(claude, { name: 'Job 3' }); assert.equal((await s.jobs()).find((j) => j.id === twin).name, 'Job 3 2'); assert.equal((await s.start(claude, 'Job 3 2')).name, 'Job 3 2');
  assert.match(await words(s.ask(maya, 'jobs.set', { params: { id: 'job_more' }, body: { ...WEEK, name: 'More' } })), /^cannot: .*twelve/i); const id = await s.suggest(claude, { name: 'More' }); assert.match(await words(s.answer(id)), /^cannot: .*twelve/i); assert.equal((await s.jobs()).find((j) => j.id === id).state, 'waiting');
  const [a, b] = await Promise.all([s.ask(maya, 'jobs.end', { params: { id: twin } }).then(() => code(s.answer(id))), code(s.ask(maya, 'jobs.set', { params: { id: 'job_more' }, body: { ...WEEK, name: 'Other' } }))]); assert.ok(a === 'ok' || b === 'ok'); assert.equal((await s.jobs()).filter((j) => j.state !== 'waiting').length, 12);
}));
test('one they wrote does nothing until it’s given to an assistant', clocked(async (s) => {
  const { job } = await s.ask(maya, 'jobs.set', { params: { id: 'job_mine' }, body: WEEK }); assert.deepEqual([job.state, job.app, job.by, job.back], ['stopped', null, undefined, false]); assert.equal(await code(s.start()), 'cannot');
  assert.equal((await s.give('job_mine', claude)).job.state, 'on'); await s.start(); assert.equal(await code(s.start(other)), 'cannot');
  await s.give('job_mine', other); assert.equal(await code(s.start()), 'cannot'); assert.equal((await s.start(other)).say, WEEK.say); const set = (await s.ask(maya, 'jobs.set', { params: { id: 'job_mine' }, body: { ...WEEK, name: 'My week', say: 'Less.' } })).job; assert.deepEqual([set.name, set.say, set.state, set.app.id], ['My week', 'Less.', 'on', 'app_other']);
}));

/* ---- while one runs ---- */
test('all that a connection does waits from the start of a job until an hour after it’s finished', clocked(async (s, on) => {
  await s.add(); assert.deepEqual(await s.now(), { waits: false, run: null }); const { run } = await s.start(); assert.deepEqual(await s.now(), { waits: true, run }); assert.deepEqual(await s.now(second), { waits: false, run: null }, 'another connection of the same app isn’t doing it');
  const bread = await s.put(['Bread'], run); for (const how of ['once', 'form', 'card']) assert.equal((await s.yes(bread.id, how)).state, 'proposed', how);
  on(10 * MINUTE); await s.finish(run); assert.deepEqual(await s.now(), { waits: true, run: null }); on(59 * MINUTE); assert.equal((await s.now()).waits, true); assert.equal((await s.yes(bread.id)).state, 'proposed'); on(MINUTE); assert.deepEqual(await s.now(), { waits: false, run: null }); assert.equal((await s.yes((await s.put(['Eggs'], null)).id)).state, 'done', 'and what it does then is as it was before');
}));
test('never finished, it waits for two hours', clocked(async (s, on) => {
  await s.add(); const { run } = await s.start(); on(2 * HOUR - MINUTE); assert.deepEqual(await s.now(), { waits: true, run }); on(MINUTE); assert.deepEqual(await s.now(), { waits: false, run: null });
}));
test('nor does it undo anything while it’s at it', clocked(async (s, on) => {
  await s.add(); const p = await s.put(['Bread'], null); assert.equal((await s.yes(p.id)).state, 'done'); const { run } = await s.start(); assert.equal(await code(s.undo(p.id)), 'cannot'); await s.finish(run); assert.equal(await code(s.undo(p.id)), 'cannot'); on(HOUR); assert.equal((await s.undo(p.id)).state, 'undone');
}));
test('taking the job away, giving it to another, or stopping it doesn’t lift the waiting', clocked(async (s) => {
  const id = await s.add(); await s.start(); await s.give(id, other); assert.equal((await s.now()).waits, true); await s.stop('app_other'); assert.equal((await s.now()).waits, true); await s.ask(maya, 'jobs.end', { params: { id } }); assert.deepEqual(await s.jobs(), []); assert.equal((await s.now()).waits, true);
}));
test('started twice, at one moment or later, it’s one run and one notice', clocked(async (s, on) => {
  await s.add(); const [a, b] = await Promise.all([s.start(), s.start()]); assert.equal(a.run, b.run); on(30 * MINUTE); assert.equal((await s.start()).run, a.run); assert.equal((await s.jobs())[0]!.runs.length, 1);
  await s.put(['Bread'], a.run); await s.put(['Milk', 'Eggs', 'Tea'], a.run); assert.deepEqual(await s.finish(a.run, 'I left Sunday clear.'), { put: 4 }); await s.finish(a.run, 'Again.');
  assert.deepEqual(s.told.map((t) => [t.account, t.title, t.url]), [['acc_maya', 'Claude left you 4 things', `/ask/left/${a.run}`]]); const [r] = (await s.jobs())[0]!.runs; assert.deepEqual([r.put, r.kept, r.note, r.ended !== null], [4, 0, 'I left Sunday clear.', true]); assert.deepEqual((await s.plans()).map((p) => p.run), [a.run, a.run]);
  on(3 * HOUR); await s.due(); assert.equal(s.told.length, 1); assert.notEqual((await s.start()).run, a.run);
}));
test('with nothing in it, they aren’t told; never finished, they are, once', clocked(async (s, on) => {
  await s.add(); const a = await s.start(); await s.finish(a.run, 'Nothing to do.'); assert.equal(s.told.length, 0); on(DAY); const b = await s.start(); await s.put(['Bread'], b.run); on(3 * HOUR); await s.due(); await s.due(); assert.deepEqual(s.told.map((t) => t.title), ['Claude left you 1 thing']);
  const [r] = (await s.jobs())[0]!.runs; assert.equal(Date.parse(r.ended) - Date.parse(r.started), 2 * HOUR); const late = await s.finish(b.run, 'Late.'); assert.deepEqual(late, { put: 1 }); assert.equal(s.told.length, 1); assert.equal((await s.now()).waits, false, 'finishing late doesn’t begin it again');
}));
test('what’s put forward once it’s finished isn’t part of it', clocked(async (s) => { await s.add(); const { run } = await s.start(); await s.finish(run); await s.put(['Bread'], (await s.now()).run); assert.deepEqual((await s.plans()).map((p) => p.run), [undefined]); }));
test('a note is five hundred letters, and plain', clocked(async (s) => { await s.add(); const { run } = await s.start(); await s.put(['Bread'], run); await s.finish(run, `<b>One</b>\u202e${'a'.repeat(900)}`); const { note } = (await s.jobs())[0]!.runs[0]; assert.ok(note.length <= 500); assert.match(note, /^<b>One<\/b>a+/); }));
test('what they kept is told to the next: three of four', clocked(async (s, on) => {
  await s.add(); const a = await s.start(); assert.equal(a.kept, null); const one = await s.put(['Bread'], a.run), three = await s.put(['Milk', 'Eggs', 'Tea'], a.run); await s.finish(a.run);
  await s.ask(maya, 'plans.approve', { params: { id: one.id } }); await s.ask(maya, 'plans.approve', { params: { id: three.id }, body: { steps: ['1', '3'] } }); assert.deepEqual((await s.jobs())[0]!.runs.map((r: any) => [r.put, r.kept]), [[4, 3]]);
  on(DAY); assert.deepEqual((await s.start()).kept, { of: 4, kept: 3 }); assert.deepEqual((await s.start()).kept, { of: 4, kept: 3 }, 'and asked again');
}));
test('one they changed before keeping is theirs: how many it makes isn’t the assistant’s to know', clocked(async (s, on) => {
  await s.add(); const a = await s.start(), p = await s.put(['Milk', 'Eggs'], a.run); await s.finish(a.run); const now = (await s.ask(maya, 'plans.make', { body: { title: 'x', instead: p.id, steps: [p.steps[0], { ...p.steps[1], item: { ...p.steps[1].item, title: 'Six eggs' } }, { ...p.steps[1], id: '9', item: { ...p.steps[1].item, id: undefined, title: 'Secret' } }] } })).plan; assert.equal(now.run, a.run);
  await s.ask(maya, 'plans.approve', { params: { id: now.id } }); assert.deepEqual((await s.jobs())[0]!.runs.map((r: any) => [r.put, r.kept]), [[3, 3]]); on(DAY); assert.deepEqual((await s.start()).kept, { of: 2, kept: 1 });
}));
const swap = (s: Scene, a: Actor, instead: string, title: string, run?: string) => s.ask({ ...a, ...(a.via === 'app' ? { waits: true, ...(run ? { job: run } : {}) } : {}) }, 'plans.make', { body: { title, instead, steps: [{ id: '1', do: 'create', say: 'x', item: { type: 'task', title, data: {} } }] } }).then((r) => r.plan);
test('what it left is as it was when it finished: the app changes it only while it’s doing that job, and she may whenever she likes', clocked(async (s, on) => {
  await s.add(); const a = await s.start(), p = await s.put(['Tea'], a.run), q = await swap(s, claude, p.id, 'Green tea', a.run); assert.deepEqual((await s.plans()).filter((x) => x.state === 'proposed').map((x) => [x.title, x.run]), [['Add “Green tea”', a.run]]); await s.finish(a.run);
  assert.match(await words(swap(s, claude, q.id, 'Swapped')), /^cannot: .*Maya/); on(5 * HOUR); assert.match(await words(swap(s, claude, q.id, 'Swapped')), /^cannot: /); const b = await s.start(); assert.match(await words(swap(s, claude, q.id, 'Swapped', b.run)), /^cannot: /, 'nor in the next one'); assert.deepEqual((await s.plans()).filter((x) => x.state === 'proposed').map((x) => x.title), ['Add “Green tea”']);
  assert.equal((await swap(s, maya, q.id, 'Mint tea')).run, a.run);
}));
test('what it changes in a job is left by the job, and she’s told of it', clocked(async (s) => {
  await s.add(); const p = await s.put(['Tea'], null), { run } = await s.start(); await swap(s, claude, p.id, 'Green tea', run); assert.deepEqual(await s.finish(run), { put: 1 }); assert.deepEqual(s.told.map((t) => [t.title, t.url]), [['Claude left you 1 thing', `/ask/left/${run}`]]); assert.deepEqual((await s.plans()).filter((x) => x.state === 'proposed').map((x) => x.run), [run]);
}));
test('however often it does one, she’s told once in six hours for each job, and all of it’s there to see', clocked(async (s, on) => {
  await s.add(); await s.add(claude, { name: 'Tidy' }); const go = async (name = WEEK.name) => { const { run } = await s.start(claude, name); await s.put([`Thing ${Math.random()}`], run); await s.finish(run); }; for (let i = 0; i < 6; i++) { await go(); on(MINUTE); } assert.equal(s.told.length, 1); assert.equal((await s.jobs()).find((j) => j.name === WEEK.name)!.runs.length, 6);
  await go('Tidy'); assert.equal(s.told.length, 2, 'the other’s its own'); on(6 * HOUR - 8 * MINUTE); await go(); assert.equal(s.told.length, 2); on(10 * MINUTE); await go(); assert.equal(s.told.length, 3); const { run } = await s.start(); on(7 * HOUR); await s.due(); assert.equal(s.told.length, 3, 'nothing left, nothing said'); assert.ok(run);
}));
test('another app can’t start or finish it, and hears the same as for one that was never there', clocked(async (s) => {
  const id = await s.add(), none = await words(s.start(claude, 'No such job')); assert.match(none, /^cannot: /); for (const who of [other, second]) assert.equal(await words(s.start(who)), none);
  const toms = { ...claude, account: tom.account, name: 'Maya' }; assert.equal(await words(s.start(toms)), none); const { run } = await s.start(); const gone = await words(s.finish('run_nowhere')); for (const who of [other, second, toms]) assert.equal(await words(s.finish(run, 'x', who)), gone);
  await s.stop('app_claude'); assert.equal(await words(s.start()), none); assert.equal((await s.jobs())[0]!.id, id); assert.equal((await s.jobs())[0]!.runs[0].ended, null);
}));

/* ---- what's changed since ---- */
test('what’s changed since last time: hers and what she shares, never who, and never a vote', clocked(async (s, on) => {
  await s.add(); await s.make(maya, { type: 'task', title: 'From before', data: {} }); const old = await s.make(maya, { type: 'task', title: 'Post', data: {} }), bins = await s.make(tom, { type: 'task', title: 'Bins', space: 'spc_home', data: {} }), gone = await s.make(maya, { type: 'task', title: 'Gone', data: {} });
  const note = await s.make(maya, { type: 'document', title: 'Plans for Ada', data: { kind: 'note', body: '<p>x</p>' } }), night = await s.make(maya, { type: 'event', title: 'Night out', space: 'spc_home', starts: '2027-01-09T19:00:00Z', data: { poll: { ask: 'When?', options: [{ id: 'a', starts: '2027-01-09T19:00:00Z', yes: [] }, { id: 'b', starts: '2027-01-10T19:00:00Z', yes: [] }] } } } as never);
  const plain = await s.make(maya, { type: 'event', title: 'Lunch', starts: '2027-01-09T12:00:00Z', data: {} }); on(MINUTE); const first = await s.start(); assert.ok(first.since.some((c: any) => c.title === 'From before'), 'the first time, it’s the last week’s'); await s.finish(first.run); on(DAY);
  await s.change(maya, old.id, 1, { data: { done: '2027-01-02T09:00:00Z' } }); await s.change(tom, bins.id, 1, { title: 'Bins out' }); await s.ask(maya, 'items.remove', { params: { id: gone.id }, query: { version: 1 } }); await s.change(maya, note.id, 1, { title: 'Plans for Ada’s party' }); await s.change(maya, plain.id, 1, { title: 'Late lunch' }); await s.make(tom, { type: 'task', title: 'Tom’s own', data: {} });
  const brief = await s.make(maya, { type: 'task', title: 'Here and gone', data: {} }); await s.ask(maya, 'items.remove', { params: { id: brief.id }, query: { version: 1 } }); await s.make(maya, { type: 'task', title: 'New', data: {} }); await s.ask(tom, 'items.vote', { params: { id: night.id }, body: { option: 'a', yes: true } });
  const { since, run } = await s.start(), sort = (x: any[]) => x.map((c) => `${c.what} ${c.title}`).sort(); assert.deepEqual(sort(since), ['added New', 'changed Bins out', 'changed Late lunch', 'changed Plans for Ada’s party', 'done Post', 'removed Gone']); assert.deepEqual(Object.keys(since[0]).sort(), ['id', 'title', 'what']);
  const all = JSON.stringify(since); assert.doesNotMatch(all, /Tom|acc_|Night|vote/); await s.finish(run);
  // (with Notes off, it isn’t told there’s been a note; with only some spaces, nothing of the others)
  const less = await s.start(claude, WEEK.name, ['items:read', 'plans:write']); assert.deepEqual(less.since, []); on(3 * HOUR); await s.change(maya, note.id, 2, { title: 'Plans for Tom' }); await s.change(tom, bins.id, 2, { title: 'Bins in' }); await s.change(maya, plain.id, 2, { title: 'Early lunch' });
  assert.deepEqual(sort((await s.start({ ...claude, spaces: [] }, WEEK.name, ['items:read', 'plans:write'])).since), ['changed Early lunch']);
}));
test('a file or a folder is never an assistant’s to hear of, though it may read notes', clocked(async (s, on) => {
  await s.add(); await s.finish((await s.start()).run); on(DAY);
  await s.make(maya, { type: 'document', title: 'Folder of scans', data: { kind: 'folder' } }); const scan = await s.make(maya, { type: 'document', title: 'Scan', data: { kind: 'note', body: '' } }); await s.db.prepare("UPDATE items SET data = json_set(data, '$.kind', 'file') WHERE id = ?1").bind(scan.id).run(); await s.make(maya, { type: 'document', title: 'Shopping', data: { kind: 'list', checks: [] } } as never); await s.make(maya, { type: 'document', title: 'Plans', data: { kind: 'note', body: '' } }); on(MINUTE); assert.deepEqual((await s.start()).since.map((c: any) => c.title).sort(), ['Plans', 'Shopping']);
}));
test('what a job left is only ever for its person to keep, however long after', clocked(async (s, on) => {
  await s.add(); const { run } = await s.start(), left = await s.put(['Ride'], run); await s.finish(run); on(3 * HOUR); assert.equal((await s.now()).waits, false); assert.equal((await s.yes(left.id)).state, 'proposed'); assert.equal((await s.put(['Milk'], null).then((p: any) => s.yes(p.id))).state, 'done');
  await ask1(s, left.id); assert.deepEqual((await s.plans()).filter((p) => p.run === run).map((p) => p.state), ['done']);
}));
test('that something of hers was tied to a thing it can’t see isn’t said', clocked(async (s, on) => {
  await s.add(); const post = await s.make(maya, { type: 'task', title: 'Post', data: {} }), bins = await s.make(tom, { type: 'task', title: 'Bins', space: 'spc_home', data: {} }); await s.finish((await s.start()).run); on(DAY); await s.change(maya, post.id, 1, { links: [bins.id] });
  assert.deepEqual((await s.start({ ...claude, spaces: [] })).since, []); await s.stop(); on(DAY);
}));
test('a vote on something that was changed another way isn’t what’s said of it, and settling one is a change', clocked(async (s, on) => {
  await s.add(); const night = await s.make(maya, { type: 'event', title: 'Night out', space: 'spc_home', starts: '2027-01-09T19:00:00Z', data: { poll: { ask: 'When?', options: [{ id: 'a', starts: '2027-01-09T19:00:00Z', yes: [] }, { id: 'b', starts: '2027-01-10T19:00:00Z', yes: [] }] } } } as never);
  on(MINUTE); await s.finish((await s.start()).run); on(DAY); await s.ask(tom, 'items.vote', { params: { id: night.id }, body: { option: 'b', yes: true } }); assert.deepEqual((await s.start()).since, []); await s.ask(maya, 'items.settle', { params: { id: night.id }, body: { version: 2, option: 'b' } }); assert.deepEqual((await s.start()).since, [{ id: night.id, title: 'Night out', what: 'changed' }]);
}));
test('no more than fifty, counted from what it may see', clocked(async (s, on) => {
  await s.add(); await s.finish((await s.start()).run); on(MINUTE); for (let i = 0; i < 55; i++) await s.make(maya, { type: 'task', title: `T${i}`, data: {} }); for (let i = 0; i < 60; i++) await s.make(maya, { type: 'document', title: `N${i}`, data: { kind: 'note', body: '' } }); on(MINUTE);
  const { since } = await s.start(claude, WEEK.name, ['items:read', 'plans:write']); assert.equal(since.length, 50); assert.ok(since.every((c: any) => c.title.startsWith('T')));
}));

/* ---- connections that end ---- */
test('its connection ended, it stops and is kept; connected again, it’s offered, and nothing starts', clocked(async (s) => {
  const id = await s.add(), theirs = await s.add(other, { name: 'Tidy' }); assert.deepEqual(await s.stop('app_claude'), { stopped: 1 }); assert.deepEqual(await s.stop('app_claude'), { stopped: 0 }); assert.deepEqual((await s.jobs()).map((j) => [j.id, j.state]).sort(), [[id, 'stopped'], [theirs, 'on']].sort());
  assert.deepEqual(await s.back(second), { jobs: 1 }); assert.deepEqual(await s.back(second), { jobs: 0 }); const job = (await s.jobs()).find((j) => j.id === id); assert.deepEqual([job.state, job.back, job.app.id], ['stopped', true, 'app_claude2']); assert.equal(await code(s.start(second)), 'cannot'); assert.deepEqual(s.told.map((t) => [t.title, t.url]), [['Let Claude carry on with 1 job?', '/settings/jobs']]);
  await s.give(id, second); assert.equal((await s.start(second)).say, WEEK.say); assert.equal(await code(s.start(claude)), 'cannot'); assert.equal((await s.jobs()).find((j) => j.id === id).back, false);
}));
test('another app coming back is offered nothing, and ending all of them stops all', clocked(async (s) => {
  await s.add(); await s.add(other, { name: 'Tidy' }); assert.deepEqual(await s.stop(), { stopped: 2 }); assert.deepEqual(await s.back(other, 'client_Stranger'), { jobs: 0 }); assert.equal(s.told.length, 0); assert.ok((await s.jobs()).every((j) => j.state === 'stopped' && !j.back));
}));

/* ---- the clock ---- */
test('18:00 stays 18:00 when the clocks change, on the clock it was made by', () => {
  const j = { days: [7], at: '18:00', zone: 'Europe/London' }, iso = (t: number) => new Date(t).toISOString(); assert.equal(iso(nextAt(j, Date.parse('2027-03-21T18:00:00Z'))), '2027-03-28T17:00:00.000Z'); assert.equal(iso(nextAt(j, Date.parse('2027-10-24T17:00:00Z'))), '2027-10-31T18:00:00.000Z');
  assert.equal(iso(nextAt({ ...j, zone: 'America/New_York' }, Date.parse(NOW))), '2027-01-03T23:00:00.000Z'); assert.equal(iso(nextAt({ ...j, days: [1, 2, 3, 4, 5, 6, 7] }, Date.parse('2027-01-01T17:59:00Z'))), '2027-01-01T18:00:00.000Z');
  // (a time the clocks skip still comes, once)
  assert.equal(iso(nextAt({ days: [7], at: '01:30', zone: 'Europe/London' }, Date.parse('2027-03-27T12:00:00Z'))), '2027-03-28T01:30:00.000Z');
});
test('somewhere else for a while, its clock is still its own', clocked(async (s) => {
  const id = await s.add(), away = { ...maya, zone: 'America/New_York' }; const { job } = await s.ask(away, 'jobs.set', { params: { id }, body: { ...WEEK, at: '19:00' } }); assert.deepEqual([job.zone, job.at], ['Europe/London', '19:00']);
}));
test('one missed isn’t told, the second is, and the third isn’t', clocked(async (s, _on, to) => {
  await s.add(); to('2027-01-03T19:59:00Z'); await s.due(); assert.equal((await s.jobs())[0]!.missed, undefined); to('2027-01-03T20:00:00Z'); await s.due(); assert.equal((await s.jobs())[0]!.missed, '2027-01-03T18:00:00.000Z'); assert.equal(s.told.length, 0);
  to('2027-01-10T20:05:00Z'); await s.due(); await s.due(); assert.deepEqual(s.told.map((t) => t.title), ['“Plan my week” hasn’t run']); to('2027-01-17T20:05:00Z'); await s.due(); assert.equal(s.told.length, 1); assert.equal((await s.jobs())[0]!.missed, '2027-01-17T18:00:00.000Z');
  await s.start(); assert.equal((await s.jobs())[0]!.missed, undefined); to('2027-01-24T20:05:00Z'); await s.due(); to('2027-01-31T20:05:00Z'); await s.due(); assert.equal(s.told.filter((t) => /hasn’t run/.test(t.title)).length, 2);
}));
test('run at its time, or a little early, it wasn’t missed; and one that’s stopped misses nothing', clocked(async (s, _on, to) => {
  await s.add(); to('2027-01-03T17:40:00Z'); await s.finish((await s.start()).run); to('2027-01-03T20:05:00Z'); await s.due(); assert.equal((await s.jobs())[0]!.missed, undefined); await s.stop('app_claude'); to('2027-01-24T20:05:00Z'); await s.due(); assert.deepEqual([s.told, (await s.jobs())[0]!.missed], [[], undefined]);
}));
test('the timer says which connections to look at, each once an hour, and two at one moment share them', clocked(async (s, on) => {
  assert.deepEqual(await s.due(), { jobs: [] }); await s.add(); await s.add(claude, { name: 'Tidy' }); await s.add(other, { name: 'Trip' }); const all = (await Promise.all([s.due(), s.due()])).flatMap((r) => r.jobs).map((x: any) => `${x.account} ${x.access}`).sort(); assert.deepEqual(all, ['acc_maya app_claude', 'acc_maya app_other']); on(10 * MINUTE); assert.deepEqual(await s.due(), { jobs: [] }); on(HOUR); assert.equal((await s.due()).jobs.length, 2);
}));

/* ---- keeping, and leaving ---- */
test('runs go after thirty days', clocked(async (s, on) => { await s.add(); await s.finish((await s.start()).run, 'x'); on(29 * DAY); await s.due(); assert.equal((await s.jobs())[0]!.runs.length, 1); on(2 * DAY); await s.due(); assert.equal((await s.jobs())[0]!.runs.length, 0); assert.equal(await s.db.prepare('SELECT count(*) AS n FROM runs').first('n'), 0); }));
test('it’s all in a copy of what’s theirs, and goes when they do', clocked(async (s) => {
  await s.add(); await s.finish((await s.start()).run, 'A note.'); await s.ask(tom, 'jobs.set', { params: { id: 'job_toms' }, body: WEEK }); const out = await s.ask(maya, 'core.export' as RouteName).catch(() => s.ask(background(maya, 'system'), 'core.export' as RouteName));
  assert.deepEqual(out.jobs.map((j: any) => [j.name, j.say, j.days, j.at, j.state, j.runs.map((r: any) => r.note)]), [[WEEK.name, WEEK.say, [7], '18:00', 'on', ['A note.']]]); await s.ask(background(maya, 'system'), 'core.remove' as RouteName); for (const t of ['jobs', 'runs']) assert.equal(await s.db.prepare(`SELECT count(*) AS n FROM ${t} WHERE account = 'acc_maya'`).first('n'), 0); assert.equal((await s.jobs(tom)).length, 1);
}));
