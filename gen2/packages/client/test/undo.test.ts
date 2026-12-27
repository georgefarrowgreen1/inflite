// An undo takes back one change of this person's own: never anyone else's words, and never without saying so when it can't. And what's shown and kept is never older than what this device has had.
import test from 'node:test'; import assert from 'node:assert/strict'; import type { Item } from '@inflite/contract';
import { memoryDb, type Db } from '../src/db.ts'; import type { Op } from '../src/queue.ts'; import type { TabNote } from '../src/store.ts'; import { ada, day, maya, shared, world } from './both.ts'; import { browser, core, person, rest, until } from './core.ts';
const post = { type: 'task' as const, title: 'Post the parcel', data: {} }, note = (body = '<p>Milk</p>') => ({ type: 'document' as const, title: 'Shopping', space: 'spc_home', data: { kind: 'note' as const, body } });
async function home() { const w = world(); await shared(w.env, 'spc_home', 'Home', [[ada, 'owner'], [maya, 'edit']]); const a = await w.device(ada), m = await w.device(maya); return { w, a, m, is: async (id: string) => { const i = await w.get(ada, id); return [i.title, i.data.body]; } }; }
type Home = Awaited<ReturnType<typeof home>>;
const all = async (t: Home['a']) => { t.net.up = true; await until(async () => { await t.flush(); return !t.waiting.value; }, 8000); await rest(); };
/** Maya's change, made with what's there now in front of her. */
const hers = async (m: Home['m'], id: string, p: Parameters<Home['m']['items']['change']>[1]) => { await m.pull(); m.item(id); await until(() => m.item(id).item.value); await m.items.change(id, p).saved; };
const undone = (c: { undo(): Promise<void> }) => c.undo().then(() => '', (e: Error) => e.message);

test('undoing a making never removes what someone else has written in it, with a change of one’s own still to go', async () => {
  const { a, m, is } = await home(); a.net.up = false; const c = a.items.make(note()); a.items.change(c.id, { title: 'List' }); await rest(); await all(a); a.net.up = false; await a.items.change(c.id, { title: 'List 2' }).kept; await rest();
  await hers(m, c.id, { data: { body: '<p>Maya’s hours of writing</p>' } }); const e = await undone(c); await all(a); assert.deepEqual(await is(c.id), ['List 2', '<p>Maya’s hours of writing</p>']); assert.match(e + a.said.join(), /changed since/);
});
test('undoing one of two that went as one, their answer lost, leaves what someone else has written there since', async () => {
  const { a, m, is } = await home(), { id } = await a.items.make(note()).saved; await rest(); a.net.up = false; a.items.change(id, { data: { body: '<p>Milk, eggs</p>' } }); const c = a.items.change(id, { title: 'Mine' }); await c.kept; await rest(); a.net.lose = 1; a.net.up = true; void a.flush(); await until(() => !a.net.lose); a.net.up = false; await rest();
  await hers(m, id, { title: 'Theirs' }); await all(a); const e = await undone(c); await all(a); assert.deepEqual(await is(id), ['Theirs', '<p>Milk, eggs</p>']); assert.match(e, /changed since/);
});
test('undoing words that were put together with someone else’s leaves both, and says so; what went with them can still be undone', async () => {
  for (const when of ['after', 'before it goes']) {
    const { a, m, is } = await home(), { id } = await a.items.make(note('<p>One</p><p>Two</p>')).saved; await rest(); a.net.up = false; const c = a.items.change(id, { data: { body: '<p>One</p><p>Two, mine</p>' } }), k = a.items.change(id, { title: 'Mine' }); await k.kept; await rest(); await hers(m, id, { data: { body: '<p>One, Maya’s</p><p>Two</p>' } });
    if (when === 'after') await all(a); const e = when === 'after' ? await undone(c) : ''; await all(a); if (when !== 'after') continue;
    assert.deepEqual(await is(id), ['Mine', '<p>One, Maya’s</p><p>Two, mine</p>']); assert.match(e, /changed since/); assert.equal(await undone(k), ''); await all(a); assert.deepEqual(await is(id), ['Shopping', '<p>One, Maya’s</p><p>Two, mine</p>']);
  }
});
test('an undo still goes when what someone else changed is something it doesn’t touch', async () => {
  const { a, m, is } = await home(), { id } = await a.items.make(note()).saved; await rest(); a.net.up = false; await a.items.change(id, { data: { pinned: true } } as never).kept; const c = a.items.change(id, { title: 'Mine' }); await c.kept; await rest(); await all(a);
  a.net.up = false; await a.items.change(id, { data: { pinned: false } } as never).kept; const e = await undone(c); await rest(); await hers(m, id, { data: { body: '<p>Maya’s</p>' } }); await all(a); assert.equal(e, ''); assert.deepEqual(await is(id), ['Shopping', '<p>Maya’s</p>']);
});
test('words waiting behind another change of one’s own are put together with someone else’s, and never written over them', async () => {
  const server = core(), db = memoryDb(), t = browser(server, db).tab(); await t.signedIn(person()); const { id } = await t.items.make({ ...note('<p>One</p><p>Two</p>'), space: 'me' }).saved; await rest(); server.there(id, { data: { body: '<p>One, theirs</p><p>Two</p>' } });
  // (the first is on its way as the second is written, and nobody here has heard of theirs)
  let free = () => {}; server.hold = new Promise<void>((ok) => { free = ok; }); t.items.change(id, { title: 'Mine' }); await until(async () => (await db.all<Op>('queue')).some(([, o]) => o.sent)); await t.items.change(id, { data: { body: '<p>One</p><p>Two, mine</p>' } }).kept; server.hold = null; free();
  await until(async () => { await t.flush(); return !t.waiting.value; }); await rest(); const i = server.items.get(id)!; assert.deepEqual([i.title, (i.data as { body?: string }).body], ['Mine', '<p>One, theirs</p><p>Two, mine</p>']);
});

