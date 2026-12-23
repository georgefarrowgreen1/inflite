// What live asks of core for areas that core copies: whose, when, how often, and never for want of anyone saying so.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { MoveId, Refused, type Actor, type AnswerOf, type BodyOf } from '@inflite/contract';
import { movers } from '../src/moving.ts'; import { browser, world, type Answers } from './stand.ts';

const MIN = 60e3, HOUR = 60 * MIN, DAY = 24 * HOUR; type Told = AnswerOf<'carry.run'>; type Asked = BodyOf<'carry.run'>;
const NAMES: Record<string, [string, string][]> = { files: [['files', 'Files'], ['folders', 'Folders'], ['versions', 'Earlier versions']], photo: [['photo', 'Your photo']] };
const says = (area: string, state: Told['state'], o: Partial<Told> = {}): Told => ({ state, parts: NAMES[area]!.map(([id, name]) => ({ id, name, there: 3, here: state === 'on' ? 3 : state === 'back' ? 0 : 1 })), stuck: 0, left: [], next: null, ...o });
/** Core, as far as copying goes: it's all here at once, unless a test says otherwise. */
const stage = async (MOVES: string, o: { role?: Actor['role']; gen1?: false } = {}) => {
  let answer: (b: Asked) => Told | Promise<Told> = (b) => says(b.area, b.to === 'back' ? 'back' : 'on'); const core: Answers = { 'carry.run': (c) => answer(c.body as unknown as Asked) }, w = await world({ core }); w.env.MOVES = MOVES; const real = w.actors.acc_ada!; w.actors.acc_ada = { ...real, role: o.role ?? 'member', ...o.gen1 === false ? {} : { gen1: { id: 'g1', cookie: 'c' } } };
  const me = () => w.actors.acc_ada!, asks = () => w.asked('carry.run').map((c) => { const b = c.body as unknown as Asked; return `${b.area} ${b.to}${b.without ? ' without' : ''}`; }), move = async (id = 'files') => (await w.t.ok(me(), 'moves.list')).moves.find((m) => m.id === id);
  const inner = () => w.object('acc_ada').me as unknown as { due(n: string): number | undefined; timer(n: string, at: number | null): void };
  return { ...w, me, asks, move, core: (f: typeof answer) => { answer = f; }, inner, open: async () => { await w.t.ok({ ...me(), via: 'system' }, 'live.sync'); }, start: (id = 'files', body: object = {}) => w.t.ok(me(), 'moves.start', { params: { id }, body } as never), back: (id = 'files') => w.t.ok(me(), 'moves.back', { params: { id } } as never), parts: async (id = 'files') => (await move(id))!.parts.map((p) => `${p.name}: ${p.state}`),
    /** how many times core's asked while it does this */ during: async (f: () => Promise<unknown>) => { const n = asks().length; await f(); return asks().slice(n); } };
};

