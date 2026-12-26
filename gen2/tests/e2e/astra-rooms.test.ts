// Astra's rooms through the front door, with every Worker real and joined as it's sent: who's let in, two friends seeing each other ride, a phone beside
// one of them, and what ends it. (What a room does with what it hears is live's own tests')
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict';
import type { Browser } from 'playwright'; import { launch } from '../../tools/browser.mjs'; import { device, join, type Device } from './people.ts'; import { stack, type Stack } from './stack.ts';

interface Person { account: string; cookie: string; d: Device; ask(path: string, method?: string, body?: object): Promise<{ status: number; body: Record<string, unknown> & { error?: { code: string; message: string } } }> }
let s: Stack, b: Browser, maya: Person, tom: Person;
async function joined(link: string, name: string): Promise<Person> {
  const d = await device(b, s), { account } = await join(d, link, name), c = (await d.context.cookies()).find((x) => x.name === '__Host-inflite')!, cookie = `${c.name}=${c.value}`;
  return { account, cookie, d, async ask(path, method = 'GET', body) { const r = await fetch(s.url + path, { method, headers: { cookie, origin: s.url, ...body && { 'content-type': 'application/json' } }, body: body && JSON.stringify(body) }), t = await r.text(); return { status: r.status, body: t ? JSON.parse(t) : {} }; } };
}
before(async () => {
  [s, b] = await Promise.all([stack({ entry: 'tests/e2e/hands.ts' }), launch()]); maya = await joined(await s.invite(), 'Maya'); const { body } = await maya.ask('/v2/invites', 'POST', { role: 'member', friend: true }); tom = await joined(body.url as string, 'Tom');
}, { timeout: 120_000 });
after(async () => { await b?.close(); await s?.stop(); });
/** Astra's home is here for them, as its move would leave it. */
const here = async (p: Person) => { await (await s.db('core')).prepare("INSERT INTO crossings (account, area, state, started, switched) VALUES (?1, 'astra', 'on', 1, 1)").bind(p.account).run(); };
type Said = Record<string, unknown> & { t: string; riders?: { id: string; name: string }[] };
const WORLD = '/v2/astra/world', RIDE = '/v2/astra/pair?as=ride', PHONE = '/v2/astra/pair?as=phone';
async function open(p: Person, path: string) {
  const ws = new WebSocket(s.url.replace('http', 'ws') + path, { headers: { cookie: p.cookie, origin: s.url } } as never), said: Said[] = []; let inside = false, closed: number | null = null, n = 0; ws.onopen = () => { inside = true; }; ws.onmessage = (m) => { said.push(JSON.parse(m.data as string) as Said); }; ws.onerror = () => { closed ??= 0; }; ws.onclose = (e) => { closed = e.code; };
  const until = async <T>(f: () => T | undefined | false | null, what: string): Promise<T> => { const end = Date.now() + 10_000; for (;;) { const v = f(); if (v) return v; if (Date.now() > end) throw new Error(`never came: ${what}. ${JSON.stringify(said).slice(0, 400)}`); await new Promise((x) => setTimeout(x, 20)); } }, say = (m: object) => ws.send(JSON.stringify(m));
  await until(() => inside || closed !== null, `the way in to ${path}`); return { ws, said, until, say, inside, closed: () => closed, at(op: string, o: object = {}) { const k = ++n; say({ paths: 4, volcano: true, edge: 0, s: 5, dir: 1, speed: 9, pick: 0, ...o, t: 'at', n: k, op }); return until(() => said.find((m) => m.n === k), op); } };
}

test('until Astra’s theirs, the rooms are there and every way in says it isn’t', async () => {
  for (const [path, method, body] of [['/v2/astra/riding'], ['/v2/astra/next'], ['/v2/astra/next', 'PUT', { route: 'lake', dir: 1 }]] as [string, string?, object?][]) { const r = await maya.ask(path, method, body); assert.deepEqual([r.status, r.body.error?.code, r.body.error?.message], [422, 'cannot', 'Astra hasn’t moved here yet.'], path); }
  for (const path of [WORLD, RIDE, PHONE]) assert.equal((await open(maya, path)).inside, false, path); const out = await fetch(`${s.url}/v2/astra/riding`); assert.equal(out.status, 401);
});
/** Both of them on the open road, each having said where they are and heard of the other. */
async function riding() {
  const m = await open(maya, WORLD), t = await open(tom, WORLD), M = { session: (await m.at('join')).session }, T = { session: (await t.at('join')).session }, see = async () => { await m.at('move', M); const hers = (await t.at('move', T)).riders!, his = (await m.at('move', M)).riders!; return [his, hers].map((r) => r.map((x) => x.name)); };
  return { m, t, see, close: () => { for (const x of [m, t]) x.ws.close(1000); } };
}
const pose = { t: 'p', seq: 1, edge: 0, s: 20, dir: 1, speed: 9, pick: 0, lane: 0, standing: false, sampleMs: 0 }, data = { paths: 4, volcano: true, edge: 3, s: 100, dir: 1, pick: 0, turns: true, seconds: 60, metres: 500, speed: 8, climb: 4, remaining: 200, grade: 2, ahead: Array.from({ length: 41 }, (_, i) => [0, i * 25, i]) };