/** One device over the small core. `during`: run while it's putting an answer away, between what it reads and what it writes. */
async function slow() {
  const server = core(), base = memoryDb(); let during: (() => Promise<unknown>) | null = null; const db: Db = { ...base, get: async (t, k) => { const v = await base.get(t, k), go = during; if (k === 'came' && go) { during = null; await Promise.race([go(), rest(60)]); } return v as never; } }, b = browser(server, db), t = b.tab(); await t.signedIn(person()); const { id } = await t.items.make(post).saved; await t.pull(); await rest();
  return { server, base, b, t, id, while: (go: () => Promise<unknown>) => { during = go; }, both: async () => [(await base.get<Item>('items', id))?.version, t.item(id).item.value?.version] };
}
test('someone else’s change that comes as this device’s own answer is put away stays, on the screen and on the disk', async () => {
  const w = await slow(); w.t.item(w.id); let pulled: Promise<unknown> = Promise.resolve(); w.while(() => { w.server.there(w.id, { data: { notes: 'Theirs' } }); return pulled = w.t.pull(); }); await w.t.items.change(w.id, { title: 'Mine' }).saved; await pulled; await rest(); assert.deepEqual(await w.both(), [3, 3]);
});
test('and so does one that comes while how it was a moment ago is on its way', async () => {
  const w = await slow(), t = w.b.tab({ call: (async (n: string, a: object) => { const r = await w.server.call(n as never, a as never); if (n === 'items.get') { w.server.there(w.id, { data: { notes: 'Theirs' } }); await w.t.pull(); } return r; }) as never }); await t.start(); t.item(w.id); await rest(); w.server.there(w.id, { data: { due: '2026-12-24' } });
  w.server.refuse = (n) => { if (n === 'items.change' && w.server.items.get(w.id)!.version > 2) w.server.net = 'down'; return undefined; }; t.items.change(w.id, { title: 'Mine' }).saved.catch(() => {}); await until(() => w.server.net === 'down'); await rest(); assert.deepEqual([(await w.base.get<Item>('items', w.id))?.version, w.server.items.get(w.id)?.version], [3, 3].map(() => w.server.items.get(w.id)!.version)); w.server.refuse = null; w.server.net = 'up'; await until(async () => { await t.flush(); return !t.waiting.value; });
});
test('a page of changes from before another tab’s own change doesn’t put the older one back', async () => {
  const w = await slow(); w.t.item(w.id); w.server.there(w.id, { data: { due: '2026-12-24' } }); const u = w.b.tab({ call: (async (n: string, a: object) => { const r = await w.server.call(n as never, a as never); if (n === 'sync.pull') { w.b.quiet = true; await w.t.items.change(w.id, { title: 'Mine' }).saved; } return r; }) as never }); await u.start(); u.item(w.id); await u.pull(); await rest(); assert.equal((await w.base.get<Item>('items', w.id))?.title, 'Mine');
});
test('another tab’s word that comes late never puts an older copy on the screen, nor takes away what’s been put back since', async () => {
  let hear = (_: TabNote) => {}; const server = core(), t = browser(server).tab({ tabs: { post: () => {}, hear: (f) => { hear = f; } } }); await t.signedIn(person()); const { id, item } = await t.items.make(post).saved; await t.items.change(id, { title: 'Newer' }).saved; const title = () => t.item(id).item.value?.title;
  hear({ t: 'done', n: '1', merged: 1, done: { id, item } }); await rest(); assert.equal(title(), 'Newer'); hear({ t: 'done', n: '2', merged: 1, done: { id, item: null, at: 1 } }); await rest(); assert.equal(title(), 'Newer');
  hear({ t: 'done', n: '3', merged: 1, done: { id, item: null, at: 2 } }); await rest(); assert.equal(title(), undefined, 'and one about what’s here still counts');
});

