import { after, before, test } from 'node:test'; import assert from 'node:assert/strict'; import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join, resolve } from 'node:path';
import { build } from 'esbuild'; import { Miniflare, convertV4MiniflareOptions } from 'miniflare'; import type { Actor } from '@inflite/contract'; import { gen1Fetch, gen1Json } from '@inflite/server'; import { testActor } from '@inflite/server/testing.ts';
import { adoptable, aliveOf } from '../../services/identity/src/gen1.ts'; import type { Env as Identity } from '../../services/identity/src/env.ts'; import { join as joins, who, world } from '../../services/identity/test/support/people.ts';
import { GEN2_KEY } from '../../services/identity/test/support/gen1.ts'; import { siteOf, type Run } from '../cloud.mjs'; import { PRACTICE } from '../doors.mjs'; import { areas, listed, mark } from '../older/gather.mjs'; import { json, memory, older, signedOut, TABLE, WAYS, type Area, type Said } from '../older/index.mjs'; import { asked, practise, run, RUN, send, words } from '../practice.mjs'; import { jsonc } from '../source.mjs';

const KEY = 'a-key-for-tests-only-0123456789abcdef', PUB = { kty: 'EC', crv: 'P-256', x: 'x', y: 'y' }, folder = resolve(import.meta.dirname, '../older');
/** An area as they're written: notes with numbered versions, and a way of its own to go wrong. */
interface Note { title: string; version: number }
const notes: Area = {
  async answers(r, state) {
    const u = new URL(r.url), id = /^\/api\/account\/today\/notes(?:\/(\w+))?$/.exec(u.pathname); if (!id) return null; const p = state.who(r); if (!p) return signedOut();
    if (!id[1]) return json({ notes: state.wrong('empty') ? [] : state.list<Note>(`${p.who}/`).map(([k, n]) => ({ id: k.split('/')[1], ...n })) });
    const at = `${p.who}/${id[1]}`, now = state.get<Note>(at), b = await r.json() as Note; if (b.title === 'break') { state.put(at, { title: 'half done', version: 99 }); throw new Error('it broke'); } if ((now?.version ?? 0) !== b.version) return json({ error: 'changed' }, 409);
    state.put(at, { title: b.title, version: b.version + 1 }); return json({ version: b.version + 1 });
  },
  seed(state) { for (let i = 1; i <= 3; i++) state.put(`maya/n${i}`, { title: `Note ${i}`, version: 1 }); state.put('tom/n1', { title: 'Tom’s', version: 1 }); return 'three notes for Maya and one for Tom'; },
  later(state) { state.put('maya/n4', { title: 'Late', version: 1 }); state.delete('maya/n1'); },
  holds: (state) => ({ 'Maya’s notes': state.list('maya/').length, 'Tom’s notes': state.list('tom/').length }), ways: { empty: 'gives an empty list' },
};
const stand = (o: Parameters<typeof older>[1] = {}) => older({ notes }, { key: KEY, ...o }), full = async (o?: Parameters<typeof older>[1]) => { const g = stand(o); await g.order({ area: 'notes', do: 'fill' }); return g; };
const as = async (g: ReturnType<typeof stand>, one: 'maya' | 'tom' | 'ada' = 'maya'): Promise<Actor> => testActor({ gen1: await g.as(one) });
const ask = (g: ReturnType<typeof stand>, a: Actor | null, path = '', init?: RequestInit) => gen1Fetch({ GEN1: g }, a, 'account', `/api/account/today/notes${path}`, init), titles = async (g: ReturnType<typeof stand>, a: Actor) => (await (await ask(g, a)).json() as { notes: Note[] }).notes.map((n) => n.title), save = (title: string, version: number): RequestInit => ({ method: 'PUT', body: JSON.stringify({ title, version }) });
const bridge = async (g: ReturnType<typeof stand>, path: string, body: object, key = KEY) => { const r = await g.fetch(`https://account.inflite.ai/api/account/gen2/${path}`, { method: 'POST', body: JSON.stringify(body), headers: { 'x-gen2-key': key } }); return { status: r.status, ...await r.json() } as Record<string, unknown>; };

