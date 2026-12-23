// Someone invited by a friend, with every Worker real and nothing pretended: they can chat at once, see each other's photo with no space in
// common, and a block is everywhere before it's answered. The words between them, and the screens, are other tests'.
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict';
import type { AnswerOf, RouteName } from '@inflite/contract'; import type { Browser } from 'playwright';
import { launch } from '../../tools/browser.mjs'; import { device, join } from './people.ts'; import { stack, type Stack } from './stack.ts';

interface Asked { method?: string; body?: unknown; raw?: Uint8Array<ArrayBuffer> }
interface Person { account: string; ask(path: string, o?: Asked): Promise<Response>; ok<N extends RouteName>(name: N, path: string, o?: Asked): Promise<AnswerOf<N>> }
let s: Stack, b: Browser, maya: Person, tom: Person, ada: Person, jpeg: Uint8Array<ArrayBuffer>;
before(async () => { [s, b] = await Promise.all([stack({ entry: 'tests/e2e/hands.ts' }), launch()]); const p = await b.newPage({ viewport: { width: 240, height: 240 } }); jpeg = new Uint8Array(await p.screenshot({ type: 'jpeg' })); await p.close(); }, { timeout: 120_000 });
after(async () => { await b?.close(); await s?.stop(); });
async function joined(link: string, name: string): Promise<Person> {
  const d = await device(b, s), { account } = await join(d, link, name), c = (await d.context.cookies()).find((x) => x.name === '__Host-inflite')!; await d.close();
  const ask = (path: string, { method = 'GET', body, raw }: Asked = {}) => fetch(s.url + path, { method, headers: { cookie: `${c.name}=${c.value}`, ...(method === 'GET' ? {} : { origin: s.url }), ...(body === undefined ? raw ? { 'content-type': 'image/jpeg' } : {} : { 'content-type': 'application/json' }) }, body: raw ?? (body === undefined ? undefined : JSON.stringify(body)) });
  return { account, ask, async ok(route, path, o) { const r = await ask(path, o), t = await r.text(); assert.ok(r.ok, `${route}: ${r.status} ${t.slice(0, 300)}`); return JSON.parse(t); } };
}
const rows = async <T>(db: 'chat' | 'core' | 'identity', sql: string, ...x: string[]) => (await (await s.db(db)).prepare(sql).bind(...x).all<T>()).results;
const tied = async (a: Person, o: Person) => (await rows<{ friends: number; blocked: number }>('core', 'SELECT friends, blocked FROM ties WHERE account = ?1 AND other = ?2', a.account, o.account)).map((t) => [t.friends, t.blocked])[0] ?? null;
const sees = async (a: Person, o: Person) => (await a.ask(`/v2/photos/${o.account}`)).status, listed = async (a: Person, o: Person) => (await a.ok('photo.list', '/v2/photos')).photos.some((p) => p.account === o.account);
const invited = async (by: Person, body: object) => (await by.ok('invite.make', '/v2/invites', { method: 'POST', body: { role: 'member', ...body } })).url;

test('invited as a friend, by someone who’s never opened Chat: the two have a chat, and core knows they’ve met', { timeout: 90_000 }, async () => {
  maya = await joined(await s.invite(), 'Maya'); tom = await joined(await invited(maya, { friend: true }), 'Tom'); ada = await joined(await invited(maya, {}), 'Ada');
  const pair = await rows<{ account: string }>('chat', "SELECT m.account FROM members m JOIN chats c ON c.id = m.chat WHERE c.kind = 'pair' AND c.ended IS NULL ORDER BY m.account"); assert.deepEqual(pair.map((x) => x.account), [maya.account, tom.account].sort());
  assert.deepEqual([await tied(maya, tom), await tied(tom, maya), await tied(maya, ada), await tied(ada, maya)], [[1, 0], [1, 0], null, null]); assert.equal((await rows('chat', 'SELECT 1 FROM ties WHERE told IS NULL')).length, 0);
});
test('the key Chat has for someone is identity’s, whatever a page says, and a new name gets there', async () => {
  assert.equal((await maya.ask('/v2/chats/me', { method: 'PUT', body: { key: 'E'.repeat(87), name: 'Someone else' } })).ok, true); await maya.ok('me.change', '/v2/me', { method: 'PATCH', body: { name: 'Maya Lind' } });
  const [is] = await rows<{ box: string; name: string }>('identity', 'SELECT box, name FROM accounts WHERE id = ?1', maya.account), [has] = await rows<{ key: string; name: string }>('chat', 'SELECT "key", name FROM people WHERE account = ?1', maya.account); assert.deepEqual([has!.key, has!.name], [is!.box, 'Maya Lind']);
});
test('a friend sees their photo with no space in common, and it’s in their list; someone who isn’t doesn’t, and it isn’t', async () => {
  const r = await maya.ask('/v2/photos/me', { method: 'PUT', raw: jpeg }); assert.equal(r.status, 200, await r.clone().text()); assert.deepEqual([await sees(tom, maya), await listed(tom, maya)], [200, true]); assert.deepEqual([await sees(ada, maya), await listed(ada, maya)], [404, false]);
});
test('blocked: core has it with the answer, either way round, and the photo’s gone; lifted, they’re friends as they were', async () => {
  // (the owner's button, and what it does, are the move's own tests)
  await (await s.db('chat')).prepare("UPDATE facts SET v = 'here' WHERE k = 'home'").run(); await (await s.db('chat')).prepare("UPDATE facts SET v = 'here' WHERE k = 'told'").run();
  const at = `/v2/chats/blocks/${tom.account}`; await maya.ok('chat.block', at, { method: 'PUT' }); assert.deepEqual((await tied(maya, tom))?.[1], 1); assert.deepEqual([await sees(tom, maya), await listed(tom, maya)], [404, false]);
  await maya.ok('chat.unblock', at, { method: 'DELETE' }); assert.deepEqual([await tied(maya, tom), await tied(tom, maya)], [[1, 0], [1, 0]]); assert.deepEqual([await sees(tom, maya), await listed(tom, maya)], [200, true]);
});
test('someone who deletes their account is nobody’s friend, in Chat or in core', async () => {
  await tom.ok('me.delete', '/v2/me', { method: 'DELETE', body: { sure: 'delete my account', now: true } }); assert.deepEqual((await rows('core', 'SELECT 1 FROM ties WHERE account = ?1 OR (other = ?1 AND friends = 1)', tom.account)), []); assert.deepEqual(await rows('chat', 'SELECT 1 FROM people WHERE account = ?1', tom.account), []);
});
