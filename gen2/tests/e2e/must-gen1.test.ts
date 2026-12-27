// Everybody moving here because they have to, beside a running first generation, with every area saying so: investments, the owner's mailbox, chats and Astra, which nobody had ever moved for real.
// Ada has a lot there, and is the owner. Max has only ever had a password. Nia has next to nothing: one note, two chats and a group. Fen has never opened InFlite 2, and Gil never does.
// Each opens InFlite once, and closes it. What's counted on both sides is asked of each side itself, not of the move. It fills that first generation itself, with people nobody else's tests know.
//   GEN1_STATE=/tmp/gen1 node tools/gen1.mjs     and then     GEN1_STATE=/tmp/gen1 node --test tests/e2e/must-gen1.test.ts
import { after, before, describe, test } from 'node:test'; import assert from 'node:assert/strict'; import { createHash, randomBytes } from 'node:crypto'; import { request } from 'node:http'; import { join as path } from 'node:path'; import { pathToFileURL } from 'node:url';
import { convertV4MiniflareOptions, Miniflare, Response as Said } from 'miniflare'; import type { Browser, Page } from 'playwright'; import type { ItemOf } from '@inflite/contract';
import { launch } from '../../tools/browser.mjs'; import { ready, tell } from './chatting.ts'; import { database, notified, standing } from './moving.ts'; import { device, type Device } from './people.ts'; import { gen1Of, signInThere, stack, type Gen1, type Gen1Person, type Stack } from './stack.ts'; import type {} from './chat-move-hands.ts';

const folder = process.env.GEN1_STATE, skip = folder ? false : 'GEN1_STATE isn’t set', AREAS = ['diary', 'files', 'photo', 'weather', 'fitness', 'money', 'mail', 'chat', 'astra'], MUST = AREAS.map((a) => `${a}:must`).join();
type Jwk = JsonWebKey; interface There extends Gen1Person { chatToken: string; privJwk: Jwk; pub: Jwk }
const g = folder ? gen1Of(folder) as Gen1 & { admin: There; member: There; persist: { mail: string } } : null!;
const until = async <T>(what: string, f: () => Promise<T | null | undefined | false>, secs = 60, why?: () => Promise<string>): Promise<T> => { let last: unknown; for (const end = Date.now() + secs * 1000; Date.now() < end; await new Promise((r) => setTimeout(r, 300))) try { const x = await f(); if (x) return x; last = x; } catch (e) { last = e; } throw new Error(`never happened: ${what}. ${last instanceof Error ? last.message : ''} ${await why?.().catch(String) ?? ''}`); };