/* ---- who's there ---- */
test('someone who joins as Maya has her things there, and anyone else has an account with nothing', async () => {
  const g = await full(), env = { GEN1: g, GEN2_KEY: KEY } as unknown as Identity; const id = crypto.randomUUID(), sam = crypto.randomUUID();
  assert.deepEqual(await bridge(g, 'create', { id, name: 'Maya Lindqvist', pub: PUB }), { status: 201, id, handle: 'maya' }); assert.equal((await bridge(g, 'create', { id: sam, name: 'Sam', pub: PUB })).status, 201);
  assert.equal((await bridge(g, 'create', { id, name: 'Maya', pub: PUB })).status, 200, 'asked again'); assert.equal((await bridge(g, 'create', { id, name: 'Maya', pub: { ...PUB, x: 'z' } })).status, 409, 'with another key');
  const session = async (who: string) => { const s = await bridge(g, 'session', { id: who, proved: true }) as unknown as { cookie: string; bearer: string }; assert.match(s.cookie, /^[A-Za-z0-9_-]{20,100}$/); return testActor({ gen1: { id: who, cookie: s.cookie, bearer: s.bearer } }); }, a = await session(id);
  assert.equal((await titles(g, a)).length, 3); assert.deepEqual(await titles(g, await session(sam)), []); assert.deepEqual(await bridge(g, 'session', { id, had: a.gen1!.bearer }), { status: 200, same: true, passkeys: [] });
  const fresh = async () => (await adoptable(env, { cookie: a.gen1!.cookie }))!.authAt, was = await fresh(); await new Promise((ok) => setTimeout(ok, 5)); await bridge(g, 'session', { id, had: a.gen1!.bearer }); assert.equal(await fresh(), was); await bridge(g, 'session', { id, had: a.gen1!.bearer, proved: true }); assert.ok(await fresh() > was, 'shown again that it’s her, so it’s as fresh there');
  assert.equal((await adoptable(env, { cookie: a.gen1!.cookie }))?.id, id); assert.deepEqual(await aliveOf(env, [id, 'nobody']), { alive: [id], deleting: [], gone: ['nobody'] });
  await bridge(g, 'rename', { id: sam, name: 'Tom' }); assert.deepEqual(await titles(g, await session(sam)), ['Tom’s'], 'called Tom from now on, so has his'); const there = await g.order({ area: 'notes', do: 'back' }); assert.deepEqual(there.people, { maya: true, tom: true, ada: false });
  await bridge(g, 'end', { id }); assert.equal((await ask(g, a)).status, 401); assert.deepEqual(await bridge(g, 'session', { id, had: a.gen1!.bearer }), { status: 200, ended: true, passkeys: [] });
  assert.equal((await bridge(g, 'remove', { id })).removed, true); assert.equal((await bridge(g, 'session', { id })).field, 'account'); assert.equal((await bridge(g, 'remove', { id: (await g.as('ada')).id })).removed, false, 'one made there is never removed from here');
});
test('no two go by the same name in Chat, whoever’s come and gone', async () => {
  const g = await full(), join = async (id = crypto.randomUUID()) => ({ id, handle: (await bridge(g, 'create', { id, name: '…', pub: PUB })).handle }), a = await join(), b = await join(); await bridge(g, 'remove', { id: a.id }); assert.equal(new Set([b.handle, (await join()).handle, (await join()).handle]).size, 3);
});
test('identity itself, bound to it, joins someone and is told of their account there', async () => {
  const g = await full({ key: GEN2_KEY }), w = world({ gen1: g as unknown as Identity['GEN1'] }), a = await who(w, await joins(w, 'Maya')); assert.ok(a.gen1?.cookie); assert.equal((await titles(g, a)).length, 3);
});
test('without the key two of them share, nothing’s said about anyone', async () => {
  const g = stand(); assert.equal((await bridge(g, 'alive', { ids: ['a'] }, 'another')).status, 401); assert.match(Object.keys(g.noted())[0]!, /another GEN2_KEY/); assert.equal((await bridge(stand({ key: undefined }), 'alive', { ids: ['a'] })).status, 404); assert.equal((await bridge(g, 'alive', {})).status, 400);
});
test('a cookie it never gave is nobody’s and isn’t kept, and one person’s cookie isn’t good for another', async () => {
  const kept = memory(), g = await full({ store: kept }), a = await as(g), real = 'c'.repeat(43); assert.equal((await ask(g, testActor({ gen1: { id: a.gen1!.id, cookie: real } }))).status, 401); assert.deepEqual(await adoptable({ GEN1: g, GEN2_KEY: KEY } as unknown as Identity, { cookie: real }), null); assert.ok(!JSON.stringify(kept.list('')).includes(real));
  assert.equal((await ask(g, testActor({ gen1: { ...a.gen1!, id: 'someone-else' } }))).status, 401); assert.equal((await ask(g, null)).status, 401);
});