test('a removal whose answer was lost, undone with no connection and InFlite closed since, is put back', async () => {
  { const w = world(), db = memoryDb(), a = await w.device(ada, db), { id } = await a.items.make({ ...note(), space: 'me' }).saved; await a.pull(); await rest(); a.net.lose = 1; const c = a.items.remove(id); await until(() => !a.net.lose); a.net.up = false; await rest(); await c.undo(); await rest();
    // (it hears that it's gone before it asks what the removal came to)
    let on = false; const b = await w.device(ada, db, { reachable: () => on }); assert.equal(await db.get('items', id), undefined); on = true; await until(async () => { await b.flush(); return !b.waiting.value; }, 8000); await rest(); assert.equal((await w.get(ada, id)).title, 'Shopping'); assert.equal(b.item(id).item.value?.title, 'Shopping'); assert.deepEqual([...a.said, ...b.said], []); }
});
test('and when the way back can’t be known any more, it says where to look, not that someone else removed it', async () => {
  const server = core(), db = memoryDb(), b = browser(server, db), t = b.tab(); await t.signedIn(person()); const { id } = await t.items.make(post).saved; await rest(); server.net = 'down'; const c = t.items.remove(id); await c.kept; await rest(); await t.flush(); await c.undo(); await rest(); server.thereGone(id); server.net = 'up'; await until(async () => { await t.flush(); return !t.waiting.value; }); await rest(); assert.deepEqual(t.said, ['“Post the parcel” couldn’t be put back. Look in its history, or in the Bin.']);
});
test('undoing the sealing of a note brings its words back, alone or with another change, whether or not the change took them out', async () => {
  for (const body of [{}, { body: null, checks: null }]) for (const more of [false, true]) { const w = world(), a = await w.device(ada), { id } = await a.items.make({ ...note(), space: 'me' }).saved; await rest(); a.net.up = false; if (more) a.items.change(id, { title: 'Shop' }); const c = a.items.change(id, { title: '', data: { sealed: 'BBBB', ...body } } as never); await c.kept; await rest();
    // (sealed by itself and sent, only this device could know what was there: core keeps no words that were sealed)
    if (more) await all(a); await c.undo(); await all(a); const i = await w.get(ada, id); assert.deepEqual([i.sealed, i.data.body, i.data.sealed ?? null], [false, '<p>Milk</p>', null]); }
});
test('two changes undone one after the other, the later one last, are both taken back or it’s said', async () => {
  const server = core(), t = browser(server).tab(); await t.signedIn(person()); const { id } = await t.items.make(post).saved, one = t.items.change(id, { title: 'One' }); await one.saved; const two = t.items.change(id, { data: { due: '2026-12-24' } }); await two.saved; await rest(); server.net = 'down'; await one.undo(); assert.equal((t.item(id).item.value!.data as { due?: string }).due, '2026-12-24', 'the first undo hides nothing else'); await two.undo(); await rest(); server.net = 'up'; await until(async () => { await t.flush(); return !t.waiting.value; }); await rest();
  const i = server.items.get(id)!; assert.equal((i.data as { due?: string }).due, undefined); assert.ok(i.title === 'Post the parcel' || t.said.length === 1, `${i.title}, ${t.said}`); assert.equal(t.item(id).item.value?.title, i.title);
});
test('undo of a change to something that’s been removed is let go and said, and nobody’s asked about it', async () => {
  const server = core(), t = browser(server).tab(); await t.signedIn(person()); const { id } = await t.items.make(post).saved; await rest(); server.net = 'down'; t.items.change(id, { data: { due: '2026-12-24' } }); const c = t.items.change(id, { title: 'Mine' }); await c.kept; await rest(); server.net = 'up'; await t.flush(); await c.saved; await rest(); server.net = 'down'; await c.undo(); await rest(); server.thereGone(id); server.net = 'up'; await t.pull(); await until(async () => { await t.flush(); return !t.waiting.value; }); await rest(); assert.equal(t.problems.value.length, 0); assert.deepEqual(t.said, ['“Mine” couldn’t be put back. It’s been removed since.']);
});
test('made, removed and put back before any of it was sent: it’s all there, from both tabs, and each step can still be undone', async () => {
  for (const what of ['make', 'change', 'nothing']) {
    let on = true; const server = core(), b = browser(server), o = { reachable: () => on }, t = b.tab(o), u = b.tab(o); await t.signedIn(person()); await u.start(); await rest(); on = false; const c = t.items.make(post), k = t.items.change(c.id, { title: 'Mine' }); c.saved.catch(() => {}); k.saved.catch(() => {}); await k.kept; await until(() => u.item(c.id).item.value?.title === 'Mine'); await rest(); b.quiet = true; await u.items.change(c.id, { data: { due: '2026-12-24' } }).kept; await rest(); const r = t.items.remove(c.id); await r.kept; await rest(); await r.undo(); await rest();
    assert.equal(t.item(c.id).item.value?.title, 'Mine'); if (what === 'make') await c.undo(); if (what === 'change') await k.undo(); await rest(); on = true; await until(async () => { await t.flush(); return !t.waiting.value; }); await rest(); const i = server.items.get(c.id);
    assert.deepEqual(i && [i.title, (i.data as { due?: string }).due], what === 'make' ? undefined : [what === 'change' ? 'Post the parcel' : 'Mine', '2026-12-24'], what); assert.deepEqual([...t.said], []); assert.equal(t.problems.value.length, 0);
  }
});

