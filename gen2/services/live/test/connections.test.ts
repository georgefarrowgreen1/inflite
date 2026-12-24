import { test } from 'node:test'; import assert from 'node:assert/strict';
import { Refused, SignedOut, TryLater, connector, fields, type Item, type Pull } from '@inflite/contract'; import { gen1Keyed, hashText } from '@inflite/server';
import { challenge } from '../src/oauth.ts'; import { event, tokens, world } from './stand.ts';
const quiet = async (f: () => Promise<unknown>) => { const old = console.error, said: string[] = []; console.error = (x: unknown) => { said.push(String(x)); }; try { await f(); } finally { console.error = old; } return said; };
const code = (r: { ok: boolean; error?: { code: string } } | { ok: true }) => 'error' in r && r.error ? r.error.code : 'ok';
const MIN = 60e3, HOUR = 60 * MIN, DAY = 24 * HOUR;

test('signing in to a service: the right address, PKCE, and a state that works once, here, for this', async () => {
  const w = await world(), go = await w.t.ok(w.ada, 'connections.start', { params: { id: 'cloud' }, body: {} }), u = new URL(go.url!), q = u.searchParams, state = q.get('state')!;
  assert.equal(go.state, 'go'); assert.equal(u.origin + u.pathname, 'https://cloud.example/agree'); assert.equal(q.get('x'), '1'); assert.equal(q.get('client_id'), 'inflite'); assert.equal(q.get('scope'), 'a b'); assert.equal(q.get('access_type'), 'offline'); assert.equal(q.get('code_challenge_method'), 'S256'); assert.equal(q.get('redirect_uri'), 'https://2.inflite.ai/v2/connections/cloud/back'); assert.ok(state.length >= 43);
  const kept = await w.env.DB.prepare('SELECT * FROM oauth').first(); assert.ok(!JSON.stringify(kept).includes(state), 'only its hash is kept');
  w.web.answer = tokens(); const back = (a = w.ada, id = 'cloud', s = state) => w.t.raw(a, 'connections.back', { params: { id }, query: { state: s, code: 'c0de' } });
  const r = await back(); assert.equal(r.status, 303); assert.equal(r.headers.get('location'), '/settings/connections?on=cloud');
  const sent = new URLSearchParams(w.out[0]!.init.body as string); assert.equal(await challenge(sent.get('code_verifier')!), q.get('code_challenge')); assert.equal(sent.get('client_secret'), 'hush'); assert.equal(sent.get('redirect_uri'), q.get('redirect_uri')); assert.equal(w.out[0]!.init.redirect, 'manual');
  assert.equal((await back()).headers.get('location'), '/settings/connections?not=cloud&why=late', 'used'); assert.equal((await w.state('cloud')).state, 'on'); assert.equal((await w.state('cloud')).account, 'Ada');
  const secret = (await w.env.DB.prepare('SELECT secret FROM connections').first<{ secret: string }>())!.secret; assert.match(secret, /^k1\./); assert.ok(!/access|refresh/.test(secret));
  const again = async () => new URL((await w.t.ok(w.ada, 'connections.start', { params: { id: 'cloud' }, body: {} })).url!).searchParams.get('state')!;
  assert.match((await back(w.tom, 'cloud', await again())).headers.get('location')!, /not=cloud/, 'someone else’s'); assert.equal(await w.t.ok(w.tom, 'connections.list').then((l) => l.connections.find((c) => c.id === 'cloud')!.state), 'off');
  assert.match((await back(w.ada, 'link', await again())).headers.get('location')!, /not=link/, 'another connection’s'); const late = await again(); await w.pass(11 * MIN); assert.match((await back(w.ada, 'cloud', late)).headers.get('location')!, /why=late/);
  const no = await again(); assert.equal((await w.t.raw(w.ada, 'connections.back', { params: { id: 'cloud' }, query: { state: no, error: 'access_denied' } })).headers.get('location'), '/settings/connections?not=cloud&why=no');
});
test('only a fresh sign-in may connect, and guests may not', async () => { const w = await world(), go = { params: { id: 'link' }, body: { fields: { url: 'https://cal.example/a.ics' } } }; assert.equal(code(await w.t.call({ ...w.ada, fresh: false }, 'connections.start', go)), 'confirm'); assert.equal(code(await w.t.call({ ...w.ada, role: 'guest' }, 'connections.start', go)), 'not_allowed'); });
test('what isn’t set up here, or isn’t ready, can be seen and not connected', async () => {
  const w = await world(); delete (w.env as unknown as Record<string, unknown>).CLOUD_ID; assert.equal((await w.state('cloud')).state, 'soon'); assert.equal((await w.state('later')).note, 'Waiting for Later to say yes.');
  for (const id of ['cloud', 'later']) assert.equal(code(await w.t.call(w.ada, 'connections.start', { params: { id }, body: {} })), 'cannot'); assert.equal(code(await w.t.call(w.ada, 'connections.start', { params: { id: 'nope' }, body: {} })), 'not_found');
});
test('what someone types is checked, tried, and never shown again', async () => {
  const w = await world(), go = (fields: Record<string, string>, id = 'link') => w.t.call(w.ada, 'connections.start', { params: { id }, body: { fields } });
  const missing = await go({}); assert.ok(!missing.ok && missing.error.field === 'url'); for (const url of ['http://cal.example/a', 'https://10.0.0.1/', 'https://localhost/x', 'https://cal.example:99/']) assert.equal(code(await go({ url })), 'cannot', url);
  w.does.who = async () => { throw new SignedOut(); }; const no = await go({ url: 'webcal://cal.example/a.ics' }); assert.ok(!no.ok && /didn’t accept/.test(no.error.message)); w.does.who = async () => { throw new TryLater(); }; assert.equal(code(await go({ url: 'https://cal.example/' })), 'source_down'); assert.equal((await w.state('link')).state, 'off');
  w.does.who = async ({ api }) => api.fields.url!; assert.equal(code(await go({ url: 'cal.example/a.ics?key=s3cret' })), 'ok'); assert.equal((await w.state('link')).account, 'https://cal.example/a.ics?key=s3cret'); const row = await w.env.DB.prepare('SELECT secret FROM connections').first<{ secret: string }>(); assert.ok(!row!.secret.includes('s3cret'));
});
test('a sync reads page by page, keeps its place, and says so', async () => {
  const w = await world(), socket = w.socket('acc_ada', 'ses_1'), pages: Record<string, Pull> = { '': { items: [event('a'), event('b')], cursor: '1', more: true }, 1: { items: [event('c')], cursor: '2' }, 2: { items: [], gone: ['a'], cursor: '3' } }, asked: (string | null)[] = [];
  w.does.pull = async ({ since }) => { asked.push(since); return pages[since ?? ''] ?? { items: [], cursor: since }; }; await w.cloud(); await w.pass(1000);
  assert.deepEqual([...w.kept.keys()], ['a', 'b', 'c']); const s = await w.state('cloud'); assert.equal(s.read, 3); assert.ok(s.nextSync! > s.lastSync!); assert.ok(socket.said.some((n) => n.t === 'changed' && n.kind === 'items' && n.space === 'me'));
  await w.pass(31 * MIN); assert.deepEqual([...w.kept.keys()], ['b', 'c']); assert.deepEqual(asked.slice(0, 3), [null, '1', '2']); assert.equal(s.connected, '2026-12-21T09:00:00.000Z');
  const { log } = await w.t.ok(w.ada, 'connections.log', { params: { id: 'cloud' } }); assert.deepEqual(log.map((l) => l.say), ['1 gone', '3 new', 'Connected']);
});
test('a page that points at itself doesn’t go round for ever', async () => { const w = await world(); let n = 0; w.does.pull = async () => { n++; return { items: [event('a')], cursor: 'same', more: true }; }; await w.cloud(); await w.pass(5000); assert.ok(n <= 2, String(n)); });