/* ---- an area ---- */
test('filled, changed later, looked at after, and filled afresh', async () => {
  const g = stand(); await assert.rejects(g.order({ area: 'notes', do: 'late' }), /Fill it first/); const f = await g.order({ area: 'notes', do: 'fill' }); assert.equal(f.words, 'three notes for Maya and one for Tom'); assert.deepEqual(f.holds, { 'Maya’s notes': 3, 'Tom’s notes': 1 });
  const a = await as(g); await ask(g, a, '/n5', save('Written there', 0)); await g.order({ area: 'notes', do: 'late' }); assert.deepEqual(await titles(g, a), ['Note 2', 'Note 3', 'Late', 'Written there']);
  const b = await g.order({ area: 'notes', do: 'back' }); assert.deepEqual([b.holds!['Maya’s notes'], b.first!['Maya’s notes']], [4, 3]); await g.order({ area: 'notes', do: 'fill' }); assert.deepEqual(await titles(g, a), ['Note 1', 'Note 2', 'Note 3']); await assert.rejects(g.order({ area: 'toys', do: 'fill' }), /part for toys/);
});
test('two at once with the same version: one is told it changed', async () => { const g = await full(), a = await as(g); assert.deepEqual((await Promise.all([ask(g, a, '/n1', save('A', 1)), ask(g, a, '/n1', save('B', 1))])).map((r) => r.status), [200, 409]); });
test('it goes wrong in each way, after as many as it’s told, until it’s put back', async () => {
  const g = await full(), a = await as(g); await g.order({ area: 'notes', do: 'stop', after: 2 }); assert.deepEqual([(await ask(g, a)).status, (await ask(g, a)).status, (await ask(g, a)).status, (await ask(g, a)).status], [200, 200, 503, 503]); await g.order({ area: 'notes', do: 'back' }); assert.equal((await ask(g, a)).status, 200);
  const once = async (as: string, init?: RequestInit) => { await g.order({ area: 'notes', do: 'stop', as, after: 0, times: 1 }); return ask(g, a, init ? '/n1' : '', init); };
  for (const s of [401, 409, 429, 503]) { assert.equal((await once(String(s), save('Never', 1))).status, s); assert.equal((await titles(g, a))[0], 'Note 1', `refused with ${s}, so nothing changed`); }
  await assert.rejects((await once('half')).json()); assert.equal((await once('lost', save('Done all the same', 1))).status, 504); assert.equal((await titles(g, a))[0], 'Done all the same'); assert.deepEqual(await (await once('empty')).json(), { notes: [] }); assert.equal((await titles(g, a)).length, 3);
  const quiet = older({ quiet: { answers: () => new Response(null, { status: 204 }), seed() {}, later() {} } }); await quiet.order({ area: 'quiet', do: 'fill' }); await quiet.order({ area: 'quiet', do: 'stop', as: 'half', after: 0 }); assert.equal((await quiet.fetch('https://account.inflite.ai/api/x')).status, 204, 'nothing has no half');
  await g.order({ area: 'notes', do: 'stop', after: 0 }); await g.order({ area: 'notes', do: 'fill' }); assert.equal((await ask(g, a)).status, 200, 'filled afresh, it answers');
  await assert.rejects(g.order({ area: 'notes', do: 'stop', as: 'toString' }), /empty, 401|401.*empty/); assert.deepEqual(Object.keys(WAYS).sort(), ['401', '409', '429', '503', 'half', 'lost']);
});
test('only what an area answers counts, and only it goes wrong', async () => {
  const other: Area = { answers: (r) => new URL(r.url).pathname === '/api/weather/me' ? json({ ver: 1 }) : null, seed() {}, later() {} }, g = older({ notes, other }, { key: KEY }), a = await as(g); await g.order({ area: 'notes', do: 'fill' }); await g.order({ area: 'notes', do: 'stop', after: 1 });
  for (let i = 0; i < 3; i++) assert.deepEqual(await gen1Json({ GEN1: g }, a, 'weather', '/api/weather/me'), { ver: 1 }); assert.equal((await ask(g, a)).status, 200); await assert.rejects(gen1Json({ GEN1: g }, a, 'account', '/api/account/today/notes'), { code: 'source_down' });
});
test('one that breaks keeps none of what it began, and it’s said; so is an address nothing answers, which is never “not found”', async () => {
  const g = await full(), a = await as(g); assert.equal((await ask(g, a, '/n1', save('break', 1))).status, 500); assert.equal((await titles(g, a))[0], 'Note 1'); await assert.rejects(gen1Json({ GEN1: g }, a, 'account', '/api/account/today/boot/0123456789abcdef0123456789abcdef'), { code: 'source_down' });
  const said = await g.order({ area: 'notes', do: 'back' }); assert.deepEqual(Object.keys(said.noted), ['notes broke at PUT /api/account/today/notes/n1: it broke', 'Nothing here answers GET /api/account/today/boot/…']); assert.deepEqual(g.noted(), {}, 'and once');
});
test('nothing is kept that the Worker’s own store would refuse, or that a caller can change afterwards', async () => {
  const g = stand(), s = g.state('notes'), o = { a: [1] }; s.put('o', o); o.a.push(2); s.get<typeof o>('o')!.a.push(3); assert.deepEqual(s.get('o'), { a: [1] }); s.put('a', 1); assert.deepEqual(s.list().map(([k]) => k), ['a', 'o'], 'in order');
  // (it keeps two bytes for each letter once one of them is past Latin, nine for a part of a number, and bytes as they are. On this machine it keeps more than it would there)
  const fill = (v: unknown) => older({ big: { answers: () => null, seed: (st) => { st.put('file', v); }, later() {} } }).order({ area: 'big', do: 'fill' });
  for (const v of [new Uint8Array(2_000_000), 'a'.repeat(2_000_000), '’'.repeat(1_100_000), { words: `${'a'.repeat(1_100_000)}’` }, Array.from({ length: 250_000 }, () => 1.5)]) await assert.rejects(fill(v), /too big to keep/); for (const v of ['é'.repeat(1_800_000), { name: 'a.jpg', bytes: new Uint8Array(1_800_000) }, { bytes: new ArrayBuffer(1_800_000) }]) await fill(v);
});