test('two friends see each other ride, by name, and it’s our own page that may ask', async () => {
  await here(maya); await here(tom); const r = await riding(); assert.deepEqual(await r.see(), [['Tom'], ['Maya']]); r.m.say(pose); assert.equal((await r.t.until(() => r.t.said.find((x) => x.t === 'p'), 'her pose')).id, maya.account);
  const out = await tom.ask('/v2/astra/riding'); assert.deepEqual((out.body.riders as { name: string }[]).map((x) => x.name), ['Maya']); assert.equal(out.body.mine, 'riding'); r.close();
  // (a page is held to where it may go. Another site's isn't let in, whoever's signed in)
  const from = await tom.d.page.evaluate((path) => new Promise<string>((done) => { const ws = new WebSocket(location.origin.replace('http', 'ws') + path); ws.onerror = () => done('turned away'); ws.onopen = () => ws.send(JSON.stringify({ t: 'at', n: 1, op: 'list', paths: 4, volcano: true, edge: 0, s: 5, dir: 1, speed: 9, pick: 0 })); ws.onmessage = (x) => { done((JSON.parse(x.data as string) as { t: string }).t); ws.close(); }; }), WORLD); assert.equal(from, 'at');
  const other = new WebSocket(s.url.replace('http', 'ws') + WORLD, { headers: { cookie: tom.cookie, origin: 'https://other.example' } } as never); assert.equal(await new Promise((f) => { other.onopen = () => f('in'); other.onerror = () => f('out'); }), 'out');
});
test('a block is heard on the road at once, and lifting it as well', async () => {
  const chat = await s.db('chat'); for (const k of ['home', 'told']) await chat.prepare("UPDATE facts SET v = 'here' WHERE k = ?1").bind(k).run();
  const r = await riding(), at = `/v2/chats/blocks/${tom.account}`, soon = async (is: string[][]) => { const end = Date.now() + 10_000; let seen: string[][] = []; while (Date.now() < end) { seen = await r.see(); if (JSON.stringify(seen) === JSON.stringify(is)) return; await new Promise((f) => setTimeout(f, 500)); } assert.deepEqual(seen, is); };
  // (by itself, a room asks again who rides with whom only after half a minute)
  await soon([['Tom'], ['Maya']]); assert.ok((await maya.ask(at, 'PUT')).status < 300); await soon([[], []]); assert.ok((await maya.ask(at, 'DELETE')).status < 300); await soon([['Tom'], ['Maya']]); r.close();
});
test('a phone turns the ride, a route waits for it, and signing out ends every bit of it and nobody else’s', async () => {
  const r = await riding(), ride = await open(maya, RIDE), phone = await open(maya, PHONE); await phone.until(() => phone.said.some((x) => x.t === 'ride' && x.on === true), 'that there’s a ride'); ride.say({ t: 'f', data }); await phone.until(() => phone.said.some((x) => x.t === 'f'), 'the ride');
  phone.say({ t: 'do', n: 1, kind: 'turn', edge: 3, dir: 1, pick: 1 }); const d = await ride.until(() => ride.said.find((x) => x.t === 'do'), 'the turn'); ride.say({ t: 'did', n: d.n }); await phone.until(() => phone.said.some((x) => x.t === 'did' && x.n === 1), 'that it’s done');
  assert.equal((await maya.ask('/v2/astra/next', 'PUT', { route: 'lake', dir: 1 })).status, 200); const next = (await maya.ask('/v2/astra/next')).body.next as { id: string; route: string }; assert.equal(next.route, 'lake'); assert.deepEqual((await maya.ask(`/v2/astra/next/${next.id}`, 'DELETE')).body, { route: 'lake', dir: 1 }); assert.equal((await maya.ask(`/v2/astra/next/${next.id}`, 'DELETE')).status, 404);
  await r.see(); assert.ok((await maya.ask('/v2/signout', 'POST')).status < 300); for (const [x, what] of [[r.m, 'the road'], [ride, 'the ride'], [phone, 'the phone']] as const) { await x.until(() => x.closed() !== null, `${what} to close`); assert.equal(x.closed(), 4001, what); assert.equal(x.said.at(-1)!.why, 'signed-out', what); }
  assert.equal(r.t.closed(), null); assert.equal((await open(maya, WORLD)).inside, false); r.t.ws.close(1000);
});