test('one record that can’t be kept is left out; the rest arrive, and nothing is taken for gone', async () => {
  const w = await world(), take = w.core['item.apply']!; w.core['item.apply'] = (c) => { if ((c.body as unknown as { items: { ref: string }[] }).items.some((i) => i.ref === 'bad17')) throw new Error('core chokes'); return take(c); };
  const all = Array.from({ length: 40 }, (_, i) => event(i === 17 ? 'bad17' : `e${i}`)); w.kept.set('old', {}); let whole: Pull = { items: [...all, { type: 'nonsense' } as never, event('x', 'x', { starts: 'yesterday' }), { ...event('wrong'), type: 'money' } as never], cursor: null, whole: true };
  w.does.pull = async () => whole; await w.cloud(); await w.pass(2000);
  assert.equal(w.kept.size, 40); assert.ok(w.kept.has('e39') && w.kept.has('old'), 'the last page wasn’t whole, so nothing was removed'); const s = await w.state('cloud'); assert.equal(s.state, 'on'); assert.match(s.note!, /4 things/);
  whole = { items: all.filter((e) => e.ref !== 'bad17'), cursor: null, whole: true }; await w.pass(40 * MIN); assert.ok(!w.kept.has('old')); assert.equal((await w.state('cloud')).note, undefined);
});
test('whole over several pages removes only at the end', async () => {
  const w = await world(); w.kept.set('old', {}); w.does.pull = async ({ since }) => since === null ? { items: [event('a')], cursor: 'p2', more: true, whole: true } : { items: [event('b')], cursor: null, whole: true }; await w.cloud(); await w.pass(1000); assert.deepEqual([...w.kept.keys()], ['a', 'b']);
  const said = w.asked('item.apply').map((c) => c.body as unknown as { batch: string; last: boolean }); assert.equal(new Set(said.map((b) => b.batch)).size, 1); assert.equal(said.at(-1)!.last, true); assert.equal(said.filter((b) => b.last).length, 1);
});
test('something left out on the first page still means nothing is removed at the last', async () => { const w = await world(); w.kept.set('old', {}); w.does.pull = async ({ since }) => since === null ? { items: [event('a'), { type: 'nonsense' } as never], cursor: 'p2', more: true, whole: true } : { items: [event('b')], cursor: null, whole: true }; await w.cloud(); await w.pass(1000); assert.deepEqual([...w.kept.keys()], ['old', 'a', 'b']); });
test('when it’s core that’s down, nothing is thrown away', async () => {
  const w = await world(), take = w.core['item.apply']!; w.core['item.apply'] = () => { throw new Error('down'); }; w.does.pull = async ({ since }) => since ? { items: [], cursor: since } : { items: [event('a')], cursor: '1' }; await w.cloud(); await w.pass(2000);
  const row = () => w.env.DB.prepare('SELECT cursor, fails FROM connections').first<{ cursor: string | null; fails: number }>(); assert.equal((await row())!.cursor, null); assert.ok((await row())!.fails >= 1); w.core['item.apply'] = take; await w.pass(10 * MIN); assert.ok(w.kept.has('a')); assert.equal((await row())!.fails, 0);
});
test('failing waits longer each time, says so after three, and starts afresh once', async () => {
  const w = await world(); let ok = true; const at: number[] = [], from: (string | null)[] = []; w.does.pull = async ({ since }) => { if (ok) return { items: [event('a')], cursor: '9' }; at.push(w.now()); from.push(since); throw new Error('nonsense: ada@secret.example'); }; await w.cloud(); await w.pass(1000); ok = false;
  const said = await quiet(() => w.pass(20 * HOUR)); assert.ok(!said.join().includes('secret.example'), 'what broke may be someone’s'); const gaps = at.slice(1).map((t, i) => Math.round((t - at[i]!) / 1000)); assert.ok(gaps[0]! < gaps[1]! && gaps[1]! < gaps[2]! && gaps[5]! > 1200, gaps.join()); assert.ok(Math.max(...gaps) <= 6 * 3600); assert.equal(from[0], '9'); assert.equal(from[4], '9'); assert.equal(from[5], null);
  const s = await w.state('cloud'); assert.equal(s.state, 'failing'); assert.match(s.note!, /couldn’t read/); ok = true; await w.pass(7 * HOUR); assert.equal((await w.state('cloud')).state, 'on');
});
test('the older InFlite away: its things are asked for every ten minutes at most, as a move may be waiting. Signed out there, they’re asked for again as soon as they’ve been', async () => {
  const w = await world(), gen1 = { id: 'g', cookie: 'c', bearer: 'b' }, ada = { ...w.ada, gen1 }, at: number[] = []; w.actors.acc_ada = ada; const old = w.deps.connectors.find((c) => c.id === 'gen1-notes')!, pull = old.pull; let why: (() => Error) | null = () => new TryLater(120);
  old.pull = async (c) => { at.push(w.now()); if (why) throw why(); return pull!(c); }; const visit = () => w.t.ok({ ...ada, via: 'system' }, 'live.sync'); await visit(); await w.pass(12 * HOUR);
  const gaps = at.slice(1).map((t, i) => t - at[i]!); assert.ok(at.length > 60 && Math.max(...gaps) <= 11 * MIN, String(Math.max(...gaps) / MIN)); why = () => new SignedOut(); await w.pass(2 * DAY); const n = at.length; await w.pass(HOUR); assert.ok(at.length - n <= 1, 'less often: it’s for them to do'); why = null; const m = at.length; await visit(); await w.pass(10e3); assert.equal(at.length, m + 1);
});
test('a service that asks InFlite to wait is left alone that long, by its own address and nobody’s else', async () => {
  const w = await world(); let hits = 0; w.does.pull = async ({ api }) => { await api.get('https://api.cloud.example/events'); return { items: [], cursor: null }; }; await w.cloud(); w.web.answer = () => { hits++; return new Response('', { status: 429, headers: { 'retry-after': '7200' } }); }; await w.pass(119 * MIN); assert.equal(hits, 1); await w.pass(20 * MIN); assert.equal(hits, 2);
});
test('a connector reaches its own hosts and no others', async () => {
  const w = await world(), tried: Record<string, string> = {}; w.does.pull = async ({ api }) => { for (const u of ['https://api.cloud.example/a', 'https://eu.data.cloud.example/a', 'https://cloud.example/', 'https://evil.example/', 'http://api.cloud.example/', 'https://10.0.0.1/', 'https://api.cloud.example/hop']) tried[u] = await api.fetch(u).then(() => 'ok', (e) => (e as { code: string }).code); tried.gen1 = await api.gen1('/api/account/today/boot').then(() => 'ok', (e) => e.code); return { items: [], cursor: null }; };
  const give = tokens((u) => u.endsWith('/hop') ? new Response(null, { status: 302, headers: { location: 'https://evil.example/steal' } }) : Response.json({})); w.web.answer = give; await w.cloud(); await w.pass(1000);
  assert.deepEqual(Object.values(tried), ['ok', 'ok', 'cannot', 'cannot', 'cannot', 'cannot', 'cannot', 'cannot']); assert.ok(!w.out.some((o) => o.url.includes('evil')));
});
test('an address someone typed is looked up each time, and its redirects too', async () => {
  const w = await world(), got: string[] = []; w.does.pull = async ({ api }) => { got.push(await api.fetch(api.fields.url!).then((r) => r.text(), (e) => (e as { code: string }).code)); return { items: [], cursor: null }; };
  w.web.answer = (u) => u.includes('moved') ? new Response(null, { status: 302, headers: { location: 'https://inside.example/' } }) : new Response('BEGIN'); w.web.names['inside.example'] = ['192.168.0.10']; const go = (url: string) => w.t.ok(w.ada, 'connections.start', { params: { id: 'link' }, body: { fields: { url } } });
  await go('https://cal.example/a'); await w.pass(1000); await go('https://cal.example/moved'); await w.pass(1000); w.web.names['cal.example'] = ['127.0.0.1']; await go('https://cal.example/a'); await w.pass(1000); assert.deepEqual(got, ['BEGIN', 'cannot', 'cannot']);
});