/* ---- the areas that are here, and the Worker's file ---- */
test('the page of notices is one, with every area’s own part of it, and each is turned off by itself', async () => {
  const g = older(await areas(), { key: KEY }), a = await as(g); for (const area of ['weather', 'fitness', 'money']) await g.order({ area, do: 'fill' });
  interface Page { weather: { brief: object | null; briefAt: string; places: { rain: boolean }[]; solar: { alert: boolean } }; fitness: { on: number; morning: boolean; at: number | null }; today: { on: boolean; at: number }; markets: { wrap: boolean; off: boolean } } const page = (body?: object) => gen1Json<Page>({ GEN1: g }, a, 'account', '/api/account/today/notify', body && { method: 'PATCH', body: JSON.stringify(body) });
  const was = await page(); assert.deepEqual([was.weather.briefAt, !!was.weather.brief, was.weather.solar.alert, was.fitness, was.today.on, was.markets.off], ['06:45', true, true, { on: 0, morning: true, at: null }, false, false]);
  await page({ fitness: { morning: false } }); await page({ weather: { brief: null, email: { brief: false } }, today: { on: false } }); await page({ markets: { alerts: false, wrap: false } });
  const now = await page(); assert.deepEqual([now.weather.brief, now.fitness.morning, now.today.on, now.markets.off, now.markets.wrap], [null, false, false, true, false]); assert.equal(now.weather.places.filter((p) => p.rain).length, 1, 'rain is a switch of its own');
  await g.order({ area: 'money', do: 'stop', as: '503', after: 0 }); await assert.rejects(page()); await g.order({ area: 'money', do: 'stop', as: 'half', after: 0 }); await assert.rejects(page()); await g.order({ area: 'money', do: 'back' }); assert.equal((await page()).fitness.morning, false);
});
test('every area here is whole, fills, changes, and can be put back', async () => {
  const all = await areas(), g = older(all, { key: KEY }); for (const [name, a] of Object.entries(all)) { for (const f of ['answers', 'seed', 'later'] as const) assert.equal(typeof a[f], 'function', `${name} has no ${f}`); for (const d of ['fill', 'late', 'back'] as const) await g.order({ area: name, do: d }); }
  const dir = mkdtempSync(join(tmpdir(), 'older-')); try { writeFileSync(join(dir, 'one.mjs'), 'export const answers = () => null;'); writeFileSync(join(dir, 'tool.mjs'), 'export const other = 1;'); assert.deepEqual(Object.keys(await areas(dir)), ['one']); } finally { rmSync(dir, { recursive: true }); }
});
test('it’s staging’s alone, has only the addresses that are practised with, and writes no request down', () => {
  const c = jsonc(readFileSync(join(folder, 'wrangler.jsonc'), 'utf8')) as Record<string, unknown> & { compatibility_date: string; d1_databases: { database_name: string }[] }; assert.match(c.name as string, /^inflite2-next-/); assert.ok(c.d1_databases.every((d) => d.database_name.startsWith('inflite2-next-')));
  assert.deepEqual([c.workers_dev, c.preview_urls, c.route, c.env, c.services], [false, false, undefined, undefined, undefined]); assert.deepEqual((c.routes as { pattern: string }[]).map((r) => JSON.stringify(r)).sort(), [...new Set(Object.values(PRACTICE).flatMap((d) => d.wide.map(([p]) => p.split('/')[0]!)))].map((pattern) => JSON.stringify({ pattern, custom_domain: true })).sort()); assert.deepEqual(c.observability, { enabled: true, logs: { invocation_logs: false } });
  assert.equal(c.compatibility_date, (jsonc(readFileSync(resolve(folder, '../../services/web/wrangler.jsonc'), 'utf8')) as typeof c).compatibility_date);
});

