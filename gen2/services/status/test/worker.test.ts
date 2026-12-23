// The Worker itself, on real workerd with a real D1: the crontab's own way in, and every statement as Cloudflare runs it.
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync, readdirSync } from 'node:fs'; import { fileURLToPath } from 'node:url';
import { build } from 'esbuild'; import { Miniflare, convertV4MiniflareOptions } from 'miniflare';
import { shown } from '../src/list.ts'; import { incidentsSince } from '../src/save.ts'; import { lockSub, take, type Browser } from '../src/subs.ts'; import type { Env } from '../src/env.ts'; import type { Told } from '../src/tell.ts'; import { browser } from '../../live/test/stand.ts';

const at = (p: string) => fileURLToPath(new URL(p, import.meta.url)), KEEP_KEY = 'k'.repeat(40), broken = new Set<string>(), asked: string[] = [], pushed: { to: string; note: Told }[] = [];
let mf: Miniflare, db: D1Database, pair: Awaited<ReturnType<typeof browser>>; const named = (name: string): Browser => ({ endpoint: `https://fcm.googleapis.com/fcm/send/${name}`, keys: pair.sub.keys });
before(async () => {
  pair = await browser(); const out = await build({ entryPoints: [at('../src/index.ts')], bundle: true, write: false, format: 'esm', target: 'es2024', conditions: ['workerd'], external: ['cloudflare:*'] });
  const web = async (r: Request) => {
    const u = new URL(r.url); if (u.pathname.startsWith('/fcm/send/') && r.method === 'POST') { const to = u.pathname.split('/').at(-1)!; if (to === 'gone') return new Response('', { status: 410 }); pushed.push({ to, note: await pair.read(new Uint8Array(await r.arrayBuffer())) as Told }); return new Response(null, { status: 201 }); }
    asked.push(`${r.method} ${u.hostname}${u.pathname} ${r.headers.get('user-agent')}`); if (broken.has(u.hostname)) return new Response('', { status: 503 }); if (u.hostname !== '2.inflite.ai') return u.hostname.includes('open-meteo') ? Response.json({ hourly: {} }) : Response.json({}, { status: 401 });
    if (u.pathname === '/') return new Response('<script type="module" src="/a.js"></script>', { headers: { 'content-type': 'text/html' } }); if (u.pathname === '/sw.js') return new Response('const VERSION = "0a1b";'); if (u.pathname === '/v2/health') return Response.json({ version: '2.2.1', parts: ['signin', 'day', 'mail', 'chat', 'live', 'routes', 'jobs'].map((id) => ({ id, state: 'ok' })) }); return Response.json({ id: 'x' });
  };
  mf = new Miniflare(convertV4MiniflareOptions({ port: 0, cf: false, workers: [{ name: 'status', modules: true, script: out.outputFiles[0]!.text, compatibilityDate: '2026-10-01', compatibilityFlags: ['global_fetch_strictly_public'], bindings: { KEEP_KEY, OWNER_EMAIL: 'ada@home.example', FROM: 'status@me.example', OWN: 'https://status2.inflite.ai', WATCHES: 'https://2.inflite.ai' }, d1Databases: { DB: 'status' }, email: { send_email: [{ name: 'EMAIL' }] }, outboundService: web as never }] }));
  await mf.ready; db = await mf.getD1Database('DB', 'status') as unknown as D1Database; for (const f of readdirSync(at('../migrations')).sort()) for (const s of readFileSync(at(`../migrations/${f}`), 'utf8').replace(/--.*$/gm, '').split(';')) if (s.trim()) await db.prepare(s).run();
});
after(() => mf?.dispose());
const run = async () => { const w = await mf.getWorker('status') as unknown as { scheduled(o: object): Promise<{ outcome: string }> }; assert.equal((await w.scheduled({ cron: '* * * * *' })).outcome, 'ok'); }, count = async (sql: string) => (await db.prepare(sql).first<number>('n'))!;

test('a minute at a time, as Cloudflare runs it: it looks, it opens one, it tells, and it’s over', async () => {
  const env = { DB: db, KEEP_KEY } as unknown as Env; for (const [name, own] of [['owner', 1], ['tom', 0], ['gone', 0]] as const) { const r = await lockSub(env, named(name)); await db.prepare('INSERT INTO subs (hash, sub, own, made, worked) VALUES (?1, ?2, ?3, 1, ?4)').bind(r.hash, r.sub, own, own ? 1 : null).run(); }
  await run(); assert.equal(await count('SELECT count(*) AS n FROM parts WHERE state = 0'), shown.length); assert.equal(await count('SELECT count(*) AS n FROM versions'), 1); assert.ok(asked.every((a) => a.endsWith(' InFlite-Status/2')), 'under its own name'); assert.ok(asked.some((a) => a.startsWith('POST 2.inflite.ai/v2/signin/start')));
  // (as if the last whole look were in the five minutes before)
  broken.add('www.strava.com'); await db.batch([db.prepare('UPDATE parts SET at = at - 300000'), db.prepare('UPDATE checks SET at = at - 300000')]); await run(); assert.equal(await count('SELECT count(*) AS n FROM incidents'), 0); await run(); const [x] = await incidentsSince(db, 0); assert.equal(x!.title, 'Strava isn’t answering'); assert.equal(await count('SELECT sum(down) AS n FROM counted'), 1);
  assert.deepEqual(pushed.map((p) => p.to), ['owner', 'tom']); assert.equal(pushed[0]!.note.url, `https://status2.inflite.ai/i/${x!.id}`); assert.equal(await count('SELECT count(*) AS n FROM subs'), 2, 'the one that’s gone is let go of'); assert.equal(await count('SELECT count(*) AS n FROM tell'), 0, 'the email went too'); assert.equal(await count('SELECT count(*) AS n FROM guard'), 0);
  broken.clear(); await run(); await run(); assert.ok((await incidentsSince(db, 0))[0]!.ended); assert.deepEqual(pushed.slice(2).map((p) => p.note.title), ['Strava is answering again', 'Strava is answering again']); assert.equal(await count('SELECT count(*) AS n FROM tell'), 0);
});
test('and taking a browser, with the day’s salt, the tries it counts and the room it makes', async () => {
  const env = { DB: db, KEEP_KEY, OWN: 'https://status2.inflite.ai' } as unknown as Env, now = Date.now(), w = { now: () => now, get: async () => new Response(null, { status: 201 }) }; for (let i = 0; i < 10; i++) await take(env, named('maya'), { parts: i % 2 ? ['chat'] : [], works: false }, '2001:db8::1', now, w); await assert.rejects(take(env, named('maya'), { parts: [], works: true }, '2001:db8::2', now, w), /Come back in an hour/); assert.equal(await count("SELECT count(*) AS n FROM subs WHERE parts = '[\"chat\"]' AND works = 0 AND own = 0 AND worked IS NOT NULL"), 1); assert.equal(await count('SELECT n FROM turns'), 11);
});
