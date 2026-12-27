// Who may do what, for every route in the contract: the list is made from the table, so a route that's added is in it, and has to say
// here what it's asked with. What isn't built yet refuses everyone, and is held to this the day it's built.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { ADA, all, as, group, MAYA, NOW, person, say, TOM } from './fakes.ts';
import { routes, type Actor, type RouteName } from '@inflite/contract'; import { iso } from '@inflite/server'; import { keyOf } from '../src/env.ts';
import { chat, KEY, listOf } from './people.ts'; import { asksFor, chatsFor, saidFor, sure } from '../src/store.ts'; import { leaving } from '../src/members.ts';

type Shape = { access: string; service: string; scope?: unknown; raw?: 'in' | 'out'; params?: { shape: Record<string, unknown> } }; type Args = { params?: object; query?: object; body?: unknown; raw?: BodyInit }; type W = Awaited<ReturnType<typeof chat>>;
const TABLE = Object.entries(routes as unknown as Record<string, Shape>).filter(([, r]) => r.service === 'chat') as [RouteName, Shape][], named = (r: Shape) => Object.keys(r.params?.shape ?? {});
/** The ones about one chat, by its id. */
const ABOUT = TABLE.filter(([n, r]) => named(r).includes('id') && !/^chat\.(answer|unask|report\.done)$/.test(n)).map(([n]) => n), CAROL = 'acc_carol', soon = () => new Date(Date.now() + 3600e3).toISOString();
/** What each is asked with, all as it should be but for who's asking. */
const asked = (id: string, msg: string, who: string): Partial<Record<RouteName, Args>> => {
  const sealed = { key: KEY, list: 1, wraps: { [MAYA]: 'w', [who]: 'w' }, body: 'sealed' }, p = { params: { id } }, m = { params: { id, msg } }, f = { params: { id, file: 'cfl_1' } }, a = { params: { id, account: TOM } };
  return { 'chat.older': p, 'chat.say': { params: { id, msg: 'msg_new' }, body: sealed }, 'chat.edit': { ...m, body: { ...sealed, n: 1 } }, 'chat.back': m, 'chat.hide': m, 'chat.mark': { ...m, body: { ...sealed, id: 'mrk_new' } }, 'chat.read': { ...p, body: { upto: iso(NOW) } }, 'chat.here': { ...p, body: { open: true } }, 'chat.mine': { ...p, body: { pinned: true } }, 'chat.fade': { ...p, body: { days: 7 } },
    'chat.file.put': { ...f, raw: 'bytes' }, 'chat.file.get': f, 'chat.file.once': f, 'chat.later.put': { params: { id, msg: 'msg_later' }, body: { ...sealed, due: soon() } }, 'chat.later.drop': { params: { id, msg: 'msg_later' } }, 'chat.change': { ...p, body: { name: 'Mine now' } }, 'chat.add': { ...a, body: { join: listOf(2, [MAYA, TOM]) } }, 'chat.out': { ...a, body: { join: listOf(2, [MAYA]) } }, 'chat.picture': { ...p, raw: new Uint8Array([0xff, 0xd8, 0xff, 0xe0]) }, 'chat.picture.get': { params: { id, hash: 'abcdefgh' } }, 'chat.end': p };
};
/** The whole answer, as whoever asked sees it. */
async function answer(w: W, who: string | Actor, n: RouteName, a: Args) {
  const actor = typeof who === 'string' ? as(who) : who; if ((routes[n] as Shape).raw) { const r = await w.t.raw(actor, n, a as never); return { ok: r.ok, status: r.status, said: (await r.text()).replace(/"(request|asked)":"[^"]*"/g, '') }; }
  const r = await w.t.call(actor, n, a as never); return r.ok ? { ok: true, body: r.body } : { ok: false, ...r.error };
}
/** And there's something of each kind in it to be found: a file with what was said, something to go later, and a picture. */
async function filled(w: W, id: string, msg: string) {
  await w.env.FILES.put(keyOf.file(id, 'cfl_1'), 'sealed'); await w.env.FILES.put(keyOf.picture(id, 'abcdefgh'), 'jpeg'); await w.DB.batch([w.DB.prepare("INSERT INTO files (id, chat, \"by\", msg, size, hash, \"at\") VALUES ('cfl_1', ?1, ?2, ?3, 6, 'h', ?4)").bind(id, MAYA, msg, NOW), w.DB.prepare("UPDATE chats SET picture = 'abcdefgh' WHERE id = ?1 AND kind = 'group'").bind(id),
    w.DB.prepare("INSERT INTO later (id, chat, \"by\", due, \"key\", body, wraps, files, hash) VALUES ('msg_later', ?1, ?2, 9e14, ?3, 'b', ?4, '[]', 'h')").bind(id, MAYA, KEY, JSON.stringify({ [MAYA]: 'w', [TOM]: 'w' }))]);
}
const everything = (db: D1Database) => Promise.all(['chats', 'members', 'said', 'wraps', 'marks', 'files', 'later', 'feed', 'people', 'blocks', 'asks', 'ties'].map((t) => all(db, `SELECT * FROM ${t}`)));

test('every route about a chat says how it’s asked, so none is missed', () => { assert.ok(ABOUT.length >= 20); assert.deepEqual(ABOUT.filter((n) => !asked('cht_1', 'msg_1', ADA)[n]), []); });
// (dropping what isn't there is done already, for anybody: that nothing went is seen at the end)
for (const kind of ['group', 'pair'] as const) test(`someone who isn’t in a chat gets the same answer as if there were none, whatever they ask of it: a ${kind}`, async () => {
  const w = await chat(); await w.friends(MAYA, TOM); const id = kind === 'group' ? await group(w.DB, [MAYA, TOM]) : (await chatsFor(w.DB, MAYA))[0]!.id, msg = await say(w.DB, id, MAYA, [TOM], NOW); await filled(w, id, msg); const was = await everything(w.DB);
  for (const n of ['chat.older', 'chat.file.get', ...kind === 'group' ? ['chat.picture.get' as const] : []] as const) assert.equal((await answer(w, TOM, n, asked(id, msg, TOM)[n]!)).ok, true, `${n}: it’s there for Tom`);
  for (const n of ABOUT) { const real = await answer(w, ADA, n, asked(id, msg, ADA)[n]!), none = await answer(w, ADA, n, asked('cht_nothing', 'msg_nothing', ADA)[n]!); assert.deepEqual(real, none, n); if (n !== 'chat.later.drop') assert.equal(real.ok, false, n); }
  assert.deepEqual(await everything(w.DB), was, 'and nothing’s any different');
});
test('nor is anything told by a message’s id, in a chat they are in', async () => {
  const w = await chat(), other = await group(w.DB, [MAYA, TOM]), mine = await group(w.DB, [ADA, TOM]), msg = await say(w.DB, other, MAYA, [TOM], NOW), was = await everything(w.DB);
  for (const n of ABOUT.filter((x) => named(routes[x] as Shape).includes('msg') && !['chat.say', 'chat.later.put'].includes(x))) assert.deepEqual(await answer(w, ADA, n, asked(mine, msg, TOM)[n]!), await answer(w, ADA, n, asked(mine, 'msg_nothing', TOM)[n]!), n); assert.deepEqual(await everything(w.DB), was);
});
// (but what was theirs: their own words can still be taken back, and their mark taken off: said.test.ts)
test('someone who’s left can change nothing in it, and hears nothing after. What they had they keep', async () => {
  const w = await chat(), id = await group(w.DB, [MAYA, TOM, ADA]), before = await say(w.DB, id, TOM, [MAYA, ADA], NOW + 1); assert.equal(await sure(w.DB, leaving(w.DB, id, ADA, NOW + 2)), true); await say(w.DB, id, TOM, [MAYA], NOW + 3); const was = await everything(w.DB);
  for (const n of ['chat.say', 'chat.edit', 'chat.back', 'chat.mark', 'chat.here', 'chat.fade', 'chat.file.put', 'chat.later.put', 'chat.change', 'chat.add', 'chat.out', 'chat.picture', 'chat.picture.get'] as const) assert.equal((await answer(w, ADA, n, asked(id, before, TOM)[n]!)).ok, false, n); assert.deepEqual(await everything(w.DB), was);
  assert.deepEqual((await saidFor(w.DB, ADA, 's.note IS NULL', [])).map((s) => s.id), [before]); assert.ok((await chatsFor(w.DB, ADA))[0]!.left);
});
test('a key, an app and an assistant are refused every one, whatever they’ve been allowed. So is nobody', async () => {
  const w = await chat(), id = await group(w.DB, [MAYA, TOM]), msg = await say(w.DB, id, MAYA, [TOM], NOW), was = await everything(w.DB); let n = 0;
  // (what's asked is whatever each of them takes: it's refused before it's looked at)
  const { handle } = await import('@inflite/server'), { handlers } = await import('../src/handlers.ts'), call = async (actor: Actor | null, route: RouteName) => { const r = await handle('chat', handlers, w.env, { route, actor, params: { id, msg, account: TOM }, query: {}, body: {}, request: 'req_1', origin: 'https://2.inflite.ai' } as never); return r.ok ? 'yes' : r.error.code; };
  for (const [route, r] of TABLE) { assert.equal(r.scope, undefined, `${route} can’t be asked for`); for (const via of ['token', 'app'] as const) { assert.match(await call({ ...as(MAYA), role: 'owner', via }, route), r.access === 'internal' ? /^not_found$/ : /^not_allowed$/, `${route} by ${via}`); n++; } assert.equal(await call(null, route), 'signed_out', route); if (r.access === 'internal') assert.equal(await call({ ...as(MAYA), role: 'owner' }, route), 'not_found', route); if (r.access === 'owner') assert.equal(await call(as(MAYA), route), 'not_allowed', route); }
  assert.ok(n > 80); assert.deepEqual(await everything(w.DB), was);
});

/** Whose photo each may see: asked one at a time, and as the list, which have to agree. */
async function photos(w: W, people = [MAYA, TOM, ADA, CAROL]) { const out: string[] = []; for (const a of people) { const { accounts } = await w.ok(w.system(a), 'chat.known'); for (const b of people) { const { yes } = await w.ok(w.system(a), 'chat.knows', { params: { account: b } }); assert.equal(yes, accounts.includes(b), `${a} of ${b}`); if (yes) out.push(`${a.slice(4)} ${b.slice(4)}`); } assert.equal(new Set(accounts).size, accounts.length); } return out.sort(); }
test('whoever’s asked sees who’s asking, and never the other way round, until they say yes', async () => {
  const w = await chat({ people: [MAYA, TOM, ADA, CAROL] }), id = async () => (await asksFor(w.DB, MAYA))[0]!.id, both = ['maya tom', 'tom maya']; assert.deepEqual(await photos(w), []); await w.ok(MAYA, 'chat.ask', { body: { account: TOM } }); assert.deepEqual(await photos(w), ['tom maya']);
  await w.ok(TOM, 'chat.answer', { params: { id: await id() }, body: { yes: false } }); assert.deepEqual(await photos(w), [], 'nor once it’s turned down'); await w.ok(TOM, 'chat.ask', { body: { account: MAYA } }); assert.deepEqual(await photos(w), both); await w.ok(MAYA, 'chat.end', { params: { id: (await chatsFor(w.DB, MAYA))[0]!.id } }); assert.deepEqual(await photos(w), []);
  await w.ok(ADA, 'chat.ask', { body: { account: MAYA } }); assert.deepEqual(await photos(w), ['maya ada']); await w.ok(ADA, 'chat.unask', { params: { id: (await asksFor(w.DB, ADA))[0]!.id } }); assert.deepEqual(await photos(w), []);
});
test('in a group together they see each other, until one leaves. A block hides each from the other everywhere', async () => {
  const w = await chat({ people: [MAYA, TOM, ADA, CAROL] }), g = await group(w.DB, [MAYA, TOM, ADA]), three = ['ada maya', 'ada tom', 'maya ada', 'maya tom', 'tom ada', 'tom maya']; await w.friends(MAYA, TOM); assert.deepEqual(await photos(w), three); await w.ok(TOM, 'chat.block', { params: { account: ADA } }); assert.deepEqual(await photos(w), three.filter((x) => !/ada tom|tom ada/.test(x)));
  await w.ok(TOM, 'chat.unblock', { params: { account: ADA } }); await w.ok(TOM, 'chat.out', { params: { id: g, account: TOM } }); assert.deepEqual(await photos(w), ['ada maya', 'maya ada', 'maya tom', 'tom maya']); await w.ok(MAYA, 'chat.block', { params: { account: TOM } }); assert.deepEqual(await photos(w), ['ada maya', 'maya ada']);
  // (someone who's only in the older InFlite has no photo here)
  await person(w.DB, 'old_7', { gen1: '7' }); await w.friends(ADA, 'old_7'); assert.deepEqual(await photos(w, [MAYA, TOM, ADA, CAROL, 'old_7']), ['7 ada', 'ada maya', 'maya ada'].sort());
});
