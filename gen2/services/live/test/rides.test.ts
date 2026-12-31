// The recordings behind what services list, and what's sent to them: a few at a time, behind everything that has to be on
// time. Core stands in here (its own part is 2.4-07's): it says what it wants, and hears how each one went.
import { mock, test } from 'node:test'; import assert from 'node:assert/strict';
import { Refused, SignedOut, TryLater, connector, fields, type Actor, type BodyOf, type Call, type Connector, type Recording } from '@inflite/contract';
import { event, tokens, world, type Answers } from './stand.ts';
const MIN = 60e3, HOUR = 60 * MIN, DAY = 24 * HOUR, iso = (t: number) => new Date(t).toISOString(), START = Date.parse('2026-12-20T08:00:00Z');
type Passed = BodyOf<'fitness.passed'>; type Got = { bytes: Uint8Array; kind: Recording; name?: string } | null;
interface Want { ref: string; starts: string; tries: number; due: number }
interface Send { item: string; due: number; tries: number }
type Inside = { timer(n: string, at: number | null): void; due(n: string): number | undefined };
const file = (s = 'x'): NonNullable<Got> => ({ bytes: new TextEncoder().encode(s), kind: 'fit' }), many = (n: number, o: Partial<Want> = {}): Want[] => Array.from({ length: n }, (_, i) => ({ ref: `r${i}`, starts: iso(START - i * DAY), tries: 0, due: 0, ...o }));

/** Fitness as the plan says core keeps it, and one or two services that have recordings. Its timers' own faults are said to nobody. */
async function riding(o: { want?: Want[]; send?: Send[]; core?: Answers; two?: boolean; at?: string } = {}) {
  const want: Record<string, Want[]> = { cloud: o.want ?? [], watch2: [] }, send = o.send ?? [], ingested: { ref: string; text: string; at: number }[] = [], passed: (Passed & { at: number })[] = [], asked: { ref: string; starts?: string; at: number }[] = []; let w!: Awaited<ReturnType<typeof world>>;
  const does: { record: (a: { ref: string; signal?: AbortSignal; api: { fetch(u: string): Promise<Response> } }) => Promise<Got>; upload: NonNullable<Connector['upload']> } = { record: async () => file(), upload: async (u) => ({ ref: `there-${u.id}` }) };
  w = await world({ at: o.at, core: {
    'fitness.wanted': (c) => { const b = c.body as unknown as { connector: string; limit: number }, now = w.now(), f = want[b.connector]!.filter((x) => x.due <= now), s = b.connector === 'cloud' ? send.filter((x) => x.due <= now) : []; return { fetch: f.slice(0, b.limit).map(({ ref, starts, tries }) => ({ ref, starts, tries })), send: s.map((x) => ({ item: x.item, title: 'Loop', sport: 'ride', indoor: false, kind: 'fit' })), more: f.length > b.limit }; },
    'fitness.ingest': (c) => { const q = c.query as unknown as { connector: string; ref: string }, l = want[q.connector]!; ingested.push({ ref: q.ref, text: new TextDecoder().decode((c as Call & { bytes: Uint8Array }).bytes), at: w.now() }); l.splice(l.findIndex((x) => x.ref === q.ref), 1); return new Response(JSON.stringify({ id: 'itm_1', fresh: true }), { headers: { 'x-inflite-after': encodeURIComponent(JSON.stringify({ touched: [{ space: 'acc_ada', kind: 'fitness' }], tell: [] })) } }); },
    'fitness.passed': (c) => { const b = c.body as unknown as Passed; passed.push({ ...b, at: w.now() }); const l: (Want | Send)[] = b.did === 'fetch' ? want[b.connector]! : send, i = l.findIndex((x) => ('ref' in x ? x.ref : x.item) === (b.ref ?? b.item)), x = l[i]!; if (b.again === undefined) l.splice(i, 1); else { x.due = w.now() + b.again * 1000; if (b.say) x.tries++; } return { ok: true }; },
    'fitness.out': (c) => new Response(`file of ${(c.params as unknown as { id: string }).id}`), ...o.core,
  } });
  const c = w.deps.connectors.find((x) => x.id === 'cloud')!; c.record = async (a) => { asked.push({ ref: a.ref, starts: (a as { starts?: string }).starts, at: w.now() }); return does.record(a); }; c.upload = (u) => does.upload(u);
  if (o.two) w.deps.connectors.push({ ...connector({ id: 'watch2', name: 'Other watch', kind: 'rides', gives: 'Rides', hosts: [], reads: ['activity'], signIn: fields({ id: 'key', label: 'Key', type: 'text' }), who: async () => 'Ada', pull: async () => ({ items: [], cursor: '1' }) }), record: async (a) => { asked.push({ ref: `w-${a.ref}`, at: w.now() }); return file(); } });
  const me = () => w.object('acc_ada').me as unknown as Inside;
  return { ...w, w, want, send, ingested, passed, asked, does, me, /** something new there, as a read of it finds */ async go() { await w.cloud(); await w.pass(1000); me().timer('rides', w.now()); await (me() as unknown as { plan(): Promise<void> }).plan(); }, ring: async () => { me().timer('rides', w.now()); await (me() as unknown as { plan(): Promise<void> }).plan(); } };
}
/** What a fault says goes nowhere, and is counted. */
async function quietly<T>(f: () => Promise<T>): Promise<T> { const log = console.error; console.error = () => {}; try { return await f(); } finally { console.error = log; } }