test('a mail server is reached by name, on its own ports, and let go of when paused', async () => {
  const w = await world(), tried: Record<string, string> = {}, opened: [string, number][] = []; let closed = 0; const line = () => ({ readable: new ReadableStream<Uint8Array>(), writable: new WritableStream<Uint8Array>(), close: async () => { closed++; } }); w.deps.connect = async (h, p) => { opened.push([h, p]); return { ...line(), ...p === 587 && { secure: async () => line() } }; }; w.web.names['nas.example'] = ['10.1.1.1'];
  let hold!: () => void; const held = new Promise<void>((f) => { hold = f; }); let there!: () => void; const reached = new Promise<void>((f) => { there = f; });
  w.does.pull = async ({ api }) => { for (const [h, p] of [['imap.post.example', 993], ['smtp.post.example', 587], ['imap.post.example', 25], ['imap.post.example', 22], ['127.0.0.1', 993], ['localhost', 993], ['nas.example', 993], ['2130706433', 993], ['imap.post.example:80/x', 993]] as const) tried[`${h} ${p}`] = await api.connect(h, p).then((c) => c.secure ? 'starttls' : 'ok', (e) => (e as { code: string }).code); there(); await held; return { items: [], cursor: null }; };
  await w.t.ok(w.ada, 'connections.start', { params: { id: 'box' }, body: { fields: { email: 'ada@post.example', password: 'pw' } } }); const running = w.pass(100); await reached; assert.deepEqual(Object.values(tried).slice(0, 8), ['ok', 'starttls', 'cannot', 'cannot', 'cannot', 'cannot', 'cannot', 'cannot']); assert.ok(opened.every(([h]) => h.endsWith('.post.example')));
  const stopping = w.t.ok(w.ada, 'connections.set', { params: { id: 'box' }, body: { paused: true } }); await new Promise((f) => setTimeout(f, 5)); assert.ok(closed >= 2); hold(); await stopping; await running;
});
test('ten things at once with an old token renew it once, and a rotated one is kept', async () => {
  const w = await world(), service = tokens(() => Response.json({ fine: true }), { lasts: 600 }); w.web.answer = service; let sum = 0; w.does.pull = async ({ api }) => { const r = await Promise.all(Array.from({ length: 10 }, () => api.get<{ fine: boolean }>('https://api.cloud.example/x'))); sum += r.filter((x) => x.fine).length; return { items: [], cursor: null }; };
  await w.cloud(); await w.pass(1000); assert.equal(sum, 10); assert.equal(service.count(), 1); await w.pass(31 * MIN); assert.equal(sum, 20); assert.equal(service.count(), 2); w.object('acc_ada').wake(); await w.pass(31 * MIN); assert.equal(sum, 30); assert.equal(service.count(), 3); assert.equal((await w.state('cloud')).state, 'on');
});
test('a new token isn’t lost because the first try at keeping it failed', async () => {
  const w = await world(), service = tokens(() => Response.json({}), { lasts: 600 }); w.web.answer = service; w.does.pull = async ({ api }) => { await api.get('https://api.cloud.example/x'); return { items: [], cursor: null }; }; await w.cloud(); await w.pass(1000);
  const db = w.env.DB, real = db.prepare.bind(db); let fails = 2; db.prepare = (q: string) => { if (/SET secret = \?3/.test(q) && fails-- > 0) throw new Error('D1 is away'); return real(q); }; await w.pass(31 * MIN); assert.equal(fails, -1); assert.equal(service.count(), 2); w.object('acc_ada').wake(); await w.pass(31 * MIN); assert.equal(service.count(), 3); assert.equal((await w.state('cloud')).state, 'on');
});
test('a token the service stops taking early is renewed once and the call made again', async () => {
  const w = await world(); let n = 0; const service = tokens(() => Response.json({}), { lasts: 36000 }); w.web.answer = (u, i) => u.startsWith('https://api') && n++ === 0 ? new Response('', { status: 401 }) : service(u, i); w.does.pull = async ({ api }) => { await api.get('https://api.cloud.example/x'); return { items: [event('a')], cursor: null }; }; await w.cloud(); await w.pass(1000); assert.ok(w.kept.has('a')); assert.equal(service.count(), 2);
});
test('signed out there: it stops, says so, and signing in again carries on from the same place', async () => {
  const w = await world(); const service = tokens(() => Response.json({}), { lasts: 60 }); w.web.answer = service; const from: (string | null)[] = []; w.does.pull = async ({ since, api }) => { from.push(since); await api.get('https://api.cloud.example/x'); return { items: [event('a')], cursor: '5' }; }; await w.cloud(); await w.pass(1000);
  w.web.answer = (u, i) => u.endsWith('/token') ? Response.json({ error: 'invalid_grant' }, { status: 400 }) : service(u, i); await w.pass(HOUR); const s = await w.state('cloud'); assert.equal(s.state, 'signed-out'); const n = from.length; await w.pass(24 * HOUR); assert.equal(from.length, n, 'and it doesn’t keep trying'); assert.ok(w.kept.has('a'), 'what it gave stays');
  assert.equal(code(await w.t.call(w.ada, 'connections.set', { params: { id: 'cloud' }, body: { sync: true } })), 'source_signed_out'); w.web.answer = tokens(); await w.cloud(); await w.pass(1000); assert.equal((await w.state('cloud')).state, 'on'); assert.equal(from.at(-1), '5');
});
test('signing in as someone else removes what the first one gave', async () => { const w = await world(); w.does.pull = async ({ since }) => ({ items: since ? [] : [event('a')], cursor: '1' }); await w.cloud(); await w.pass(1000); w.does.who = async () => 'Maya'; w.web.answer = tokens(); await w.cloud(); assert.equal(w.kept.size, 0); await w.pass(1000); assert.ok(w.kept.has('a')); assert.equal((await w.state('cloud')).account, 'Maya'); });

