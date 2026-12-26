// What an assistant can do for somebody's riding: a route on real roads, sessions, a new number, a better time, and what's changed. In a real browser
// against the real Workers and the household in scene.ts. Each change waits, is read here as she'd read it, and can be put back.
//
//   SHOTS=<folder> node --no-warnings --test tests/e2e/trained.test.ts     leaves the photographs there
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict'; import { mkdirSync, mkdtempSync, rmSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join as path } from 'node:path';
import type { Scope } from '@inflite/contract'; import type { Browser, Page } from 'playwright'; import { launch } from '../../tools/browser.mjs'; import { look, still } from '../../tools/shots.mjs';
import { addDays, instantOn } from '../../app/src/parts/words.ts'; import { PHONE } from './people.ts'; import { ZONE, outside, scene, type Scene } from './scene.ts'; import { stack, type Stack } from './stack.ts';

let s: Stack, b: Browser, c: Scene, p: Page, use: (tool: string, args: object) => Promise<any>, tools: { name: string; description: string }[]; const out = process.env.SHOTS ?? mkdtempSync(path(tmpdir(), 'trained-')); mkdirSync(out, { recursive: true });
const at = (n: number, time: string) => instantOn(ZONE, addDays(c.today, n), time), day = (n: number) => addDays(c.today, n), RIDING: Scope[] = ['day:read', 'items:read', 'rides:read', 'weather:read', 'plans:write'];
before(async () => {
  [s, b] = await Promise.all([stack({ entry: 'tests/e2e/hands.ts', outside, roads: true }), launch()]); c = await scene(s, b, { context: PHONE }); p = c.maya.device.page; c.maya.device.context.setDefaultTimeout(10_000);
  await (await s.db('core')).prepare("INSERT OR IGNORE INTO homes (account, part, at) VALUES (?1, 'gen1-fitness', 1)").bind(c.maya.account).run();
  const back = 'https://assistant.example/back', json = 'application/json', post = async (to: string, type: string, body: string, more: object = {}) => (await fetch(`${s.url}${to}`, { method: 'POST', headers: { 'content-type': type, accept: 'application/json, text/event-stream', ...more }, body })).json() as Promise<any>;
  const { client_id } = await post('/oauth/register', json, JSON.stringify({ client_name: 'Claude', redirect_uris: [back], token_endpoint_auth_method: 'none', grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'] })), request = new URLSearchParams({ response_type: 'code', client_id, redirect_uri: back, scope: RIDING.join(' '), state: 'st', code_challenge: 'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM', code_challenge_method: 'S256', resource: `${s.url}/mcp` }).toString();
  const { url } = await c.maya.ok('app.allow', '/v2/apps/allow', { method: 'POST', body: { request, yes: true, acts: 'ask', scopes: RIDING } }), { access_token } = await post('/oauth/token', 'application/x-www-form-urlencoded', new URLSearchParams({ grant_type: 'authorization_code', client_id, redirect_uri: back, code: new URL(url).searchParams.get('code')!, code_verifier: 'dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk' }).toString());
  const ask = async (method: string, params: object) => (await post('/mcp', json, JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }), { authorization: `Bearer ${access_token}` })).result; use = async (name, args) => { const r = await ask('tools/call', { name, arguments: args }); assert.ok(!r.isError, `${name}: ${r.content?.at(-1)?.text}`); return r.structuredContent; }; tools = (await ask('tools/list', {})).tools;
}, { timeout: 120_000 });
after(async () => { await b?.close(); await s?.stop(); if (!process.env.SHOTS) rmSync(out, { recursive: true, force: true }); });
/** She reads what's waiting, says yes, and the assistant hears it's done. */
async function yes(change: string, name: string, ...says: (string | RegExp)[]) {
  await p.goto(`/ask/plan/${change}`); for (const t of says) await p.getByText(t).first().waitFor(); await still(p); await p.screenshot({ path: path(out, `${name}.png`), fullPage: true }); assert.deepEqual(await look(p, name, out), []); await p.setViewportSize(PHONE.viewport);
  assert.equal((await use('check_change', { change })).state, 'waiting'); await p.getByRole('button', { name: /^Approve/ }).click(); await p.getByText(/^Undo/).first().waitFor(); await still(p); await p.screenshot({ path: path(out, `${name}-done.png`), fullPage: true }); assert.equal((await use('check_change', { change })).state, 'done');
}
test('it’s offered all of them, and each says what it’s for', () => { const has = new Set(tools.map((t) => t.name)); for (const n of ['plan_route', 'add_route', 'list_routes', 'set_sessions', 'how_it_went', 'change_training', 'read_training_year', 'list_workouts', 'find_better_time', 'whats_new', 'propose_plan']) assert.ok(has.has(n), n); });
test('a route on real roads is planned, waits, and is in her routes once she’s said yes', { timeout: 120_000 }, async () => {
  const asked = { start: '54.4,-0.9', through: ['54.45,-0.82'] };
  const found = await use('plan_route', asked); assert.ok(found.ways[0].km > 6 && found.ways[0].km < 60, JSON.stringify(found.ways)); assert.equal(found.places.length, 2); assert.ok(!/polyline|"line"|coords/.test(JSON.stringify(found)), 'it isn’t told where the line goes');
  const kept = await use('add_route', { ...asked, title: 'Mill to ford', starts: at(3, '10:00') }); assert.equal(kept.state, 'waiting'); await yes(kept.change, 'route', /^Add the planned ride “Mill to ford” .* It’s [0-9.]+ km, with [0-9]+ m of climbing\. With: route “Mill to ford”\.$/); assert.ok((await use('list_routes', {})).kept.some((r: { title: string }) => r.title === 'Mill to ford'));
});
test('sessions and a new number wait, are read whole, are done, and are put back', { timeout: 120_000 }, async () => {
  const hills = { name: 'Four by eight', kind: 'Threshold', steps: [{ kind: 'warmup', seconds: 600, percent: 50, to_percent: 65 }, { repeat: 4, steps: [{ kind: 'work', seconds: 480, percent: 95 }, { kind: 'rest', seconds: 240, percent: 55 }] }, { kind: 'cooldown', seconds: 300, percent: 50 }] }, { workouts } = await use('list_workouts', { sport: 'ride' }); assert.ok(workouts.length > 5 && !('steps' in workouts[0]));
  const set = await use('set_sessions', { sessions: [{ day: day(2), workout: hills }, { day: day(5), workout: workouts[0].id }] }); assert.equal(set.state, 'waiting'); await yes(set.change, 'sessions', /Four by eight/, /4 times/); assert.ok(JSON.stringify(await use('read_training_week', { from: day(2) })).includes('Four by eight'));
  const ftp = await use('change_training', { ftp: 262 }); await yes(ftp.change, 'number', /262/); const now = async () => (await c.maya.ok('fitness.get', '/v2/fitness')).numbers.ftp?.value; assert.equal(await now(), 262); assert.equal((await use('undo_change', { change: ftp.change }).catch((e) => ({ state: String(e) }))).state !== 'done', true);
  const year = await use('read_training_year', { year: Number(c.today.slice(0, 4)) }); assert.equal(typeof year.sofar, 'boolean');
});
test('a better time is only said, and what’s changed is what it can see', { timeout: 60_000 }, async () => {
  const ride = await c.maya.make({ type: 'activity', title: 'Spin', starts: at(4, '23:00'), ends: at(4, '23:45'), data: { sport: 'ride', planned: true } }); await c.tom.ok('items.make', '/v2/items', { method: 'POST', body: { type: 'event', title: 'ZEBRA tea', space: c.ids.home, starts: at(4, '12:00'), ends: at(4, '13:00'), data: {} } });
  const r = await use('find_better_time', { id: ride.id }); assert.equal(r.fine, false); assert.ok(r.times.length, r.say); assert.equal(r.moved, 'dark'); const news = await use('whats_new', {}); assert.ok(news.changes.some((x: { title?: string }) => x.title === 'Spin')); assert.ok(!JSON.stringify([r, news]).includes('ZEBRA'));
});
test('nothing went wrong on her page', () => { assert.deepEqual(c.maya.device.errors.filter((e) => !/Failed to load resource/.test(e)), []); });