/* ---- the command ---- */
const site = siteOf('next'), known = ['files', 'notes'], ok = (out: unknown = []) => ({ ok: true, out: JSON.stringify(out), err: '' }), no = (err: string) => ({ ok: false, out: '', err });
test('it’s told what to do in words that can’t be mistaken, and only for staging', () => {
  const a = (s: string) => asked(s.split(' ').filter(Boolean), known);
  assert.deepEqual(a('notes --env next'), { area: 'notes', do: 'fill' }); assert.deepEqual(a('photo late --env next'), { area: 'photo', do: 'late' }); assert.deepEqual(a('--env next notes stop --as 429 --after 0 --times 2'), { area: 'notes', do: 'stop', as: '429', after: 0, times: 2 }); assert.deepEqual(a('send --env next --go'), { send: true, go: true });
  for (const [s, why] of [['notes', /only ever practised on staging/], ['notes --env live', /only ever practised on staging/], ['--env next', /Say what to practise\. There’s files, notes and photo/], ['toys --env next', /nothing to practise for toys/], ['notes go --env next', /late, stop or back/], ['notes toString --env next', /late, stop or back/], ['notes late more --env next', /late, stop or back/],
    ['notes --go --env next', /Only send/], ['notes late --after 2 --env next', /are for stop/], ['notes stop --after x --env next', /how many after --after/], ['notes stop --times 0 --env next', /how many after --times/], ["notes stop --as a'b --env next", /Say how/], ['notes --force --env next', /--force isn’t/]] as const) assert.throws(() => a(s), why, s);
});
test('giving the address is practised from a list', () => {
  const a = (l: string) => asked(l.split(' '), [...known, 'pages']); assert.deepEqual(a('home --env next'), { home: 'list' }); assert.deepEqual(a('home done --env next'), { home: 'done' }); for (const l of ['home stop --env next', 'home done now --env next', 'home --after 2 --env next']) assert.throws(() => a(l), /After home/); assert.throws(() => a('home'), /only ever practised on staging/);
  assert.match(run(), /Giving 1\.2-next\.inflite\.ai to InFlite 2/); assert.ok(RUN.flatMap(([, l]) => l).every((x) => run().includes(`  [ ] ${x}.\n`)));
});
/** Cloudflare's database, with the stand-in at the other end of it. `late`: how many times it's looked for before it answers. */
const cloud = (g: ReturnType<typeof stand>, late = 0) => {
  const did: string[] = [], said = new Map<string, string | null>(); const run: Run = async (s, at, args) => {
    assert.deepEqual([s.env, at, ...args.slice(0, 5)], ['', '../tools/older', 'd1', 'execute', 'DB', '--remote', '--json']); const sql = args.at(-1)!; did.push(sql);
    const put = /INSERT INTO asked \(id, what, at\) VALUES \('([\w-]+)', '(.*)', \d+\)$/.exec(sql); if (put) { said.set(put[1]!, JSON.stringify(await g.order(JSON.parse(put[2]!)).then((x) => ({ made: 'now', ...x }), (e: Error) => ({ made: 'now', cannot: e.message })))); return ok(); }
    return ok([{ results: [{ said: late-- > 0 ? null : said.get(/id = '([\w-]+)'/.exec(sql)![1]!) }] }]);
  }; return { did, run };
};
const go = async (o: Parameters<typeof practise>[1], run: Run, more = {}) => { const lines: string[] = [], out = await practise(site, o, { run, say: (l) => lines.push(l), made: 'now', every: 1, ...more }); return { out, said: lines.join('\n') }; };
test('it leaves what’s asked, waits for it, and says what there is and what to do next', async () => {
  const g = stand(), c = cloud(g, 2), f = await go({ area: 'notes', do: 'fill' }, c.run); assert.ok(f.out); assert.ok(c.did[0]!.startsWith(TABLE)); assert.equal(c.did.length, 4);
  assert.match(f.said, /Filled notes: three notes for Maya and one for Tom/); assert.match(f.said, /Maya’s notes {2}3\n {2}Tom’s notes {3}1/); assert.match(f.said, /Nobody has joined as Maya, Tom or Ada/); assert.match(f.said, /Now move it at https:\/\/2-next\.inflite\.ai\/settings\/moved/); assert.doesNotMatch(f.said, /isn’t what’s here/);
  await bridge(g, 'create', { id: crypto.randomUUID(), name: 'Maya', pub: PUB }); await go({ area: 'notes', do: 'late' }, c.run); await g.fetch('https://account.inflite.ai/api/x'); await g.fetch('https://account.inflite.ai/api/x');
  const b = await go({ area: 'notes', do: 'late' }, c.run, { made: 'since' }); assert.match(b.said, /Changed a few things there/); assert.match(b.said, /Maya has joined\. Nobody has joined as Tom or Ada/); assert.match(b.said, /Nothing here answers GET \/api\/x \(2 times\)/); assert.match(b.said, /What’s on staging isn’t what’s here/);
  g.state('notes').put('tom/n2', { title: 'More', version: 1 }); assert.match((await go({ area: 'notes', do: 'back' }, c.run)).said, /Tom’s notes {3}2 {2}\(1\)/); const s = await go({ area: 'notes', do: 'stop', after: 1, times: 1, as: 'half' }, c.run); assert.match(s.said, /After 1 more answer for notes, it gives half an answer, once\./); assert.match((await go({ area: 'notes', do: 'stop', after: 0 }, c.run)).said, /From the next thing it’s asked for notes, it stops answering\./);
});
test('when it can’t, it says why and what to do', async () => {
  assert.match((await go({ area: 'notes', do: 'fill' }, async () => no("Couldn't find a D1 DB named 'inflite2-next-gen1'"))).said, /isn’t on staging yet\. To put it there: node tools\/practice\.mjs send/); const off = await go({ area: 'notes', do: 'fill' }, async () => no('Offline.')); assert.ok(!off.out); assert.match(off.said, /Offline\.\nNothing was changed/);
  const c = cloud(stand(), 99), r = await go({ area: 'notes', do: 'fill' }, c.run, { tries: 3 }); assert.ok(!r.out); assert.match(r.said, /It hasn’t answered/); let n = 0; assert.match((await go({ area: 'notes', do: 'fill' }, async () => n++ ? no('Offline.') : ok(), { tries: 2 })).said, /its answer couldn’t be read/);
  const x = await go({ area: 'notes', do: 'late' }, cloud(stand()).run); assert.ok(!x.out); assert.match(x.said, /Fill it first/);
});
test('it says when an area can’t be moved on staging yet', () => {
  const said: Said = { area: 'files', did: 'fill', words: null, holds: null, first: null, people: { maya: true, tom: true, ada: true }, noted: {} }, at = (MOVES?: string) => words({ ...site, services: { ...site.services, live: { ...site.services.live!, vars: MOVES === undefined ? {} : { MOVES } } } }, said, { area: 'files', do: 'fill' });
  assert.match(at(), /Add files:must to MOVES/); assert.match(at('diary:ask'), /Add files:must/); assert.doesNotMatch(at('diary:ask, files:ask'), /MOVES/); assert.match(at(), /Maya, Tom and Ada have joined\.\n/);
  assert.match(words(site, { ...said, area: 'photo' }, { area: 'photo', do: 'fill' }), /^Filled photo, with files, which it’s part of\./);
});
test('where it has to come there’s nothing to press and no going back, so neither’s asked of whoever practises', () => {
  const said = (area: string, did: Said['did']) => words(site, { area, did, words: null, holds: null, first: null, people: { maya: true, tom: true, ada: true }, noted: {} }, { area, do: did });
  for (const area of ['diary', 'chat', 'mail']) for (const did of ['fill', 'late', 'stop', 'back'] as const) assert.doesNotMatch(said(area, did), /move it|going back|once the owner says|isn’t turned on/, `${area}, ${did}`);
  assert.match(said('diary', 'fill'), /Now open InFlite as each of them\. It comes by itself, and https:\/\/2-next\.inflite\.ai\/settings\/moved says how far it’s got\./); assert.match(said('chat', 'fill'), /Everyone’s move at one moment, once nobody’s missing\./); assert.match(said('diary', 'back'), /nothing should be there twice/);
});
test('sending it says what it would do, stops for what’s missing, and changes nothing until it can be built', async () => {
  const trial = async (o: { dbs?: string[]; has?: (at: string) => string[] | null; bad?: string; go?: boolean } = {}) => {
    const did: string[] = [], lines: string[] = [], run: Run = async (s, at, args) => { const line = args.join(' '); if (line.startsWith('d1 list')) return ok((o.dbs ?? ['inflite2-next-gen1']).map((name) => ({ name }))); if (line.startsWith('secret list')) { assert.equal(s.env, at === '../tools/older' ? '' : 'next'); const h = o.has ? o.has(at) : ['GEN2_KEY']; return h ? ok(h.map((name) => ({ name }))) : no('This Worker does not exist on your account. [code: 10007]'); } did.push(line); return o.bad && line.includes(o.bad) ? no('It broke.') : ok(); };
    return { out: await send(site, { run, say: (l) => lines.push(l), go: o.go ?? true }), did, said: lines.join('\n') };
  };
  const plan = await trial({ go: false }); assert.deepEqual(plan.did, []); assert.match(plan.said, /Add --go to do it/); const fine = await trial(); assert.ok(fine.out); assert.deepEqual(fine.did, ['deploy --dry-run', 'deploy --dry-run --config wrangler-router.jsonc', 'deploy --message The stand-in for InFlite 1.0', 'deploy --config wrangler-router.jsonc --message The practice router']);
  const lacks = await trial({ dbs: [], has: (at) => at === 'core' ? ['GEN2_KEY'] : at === 'web' ? [] : null }); assert.ok(!lacks.out); assert.deepEqual(lacks.did, []); assert.match(lacks.said, /d1 create inflite2-next-gen1/); assert.match(lacks.said, /isn’t set for the stand-in, web, identity and live/); const bad = await trial({ bad: '--dry-run' }); assert.deepEqual([bad.out, bad.did.length], [false, 1]); assert.match(bad.said, /It broke\.\nNothing was changed/);
  assert.match((await trial({ bad: '--message' })).said, /still running/);
});

