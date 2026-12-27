// What's done here is on the device before anything slow, says so when it can't be, and waits for the person whose it is.
import test from 'node:test'; import assert from 'node:assert/strict'; import type { ItemOf } from '@inflite/contract'; import { effect } from '@preact/signals';
import { SHAPE, memoryDb, reshaped, type Db, type Write } from '../src/db.ts'; import { CallFailed } from '../src/call.ts'; import type { Op } from '../src/queue.ts'; import { browser, core, person, rest, until } from './core.ts';
const post = { type: 'task' as const, title: 'Post the parcel', data: {} }, note = (body: string) => ({ type: 'document' as const, title: 'Packing', data: { kind: 'note' as const, body } });
async function signed(server = core(), db: Db = memoryDb(), o: Parameters<ReturnType<typeof browser>['tab']>[0] = {}) { const b = browser(server, db), t = b.tab(o); await t.signedIn(person()); return { server, b, t, db }; }
const queued = async (db: Db) => (await db.all<Op>('queue')).map(([, o]) => o);
/** Until `free` is called, nobody gets past it. */
const gate = () => { let free = () => {}; const held = new Promise<void>((r) => { free = r; }); return { held, free }; };

test('a change is written at once, whoever has the queue and however slow it is to read', async () => {
  const { server, t, db } = await signed(), { all } = db, g = gate(); server.net = 'down'; await rest(); db.all = async (x) => { if (x === 'queue') await g.held; return all(x); };
  const c = t.items.make(post), k = t.items.change(c.id, { title: 'Post both parcels' }); await c.kept; await k.kept; assert.equal(t.unwritten.value, 0);
  // the page goes now, with neither of them put away tidily
  const again = browser(server, { ...db, all }).tab(); await again.start(); assert.equal(again.item(c.id).item.value?.title, 'Post both parcels'); server.net = 'up'; await again.flush(); assert.equal(server.items.get(c.id)?.title, 'Post both parcels'); assert.equal(again.waiting.value, 0); g.free();
});
test('until it’s written it’s counted as unwritten, and not a moment longer', async () => {
  const { server, t, db } = await signed(), { write } = db, g = gate(); server.net = 'down'; await rest(); assert.equal(t.unwritten.value, 0); db.write = async (w, c) => { await g.held; return write(w, c); };
  const c = t.items.make(post); assert.equal(t.unwritten.value, 1); g.free(); await c.kept; assert.equal(t.unwritten.value, 0); assert.equal((await queued(db)).length, 1); server.net = 'up'; await t.flush();
});
test('one that can’t be written says so, and isn’t shown as made', async () => {
  const { server, t, db } = await signed(), { write } = db; server.net = 'down'; db.write = async () => { throw new DOMException('full', 'QuotaExceededError'); }; const c = t.items.make(post); await assert.rejects(c.kept); await assert.rejects(c.saved); await rest(); db.write = write;
  assert.match(t.said.join(), /couldn’t be kept on this device/); assert.equal(t.waiting.value, 0); assert.equal(t.unwritten.value, 0); assert.equal(t.item(c.id).item.value, null);
});
test('the clock put back between making something and changing it: they still go in order', async () => {
  const server = core(), db = memoryDb(), { t } = await signed(server, db, { now: () => 2e12 }); server.net = 'down'; const c = t.items.make(post); await c.kept; await rest();
  const again = browser(server, db).tab({ now: () => 2e12 - 36e5 }); await again.start(); const k = again.items.change(c.id, { title: 'b' }); await k.kept; const [first, ...more] = await queued(db); assert.equal(first!.did, 'make'); assert.ok(more.length < 2); await rest(); server.net = 'up'; await again.flush(); assert.equal(server.items.get(c.id)?.title, 'b'); assert.equal(again.problems.value.length, 0);
});
test('what’s waiting is never counted twice, and what’s shown never goes back a step', async () => {
  const { server, t } = await signed(); server.net = 'down'; const counts: number[] = [], names: string[] = [], c = t.items.make({ ...post, title: '' }); let made = 1; const stop = effect(() => { counts.push(t.waiting.value - made); }), off = effect(() => { names.push(t.item(c.id).item.value?.title ?? ''); });
  for (const title of ['P', 'Po', 'Pos', 'Post']) { made++; t.items.change(c.id, { title }); } await rest(40); assert.ok(Math.max(...counts) <= 0, counts.join()); assert.deepEqual(names.filter((x, i) => x !== names[i - 1]), ['', 'P', 'Po', 'Pos', 'Post']); assert.equal(t.waiting.value, 1); stop(); off(); server.net = 'up'; await t.flush();
});
test('a change to what it is already isn’t sent, so undoing it takes back nothing else', async () => {
  const { server, t } = await signed(), i = (await t.items.make(post).saved).id; await t.items.change(i, { title: 'Post both' }).saved; server.log.length = 0; const c = t.items.change(i, { title: 'Post both' }); await c.saved; assert.equal(server.log.length, 0); await c.undo(); await t.flush(); assert.equal(server.items.get(i)?.title, 'Post both');
});
test('when this device is full, what’s waiting goes by itself once there’s room, and once', async () => {
  const server = core(), db = memoryDb(), { write } = db; let full = false; db.write = async (w: Write[], c) => { if (full && w.some((x) => x.put !== undefined)) throw new DOMException('full', 'QuotaExceededError'); return write(w, c); };
  const { t } = await signed(server, db); server.net = 'down'; await t.items.make(post).kept; await rest(); full = true; server.net = 'up'; await t.flush(); await rest(); assert.equal(t.waiting.value, 1); assert.equal(server.items.size, 0);
  assert.equal(t.said.filter((x) => /full/.test(x)).length, 1, 'it’s said, and only once'); full = false; await until(() => !t.waiting.value); assert.equal(server.log.length, 1); assert.equal(server.items.size, 1);
});

