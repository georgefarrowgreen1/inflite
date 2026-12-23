// Following InFlite: what this device keeps is what there is, however what's said, what's asked and what's lost fall across each other.
import { afterEach, mock, test } from 'node:test'; import assert from 'node:assert/strict';
import type { Said } from '@inflite/contract'; import { CallFailed } from '@inflite/client'; import { iso, newId } from '@inflite/server';
import { ADA, all, MAYA, TOM } from '../../services/chat/test/fakes.ts'; import { Device, sealed, talking, type Talking } from '../../services/chat/test/talk.ts'; import { DAY } from '../../services/chat/src/env.ts'; import { tidyFeed } from '../../services/chat/src/feed.ts';
import { memoryChats, newTurn, type Out, type Write } from '../src/chat/store.ts'; import { HERE, SAYS, TYPES, goesAt } from '../src/chat/wire.ts';
import { locks, page, type Page } from './chat-page.ts';

const pages: Page[] = []; afterEach(() => { for (const p of pages.splice(0)) p.stop(); mock.timers.reset(); });
const look = (...a: Parameters<typeof page>) => { const p = page(...a); pages.push(p); return p; }, BO = 'acc_bo';
/** Something of theirs that's still to go. */
const waiting = (chat: string, now: number): Out => ({ turn: newTurn(now), chat, id: newId('msg'), at: now, tries: 0, do: 'say', box: 'sealed', files: [] });
/** Holds one answer until it's let go of. */
function hold(p: Page, name: string, when: 'before' | 'after' = 'after') { let go = () => {}, here = () => {}, done = false; const comes = new Promise<void>((ok) => { here = ok; }), goes = new Promise<void>((ok) => { go = ok; }), was = p.way[when]; p.way[when] = async (n: string, a: unknown, x?: unknown) => { await (was as ((...q: unknown[]) => unknown) | undefined)?.(n, a, x); if (done || n !== name) return; done = true; here(); await goes; }; return { comes, go }; }
/** What this device has is what a new one is given, with everything before that. */
async function same(w: Talking, p: Page, why = '') {
  // (once more for what it's said itself: that it's come)
  p.told(); await p.whole(); p.told(); await p.rest(); const n = new Device(w, p.me); await n.follow();
  for (const c of n.chats.keys()) for (let more = true, before: string | undefined = [...n.said.values()].filter((s) => s.chat === c).map((s) => s.at).sort()[0]; more;) { const o = (await w.ok(p.me, 'chat.older', { params: { id: c }, query: { limit: 200, ...(before ? { before } : {}) } })).body as { said: Said[]; marks: never[]; more: boolean }; for (const s of o.said) n.said.set(s.id, s); for (const k of o.marks) n.mark(k); before = o.said[0]?.at; more = o.more; }
  const { home: _, you, ...is } = n.all(), was = await p.all(), joined = (c: string) => is.chats[c]!.people.find((x) => x.account === p.me)!.joined;
  // (someone who's come back into a group sees what's happened there from then on with nothing sealed in it: a device that was there before still has the rest)
  for (const [id, s] of Object.entries(was.said)) if (s.note && !s.body && !is.said[id] && s.at < joined(s.chat)) delete was.said[id]; assert.deepEqual(was, is, why); assert.deepEqual((await p.db.get('meta', 'me'))?.v, you, why);
}

