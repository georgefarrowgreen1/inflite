// Both generations on the same data. It needs a running first generation, so it's only run when it's told where:
//   GEN1_STATE=/tmp/gen1 node tools/gen1.mjs     and then     GEN1_STATE=/tmp/gen1 npm run test:e2e
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict'; import { execFile } from 'node:child_process'; import { randomBytes } from 'node:crypto'; import { request } from 'node:http'; import { join as path } from 'node:path'; import { pathToFileURL } from 'node:url'; import { promisify } from 'node:util';
import type { Browser } from 'playwright'; import { launch } from '../../tools/browser.mjs'; import { device, type Device } from './people.ts'; import { gen1Of, signInThere, stack, type Gen1Person, type Stack } from './stack.ts';
import type {} from './hands.ts';
const folder = process.env.GEN1_STATE, skip = folder ? false : 'GEN1_STATE isn’t set', g = folder ? gen1Of(folder) : null;

let s: Stack, b: Browser, d: Device;
before(async () => { if (g) [s, b] = await Promise.all([stack({ entry: 'tests/e2e/hands.ts', gen1: folder, vars: { identity: { OWNER_GEN1: g.admin.id } } }), launch()]); }, { timeout: 120_000 });
after(async () => { await b?.close(); await s?.stop(); });
const until = async <T>(what: string, f: () => Promise<T | null | undefined | false>): Promise<T> => { for (let i = 0; i < 80; i++) { const x = await f(); if (x) return x; await new Promise((r) => setTimeout(r, 250)); } throw new Error(`never happened: ${what}`); };
/** The day that first generation was filled, which is when its lunch is. */
const day = () => d.page.evaluate(async (at) => (await hands.data.call('day.get', { query: { from: new Date(at).toLocaleDateString('sv') } as never })) as unknown, g!.at);

test('someone signed in to the first generation carries on here, as its owner, with their day', { skip, timeout: 120_000 }, async () => {
  d = await device(b, s); await d.context.addCookies([{ name: 'account', value: await signInThere(g!), url: s.url }]);
  const r = await d.page.evaluate(async () => { const r = await hands.session.carryOn(); return { name: r.me.name, role: r.me.role, first: r.first, key: r.key }; }); assert.deepEqual(r, { name: 'Ada Admin', role: 'owner', first: true, key: 'none' });
  await until('their events arrive', async () => JSON.stringify(await day()).includes('Lunch at Koya'));
});
test('what’s made here is there too', { skip, timeout: 120_000 }, async () => {
  const id = await d.page.evaluate(async () => { const c = hands.data.items.make({ type: 'task', title: 'Descale the kettle', data: { due: new Date().toLocaleDateString('sv') } }); await c.saved; return c.id; }); assert.ok(id);
  const there = async () => (await fetch(`http://127.0.0.1:${g!.ports.ifl}/api/system/actions`, { headers: { cookie: g!.admin.cookie, 'x-inflite': '1', 'x-inflite-owner': g!.admin.id, 'x-forwarded-for': g!.admin.ip } })).text(); await until('it’s in the first generation', async () => (await there()).includes('Descale the kettle'));
});
test('a passkey and an account key are made here, and old conversations come with the old password', { skip, timeout: 60_000 }, async () => {
  const r = await d.page.evaluate(async (password) => { const { opens } = await hands.session.addPasskey(); await hands.session.confirm(); const wrong = await hands.session.setUpKey('not-the-password-at-all').then(() => 'let in', (e: Error) => e.message), { chat } = await hands.session.setUpKey(password); return { opens, wrong, chat, key: await hands.session.lookForKey() }; }, g!.admin.password);
  assert.match(r.wrong, /isn’t the password/); assert.deepEqual([r.chat, r.key], ['brought', 'open']);
});
test('its own screens’ data comes through, as them', { skip, timeout: 60_000 }, async () => {
  const [fitness, chat] = await d.page.evaluate(async () => Promise.all(['/api/fitness/me', '/api/pigeon/sync'].map(async (u) => { const r = await fetch(u); return { status: r.status, text: await r.text() }; }))); assert.equal(fitness!.status, 200, fitness!.text); assert.match(fitness!.text, /ftp/); assert.equal(chat!.status, 200, chat!.text); assert.match(chat!.text, /Max Member/);
  assert.deepEqual(d.errors, []);
});