test('what signing out would lose counts what’s waiting for an answer, mail and drafts too', async () => {
  const { server, t } = await signed(); assert.equal(await t.unsent(), 0); server.refuse = (n) => n === 'items.make' ? new CallFailed('not_allowed', 'You can look at this space, but not change it.') : undefined;
  t.items.make(note('<p>Two hours</p>')); await until(() => t.problems.value.length); assert.equal(t.waiting.value, 0); assert.equal(await t.unsent(), 1);
  await t.kept.set('mail.post', [{ key: 'a', do: 'send' }, { key: 'b', do: 'draft' }]); await t.kept.set('draft:doc_x', { now: { body: 'x' } }); await t.kept.set('mail.keys', false); assert.equal(await t.unsent(), 4); await t.kept.set('route.draft', { at: 1 }); assert.equal(await t.unsent(), 5, 'a route being planned is one'); await t.kept.set('draft:pacing', { rac_a: {} }); assert.equal(await t.unsent(), 6); assert.deepEqual((await t.half()).sort(), ['draft:doc_x', 'route.draft'], 'nothing sends those two: they’re only half written'); await t.kept.set('draft:pacing', undefined); await t.kept.set('route.draft', undefined);
});
test('a sign-in ended elsewhere: unsent mail and drafts wait for the same person, and are never anyone else’s', async () => {
  const server = core(), db = memoryDb(), { t } = await signed(server, db), mail = [{ key: 'k', at: 1, do: 'send', draft: { id: 'msg_1', text: 'All of my words' } }], draft = { was: {}, now: { body: 'x' } };
  const away = async (s: typeof t) => { await s.kept.set('mail.post', mail); await s.kept.set('draft:doc_x', draft); await s.kept.set('device', { secret: 1 }); server.who = null; await s.check(); assert.equal(s.me.value, null); assert.deepEqual((await db.all('keys')).length, 2, 'and nothing that opens anything'); };
  await away(t); assert.equal(await t.kept.get('mail.post'), undefined, 'and nobody reads them while nobody’s in'); server.who = person(); const back = browser(server, db).tab(); assert.equal(await back.start(), null); await back.signedIn(person()); assert.deepEqual([await back.kept.get('mail.post'), await back.kept.get('draft:doc_x'), await back.kept.get('device')], [mail, draft, undefined]);
  await away(back); const tom = browser(server, db).tab(); server.who = person('acc_tom', 'Tom'); await tom.signedIn(server.who); assert.deepEqual([await tom.kept.get('mail.post'), await tom.kept.get('draft:doc_x'), await tom.unsent(), (await db.all('keys')).map(([k]) => k)], [undefined, undefined, 0, ['acc_ada draft:doc_x', 'acc_ada mail.post']]);
});
test('something written by one person as another signs in, in another tab, isn’t theirs', async () => {
  const server = core(), db = memoryDb(), { t } = await signed(server, db); server.net = 'down'; await t.items.make(post).kept; await t.kept.set('draft:doc_x', 1); await rest(); const late = await db.all('queue'), keys = await db.all('keys');
  const tom = browser(server, db).tab(); server.who = person('acc_tom', 'Tom'); await tom.signedIn(server.who); await db.write([...late.map(([key, put]): Write => ({ in: 'queue', key, put })), ...keys.map(([key, put]): Write => ({ in: 'keys', key, put }))]);
  server.net = 'up'; await tom.flush(); assert.equal(server.items.size, 0); tom.heard({ t: 'changed', kind: 'items', space: 'me' }); await tom.catchUp(); assert.equal(tom.waiting.value, 0); assert.equal(await tom.unsent(), 0); assert.equal(await tom.kept.get('draft:doc_x'), undefined);
});
test('“keep both” keeps what was typed after the first change had gone, and shows it when it asks', async () => {
  const { server, t, db } = await signed(), i = (await t.items.make(note('<p>One</p>')).saved).id; await rest(); server.there(i, { data: { body: '<p>Theirs</p>' } }); const g = gate(); server.hold = g.held;
  t.items.change(i, { data: { body: '<p>Mine first</p>' } }); await until(async () => (await queued(db)).some((o) => o.sent)); await t.items.change(i, { title: 'Bags', data: { body: '<p>Mine first and a paragraph more</p>' } }).kept; server.hold = null; g.free(); await until(() => t.problems.value.length); await rest();
  const p = t.problems.value[0]!, body = (x: unknown) => (x as ItemOf<'document'>).data.body; assert.equal(body(p.mine), '<p>Mine first and a paragraph more</p>'); assert.equal(p.clashes[0]!.mine, '<p>Mine first and a paragraph more</p>');
  await p.answer('both'); await until(() => !t.waiting.value && !t.problems.value.length); assert.deepEqual([...server.items.values()].map((x) => [x.title, body(x)]).sort(), [['Bags (from this device)', '<p>Mine first and a paragraph more</p>'], ['Bags', '<p>Theirs</p>']]);
});
test('a copy of a sealed note is locked for its new place first, and nothing goes until it is', async () => {
  let shut = true; const { server, t } = await signed(core(), memoryDb(), { reseal: async (words, from, to) => { if (shut) throw new CallFailed('cannot', 'Your account key isn’t open.'); return `${words} moved from ${from} to ${to}`; } });
  const i = (await t.items.make({ type: 'document', title: '', sealed: true, data: { kind: 'note', sealed: 'one' } }).saved).id; await rest(); server.net = 'down'; await t.items.change(i, { data: { sealed: 'mine' } }).kept; await rest(); server.there(i, { data: { sealed: 'theirs' } }); server.net = 'up'; await t.flush();
  await assert.rejects(t.problems.value[0]!.answer('both'), /isn’t open/); assert.equal(t.problems.value.length, 1); shut = false; await t.problems.value[0]!.answer('both'); await until(() => !t.waiting.value && server.items.size === 2);
  const copy = [...server.items.values()].find((x) => x.id !== i) as unknown as ItemOf<'document'>; assert.equal(copy.data.sealed, `mine moved from ${i} to ${copy.id}`);
});