/* ---- the Worker, on workerd ---- */
let mf: Miniflare, dir: string;
const start = async () => {
  const names = { [join(folder, 'dist/areas.mjs')]: `import * as a0 from './notes.mjs';\n${listed([], 'now').replace('{  }', '{ notes: a0 }')}` }, area = `import { json, signedOut } from ${JSON.stringify(join(folder, 'index.mjs'))};
    export const answers = (r, s) => { const p = s.who(r); if (new URL(r.url).pathname !== '/api/count') return null; if (!p) return signedOut(); const n = s.get('n') + 1; s.put('n', n); return json({ n, of: s.list('m/').length }); };
    export const seed = (s) => { s.put('n', 0); for (let i = 0; i < 1500; i++) s.put('m/' + i, { i }); return 'fifteen hundred'; }; export const later = (s) => { s.put('n', s.get('n') + 100); };`;
  const out = await build({ entryPoints: [join(folder, 'worker.ts')], bundle: true, write: false, format: 'esm', target: 'es2024', external: ['cloudflare:*'], plugins: [{ name: 'areas', setup(b) { b.onResolve({ filter: /dist\/areas\.mjs$|^\.\/notes\.mjs$/ }, (a) => ({ path: join(folder, 'dist', a.path.split('/').at(-1)!), namespace: 'made' })); b.onLoad({ filter: /./, namespace: 'made' }, (a) => ({ contents: a.path.endsWith('notes.mjs') ? area : Object.values(names)[0]!, loader: 'js', resolveDir: folder })); } }] });
  const m = new Miniflare(convertV4MiniflareOptions({ port: 0, cf: false, telemetry: { enabled: false }, resourcePersistencePath: dir, workers: [{ name: 'gen1', modules: true, script: out.outputFiles[0]!.text, compatibilityDate: '2026-10-01', bindings: { GEN2_KEY: KEY }, d1Databases: { DB: 'asked' }, durableObjects: { OLDER: { className: 'Older', useSQLite: true } } }] })); await m.ready; return m;
};
before(async () => { dir = mkdtempSync(join(tmpdir(), 'older-')); mf = await start(); }); after(async () => { await mf?.dispose(); rmSync(dir, { recursive: true, force: true }); });
test('on a real Worker: what’s left in its database is done once, whoever looks, and is still so when it starts again', async () => {
  const get = async (path: string, init?: object) => await (await mf.getWorker('gen1')).fetch(`https://account.inflite.ai${path}`, init) as unknown as Response, db = async () => await mf.getD1Database('DB', 'gen1') as unknown as D1Database, look = async () => { await (await mf.getWorker('gen1')).scheduled({ cron: '* * * * *' }); };
  assert.equal((await get('/api/count')).status, 401, 'before anything was ever asked of it'); let n = 0; const leave = async (o: object, id = `o${++n}`) => { await (await db()).batch([(await db()).prepare(TABLE), (await db()).prepare('INSERT INTO asked (id, what, at) VALUES (?, ?, ?)').bind(id, JSON.stringify(o), n)]); return id; }, came = async (id: string) => JSON.parse((await (await db()).prepare('SELECT said FROM asked WHERE id = ?').bind(id).first<string>('said'))!) as Said & { made: string; cannot?: string };
  const fill = await leave({ area: 'notes', do: 'fill' }); await look(); assert.deepEqual([(await came(fill)).words, (await came(fill)).made], ['fifteen hundred', 'now']);
  const say = async (path: string, body: object) => await (await get(`/api/account/gen2/${path}`, { method: 'POST', headers: { 'x-gen2-key': KEY }, body: JSON.stringify(body) })).json() as { cookie: string }, id = crypto.randomUUID(); await say('create', { id, name: 'Maya', pub: PUB }); const { cookie } = await say('session', { id }), count = async () => await (await get('/api/count', { headers: { cookie: `__Secure-account=${cookie}` } })).json();
  assert.deepEqual(await count(), { n: 1, of: 1500 }); const late = await leave({ area: 'notes', do: 'late' }), wrong = await leave({ area: 'toys', do: 'fill' }), all = (await Promise.all(Array.from({ length: 12 }, count))) as { n: number }[]; assert.deepEqual(all.map((x) => x.n).sort((a, b) => a - b), Array.from({ length: 12 }, (_, i) => 102 + i), 'done once, before the next answer'); assert.equal((await came(late)).did, 'late'); assert.match((await came(wrong)).cannot!, /part for toys/);
  await mf.dispose(); mf = await start(); assert.deepEqual(await count(), { n: 114, of: 1500 });
});

test('its mark is the same whichever folder it’s read from, so what’s just been sent is known for what’s here', () => {
  const from = process.cwd(), one = mark(); try { process.chdir(tmpdir()); assert.equal(mark(), one); } finally { process.chdir(from); }
});