test('pausing takes effect at once, even in the middle of a sync', async () => {
  const w = await world(); let go!: () => void, reached!: () => void; const there = new Promise<void>((f) => { reached = f; }); let signal: AbortSignal | undefined; w.web.answer = tokens((_, init) => { signal = init.signal!; reached(); return new Promise<Response>((f, no) => { go = () => f(Response.json({})); init.signal!.addEventListener('abort', () => no(new Error('aborted'))); }); }); w.does.pull = async ({ api }) => { await api.fetch('https://api.cloud.example/slow').catch(() => {}); return { items: [event('late')], cursor: '1' }; };
  await w.cloud(); const running = w.pass(1000); await there; const r = await w.t.ok(w.ada, 'connections.set', { params: { id: 'cloud' }, body: { paused: true } }); assert.equal(r.connection.state, 'paused'); assert.ok(signal!.aborted); go(); await running; await w.pass(3 * HOUR); assert.equal(w.kept.size, 0); assert.equal(w.asked('item.apply').length, 0);
  assert.equal(code(await w.t.call(w.ada, 'connections.set', { params: { id: 'cloud' }, body: { sync: true } })), 'cannot'); w.web.answer = tokens(); await w.t.ok(w.ada, 'connections.set', { params: { id: 'cloud' }, body: { paused: false } }); await w.pass(1000); assert.ok(w.kept.has('late'));
});
test('ending one in the middle of a sync leaves nothing behind, and tells the service', async () => {
  const w = await world(); let reached!: () => void; const there = new Promise<void>((f) => { reached = f; }); w.does.pull = async ({ since, api }) => { if (!since) return { items: [event('a')], cursor: '1', more: true }; await api.fetch('https://api.cloud.example/slow').catch(() => {}); return { items: [event('b')], cursor: '2' }; }; w.web.answer = tokens((_, i) => { reached(); return new Promise<Response>((_f, no) => { i.signal!.addEventListener('abort', () => no(new Error('aborted'))); }); });
  await w.cloud(); const running = w.pass(1000); await there; assert.ok(w.kept.has('a')); await w.t.ok(w.ada, 'connections.end', { params: { id: 'cloud' }, query: {} }); await running; assert.equal(w.kept.size, 0); assert.ok(w.out.some((o) => o.url.endsWith('/revoke') && String(o.init.body).includes('token=r1'))); assert.equal((await w.state('cloud')).state, 'off');
  const row = await w.env.DB.prepare('SELECT secret, who, cursor FROM connections').first(); assert.deepEqual(row, { secret: null, who: null, cursor: null }); await w.pass(5 * HOUR); assert.equal(w.kept.size, 0);
});
test('ending one of two that share a sign-in doesn’t end the other', async () => {
  const w = await world(), told = () => w.out.filter((o) => o.url.endsWith('/revoke')).length, end = (id: string) => w.t.ok(w.ada, 'connections.end', { params: { id }, query: {} }); await w.cloud(); await w.cloud(w.ada, 'cloud-files'); await end('cloud-files'); assert.equal(told(), 0); assert.equal((await w.state('cloud')).state, 'on'); await end('cloud'); assert.equal(told(), 1);
});
test('if core is down as one ends, clearing up is finished later, and it can’t be started over the top', async () => {
  const w = await world(), end = w.core['source.end']!; w.does.pull = async () => ({ items: [event('a')], cursor: '1' }); await w.cloud(); await w.pass(1000); w.core['source.end'] = () => { throw new Refused('source_down'); };
  await quiet(async () => { await w.t.ok(w.ada, 'connections.end', { params: { id: 'cloud' }, query: { keep: '0' } }); assert.equal((await w.state('cloud')).state, 'off'); assert.equal(code(await w.t.call(w.ada, 'connections.start', { params: { id: 'cloud' }, body: {} })), 'busy'); await w.pass(2 * MIN); }); assert.ok(w.kept.has('a')); w.core['source.end'] = end; await w.pass(10 * MIN); assert.equal(w.kept.size, 0); assert.equal(w.asked('source.end').at(-1)!.body !== undefined, true);
});