test('what an older version kept is carried into this one’s shape, unsent changes and all', async () => {
  // (as the first shape had it: nothing said whose it was)
  const op = { n: '000001797000000.abcdef', id: 'tsk_00000000000000000001', did: 'make', at: 1, from: { ...post, id: 'tsk_00000000000000000001', links: [], sealed: false, space: 'me', owner: 'acc_ada', source: 'inflite', version: 1, created: '2026-12-01T09:00:00.000Z', updated: '2026-12-01T09:00:00.000Z' }, merged: 1, tries: 0, state: 'waiting' };
  const db = memoryDb(), was = { account: 'acc_ada', queue: [[op.n, op]] as [string, object][], keys: [['mail.post', [{ key: 'k' }]], ['device', 1]] as [string, unknown][] }; await db.write([{ in: 'meta', key: 'account', put: 'acc_ada' }, ...was.queue.map(([key, put]): Write => ({ in: 'queue', key, put })), ...was.keys.map(([key, put]): Write => ({ in: 'keys', key, put }))]);
  const w = reshaped(1, was); await db.write(w); assert.ok(SHAPE >= 2); const server = core(), t = browser(server, db).tab(); await t.signedIn(person()); assert.deepEqual([await t.kept.get('mail.post'), await t.kept.get('device'), (await db.all('keys')).length], [[{ key: 'k' }], 1, 2]); await t.flush(); assert.equal(server.items.get(op.id)?.title, 'Post the parcel');
  assert.deepEqual(reshaped(SHAPE, was), [], 'nothing to do for what’s in this shape already');
});
/** Changed here with no connection, then sent; and stopped just as it has left the queue, before anyone's been told what it came to. `t` is where it was changed, `s` where it's sent from.
 *  `old`: that one is an earlier release, which writes down nothing about it. `deaf`: neither hears the other from then on. */
