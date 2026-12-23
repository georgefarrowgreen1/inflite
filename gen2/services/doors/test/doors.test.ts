// Before the doors have a page of their own: an old address is answered by the app it was always for, untouched.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync, readdirSync } from 'node:fs'; import { DatabaseSync } from 'node:sqlite';
import doors, { appAt, behind, type Env } from '../src/index.ts';

const HOSTS = 'os.inflite.ai=today,next.inflite.ai=today,email.inflite.ai=mail,chat.inflite.ai=chat, astra.inflite.ai=astra';
const world = (down = false) => { const asked: [string, Request][] = [], door = (n: string) => ({ async fetch(r: Request) { asked.push([n, r]); if (down) throw new TypeError('gone'); return new Response(n, { status: 206, headers: { 'set-cookie': 'a=1' } }); } }); return { asked, env: { APPS: door('apps'), EMAIL: door('email'), TODAY: door('today'), NEXT: door('next'), HOME: 'https://inflite.ai', HOSTS } as unknown as Env }; };
const go = (w: ReturnType<typeof world>, url: string, o?: RequestInit) => doors.fetch(new Request(url, o), w.env);

test('each address is the first generation’s Worker for that app, and what it says comes back as it is', async () => {
  const w = world(); for (const [at, who] of [['https://chat.inflite.ai/#open=x', 'apps'], ['https://email.inflite.ai/', 'email'], ['https://os.inflite.ai/sw.js', 'today'], ['https://astra.inflite.ai/x?y=1', 'apps'], ['https://next.inflite.ai/', 'next']] as const) { const r = await go(w, at); assert.equal(await r.text(), who); assert.equal(r.status, 206); assert.equal(r.headers.get('set-cookie'), 'a=1'); }
  const sent = new Request('https://chat.inflite.ai/x', { method: 'POST', body: 'hello' }); await doors.fetch(sent, w.env); assert.equal(w.asked.at(-1)![1], sent, 'the same request, not a copy');
});
test('an address that isn’t one of them is nobody’s', async () => { const w = world(); for (const h of ['inflite.ai', '2.inflite.ai', 'account.inflite.ai', 'chat.inflite.ai.example', '=chat']) { if (h !== '=chat') assert.equal((await go(w, `https://${h}/`)).status, 404, h); assert.equal(appAt(w.env, h), null); } assert.equal(w.asked.length, 0); });
test('1.0 gone: still a way to InFlite, and one that no browser keeps', async (t) => { t.mock.method(console, 'error', () => {}); const r = await go(world(true), 'https://chat.inflite.ai/'); assert.equal(r.status, 302); assert.equal(r.headers.get('location'), 'https://inflite.ai'); assert.equal(r.headers.get('cache-control'), 'no-store'); });
test('Mail and the front have Workers of their own, so has next.inflite.ai, and the rest share one', () => { const { env } = world(); assert.equal(behind(env, 'today', 'next.inflite.ai'), env.NEXT); assert.equal(behind(env, 'today', 'os.inflite.ai'), env.TODAY); assert.equal(behind(env, 'mail'), env.EMAIL); assert.equal(behind(env, 'today'), env.TODAY); for (const a of ['chat', 'weather', 'money', 'fitness', 'astra'] as const) assert.equal(behind(env, a), env.APPS); });
test('only how often is counted, and only these things', () => {
  const at = new URL('../migrations/', import.meta.url), db = new DatabaseSync(':memory:'); for (const f of readdirSync(at).sort()) db.exec(readFileSync(new URL(f, at), 'utf8')); const add = (what: string) => db.prepare('INSERT INTO seen VALUES (?, ?, ?, 1) ON CONFLICT DO UPDATE SET n = n + 1').run('2026-12-26', 'chat.inflite.ai', what);
  for (const w of ['opened', 'on', 'waiting', 'older', 'worker', 'call', 'opened']) add(w); assert.equal(db.prepare("SELECT n FROM seen WHERE what = 'opened'").get()!.n, 2); assert.throws(() => add('who')); assert.deepEqual(db.prepare('PRAGMA table_info(seen)').all().map((c) => c.name), ['day', 'host', 'what', 'n']);
});