/* ---- the older one, asked as its own pages ask ---- */
interface Sealer { newIdentity(): Promise<{ privJwk: Jwk; pub: Jwk }>; newSalt(): string; fromPassword(p: string, salt: string): Promise<{ proof: string; lockKey: CryptoKey }>; lock(k: CryptoKey, o: object): Promise<string>; importPriv(j: Jwk): Promise<CryptoKey>; pair(k: CryptoKey, pub: Jwk): Promise<CryptoKey>; seal(k: CryptoKey, meta: object, o: object): Promise<string>; open(k: CryptoKey, meta: object, ct: string): Promise<{ t: string }>; sealGroup(meta: object, o: object): Promise<{ body: string; key: string; h: string }>; openGroup(meta: object, key: string, body: string): Promise<{ t: string }> }
let E2E: Sealer;
async function ask<T = any>(who: Partial<There> & { ip: string }, app: '' | 'auth' | 'chat', at: string, method = 'GET', body?: object): Promise<{ j: T; cookie?: string }> {
  const host = (app ? `${app}.` : '') + new URL(g.hub).host, data = body && JSON.stringify(body);
  for (let n = 0; ; n++) {
    const r = await new Promise<{ s: number; t: string; cookie?: string }>((done, fail) => { const q = request({ host: '127.0.0.1', port: g.ports.front, path: at, method, agent: false, headers: { host, origin: `http://${host}`, 'cf-connecting-ip': who.ip, 'x-inflite': '1', ...who.id ? { 'x-inflite-owner': who.id } : {}, ...app === 'chat' && who.chatToken ? { authorization: `Bearer ${who.chatToken}` } : who.cookie ? { cookie: who.cookie } : {}, ...data ? { 'content-type': 'application/json', 'content-length': Buffer.byteLength(data) } : {} } }, (r) => { let t = ''; r.setEncoding('utf8').on('data', (x: string) => { t += x; }).on('end', () => done({ s: r.statusCode!, t, cookie: r.headers['set-cookie']?.map((x) => x.split(';')[0]!).find((x) => /^(__Secure-)?account=./.test(x)) })); }); q.on('error', fail); q.end(data); });
    if (r.s === 429 && n < 14) { await new Promise((f) => setTimeout(f, 5000)); continue; } if (r.s >= 300) throw new Error(`${method} ${app} ${at}: ${r.s} ${r.t.slice(0, 200)}`); return { j: (r.t ? JSON.parse(r.t) : null) as T, cookie: r.cookie };
  }
}
/** Somebody joins there, with a password and nothing else. */
async function joins(name: string, n: number): Promise<There> {
  const tag = randomBytes(4).toString('hex'), who = { name, handle: `${name.toLowerCase()}${tag}`, email: `${name.toLowerCase()}-${tag}@inflite.example`, password: `correct-horse-${tag}`, ip: `203.0.113.${n}` }, id = await E2E.newIdentity(), salt = E2E.newSalt(), k = await E2E.fromPassword(who.password, salt);
  const { cookie } = await ask(who, 'auth', '/api/account/signup', 'POST', { name, handle: who.handle, email: who.email, salt, proof: k.proof, vault: await E2E.lock(k.lockKey, { ecdh: id.privJwk }), pub: id.pub }), word = randomBytes(32).toString('base64url');
  const { j: { code } } = await ask({ ...who, cookie }, 'auth', '/api/account/handback', 'POST', { app: 'inflight', ask: createHash('sha256').update(word).digest('base64url'), box: 'x'.repeat(48) }), { j: c } = await ask(who, 'chat', '/api/pigeon/handback', 'POST', { code, verifier: word });
  const q = database(folder!); q.prepare('UPDATE pg_users SET email_ok = 1 WHERE id = ?').run(c.me.id); q.close(); return { ...who, id: c.me.id, cookie: cookie!, chatToken: c.token, privJwk: id.privJwk, pub: id.pub };
}
const chat = async <T = any>(who: There, at: string, method = 'GET', body?: object) => (await ask<T>(who, 'chat', `/api/pigeon/${at}`, method, body)).j, base = async (a: There, b: { pub: Jwk }) => E2E.pair(await E2E.importPriv(a.privJwk), b.pub);
const friends = async (a: There, b: There) => { await chat(a, 'friends', 'POST', { handle: b.handle }); await chat(b, 'friends-respond', 'POST', { id: a.id, accept: true }); };
/** Written in the older Chat, by somebody who has only that. */
async function writes(from: There, to: There, t: string): Promise<void> { const id = crypto.randomUUID(); await chat(from, 'messages', 'POST', { id, to: to.id, instant: true, ct: await E2E.seal(await base(from, to), { id, from: from.id, to: to.id, type: 'msg' }, { t }) }); }
async function writesAll(from: There, group: string, all: There[], t: string): Promise<void> { const id = crypto.randomUUID(), { body, key, h } = await E2E.sealGroup({ type: 'msg', id, from: from.id, group }, { t }); await chat(from, 'group-messages', 'POST', { id, group, instant: true, body, keys: Object.fromEntries(await Promise.all(all.map(async (m) => [m.id, await E2E.seal(await base(from, m), { type: 'wrap', id, from: from.id, to: m.id }, { k: key, h })]))) }); }
/** What somebody who has only the older Chat reads there. */
const reads = async (me: There, them: There): Promise<string[]> => { const k = await base(me, them), { messages } = await chat<{ messages: { id: string; from: string; ct?: string }[] }>(me, `messages?with=${them.id}`); return Promise.all(messages.map(async (m) => m.ct ? (await E2E.open(k, { type: 'msg', id: m.id, from: m.from, to: m.from === me.id ? them.id : me.id }, m.ct)).t : '')); };

