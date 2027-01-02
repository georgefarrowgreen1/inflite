// All of Chat on a device, put together as the app has it, against the real service: what needs InFlite's answer, and what's made of it.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { effect } from '@preact/signals'; import { CallFailed } from '@inflite/client'; import { openOf } from './chat-open.ts';
import { due } from '../../services/chat/src/later.ts'; import { ADA, MAYA, NAN, TOM, nap, newKey, phone, until, world, type Phone, type World } from './chat-world.ts';

/** With everyone's devices put away after. */
async function run(people: string[], go: (w: World, on: (account: string, o?: Parameters<typeof phone>[2]) => Promise<Phone>) => Promise<void>) { const w = await world(people), all: Phone[] = []; try { await go(w, async (a, o) => { const d = await phone(w, a, o); all.push(d); return d; }); } finally { for (const d of all) d.stop(); await nap(20); } }
const says = (words: RegExp, code?: string) => (e: unknown) => { assert.ok(e instanceof CallFailed, String(e)); assert.match(e.message, words); if (code) assert.equal(e.code, code); return true; };

test('asking, saying yes, and talking', () => run([MAYA, TOM], async (w, on) => {
  const m = await on(MAYA), t = await on(TOM); assert.deepEqual(await m.h.ask({ handle: 'tom' }), { state: 'asked' }); await until(() => t.h.shown.asks.value.length === 1, 'the ask'); assert.equal(m.h.shown.asks.value[0]!.dir, 'out');
  const c = (await t.h.answer(t.h.shown.asks.value[0]!.id, true))!; assert.ok(c); assert.equal(t.h.shown.asks.value.length, 0); await until(() => m.h.shown.chats.value?.[0]?.id === c, 'the chat'); await m.h.say(c, { t: 'Hello at last' }); await m.gone(); await until(async () => (await t.words(c)).includes('Hello at last'), 'the words');
  assert.equal((await m.h.ask({ account: TOM })).chat, c, 'they chat already'); assert.deepEqual(await m.h.ask({ handle: 'nobody' }), { state: 'asked' }, 'whether there’s anybody of that name isn’t told');
}));
test('no is no, and one that’s asked may be unasked', () => run([MAYA, TOM], async (_, on) => {
  const m = await on(MAYA), t = await on(TOM); await m.h.ask({ account: TOM }); await until(() => t.h.shown.asks.value.length === 1); await m.h.unask(m.h.shown.asks.value[0]!.id); assert.equal(m.h.shown.asks.value.length, 0); await until(() => !t.h.shown.asks.value.length, 'it to go'); await m.h.unask('ask_gone0000000000000000');
  await m.h.ask({ account: TOM }); await until(() => t.h.shown.asks.value.length === 1); assert.equal(await t.h.answer(t.h.shown.asks.value[0]!.id, false), undefined); assert.equal(t.h.shown.asks.value.length, 0);
}));
test('a link: who it’s from is seen before it’s agreed to, and it’s good for one', () => run([MAYA, TOM, ADA], async (_, on) => {
  const m = await on(MAYA), t = await on(TOM), a = await on(ADA), { url, until: to } = await m.h.link(), code = url.split('#')[1]!; assert.ok(code && to > Date.now() + 6 * 864e5); assert.deepEqual(await m.h.linkFrom(code), { account: MAYA, name: 'Maya', own: true }); assert.deepEqual(await t.h.linkFrom(code), { account: MAYA, name: 'Maya', own: false }); assert.equal(t.h.shown.chats.value!.length, 0);
  const c = await t.h.takeLink(code); assert.equal(t.h.shown.chats.value![0]!.id, c); await assert.rejects(a.h.takeLink(code), CallFailed); const again = await m.h.link(); assert.equal((await t.h.linkFrom(again.url.split('#')[1]!)).chat, c, 'they chat already');
}));
test('a group: made, somebody added, somebody taken out, left, and everyone has the same list', () => run([MAYA, TOM, ADA, NAN], async (w, on) => {
  await w.pair(MAYA, TOM); await w.pair(MAYA, ADA); await w.pair(MAYA, NAN); const m = await on(MAYA), t = await on(TOM), a = await on(ADA), n = await on(NAN);
  const c = await m.h.group('Sunday riders', [TOM, ADA]); const right = async (...d: Phone[]) => { for (const x of d) { await x.look(); await until(() => x.h.groups.who(c).state === 'right', `${x.account} to know who's there`); } }; await right(m, t, a);
  await t.h.say(c, { t: 'Eight?' }); await until(async () => (await a.words(c)).includes('Eight?'), 'the words'); await m.h.add(c, [NAN]); await right(m, t, a, n); await n.h.say(c, { t: 'Room for one more?' }); await until(async () => (await m.words(c)).includes('Room for one more?')); assert.ok(!(await n.words(c)).includes('Eight?'), 'what was said before isn’t hers');
  await m.h.add(c, [NAN]); await assert.rejects(t.h.takeOut(c, ADA), CallFailed); await m.h.takeOut(c, ADA); await right(m, t, n); await m.h.say(c, { t: 'Without Ada' }); await until(async () => (await t.words(c)).includes('Without Ada')); await a.look(); assert.ok(!(await a.words(c)).includes('Without Ada')); assert.equal(a.h.shown.chats.value!.find((x) => x.id === c)?.over, 'left');
  await t.h.leave(c); await right(m, n); assert.deepEqual((await m.h.groups.list(c))!.all.map((x) => x.account).sort(), [MAYA, NAN].sort()); await n.h.say(c, { t: 'Just us, then' }); await until(async () => (await m.words(c)).includes('Just us, then'));
  await m.h.rename(c, 'Two riders'); await until(() => n.h.shown.chats.value!.find((x) => x.id === c)?.name === 'Two riders'); await m.h.fade(c, 7); await until(() => n.h.shown.chats.value!.find((x) => x.id === c)?.fade === 7);
}));
test('two change who’s in a group at once, and both are done', () => run([MAYA, TOM, ADA, NAN], async (w, on) => {
  await w.pair(MAYA, TOM); await w.pair(MAYA, ADA); await w.pair(TOM, NAN); const m = await on(MAYA), t = await on(TOM), c = await m.h.group('Riders', [TOM]); await t.look(); await Promise.all([m.h.add(c, [ADA]), t.h.add(c, [NAN])]);
  await m.look(); await t.look(); assert.deepEqual((await m.h.groups.list(c))!.all.map((x) => x.account).sort(), [ADA, MAYA, NAN, TOM].sort()); assert.deepEqual(await t.h.groups.list(c), await m.h.groups.list(c));
}));
test('a group whose answer never came is asked for again as it was, and there’s one', () => run([MAYA, TOM], async (w, on) => {
  await w.pair(MAYA, TOM); const m = await on(MAYA); let lose = true; m.way.after = (n) => { if (n === 'chat.group' && lose) { lose = false; throw new CallFailed('offline'); } }; await assert.rejects(m.h.group('Riders', [TOM]), says(/./, 'offline')); await m.h.group('Riders', [TOM]); await m.look(); assert.equal(m.h.shown.chats.value!.filter((x) => x.kind === 'group').length, 1);
}));
test('nobody whose key has changed is put in a group until it’s been said yes to', () => run([MAYA, TOM], async (w, on) => {
  await w.pair(MAYA, TOM); const m = await on(MAYA); await w.enter(TOM, await newKey()); await m.look(); await assert.rejects(m.h.group('Riders', [TOM]), says(/Tom’s key has changed/)); assert.deepEqual(m.h.warned.value, [TOM]); assert.equal(await m.h.isTheirs(TOM, w.mine(TOM).key), false);
  await m.h.trust(TOM); assert.equal(await m.h.isTheirs(TOM, w.mine(TOM).key), true); await m.h.group('Riders', [TOM]); await assert.rejects(m.h.group('Others', [ADA]), says(/Only people you chat with/));
}));
test('the numbers two people compare are the same for both, and say when they were checked', () => run([MAYA, TOM], async (w, on) => {
  await w.pair(MAYA, TOM); const m = await on(MAYA), t = await on(TOM), a = await m.h.safety(TOM); assert.equal(a.digits.length, 12); assert.ok(a.digits.every((x) => /^\d{5}$/.test(x))); assert.deepEqual(a, { ...await t.h.safety(MAYA) }); const at = Date.now(); await m.h.check(TOM, true);
  const b = await m.h.safety(TOM); assert.ok(b.checked! >= at && !b.changed); await w.enter(TOM, await newKey()); await m.look(); const c = await m.h.safety(TOM); assert.equal(c.changed, true); assert.equal(c.checked, undefined); assert.notDeepEqual(c.digits, a.digits, 'they’re of the key there is now'); await m.h.check(TOM, true); assert.ok(!(await m.h.safety(TOM)).changed);
  await m.h.check(TOM, false); assert.equal((await m.h.safety(TOM)).checked, undefined);
}));
test('forwarded with its photo, under keys of its own, and one to be seen once isn’t', () => run([MAYA, TOM, ADA], async (w, on) => {
  const c = await w.pair(MAYA, TOM), to = await w.pair(MAYA, ADA), m = await on(MAYA), t = await on(TOM), a = await on(ADA), file = new Blob(['the harbour at dusk'], { type: 'image/jpeg' }); await t.h.say(c, { t: 'Look', files: [{ id: 'p1', file, kind: 'photo', alt: 'The harbour' }] }); await until(async () => (await m.words(c)).includes('Look'));
  const id = await m.said(c, 'Look'); await m.h.forward([id], [to], 'From Tom'); await m.gone(); await until(async () => (await a.words(to)).join() === 'Look,From Tom', 'both, in order'); const there = await a.said(to, 'Look'), was = await openOf(m, id), is = await openOf(a, there); assert.equal(is.fwd, true); assert.equal(is.files![0]!.alt, 'The harbour'); assert.notEqual(is.files![0]!.k, was.files![0]!.k); assert.notEqual(is.files![0]!.id, was.files![0]!.id);
  assert.equal(await (await a.h.fileOf(there, is.files![0]!.id)).text(), 'the harbour at dusk'); await t.h.say(c, { t: 'Once', files: [{ id: 'p2', file, kind: 'photo', once: true }] }); await until(async () => (await m.words(c)).includes('Once')); await assert.rejects(m.h.forward([await m.said(c, 'Once')], [to]), says(/seen once/));
}));
test('forwarded to several, it goes to all of them or to none', () => run([MAYA, TOM, ADA, NAN], async (w, on) => {
  const c = await w.pair(MAYA, TOM), to = [await w.pair(MAYA, ADA), await w.pair(MAYA, NAN)], m = await on(MAYA); await m.h.say(c, { t: 'Look', files: [{ id: 'p1', file: new Blob(['the harbour'], { type: 'image/jpeg' }), kind: 'photo' }] }); await m.gone(); const id = await m.said(c, 'Look'), before = (await m.db.filesHere()).length;
  const real = m.db.write; let n = 0; m.db.write = async (x) => { if (x.some((y) => y.in === 'files' && 'put' in y && y.put.out) && ++n === 2) throw Object.assign(new Error('full'), { name: 'QuotaExceededError' }); return real(x); }; await assert.rejects(m.h.forward([id], to), says(/isn’t room/)); assert.deepEqual([(await m.db.all('out')).length, (await m.db.filesHere()).length], [0, before]);
  await assert.rejects(m.h.forward([id], to, 'x'.repeat(8001)), says(/too long/)); m.db.write = real; await m.gone(); for (const x of to) assert.deepEqual(await m.words(x), []); await m.h.forward([id], to, 'See'); await m.gone(); for (const x of to) assert.deepEqual(await m.words(x), ['Look', 'See']);
}));
test('forwarded, and it couldn’t all be kept: none of it goes, and pressed again each has it once', () => run([MAYA, TOM, ADA, NAN], async (w, on) => {
  const c = await w.pair(MAYA, TOM), to = [await w.pair(MAYA, ADA), await w.pair(MAYA, NAN)], m = await on(MAYA); await m.h.say(c, { t: 'Look', files: [{ id: 'p1', file: new Blob(['the harbour'], { type: 'image/jpeg' }), kind: 'photo' }] }); await m.gone(); const id = await m.said(c, 'Look'), before = (await m.db.filesHere()).length;
  const real = m.db.write; let fail = true; m.db.write = async (x) => { if (fail && x.some((y) => y.in === 'out' && 'put' in y && y.put.chat === to[1])) { fail = false; throw Object.assign(new Error('full'), { name: 'QuotaExceededError' }); } return real(x); };
  await assert.rejects(m.h.forward([id], to, 'See')); assert.deepEqual([(await m.db.all('out')).length, (await m.db.filesHere()).length], [0, before], 'nothing’s left of it'); await m.h.forward([id], to, 'See'); await m.gone(); for (const x of to) assert.deepEqual(await m.words(x), ['Look', 'See']);
}));
test('what’s said is said, though what was being written couldn’t be put away', () => run([MAYA, TOM], async (w, on) => {
  const c = await w.pair(MAYA, TOM), m = await on(MAYA); await m.h.kept.write(c, { t: 'On my way' }); const real = m.db.write; let fail = true; m.db.write = async (x) => { if (fail && x.some((y) => y.in === 'kept')) { fail = false; throw new Error('not now'); } return real(x); };
  await m.h.say(c, { t: 'On my way' }); assert.equal(fail, false, 'it was tried'); await m.gone(); assert.deepEqual(await m.words(c), ['On my way']);
  await m.h.kept.write(c, { t: 'Goodnight' }); fail = true; await m.h.later(c, { t: 'Goodnight' }, Date.now() + 3600e3); assert.equal(fail, false); await m.gone(); assert.equal((await m.db.all('later')).length, 1);
}));
test('one to be seen once is seen once', () => run([MAYA, TOM], async (w, on) => {
  const c = await w.pair(MAYA, TOM), m = await on(MAYA), t = await on(TOM); await t.h.say(c, { t: 'Once', files: [{ id: 'p2', file: new Blob(['a secret'], { type: 'image/jpeg' }), kind: 'photo', once: true }] }); await until(async () => (await m.words(c)).includes('Once')); const id = await m.said(c, 'Once'), f = (await openOf(m, id)).files![0]!.id;
  assert.equal(await (await m.h.openOnce(id, f)).text(), 'a secret'); await w.DB.prepare('UPDATE opened SET "at" = "at" - 360000').run(); await assert.rejects(m.h.openOnce(id, f), says(/already opened/)); await m.look(); assert.equal((await m.h.shown.line(id))!.files[0]!.seen, true); assert.equal((await m.db.filesHere()).length, 0);
}));
test('one to be seen once that never got drawn can be pressed again for a few minutes, and once it’s been drawn it can’t', () => run([MAYA, TOM], async (w, on) => {
  let ahead = 0; const c = await w.pair(MAYA, TOM), m = await on(MAYA, { now: () => Date.now() + ahead }), t = await on(TOM), one = async (words: string) => { await t.h.say(c, { t: words, files: [{ id: words, file: new Blob(['a secret'], { type: 'image/jpeg' }), kind: 'photo', once: true }] }); await until(async () => (await m.words(c)).includes(words)); const id = await m.said(c, words); return [id, (await openOf(m, id)).files![0]!.id] as const; }, seen = async (id: string) => !!(await m.h.shown.line(id))!.files[0]!.seen;
  // InFlite was shut as it came, or it couldn't be drawn
  const [id, f] = await one('Once'); await m.h.openOnce(id, f); await m.look(); assert.deepEqual((await m.db.said(id))!.files[0]!.opened, [MAYA]); assert.equal(await seen(id), false, 'it’s still to be seen'); assert.equal(await (await m.h.openOnce(id, f)).text(), 'a secret'); await m.h.drawnOnce(f); assert.equal(await seen(id), true);
  // the few minutes are from the first press, and there's no more than that
  const [next, g] = await one('Again'); await m.h.openOnce(next, g); const began = (await m.db.get('meta', `once:${g}`))!.v; ahead = 60e3; await m.h.openOnce(next, g); assert.equal((await m.db.get('meta', `once:${g}`))!.v, began); assert.equal(await seen(next), false);
  // another of their devices only knows that it's been opened
  const two = await on(MAYA); assert.equal((await two.h.shown.line(next))!.files[0]!.seen, true); ahead = 6 * 60e3; m.seen.value = false; m.seen.value = true; assert.equal(await seen(next), true);
}));
test('a photo as an address, for as long as it’s looked at', () => run([MAYA, TOM], async (w, on) => {
  const c = await w.pair(MAYA, TOM), m = await on(MAYA); await m.h.say(c, { t: 'Mine', files: [{ id: 'p', file: new Blob(['x'], { type: 'image/jpeg' }), kind: 'photo' }] }); await m.gone(); const id = await m.said(c, 'Mine'), p = m.h.photo(id, (await openOf(m, id)).files![0]!.id); assert.equal(p.url.value, undefined); const leave = p.use(); await until(() => p.url.value?.startsWith('blob:'), 'the address'); leave();
  const none = m.h.photo(id, 'cfl_none'); none.use(); await until(() => none.url.value === null);
}));
test('who’s read it follows them', () => run([MAYA, TOM], async (w, on) => {
  const c = await w.pair(MAYA, TOM), m = await on(MAYA), t = await on(TOM); await m.h.say(c, { t: 'Read this' }); await m.gone(); const id = await m.said(c, 'Read this'); let now = m.h.readBy(id); const off = effect(() => { now = m.h.readBy(id); }); await until(async () => (await t.words(c)).length); await t.look(); await until(() => now.got.length + now.not.length === 1, 'somebody it’s for'); assert.equal(now.read.length, 0);
  await t.h.send.read(c, (await t.db.said(id))!.at); await until(() => now.read[0]?.who.account === TOM, 'it to be read'); off();
}));
test('what’s written is put away once it’s said, and only once it’s been kept', () => run([MAYA, TOM], async (w, on) => {
  const c = await w.pair(MAYA, TOM), m = await on(MAYA, { off: true }); m.online.value = true; await m.look(); m.online.value = false; await m.h.kept.write(c, { t: 'half a though' }); await assert.rejects(m.h.say(c, { t: 'x'.repeat(8001) }), says(/too long/)); assert.equal((await m.h.kept.draft(c))!.t, 'half a though');
  await m.h.say(c, { t: 'half a thought' }); assert.equal((await m.h.kept.draft(c))?.t ?? '', ''); await m.h.kept.write(c, { t: 'and more' }); await m.h.say(c, { t: '', card: { is: 'place', name: 'Quay House' } }); assert.equal((await m.h.kept.draft(c))!.t, 'and more', 'a card sent meanwhile isn’t what was being written'); m.online.value = true; await m.gone();
}));
test('what’s written while the last one’s still being made ready isn’t put away with it', () => run([MAYA, TOM], async (w, on) => {
  const c = await w.pair(MAYA, TOM), m = await on(MAYA), slow = new Blob(['x'.repeat(2e6)], { type: 'application/pdf' }), said = async (draft: string, what: Parameters<Phone['h']['say']>[1], next?: string) => { await m.h.kept.write(c, { t: draft }); const going = m.h.say(c, what); if (next !== undefined) await m.h.kept.write(c, { t: next }); await going; return (await m.h.kept.draft(c))?.t ?? ''; };
  assert.equal(await said('Here', { t: 'Here', files: [{ id: 'f1', file: slow, kind: 'file', name: 'Ferry.pdf' }] }, 'Did it come?'), 'Did it come?'); assert.equal(await said('Hel', { t: 'Hello' }), '', 'the last letters needn’t have been kept yet'); assert.equal(await said('Hello!', { t: 'Hello' }), 'Hello!'); await m.h.kept.write(c, { t: 'Hello!' }); void m.h.kept.write(c, { t: 'Hello' }); await m.h.say(c, { t: 'Hello' }); assert.equal(await m.h.kept.draft(c), null, 'what was still being kept is waited for');
  assert.equal(await said('Ok', { t: 'Ok', files: [{ id: 'f3', file: slow, kind: 'file' }] }, 'Ok so tomorrow at nine'), 'Ok so tomorrow at nine', 'though it begins the same'); assert.equal(await said('', { t: '', files: [{ id: 'f2', file: slow, kind: 'file' }] }), '');
}));
test('ended, blocked, and told about', () => run([MAYA, TOM], async (w, on) => {
  const c = await w.pair(MAYA, TOM), m = await on(MAYA), t = await on(TOM); await t.h.say(c, { t: 'Something unkind' }); await until(async () => (await m.words(c)).length); const id = await m.said(c, 'Something unkind'); let sent: { said: { msg: string; k?: string; t: string }[] } | undefined; m.way.before = (n, ask) => { if (n === 'chat.report') sent = (ask as { body: never }).body; };
  const one = { id, by: TOM, at: Date.now(), t: 'Something unkind' }; await m.h.report(TOM, { why: 'threats' }, [one]); const rows = (await w.DB.prepare('SELECT * FROM reports').all<{ said: string }>()).results, kept = JSON.parse(rows[0]!.said) as { msg: string; checked: boolean }[]; assert.equal(rows.length, 1); assert.deepEqual(kept.map((x) => [x.msg, x.checked]), [[id, true]], 'the key sent with it opens it');
  assert.deepEqual(sent!.said.map((x) => [x.msg, x.t]), [[id, 'Something unkind']]); assert.ok(sent!.said[0]!.k, 'the key to that one');
  // (one that InFlite hasn't got isn't left out without a word: nothing goes until they've unticked it)
  await assert.rejects(m.h.report(TOM, { why: 'threats' }, [one, { id: 'msg_none', by: TOM, at: Date.now(), t: 'Another' }]), says(/^“Another” has gone from InFlite, so it can’t be sent\. Untick it, then send again\.$/)); assert.equal((await w.DB.prepare('SELECT * FROM reports').all()).results.length, 1);
  await m.h.block(TOM, true); assert.deepEqual((await m.h.blocked()).map((x) => x.account), [TOM]); await m.h.block(TOM, false); assert.deepEqual(await m.h.blocked(), []);
}));
test('one that’s taken back after it was ticked goes as it was, and says it couldn’t be checked', () => run([MAYA, TOM], async (w, on) => {
  const c = await w.pair(MAYA, TOM), m = await on(MAYA), t = await on(TOM); await t.h.say(c, { t: 'Something unkind' }); await t.h.say(c, { t: 'And again' }); await until(async () => (await m.words(c)).length === 2); const id = await m.said(c, 'Something unkind'), other = await m.said(c, 'And again'), one = (id: string, t: string) => ({ id, by: TOM, at: Date.now(), t });
  await t.h.send.takeBack(id); await until(async () => !(await m.words(c)).includes('Something unkind')); await m.h.report(TOM, { why: 'threats' }, [one(id, 'Something unkind'), one(other, 'And again')]);
  const [r] = (await w.DB.prepare('SELECT * FROM reports').all<{ said: string }>()).results; assert.deepEqual((JSON.parse(r!.said) as { msg: string; t: string; checked: boolean }[]).map((x) => [x.msg, x.t, x.checked]), [[id, 'Something unkind', false], [other, 'And again', true]]);
}));
test('ending a chat, and what’s here of it', () => run([MAYA, TOM], async (w, on) => {
  const c = await w.pair(MAYA, TOM), m = await on(MAYA); await m.h.say(c, { t: 'Goodbye' }); await m.gone(); assert.equal((await m.h.onDevice()).messages, 1); await m.h.end(c); assert.equal(m.h.shown.chats.value!.find((x) => x.id === c)?.over, 'ended');
}));
test('how they like things', () => run([MAYA, TOM], async (_, on) => { const m = await on(MAYA), two = await on(MAYA); await m.h.setMe({ receipts: false }); assert.equal(m.h.shown.mine.value!.receipts, false); await until(() => two.h.shown.mine.value?.receipts === false, 'the other device'); }));
test('a key that isn’t this person’s own is said, after another look, and one brought across elsewhere isn’t', () => run([MAYA, TOM], async (w, on) => {
  const old = w.keys.get(MAYA)!.slice(); let has = old, looks = 0; const m = await on(MAYA, { keys: () => has, renew: async () => { looks++; has = w.keys.get(MAYA)!; } }); assert.equal(m.h.right.value, true); await w.enter(MAYA, await newKey()); await m.look(); await until(() => looks === 1); await until(() => m.h.right.value); assert.equal(m.h.right.value, true);
  const n = await on(MAYA, { keys: () => old, renew: async () => {} }); await until(() => !n.h.right.value, 'it to be said');
}));
test('found where it was said, and before signing out what can go goes', () => run([MAYA, TOM], async (w, on) => {
  const c = await w.pair(MAYA, TOM), m = await on(MAYA), t = await on(TOM); await m.h.say(c, { t: 'The café by the quay' }); await m.h.flush(); assert.equal((await m.db.all('out')).length, 0); await until(async () => (await t.words(c)).length); const [f] = await t.h.search('cafe'); assert.equal(f!.sub, 'Maya: The café by the quay'); assert.equal(f!.chatId, c); t.online.value = false; assert.equal((await t.h.search('quay')).length, 1, 'with no connection too');
}));
test('what fades isn’t forwarded, whichever of the two it is that fades', () => run([MAYA, TOM, ADA], async (w, on) => {
  const c = await w.pair(MAYA, TOM), to = await w.pair(MAYA, ADA), m = await on(MAYA), t = await on(TOM); await t.h.say(c, { t: 'Before' }); await until(async () => (await m.words(c)).includes('Before')); await m.h.fade(c, 7); await t.look(); await t.h.say(c, { t: 'Between us' }); await until(async () => (await m.words(c)).includes('Between us'));
  for (const x of ['Before', 'Between us']) await assert.rejects(m.h.forward([await m.said(c, x)], [to]), says(/can’t be forwarded/)); await m.h.fade(c, null); await assert.rejects(m.h.forward([await m.said(c, 'Between us')], [to]), says(/can’t be forwarded/), 'it still goes'); await m.h.forward([await m.said(c, 'Before')], [to]); await m.gone(); assert.deepEqual(await m.words(to), ['Before']);
}));
test('only the key whose numbers were shown is agreed to, or checked', () => run([MAYA, TOM], async (w, on) => {
  await w.pair(MAYA, TOM); const m = await on(MAYA), change = async () => { await w.enter(TOM, await newKey()); await m.look(); }; await m.h.safety(TOM); await change(); await assert.rejects(m.h.check(TOM, true), says(/compare the numbers again/)); await m.h.safety(TOM); await change();
  for (const go of [() => m.h.check(TOM, true), () => m.h.trust(TOM)]) await assert.rejects(go(), says(/compare the numbers again/)); assert.deepEqual(m.h.warned.value, [TOM]); await m.h.safety(TOM); await m.h.check(TOM, true); assert.deepEqual(m.h.warned.value, []); assert.ok((await m.h.safety(TOM)).checked); await m.h.check(TOM, false);
}));
test('a group whose answer was no answer is asked for again as it was; and somebody who’s been taken out already is out', () => run([MAYA, TOM, ADA], async (w, on) => {
  await w.pair(MAYA, TOM); await w.pair(MAYA, ADA); const m = await on(MAYA, { deaf: true }); let lose = 'chat.group'; m.way.after = (n) => { if (n === lose) { lose = ''; throw new CallFailed('broken'); } }; await assert.rejects(m.h.group('Riders', [TOM, ADA]), CallFailed); const c = await m.h.group('Riders', [TOM, ADA]); await m.look(); assert.equal(m.h.shown.chats.value!.filter((x) => x.kind === 'group').length, 1);
  lose = 'chat.out'; await assert.rejects(m.h.takeOut(c, ADA), CallFailed); await m.h.takeOut(c, ADA); assert.deepEqual((await m.h.groups.list(c))!.all.map((x) => x.account), [MAYA, TOM]);
}));
test('a mark is there once it’s made, so that another made straight after is made of the first', () => run([MAYA, TOM], async (w, on) => {
  const c = await w.pair(MAYA, TOM), m = await on(MAYA), t = await on(TOM); await m.h.say(c, { t: 'Saturday?' }); await m.gone(); await t.look(); const id = await t.said(c, 'Saturday?'), talk = t.h.shown.talk(c), leave = talk.use(), mine = () => talk.talk.value.lines.find((l) => l.id === id)?.marks.find((x) => x.mine)?.mark; await until(() => talk.talk.value.lines.find((l) => l.id === id)?.body, 'it to be opened');
  await t.h.mark(id, { picks: ['opt_1'] }); assert.deepEqual(mine(), { picks: ['opt_1'] }); await t.h.mark(id, { picks: ['opt_1', 'opt_2'] }); assert.deepEqual(mine(), { picks: ['opt_1', 'opt_2'] }); await t.gone(); assert.deepEqual(mine(), { picks: ['opt_1', 'opt_2'] }); await t.h.mark(id, null); assert.equal(mine(), undefined); leave();
}));
test('an answer made ready before something was done here doesn’t undo it when it comes', () => run([MAYA, TOM], async (w, on) => {
  const c = await w.pair(MAYA, TOM), m = await on(MAYA), t = await on(TOM); await m.h.say(c, { t: 'Saturday?' }); await m.gone(); await t.look(); const id = await t.said(c, 'Saturday?'), { talk, use } = t.h.shown.talk(c), leave = use(), due = (h: number) => Math.ceil(Date.now() / 6e4) * 6e4 + h * 3600e3; await until(() => talk.value.lines.some((l) => l.body), 'the words');
  const mine = () => JSON.stringify(talk.value.lines.find((l) => l.id === id)?.marks.find((x) => x.mine)?.mark.picks), late = () => talk.value.later.map((l) => Math.round((l.due - Date.now()) / 3600e3)).join();
  /** All that's shown from the moment something's done, while an answer that tells of what was `first`, and not of it, is still to come, until all's still. */
  const during = async (first: () => Promise<unknown>, go: () => Promise<unknown>, shows: () => unknown) => {
    await t.gone(); await t.look(); await nap(60); let come = () => {}, asked = false; const answer = new Promise<void>((ok) => { come = ok; }); t.way.after = async (n) => { if (n !== 'chat.sync') return; if (asked) await nap(30); else { asked = true; await answer; } };
    await first(); await until(() => asked, 'it to ask'); await t.gone(); await go(); const seen: unknown[] = [], stop = effect(() => { seen.push(shows()); }); await nap(60); come(); await t.gone(); await t.look(); await nap(60); stop(); return [...new Set(seen)];
  };
  const mark = (...picks: string[]) => () => t.h.mark(id, picks.length ? { picks } : null); assert.deepEqual(await during(mark('opt_1'), mark('opt_1', 'opt_2'), mine), ['["opt_1","opt_2"]']); assert.deepEqual(await during(mark(), mark('opt_1'), mine), ['["opt_1"]']); assert.deepEqual(await during(mark('opt_2'), mark(), mine), [undefined]);
  assert.deepEqual(await during(() => m.h.say(c, { t: 'Or Sunday' }), () => t.h.send.mine(c, { pinned: true }), () => t.h.shown.chats.value![0]!.pinned), [true]);
  await t.h.later(c, { t: 'At last' }, due(2)); await until(() => late() === '2', 'it to wait there'); const l = talk.value.later[0]!.id; assert.deepEqual(await during(() => t.h.send.changeLater(l, { due: due(4) }), () => t.h.send.changeLater(l, { due: due(6) }), late), ['6']); assert.deepEqual(await during(() => t.h.send.changeLater(l, { due: due(4) }), () => t.h.send.dropLater(l), late), ['']);
  assert.deepEqual(await during(() => m.h.send.edit(id, { t: 'Saturday, then?' }), () => t.h.send.hide([id]), () => talk.value.lines.some((x) => x.id === id)), [false]); leave();
}));
test('nor does one that comes after a chat’s been read, or what was to go later has gone now', () => run([MAYA, TOM], async (w, on) => {
  const c = await w.pair(MAYA, TOM), m = await on(MAYA), t = await on(TOM); await m.h.say(c, { t: 'Saturday?' }); await m.gone(); await t.look(); const { talk, use } = t.h.shown.talk(c), leave = use(), s = (await t.db.page(c, { most: 1 }))[0]!; await until(() => talk.value.lines.some((l) => l.body), 'the words'); await t.h.send.read(c, s.at);
  const during = async (first: () => Promise<unknown>, go: () => Promise<unknown>, shows: () => unknown) => {
    await t.gone(); await t.look(); await nap(60); let come = () => {}, asked = false; const answer = new Promise<void>((ok) => { come = ok; }); t.way.after = async (n) => { if (n !== 'chat.sync') return; if (asked) await nap(30); else { asked = true; await answer; } };
    await first(); await until(() => asked, 'it to ask'); await t.gone(); await go(); await nap(20); const seen: unknown[] = [], stop = effect(() => { seen.push(shows()); }); await nap(60); come(); await t.gone(); await t.look(); await nap(60); stop(); t.way.after = undefined; return [...new Set(seen)];
  };
  assert.deepEqual(await during(() => t.h.send.mine(c, { again: true }), () => t.h.send.read(c, s.at), () => t.h.shown.unread.value), [0]);
  await t.h.later(c, { t: 'At last' }, Math.ceil(Date.now() / 6e4) * 6e4 + 72e5); await until(() => talk.value.later[0] && !talk.value.later[0].going, 'it to wait there'); const l = talk.value.later[0]!.id;
  assert.deepEqual(await during(() => t.h.send.changeLater(l, { due: Date.now() + 144e5 }), () => t.h.send.changeLater(l, { due: 'now' }), () => talk.value.later.length), [0]); assert.equal(talk.value.lines.filter((x) => x.id === l).length, 1); leave();
}));
test('a mark that goes as its message is first brought here is there, and not the one before it', () => run([MAYA, TOM], async (w, on) => {
  const c = await w.pair(MAYA, TOM), m = await on(MAYA), t = await on(TOM); await m.h.say(c, { t: 'Saturday?' }); await m.gone(); await t.look(); const id = await t.said(c, 'Saturday?'); await t.h.mark(id, { picks: ['opt_1'] }); await t.gone();
  // (signed out by itself with one still to go, and in again: what's to go is here before any of the chats are)
  t.online.value = false; await t.h.mark(id, { picks: ['opt_2'] }); const left = await t.db.all('out'); assert.equal(left.length, 1); t.stop(); const again = await on(TOM, { off: true }); await again.db.write(left.map((put) => ({ in: 'out', put }))); const marks = async () => Promise.all((await again.db.marksOn([id])).map(async (x) => (await again.h.open.mark(x))?.picks));
  let first = true; again.way.after = async (n) => { if (n === 'chat.mark') { first = false; again.way.before = async (x) => { if (x === 'chat.sync') await nap(80); }; } }; again.online.value = true; await until(() => !first, 'it to go'); await again.gone(); assert.deepEqual(await marks(), [['opt_2']]);
}));
test('two marks made one after the other both count, however fast, and whether or not what’s drawn has the first', () => run([MAYA, TOM], async (w, on) => {
  const c = await w.pair(MAYA, TOM), m = await on(MAYA), t = await on(TOM); await m.h.say(c, { t: 'Saturday?' }); await m.gone(); await t.look(); const id = await t.said(c, 'Saturday?'), toms = async () => { await t.gone(); await m.look(); return (await m.h.shown.line(id))!.marks.find((x) => x.by === TOM)?.mark; };
  await Promise.all([t.h.mark(id, { picks: ['opt_1'] }), t.h.mark(id, { r: '👍' })]); assert.deepEqual(await toms(), { r: '👍', picks: ['opt_1'] });
  // (a tick is one more, or one fewer, than there are: so are two of them at once)
  const tick = (o: string) => t.h.mark(id, ({ picks = [] }) => ({ picks: picks.includes(o) ? picks.filter((x) => x !== o) : [...picks, o] })); await Promise.all([tick('opt_2'), tick('opt_3'), tick('opt_1')]); assert.deepEqual(await toms(), { r: '👍', picks: ['opt_2', 'opt_3'] });
  // with no connection, and while the first is on its way
  t.online.value = false; await Promise.all([t.h.mark(id, { r: undefined }), t.h.mark(id, { say: 'yes' })]); t.online.value = true; assert.deepEqual(await toms(), { say: 'yes', picks: ['opt_2', 'opt_3'] });
  let go = () => {}, off = false; const way = new Promise<void>((ok) => { go = ok; }); t.way.before = (n) => { if (n === 'chat.mark' && !off) { off = true; return way; } }; await t.h.mark(id, { r: '🎉' }); await until(() => off, 'it to set off'); await tick('opt_1'); go(); assert.deepEqual(await toms(), { r: '🎉', say: 'yes', picks: ['opt_2', 'opt_3', 'opt_1'] });
  // on another device, where nothing's been drawn; and none at all is none, till there's another
  const two = await on(TOM); await two.h.mark(id, { say: 'no' }); await two.gone(); await t.look(); assert.deepEqual(await toms(), { r: '🎉', say: 'no', picks: ['opt_2', 'opt_3', 'opt_1'] }); await Promise.all([t.h.mark(id, null), t.h.mark(id, { r: '😂' })]); assert.deepEqual(await toms(), { r: '😂' }); await t.h.mark(id, { r: undefined }); assert.equal(await toms(), undefined);
  // one that InFlite wouldn't take isn't there, so nothing's made of it
  await t.h.mark(id, { say: 'yes' }); await t.gone(); t.online.value = false; await t.h.mark(id, { r: '👍' }); const [o] = await t.db.all('out'); await t.db.write([{ in: 'out', put: { ...o!, trouble: { why: 'no', said: 'No.' } } }]); await t.h.mark(id, { picks: ['opt_1'] }); t.online.value = true; assert.deepEqual(await toms(), { say: 'yes', picks: ['opt_1'] });
}));
test('nor does a late answer undo what a group’s called, how soon its messages go, how they like things, or who’s been asked', () => run([MAYA, TOM, ADA], async (w, on) => {
  const p = await w.pair(MAYA, TOM), m = await on(MAYA), t = await on(TOM), two = await on(TOM), c = await m.h.group('Riders', [TOM]); await t.look(); const chat = () => t.h.shown.chats.value!.find((x) => x.id === c)!;
  /** What's shown, each time it's different, from before something's done until all's still, with an answer on its way that tells of what was `first` and not of it. */
  const during = async (first: () => Promise<unknown>, go: () => Promise<unknown>, shows: () => unknown) => {
    await t.look(); await nap(60); let come = () => {}, asked = false; const answer = new Promise<void>((ok) => { come = ok; }); t.way.after = async (n) => { if (n === 'chat.sync' && !asked) { asked = true; await answer; } };
    const seen: unknown[] = [], stop = effect(() => { const x = shows(); if (!seen.length || seen.at(-1) !== x) seen.push(x); }); await first(); await until(() => asked, 'it to ask'); const done = go(); await nap(60); come(); await done; await t.look(); await nap(60); stop(); t.way.after = undefined; return seen;
  };
  assert.deepEqual(await during(() => m.h.rename(c, 'Sunday'), () => t.h.rename(c, 'Sunday riders'), () => chat().name), ['Riders', 'Sunday', 'Sunday riders']);
  assert.deepEqual(await during(() => m.h.fade(c, 1), () => t.h.fade(c, 7), () => chat().fade), [undefined, 1, 7]);
  assert.deepEqual(await during(() => two.h.setMe({ handle: 'tom_a' }), () => t.h.setMe({ handle: 'tom_b' }), () => t.h.shown.mine.value!.handle), ['tom', 'tom_a', 'tom_b']);
  // (all of it's asked for, by a page that's begun afresh)
  await t.h.ask({ account: ADA }); const { id } = t.h.shown.asks.value[0]!; assert.deepEqual(await during(async () => { await t.db.write([{ in: 'meta', drop: 'seq' }]); void t.look(); }, () => t.h.unask(id), () => t.h.shown.asks.value.length), [1, 0]);
  assert.deepEqual(await during(() => m.h.say(p, { t: 'Goodbye' }), () => t.h.end(p), () => t.h.shown.chats.value!.find((x) => x.id === p)!.over), [undefined, 'ended']);
}));
test('one to be seen once that’s been seen isn’t there to be pressed again when an answer comes late', () => run([MAYA, TOM], async (w, on) => {
  const c = await w.pair(MAYA, TOM), m = await on(MAYA), t = await on(TOM); await m.h.fade(c, 7); await m.h.say(c, { t: 'Once', files: [{ id: 'p', file: new Blob(['a secret'], { type: 'image/jpeg' }), kind: 'photo', once: true }] }); await m.gone(); await t.look(); const id = await t.said(c, 'Once'), s = (await t.db.said(id))!, f = s.files[0]!.id, seen: boolean[] = [];
  // (that it's been read is news of it, and it's opened before that's here)
  let come = () => {}, asked = false; const answer = new Promise<void>((ok) => { come = ok; }); t.way.after = async (n) => { if (n === 'chat.sync' && !asked) { asked = true; await answer; } }; await t.h.send.read(c, s.at); await until(() => asked, 'it to ask'); await t.h.openOnce(id, f); await t.h.drawnOnce(f);
  const off = t.db.heard((w) => { for (const x of w) if (x.in === 'said' && 'put' in x) seen.push(x.put.files[0]!.opened.includes(TOM)); }); come(); await t.gone(); await t.look(); await nap(40); off(); assert.ok(seen.length); assert.ok(!seen.includes(false)); assert.equal((await t.h.shown.line(id))!.files[0]!.seen, true);
}));
test('one to go later that’s locked again isn’t put back to what it was by an answer that comes late, and goes to whoever’s there', () => run([MAYA, TOM, ADA, NAN], async (w, on) => {
  await w.pair(MAYA, TOM); await w.pair(MAYA, ADA); await w.pair(MAYA, NAN); const m = await on(MAYA), t = await on(TOM), a = await on(ADA), n = await on(NAN), c = await m.h.group('Riders', [TOM, ADA]); await m.h.later(c, { t: 'Happy birthday' }, Date.now() + 36e5); await m.gone(); await m.look(); await nap(60);
  const row = async () => (await w.DB.prepare('SELECT version, wraps FROM later').first<{ version: number; wraps: string }>())!, sealed = async () => Object.keys(JSON.parse((await row()).wraps)).sort(), seen: number[] = [], off = m.db.heard((x) => { for (const y of x) if (y.in === 'later' && 'put' in y) seen.push(y.put.version); });
  // (it's busy as Ada's taken out and Nan's put in, so it isn't locked again yet; and then everything's asked for, by a page that's begun afresh)
  m.way.before = (x) => { if (x === 'chat.later.put') throw new CallFailed('busy'); }; await m.h.takeOut(c, ADA); await m.h.add(c, [NAN]); await m.look(); await nap(60); assert.equal((await row()).version, 1);
  let come = () => {}, asked = false; const answer = new Promise<void>((ok) => { come = ok; }); m.way.after = async (x) => { if (x === 'chat.sync' && !asked) { asked = true; await answer; } }; await m.db.write([{ in: 'meta', drop: 'seq' }]); const look = m.look(); await until(() => asked, 'it to ask');
  m.way.before = undefined; m.h.send.told(); await nap(80); come(); await look; await until(async () => (await row()).version === 2 && (await m.db.all('later'))[0]?.version === 2, 'it to be locked again'); await m.look(); await nap(60); off(); assert.ok(!seen.slice(seen.indexOf(2)).includes(1), `put back: ${seen}`); assert.deepEqual(await sealed(), [MAYA, NAN, TOM]);
  // and when somebody goes while it waits to be locked for them, it's locked for whoever's left; and only they have it
  asked = false; const again = new Promise<void>((ok) => { come = ok; }); m.way.after = async (x) => { if (x === 'chat.sync' && !asked) { asked = true; await again; } }; await t.h.leave(c); await until(() => asked, 'it to ask'); m.h.send.told(); await nap(40); come(); await until(async () => (await sealed()).join() === [MAYA, NAN].join(), 'it to be locked for those who are left');
  await due(w.env, Date.now() + 37e5); for (const x of [m, t, a, n]) await x.look(); const has = await Promise.all([m, t, a, n].map(async (x) => (await x.words(c)).includes('Happy birthday'))); assert.deepEqual(has, [true, false, false, true]);
}));
test('one to go later that’s changed just as it’s being locked again is changed', () => run([MAYA, TOM, ADA], async (w, on) => {
  await w.pair(MAYA, TOM); await w.pair(MAYA, ADA); const m = await on(MAYA), c = await m.h.group('Riders', [TOM]); await m.h.later(c, { t: 'Happy birthday' }, Date.now() + 36e5); await m.gone(); await m.look(); const { id } = (await m.db.all('later'))[0]!;
  for (const when of ['before', 'after'] as const) {
    let on_ = () => {}, held = false; const slow = new Promise<void>((ok) => { on_ = ok; }); m.way[when] = async (x) => { if (x === 'chat.later.put' && !held) { held = true; await slow; } }; if (when === 'before') await m.h.add(c, [ADA]); else await m.h.takeOut(c, ADA); await until(() => held, 'it to be locked again');
    await m.h.send.changeLater(id, { what: { t: `Happy birthday, Tom, ${when}` } }); await nap(60); on_(); await until(async () => { const [o] = await m.db.all('out'); assert.equal(o?.trouble, undefined); return !o; }, 'it to go'); m.way[when] = undefined; const [l] = await m.db.all('later'); assert.equal((await m.h.open.later(l!))!.t, `Happy birthday, Tom, ${when}`); await m.look(); await nap(40);
  }
}));
test('nor is it stopped as if another device had changed it when it’s locked again just before the change is kept, or when somebody comes as it waits', () => run([MAYA, TOM, ADA, NAN], async (w, on) => {
  for (const a of [TOM, ADA, NAN]) await w.pair(MAYA, a); const m = await on(MAYA), c = await m.h.group('Riders', [TOM]); await m.h.later(c, { t: 'Happy birthday' }, Date.now() + 36e5); await m.gone(); await m.look(); const { id } = (await m.db.all('later'))[0]!, version = async () => (await m.db.all('later'))[0]!.version;
  const is = async (t: string) => { await until(async () => { const [o] = await m.db.all('out'); assert.equal(o?.trouble, undefined); return !o; }, 'it to go'); assert.equal((await m.h.open.later((await m.db.all('later'))[0]!))!.t, t); };
  // (it's looked at to be changed, and by the time what's changed is made ready it's been locked again)
  let come = () => {}, held = false; const answer = new Promise<void>((ok) => { come = ok; }); m.way.after = async (x) => { if (x === 'chat.later.put' && !held) { held = true; await answer; } }; await m.h.add(c, [ADA]); await until(() => held, 'it to be locked again');
  const { get } = m.db, was = await version(); let once = false; m.db.get = (async (t: never, k: never) => { const x = await get(t, k); if (t === 'later' && !once) { once = true; come(); await until(async () => (await get('later', id))!.version > was, 'its answer'); } return x; }) as typeof get;
  await m.h.send.changeLater(id, { what: { t: 'Happy birthday, Tom' } }); m.db.get = get; m.way.after = undefined; await is('Happy birthday, Tom');
  // (the change waits for one that's locking it again, and Nan's put in from elsewhere before it goes)
  await m.look(); await nap(40); const two = await on(MAYA); two.way.before = (x) => { if (x === 'chat.later.put') throw new CallFailed('busy'); }; let go = () => {}, n = 0; const slow = new Promise<void>((ok) => { go = ok; });
  m.way.after = async (x) => { if (x === 'chat.later.put' && !n++) { await slow; await two.h.add(c, [NAN]); } }; await m.h.takeOut(c, ADA); await until(() => n, 'it to be locked again'); await m.h.send.changeLater(id, { what: { t: 'Happy birthday, both' } }); await nap(60); go(); await is('Happy birthday, both');
}));
test('one to go later that waits to be locked for somebody’s new key isn’t locked for that one when they’ve another by then', () => run([MAYA, TOM], async (w, on) => {
  const c = await w.pair(MAYA, TOM), m = await on(MAYA); await m.h.later(c, { t: 'Happy birthday' }, Date.now() + 36e5); await m.gone(); await w.enter(TOM, await newKey()); await m.look(); assert.equal((await m.db.all('later'))[0]!.stuck, 'keys');
  // (what's new is on its way, with his next key in it, as she says yes to this one)
  let come = () => {}, asked = false; const answer = new Promise<void>((ok) => { come = ok; }), old = w.mine(TOM).key; m.way.after = async (x) => { if (x === 'chat.sync' && !asked) { asked = true; await answer; } }; await w.enter(TOM, await newKey()); await until(() => asked, 'it to ask');
  await m.h.trust(TOM); assert.notEqual(old, w.mine(TOM).key); await m.h.later(c, { t: 'And cake' }, Date.now() + 36e5); await nap(80); come(); await m.look(); await until(async () => (await m.db.all('out'))[0]?.trouble, 'the new one to be stopped'); await nap(80); assert.deepEqual([(await m.db.all('later')).map((l) => l.stuck), (await m.db.all('out')).map((o) => o.trouble?.why)], [['keys'], ['key']], 'they wait to be asked about');
  await m.h.trust(TOM); await m.gone(); await until(async () => { const all = await m.db.all('later'); return all.length === 2 && all.every((l) => !l.stuck); }, 'them to be locked'); await due(w.env, Date.now() + 37e5); const t = await on(TOM); assert.deepEqual((await t.words(c)).sort(), ['And cake', 'Happy birthday']);
}));
test('two tabs, and two marks at once: both count', () => run([MAYA, TOM], async (w, on) => {
  const c = await w.pair(MAYA, TOM), m = await on(MAYA), a = await on(TOM), b = await phone(w, TOM, { disk: a.disk }); try { await m.h.say(c, { t: 'Saturday?' }); await m.gone(); await a.look(); const id = await a.said(c, 'Saturday?');
    await Promise.all([a.h.mark(id, { r: '👍' }), b.h.mark(id, { say: 'yes' }), a.h.mark(id, { picks: ['opt_1'] })]); await a.gone(); await m.look(); assert.deepEqual((await m.h.shown.line(id))!.marks.find((x) => x.by === TOM)?.mark, { r: '👍', say: 'yes', picks: ['opt_1'] }); } finally { b.stop(); }
}));
test('what’s being written stops being an answer to one that’s hidden, and nothing else of it goes', () => run([MAYA, TOM], async (w, on) => {
  const c = await w.pair(MAYA, TOM), m = await on(MAYA), t = await on(TOM); for (const x of ['Far?', 'Steep?']) await t.h.say(c, { t: x }); await t.gone(); await m.look(); const [far, steep] = (await m.db.page(c, { most: 2 })).map((s) => s.id);
  const talk = m.h.shown.talk(c), stop = talk.use(); await m.h.kept.write(c, { t: 'A bit', re: far! }); m.h.shown.redraft(c); await until(() => talk.talk.value.draft.re === far); await m.h.hide([steep!]); assert.deepEqual(await m.h.kept.draft(c), { t: 'A bit', re: far }, 'it answers the other one');
  await m.h.hide([far!]); assert.deepEqual(await m.h.kept.draft(c), { t: 'A bit' }); await until(() => talk.talk.value.draft.t === 'A bit' && !talk.talk.value.draft.re, 'the box to know'); stop();
}));