/* ---- an account that's deleted there ---- */
/** Asked there as a page at one of its addresses asks. */
const asks = (host: string, to: string, body: object, headers: Record<string, string>) => new Promise<string>((done, fail) => { const h = `${host}.${new URL(g!.hub).host}`; request({ host: '127.0.0.1', port: g!.ports.front, path: to, method: 'POST', agent: false, headers: { host: h, origin: `http://${h}`, 'content-type': 'application/json', ...headers } }, (r) => { let t = ''; r.setEncoding('utf8').on('data', (x: string) => { t += x; }).on('end', () => { if (r.statusCode! < 300) done(t); else fail(new Error(`${to}: ${r.statusCode} ${t.slice(0, 300)}`)); }); }).on('error', fail).end(JSON.stringify(body)); });
/** Someone new there, so that nobody another test needs is the one to go. */
async function joinsThere(name: string): Promise<Gen1Person> {
  const { E2E } = await import(pathToFileURL(path(g!.src.gf, 'pigeon/crypto.js')).href) as { E2E: { newIdentity(): Promise<{ privJwk: object; pub: object }>; newSalt(): string; fromPassword(p: string, salt: string): Promise<{ proof: string; lockKey: CryptoKey }>; lock(k: CryptoKey, o: object): Promise<object> } };
  const handle = `tom${randomBytes(4).toString('hex')}`, who = { id: '', name, handle, email: `${handle}@home.example`, password: 'correct-horse-tom-1', cookie: '', ip: '203.0.113.40' }, id = await E2E.newIdentity(), salt = E2E.newSalt(), k = await E2E.fromPassword(who.password, salt);
  await asks('auth', '/api/account/signup', { name, handle, email: who.email, salt, proof: k.proof, vault: await E2E.lock(k.lockKey, { ecdh: id.privJwk }), pub: id.pub }, { 'cf-connecting-ip': who.ip }); who.id = (await sql(`SELECT id FROM pg_users WHERE handle = '${handle}'`))[0]!.id as string; who.cookie = `account=${await signInThere(g!, who)}`; return who;
}
/** Its database, for the days a test can't wait. (Its Worker has it open too, and one of the two may have to try again) */
async function sql(q: string): Promise<Record<string, unknown>[]> {
  const { src: { gf }, persist } = g as unknown as { src: { gf: string }; persist: { gf: string } }; for (let i = 0; ; i++) try { const { stdout } = await promisify(execFile)(path(gf, '.tools/tests/node_modules/.bin/wrangler'), ['d1', 'execute', 'bio-db', '--local', '-c', '.tools/workers/dist/wrangler.test.json', '--persist-to', persist.gf, '--json', '--command', q], { cwd: gf, env: { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false' } }); return (JSON.parse(stdout.slice(stdout.indexOf('['))) as { results: Record<string, unknown>[] }[])[0]!.results; } catch (e) { if (i > 5) throw e; await new Promise((r) => setTimeout(r, 500)); }
}
test('deleted there for good, all here: what came from there and what was made here stay, and so does the way in', { skip, timeout: 240_000 }, async () => {
  const tom = await joinsThere('Tom Reyes'), start = Date.now() + 2 * 3600e3, id = randomBytes(16).toString('hex'), at = { headers: { cookie: tom.cookie, origin: g!.hub, 'content-type': 'application/json', 'x-inflite': '1', 'x-inflite-owner': tom.id, 'x-forwarded-for': tom.ip } };
  const r = await fetch(`http://127.0.0.1:${g!.ports.ifl}/api/organise/record`, { ...at, method: 'PUT', body: JSON.stringify({ kind: 'calendar', id, version: 0, operationId: randomBytes(16).toString('hex'), value: { title: 'Lunch with Ada', description: '', allDay: false, start, end: start + 3600e3, timezone: 'Europe/London', links: [] }, deleted: false }) }); assert.ok(r.ok, await r.text());
  const e = await device(b, s, { path: '/signin' }), p = e.page; await e.context.addCookies([{ name: 'account', value: tom.cookie.slice('account='.length), url: s.url }]); await p.evaluate(async () => { await hands.session.carryOn(); await hands.session.addPasskey(); await hands.data.items.make({ type: 'task', title: 'Net the peas', data: {} }).saved; });
  const has = () => p.evaluate(async () => (await hands.data.call('items.list', { query: { limit: 100 } as never })).items.map((x) => x.title).filter((x) => /^(Lunch with Ada|Net the peas)$/.test(x)).sort()), all = ['Lunch with Ada', 'Net the peas']; await until('his lunch comes', async () => (await has()).length === 2);
  const db = await s.db('identity'), account = await p.evaluate(() => hands.data.me.value!.account), stands = () => db.prepare('SELECT gen1_told, gone_seen, gen1_gone, gone FROM accounts WHERE id = ?').bind(account).first<Record<'gen1_told' | 'gone_seen' | 'gen1_gone' | 'gone', number | null>>(), night = async () => { await s.tick('identity', '17 3 * * *'); await s.tick('web', '41 3 * * *'); }, said = (x: string) => p.evaluate(async (x) => (await hands.data.call('access.list')).recent.filter((r) => r.say === x).length, x);
  // he asks to go there, and it's said here once, however many nights it takes
  await sql(`UPDATE pg_users SET delete_at = ${Date.now() + 7 * 864e5} WHERE id = '${tom.id}'`); await night(); await night(); assert.ok((await stands())!.gen1_told); assert.equal(await said('Your older InFlite account is being deleted'), 1); assert.deepEqual(await has(), all);
  // the week's up, and its own clock takes him
  await sql(`UPDATE pg_users SET delete_at = ${Date.now() - 1000} WHERE id = '${tom.id}'`); await sql("UPDATE pg_meta SET v = '0' WHERE k = 'keep_at'"); await asks('chat', '/api/pigeon/notify-tick', {}, { authorization: `Bearer ${(g!.keys as unknown as { tick: string }).tick}` }); assert.deepEqual(await sql(`SELECT id FROM pg_users WHERE id = '${tom.id}'`), []);
  // one night isn't believed, and the next is
  await night(); const seen = (await stands())!; assert.ok(seen.gone_seen); assert.equal(seen.gen1_gone, null); await db.prepare('UPDATE accounts SET gone_seen = gone_seen - ? WHERE id = ?').bind(21 * 3600e3, account).run(); await night(); const now = (await stands())!; assert.ok(now.gen1_gone); assert.equal(now.gone, null);
  for (let i = 0; i < 3; i++) await night(); assert.equal(await said('Your older InFlite account was deleted'), 1); await p.reload(); await p.waitForFunction(() => globalThis.hands?.data.state.value === 'in'); await until('it’s known here to have gone', () => p.evaluate(() => hands.data.me.value?.has.older === 'gone')); assert.deepEqual(await has(), all);
  // what came from there is his to change, with nowhere for it to be sent back to; and his passkey lets him in again
  await p.evaluate(async () => { const x = (await hands.data.call('items.list', { query: { limit: 100 } as never })).items.find((x) => x.title === 'Lunch with Ada')!; await hands.data.call('items.change', { params: { id: x.id }, body: { version: x.version, title: 'Late lunch with Ada' } }); }); await e.context.clearCookies(); await p.goto('/signin'); await p.getByRole('button', { name: 'Sign in with a passkey' }).click(); await p.waitForFunction(() => globalThis.hands?.data.state.value === 'in');
  assert.equal(await p.evaluate(async () => (await hands.data.call('items.list', { query: { limit: 100 } as never })).items.filter((x) => /^(Late lunch with Ada|Net the peas)$/.test(x.title)).length), 2); assert.deepEqual(e.errors, []); await e.close();
});