const change = (id: string, tries = 0) => ({ id, did: 'changed' as const, tries, item: { id: 'itm_1', type: 'event', title: id, space: 'me', owner: 'acc_ada', source: 'cloud', data: {}, version: 2, created: '2026-12-21T09:00:00Z', updated: '2026-12-21T09:00:00Z' } as unknown as Item });
/** An outbox as core keeps one: due again when told, gone when done or given up. */
function outbox(w: Awaited<ReturnType<typeof world>>, all: ReturnType<typeof change>[]) {
  const rows = all.map((c) => ({ ...c, due: 0 })), said: Record<string, unknown>[] = [];
  w.core['outbox.take'] = (c) => { if ((c.body as unknown as { connector: string }).connector !== 'cloud') return { changes: [] }; const due = rows.filter((r) => r.due <= w.now()).slice(0, (c.body as unknown as { limit: number }).limit); for (const r of due) r.due = w.now() + 5 * MIN; return { changes: due.map(({ due: _, ...r }) => r) }; };
  w.core['outbox.done'] = (c) => { const b = c.body as unknown as { id: string; ok: boolean; again?: number }; said.push(b); const i = rows.findIndex((r) => r.id === b.id); if (b.again) { rows[i]!.due = w.now() + b.again * 1000; rows[i]!.tries++; } else rows.splice(i, 1); return { ok: true, body: { ok: true }, touched: b.ok ? [] : [{ space: 'spc_home', kind: 'items', seq: 3 }] }; }; return { rows, said };
}
test('a change made here reaches its source within a second or two, before anything is read back', async () => {
  const w = await world(), order: string[] = []; w.does.pull = async () => { order.push('pull'); return { items: [], cursor: null }; }; await w.cloud(); await w.pass(1000); const o = outbox(w, [change('one')]); w.does.push = async ({ change: c }) => { order.push(c.item.title); return { ref: 'r9', updated: 'v2' }; };
  await w.t.ok({ ...w.ada, via: 'system' }, 'live.tell', { body: { touched: [{ space: 'acc_ada', kind: 'items', seq: 2 }] } }); await w.pass(2000); assert.deepEqual(o.said, [{ id: 'one', ok: true, ref: 'r9', updated: 'v2' }]); assert.equal((await w.state('cloud')).changed, 1); assert.deepEqual(order, ['pull', 'one']);
  o.rows.push({ ...change('two'), due: 0 }); order.length = 0; await w.t.ok(w.ada, 'connections.set', { params: { id: 'cloud' }, body: { sync: true } }); await w.pass(1000); assert.deepEqual(order, ['two', 'pull']);
  // (Tom changes something of Ada's in a space they share: hers is the calendar it came from)
  o.rows.push({ ...change('three'), due: 0 }); order.length = 0; await w.t.ok({ ...w.tom, via: 'system' }, 'live.tell', { body: { touched: [{ space: 'spc_home', kind: 'items', seq: 4 }] } }); await w.pass(2000); assert.deepEqual(order, ['three']);
});
test('a change its source won’t take doesn’t hold up the others, or the reading', async () => {
  const w = await world(), tried: Record<string, number> = {}; const o = outbox(w, [change('broken'), change('refused'), change('slow'), change('fine')]); let pulls = 0; w.does.pull = async () => { pulls++; return { items: [], cursor: null }; };
  w.does.push = async ({ change: c }) => { const t = c.item.title; tried[t] = (tried[t] ?? 0) + 1; if (t === 'broken') throw new Error('x'); if (t === 'refused') throw new Refused('cannot', 'That event is someone else’s.'); if (t === 'slow' && tried[t] === 1) throw new TryLater(600); };
  const tom = w.socket('acc_tom', 'ses_tom'); await quiet(async () => { await w.cloud(); await w.pass(1000); assert.equal(pulls, 1); assert.ok(tom.said.length, 'one put back is seen by everyone in the space'); assert.deepEqual(o.rows.map((r) => r.id), ['broken', 'slow']); assert.deepEqual(o.said.find((s) => s.id === 'refused'), { id: 'refused', ok: false, message: 'That event is someone else’s.' }); await w.pass(24 * HOUR); });
  assert.deepEqual(o.rows, []); assert.equal(tried.slow, 2); assert.ok(tried.broken! >= 5 && tried.broken! <= 8); assert.deepEqual(o.said.at(-1), { id: 'broken', ok: false, message: 'Cloud wouldn’t take this change.' }); assert.equal((await w.state('cloud')).state, 'on');
});

test('a first-generation app connects by itself for someone who has one, stays off when ended, and isn’t there for anyone else', async () => {
  const w = await world(); w.does.pull = async () => ({ items: [{ type: 'document', ref: 'n1', title: 'Shed', data: { kind: 'note', body: 'x' } }], cursor: '1' }); w.actors.acc_ada = { ...w.ada, gen1: { id: 'u1', cookie: 'c' } }; const ada = w.actors.acc_ada, sync = () => w.t.ok({ ...ada, via: 'system' }, 'live.sync');
  await sync(); await w.pass(100); assert.ok(w.kept.has('n1')); assert.equal((await w.state('gen1-notes', ada)).state, 'on'); await w.t.ok(ada, 'connections.end', { params: { id: 'gen1-notes' }, query: {} }); await sync(); await w.pass(HOUR); assert.equal((await w.state('gen1-notes', ada)).state, 'off'); assert.equal(w.kept.size, 0); await w.t.ok(ada, 'connections.start', { params: { id: 'gen1-notes' }, body: {} }); await w.pass(100); assert.ok(w.kept.has('n1'));
  assert.ok(!(await w.t.ok(w.tom, 'connections.list')).connections.some((c) => c.id === 'gen1-notes')); assert.equal(code(await w.t.call(w.tom, 'connections.start', { params: { id: 'gen1-notes' }, body: {} })), 'cannot');
  w.does.pull = async () => { throw new SignedOut(); }; await w.pass(HOUR); assert.equal((await w.state('gen1-notes', ada)).state, 'failing', 'there’s nothing to sign in to, so it keeps trying'); w.does.pull = async () => ({ items: [], cursor: '1' }); await w.pass(7 * HOUR); assert.equal((await w.state('gen1-notes', ada)).state, 'on');
});
test('asked for again while it’s being read, it’s read once more; but never sooner than its source said it may be', async () => {
  const w = await world(); let n = 0, then: (() => void) | null = null; const again = () => w.t.ok(w.ada, 'connections.set', { params: { id: 'cloud' }, body: { sync: true } }); await w.cloud(); await w.pass(1000);
  w.does.pull = async () => { if (!n++) { await again(); then?.(); } return { items: [], cursor: null }; }; await again(); await w.pass(MIN); assert.equal(n, 2, 'once more, and no more than that');
  n = 0; then = () => { throw new TryLater(900); }; await again(); await w.pass(14 * MIN); assert.equal(n, 1); await w.pass(2 * MIN); assert.equal(n, 2);
});
test('looking brings what’s behind up to date, and leaves alone what’s fresh or failing', async () => { const w = await world(); let n = 0; w.does.pull = async () => { n++; return { items: [], cursor: null }; }; await w.cloud(); await w.pass(1000); const look = async () => { await w.t.ok({ ...w.ada, via: 'system' }, 'live.sync'); await w.pass(500); }; await look(); assert.equal(n, 1); await w.pass(6 * MIN); await look(); assert.equal(n, 2); w.does.pull = async () => { n++; throw new TryLater(3600); }; await w.pass(30 * MIN); const m = n; await look(); await look(); assert.equal(n, m); });