test('the newest first, twenty a turn, each handed to core as it came, until there are no more', async () => {
  const r = await riding({ want: many(45).reverse() }), n: number[] = []; r.want.cloud!.forEach((x) => { x.ref = x.ref.padStart(3, 'r'); }); r.does.record = async (a) => file(a.ref); await r.go();
  for (let i = 0; i < 4; i++) { await r.pass(0); n.push(r.ingested.length); await r.pass(3000); } assert.ok(n.every((x, i) => x - (n[i - 1] ?? 0) <= 20), n.join()); assert.equal(r.ingested.length, 45); assert.equal(new Set(r.ingested.map((x) => x.ref)).size, 45); for (const x of r.ingested) assert.equal(x.text, x.ref);
  const turn = r.asked.slice(0, 20).map((x) => x.starts!); assert.deepEqual(turn, [...turn].sort().reverse()); await r.pass(MIN); assert.equal(r.me().due('rides'), undefined, 'and then it’s quiet'); const q = r.w.asked('fitness.ingest')[0]!; assert.deepEqual({ ...q.query }, { connector: 'cloud', ref: r.ingested[0]!.ref, kind: 'fit' });
});
test('what several recordings changed is told once for each space and kind, and one without a number isn’t lost in one that has it', async () => {
  let n = 0; const r = await riding({ want: many(2), core: { 'fitness.ingest': (c) => { const l = r.want.cloud!, seq = ++n; l.splice(l.findIndex((x) => x.ref === (c.query as unknown as { ref: string }).ref), 1); return new Response('{"id":"itm_1","fresh":true}', { headers: { 'x-inflite-after': encodeURIComponent(JSON.stringify({ touched: [{ space: 'acc_ada', kind: 'items' }, { space: 'acc_ada', kind: 'items', seq }, { space: 'acc_ada', kind: 'fitness' }], tell: [] })) } }); } } });
  const s = r.socket('acc_ada', 'ses_1'); await r.go(); await r.pass(10e3); assert.equal(n, 2); const said = s.said.filter((x) => x.t === 'changed' && x.kind !== 'connections').map((x) => JSON.stringify(x)); assert.deepEqual(said.sort(), [{ t: 'changed', kind: 'fitness', space: 'me' }, { t: 'changed', kind: 'items', space: 'me' }, { t: 'changed', kind: 'items', space: 'me', seq: 2 }].map((x) => JSON.stringify(x)).sort());
});
test('a slow recording never holds up a reminder', async () => {
  let give!: () => void, rang = 0; const wait = new Promise<void>((f) => { give = f; }), r = await riding({ want: many(2), core: { 'day.alerts': () => { rang = r.now(); return { alerts: [], next: null }; } } }); r.does.record = async () => { await wait; return file(); }; (r.me() as unknown as { remember(k: string, v: string): void }).remember('devices', '1'); await r.go(); rang = 0;
  // (its own waits are run through, so that ten seconds of a service saying nothing aren't ten here)
  mock.timers.enable({ apis: ['setTimeout'] }); const pass = async (ms: number) => { let over = false; const p = r.pass(ms).finally(() => { over = true; }); while (!over) { mock.timers.tick(500); await new Promise((f) => setImmediate(f)); } return p; };
  try { await pass(0); assert.equal(r.asked.length, 1); const from = r.now(); r.me().timer('alerts', from + 4000); await pass(10e3); assert.ok(rang >= from + 4000 && rang <= from + 7000, `${rang - from}`); assert.equal(r.asked.length, 1, 'one at a time, however often it looks in'); assert.equal(r.ingested.length, 0); give(); await pass(6000); assert.equal(r.ingested.length, 2); } finally { mock.timers.reset(); }
});
test('one that fails is tried in an hour and the next day, and is passed over after that. Those behind it aren’t kept waiting', () => quietly(async () => {
  const r = await riding({ want: many(3) }); r.does.record = async (a) => { if (a.ref === 'r0') throw new Error('answered 500'); return file(); }; await r.go(); await r.pass(6000); assert.deepEqual(r.ingested.map((x) => x.ref), ['r1', 'r2']); await r.pass(3 * DAY);
  const mine = r.passed.map(({ at, ...p }) => ({ ...p, hours: Math.round((at - r.passed[0]!.at) / HOUR) })); assert.deepEqual(mine, [{ connector: 'cloud', ref: 'r0', did: 'fetch', ok: false, say: 'Cloud didn’t give its recording.', again: 3600, hours: 0 }, { connector: 'cloud', ref: 'r0', did: 'fetch', ok: false, say: 'Cloud didn’t give its recording.', again: 82800, hours: 1 }, { connector: 'cloud', ref: 'r0', did: 'fetch', ok: false, say: 'Cloud didn’t give its recording.', hours: 24 }]); assert.equal((await r.state('cloud')).state, 'on', 'and nothing’s the matter with the connection');
}));
test('one there’s no recording of is none, not a failure; one that can’t ever be read is passed over at once, saying why', () => quietly(async () => {
  const r = await riding({ want: many(3), core: {} }); r.does.record = async (a) => { if (a.ref === 'r1') throw new Refused('too_big', 'Its recording is too big: 25 MB is the most InFlite can read.'); return a.ref === 'r0' ? null : file(); }; await r.go(); await r.pass(9000);
  assert.deepEqual(r.passed.map(({ at: _, ...p }) => p), [{ connector: 'cloud', ref: 'r0', did: 'fetch', ok: true }, { connector: 'cloud', ref: 'r1', did: 'fetch', ok: false, say: 'Its recording is too big: 25 MB is the most InFlite can read.' }]); assert.deepEqual(r.ingested.map((x) => x.ref), ['r2']);
}));
test('a service that asks to be left is left, and that’s nobody’s failure; what’s in hand is asked for again after', async () => {
  const r = await riding({ want: many(5) }); let n = 0; r.does.record = async () => { if (++n === 2) throw new TryLater(660); return file(); }; await r.go(); await r.pass(10 * MIN); assert.equal(r.asked.length, 2); assert.deepEqual(r.passed.map(({ at: _, ...p }) => p), [{ connector: 'cloud', ref: 'r1', did: 'fetch', ok: false, again: 720 }]); await r.ring(); await r.pass(0); assert.equal(r.asked.length, 2, 'whoever asks'); await r.pass(5 * MIN); assert.equal(r.ingested.length, 5);
});
test('three failing one after another is the service: it’s left for half an hour, and the rest aren’t blamed', () => quietly(async () => {
  const r = await riding({ want: many(9) }); let up = false; r.does.record = async () => { if (!up) throw new Error('answered 500'); return file(); }; await r.go(); await r.pass(20 * MIN); assert.deepEqual([r.asked.length, r.passed.length], [3, 3]); up = true; await r.pass(12 * MIN); assert.equal(r.ingested.length, 6); await r.pass(HOUR); assert.equal(r.ingested.length, 9);
}));
test('one that’s been waited for and never came is that one’s failure, so it can’t hold up the rest for good', () => quietly(async () => {
  const r = await riding({ want: many(2) }); let at = 0; const real = r.w.deps.now; r.w.deps.now = () => real() + at; r.does.record = async (a) => { if (a.ref === 'r0') { at += 30e3; throw new TryLater(300); } return file(); }; await r.go(); await r.pass(MIN); assert.equal(r.passed[0]!.say, 'Cloud didn’t give its recording.'); assert.equal(r.passed[0]!.again, 3600); assert.deepEqual(r.ingested.map((x) => x.ref), ['r1']);
}));
test('pausing stops it part way: what was coming isn’t kept, nothing’s said to have failed, and it goes on when it’s started again', async () => {
  const r = await riding({ want: many(3) }); let slow = true, began!: () => void; const started = new Promise<void>((f) => { began = f; });
  r.web.answer = tokens((_, init) => slow ? new Promise((_, no) => { init.signal!.addEventListener('abort', () => { no(new Error('aborted')); }); began(); }) : new Response('x')); r.does.record = async (a) => file(await (await a.api.fetch('https://api.cloud.example/file')).text()); await r.go(); const p = r.pass(0); await started; await r.t.ok(r.ada, 'connections.set', { params: { id: 'cloud' }, body: { paused: true } }); await p; await r.pass(HOUR); assert.deepEqual([r.asked.length, r.ingested.length, r.passed.length], [1, 0, 0]); assert.equal(r.me().due('rides'), undefined);
  await r.t.ok(r.ada, 'connections.set', { params: { id: 'cloud' }, body: { paused: false } }); slow = false; await r.ring(); await r.pass(MIN); assert.equal(r.ingested.length, 3);
});
test('signed out there says so on the connection, once, and nothing is counted against a recording', async () => {
  const r = await riding({ want: many(2) }); r.does.record = async () => { throw new SignedOut(); }; await r.go(); await r.pass(HOUR); assert.equal(r.asked.length, 1); assert.equal(r.passed.length, 0); assert.equal((await r.state('cloud')).state, 'signed-out'); assert.equal(r.me().due('rides'), undefined);
});
test('nothing is told on a first read, however much it brings: open screens hear of it, and phones don’t', async () => {
  const r = await riding({ want: many(20) }), s = r.w.socket('acc_ada', 'ses_1'); await r.go(); s.said.length = 0; const pushes = r.queue.length; await r.pass(9000); assert.equal(r.ingested.length, 20); const heard = s.said.filter((n) => n.t === 'changed' && n.kind === 'fitness').length; assert.ok(heard >= 1 && heard <= 4, `${heard} for twenty`); assert.equal(r.queue.filter((q) => q.job.do === 'push').length, 0); assert.equal(r.queue.length, pushes);
});
test('while Fitness is being moved nothing is fetched and nothing sent, whoever asks', async () => {
  for (const [state, step] of [['moving', 'copy'], ['returning', 'copy'], ['waiting', 'copy']] as const) {
    const r = await riding({ want: many(2), send: [{ item: 'itm_a', due: 0, tries: 0 }] }), set = (sql: string) => r.env.DB.prepare(sql).run(); await set(`INSERT INTO moves (account, area, part, state, step, started) VALUES ('acc_ada', 'fitness', 'files', '${state}', '${step}', 1)`); await r.go(); await r.pass(0); await r.ring(); await r.pass(20 * MIN); assert.deepEqual([r.asked.length, r.w.asked('fitness.out').length, r.w.asked('fitness.wanted').length], [0, 0, 0], state);
    await set("UPDATE moves SET state = 'moved'"); await r.pass(6 * MIN); assert.equal(r.ingested.length, 2, 'and by itself once that’s done');
  }
});
test('while their Fitness is still the older one, core says so and nothing goes on', async () => {
  for (const code of ['cannot', 'not_found'] as const) { const r = await riding({ core: { 'fitness.wanted': () => { throw new Refused(code); } } }); await r.go(); await r.pass(DAY); assert.equal(r.asked.length, 0); assert.equal(r.me().due('rides'), undefined); }
});