/* ---- here ---- */
interface Someone { d: Device; p: Page; account: string; there: There } interface Step { area: string; part: string; state: string; step: string; note: string | null; there: number | null; here: number | null }
let s: Stack, b: Browser;
/** Each comes in for the first time as somebody signed in there does, makes a passkey, and opens the older Chat's key with the password they had. Nothing else is pressed. */
async function comes(there: There): Promise<Someone> {
  const d = await device(b, s); d.context.setDefaultTimeout(20_000); await d.context.addCookies([{ name: 'account', value: await signInThere(g, there), url: s.url }]);
  const account = await d.page.evaluate(async () => (await hands.session.carryOn()).me.account); await d.page.evaluate(() => hands.session.addPasskey()); assert.equal((await d.page.evaluate((w) => hands.session.setUpKey(w), there.password)).chat, 'brought', `${there.name}’s old password opens their old key`); return { d, p: d.page, account, there };
}
const closes = (x: Someone) => x.p.goto('about:blank'), opens = async (x: Someone) => { await x.p.goto(s.url); await x.p.waitForFunction(() => !!globalThis.hands?.data.me.value); };
/** InFlite's own clock comes round for one of theirs, whatever the time really is. */
const round = async (account: string, area: string) => { const o = await s.mf.getDurableObjectNamespace('ACCOUNT', 'live') as unknown as { idFromName(n: string): unknown; get(id: unknown): { run(a: string, op: string, args: unknown[]): Promise<unknown> } }; await o.get(o.idFromName(account)).run(account, 'stir', [area]); };
const rows = async (account: string) => (await (await s.db('live')).prepare("SELECT area, part, state, step, note, there, here FROM moves WHERE account = ?1 AND area <> 'offer' ORDER BY area, part").bind(account).all<Step>()).results, of = async (account: string, area: string) => (await rows(account)).filter((r) => r.area === area);
/** It gets to the end on timers of its own: nothing here hurries it, or a step that had stopped for good would be woken by the looking. */
const ends = (account: string, area: string, step?: string, secs = 150) => until(`${area} is at its end`, async () => { const r = await of(account, area); return r.length > 0 && r.every((x) => x.state === 'moved' && (!step || x.step === step)) && r; }, secs, async () => `${JSON.stringify(await rows(account))} ${await standing(s)}`);
const home = async () => (await (await s.db('chat')).prepare("SELECT v FROM facts WHERE k = 'home'").first<string>('v')) ?? 'gen1', chats = async (sql: string, ...v: string[]) => (await (await s.db('chat')).prepare(sql).bind(...v).all<Record<string, any>>()).results;
/** Their page has gone over, and is at work here. */
const here = (x: Someone) => until(`${x.there.name}’s page has changed over`, () => x.p.evaluate(() => moved.home.value === 'here' && talk.standing.value === 'ready' && !!talk.chats.value), 60, async () => JSON.stringify([await home(), await x.p.evaluate(() => [moved.home.value, talk.standing.value, globalThis.chats.standing.value, talk.chats.value?.length ?? null, hands.session.keyState.value, hands.data.state.value, document.body.innerText.slice(0, 300)]), x.d.errors]));
/** Everything somebody has in their chats here that says this. */
const finds = (x: Someone, words: string) => x.p.evaluate(async (w) => (await talk.search(w)).length, words);
const prices = async (u: URL): Promise<Said> => {
  if (u.pathname.endsWith('/eurofxref-daily.xml')) return new Said(`<Envelope><Cube><Cube time='${new Date().toISOString().slice(0, 10)}'><Cube currency='USD' rate='1'/><Cube currency='GBP' rate='.7731'/></Cube></Cube></Envelope>`, { headers: { 'content-type': 'text/xml' } }); if (u.hostname === 'fcm.googleapis.com') return new Said(null, { status: 201 });
  if (/^\/v[18]\/finance\//.test(u.pathname)) { const r = await fetch(`http://127.0.0.1:${g.ports.markets}${u.pathname}${u.search}`); return new Said(await r.text(), { status: r.status, headers: { 'content-type': 'application/json' } }); } return new Said('There’s no internet here.', { status: 503 });
};
const starts = async (moves: string) => { [s, b] = await Promise.all([stack({ entry: 'tests/e2e/chat-move-hands.ts', gen1: folder, vars: { identity: { OWNER_GEN1: g.admin.id }, live: { MOVES: moves } }, outside: prices }), launch()]); };

/* ---- investments, counted on both sides ---- */
interface Market { holdings: { symbol: string; qty: number; cost: number | null; buys: number; alert?: number | null }[]; cash: { amount: number }[]; isa: { paid: number; said: boolean }; buys?: { qty: number; price: number | null }[] }
async function sameMoney(x: Someone): Promise<number> {
  const m = (await ask<Market>(x.there, '', '/api/markets/me')).j, all = (await x.p.evaluate(async () => (await hands.data.call('items.list', { query: { type: 'money', limit: 100 } })).items as unknown[]) as ItemOf<'money'>[]), kind = (k: string) => all.filter((i) => i.data.kind === k), held = all.filter((i) => i.data.symbol);
  assert.deepEqual(held.map((i) => [i.data.symbol, i.data.units ?? 0, i.data.alerts?.[0]?.pct ?? null]).sort(), m.holdings.map((h) => [h.symbol, h.qty, h.alert ?? null]).sort(), 'each there is, and how many, and when to tell'); for (const h of m.holdings) { const i = held.find((x) => x.data.symbol === h.symbol)!; if (h.qty && h.cost) assert.ok(Math.abs(i.data.each! - h.cost) < .001, `what one of ${h.symbol} cost`); if (h.buys) assert.equal(i.data.trades?.length, (await ask<Market>(x.there, '', `/api/markets/buys?s=${encodeURIComponent(h.symbol)}`)).j.buys!.length, `buys and sales of ${h.symbol}`); }
  assert.deepEqual(kind('account').map((i) => i.data.amount).sort(), m.cash.map((c) => Math.round(c.amount * 100)).sort(), 'what’s saved'); assert.deepEqual(kind('isa').map((i) => i.data.amount), m.isa.said ? [Math.round(m.isa.paid * 100)] : [], 'the ISA'); return m.holdings.length + m.cash.length;
}

/* ---- the older Mail's own database, which live is given to both; here each has its own, so what's in it is put where InFlite 2 looks ---- */
async function mailbox(): Promise<{ messages: number; files: number }> {
  const beside = new Miniflare(convertV4MiniflareOptions({ host: '127.0.0.1', port: 0, cf: false, telemetry: { enabled: false }, resourcePersistencePath: path(g.persist.mail, 'v3'), workers: [{ name: 'beside', modules: true, script: 'export default {}', compatibilityDate: '2026-10-01', d1Databases: { DB: 'DB' }, r2Buckets: { MAIL: 'MAIL' } }] })); await beside.ready;
  try {
    const db = await beside.getD1Database('DB', 'beside') as unknown as D1Database, files = await beside.getR2Bucket('MAIL', 'beside') as unknown as R2Bucket, to = await s.mf.getD1Database('OLD_DB', 'mail') as unknown as D1Database, into = await s.mf.getR2Bucket('OLD_MAIL', 'mail') as unknown as R2Bucket, ops: D1PreparedStatement[] = [];
    const parts = (await db.prepare("SELECT type, name, sql FROM sqlite_master WHERE sql IS NOT NULL AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' ORDER BY type <> 'table', rowid").all<{ type: string; name: string; sql: string }>()).results; for (const p of parts) ops.push(to.prepare(p.sql));
    for (const { name } of parts.filter((p) => p.type === 'table')) for (const r of (await db.prepare(`SELECT * FROM "${name}" ORDER BY rowid`).all<Record<string, string | number | null>>()).results) ops.push(to.prepare(`INSERT INTO "${name}" (${Object.keys(r).map((k) => `"${k}"`).join()}) VALUES (${Object.keys(r).map((_, i) => `?${i + 1}`).join()})`).bind(...Object.values(r)));
    await to.batch(ops); const { objects } = await files.list(); for (const o of objects) await into.put(o.key, await (await files.get(o.key))!.arrayBuffer(), { httpMetadata: o.httpMetadata, customMetadata: o.customMetadata }); return { messages: (await to.prepare('SELECT count(*) AS n FROM messages').first<number>('n'))!, files: objects.length };
  } finally { await beside.dispose(); }
}

before(async () => { if (g) ({ E2E } = await import(pathToFileURL(path(g.src.gf, 'pigeon/crypto.js')).href) as { E2E: Sealer }); });

describe('with every area having to come', { skip }, () => {
  let ada: Someone, max: Someone, nia: Someone, fen: Someone, box: { messages: number; files: number }, group = ''; let N: There, F: There;
  before(async () => {
    N = await joins('Nia', 61); F = await joins('Fen', 62); await friends(g.admin, N); await friends(N, F); await friends(g.admin, F); group = (await chat(N, 'groups', 'POST', { name: 'Sunday walk', members: [g.admin.id, F.id] })).group.id;
    await ask(N, '', '/api/organise/record', 'PUT', { kind: 'notes', id: randomBytes(16).toString('hex'), version: 0, operationId: randomBytes(16).toString('hex'), value: { title: 'The one note', text: 'Ring the boatyard.', checklist: [], links: [] }, deleted: false });
    await writes(N, g.admin, 'Is the gate still stuck'); await writes(g.admin, N, 'It is, so bring the oil'); await writes(F, N, 'I have never opened the new one'); await writesAll(N, group, [N, g.admin, F], 'Meet at the stile'); await starts(MUST); box = await mailbox();
  }, { timeout: 200_000 });
  after(async () => { for (const x of [ada, max, nia, fen]) await x?.d.close().catch(() => {}); await b?.close(); await s?.stop(); });

  test('the owner, who has a lot, and InFlite closed: investments go to the end, and are the same on both sides', { timeout: 240_000 }, async () => {
    ada = await comes(g.admin); await notified(ada.d); await closes(ada); await ends(ada.account, 'money', 'done');
    await opens(ada); assert.ok(await sameMoney(ada) >= 8); assert.deepEqual((await of(ada.account, 'money')).map((r) => r.note), [null]);
  });
  test('the mailbox is all here, and used here, with nothing pressed; what’s left is the rule only the owner can change', { timeout: 260_000 }, async () => {
    await closes(ada); const [r] = await ends(ada.account, 'mail', undefined, 220); assert.equal(r!.step, 'rule', JSON.stringify(r)); assert.equal(r!.there, r!.here); const db = await s.db('mail'); assert.equal(await db.prepare('SELECT count(*) AS n FROM messages WHERE account = ?1').bind(ada.account).first<number>('n'), box.messages); assert.ok(box.messages >= 4);
    await opens(ada); const c = await ada.p.evaluate(() => hands.data.call('mail.crossing')); assert.equal(c.state, 'on'); assert.deepEqual(c.counts.filter((x) => x.there !== x.here), []); assert.deepEqual(c.stuck, []); const l = await ada.p.evaluate(() => hands.data.call('mail.list', { query: { box: 'inbox' } })); assert.ok(l.threads.some((t) => t.subject === 'Second round of drawings'));
  });
  test('somebody who only has a password there, and somebody with next to nothing: theirs go to the end too, and nobody but the owner hears of mail', { timeout: 400_000 }, async () => {
    max = await comes(g.member); await notified(max.d); await closes(max); nia = await comes(N); await closes(nia); for (const x of [max, nia]) { await ends(x.account, 'money'); assert.deepEqual(await of(x.account, 'mail'), []); }
    await opens(max); assert.equal(await sameMoney(max), 3); await opens(nia); assert.equal(await sameMoney(nia), 0); await ends(nia.account, 'diary'); assert.deepEqual(await nia.p.evaluate(async () => (await hands.data.call('items.list', { query: { type: 'document', limit: 100 } })).items.map((i) => i.title)), ['The one note']);
    for (const x of [max, nia]) assert.deepEqual((await rows(x.account)).filter((r) => r.state === 'stuck'), []);
  });
  test('Astra comes by itself as well, once their training has: the same is counted on both sides, and from then on it’s here', { timeout: 400_000 }, async () => {
    // (it looks again within a few minutes of their training coming: its clock's only brought round)
    for (const x of [ada, max, nia]) { await ends(x.account, 'fitness'); await round(x.account, 'astra'); const all = await ends(x.account, 'astra'); assert.equal(all.length, 3); assert.deepEqual(all.filter((r) => r.there !== r.here), []); }
    for (const x of [ada, max, nia]) { const m = (await x.p.evaluate(() => hands.data.call('moves.list'))).moves.find((m) => m.id === 'astra')!; assert.deepEqual([m.state, m.canGoBack], ['moved', false]); assert.equal(await x.p.evaluate(async () => (await hands.data.call('astra.home')).home), 'here'); }
  });

  test('chats wait for whoever hasn’t opened InFlite 2; till then everybody writes to everybody, whichever each has', { timeout: 240_000 }, async () => {
    for (const x of [ada, max, nia]) { await ready(x.p); await until(`${x.there.name}’s chats are copied`, async () => { await round(x.account, 'chat'); return (await chats('SELECT state FROM moved WHERE account = ?1', x.account))[0]?.state === 'checked'; }, 90, async () => JSON.stringify(await chats('SELECT account, state, place, trouble FROM moved'))); }
    for (let i = 0; i < 3; i++) for (const x of [ada, max, nia]) await round(x.account, 'chat'); assert.equal(await home(), 'gen1'); assert.match((await ada.p.evaluate(async () => (await hands.data.call('moves.list')).moves.find((m) => m.id === 'chat')!)).parts[0]!.note!, /Still to come: Fen\./);
    await tell(nia.p, F.id, 'Written in the new one'); await until('Fen has it in the older one', async () => (await reads(F, N)).includes('Written in the new one')); await writes(F, N, 'And I read it in the old one');
    await until('Nia has that in the new one', () => nia.p.evaluate(async (id) => { await globalThis.chats.ask('sync', {}); return (await globalThis.chats.ask<{ msgs: { text?: string }[] }>('open', id)).msgs.some((m) => m.text === 'And I read it in the old one'); }, F.id));
  });
  test('bringing Fen’s for them isn’t their having come: they’d never see what was said here. And nothing’s lost meanwhile', { timeout: 200_000 }, async () => {
    const db = await s.db('identity'), now = Date.now(); await db.batch([db.prepare('INSERT INTO found (gen1, at) VALUES (?, ?)').bind(F.id, now), db.prepare("INSERT INTO settings (k, v, at) VALUES ('found_at', '', ?)").bind(now)]);
    assert.equal((await ada.p.evaluate(() => hands.data.confirmThen(() => hands.data.call('first.bring')))).brought, 1); const account = (await db.prepare('SELECT id FROM accounts WHERE gen1 = ?').bind(F.id).first<string>('id'))!; await ada.p.evaluate((id) => hands.data.confirmThen(() => hands.data.call('people.move', { params: { id } })), account);
    await until('Fen’s are copied', async () => { await round(account, 'chat'); return (await chats('SELECT state FROM moved WHERE account = ?1', account))[0]?.state === 'checked'; }, 90, async () => JSON.stringify([await rows(account), await chats('SELECT account, state, place, trouble FROM moved')]));
    for (let i = 0; i < 3; i++) for (const x of [ada.account, max.account, nia.account, account]) await round(x, 'chat'); assert.equal(await home(), 'gen1'); assert.match((await ada.p.evaluate(async () => (await hands.data.call('moves.list')).moves.find((m) => m.id === 'chat')!)).parts[0]!.note!, /Still to come: Fen\./); await writes(F, g.admin, 'Still over here');
  });
  test('Fen opens it, and everyone’s change over by themselves; every message is here once, opens, and is counted the same', { timeout: 300_000 }, async () => {
    fen = await comes(F); await closes(nia); await until('they’ve all changed over', async () => { for (const x of [ada, max, nia, fen]) await round(x.account, 'chat'); return await home() === 'here'; }, 120, async () => JSON.stringify([await chats('SELECT account, state, place, trouble FROM moved'), await chats('SELECT account, name, gen1, seen FROM people'), await rows(ada.account)])); await opens(nia);
    for (const x of [ada, max, nia, fen]) { await here(x); const o = await until(`${x.there.name}’s are opened`, () => x.p.evaluate(() => moved.brought.value.state === 'done' ? moved.brought.value : null)); assert.deepEqual([o.open, o.why], [o.all, undefined], x.there.name); await round(x.account, 'chat'); }
    await until('what was said last is here', async () => await finds(ada, 'Still over here') === 1 && await finds(fen, 'Still over here') === 1); const say = { ada: ['Is the gate still stuck', 'It is, so bring the oil', 'Meet at the stile', 'And cake.', 'Still over here'], max: ['Morning! Still on', 'And cake.'], nia: ['Is the gate still stuck', 'It is, so bring the oil', 'I have never opened the new one', 'Meet at the stile', 'Written in the new one', 'And I read it in the old one'], fen: ['I have never opened the new one', 'Meet at the stile', 'Written in the new one', 'And I read it in the old one'] };
    for (const [x, all] of [[ada, say.ada], [max, say.max], [nia, say.nia], [fen, say.fen]] as const) { for (const t of all) assert.equal(await finds(x, t), 1, `${x.there.name}: ${t}`); const [c] = (await x.p.evaluate(async () => (await hands.data.call('moves.list')).moves.find((m) => m.id === 'chat')!)).parts; assert.equal(c!.there, c!.here, x.there.name); }
    const walk = await until('Fen has the group', () => fen.p.evaluate(() => talk.chats.value?.find((c) => c.name === 'Sunday walk')?.id)); await fen.p.evaluate((id) => talk.say(id, { t: 'I can write to all of you now' }), walk); for (const x of [ada, nia]) await until(`${x.there.name} has it`, async () => await finds(x, 'I can write to all of you now') === 1);
    for (const x of [ada, max, nia, fen]) await ends(x.account, 'chat');
  });
  test('nothing went wrong on anybody’s page', () => { for (const x of [ada, max, nia, fen]) assert.deepEqual(x.d.errors.filter((e) => !e.includes('support the Push API')), [], x.there.name); });
});

describe('and one of them never comes', { skip }, () => {
  let ada: Someone, gil: Someone, G: There;
  before(async () => { G = await joins('Gil', 63); await friends(g.admin, G); await writes(G, g.admin, 'I like the old one'); await starts('chat:must'); }, { timeout: 200_000 });
  after(async () => { for (const x of [ada, gil]) await x?.d.close().catch(() => {}); await b?.close(); await s?.stop(); });
  const chatWith = (x: Someone, name: string) => until(`${x.there.name} has ${name}`, () => x.p.evaluate((n) => talk.chats.value?.find((c) => c.name.startsWith(n)), name));

  test('it’s refused, and says for whom, until the owner says to go without them; then what they write there still comes, and what’s written to them waits, and is said to', { timeout: 300_000 }, async () => {
    ada = await comes(g.admin); await until('Ada’s chats are copied', async () => { await round(ada.account, 'chat'); return (await chats('SELECT state FROM moved WHERE account = ?1', ada.account))[0]?.state === 'checked'; }, 90); const press = (body: object) => ada.p.evaluate((body) => hands.data.confirmThen(() => hands.data.call('moves.start', { params: { id: 'chat' }, body })).then(() => 'moved', (e: Error) => e.message), body);
    assert.match(await press({ step: 'switch' }), /Gil/); assert.equal(await home(), 'gen1'); assert.equal(await press({ step: 'switch', anyway: true }), 'moved'); await here(ada);
    await writes(G, g.admin, 'Nobody told me'); await until('Ada has it here', async () => { await round(ada.account, 'chat'); return await finds(ada, 'Nobody told me') === 1; }, 90); const c = await chatWith(ada, 'Gil'); await ada.p.evaluate((id) => talk.say(id, { t: 'It is waiting for you' }), c.id); await until('it’s kept here', async () => (await chats("SELECT count(*) AS n FROM said WHERE chat = ?1 AND was IS NULL AND note IS NULL", c.id))[0]!.n >= 1); assert.ok(!(await reads(G, g.admin)).includes('It is waiting for you'), 'and isn’t in the older one');
    await ada.p.evaluate((id) => hands.router.go(`/people/chat/${id}`), c.id); const said = ada.p.getByText(/hasn’t opened the new InFlite yet/).first(), goOn = ada.p.getByRole('button', { name: 'Go on', exact: true });
    // (what tells them that it all comes here is before anything else, until they go on)
    await said.or(goOn).first().waitFor(); if (await goOn.count()) await goOn.click(); await said.waitFor();
  });
  test('and if they come after all, it’s there, and they answer', { timeout: 200_000 }, async () => {
    gil = await comes(G); await here(gil); await until('Gil has all of it', async () => { await round(gil.account, 'chat'); return await finds(gil, 'It is waiting for you') === 1 && await finds(gil, 'I like the old one') === 1 && await finds(gil, 'Nobody told me') === 1; }, 90, async () => JSON.stringify([await chats('SELECT account, state, place, trouble FROM moved'), await rows(gil.account)]));
    const c = await chatWith(gil, 'Ada'); await gil.p.evaluate((id) => talk.say(id, { t: 'All right then' }), c.id); await until('Ada has it', async () => await finds(ada, 'All right then') === 1); assert.equal(await ada.p.getByText(/hasn’t opened the new InFlite yet/).count(), 0);
  });
});