test('a service with a key sends here: the right key, the right place, and only while it’s on', async () => {
  const w = await world(); w.does.receive = async ({ body }) => ({ items: (body as { rides: string[] }).rides.map((r) => ({ type: 'activity', ref: r, title: r, data: { sport: 'ride', planned: false } })), cursor: null });
  const { key } = await w.t.ok(w.ada, 'connections.start', { params: { id: 'watch' }, body: {} }), send = (k: string | undefined, raw = '{"rides":["r1"]}', id = 'watch', type = 'application/json') => w.t.raw(null, 'connections.send', { params: { id }, raw, headers: { ...k && { authorization: `Bearer ${k}` }, 'content-type': type } });
  assert.match(key!, /^ifk_/); assert.equal((await w.env.DB.prepare('SELECT key_hash FROM connections').first<{ key_hash: string }>())!.key_hash, await hashText(key!)); assert.equal((await send(key)).status, 200); assert.ok(w.kept.has('r1')); assert.equal(w.asked('item.apply').at(-1)!.actor!.account, 'acc_ada');
  for (const r of [await send(undefined), await send('ifk_' + 'x'.repeat(43)), await send(key, undefined, 'link')]) assert.equal(r.status, 401); assert.equal((await send(key, 'not json')).status, 400); assert.equal((await send(key, `"${'x'.repeat(10500000)}"`)).status, 413); await quiet(async () => { assert.equal((await send(key, '{}')).status, 400); });
  const { key: next } = await w.t.ok(w.ada, 'connections.start', { params: { id: 'watch' }, body: {} }); assert.equal((await send(key)).status, 401, 'a new key ends the old'); assert.ok(w.kept.has('r1')); await w.t.ok(w.ada, 'connections.set', { params: { id: 'watch' }, body: { paused: true } }); assert.equal((await send(next)).status, 422); await w.t.ok(w.ada, 'connections.end', { params: { id: 'watch' }, query: {} }); assert.equal((await send(next)).status, 401);
});

test('mail is told whose word to believe about a mailbox that’s read by its own API', async () => { const w = await world(); assert.equal((await w.cloud(w.ada, 'post')).status, 303); assert.equal((w.asked('mail.box')[0]!.body as unknown as { host?: string }).host, 'api.post.example'); });
const mailbox = async (w: Awaited<ReturnType<typeof world>>) => { await w.t.ok(w.ada, 'connections.start', { params: { id: 'box' }, body: { fields: { email: 'ada@post.example', password: ' pw ' } } }); };
test('a mailbox’s messages go to mail; one it can’t read is passed over after a few tries, and none is lost while mail is down', async () => {
  const got: string[] = []; let down = false; const w = await world({ mail: { 'mail.ingest': (c) => { const q = c.query as unknown as { uid: string; mailbox: string; seen: boolean }; if (down || q.uid === '2') throw new Error('x'); got.push(q.uid); assert.equal(q.mailbox, 'box'); assert.equal(new TextDecoder().decode((c as unknown as { bytes: Uint8Array }).bytes), `m${q.uid}`); return { id: `thr_${q.uid}`, fresh: true }; }, 'mail.addresses': () => { if (down) throw new Error('x'); return { addresses: [], domain: 'me.example' }; } } });
  w.does.pull = async ({ since, api }) => { const from = Number(since ?? 0); if (from >= 4) return { items: [], cursor: since }; await api.mail(new TextEncoder().encode(`m${from + 1}`), { uid: String(from + 1), seen: false }); return { items: [], cursor: String(from + 1), more: true }; }; down = true;
  await quiet(async () => { await mailbox(w); await w.pass(HOUR); assert.deepEqual(got, []); down = false; await w.pass(8 * HOUR); }); assert.deepEqual(got, ['1', '3', '4']); assert.deepEqual(w.asked('mail.box')[0]!.body, { address: 'ada@post.example', state: 'on', host: 'imap.post.example' });
  await w.t.ok(w.ada, 'connections.end', { params: { id: 'box' }, query: {} }); assert.deepEqual(w.asked('mail.remove').at(-1)!.body, { mailbox: 'box' });
});
test('a message leaves through its mailbox once, and mail hears how it went', async () => {
  let there = true; const w = await world({ mail: { 'mail.out': () => { if (!there) throw new Refused('not_found'); return new Response('whole message'); } } }), sent: string[] = []; let fail: Error | null = new TryLater(60); w.does.send = async ({ raw, api }) => { if (fail) throw fail; assert.equal(api.fields.password, ' pw '); sent.push(new TextDecoder().decode(raw)); }; await mailbox(w); const go = (id: string) => w.env.JOBS.send({ do: 'send', account: 'acc_ada', mailbox: 'box', id }), said = () => w.asked('mail.sent').map((c) => c.body as unknown as { ok: boolean; message?: string });
  await go('m1'); await w.pass(30e3); assert.equal(sent.length, 0); assert.equal(said().length, 0); fail = null; await w.pass(HOUR); assert.deepEqual(sent, ['whole message']); assert.deepEqual(said(), [{ ok: true }]); await go('m1'); await w.pass(1000); assert.equal(sent.length, 1, 'the same job twice');
  fail = new SignedOut(); await go('m2'); await w.pass(1000); assert.match(said().at(-1)!.message!, /Sign in to Mailbox again/); assert.equal((await w.state('box')).state, 'signed-out'); there = false; await mailbox(w); fail = null; await go('m3'); await w.pass(1000); assert.equal(sent.length, 1, 'taken back'); await w.t.ok(w.ada, 'connections.end', { params: { id: 'box' }, query: {} }); await go('m4'); await w.pass(1000); assert.equal(said().at(-1)!.ok, false);
});
test('deleting an account leaves nothing, and signs out of what it was connected to', async () => {
  const w = await world(); w.does.pull = async () => ({ items: [event('a')], cursor: '1' }); await w.cloud(); await w.pass(1000); const s = w.socket('acc_ada', 'ses_1'), sys = { ...w.ada, via: 'system' as const }; const dump = JSON.stringify(await w.t.ok(sys, 'live.export')); assert.match(dump, /"id":"cloud"/); assert.ok(!/a1|r1|k1\./.test(dump));
  await w.t.ok(sys, 'live.remove'); assert.ok(w.out.some((o) => o.url.endsWith('/revoke'))); for (const t of ['connections', 'log', 'devices', 'hooks', 'oauth']) assert.equal((await w.env.DB.prepare(`SELECT count(*) n FROM ${t}`).first<{ n: number }>())!.n, 0, t); assert.equal(w.object('acc_ada').alarm, null);
  // (they're signed in until identity has forgotten them, so they're told once it has, and not before)
  assert.deepEqual([s.closed, s.said.filter((n) => n.t === 'signed-out').length], [null, 0]); await w.t.ok(sys, 'live.end', { body: {} }); assert.equal(s.closed, 4001); assert.deepEqual(s.said.at(-1), { t: 'signed-out' }); assert.equal(w.object('acc_ada').alarm, null);
});