async function leaving(o: { two?: boolean; made?: boolean; old?: boolean; deaf?: boolean; removed?: boolean } = {}) {
  const server = core(), base = memoryDb(), g = gate(), said: string[] = [], waits: (() => void)[] = []; let armed = false, shut = false, passed = false;
  const db: Db = { ...base, write: async (w, c) => { await base.write(o.old ? w.filter((x) => x.key !== 'came') : w, c); if (armed && w.some((x) => x.in === 'items')) { armed = false; shut = true; } }, all: async (x) => { if (shut && x === 'queue') { shut = false; await g.held; } return base.all(x); } };
  // (the two seconds an undo waits for word are over when `pass` says so, and no sooner)
  const more = { say: (x: string) => { said.push(x); }, later: (go: () => void, ms: number) => { if (ms === 2000 && !passed) waits.push(go); else setTimeout(go, Math.min(ms, 5)); } }, pass = () => { passed = true; for (const go of waits.splice(0)) go(); };
  const b = browser(server, db), t = b.tab(more), s = o.two ? b.tab(more) : t; for (const x of new Set([t, s])) await x.signedIn(person());
  let id: string; if (o.made) { server.net = 'down'; id = t.items.make(post).id; } else { id = (await t.items.make(post).saved).id; await rest(); server.net = 'down'; if (!o.removed) await t.items.change(id, { data: { due: '2026-12-24' } }).kept; }
  const c = o.removed ? t.items.remove(id) : t.items.change(id, { title: 'Post both' }), one = async () => { const [x, ...more] = await queued(base); return !!x && !more.length && !x.loose && x.merged === (o.removed ? 1 : 2); }; await c.kept; await until(one); await rest();
  b.quiet = !!o.deaf; server.net = 'up'; armed = true; void s.flush(); await until(async () => !(await queued(base)).length);
  /** everything's sent, from whichever tab or a new one */ const end = async (x = t) => { pass(); await until(async () => { await x.flush(); return !(await queued(base)).length; }); await rest(); };
  return { server, base, b, t, id, c, said, free: g.free, waits, pass, end, more, is: () => { const i = server.items.get(id); return i && [i.title, (i.data as { due?: string }).due]; } };
}
for (const two of [false, true]) for (const made of [true, false]) {
  const how = `${made ? 'made and changed' : 'changed twice'}, and sent from ${two ? 'another tab' : 'here'}`, was = ['Post the parcel', made ? undefined : '2026-12-24'];
  test(`undo as it’s being sent takes back that change alone: ${how}`, async () => {
    const w = await leaving({ two, made }), u = w.c.undo(); await until(async () => (await queued(w.base)).length); w.free(); await u; await w.end(); assert.deepEqual(w.is(), was); assert.equal(w.t.item(w.id).item.value?.title, 'Post the parcel'); assert.deepEqual(w.said, []);
  });
  test(`and when this closes before anything’s said, whoever opens it next does it: ${how}`, async () => {
    const w = await leaving({ two, made }); void w.c.undo().catch(() => {}); await until(async () => (await queued(w.base)).length); const next = browser(w.server, w.base).tab(w.more); await next.start(); await w.end(next); assert.deepEqual(w.is(), was); assert.equal(next.item(w.id).item.value?.title, 'Post the parcel'); assert.deepEqual(w.said, []); w.free();
  });
}
test('sent from a tab with an earlier release: undo waits for its word, and takes back that change alone', async () => {
  for (const made of [true, false]) { const w = await leaving({ two: true, made, old: true }), u = w.c.undo(); await until(() => w.waits.length); w.free(); await u; await w.end(); assert.deepEqual(w.is(), ['Post the parcel', made ? undefined : '2026-12-24']); assert.deepEqual(w.said, []); }
});
test('and when its word never comes: everything stays as it was sent, here too, and it’s said', async () => {
  for (const made of [true, false]) { const w = await leaving({ two: true, made, old: true, deaf: true }), u = w.c.undo(); w.free(); await until(() => w.waits.length); w.pass(); await assert.rejects(u, { message: '“Post both” couldn’t be put back. Look in its history, or in the Bin.' }); await w.end(); assert.deepEqual(w.is(), ['Post both', made ? undefined : '2026-12-24']); assert.equal(w.t.item(w.id).item.value?.title, 'Post both'); assert.equal(w.server.log.at(-1)!.name, made ? 'items.make' : 'items.change'); }
});
test('an undo that an earlier release left in the queue never takes back more than was asked', async () => {
  for (const [merged, title, words] of [[1, 'Post the parcel', 0], [2, 'Post both', 1], [0, 'Post both', 1]] as const) {
    const server = core(), db = memoryDb(), said: string[] = [], { t } = await signed(server, db), { id } = await t.items.make(post).saved, { journal, item } = await t.items.change(id, { title: 'Post both' }).saved, from = { ...item!, title: 'Post the parcel' }; await rest();
    await db.write([{ in: 'meta', key: 'came', put: merged ? [{ n: '000001797000000.abcdef', merged, version: item!.version, journal }] : [] }, { in: 'queue', key: '000009797000000.abcdef', put: { n: '000009797000000.abcdef', id, did: 'undo', at: 1, by: 'acc_ada', of: '000001797000000.abcdef', to: from, merged: 1, tries: 0, state: 'waiting' } }]);
    const next = browser(server, db).tab({ say: (x) => { said.push(x); } }); await next.start(); await next.flush(); await until(() => !next.waiting.value); assert.equal(server.items.get(id)?.title, title); assert.equal(next.item(id).item.value?.title, title); assert.equal(said.length, words);
  }
});
test('something removed as it’s being sent comes back, from another tab too, and with its answer lost', async () => {
  for (const two of [false, true]) for (const lost of [false, true]) { const w = await leaving({ two, removed: true }), u = w.c.undo(); await until(async () => (await queued(w.base)).length); if (lost) w.server.net = 'lost'; w.free(); await u; await rest(); w.server.net = 'up'; await w.end(); assert.deepEqual(w.is(), ['Post the parcel', undefined], `${two} ${lost}`); assert.equal(w.t.item(w.id).item.value?.title, 'Post the parcel'); assert.deepEqual(w.said, []); }
});
test('undo whose own answer is lost, with this closed since, is done once; and pressed twice it’s one undo', async () => {
  const w = await leaving({ made: true }); w.server.net = 'lost'; void w.c.undo().catch(() => {}); void w.c.undo().catch(() => {}); await until(async () => (await queued(w.base)).length === 1); w.free(); await until(async () => (await queued(w.base)).some((o) => o.sent)); await until(() => w.server.items.get(w.id)?.title === 'Post the parcel');
  const next = browser(w.server, w.base).tab(w.more); await next.start(); w.server.net = 'up'; await w.end(next); assert.deepEqual(w.is(), ['Post the parcel', undefined]); assert.equal(w.server.log.length, 2); assert.deepEqual(w.said, []);
});
test('two tabs, a line that comes and goes, and a slow disk: everything ends as it was last left, and nobody’s asked anything', async () => {
  for (let round = 1; round <= 12; round++) {
    let seed = round * 7919, n = 0; const rnd = () => (seed = seed * 48271 % 2147483647) / 2147483647, pick = <T>(a: T[]) => a[Math.floor(rnd() * a.length)]!, slow = () => rnd() < .3 ? rest(rnd() * 3) : undefined, server = core(), base = memoryDb(), want = new Map<string, string | null>();
    const db: Db = { ...base, get: async (t, k) => { await slow(); return base.get(t, k); }, all: async (t) => { await slow(); return base.all(t); }, write: async (w, c) => { const done = base.write(w, c); await slow(); return done; } }, b = browser(server, db), tabs = [b.tab(), b.tab()]; for (const t of tabs) await t.signedIn(person());
    for (let i = 0; i < 25; i++) {
      const t = pick(tabs), r = rnd(), there = [...want].flatMap(([k, v]) => v === null ? [] : [k]), title = `Number ${++n}`; if (r > .85) { server.net = pick(['up', 'down', 'lost']); continue; }
      if (r < .25 || !there.length) { const { id } = t.items.make({ ...post, title }); want.set(id, title); if (rnd() < .5) { t.items.change(id, { title: `${title} again` }); want.set(id, `${title} again`); } continue; }
      const id = pick(there); await until(() => t.item(id).item.value?.title === want.get(id)); if (r < .3) { t.items.remove(id); want.set(id, null); continue; }
      const c = t.items.change(id, { title }); if (r < .7) want.set(id, title); else { if (rnd() < .5) await rest(rnd() * 8); await c.undo(); }
    }
    server.net = 'up'; await until(async () => { await tabs[0]!.flush(); return !(await base.all('queue')).length; }); await until(() => tabs.every((t) => !t.unwritten.value && !t.waiting.value)); await rest(); assert.deepEqual([...want.keys()].map((id) => server.items.get(id)?.title ?? null), [...want.values()], `round ${round}`); for (const t of tabs) assert.deepEqual([t.unwritten.value, t.waiting.value, t.problems.value.length], [0, 0, 0], `round ${round}`);
  }
});

