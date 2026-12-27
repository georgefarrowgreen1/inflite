// Who's told of what: once, in time, in names and counts, and never a word of what was said nor which mark.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { ADA, all, group, MAYA, NOW, person, TOM, world } from './fakes.ts';
import { newId, together } from '@inflite/server'; import { routes } from '@inflite/contract';
import { ALWAYS_QUIET, befriend, goHome, note, put } from '../src/store.ts'; import { didntGo, settle, tellHeld, tellOf, tellSaid, toTell, type Notice } from '../src/tell.ts'; import { MIN } from '../src/env.ts';

const SEC = 1000, LETTERS = 'sealedletters';
type W = Awaited<ReturnType<typeof world>>;
const said = async (w: W, chat: string, by: string, to: string[], at: number, named?: string[]) => {
  const id = newId('msg'); await together(w.DB, [...put(w.DB, { id, chat, by, now: at, key: 'E'.repeat(87), body: LETTERS, hash: 'h', named, wraps: Object.fromEntries([by, ...to].map((a) => [a, `box${a}`])) }), ...toTell(w.DB, { chat, msg: id, by }, at)]); return { id, now: await tellSaid(w.env, chat, at) };
};
const clock = async (w: W, at: number) => { w.jobs.length = 0; await tellHeld(w.env, at); return w.jobs.flatMap((j) => (assert.deepEqual([j.do, j.items], ['found', []]), j.tell!.map((t) => (assert.equal(t.account, j.account), t)))); };
const words = (n: Notice[] | NonNullable<W['jobs'][number]['tell']>) => n.map((x) => `${x.account.slice(4)}: ${x.title}: ${x.body}`).sort(), set = (w: W, a: string, sql: string, ...v: unknown[]) => w.DB.prepare(`UPDATE members SET ${sql} WHERE account = ?1`).bind(a, ...v).run();
const read = (w: W, chat: string, a: string) => together(w.DB, [w.DB.prepare('UPDATE members SET "read" = (SELECT last FROM chats WHERE id = ?1) WHERE chat = ?1 AND account = ?2').bind(chat, a), settle(w.DB, chat, a)]);
const pair = async () => { const w = await world(), c = (await befriend(w.DB, MAYA, TOM, NOW))!; return { ...w, c }; };