/* ---- a reading that’s stopped part way ---- */
test('a reading that’s stopped part way isn’t started again at once, and after three they’re told', async () => {
  const w = await world(), o = w.object('acc_ada'), left: (() => void)[] = []; let asked = 0; const link = { params: { id: 'link' } }, stuck = () => { asked++; return new Promise<Pull>((f) => { left.push(() => f({ items: [], cursor: null })); }); };
  w.does.pull = async () => ({ items: [event('a')], cursor: 'x' }); await w.t.ok(w.ada, 'connections.start', { ...link, body: { fields: { url: 'https://club.example/a.ics' } } }); await w.pass(5000); assert.equal((await w.state('link')).state, 'on');
  // (the object goes, with everything it was doing. Only what it had written down is left)
  const ring = async () => { o.alarm = null; void o.me.alarm(); await new Promise((f) => setTimeout(f, 400)); }, waits: number[] = []; w.does.pull = stuck; o.alarm = null; await w.t.ok(w.ada, 'connections.set', { ...link, body: { sync: true } });
  await ring(); assert.equal(asked, 1);
  for (let n = 1; n <= 5; n++) {
    assert.equal((await w.state('link')).state, n <= 3 ? 'on' : 'failing', `${n}`); o.wake(); await w.t.ok({ ...w.ada, via: 'system' }, 'live.sync'); await ring(); assert.equal(asked, n, 'not again yet, though someone’s looking');
    const from = w.now(); while (asked === n) { o.alarm = null; await w.pass(MIN); await ring(); assert.ok(w.now() - from < 8 * HOUR); } waits.push(w.now() - from);
  }
  o.wake();
  assert.ok(waits[0]! >= 5 * MIN && waits.at(-1)! > waits[0]!, waits.join()); assert.match((await w.state('link')).note!, /more in it than InFlite can read/); assert.equal((await w.t.ok(w.ada, 'connections.log', link)).log.filter((l) => l.did === 'failed').length, 1);
  w.does.pull = async () => ({ items: [event('a')], cursor: 'y' }); o.alarm = null; await w.pass(7 * HOUR); await ring(); await w.pass(5000); const now = await w.state('link'); assert.deepEqual([now.state, now.note], ['on', undefined]); for (const f of left) f();
});
test('an odd calendar holds nobody up, and one that’s too big says so', async () => {
  const { default: link } = await import('../../../connectors/calendar-link.ts'), w = await world(); (w.deps.connectors as unknown[]).push(link); const file = (n: number, more = '') => `BEGIN:VCALENDAR\r\nBEGIN:VTIMEZONE\r\nTZID:Odd\r\n${Array.from({ length: 40 }, (_, i) => `BEGIN:STANDARD\r\nDTSTART:19700101T00${String(i).padStart(2, '0')}00\r\nTZOFFSETFROM:+0${i % 9}07\r\nTZOFFSETTO:+0${(i + 1) % 9}07\r\nRRULE:FREQ=DAILY\r\nEND:STANDARD\r\n`).join('')}END:VTIMEZONE\r\n${Array.from({ length: n }, (_, i) => `BEGIN:VEVENT\r\nUID:${i}\r\nDTSTART;TZID=Odd:20261224T090000\r\n${more}END:VEVENT\r\n`).join('')}END:VCALENDAR\r\n`;
  let body = file(400); w.web.answer = () => new Response(body); const t = process.cpuUsage(); await w.t.ok(w.ada, 'connections.start', { params: { id: 'calendar-link' }, body: { fields: { url: 'https://club.example/fixtures.ics' } } }); await w.pass(5000); assert.ok(process.cpuUsage(t).user < 2e6, `${process.cpuUsage(t).user / 1000} ms`); assert.equal(w.kept.size, 400);
  body = file(10, `X:${'x'.repeat(900_000)}\r\n`); await quiet(async () => { for (let i = 0; i < 4; i++) { await w.t.ok(w.ada, 'connections.set', { params: { id: 'calendar-link' }, body: { sync: true } }); await w.pass(1000); } }); const s = await w.state('calendar-link'); assert.equal(s.state, 'failing'); assert.match(s.note!, /up to 8 MB/); assert.equal(w.kept.size, 400, 'and what it gave before is still here');
});

