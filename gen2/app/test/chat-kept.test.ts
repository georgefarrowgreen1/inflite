// What's kept for oneself: the same on every device whatever each has done, never less than what was here, and only ever opened by whose it is.
import { afterEach, mock, test } from 'node:test'; import assert from 'node:assert/strict';
import { CallFailed } from '@inflite/client'; import { mineOf, openKept, sealKept, type Mine } from '@inflite/crypto';
import { all, MAYA, TOM } from '../../services/chat/test/fakes.ts'; import { talking, type Talking } from '../../services/chat/test/talk.ts';
import type { Put } from '../src/chat/index.ts'; import { keeping } from '../src/chat/kept.ts'; import { media } from '../src/chat/media.ts';
import { page, type Page } from './chat-page.ts';

const stops: (() => void)[] = []; afterEach(() => { for (const f of stops.splice(0)) f(); mock.timers.reset(); });
const newKey = async () => mineOf(await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']) as CryptoKeyPair);
type Known = Record<string, string>;
/** One of Maya's devices: `keys` holds a word for each person, and two of them together have everybody. */
function device(w: Talking, mine: Mine[], o: Parameters<typeof page>[2] & { renew?: () => Promise<unknown> } = {}) {
  const p = page(w, MAYA, o), files = media({ db: p.db, call: p.call, online: p.online, now: w.now, draw: async (f) => ({ blob: new Blob([await f.arrayBuffer()], { type: 'image/jpeg' }), w: 40, h: 30 }) });
  const kept = keeping({ db: p.db, call: p.call, lock: p.lock, me: async () => mine, ...(o.renew ? { renew: o.renew } : {}), together: (a, b) => ({ ...b as Known, ...a as Known }), look: p.wire.look, files, online: p.online, seen: p.seen, now: w.now, pause: p.time.pause }), heard: string[] = []; kept.heard((n, here) => { heard.push(`${n}${here ? '' : ' elsewhere'}`); });
  const d = { ...p, kept, files, heard, add: (who: string, word: string) => kept.change<Known>('keys', (k) => ({ ...k, [who]: word })), look: async () => { p.told(); await p.rest(); } }; stops.push(() => { kept.stop(); files.stop(); p.stop(); }); return d;
}
const there = async (w: Talking, name: string) => (await all<{ box: string; version: number }>(w.DB, 'SELECT box, version FROM kept WHERE account = ?1 AND name = ?2', MAYA, name))[0];
const puts = (p: Page) => p.asked.filter((a) => a.startsWith('chat.keep')).length, photo = (id: string, words = 'a picture'): Put => ({ id, file: new Blob([words], { type: 'image/png' }), kind: 'photo' });

test('it’s here at once, sent after, and on the other device; InFlite has only what it can’t open', async () => {
  const w = await talking(), me = await newKey(), a = device(w, [me]), b = device(w, [me]); await a.whole().catch(() => {}); assert.equal(await a.kept.get('keys'), null); a.online.value = false; await a.add('tom', 'one'); assert.deepEqual(await a.kept.get('keys'), { tom: 'one' }); await a.rest(); assert.equal(await there(w, 'keys'), undefined);
  a.online.value = true; await a.rest(); const is = (await there(w, 'keys'))!; assert.equal(is.version, 1); assert.ok(!Buffer.from(is.box, 'base64url').includes('"tom"')); assert.deepEqual(await openKept([me], 'keys', 1, is.box), { tom: 'one' }); assert.deepEqual(await a.db.get('kept', 'keys'), { name: 'keys', box: is.box, version: 1 });
  await b.look(); assert.deepEqual(await b.kept.get('keys'), { tom: 'one' }); assert.ok(b.heard.includes('keys elsewhere')); assert.ok(a.heard.includes('keys')); const n = puts(a); await a.kept.change('keys', (k) => k); await a.rest(); assert.equal(puts(a), n, 'nothing’s sent that isn’t changed');
});
test('two devices that each changed it have both, whoever was first and whoever had no connection', async () => {
  const w = await talking(), me = await newKey(), a = device(w, [me]), b = device(w, [me]); await a.add('tom', 'one'); await a.rest(); await b.look(); b.online.value = false; await b.add('ada', 'two'); await b.add('nan', 'three'); await a.add('bo', 'four'); await a.rest(); await b.rest(); b.online.value = true; await b.rest(); await a.look(); await b.look(); await a.rest();
  const both = { tom: 'one', bo: 'four', ada: 'two', nan: 'three' }; for (const d of [a, b]) { assert.deepEqual(await d.kept.get('keys'), both); assert.ok(!(await d.db.get('kept', 'keys'))!.mine); } const is = (await there(w, 'keys'))!; assert.deepEqual(await openKept([me], 'keys', is.version, is.box), both);
});
test('a device whose key was changed on another looks for the new one, and keeps what that one knows', async () => {
  const w = await talking(), old = await newKey(), next = await newKey(), had = [old]; let looks = 0; const a = device(w, [next, old]), b = device(w, had, { renew: async () => { looks++; had.unshift(next); } }); await b.add('tom', 'one'); await b.rest(); await a.look();
  await a.add('ada', 'two'); await a.rest(); await b.look(); await b.rest(); const both = { tom: 'one', ada: 'two' }; assert.deepEqual(await b.kept.get('keys'), both); assert.equal(looks, 1); await b.add('bo', 'three'); await b.rest(); await a.look(); assert.deepEqual(await a.kept.get('keys'), { ...both, bo: 'three' });
});
test('while the new key can’t be looked for, nothing’s put in place of what the other device knows, and what’s here is still read and changed', async () => {
  const w = await talking(), old = await newKey(), next = await newKey(), had = [old]; let no = true, looks = 0; const a = device(w, [next, old]), b = device(w, had, { renew: async () => { looks++; if (no) throw new CallFailed('offline'); had.unshift(next); } }); await b.add('tom', 'unchecked'); await b.rest(); await a.look();
  await a.add('tom', 'checked'); await a.rest(); const is = (await there(w, 'keys'))!; await b.look(); await b.pass(5000); assert.deepEqual(await b.kept.get('keys'), { tom: 'unchecked' }); assert.ok(looks > 1); await b.kept.change<Known>('keys', (k) => ({ tom: k!.tom!, ada: 'two' })); assert.deepEqual(await b.kept.get('keys'), { tom: 'unchecked', ada: 'two' }); await b.pass(5000); assert.deepEqual(await there(w, 'keys'), is, 'InFlite has the newer device’s still'); assert.ok((await b.db.get('kept', 'keys'))!.theirs);
  // (nor does it keep anything else from being sent; and it goes on by itself once it can look)
  const g = await w.group([MAYA, TOM]); await b.look(); await b.kept.change(`list:${g}`, () => ({ n: 1, all: [] })); await b.pass(5000); assert.ok(await there(w, `list:${g}`)); no = false; await b.pass(61e3); const now = (await there(w, 'keys'))!; assert.ok(now.version > is.version); assert.equal((await b.db.get('kept', 'keys'))!.theirs, undefined); assert.deepEqual(Object.keys((await b.kept.get<Known>('keys'))!).sort(), ['ada', 'tom']);
});
for (const [how, lost] of [['its answer and the connection were lost', true], ['only its answer was lost', false], ['it was still on its way', null]] as const) test(`a draft that’s been said doesn’t come back when it was kept with InFlite and ${how}`, async () => {
  const w = await talking(), me = await newKey(), c = await w.pair(MAYA, TOM), name = `draft:${c}`, a = device(w, [me]), b = device(w, [me]); await a.look(); await b.look(); let on = () => {}, once = true; const held = new Promise<void>((ok) => { on = ok; });
  a.way.after = async (n) => { if (n !== 'chat.keep' || !once) return; once = false; if (lost) a.online.value = false; if (lost === null) await held; else throw new CallFailed('offline'); };
  await a.kept.write(c, { t: 'See you at nine' }); w.pass(1500); a.time.due(); for (let i = 0; i < 500 && !(await there(w, name)); i++) await new Promise((ok) => setTimeout(ok, 2)); assert.ok((await there(w, name))!.box, 'it got there'); await a.kept.write(c, { t: '' }); a.told(); on(); a.online.value = true; a.told(); await a.pass(1500); a.told(); await a.pass(5000);
  assert.equal(await a.kept.draft(c), null); assert.equal((await there(w, name))!.box, ''); assert.deepEqual(await a.db.get('kept', name).then((k) => [k!.mine, k!.theirs, k!.sent]), [undefined, undefined, undefined]); await b.look(); assert.equal(await b.kept.draft(c), null);
});
test('sent, and the answer lost: it’s sent again and is one change, not two', async () => {
  const w = await talking(), me = await newKey(), a = device(w, [me]); await a.rest(); let lose = true; a.way.after = (n) => { if (lose && n === 'chat.keep') { lose = false; throw new CallFailed('offline'); } }; await a.add('tom', 'one'); await a.rest(); assert.ok((await a.db.get('kept', 'keys'))!.mine); await a.pass(2000); assert.equal((await there(w, 'keys'))!.version, 1); assert.ok(!(await a.db.get('kept', 'keys'))!.mine);
});
test('changed again while it’s on its way: both go, in turn, and each opens as the one it is', async () => {
  const w = await talking(), me = await newKey(), a = device(w, [me]); await a.rest(); let second: Promise<unknown> | undefined; a.way.after = (n) => { if (n === 'chat.keep') second ??= a.add('ada', 'two'); }; await a.add('tom', 'one'); await a.rest(); await second; await a.rest(); const is = (await there(w, 'keys'))!; assert.equal(is.version, 2); assert.deepEqual(await openKept([me], 'keys', 2, is.box), { tom: 'one', ada: 'two' }); assert.ok(!(await a.db.get('kept', 'keys'))!.mine);
});
test('InFlite can’t make this device forget whom it trusts, with an older one, none, or one it’s made up', async () => {
  const w = await talking(), me = await newKey(), a = device(w, [me]); await a.add('tom', 'one'); await a.rest(); const old = (await there(w, 'keys'))!; await a.add('ada', 'two'); await a.rest(); const both = { tom: 'one', ada: 'two' };
  for (const k of [{ box: old.box, version: 1 }, { box: '', version: 0 }, { box: '', version: 9 }, { box: 'bm9uc2Vuc2U', version: 12 }, { box: old.box, version: 14 }]) {
    await w.DB.prepare('UPDATE kept SET box = ?1, version = ?2 WHERE account = ?3').bind(k.box, k.version, MAYA).run(); await a.db.write([{ in: 'kept', put: { ...(await a.db.get('kept', 'keys'))!, theirs: k } }]); assert.deepEqual(await a.kept.get('keys'), both, JSON.stringify(k)); await a.rest(); const is = (await there(w, 'keys'))!; assert.deepEqual(await openKept([me], 'keys', is.version, is.box), both, 'and it’s put back');
  }
  // (one that's really newer is believed)
  const v = (await there(w, 'keys'))!.version; await a.db.write([{ in: 'kept', put: { ...(await a.db.get('kept', 'keys'))!, theirs: { box: await sealKept(me, 'keys', v + 1, { tom: 'three' }), version: v + 1 } } }]); assert.deepEqual(await a.kept.get('keys'), { tom: 'three' });
});
test('nor by giving back the very same under another number, nor by saying there’s nowhere to keep it', async () => {
  const w = await talking(), me = await newKey(), g = await w.group([MAYA, TOM]), a = device(w, [me]), name = `list:${g}`; await a.look(); await a.add('tom', 'one'); await a.kept.change(name, () => ({ n: 1, all: [] })); await a.rest();
  // (as it is, but for its number)
  a.way.after = (n, _, r) => { if (n === 'chat.sync') { const x = r as { kept: { name: string; box: string; version: number }[] }; x.kept = x.kept.map((k) => ({ ...k, version: 9 })); } }; await w.DB.prepare('UPDATE feed SET seq = seq + 100 WHERE account = ?1').bind(MAYA).run(); await w.DB.prepare('UPDATE people SET seq = seq + 100 WHERE account = ?1').bind(MAYA).run(); await a.look(); a.way.after = undefined;
  const again = device(w, [me], { db: a.db, lock: a.lock, off: true }); assert.deepEqual(await again.kept.get('keys'), { tom: 'one' }, 'after a reload too'); assert.deepEqual(await again.kept.get(name), { n: 1, all: [] });
  await a.rest(); a.way.before = (n) => { if (n === 'chat.keep') throw new CallFailed('not_found'); }; await a.add('ada', 'two'); await a.kept.change(name, () => ({ n: 2, all: [] })); await a.rest(); const late = device(w, [me], { db: a.db, lock: a.lock, off: true }); assert.deepEqual(await late.kept.get('keys'), { tom: 'one', ada: 'two' }); assert.deepEqual(await late.kept.get(name), { n: 2, all: [] });
});
test('with a new key of their own, what the last one kept is still opened, and what neither opens is as if there were none', async () => {
  const w = await talking(), old = await newKey(), now = await newKey(), a = device(w, [old]); await a.add('tom', 'one'); await a.rest(); const b = device(w, [now, old]); await b.look(); assert.deepEqual(await b.kept.get('keys'), { tom: 'one' }); await b.add('ada', 'two'); await b.rest(); const is = (await there(w, 'keys'))!; assert.deepEqual(await openKept([now], 'keys', is.version, is.box), { tom: 'one', ada: 'two' });
  const c = device(w, [await newKey()]); await c.look(); assert.equal(await c.kept.get('keys'), null); await c.add('bo', 'four'); await c.rest(); assert.deepEqual(await c.kept.get('keys'), { bo: 'four' });
});
test('of two lists of a group the one that’s further on is kept', async () => {
  const w = await talking(), me = await newKey(), g = await w.group([MAYA, TOM]), a = device(w, [me]), b = device(w, [me]), name = `list:${g}`; await a.look(); await b.look(); b.online.value = false; await b.kept.change(name, () => ({ n: 3, all: [] })); await a.kept.change(name, () => ({ n: 2, all: [] })); await a.rest(); b.online.value = true; await b.rest(); await a.look(); for (const d of [a, b]) assert.deepEqual(await d.kept.get(name), { n: 3, all: [] });
});

test('what’s being written is kept as it’s typed, sent when they’ve stopped, and is on their other device', async () => {
  const w = await talking(), me = await newKey(), c = await w.pair(MAYA, TOM), a = device(w, [me]), b = device(w, [me]); await a.look(); await b.look(); for (const t of ['S', 'Sh', 'Shall', 'Shall I']) void a.kept.write(c, { t }); await a.kept.write(c, { t: 'Shall I bring', re: 'msg_1' }); assert.deepEqual(await a.kept.draft(c), { t: 'Shall I bring', re: 'msg_1' }); await a.rest(); assert.equal(puts(a), 0); assert.ok(a.written.flat().filter((x) => x.in === 'kept').length < 5, 'not once for each letter');
  await a.pass(1500); assert.equal(puts(a), 1); await b.look(); assert.deepEqual(await b.kept.draft(c), { t: 'Shall I bring', re: 'msg_1' }); assert.ok(b.heard.includes(`draft:${c} elsewhere`)); await a.kept.write(c, { t: 'Shall I bring', re: 'msg_1' }); await a.pass(5000); assert.equal(puts(a), 1, 'the same words aren’t news'); await a.kept.write(c, { t: '' }); await a.pass(1500); assert.equal(await a.kept.draft(c), null); await b.look(); assert.equal(await b.kept.draft(c), null);
  // (somebody who never stops still has it sent now and then, and leaving sends it at once)
  for (let i = 0; i < 20; i++) { await a.kept.write(c, { t: `on ${i}` }); await a.pass(1000); } const n = puts(a); assert.ok(n > 2, `${n}`); await a.kept.write(c, { t: 'gone' }); await a.rest(); assert.equal(puts(a), n); a.seen.value = false; await a.rest(); assert.equal(puts(a), n + 1);
});
test('nothing put away on another device takes words from someone who’s gone on writing, and of two the later is kept', async () => {
  const w = await talking(), me = await newKey(), c = await w.pair(MAYA, TOM), a = device(w, [me]), b = device(w, [me]); await a.look(); await a.kept.write(c, { t: 'one' }); await a.pass(1500); await b.look(); b.online.value = false; await b.kept.write(c, { t: 'one and more' }); await a.kept.write(c, { t: '' }); await a.pass(1500); assert.equal((await there(w, `draft:${c}`))!.box, ''); b.online.value = true; await b.pass(1500); assert.equal((await b.kept.draft(c))?.t, 'one and more'); await a.look(); assert.equal((await a.kept.draft(c))?.t, 'one and more');
  a.online.value = false; await a.kept.write(c, { t: 'earlier' }); await a.pass(10_000); await b.kept.write(c, { t: 'later' }); await b.pass(1500); a.online.value = true; await a.pass(1500); await b.look(); for (const d of [a, b]) assert.equal((await d.kept.draft(c))?.t, 'later');
});
test('a photo that’s waiting to be sent with it is kept on this device alone, is there after a reload, and goes when it’s taken out', async () => {
  const w = await talking(), me = await newKey(), c = await w.pair(MAYA, TOM), a = device(w, [me]); await a.look(); const one = photo('p1', 'one'), two = photo('p2', 'two'); await a.kept.write(c, { t: 'Look', files: [one, two] }); const files = await a.db.filesHere(); assert.deepEqual(files.map((f) => f.used), [Infinity, Infinity]); await a.pass(1500); assert.equal(puts(a), 1); assert.ok(!a.asked.some((x) => x.startsWith('chat.file')));
  const again = device(w, [me], { db: a.db, lock: a.lock }), d = (await again.kept.draft(c))!; assert.equal(d.t, 'Look'); assert.deepEqual(d.files!.map((f) => [f.id, f.kind]), [['p1', 'photo'], ['p2', 'photo']]); assert.equal(await d.files![0]!.file.text(), 'one'); await again.kept.write(c, d); assert.equal((await a.db.filesHere()).length, 2, 'what was made ready isn’t made again'); const { sent } = await again.files.ready(c, d.files![0]!); assert.ok(files.some((f) => f.id === sent.id));
  await again.kept.write(c, { t: 'Look', files: [d.files![0]!] }); assert.deepEqual((await a.db.filesHere()).map((f) => f.id), [sent.id]); const other = device(w, [me]); await other.look(); assert.deepEqual(await other.kept.draft(c), { t: 'Look' });
  // (said: it's put away, and what's still to go up stays)
  await a.db.write([{ in: 'out', put: { turn: '1', chat: c, id: 'msg_1', at: 1, tries: 0, do: 'say', box: 'x', files: [{ id: sent.id, size: 3 }] } }]); await again.kept.write(c, { t: '' }); assert.equal(await again.kept.draft(c), null); assert.deepEqual((await a.db.filesHere()).map((f) => f.id), [sent.id]); assert.equal(await a.db.get('kept', `strip:${c}`).then((k) => k?.box), '');
});
test('a file that can’t be sent is said, and the words are kept all the same', async () => {
  const w = await talking(), me = await newKey(), c = await w.pair(MAYA, TOM), a = device(w, [me]); await a.look(); await assert.rejects(a.kept.write(c, { t: 'This', files: [{ id: 'f', file: new Blob([]), kind: 'file', name: 'empty.txt' }, photo('p')] }), /“empty.txt” is empty/); const d = (await a.kept.draft(c))!; assert.equal(d.t, 'This'); assert.deepEqual(d.files!.map((f) => f.id), ['p']);
});
test('words too long for InFlite to keep are kept here', async () => {
  const w = await talking(), me = await newKey(), c = await w.pair(MAYA, TOM), a = device(w, [me]); await a.look(); const t = 'word '.repeat(8000); await a.kept.write(c, { t }); await a.pass(1500); assert.equal((await a.kept.draft(c))!.t, t); assert.equal((await there(w, `draft:${c}`))?.box ?? '', ''); await a.kept.write(c, { t: 'short' }); assert.equal((await a.kept.draft(c))!.t, 'short'); await a.pass(1500); assert.ok((await there(w, `draft:${c}`))!.box);
  await assert.rejects(a.kept.write(c, { t: 'word '.repeat(20_000) }), /Keep a copy of it/); assert.equal((await a.kept.draft(c))!.t, 'short', 'and what was kept before still is');
});
test('a chat they’ve left takes its draft with it, and one thing that’s refused doesn’t keep the rest', async () => {
  const w = await talking(), me = await newKey(), g = await w.group([TOM, MAYA]), a = device(w, [me]); await a.look(); await a.kept.write(g, { t: 'one' }); await w.ok(MAYA, 'chat.out', { params: { id: g, account: MAYA }, body: {} }); await a.add('tom', 'one'); await a.pass(1500); assert.equal(await a.db.get('kept', `draft:${g}`), undefined); assert.ok(await there(w, 'keys'));
});
test('while it can’t be reached it’s tried again, and flush says so; stopped, it does nothing more', async () => {
  const w = await talking(), me = await newKey(), a = device(w, [me]); await a.rest(); let no = true; a.way.before = (n) => { if (no && n === 'chat.keep') throw new CallFailed('busy'); }; await a.add('tom', 'one'); await a.rest(); await assert.rejects(a.kept.flush(), (e: CallFailed) => e.code === 'busy'); no = false; await a.pass(8000); assert.ok(await there(w, 'keys')); a.kept.stop(); const n = a.written.length; await a.add('ada', 'two').catch(() => {}); assert.equal(a.written.length, n);
});
test('words too long for InFlite give way to what’s been written on another device since', async () => {
  const w = await talking(), me = await newKey(), c = await w.pair(MAYA, TOM), a = device(w, [me]), b = device(w, [me]); await a.look(); await b.look(); await a.kept.write(c, { t: 'word '.repeat(8000) }); await a.pass(1500); await b.look(); await b.pass(1000); await b.kept.write(c, { t: 'since' }); await b.pass(1500); await a.look(); assert.equal((await a.kept.draft(c))!.t, 'since');
});
test('in a chat they’ve left, the files that were waiting go with the words, and nothing’s said to be waiting', async () => {
  const w = await talking(), me = await newKey(), g = await w.group([TOM, MAYA]), a = device(w, [me]); await a.look(); await a.kept.write(g, { t: 'one', files: [photo('p')] }); await w.ok(MAYA, 'chat.out', { params: { id: g, account: MAYA }, body: {} }); await a.pass(1500); assert.deepEqual([await a.db.all('kept'), await a.db.filesHere()], [[], []]);
});
test('a file made ready as the page went, which nothing wants, isn’t kept for ever; one that’s wanted, or has only just been made, is', async () => {
  const w = await talking(), me = await newKey(), c = await w.pair(MAYA, TOM), a = device(w, [me]); await a.look(); const lost = (await a.files.ready(c, photo('lost'))).sent.id, sent = (await a.files.ready(c, photo('sent'))).sent.id; await a.kept.write(c, { t: '', files: [photo('strip')] }); await a.db.write([{ in: 'out', put: { turn: '1', chat: c, id: 'msg_1', at: 1, tries: 0, do: 'say', box: 'x', files: [{ id: sent, size: 3 }] } }]);
  const here = async () => (await a.db.filesHere()).map((f) => f.id), next = async () => { const d = device(w, [me], { db: a.db, lock: a.lock, off: true }); await d.rest(); }; await next(); assert.equal((await here()).length, 3); w.pass(25 * 3600e3); const none = device(w, [await newKey()], { db: a.db, lock: a.lock, off: true }); await none.rest(); assert.equal((await here()).length, 3, 'nor while it can’t be told'); await next(); const is = await here(); assert.ok(is.length === 2 && !is.includes(lost) && is.includes(sent));
});