test('what they’ve asked to send goes first, and core hears where it is there', async () => {
  const r = await riding({ want: many(1), send: [{ item: 'itm_a', due: 0, tries: 0 }, { item: 'itm_b', due: 0, tries: 0 }] }), sent: string[] = [], order: string[] = []; r.does.record = async () => { order.push('fetch'); return file(); }; r.does.upload = async (u) => { order.push(u.id); sent.push(`${u.title} ${u.kind} ${new TextDecoder().decode(u.bytes)}`); return { ref: '99', ...(u.id === 'itm_b' ? { had: true } : {}) }; }; await r.go(); await r.pass(9000);
  assert.deepEqual(order, ['itm_a', 'itm_b', 'fetch']); assert.deepEqual(sent, ['Loop fit file of itm_a', 'Loop fit file of itm_b']); assert.deepEqual(r.passed.map(({ at: _, ...p }) => p), [{ connector: 'cloud', item: 'itm_a', did: 'send', ok: true, to: '99', had: false }, { connector: 'cloud', item: 'itm_b', did: 'send', ok: true, to: '99', had: true }]);
});
test('without leave to add there it’s asked once, and each says what to do; what’s fetched goes on', async () => {
  const r = await riding({ want: many(1), send: ['itm_a', 'itm_b', 'itm_c'].map((item) => ({ item, due: 0, tries: 0 })) }); let n = 0; r.does.upload = async () => { n++; throw new Refused('not_allowed', 'Sign in to Cloud again.'); }; await r.go(); await r.pass(9000); assert.equal(n, 1); assert.deepEqual(r.passed.map((p) => [p.item, p.ok, p.say, p.again]), ['itm_a', 'itm_b', 'itm_c'].map((i) => [i, false, 'Sign in to Cloud again.', undefined])); assert.equal(r.ingested.length, 1);
});
test('a service that’s left alone over what’s fetched still gets what someone sends, and at once', async () => {
  const r = await riding({ want: many(3) }); r.does.record = async () => { throw new TryLater(10 * HOUR / 1000); }; await r.go(); await r.pass(5000); assert.equal(r.asked.length, 1); r.send.push({ item: 'itm_a', due: 0, tries: 0 }); await r.ring(); await r.pass(5000); assert.equal(r.passed.at(-1)!.to, 'there-itm_a'); await r.pass(9 * HOUR); assert.equal(r.asked.length, 1, 'and nothing’s fetched meanwhile');
  // (told to wait over one that’s sent, it’s left altogether)
  const s = await riding({ want: many(1), send: [{ item: 'itm_a', due: 0, tries: 0 }] }); s.does.upload = async () => { throw new TryLater(3600); }; await s.go(); await s.pass(50 * MIN); assert.equal(s.asked.length, 0); await s.pass(20 * MIN); assert.equal(s.ingested.length, 1);
});
test('one core gave out to send while that service was being read goes as soon as it’s free, not a quarter of an hour on', async () => {
  const r = await riding({ send: [] }), wanted = r.core['fitness.wanted']!; r.core['fitness.wanted'] = (c) => { const x = wanted(c) as { send: { item: string }[] }; for (const s of x.send) r.send.find((y) => y.item === s.item)!.due = r.now() + 15 * MIN; return x; };
  await r.go(); await r.pass(MIN); const runs = (r.me() as unknown as { runs: Set<object> }).runs, reading = { id: 'cloud', full: true, stop: new AbortController(), done: Promise.resolve() }; runs.add(reading); r.send.push({ item: 'itm_a', due: 0, tries: 0 }); await r.ring(); await r.pass(0); assert.deepEqual(r.passed.map(({ at: _, ...p }) => p), [{ connector: 'cloud', item: 'itm_a', did: 'send', ok: false, again: 0 }]);
  runs.delete(reading); await r.pass(MIN); assert.equal(r.passed.at(-1)!.to, 'there-itm_a');
});
test('one whose recording stops core short doesn’t hold up those behind it for ever; and one core never heard about is told again', () => quietly(async () => {
  const r = await riding({ want: many(3) }), core = r.env.CORE as unknown as { fetch(q: Request): Promise<Response> }, real = core.fetch.bind(core); core.fetch = async (q) => { if (decodeURIComponent(q.headers.get('x-inflite-call') ?? '').includes('"r0"')) throw new Error('Worker exceeded memory limit.'); return real(q); };
  await r.go(); await r.pass(5 * MIN); assert.deepEqual(r.ingested.map((x) => x.ref), ['r1', 'r2']); assert.deepEqual([r.passed[0]!.ref, r.passed[0]!.say, r.passed[0]!.again], ['r0', 'InFlite couldn’t read its recording.', 3600]);
  const s = await riding({ want: many(1) }), passed = s.core['fitness.passed']!; let away = true; s.does.record = async () => null; s.core['fitness.passed'] = (c) => { if (away) throw new Refused('source_down'); return passed(c); }; await s.go(); await s.pass(MIN); away = false; await s.pass(15 * MIN); assert.deepEqual([s.passed.length, s.passed[0]?.ok], [1, true]);
}));
test('one to send that wasn’t got to goes back to core, which gives each out only once a quarter of an hour, and so goes minutes later; and one that failed goes when it’s asked for again', () => quietly(async () => {
  const r = await riding({ send: [{ item: 'itm_a', due: 0, tries: 0 }, { item: 'itm_b', due: 0, tries: 0 }] }), wanted = r.core['fitness.wanted']!; let n = 0; r.core['fitness.wanted'] = (c) => { const x = wanted(c) as { send: { item: string }[] }; for (const s of x.send) r.send.find((y) => y.item === s.item)!.due = r.now() + 15 * MIN; return x; };
  r.does.upload = async (u) => { if (++n === 1) throw new TryLater(60); if (n === 2) throw new Refused('cannot', 'The file is malformed.'); return { ref: u.id }; }; await r.go(); await r.pass(5 * MIN); assert.equal(n, 3); assert.deepEqual(r.passed.map((p) => [p.ok, p.again]), [[false, 120], [false, 0], [false, undefined], [true, undefined]]); assert.equal(r.send.length, 0);
  const no = r.passed[2]!.item!; r.send.push({ item: no, due: 0, tries: 0 }); await r.ring(); await r.pass(0); assert.deepEqual([r.passed.at(-1)!.item, r.passed.at(-1)!.ok], [no, true]);
}));
test('something to send isn’t kept waiting a day behind a recording that is', () => quietly(async () => {
  const r = await riding({ want: many(1, { tries: 1 }) }); r.does.record = async () => { throw new Error('answered 500'); }; await r.go(); await r.pass(5000); assert.equal(r.passed[0]!.again, 82800); r.send.push({ item: 'itm_a', due: 0, tries: 0 }); await r.pass(HOUR); assert.equal(r.passed.at(-1)!.to, 'there-itm_a');
}));
test('and one they’ve just asked to send goes at once, whatever the next look was waiting for', () => quietly(async () => {
  const r = await riding({ want: many(1), core: { 'fitness.tick': () => ({ next: null }) } }); r.core['fitness.tick'] = () => ({ next: iso(r.now() + 6 * HOUR) }); r.does.record = async () => { throw new Error('answered 500'); }; await r.go(); await r.pass(5000); assert.ok(r.me().due('rides')! > r.now() + 50 * MIN); r.send.push({ item: 'itm_a', due: 0, tries: 0 });
  await (r.w.object('acc_ada').me as unknown as { run(a: string, op: string, args: unknown[]): Promise<unknown> }).run('acc_ada', 'tell', [[{ t: 'changed', kind: 'fitness', space: 'acc_ada' }]]); await r.pass(10e3); assert.equal(r.passed.at(-1)!.to, 'there-itm_a');
}));
test('core away for a moment loses nothing and blames nothing; one it can’t take is that one’s', () => quietly(async () => {
  let away = true; const got: string[] = [], r = await riding({ want: many(3) }), ingest = r.core['fitness.ingest']!; r.core['fitness.ingest'] = (c) => { const ref = (c.query as unknown as { ref: string }).ref; if (away) throw new Refused('source_down'); if (ref === 'r1') throw new Refused('bad_request', 'There’s nothing in that recording.'); got.push(ref); return ingest(c); };
  await r.go(); await r.pass(MIN); assert.deepEqual([r.asked.length, r.passed.length], [1, 0]); away = false; await r.pass(15 * MIN); assert.deepEqual(got.sort(), ['r0', 'r2']); assert.equal(r.passed.length, 1); assert.deepEqual([r.passed[0]!.ref, r.passed[0]!.ok, r.passed[0]!.again], ['r1', false, undefined]);
}));
test('one core goes on wanting, whatever it’s given, isn’t fetched round and round', async () => {
  const r = await riding({ want: many(1), core: { 'fitness.ingest': () => ({ id: 'itm_1', fresh: false }) } }); await r.go(); await r.pass(5 * MIN); assert.equal(r.asked.length, 1);
});
test('years of one service’s don’t keep another’s waiting, nor what’s new there', async () => {
  const r = await riding({ want: many(60), two: true }); r.want.watch2 = many(20); await r.t.ok(r.ada, 'connections.start', { params: { id: 'watch2' }, body: { fields: { key: 'k' } } }); let pulls = 0; r.w.does.pull = async () => { pulls++; return { items: [event(`e${pulls}`)], cursor: String(pulls) }; }; await r.go(); await r.pass(7000); assert.ok(r.asked.some((a) => a.ref.startsWith('w-')) && r.asked.some((a) => !a.ref.startsWith('w-')), 'turn and turn about');
  r.want.cloud!.push(...many(400).map((x) => ({ ...x, ref: `m${x.ref}` }))); const before = pulls; await r.ring(); await r.t.ok({ ...r.ada, via: 'system' } as Actor, 'live.sync'); await r.pass(HOUR); assert.ok(pulls > before); assert.equal(r.want.cloud!.length, 0);
});
test('that a ride’s on its way, waits again or can’t go is told to open pages as it happens', async () => {
  const touched = [{ space: 'acc_ada', kind: 'fitness' as const }], did: string[] = [], as = (what: string, body: object) => { did.push(what); return { ok: true, body, touched, tell: [] }; };
  const r = await riding({ core: { 'fitness.wanted': () => as('wanted', { fetch: did.includes('passed') ? [] : [{ ref: 'r0', starts: null, tries: 0 }], send: [], more: false }), 'fitness.passed': () => as('passed', { ok: true }) } as never }); r.does.record = async () => null;
  const s = r.socket('acc_ada', 'ses_1'), heard = () => s.said.filter((x) => x.t === 'changed' && x.kind === 'fitness').length; await r.go(); await r.pass(10e3); assert.ok(did.includes('wanted') && did.includes('passed'), did.join()); assert.equal(heard(), did.length);
});
