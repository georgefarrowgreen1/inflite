// The command that counts how Chat's move is going, and takes everyone back: against a database of the real shape, with wrangler pretended.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { all, MAYA, NOW, person, TOM, world } from './fakes.ts';
import { asked, BACK, HOME, LOOK, move } from '../tools/move.mjs'; import type { Run } from '../../../tools/cloud.mjs';

const MINUTE = 60e3, counts = (o: object = {}) => JSON.stringify({ friends: 3, asks: 0, blocked: 0, groups: 1, people: 12, messages: 900, marks: 4, files: 3, unread: 0, ...o });
/** wrangler, answering from this database as it does, with a line said first. */
const on = (db: D1Database, ran: string[][] = []): Run => async (_site, service, args) => { ran.push([service, ...args]); const { results } = await db.prepare(args.at(-1)!).all(); return { ok: true, err: '', out: `Running it.\n${JSON.stringify([{ results, success: true }])}` }; };

test('it asks which site, and knows nothing but looking and going back', () => {
  assert.deepEqual(asked(['--next']), { site: 'next', back: false }); assert.deepEqual(asked(['back', '--live']), { site: 'live', back: true }); for (const a of [[], ['--next', '--live'], ['back'], ['here', '--live'], ['back', 'back', '--live'], ['--go', '--live']]) assert.throws(() => asked(a), /Say which|isn’t something/);
});
test('what’s on each side for each account, with why it differs, and nothing of whose it is', async () => {
  const { DB } = await world({ home: 'gen1', people: [] }); await person(DB, MAYA); await person(DB, TOM); await person(DB, 'old_someone'); const said: string[] = [], ran: string[][] = [], look = () => move({ site: 'next', back: false }, { run: on(DB, ran), say: (l) => said.push(l), now: NOW + 5 * MINUTE });
  await DB.prepare(`INSERT INTO moved (account, state, place, there, here, tries, "at", trouble) VALUES (?1, 'checked', ?2, ?3, ?4, 0, ?5, NULL)`).bind(MAYA, JSON.stringify({ apart: { air: 2, once: 1 } }), counts(), counts({ messages: 898, files: 2 }), NOW).run(); assert.equal(await look(), true);
  const out = said.join('\n'); assert.match(out, /On staging, everyone’s chats live in the older InFlite\./); assert.match(out, /account 1: all here, counted 5 minutes ago/); assert.match(out, /messages +900 there +898 here {2}\*/); assert.match(out, /friends +3 there +3 here$/m); assert.match(out, /\* 2 still on the way there, 1 to be seen once/); assert.match(out, /account 2: not begun/); assert.doesNotMatch(out, /account 3|Maya|Tom|acc_|old_/i);
  assert.ok(ran.every((r) => r[0] === 'chat' && /^SELECT /.test(r.at(-1)!)), 'it only reads'); assert.doesNotMatch(LOOK.slice(0, LOOK.indexOf(' FROM ')), /account|name|handle/);
});
test('back changes the one thing and nothing else, once, and says so when it couldn’t', async () => {
  const { DB } = await world(), said: string[] = [], ran: string[][] = [], go = (run = on(DB, ran)) => { said.length = 0; ran.length = 0; return move({ site: 'live', back: true }, { run, say: (l) => said.push(l) }); }; await DB.prepare("UPDATE facts SET v = 'here' WHERE k = 'told'").run();
  assert.equal(await go(), true); assert.match(said[0]!, /On the live site, everyone’s chats live in the older InFlite again/); assert.deepEqual(ran.map((r) => r.at(-1)), [HOME, BACK, HOME]); assert.deepEqual(await all(DB, 'SELECT k, v FROM facts ORDER BY k'), [{ k: 'been', v: '1' }, { k: 'home', v: 'gen1' }, { k: 'told', v: 'here' }], 'the clock sees that nobody’s been told');
  assert.equal(await go(), true); assert.match(said[0]!, /already/); assert.deepEqual(ran.map((r) => r.at(-1)), [HOME]); assert.equal(await go(async () => ({ ok: false, out: '', err: 'You are not signed in.' })), false); assert.match(said[0]!, /not signed in[^]*Nothing was changed/);
});