test('the first time, it’s given everything there is, and goes back for the rest by itself, the newest chat first', async () => {
  const w = await talking({ people: [MAYA, TOM, ADA] }), c = await w.pair(MAYA, TOM), g = await w.group([MAYA, TOM, ADA]); for (let i = 0; i < 300; i++) await w.say(TOM, c, `n${i}`); for (let i = 0; i < 60; i++) await w.say(ADA, g, `g${i}`);
  const p = look(w, MAYA); assert.equal(p.wire.state.value, 'opening'); await p.rest(); assert.equal(p.wire.state.value, 'ready'); assert.deepEqual(p.homes, ['here']); assert.equal((await p.said(c)).length, 40); assert.ok(p.wire.lookingBack.value, 'and it says from when it has everything');
  assert.match(p.asked.filter((a) => a.startsWith('chat.older'))[0] ?? '', /"limit":200/); assert.equal((await p.db.get('meta', `back:${g}`))?.v, true, 'the group had something said in it last, so it’s first'); await same(w, p); assert.equal((await p.said(c)).length, 300); assert.equal(p.wire.lookingBack.value, null);
});
test('a change told while it’s asking is asked for again', async () => {
  const w = await talking(), c = await w.pair(MAYA, TOM), p = look(w, MAYA); await p.rest(); const h = hold(p, 'chat.sync'), n = p.asked.length; await w.say(TOM, c, 'one'); p.told(); await h.comes;
  const two = await w.say(TOM, c, 'two'); p.told(); p.told(); p.told(); h.go(); await p.rest(); assert.ok((await p.said(c)).includes(two.id)); assert.equal(p.asked.slice(n).filter((a) => a.startsWith('chat.sync')).length, 2, 'once more, however often it was told');
});
test('whoever asks it to look is answered once everything up to that moment is here', async () => {
  const w = await talking(), c = await w.pair(MAYA, TOM), p = look(w, MAYA); await p.rest(); const h = hold(p, 'chat.sync'); p.told(); await h.comes; const m = await w.say(TOM, c), done = p.wire.look().then(async () => (await p.said(c)).includes(m.id)); h.go(); assert.equal(await done, true);
  p.online.value = false; await assert.rejects(p.wire.look(), (e: CallFailed) => e.code === 'offline');
});
test('the rows and the number are kept together or not at all', async () => {
  const w = await talking(), c = await w.pair(MAYA, TOM), db = memoryChats(), real = db.write.bind(db); let full = false; db.write = async (x: Write[]) => { if (full) throw Object.assign(new Error('full'), { name: 'QuotaExceededError' }); return real(x); };
  const p = look(w, MAYA, { db }); await p.rest(); const seq = (await db.get('meta', 'seq'))!.v; const m = await w.say(TOM, c); full = true; p.told(); await p.rest(); assert.equal((await db.get('meta', 'seq'))!.v, seq); assert.deepEqual(await p.said(c), []); assert.equal(p.wire.state.value, 'away');
  for (const x of p.written) if (x.some((y) => y.in === 'said')) assert.ok(x.some((y) => y.in === 'meta' && 'put' in y && y.put.k === 'seq')); full = false; await p.pass(3000); assert.deepEqual(await p.said(c), [m.id]); assert.equal(p.wire.state.value, 'ready');
});
test('a feed that’s forgotten us starts again and loses nothing unsent', async () => {
  const w = await talking({ people: [MAYA, TOM, ADA] }), c = await w.pair(MAYA, TOM), gone = await w.pair(MAYA, ADA), m = await w.say(TOM, c), old = await w.say(ADA, gone), p = look(w, MAYA); await p.whole();
  const mine = waiting(c, w.now()), file = { id: 'cfl_1', chat: c, data: new ArrayBuffer(4), size: 4, used: 1, out: true as const }, draft = { name: `draft:${c}`, box: 'mine', version: 1, mine: true as const }; await p.db.write([{ in: 'out', put: mine }, { in: 'files', put: file }, { in: 'kept', put: draft }, { in: 'kept', put: { name: `draft:${gone}`, box: 'sent', version: 3 } }]);
  await w.ok(MAYA, 'chat.hide', { params: { id: c, msg: m.id } }); await w.ok(MAYA, 'chat.hide', { params: { id: gone, msg: old.id } }); w.pass(91 * DAY); await w.DB.batch(tidyFeed(w.DB, w.now())); const n = await w.say(TOM, c), h = hold(p, 'chat.sync'); let whole = 0;
  p.way.before = (r, a) => { if (r === 'chat.sync' && !(a as { query?: { since?: number } }).query?.since) whole++; }; p.told(); await h.comes; assert.deepEqual(await p.said(c), [m.id], 'what’s here stays until there’s all of it to put in its place'); h.go(); await p.whole();
  assert.equal(whole, 1); assert.deepEqual(await p.said(c), [n.id]); assert.deepEqual(await p.said(gone), []); assert.deepEqual(await p.db.all('out'), [mine]); assert.equal((await p.db.get('files', 'cfl_1'))?.size, 4); assert.deepEqual(await p.db.get('kept', `draft:${c}`), draft); assert.deepEqual(await p.db.get('kept', `draft:${gone}`), { name: `draft:${gone}`, box: '', version: 0 }, 'one that was put away meanwhile is');
  await p.db.write([{ in: 'kept', drop: `draft:${c}` }, { in: 'out', drop: mine.turn }]); await same(w, p);
});
test('an old message that’s changed brings no gap: what’s between it and the rest is still fetched', async () => {
  const w = await talking(), c = await w.pair(MAYA, TOM), ids: string[] = []; for (let i = 0; i < 120; i++) ids.push((await w.say(TOM, c, `n${i}`)).id); const p = look(w, MAYA, { sparing: true }); await p.rest(); assert.equal((await p.said(c)).length, 40); const from = (await p.db.get('meta', `back:${c}`))!.v;
  const edit = async (id: string, chat = c) => w.ok(TOM, 'chat.edit', { params: { id: chat, msg: id }, body: { n: 1, ...await w.box(chat, 'edited') } }); await w.mark(MAYA, c, ids[2]!); await edit(ids[3]!); p.told(); await p.rest(); assert.equal((await p.said(c)).length, 41); assert.deepEqual(await p.db.all('marks'), [], 'a mark on what isn’t here comes with it'); assert.equal((await p.db.get('meta', `back:${c}`))!.v, from, 'where it’s been back to is where it was'); assert.equal(await p.wire.older(c), true); assert.deepEqual(await p.said(c), ids); assert.equal((await p.db.marksOn([ids[2]!])).length, 1);
  const n = await w.group([MAYA, TOM]), early = await w.say(TOM, n, 'early'); await w.say(TOM, n, 'middle'); await w.say(TOM, n, 'late'); p.told(); await p.rest(); await p.db.write([{ in: 'said', clear: true }, { in: 'meta', drop: `back:${n}` }]); await edit(early.id, n); p.told(); await p.rest(); assert.equal((await p.db.get('meta', `back:${n}`)), undefined, 'one that isn’t the newest isn’t where to begin'); await p.wire.older(n); assert.equal((await p.said(n)).length, 3);
});
test('an older page never puts back words that have been changed since', async () => {
  const w = await talking(), c = await w.pair(MAYA, TOM), ids: string[] = []; for (let i = 0; i < 60; i++) ids.push((await w.say(TOM, c, `n${i}`)).id); const p = look(w, MAYA, { sparing: true }); await p.rest(); const h = hold(p, 'chat.older'), older = p.wire.older(c); await h.comes; await w.ok(TOM, 'chat.edit', { params: { id: c, msg: ids[2]! }, body: { n: 1, ...await w.box(c, 'edited') } });
  // (the answer to what's done here is written by itself, and may come before a page that was made ready earlier)
  const now = ((await w.ok(MAYA, 'chat.older', { params: { id: c }, query: { limit: 200 } })).body as { said: Said[] }).said.find((s) => s.id === ids[2])!; assert.equal(now.n, 1); await p.db.write([{ in: 'said', put: now }]); h.go(); await older; assert.deepEqual(await p.db.said(ids[2]!), now); assert.ok(await p.db.said(ids[3]!), 'the rest of it came');
});
test('where nothing’s been gone back through, what comes begins at the newest, and what’s between is fetched', async () => {
  const w = await talking(), c = await w.pair(MAYA, TOM), ids: string[] = []; for (let i = 0; i < 6; i++) ids.push((await w.say(TOM, c, `n${i}`)).id); const p = look(w, MAYA, { sparing: true }); await p.rest(); await p.db.write([{ in: 'said', clear: true }, { in: 'meta', drop: `back:${c}` }]);
  await w.ok(TOM, 'chat.edit', { params: { id: c, msg: ids[1]! }, body: { n: 1, ...await w.box(c, 'edited') } }); const last = (await w.say(TOM, c, 'newest')).id; p.told(); await p.rest(); assert.deepEqual(await p.said(c), [ids[1], last]); assert.equal((await p.db.get('meta', `back:${c}`))!.v, (await p.db.said(last))!.at); assert.equal(await p.wire.older(c), true); assert.deepEqual(await p.said(c), [...ids, last]);
});
test('a page of older ones that was on its way can’t bring back what’s been taken back or deleted meanwhile', async () => {
  const w = await talking(), c = await w.pair(MAYA, TOM), ids: string[] = []; for (let i = 0; i < 60; i++) ids.push((await w.say(TOM, c, `n${i}`)).id); const p = look(w, MAYA, { sparing: true }); await p.rest(); const h = hold(p, 'chat.older'), older = p.wire.older(c); await h.comes;
  await w.ok(TOM, 'chat.back', { params: { id: c, msg: ids[2]! } }); await w.ok(MAYA, 'chat.hide', { params: { id: c, msg: ids[1]! } }); p.told(); await new Promise((ok) => setTimeout(ok, 20)); h.go(); await older; await p.rest();
  const s = await p.db.said(ids[2]!); assert.equal(s?.back, true); assert.equal(await p.db.said(ids[1]!), undefined); await same(w, p);
});
test('what’s taken back leaves nothing of itself here: its file and its marks go', async () => {
  const w = await talking(), c = await w.pair(MAYA, TOM), m = await w.say(TOM, c, 'one'), p = look(w, MAYA); await w.mark(MAYA, c, m.id); await p.whole(); const s = (await p.db.said(m.id))!; await p.db.write([{ in: 'said', put: { ...s, files: [{ id: 'cfl_a', size: 3, once: false, opened: [], gone: false }] } }, { in: 'files', put: { id: 'cfl_a', chat: c, data: new ArrayBuffer(3), size: 3, used: 1 } }]);
  assert.equal((await p.db.marksOn([m.id])).length, 1); await w.ok(TOM, 'chat.back', { params: { id: c, msg: m.id } }); p.told(); await p.rest(); assert.equal((await p.db.said(m.id))!.back, true); assert.equal((await p.db.said(m.id))!.body, undefined); assert.deepEqual([await p.db.all('files'), await p.db.all('marks')], [[], []]);
  // (an answer to something that was done here, and one that was made ready before it)
  await p.db.write([{ in: 'said', put: { ...s, n: 5, back: undefined } }]); assert.equal((await p.db.said(m.id))!.n, 5);
});
test('following it comes to what a new device is given, after five hundred changes in any order, with answers lost and tabs shared', async () => {
  let x = 11; const r = (n: number) => ((x = (Math.imul(x, 1103515245) + 12345) & 0x7fffffff) >> 8) % n, one = <T>(a: T[]) => a[r(a.length)]!, who = [MAYA, TOM, ADA, BO], w = await talking({ people: who }), mt = await w.pair(MAYA, TOM), ma = await w.pair(MAYA, ADA), mb = await w.pair(MAYA, BO), g = await w.group(who), chats = [mt, ma, mb, g, g];
  const db = memoryChats(), lock = locks(), lost = (n: string) => { if (n !== 'chat.here' && r(9) === 0) throw new CallFailed('offline'); }, a = look(w, MAYA, { db, lock, way: { after: lost } }), b = look(w, MAYA, { db, lock, way: { before: lost } }), other = look(w, BO); let version = 0;
  const inIt = async (c: string) => (await all<{ account: string }>(w.DB, 'SELECT account FROM members WHERE chat = ?1 AND left IS NULL', c)).map((m) => m.account), theirs = async (q: string, c: string) => await all<{ id: string; at: number }>(w.DB, 'SELECT s.id, s."at" FROM said s JOIN wraps p ON p.msg = s.id AND p.account = ?1 WHERE s.chat = ?2 AND s.note IS NULL ORDER BY s."at" DESC LIMIT 8', q, c);
  for (let i = 0; i < 500; i++) {
    const c = one(chats), q = one(await inIt(c)), them = await theirs(q, c), s = them.length ? one(them) : null, P = s && { id: c, msg: s.id }, what = one(['say', 'say', 'say', 'edit', 'back', 'hide', 'mark', 'off', 'read', 'mine', 'keep', 'go', 'come', 'hides']); w.pass(r(40) * 1000);
    if (what === 'say') await w.say(q, c, `n${i}`); else if (what === 'edit' && P) { const n = (await all<{ n: number }>(w.DB, 'SELECT n FROM said WHERE id = ?1', P.msg))[0]!.n; await w.ask(q, 'chat.edit', { params: P, body: { n: n + 1, ...await w.box(c, `e${i}`) } }); } else if (what === 'back' && P) await w.ask(q, 'chat.back', { params: P }); else if (what === 'hide' && P) await w.ok(q, 'chat.hide', { params: P });
    else if (what === 'mark' && P) await w.mark(q, c, P.msg, `m${i}`).catch(() => {}); else if (what === 'off' && P) await w.mark(q, c, P.msg, null); else if (what === 'read' && s) await w.read(q, c, s.at, w.now()); else if (what === 'mine') await w.ok(q, 'chat.mine', { params: { id: c }, body: one([{ pinned: true }, { pinned: false }, { quiet: 'always' }, { again: true }]) }); else if (what === 'hides') await w.ok(q, 'chat.set', { body: { receipts: !!r(3) } });
    else if (what === 'keep' && q === MAYA) version = (await w.ok(MAYA, 'chat.keep', { params: { name: `draft:${mt}` }, body: { box: r(4) ? sealed(`k${i}`) : '', version } })).body.version; else if (what === 'go' && c === g && q !== MAYA) await w.ok(q, 'chat.out', { params: { id: g, account: q }, body: {} });
    else if (what === 'come') { const out = (await all<{ account: string }>(w.DB, 'SELECT account FROM members WHERE chat = ?1 AND left IS NOT NULL', g))[0]?.account; if (out) { const { list, ...z } = await w.box(g, `list${i}`); await w.ok(MAYA, 'chat.add', { params: { id: g, account: out }, body: { join: { id: newId('msg'), n: list + 1, ...z, wraps: { ...z.wraps, [out]: sealed('for them') } } } }); } }
    if (r(3) === 0) one([a, b]).told(); if (r(8) === 0) other.told(); if (r(5) === 0) { const p = one([a, b, other]); p.time.due(); await p.rest(); } if (r(40) === 0) { a.online.value = false; a.online.value = true; }
  }
  a.way.after = b.way.before = undefined; for (const p of [a, b, other]) await p.pass(61e3); await same(w, a, 'two tabs'); await same(w, other, 'another’s');
});
test('it tells whoever wrote that it’s come, once, and not when they’d rather nobody knew', async () => {
  const w = await talking(), c = await w.pair(MAYA, TOM); await w.say(TOM, c); const m = await w.say(TOM, c), p = look(w, MAYA); await p.rest(); const told = () => p.asked.filter((a) => a.startsWith('chat.read')).length, at = (await p.db.said(m.id))!.at; assert.equal(told(), 1); p.told(); await p.rest(); p.told(); await p.rest(); assert.equal(told(), 1);
  assert.equal((await p.db.get('chats', c))!.people.find((x) => x.account === MAYA)!.got, at); await w.say(MAYA, c); p.told(); await p.rest(); assert.equal(told(), 1, 'one’s own isn’t news'); await w.ok(MAYA, 'chat.set', { body: { receipts: false } }); p.told(); await p.rest(); await w.say(TOM, c); p.told(); await p.rest(); assert.equal(told(), 1);
});
test('with no connection it shows what it had, and when it can’t be reached it tries again, less and less often', async () => {
  const w = await talking(), c = await w.pair(MAYA, TOM); await w.say(TOM, c); const first = look(w, MAYA); await first.whole(); const p = look(w, MAYA, { db: first.db, off: true }); await p.rest(); assert.equal(p.wire.state.value, 'offline'); assert.equal((await p.said(c)).length, 1); p.online.value = true; await p.rest(); assert.equal(p.wire.state.value, 'ready');
  let no = true; p.way.before = (n) => { if (no && n === 'chat.sync') throw new CallFailed('busy'); }; const n = p.asked.length, tries = () => p.asked.length - n; p.told(); await p.rest(); assert.deepEqual([tries(), p.wire.state.value], [1, 'away']); await p.pass(2000); assert.equal(tries(), 2); await p.pass(2000); assert.equal(tries(), 2); await p.pass(2000); assert.equal(tries(), 3);
  p.seen.value = false; await p.pass(3600e3); assert.equal(tries(), 3, 'nor while nobody’s looking'); no = false; p.seen.value = true; await p.rest(); assert.equal(p.wire.state.value, 'ready');
  p.way.before = () => { throw new CallFailed('signed_out'); }; p.told(); await p.rest(); assert.equal(p.ended, 1); const empty = look(w, TOM, { off: true }); await empty.rest(); assert.equal(empty.wire.state.value, 'offline');
});
test('older ones are fetched only in quiet moments: not while nobody’s looking, nor when it’s being sparing', async () => {
  const w = await talking(), c = await w.pair(MAYA, TOM); for (let i = 0; i < 50; i++) await w.say(TOM, c); const count = async (p: Page) => { await p.rest(); await p.pass(5000); return (await p.said(c)).length; };
  assert.equal(await count(look(w, MAYA, { sparing: true })), 40); const p = look(w, MAYA, { hidden: true }); assert.equal(await count(p), 40); p.seen.value = true; assert.equal(await count(p), 50);
});
test('a chat that can’t be gone back through doesn’t keep the others from it', async () => {
  const w = await talking({ people: [MAYA, TOM, ADA] }), c = await w.pair(MAYA, TOM), d = await w.pair(MAYA, ADA); for (let i = 0; i < 50; i++) await w.say(TOM, c); for (let i = 0; i < 50; i++) await w.say(ADA, d);
  const p = look(w, MAYA, { way: { before: (n, a) => { if (n === 'chat.older' && (a as unknown as { params: { id: string } }).params.id === d) throw new CallFailed('not_found'); } } }); await p.rest(); for (let i = 0; i < 4; i++) await p.pass(1000); assert.deepEqual([(await p.said(c)).length, (await p.said(d)).length], [50, 40]);
});
test('who’s typing, until they’ve stopped, or it’s come', async () => {
  const w = await talking(), c = await w.pair(MAYA, TOM), p = look(w, MAYA), types = (on: boolean, who = TOM) => p.hear({ t: 'typing', chat: c, who, on }), who = () => p.wire.typing.value.get(c); await p.rest(); types(true); assert.deepEqual(who(), [TOM]); types(false); assert.equal(who(), undefined);
  types(true); await p.pass(TYPES - 1000); types(true); await p.pass(2000); assert.deepEqual(who(), [TOM]); await p.pass(TYPES); assert.equal(who(), undefined, 'nobody types for ever'); types(true); await w.say(TOM, c); p.told(); await p.rest(); assert.equal(who(), undefined); types(true, MAYA); assert.equal(who(), undefined, 'their own other device');
});
test('looking at a chat is said, and said again for as long as it is, and typing no more often than it has to be', async () => {
  const w = await talking(), c = await w.pair(MAYA, TOM), d = await w.group([MAYA, TOM]), p = look(w, MAYA); await p.whole(); const told = () => p.asked.filter((a) => a.startsWith('chat.here')).splice(-1)[0] ?? '', n = () => p.asked.filter((a) => a.startsWith('chat.here')).length, here = p.wire.here;
  here(c, true); await p.rest(); assert.equal(n(), 1); here(c, true); await p.rest(); assert.equal(n(), 1); await p.pass(HERE); assert.equal(n(), 2); await p.pass(HERE); assert.equal(n(), 3); here(c, true, true); here(c, true, true); await p.rest(); assert.equal(n(), 4); assert.match(told(), /"typing":true/); await p.pass(SAYS); here(c, true, true); assert.equal(n(), 5); here(c, true, false); assert.match(told(), /"typing":false/); here(c, true, false); assert.equal(n(), 6);
  p.seen.value = false; assert.match(told(), /"open":false/); await p.pass(HERE * 3); assert.equal(n(), 7, 'nobody’s looking'); p.seen.value = true; assert.match(told(), /"open":true/); here(d, true); assert.equal(n(), 10, 'one’s shut and the other opened'); here(c, false); assert.equal(n(), 10); here(d, false); assert.equal(n(), 11); await p.pass(HERE * 3); assert.equal(n(), 11);
  await w.ok(MAYA, 'chat.set', { body: { typing: false } }); p.told(); await p.rest(); here(c, true, true); assert.doesNotMatch(told(), /typing/, 'it isn’t said when they’d rather it weren’t');
});
test('what fades goes by itself at its time, on this device too, by the sum InFlite does', async () => {
  const s = { by: TOM, fade: 1, readOn: '2026-12-21T10:00:00.000Z' } as Said, at = Date.parse('2026-12-22T10:00:00.000Z'), me = { account: MAYA, receipts: true }; assert.equal(goesAt(s, { kind: 'pair' }, me), at); assert.equal(goesAt(s, { kind: 'group' }, me), undefined, 'only InFlite knows'); assert.equal(goesAt({ ...s, by: MAYA }, { kind: 'group' }, me), at); assert.equal(goesAt(s, { kind: 'pair' }, { ...me, receipts: false }), undefined); assert.equal(goesAt({ ...s, readOn: undefined }, { kind: 'pair' }, me), undefined); assert.equal(goesAt({ ...s, fade: undefined }, { kind: 'pair' }, me), undefined);
  const w = await talking(), c = await w.pair(MAYA, TOM); await w.ok(TOM, 'chat.fade', { params: { id: c }, body: { days: 1 } }); const m = await w.say(TOM, c), p = look(w, MAYA); await p.whole(); await w.read(MAYA, c, Date.parse((await p.db.said(m.id))!.at)); p.told(); await p.rest(); assert.ok((await p.db.said(m.id))!.readOn); await p.pass(DAY - 60e3); assert.ok(await p.db.said(m.id)); await p.pass(61e3); assert.equal(await p.db.said(m.id), undefined);
  // (and one that had gone while the app was shut isn't here when it's opened)
  const n = await w.say(TOM, c); p.told(); await p.rest(); await w.read(MAYA, c, Date.parse((await p.db.said(n.id))!.at)); p.told(); await p.rest(); p.stop(); w.pass(DAY * 2); const q = look(w, MAYA, { db: p.db, off: true }); await q.rest(); assert.equal(await q.db.said(n.id), undefined); assert.equal(iso(w.now()).length, 24);
});
test('what another device has made of something is put beside ours, and what’s kept to know people by isn’t let go of', async () => {
  const w = await talking(), c = await w.pair(MAYA, TOM), keep = async (name: string, box: string, version: number) => (await w.ok(MAYA, 'chat.keep', { params: { name }, body: { box, version } })).body.version, p = look(w, MAYA); await keep('keys', 'one', 0); await p.whole(); assert.deepEqual(await p.db.get('kept', 'keys'), { name: 'keys', box: 'one', version: 1 });
  await keep('keys', 'two', 1); await keep(`draft:${c}`, 'words', 0); p.told(); await p.rest(); assert.deepEqual(await p.db.get('kept', 'keys'), { name: 'keys', box: 'one', version: 1, theirs: { box: 'two', version: 2 } }, 'kept.ts looks at it before it’s believed'); assert.equal((await p.db.get('kept', `draft:${c}`))!.box, 'words');
  await p.db.write([{ in: 'kept', put: { name: `draft:${c}`, box: 'mine', version: 2, mine: true } }]); await w.say(TOM, c); p.told(); await p.rest(); assert.deepEqual(await p.db.get('kept', `draft:${c}`), { name: `draft:${c}`, box: 'mine', version: 2, mine: true }, 'the one it was made from is no news'); await keep(`draft:${c}`, 'theirs', 1); p.told(); await p.rest(); assert.deepEqual((await p.db.get('kept', `draft:${c}`))!.theirs, { box: 'theirs', version: 2 });
});
test('once it’s stopped nothing more is written, whatever was on its way', async () => {
  const w = await talking(), c = await w.pair(MAYA, TOM), p = look(w, MAYA); await p.whole(); p.wire.here(c, true); const h = hold(p, 'chat.sync'); await w.say(TOM, c); p.told(); await h.comes; const n = p.written.length; p.wire.stop(); h.go(); await p.rest(); assert.equal(p.written.length, n); assert.match(p.asked.at(-1)!, /"open":false/); p.told(); await p.wire.look(); assert.equal(p.written.length, n);
});
test('what they choose for themselves in one tab is so in the others', async () => {
  const w = await talking(), c = await w.pair(MAYA, TOM), db = memoryChats(), lock = locks(), a = look(w, MAYA, { db, lock }), b = look(w, MAYA, { db, lock }); await a.whole(); await b.rest(); await w.ok(MAYA, 'chat.set', { body: { typing: false, receipts: false } }); a.told(); await a.rest(); b.told(); await b.rest();
  b.wire.here(c, true, true); await b.rest(); assert.doesNotMatch(b.asked.filter((x) => x.startsWith('chat.here')).at(-1)!, /typing/); await w.say(TOM, c); const n = b.asked.length; b.told(); await b.rest(); assert.ok(!b.asked.slice(n).some((x) => x.startsWith('chat.read')));
});
test('what failed while nobody was looking is asked for again as soon as somebody is', async () => {
  const w = await talking(), c = await w.pair(MAYA, TOM), p = look(w, MAYA); await p.whole(); p.seen.value = false; let no = true; p.way.before = (n) => { if (no && n === 'chat.sync') throw new CallFailed('busy'); }; const m = await w.say(TOM, c); p.told(); await p.rest(); await p.pass(3000); no = false; p.seen.value = true; await p.rest(); assert.deepEqual(await p.said(c), [m.id]); assert.equal(p.wire.state.value, 'ready');
});
test('going back is taken up again by itself after something’s gone wrong with it', async () => {
  const w = await talking(), c = await w.pair(MAYA, TOM); for (let i = 0; i < 50; i++) await w.say(TOM, c); let no = true; const p = look(w, MAYA, { way: { before: (n) => { if (no && n === 'chat.older') throw new CallFailed('busy'); } } }); await p.rest(); assert.equal((await p.said(c)).length, 40); assert.ok(p.wire.lookingBack.value); no = false; await p.pass(61e3); await p.pass(5000); assert.equal((await p.said(c)).length, 50); assert.equal(p.wire.lookingBack.value, null);
});
test('one that had faded by the time it came again takes the marks on it too', async () => {
  const w = await talking(), c = await w.pair(MAYA, TOM); await w.ok(TOM, 'chat.fade', { params: { id: c }, body: { days: 1 } }); const m = await w.say(TOM, c), p = look(w, MAYA); await w.mark(TOM, c, m.id); await p.whole(); assert.equal((await p.db.all('marks')).length, 1); p.stop(); await w.read(MAYA, c, Date.parse((await p.db.said(m.id))!.at)); w.pass(DAY * 2); const q = look(w, MAYA, { db: p.db }); await q.rest(); assert.deepEqual([await q.db.said(m.id), await q.db.all('marks')], [undefined, []]);
});