/* ---- several of one kind ---- */
async function calendars(o: { before?: boolean } = {}) {
  const w = await world(), ids = new Map<string, string>(), at = w.deps.connectors.findIndex((c) => c.id === 'link'), one = w.deps.connectors[at]!; w.does.who = async ({ api }) => `cal ${new URL(api.fields.url!).pathname.slice(1, 5)}`; w.does.pull = async () => ({ items: [], cursor: '1' });
  const many = () => { w.deps.connectors[at] = connector({ ...one, signIn: fields({ id: 'url', label: 'Link', type: 'url' }), many: true }); w.deps.older = { linkId: (url: string) => { const k = url.replace(/^webcal:/, 'https:'); if (!ids.has(k)) ids.set(k, `link~${String(ids.size + 1).padStart(8, '0')}`); return ids.get(k)!; } } as unknown as typeof w.deps.older; }; if (!o.before) many();
  const add = (url: string) => w.t.ok(w.ada, 'connections.start', { params: { id: 'link' }, body: { fields: { url } } }), list = async () => (await w.t.ok(w.ada, 'connections.list')).connections.filter((c) => c.id.startsWith('link')); return { w, many, add, list };
}
test('two calendar links are two connections, and the same one twice is one', async () => {
  const { w, add, list } = await calendars(); await add('https://cal.example/work.ics'); await add('https://cal.example/home.ics'); await add('webcal://cal.example/work.ics'); await w.pass(5 * MIN);
  const all = await list(); assert.deepEqual(all.map((c) => [c.id, c.name, c.state]), [['link~00000001', 'cal work', 'on'], ['link~00000002', 'cal home', 'on'], ['link', 'Calendar link', 'off']], 'and there’s always one more to add');
  // (each is read, paused, told of and ended by itself)
  await w.t.ok(w.ada, 'connections.set', { params: { id: 'link~00000001' }, body: { paused: true } }); assert.deepEqual((await list()).map((c) => c.state), ['paused', 'on', 'off']); assert.ok((await w.t.ok(w.ada, 'connections.log', { params: { id: 'link~00000002' } })).log.length);
  await w.t.ok(w.ada, 'connections.end', { params: { id: 'link~00000001' }, query: { keep: '0' } }); assert.deepEqual((await list()).map((c) => c.id), ['link~00000002', 'link']); assert.deepEqual(w.asked('source.end').map((c) => (c.body as unknown as { connector: string }).connector), ['link~00000001']);
  for (const id of ['link~1', 'link~zzzzzzzz', 'cloud~00000001', 'nothing~00000001']) assert.equal(code(await w.t.call(w.ada, 'connections.set', { params: { id }, body: { paused: true } })), 'not_found', id);
});
test('a calendar link connected before there could be several still works, and is still the same one', async () => {
  const { w, many, add, list } = await calendars({ before: true }); await add('https://cal.example/work.ics'); await w.pass(5 * MIN); let n = 0; w.does.pull = async () => { n++; return { items: [], cursor: '1' }; }; many(); await w.pass(24 * HOUR); assert.deepEqual((await list()).map((c) => [c.id, c.state]), [['link', 'on']]); assert.ok(n > 0, 'and is still read');
  await add('https://cal.example/work.ics'); assert.deepEqual((await list()).map((c) => c.id), ['link'], 'typed again, it’s that one'); await add('https://cal.example/home.ics'); assert.deepEqual((await list()).filter((c) => c.state === 'on').map((c) => c.id).sort(), ['link', 'link~00000002']);
});
test('the same calendar under its old name and its new one becomes one again when it’s typed again', async () => {
  const { w, add, list } = await calendars(), url = 'https://cal.example/work.ics'; await add(url); const [one] = await list(), at = w.deps.connectors.findIndex((c) => c.id === 'link'), now = w.deps.connectors[at]!;
  // (as the version before connected it, which knew of only one)
  w.deps.connectors[at] = { ...now, many: undefined }; await add(url); w.deps.connectors[at] = now; await w.pass(5 * MIN); const on = async () => (await list()).filter((c) => c.state === 'on').map((c) => c.id); assert.deepEqual(await on(), [one!.id, 'link']);
  await add(url); assert.deepEqual(await on(), [one!.id]); assert.deepEqual(w.asked('source.end').map((c) => c.body), [{ connector: 'link', keep: false }], 'and only what came twice goes');
});
test('twelve calendars are as many as InFlite follows', async () => { const { add, list } = await calendars(); for (let i = 0; i < 12; i++) await add(`https://cal.example/c${i}.ics`); await assert.rejects(add('https://cal.example/more.ics'), /as many calendars as InFlite can follow\. Stop one first/); await add('https://cal.example/c3.ics'); assert.equal((await list()).filter((c) => c.state === 'on').length, 12); });
test('stopped as the last page of everything was given, it’s all read again: by itself that page would look as though the rest had gone', async () => {
  const w = await world(); w.does.pull = async ({ since }): Promise<Pull> => since ? { items: [event('c')], cursor: null, whole: true } : { items: [event('a'), event('b')], cursor: 'p2', more: true, whole: true }; const real = w.core['item.apply']!; let once = true;
  w.core['item.apply'] = async (c) => { const r = await real(c); const b = c.body as unknown as { last: boolean; whole: boolean; batch: string }; if (once && b.whole && b.last) { once = false; for (const [k, v] of w.kept) w.kept.set(k, { ...(v as object), batch: 'forgotten' }); throw new TryLater(60); } return r; };
  await quiet(async () => { await w.t.ok(w.ada, 'connections.start', { params: { id: 'link' }, body: { fields: { url: 'https://cal.example/a.ics' } } }); await w.pass(HOUR); }); assert.equal(once, false); assert.deepEqual([...w.kept.keys()].sort(), ['a', 'b', 'c']);
});
test('what only InFlite may ask the first generation: with its key, null if it hasn’t been taught, and never a guess', async () => {
  const sent: Request[] = []; let r = Response.json({ calendars: [] }); const GEN1 = { fetch: async (q: RequestInfo, init?: RequestInit) => { sent.push(new Request(q, init)); return r; } } as never, ask = (key?: string) => gen1Keyed<{ calendars: unknown[] }>({ GEN1, ...key ? { GEN2_KEY: key } : {} } as never, 'calendars', { id: 'g1' });
  assert.equal(await ask(), null); assert.equal(sent.length, 0); assert.deepEqual(await ask('k'.repeat(40)), { calendars: [] }); assert.equal(new URL(sent[0]!.url).pathname, '/api/account/gen2/calendars'); assert.equal(sent[0]!.headers.get('x-gen2-key'), 'k'.repeat(40)); assert.deepEqual(await sent[0]!.json(), { id: 'g1' });
  for (const [status, then] of [[404, null], [405, null], [429, 'slow_down'], [500, 'source_down'], [403, 'source_down']] as const) { r = new Response('<p>no', { status }); if (then === null) assert.equal(await ask('k'), null); else await assert.rejects(ask('k'), (e) => e instanceof Refused && e.code === then); } r = new Response('hello'); await assert.rejects(ask('k'), (e) => e instanceof Refused && e.code === 'source_down');
});