test('with nothing switched on, nothing is asked of core, whatever it could copy', async () => {
  const w = await stage(''); assert.ok(movers.files && movers.photo); await w.open(); await w.pass(2 * DAY); await w.open(); await w.pass(HOUR); assert.deepEqual(w.asks(), []); assert.deepEqual(await w.t.ok(w.me(), 'moves.list'), { moves: [] }); await assert.rejects(w.start(), /can’t be moved here yet/);
});
test('an area is only ever asked for by name: one being allowed says nothing of the others', async () => {
  const w = await stage('files:all'); await w.open(); await w.pass(DAY); assert.ok(w.asks().length); assert.ok(w.asks().every((a) => a === 'files here')); assert.equal(await w.move('photo'), undefined);
  // (nor of an area nobody has said may move, for all that core knows how)
  const x = await stage(MoveId.options.map((a) => `${a}:owner`).join()); await x.open(); await x.pass(DAY); assert.deepEqual(x.asks(), []);
});
test('allowed, and never moved: it’s offered and waits to be asked; with “all” it begins by itself', async () => {
  const w = await stage('files:ask,photo:ask'); await w.open(); await w.pass(DAY); assert.deepEqual(w.asks(), []); assert.deepEqual([(await w.move())!.state, (await w.move('photo'))!.state], ['offered', 'offered']); assert.deepEqual(await w.parts(), ['Files: offered', 'Folders: offered', 'Earlier versions: offered']);
  const x = await stage('files:all'); await x.open(); await x.pass(1000); assert.deepEqual(x.asks(), ['files here']); const m = (await x.move())!; assert.equal(m.state, 'moved'); assert.deepEqual(m.parts.map((p) => [p.there, p.here]), [[3, 3], [3, 3], [3, 3]]);
});
test('moving: asked again when core says, and then it’s here', async () => {
  const w = await stage('files:ask'), next = [0, 0, 40, 300]; w.core((b) => next.length ? says(b.area, 'copying', { next: next.shift()! }) : says(b.area, 'on')); await w.start(); await w.pass(1000); assert.equal(w.asks().length, 2, 'a second apart, so that each has as many calls to make as it may'); await w.pass(1000); assert.equal(w.asks().length, 3); let m = (await w.move())!; assert.equal(m.state, 'moving'); assert.deepEqual(m.parts.map((p) => [p.state, p.there, p.here]), Array(3).fill(['moving', 3, 1])); assert.equal(m.parts[0]!.note, undefined);
  await w.pass(38 * 1000); assert.equal(w.asks().length, 3); await w.pass(2 * 1000); assert.equal(w.asks().length, 4); m = (await w.move())!; assert.match(m.parts[0]!.note!, /tried again by itself/); await w.pass(5 * MIN); m = (await w.move())!; assert.equal(m.state, 'moved'); assert.ok(m.at); assert.ok(m.parts.every((p) => p.state === 'moved' && !p.note)); assert.deepEqual(new Set(w.asks()), new Set(['files here']));
});
test('stuck: it stands still and says what’s stuck; asked again it tries, and it can come without', async () => {
  const w = await stage('files:ask'); w.core((b) => b.without ? says(b.area, 'on', { left: ['“Lease.pdf” didn’t arrive whole.'] }) : says(b.area, 'copying', { stuck: 1, left: ['“Lease.pdf” didn’t arrive whole.'] })); await w.start(); await w.pass(HOUR); assert.deepEqual(w.asks(), ['files here']); let m = (await w.move())!; assert.equal(m.state, 'stuck'); assert.deepEqual(m.left, ['“Lease.pdf” didn’t arrive whole.']); assert.equal(m.parts[0]!.note, 'One couldn’t be brought, so nothing has changed here yet. Try again, or bring the rest without it.');
  await w.open(); await w.pass(HOUR); assert.equal(w.asks().length, 1); await w.start(); await w.pass(1000); assert.deepEqual(w.asks(), ['files here', 'files here']); await w.start('files', { without: true }); await w.pass(1000); assert.equal(w.asks().at(-1), 'files here without'); m = (await w.move())!; assert.equal(m.state, 'moved'); assert.deepEqual(m.left, ['“Lease.pdf” didn’t arrive whole.']);
});
test('one that’s only copied is said in the app when it’s stuck, and never sent to a device', async () => {
  const w = await stage('files:ask'), sent: string[] = [], send = w.env.JOBS.send.bind(w.env.JOBS), batch = w.env.JOBS.sendBatch.bind(w.env.JOBS); w.env.JOBS.send = (async (j: never, o: never) => { sent.push(JSON.stringify(j)); return send(j, o); }) as typeof send; w.env.JOBS.sendBatch = (async (all: Iterable<{ body: unknown }>) => { const each = [...all]; sent.push(...each.map((m) => JSON.stringify(m.body))); return batch(each as never); }) as typeof batch;
  await w.t.ok(w.me(), 'push.on', { body: (await browser()).sub }); w.core((b) => says(b.area, 'copying', { stuck: 2, left: ['“Lease.pdf” didn’t arrive whole.'] })); await w.start(); await w.pass(3 * DAY); assert.equal((await w.move())!.state, 'stuck'); assert.deepEqual(sent.filter((j) => j.includes('needs a look')), []);
});
test('moved: looked at once an hour, and when InFlite’s opened, but not twice in a minute', async () => {
  const w = await stage('files:ask'); await w.start(); await w.pass(1000); assert.equal(w.asks().length, 1); const hour = (await w.during(() => w.pass(6 * HOUR))).length; assert.ok(hour >= 5 && hour <= 7, String(hour)); await w.pass(2 * MIN);
  assert.deepEqual(await w.during(async () => { await w.open(); await w.pass(100); }), ['files here']); assert.deepEqual(await w.during(async () => { for (let i = 0; i < 5; i++) { await w.open(); await w.pass(5000); } }), []); await w.pass(MIN); assert.deepEqual(await w.during(async () => { await w.open(); await w.pass(100); }), ['files here']);
  // (it says how many there are now, and carries on by itself until it has them)
  const next = [0, 30]; w.core((b) => next.length ? says(b.area, 'on', { next: next.shift()!, parts: [{ id: 'files', name: 'Files', there: 9, here: 5 }] }) : says(b.area, 'on', { parts: [{ id: 'files', name: 'Files', there: 9, here: 9 }] })); await w.pass(2 * MIN); assert.equal((await w.during(async () => { await w.open(); await w.pass(2000); })).length, 2); assert.deepEqual((await w.move())!.parts.map((p) => [p.there, p.here])[0], [9, 5]); assert.equal((await w.during(() => w.pass(MIN))).length, 1); assert.deepEqual((await w.move())!.parts.map((p) => [p.there, p.here])[0], [9, 9]); assert.equal((await w.move())!.state, 'moved');
});
test('one that’s to be tried again much later doesn’t keep an opening from looking at the rest', async () => {
  const w = await stage('files:ask,photo:ask'); for (const wait of [300, 20_000]) { w.core((b) => says(b.area, 'on', b.area === 'photo' || wait > 300 ? { next: wait } : {})); await w.start(); await w.start('photo'); await w.pass(2 * MIN); await w.open(); await w.pass(2 * MIN); assert.ok((await w.during(async () => { await w.open(); await w.pass(MIN); })).includes('files here'), String(wait)); }
  // (and nobody here, it’s soon left to the hourly look)
  await w.pass(20 * MIN); const n = (await w.during(() => w.pass(6 * HOUR))).filter((a) => a === 'files here').length; assert.ok(n <= 7, String(n));
});
test('moved, and the older one away or signed out: it stays moved, and is asked less often', async () => {
  for (const code of ['source_down', 'source_signed_out'] as const) { const w = await stage('files:ask'); await w.start(); await w.pass(1000); w.core(() => { throw new Refused(code); }); const n = (await w.during(async () => { for (let i = 0; i < 4; i++) { await w.pass(6 * HOUR); await w.open(); } })).length; assert.ok(n < 30, `${code}: ${n}`); assert.equal((await w.move())!.state, 'moved'); w.core((b) => says(b.area, 'on')); await w.pass(7 * HOUR); assert.equal((await w.move())!.state, 'moved'); }
});
test('not moved yet, and signed out there: it waits, says so, and goes on when they’re back', async () => {
  const w = await stage('files:ask'); w.core(() => { throw new Refused('source_signed_out'); }); await w.start(); await w.pass(MIN); assert.deepEqual([(await w.move())!.state, (await w.move())!.parts[0]!.note], ['waiting', 'Sign in to the older InFlite once to carry on.']); assert.ok((await w.parts()).every((p) => p.endsWith('waiting'))); w.core((b) => says(b.area, 'on')); await w.open(); await w.pass(MIN); assert.equal((await w.move())!.state, 'moved');
});
test('not moved yet, and the older one is away: asked again when core says, which is later each time, and said once it’s been a while', async () => {
  const w = await stage('files:ask'); let n = 0, away = true; const real = w.env.CORE.call.bind(w.env.CORE); w.env.CORE.call = (async (c: Parameters<typeof real>[0]) => away && c.route === 'carry.run' ? { ok: false, error: { code: 'source_down', message: 'Away.', retry: 60 * 2 ** n++ } } : real(c)) as typeof real; await w.start(); await w.pass(MIN); assert.equal((await w.move())!.state, 'moving'); await w.pass(10 * MIN); const m = (await w.move())!; assert.deepEqual([m.state, m.parts[0]!.note], ['waiting', 'The older InFlite isn’t answering. This carries on when it does.']); assert.equal(n, 4); away = false; await w.pass(8 * MIN); assert.equal((await w.move())!.state, 'moved'); assert.equal((await w.move())!.parts[0]!.note, undefined);
});
test('something nobody foresaw, over and over, is said, and it can be tried again', async () => { const w = await stage('files:ask'), log = console.error; console.error = () => {}; try { w.core(() => { throw new Error('someone’s words'); }); await w.start(); await w.pass(DAY); assert.match((await w.move())!.parts[0]!.note!, /^Something went wrong here/); } finally { console.error = log; } w.core((b) => says(b.area, 'on')); await w.start(); await w.pass(1000); assert.equal((await w.move())!.state, 'moved'); });
test('gone back from: nothing’s asked, even with “all”, and it’s offered again', async () => {
  const w = await stage('files:all,photo:all'); await w.open(); await w.pass(1000); await w.back(); assert.equal((await w.move())!.state, 'returning'); await w.pass(1000); assert.equal(w.asks().at(-1), 'files back'); assert.deepEqual(await w.parts(), ['Files: offered', 'Folders: offered', 'Earlier versions: offered']);
  const more = await w.during(async () => { for (let i = 0; i < 3; i++) { await w.open(); await w.pass(DAY); } }); assert.deepEqual(new Set(more), new Set(['photo here'])); await w.start(); await w.pass(1000); assert.equal((await w.move())!.state, 'moved');
});
test('going back is asked for until it’s done', async () => { const w = await stage('files:ask'); await w.start(); await w.pass(1000); let busy = 2; w.core((b) => b.to === 'back' && !busy-- ? says(b.area, 'back') : says(b.area, 'on', { next: 20 })); await w.back(); await w.pass(1000); assert.equal((await w.move())!.state, 'returning'); await w.pass(HOUR); assert.equal((await w.move())!.state, 'offered'); assert.deepEqual(w.asks().slice(1), ['files back', 'files back', 'files back']); });
test('no longer allowed, part way: what was copied is let go of, and it begins again if it may', async () => {
  for (const stuck of [0, 1]) { const w = await stage('files:all'); w.core((b) => b.to === 'back' ? says(b.area, 'back') : says(b.area, 'copying', stuck ? { stuck } : { next: 60 })); await w.open(); await w.pass(1000); w.env.MOVES = ''; await w.open(); await w.pass(2 * MIN); assert.equal(w.asks().at(-1), 'files back'); assert.deepEqual(await w.during(async () => { await w.open(); await w.pass(DAY); }), []); w.env.MOVES = 'files:all'; w.core((b) => says(b.area, 'on')); await w.open(); await w.pass(1000); assert.equal((await w.move())!.state, 'moved'); }
});
test('no longer allowed, once it’s moved: files stay and nothing’s asked, and a photo stops going both ways', async () => {
  const w = await stage('files:all,photo:all'); await w.open(); await w.pass(1000); assert.deepEqual([(await w.move())!.state, (await w.move('photo'))!.state], ['moved', 'moved']); w.env.MOVES = ''; const asks = await w.during(async () => { await w.open(); await w.pass(DAY); await w.open(); await w.pass(DAY); }); assert.deepEqual(asks, ['photo back']); assert.equal((await w.move())!.state, 'moved');
  // (and allowed again, each goes on)
  w.env.MOVES = 'files:all,photo:all'; assert.deepEqual(new Set(await w.during(async () => { await w.open(); await w.pass(2 * HOUR); })), new Set(['files here', 'photo here'])); assert.equal((await w.move('photo'))!.state, 'moved');
});
test('an account that has gone there: what moved stays, the photo stops, and what hadn’t moved says why', async () => {
  const w = await stage('files:all,photo:all'); await w.open(); await w.pass(1000); const { gen1: _, ...me } = w.me(); w.actors.acc_ada = { ...me, gen1gone: true }; const asks = await w.during(async () => { await w.open(); await w.pass(2 * DAY); }); assert.deepEqual(asks, ['photo back']); assert.equal((await w.move())!.state, 'moved'); assert.equal((await w.move())!.canGoBack, false);
  const x = await stage('files:ask'); x.core((b) => says(b.area, 'copying', { next: 60 })); await x.start(); await x.pass(1000); const { gen1: __, ...her } = x.me(); x.actors.acc_ada = { ...her, gen1gone: true }; await x.pass(HOUR); assert.deepEqual([(await x.move())!.state, (await x.move())!.parts[0]!.note], ['stuck', 'The older InFlite account has gone, so there’s nothing there to bring.']);
});
test('what core touched reaches their screens, by the timer and at an opening', async () => {
  const w = await stage('files:ask'), s = w.socket('acc_ada', 'ses_1'); await w.start(); await w.pass(MIN); const { DB } = w.env; assert.ok(DB); const real = w.env.CORE.call.bind(w.env.CORE); w.env.CORE.call = (async (c: Parameters<typeof real>[0]) => { const r = await real(c); return c.route === 'carry.run' && r.ok ? { ...r, touched: [{ space: 'acc_ada', kind: 'items', seq: 7 }] } : r; }) as typeof real;
  const told = () => JSON.stringify(s.said).split('"seq":7').length - 1 + JSON.stringify(s.said).split('items').length - 1; let n = told(); await w.pass(2 * MIN); await w.open(); await w.pass(1000); assert.ok(told() > n, 'at an opening'); n = told(); await w.pass(2 * HOUR); assert.ok(told() > n, 'and by the hour');
});
test('when they come, each timer they should have is there, and its work is done', async () => {
  // (through the account itself: `carry` for anyone who has the older InFlite, `weather` for anyone with a device to tell)
  const w = await stage('files:ask'), on = (n: string) => w.inner().due(n) !== undefined; await w.start(); await w.pass(2 * MIN); const set = new Map<string, number>(), inner = w.inner(), real = inner.timer.bind(inner); inner.timer = (n, at) => { if (at !== null) set.set(n, (set.get(n) ?? 0) + 1); real(n, at); };
  await w.env.DB.prepare("INSERT INTO devices (hash, account, access, name, sub, made) VALUES ('h', 'acc_ada', 'ses_1', 'Phone', '{}', 1)").run(); assert.deepEqual(await w.during(async () => { await w.open(); assert.ok(on('carry') && on('weather')); await w.pass(100); }), ['files here']); assert.ok(set.get('carry') && set.get('weather')); assert.deepEqual([on('carry'), on('weather')], [false, false], 'done, and let go of until they next come');
  // (someone new, with no device, has neither)
  const x = await stage('', { gen1: false }); await x.open(); assert.deepEqual(['carry', 'weather'].map((n) => x.inner().due(n)), [undefined, undefined]); await x.env.DB.prepare("INSERT INTO lost (account, hash, name, at) VALUES ('acc_ada', 'h', 'Phone', 1)").run(); await x.open(); assert.notEqual(x.inner().due('weather'), undefined, 'one that stopped by itself still counts');
});