/* ---- one's own changes, with nobody else's in them ---- */
for (const real of [false, true]) {
  const on = real ? 'on the real core' : 'on a small one';
  /** One device with one thing on it, and the thing as InFlite has it. */
  const one = async () => {
    if (real) { const w = world(), t = await w.device(ada), { id } = await t.items.make(post).saved; await rest(); return { t, id, up: (x: boolean) => { t.net.up = x; }, lose: () => { t.net.lose = 1; }, is: async () => { const i = await w.get(ada, id); return [i.title, i.data.due, i.data.notes]; } }; }
    const s = core(), t = browser(s).tab(); await t.signedIn(person()); const { id } = await t.items.make(post).saved; await rest(); return { t, id, up: (x: boolean) => { s.net = x ? 'up' : 'down'; }, lose: () => { s.net = 'lost'; }, is: async () => { const i = s.items.get(id)!, d = i.data as { due?: string; notes?: string }; return [i.title, d.due, d.notes]; } };
  };
  type One = Awaited<ReturnType<typeof one>>; const sent = async ({ t, up }: One) => { up(true); await until(async () => { await t.flush(); return !t.waiting.value; }, 8000); await rest(); };
  /** The title and the date, changed with no connection, so that they went as one. */
  const both = async (w: One) => { w.up(false); const a = w.t.items.change(w.id, { title: 'Mine' }); await a.kept; const b = w.t.items.change(w.id, { data: { due: '2026-12-24' } }); await b.kept; await rest(); await sent(w); return { a, b }; };
  test(`one of two that went as one is undone after a later change of something else, ${on}`, async () => { const w = await one(), { a } = await both(w); await w.t.items.change(w.id, { data: { notes: 'later' } }).saved; await rest(); assert.equal(await undone(a), ''); await sent(w); assert.deepEqual(await w.is(), ['Post the parcel', '2026-12-24', 'later']); assert.deepEqual(w.t.said, []); });
  test(`and both are, one after the other, the later one first, ${on}`, async () => { const w = await one(), { a, b } = await both(w); assert.equal(await undone(b), ''); await sent(w); assert.equal(await undone(a), ''); await sent(w); assert.deepEqual(await w.is(), ['Post the parcel', undefined, undefined]); assert.deepEqual(w.t.said, []); });
  test(`but not once what it wrote has been written over since, ${on}`, async () => { const w = await one(), { a } = await both(w); await w.t.items.change(w.id, { title: 'Later' }).saved; await rest(); assert.match(await undone(a), /changed since/); await sent(w); assert.deepEqual(await w.is(), ['Later', '2026-12-24', undefined]); });
  test(`an undo from the history whose answer was lost is done once, with nothing to settle, ${on}`, async () => { const w = await one(), { journal } = await w.t.items.change(w.id, { title: 'Mine' }).saved; await rest(); w.lose(); await w.t.items.undoEntry(journal!).catch(() => {}); await rest(); await sent(w); assert.equal((await w.is())[0], 'Post the parcel'); assert.deepEqual([w.t.said, w.t.problems.value], [[], []]); await until(() => w.t.item(w.id).item.value?.title === 'Post the parcel'); });
  test(`and so is one pressed twice with no connection, ${on}`, async () => { const w = await one(), { journal } = await w.t.items.change(w.id, { title: 'Mine' }).saved; await rest(); w.up(false); await w.t.items.undoEntry(journal!); await w.t.items.undoEntry(journal!); await rest(); await sent(w); assert.equal((await w.is())[0], 'Post the parcel'); assert.deepEqual([w.t.said, w.t.problems.value], [[], []]); await until(() => w.t.item(w.id).item.value?.title === 'Post the parcel'); });
}