test('the Bin’s kept answer isn’t let go when something’s removed elsewhere, and is when its space is left', async () => {
  const { server, t, db } = await signed(), { id } = await t.items.make(note('<p>One</p>')).saved; const row = { id, type: 'document', title: 'Packing', space: 'me', source: 'inflite', updated: '', removed: '', goes: '', inside: 0, mine: true }, answers = async () => (await db.all('answers')).map(([k]) => k).filter((k) => k.startsWith('bin.list'));
  await db.write([{ in: 'answers', key: 'bin.list {"query":{}}', put: { name: 'bin.list', ask: { query: {} }, raw: { items: [row], next: null, kinds: [] }, at: 1 } }, { in: 'answers', key: 'bin.list {"query":{"q":"x"}}', put: { name: 'bin.list', ask: { query: { q: 'x' } }, raw: { items: [{ ...row, id: 'itm_2', space: 'spc_club' }], next: null, kinds: [] }, at: 1 } }]); await rest();
  const before = t.stirred.value; server.thereGone(id); await t.pull(); assert.ok(t.stirred.value > before); assert.equal((await answers()).length, 2);
});
test('whoever signs out, or whose sign-in ran out, is named once it’s wiped, in the tab that did it', async () => {
  const server = core(), outs: unknown[][] = [], { b, t } = await signed(server, memoryDb(), { out: (...a) => { outs.push(['one', ...a]); } }), two = b.tab({ out: (...a) => { outs.push(['two', ...a]); } }); await two.start(); assert.equal(await t.same(), true);
  server.who = null; await t.check(); await rest(); assert.deepEqual(outs, [['one', 'acc_ada', 'ended'], ['two']]); assert.equal(await t.same(), false); outs.length = 0; server.who = person(); await t.signedIn(person()); await rest(); await t.signedOut(); await rest(); assert.deepEqual(outs, [['one', 'acc_ada', 'on purpose'], ['two']]);
});