test('a message between two is told at once, to the other, under their chat, and live would take it as it is', async () => {
  const w = await pair(), { now } = await said(w, w.c, TOM, [MAYA], NOW + 1); assert.deepEqual(now, [{ account: MAYA, title: 'Tom', body: 'Sent you a message', url: `/people/chat/${w.c}`, tag: w.c, kind: 'chat', chat: w.c }]);
  routes['live.tell'].body.parse({ touched: [], tell: now }); assert.deepEqual(await clock(w, NOW + MIN), [], 'and not again by the clock'); assert.deepEqual(await tellSaid(w.env, w.c, NOW + MIN), []);
});
test('ten quick messages are two notices, and the second says how many there are', async () => {
  const w = await pair(), told: string[] = []; for (let i = 0; i < 10; i++) told.push(...words((await said(w, w.c, TOM, [MAYA], NOW + i * 900)).now)); assert.deepEqual(told, ['maya: Tom: Sent you a message']);
  assert.deepEqual(await clock(w, NOW + 9 * SEC), [], 'not before its ten seconds are up'); assert.deepEqual(words(await clock(w, NOW + MIN)), ['maya: Tom: Sent you 10 messages']); assert.deepEqual(await clock(w, NOW + 9 * MIN), []);
  await read(w, w.c, MAYA); assert.deepEqual(words((await said(w, w.c, TOM, [MAYA], NOW + 10 * MIN)).now), ['maya: Tom: Sent you a message'], 'and once they’ve read them it starts again');
});
test('a steady talker is told of every ten seconds, not put off for ever', async () => { const w = await pair(), at: number[] = []; for (let s = 0; s <= 30; s += 3) if ((await said(w, w.c, TOM, [MAYA], NOW + s * SEC)).now.length) at.push(s); assert.deepEqual(at, [0, 12, 24]); });
test('with the chat open it waits: told five minutes on if it’s still unread, and not if it’s been read', async () => {
  const w = await pair(); await set(w, MAYA, 'here = ?2', NOW); assert.deepEqual((await said(w, w.c, TOM, [MAYA], NOW + 74 * SEC)).now, []); await said(w, w.c, TOM, [MAYA], NOW + 74 * SEC + 1); assert.deepEqual(await clock(w, NOW + 5 * MIN), []); assert.deepEqual(words(await clock(w, NOW + 7 * MIN)), ['maya: Tom: Sent you 2 messages']);
  await set(w, MAYA, 'here = ?2', NOW + 10 * MIN); await said(w, w.c, TOM, [MAYA], NOW + 10 * MIN); await read(w, w.c, MAYA); assert.deepEqual(await clock(w, NOW + 30 * MIN), []); assert.deepEqual(await all(w.DB, 'SELECT held, owed FROM members WHERE account = ?1', MAYA), [{ held: 0, owed: null }]);
  // (gone from it, the next is told straight away and says both)
  await set(w, MAYA, 'here = ?2', NOW + 40 * MIN); await said(w, w.c, TOM, [MAYA], NOW + 40 * MIN); await set(w, MAYA, 'here = NULL'); assert.deepEqual(words((await said(w, w.c, TOM, [MAYA], NOW + 41 * MIN)).now), ['maya: Tom: Sent you 2 messages']);
  await read(w, w.c, MAYA); await set(w, MAYA, 'here = ?2', NOW + 50 * MIN); assert.equal((await said(w, w.c, TOM, [MAYA], NOW + 50 * MIN + 75 * SEC)).now.length, 1, 'seventy-five seconds without a word is shut');
});
test('with it left open on a desk, more being said doesn’t put it off: it’s five minutes from the first', async () => { const w = await pair(); for (let m = 0; m < 5; m++) { await set(w, MAYA, 'here = ?2', NOW + m * MIN); await said(w, w.c, TOM, [MAYA], NOW + m * MIN); } assert.deepEqual(words(await clock(w, NOW + 5 * MIN)), ['maya: Tom: Sent you 5 messages']); });
test('who’s joined, and what doesn’t name someone who only wants to hear when they’re named, aren’t taken for what they’re told of', async () => {
  const w = await world({ people: [MAYA, TOM, ADA, 'acc_bo'] }), c = await group(w.DB, [MAYA, TOM, ADA]), list = (at: number) => together(w.DB, put(w.DB, { id: newId('msg'), chat: c, by: ADA, now: at, key: 'E'.repeat(87), body: LETTERS, note: { is: 'joined', who: ['acc_bo'] }, wraps: { [ADA]: 'b', [MAYA]: 'b', [TOM]: 'b' } }));
  await set(w, MAYA, 'here = ?2', NOW); await said(w, c, TOM, [MAYA, ADA], NOW + 1); await list(NOW + 2); assert.ok(words(await clock(w, NOW + 6 * MIN)).includes('maya: Saturday walk: Tom sent a message'));
  await read(w, c, MAYA); await set(w, MAYA, "here = ?2, only = 'named'", NOW + 10 * MIN); await said(w, c, TOM, [MAYA, ADA], NOW + 10 * MIN, [MAYA]); await said(w, c, ADA, [MAYA, TOM], NOW + 11 * MIN); assert.deepEqual(words(await clock(w, NOW + 16 * MIN)).filter((x) => x.startsWith('maya')), ['maya: Saturday walk: Tom mentioned you']);
});
test('in a group: who wrote, how many, and whoever’s named hears that', async () => {
  const w = await world({ people: [MAYA, TOM, ADA, 'acc_bo'] }), c = await group(w.DB, [MAYA, TOM, ADA, 'acc_bo']); const go = async (by: string, at: number, named?: string[]) => (await said(w, c, by, [MAYA, TOM, ADA, 'acc_bo'].filter((a) => a !== by), NOW + at * SEC, named)).now;
  assert.deepEqual(words(await go(TOM, 0)), ['ada: Saturday walk: Tom sent a message', 'bo: Saturday walk: Tom sent a message', 'maya: Saturday walk: Tom sent a message']); await read(w, c, 'acc_bo'); await read(w, c, ADA); await go(TOM, 1); assert.deepEqual(words(await clock(w, NOW + MIN)).at(-1), 'maya: Saturday walk: Tom sent 2 messages');
  const three = await go(ADA, 120); assert.ok(words(three).includes('maya: Saturday walk: Tom and Ada sent 3 messages')); assert.ok(words(await go('acc_bo', 180)).includes('maya: Saturday walk: 3 people sent 4 messages')); assert.equal(three[0]!.url, `/people/group/${c}`);
  const named = await said(w, c, ADA, [MAYA, TOM, 'acc_bo'], NOW + 240 * SEC, [MAYA]), hers = named.now.find((n) => n.account === MAYA)!; assert.equal(hers.body, 'Ada mentioned you'); assert.equal(hers.url, `/people/group/${c}?at=${named.id}`); assert.ok(!words(named.now).some((x) => x.startsWith('tom') && x.includes('mentioned')));
  await go(TOM, 241); assert.ok(words(await clock(w, NOW + 5 * MIN)).includes('maya: Saturday walk: Ada mentioned you'), 'more said since doesn’t hide it');
});
test('never told: whoever said it, a chat that’s quiet, someone who’s left, someone it wasn’t sent to, and someone who’s still in the older InFlite', async () => {
  const w = await world({ people: [MAYA, TOM, ADA, 'acc_bo', 'acc_cy'] }); await person(w.DB, 'old_7', { gen1: '7' }); const c = await group(w.DB, [MAYA, TOM, ADA, 'acc_bo', 'acc_cy', 'old_7']);
  await set(w, TOM, 'quiet = ?2', ALWAYS_QUIET); await set(w, 'acc_cy', 'left = ?2', NOW); await w.DB.prepare('INSERT INTO blocks ("by", who, "at") VALUES (?1, ?2, 1)').bind(ADA, MAYA).run();
  assert.deepEqual(words((await said(w, c, MAYA, [TOM, ADA, 'acc_bo', 'old_7'], NOW + 1)).now), ['bo: Saturday walk: Maya sent a message']); assert.deepEqual(await clock(w, NOW + 9 * MIN), []); assert.deepEqual(await all(w.DB, 'SELECT account FROM members WHERE held > 0'), [{ account: 'acc_bo' }]);
  await set(w, TOM, 'quiet = ?2', NOW + 5 * MIN); assert.ok(words((await said(w, c, MAYA, [TOM], NOW + 6 * MIN)).now).includes('tom: Saturday walk: Maya sent a message'), 'quiet for an hour is over after it, and what came meanwhile isn’t counted');
});
test('only when they’re named: named is told, the rest isn’t, and never is never', async () => {
  const w = await world(), c = await group(w.DB, [MAYA, TOM, ADA]); await set(w, TOM, "only = 'named'"); await set(w, ADA, "only = 'none'"); assert.deepEqual((await said(w, c, MAYA, [TOM, ADA], NOW)).now, []);
  assert.deepEqual(words((await said(w, c, MAYA, [TOM, ADA], NOW + MIN, [TOM, ADA])).now), ['tom: Saturday walk: Maya mentioned you']); assert.deepEqual(await clock(w, NOW + 9 * MIN), []);
});
test('what’s changed while a notice waits is asked again as it’s told: quietened, left, blocked, taken back', async () => {
  for (const [what, sql] of [['quiet', `UPDATE members SET quiet = ${ALWAYS_QUIET} WHERE account = 'acc_maya'`], ['never', "UPDATE members SET only = 'none' WHERE account = 'acc_maya'"], ['blocked', "INSERT INTO blocks (\"by\", who, \"at\") VALUES ('acc_maya', 'acc_tom', 1)"], ['taken back', 'UPDATE said SET back = 1, body = NULL'], ['read', "UPDATE members SET \"read\" = 9e15 WHERE account = 'acc_maya'"], ['left', "UPDATE members SET left = 9e15 WHERE account = 'acc_maya'"]] as const) {
    const w = await pair(); await set(w, MAYA, 'here = ?2', NOW); await said(w, w.c, TOM, [MAYA], NOW + 1); await w.DB.prepare(sql).run(); assert.deepEqual(await clock(w, NOW + 9 * MIN), [], what); assert.equal((await all(w.DB, 'SELECT 1 FROM members WHERE owed IS NOT NULL')).length, 0, what);
  }
});
test('nothing’s told by us once everyone’s gone back, even half way', async () => { const w = await pair(); await set(w, MAYA, 'here = ?2', NOW); await said(w, w.c, TOM, [MAYA], NOW + 1); await w.DB.batch(goHome(w.DB, 'gen1')); assert.deepEqual(await clock(w, NOW + 9 * MIN), []); assert.deepEqual(await tellSaid(w.env, w.c, NOW + 9 * MIN), []); });
test('two clocks at once tell it once. One that couldn’t be handed on comes again, and newer words meanwhile aren’t lost', async () => {
  const w = await pair(); await set(w, MAYA, 'here = ?2', NOW); await said(w, w.c, TOM, [MAYA], NOW + 1); w.jobs.length = 0; await Promise.all([tellHeld(w.env, NOW + 9 * MIN), tellHeld(w.env, NOW + 9 * MIN)]); assert.equal(w.jobs.length, 1);
  await said(w, w.c, TOM, [MAYA], NOW + 9 * MIN + 1); const { send } = w.env.JOBS, log = console.error; w.env.JOBS.send = async () => { throw new Error('away'); }; console.error = () => {}; try { await tellHeld(w.env, NOW + 10 * MIN); } finally { w.env.JOBS.send = send; console.error = log; }
  assert.deepEqual(await clock(w, NOW + 11 * MIN), []); assert.deepEqual(words(await clock(w, NOW + 12 * MIN)), ['maya: Tom: Sent you 2 messages']);
  // (said while the clock was handing the last one on)
  await said(w, w.c, TOM, [MAYA], NOW + 12 * MIN + 1); w.env.JOBS.send = async (j) => { w.env.JOBS.send = send; await said(w, w.c, TOM, [MAYA], NOW + 13 * MIN + 1); return send(j); }; w.jobs.length = 0; await tellHeld(w.env, NOW + 13 * MIN); assert.deepEqual(words(w.jobs[0]!.tell!), ['maya: Tom: Sent you 3 messages']); assert.deepEqual(words(await clock(w, NOW + 14 * MIN)), ['maya: Tom: Sent you 4 messages']);
});
test('what the older Chat still sends is told as it’s put in: one for a chat, with only what’s new counted', async () => {
  const w = await pair(); for (let i = 0; i < 5; i++) await w.DB.batch(put(w.DB, { id: `msg_old${i}`, chat: w.c, by: TOM, now: NOW + i, body: LETTERS, wraps: { [MAYA]: '', [TOM]: '' } })); assert.deepEqual(await clock(w, NOW + MIN), [], 'copied from before: nobody’s told');
  await set(w, MAYA, 'held = held + 2, owed = ?2', NOW + MIN); assert.deepEqual(words(await clock(w, NOW + MIN)), ['maya: Tom: Sent you 2 messages']); assert.deepEqual(await clock(w, NOW + 20 * MIN), []);
});
test('hundreds owed at once are all told, each once, and a long list is counted whole', async () => {
  const many = Array.from({ length: 450 }, (_, i) => `acc_p${i}`), w = await world({ people: [TOM, ...many] }); await w.DB.batch(many.flatMap((a, i) => [w.DB.prepare("INSERT INTO chats (id, kind, pair, made, last) VALUES (?1, 'pair', ?2, 1, 1)").bind(`cht_${i}`, `${a} ${TOM}`), w.DB.prepare('INSERT INTO members (chat, account, joined) VALUES (?1, ?2, 0), (?1, ?3, 0)').bind(`cht_${i}`, a, TOM), ...put(w.DB, { id: `msg_${i}`, chat: `cht_${i}`, by: TOM, now: NOW, body: 'x', wraps: { [a]: 'w' } }), ...toTell(w.DB, { chat: `cht_${i}`, msg: `msg_${i}`, by: TOM }, NOW)]));
  const told = await clock(w, NOW); assert.equal(told.length, 450); assert.equal(new Set(told.map((t) => t.account)).size, 450); assert.deepEqual(await clock(w, NOW + 9 * MIN), []);
  const p = await pair(); await set(p, MAYA, 'here = ?2', NOW + 200); for (let i = 0; i < 130; i++) await said(p, p.c, TOM, [MAYA], NOW + i); assert.deepEqual(words(await clock(p, NOW + 9 * MIN)), ['maya: Tom: Sent you 130 messages']);
});
test('a bare note and a group’s own list tell nobody', async () => {
  const w = await world(), c = await group(w.DB, [MAYA, TOM]); await together(w.DB, [...note(w.DB, c, TOM, { is: 'named', name: 'Sunday' }, NOW)]); await together(w.DB, [...put(w.DB, { id: 'msg_l', chat: c, by: TOM, now: NOW, body: LETTERS, wraps: { [MAYA]: 'a', [TOM]: 'b' }, note: { is: 'joined', n: 2 } }), ...toTell(w.DB, { chat: c, msg: 'msg_l', by: TOM }, NOW)]); assert.deepEqual(await clock(w, NOW + MIN), []);
});
test('a mark is told only to whoever chose that, an answer always, and neither while they’re looking or have it quiet', async () => {
  const w = await pair(), chat = { id: w.c, kind: 'pair' as const }, of = async (is: 'mark' | 'answer') => { const n = await tellOf(w.DB, MAYA, { is, by: TOM, msg: 'msg_1', chat }, NOW); return n && `${n.title}: ${n.body}: ${n.url}: ${n.tag}: ${n.chat ?? ''}`; }, URL = `/people/chat/${w.c}?at=msg_1`;
  assert.equal(await of('mark'), null); assert.equal(await of('answer'), `Tom: Answered your plan: ${URL}: msg_1: `); await w.DB.prepare(`UPDATE people SET notices = '{"marks":true}'`).run(); assert.equal(await of('mark'), `Tom: Reacted to your message: ${URL}: msg_1: `);
  await set(w, MAYA, "only = 'named'"); assert.equal(await of('mark'), null); assert.ok(await of('answer')); await set(w, MAYA, "only = 'none'"); assert.equal(await of('answer'), null); await set(w, MAYA, 'only = NULL, here = ?2', NOW - 5); assert.equal(await of('answer'), null); await set(w, MAYA, 'here = NULL, quiet = ?2', NOW + 1); assert.equal(await of('mark'), null);
  assert.equal(await tellOf(w.DB, TOM, { is: 'answer', by: TOM, msg: 'msg_1', chat }, NOW), null, 'nobody’s told of their own');
});
test('asking, saying yes and being put in a group, unless it’s turned off, they’re blocked, or they’re in the older InFlite', async () => {
  const w = await world(); await person(w.DB, 'old_7', { gen1: '7' }); const c = await group(w.DB, [MAYA, TOM]), of = async (to: string, is: 'ask' | 'yes' | 'added', by = TOM) => { const n = await tellOf(w.DB, to, is === 'ask' ? { is, by } : { is, by, chat: c }); return n && `${n.title}: ${n.body}: ${n.url}`; };
  assert.equal(await of(MAYA, 'ask'), 'Someone wants to chat: Tom: /people'); assert.equal(await of(MAYA, 'yes'), `Tom: You can chat now: /people/chat/${c}`); assert.equal(await of(MAYA, 'added'), `Saturday walk: Tom added you: /people/group/${c}`); assert.equal(await of('old_7', 'yes'), null); assert.equal(await of('acc_nobody', 'yes'), null);
  await w.DB.prepare(`UPDATE people SET notices = '{"asks":false}' WHERE account = ?1`).bind(MAYA).run(); assert.equal(await of(MAYA, 'ask'), null); assert.ok(await of(MAYA, 'yes')); await w.DB.prepare('INSERT INTO blocks ("by", who, "at") VALUES (?1, ?2, 1)').bind(MAYA, TOM).run(); for (const is of ['ask', 'yes', 'added'] as const) { assert.equal(await of(MAYA, is), null); assert.equal(await of(TOM, is, MAYA), null); }
});
test('every notice there can be: Chat’s kind, no words, no mark, nobody’s name for someone who’d rather not, and live would take it', async () => {
  const w = await pair(), g = await group(w.DB, [MAYA, TOM, ADA]), every = async () => {
    const at = NOW + (n++) * MIN * 20, out: (Notice | null)[] = []; for (const named of [undefined, [MAYA]]) out.push(...(await said(w, g, TOM, [MAYA, ADA], at + (named ? MIN : 0), named)).now.filter((x) => x.account === MAYA)); out.push(...(await said(w, w.c, TOM, [MAYA], at)).now, ...(await said(w, w.c, TOM, [MAYA], at + MIN)).now); await read(w, w.c, MAYA); await read(w, g, MAYA);
    for (const is of ['mark', 'answer'] as const) out.push(await tellOf(w.DB, MAYA, { is, by: TOM, msg: 'msg_1', chat: { id: w.c, kind: 'pair' } }, at)); out.push(await tellOf(w.DB, MAYA, { is: 'ask', by: TOM }), await tellOf(w.DB, MAYA, { is: 'yes', by: TOM, chat: w.c }), await tellOf(w.DB, MAYA, { is: 'added', by: TOM, chat: g }), await tellOf(w.DB, MAYA, { is: 'report' }), didntGo(MAYA, { id: w.c, kind: 'pair' }), didntGo(MAYA, null)); assert.ok(out.every((x) => x)); return out as Notice[];
  }; let n = 0;
  await w.DB.prepare(`UPDATE people SET notices = '{"marks":true}'`).run(); const all_ = await every(); assert.equal(all_.length, 12); routes['live.tell'].body.parse({ touched: [], tell: all_ }); for (const x of all_) { assert.equal(x.kind, x.title.includes('reported') ? 'account' : 'chat'); assert.equal(x.urgent, undefined); assert.ok(!JSON.stringify(x).includes(LETTERS) && !JSON.stringify(x).includes('box')); }
  await w.DB.prepare(`UPDATE people SET notices = '{"marks":true,"names":false}'`).run(); const plain = await every(); assert.equal(plain.length, 12); for (const x of plain) assert.doesNotMatch(`${x.title} ${x.body}`, /Tom|Ada|Saturday/); assert.deepEqual(words(plain.slice(0, 4)), ['maya: InFlite: Someone mentioned you', 'maya: InFlite: You have 2 new messages', 'maya: InFlite: You have a new message', 'maya: InFlite: You have a new message']);
});
test('an address and a tag are never longer than live takes, whatever a device called the chat', async () => { const id = `cht_${'x'.repeat(80)}`; routes['live.tell'].body.parse({ touched: [], tell: [didntGo(MAYA, { id, kind: 'group' })] }); });