/* ---- one's own words, written on with as the last of them were on their way ---- */
const OWN: Record<string, [Record<string, unknown>, Record<string, unknown>, Record<string, unknown>, Record<string, unknown>]> = {
  'a title with a space at its end': [{ type: 'task', title: 'Shopping' }, { title: 'Buy ' }, { title: 'Buy milk' }, { data: { notes: 'Hers' } }],
  'a to-do that repeats, ticked and then put off': [{ type: 'task', title: 'Rent', data: { due: day(0), repeat: { every: 'day' } } }, { data: { done: new Date().toISOString() } }, { data: { due: day(3) } }, { title: 'List' }],
  'a note put right as it’s kept': [note(), { data: { body: '<p style="x">Milk, eggs</p>' } }, { data: { body: '<p style="x">Milk, eggs, tea</p>' } }, { title: 'List' }],
};
for (const [says, [thing, b, c, theirs]] of Object.entries(OWN)) test(`${says}, with something else changed there by someone else: nobody’s told or asked about their own words`, async () => {
  const { w, a, m } = await home(), { id } = await a.items.make({ data: {}, ...thing, space: 'spc_home' } as never).saved; await a.pull(); await rest(); await hers(m, id, theirs as never);
  a.net.up = false; await a.items.change(id, b as never).kept; await rest(); a.net.lose = 1; a.net.up = true; void a.flush(); await until(() => !a.net.lose); a.net.up = false; await rest(); await a.items.change(id, c as never).kept; await rest(); await all(a);
  assert.deepEqual([a.said, a.problems.value.map((p) => p.message)], [[], []]); const i = await w.get(ada, id); if (theirs.title) assert.equal(i.title, 'List'); else assert.equal(i.data.notes, 'Hers'); if (c.title) assert.equal(i.title, c.title); if (says.includes('put off')) assert.equal(i.data.due, day(3)); if (says.includes('note')) assert.match(i.data.body, /tea/);
});
test('and words both of them wrote there are still put together, or asked about', async () => {
  const { a, m } = await home(), { id } = await a.items.make({ ...post, space: 'spc_home', data: { notes: 'Milk' } }).saved; await a.pull(); await rest(); await hers(m, id, { data: { notes: 'Maya’s notes' } });
  a.net.up = false; await a.items.change(id, { title: 'Buy ' }).kept; await rest(); a.net.lose = 1; a.net.up = true; void a.flush(); await until(() => !a.net.lose); a.net.up = false; await rest(); await a.items.change(id, { title: 'Buy milk', data: { notes: 'Ada’s notes' } }).kept; await rest(); a.net.up = true; await until(async () => { await a.flush(); return a.problems.value.length; }); assert.deepEqual(a.said, []); assert.equal(a.problems.value.length, 1);
});
test('undoing when something ends never moves when someone else has since had it start', async () => {
  const { w, a, m } = await home(), at = (h: number) => `${day(1)}T${String(h).padStart(2, '0')}:00:00.000Z`, { id } = await a.items.make({ type: 'event', title: 'Lunch', space: 'spc_home', starts: at(12), ends: at(13), data: {} }).saved; await a.pull(); await rest();
  a.net.up = false; const c = a.items.change(id, { ends: at(15) }); await c.kept; await a.items.change(id, { data: { notes: 'Late' } }).kept; await rest(); await all(a); await hers(m, id, { starts: at(11), ends: at(15) }); await a.pull(); await rest();
  assert.match(await undone(c), /changed since/); await all(a); const i = await w.get(ada, id) as unknown as { starts: string; ends: string }; assert.deepEqual([i.starts, i.ends].map((x) => new Date(x).toISOString()), [at(11), at(15)]);
});
