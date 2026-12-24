// What the first generation kept on a device, read back from what its own code wrote.
import { beforeEach, test } from 'node:test'; import assert from 'node:assert/strict';
import { LeftThing, NewItem, type Item } from '@inflite/contract';
import { looks } from '../src/left/find.ts'; import { chatting, countOf, fits, goal, inWords, markOf, workOf, type Work } from '../src/left/read.ts'; import { add, handed, idOf, left, letGo, offer, settle, spots, spotsIn, theirs, type Account, type Spot } from '../src/left/places.ts'; import { notesIn } from '../src/left/state.ts';
import { MAYA, TOM, WHO, caught, change, device, file, half, hex, its, letter, posted, reminder, type World } from './left-world.ts';

let w: World; beforeEach(() => { w = device(); });
const read = async (account = MAYA) => workOf(account, WHO, (await looks())!), one = <S extends Work['sort']>(all: Work[], sort: S) => all.filter((x): x is Work & { sort: S } => x.sort === sort);

test('opens what 1.0’s own code wrote', async () => {
  const edited = change('notes', 'Paint'), twice = change('calendar', 'Dentist', { begun: 'Dentist?' }), gone = change('people', 'Tom Reyes', { deleted: true }), remind = reminder('Ring Nan', { body: { title: 'Ring Nan', notes: 'After four', dueAt: Date.UTC(2026, 11, 3, 16) } }), photo = file('list.txt', 'milk\neggs\n', { folderId: 'f1' });
  await its(MAYA, [edited, twice, gone, remind, photo, half('Half a thought'), caught('Buy a ladder\nthe long one', 'reminder'), { id: 'life-preferences', kind: 'life-preferences', value: {} }]); const { work, unread } = await read(); assert.deepEqual(unread, []);
  assert.deepEqual(work.map((x) => x.sort), ['person', 'event', 'note', 'reminder', 'file', 'half', 'half'], 'in the order they go'); assert.deepEqual(work.map((x) => x.title).sort(), ['Buy a ladder', 'Dentist', 'Half a thought', 'Paint', 'Ring Nan', 'Tom Reyes', 'list.txt']);
  // what's sent is what the first generation would have, by the name it gave it
  const n = one(work, 'note')[0]!; assert.deepEqual(n.first, { as: 'record', key: edited.journalStamp, kind: 'notes', id: edited.id, version: 1, value: edited.value, deleted: false }); assert.equal(n.then, undefined);
  const e = one(work, 'event')[0]!; assert.equal((e.first as { key: string }).key, twice.operation!.operationId); assert.equal((e.first as { value: { title: string } }).value.title, 'Dentist?'); assert.equal((e.then as { key: string }).key, twice.journalStamp); assert.equal(one(work, 'person')[0]!.gone, true);
  assert.deepEqual(one(work, 'reminder')[0]!.first, { as: 'action', key: remind.operationId, make: true, action: null, version: null, body: remind.body }); for (const x of work) if ('first' in x) for (const t of [x.first, x.then]) if (t) LeftThing.parse(t);
  const f = one(work, 'file')[0]!; assert.deepEqual([f.from, f.folder, f.replaces], [photo.operationId, 'f1', undefined]); const got = await f.file(); assert.deepEqual([got.name, got.type, await got.text()], ['list.txt', 'text/plain', 'milk\neggs\n']);
  const [h, c] = one(work, 'half').sort((a, b) => a.title < b.title ? 1 : -1).map((x) => NewItem.parse(x.item)); assert.match(JSON.stringify(h!.data), /Not finished in the older InFlite.*Half a thought, in words/); assert.deepEqual([c!.type, c!.title, c!.data], ['task', 'Buy a ladder', { notes: 'the long one' }]);
  assert.match(inWords(e.said), /^Dentist\n3 December( 2026)?, 09:00 to 10:00\nBy the station$/);
});
test('reading it twice gives everything the same names, so that nothing’s made twice; another’s account gives others', async () => {
  await its(MAYA, [half('One'), caught('Two', 'note'), change('notes', 'Three')]); const a = await read(), b = await read(), c = await workOf(MAYA, 'acc_tom', (await looks())!), ids = (x: typeof a) => one(x.work, 'half').map((h) => h.item.id); assert.deepEqual(a.work.map((x) => x.id), b.work.map((x) => x.id)); assert.deepEqual(ids(a), ids(b)); assert.equal(new Set([...ids(a), ...ids(c)]).size, 4); for (const id of ids(a)) assert.match(id!, /^itm_[a-z0-9]{20}$/);
});
test('another account’s is counted and never opened', async () => {
  await its(TOM, [change('notes', 'Tom’s'), reminder('Tom’s too'), { id: 'p', kind: 'preferences' }]); await its(MAYA, [change('notes', 'Mine')]); await posted(w, letter('t', TOM)); await posted(w, letter('m', MAYA)); const left = (await looks())!; w.idb.opened = [];
  const { work } = await workOf(MAYA, WHO, left); assert.deepEqual(work.map((x) => x.title), ['Mine', 'Lunch']); assert.ok(!w.idb.opened.includes(`ifl:offline:v1:${TOM}`)); const never = async () => undefined; assert.equal(await countOf(left, never, MAYA), 3); assert.equal(await countOf(left, never), 5);
  // once it's known how it stands, that's what's said, for as long as there's nothing new of theirs: what's sent stays here a month
  const mark = await markOf(TOM, left), stands = async (a: string) => a === TOM ? { mark, waiting: 1 } : undefined; assert.equal(await countOf(left, stands, MAYA), 1); await its(TOM, [change('notes', 'Another')]); assert.equal(await countOf(left, stands, MAYA), 4); assert.deepEqual((await workOf('3'.repeat(32), WHO, left)).work, []);
});
test('a row that won’t open is counted', async () => {
  await its(MAYA, [change('notes', 'Fine'), change('notes', 'Spoilt')]); const all = w.idb.bases.get(`ifl:offline:v1:${MAYA}`)!.stores.get('work')!.rows, [, bad] = [...all.values()]; new Uint8Array((bad!.value as { data: ArrayBuffer }).data)[3]! ^= 1;
  const { work, unread } = await read(); assert.equal(work.length, 1); assert.equal(unread.length, 1);
  // and when the key itself has gone, that's all of them
  w.idb.bases.get(`ifl:offline:v1:${MAYA}`)!.stores.get('key')!.rows.clear(); assert.equal((await read()).unread.length, 2);
});
test('a store that can’t be opened just now isn’t taken for an empty one', async () => { await its(MAYA, [change('notes', 'Fine')]); const left = (await looks())!; w.idb.stuck.add(`ifl:offline:v1:${MAYA}`); await assert.rejects(workOf(MAYA, WHO, left)); });
test('something half written that’s only what’s waiting to be sent, or nothing at all, isn’t kept twice', async () => {
  const c = change('notes', 'Paint'); await its(MAYA, [c, half('', { id: `form:${c.id}`, recordId: c.id, value: c.value }), half('', { value: { title: ' ', text: '', checklist: [], links: [] } })]); assert.deepEqual((await read()).work.map((x) => x.sort), ['note']);
});

test('old mail is read from all three places, whoever’s it is, and one kept in two is one', async () => {
  const bytes = new TextEncoder().encode('a map').buffer; await posted(w, letter('a', MAYA, { quote: { header: 'On Monday, Tom wrote:', html: '<p>Lunch&nbsp;soon?</p><p>Tom</p>' }, attachments: [{ filename: 'map.txt', type: 'text/plain', size: 5, bytes, url: null }, { filename: 'old.pdf', type: 'application/pdf', size: 9, bytes: null, url: '/api/x' }] }));
  const l = letter('a', MAYA).c; w.small.setItem(`mail:unsent:v1:${MAYA}`, JSON.stringify({ ...l, stamp: 's1', at: 5 })); w.small.setItem(`mail:unsent:v1:${TOM}`, JSON.stringify({ ...l, composeId: 'z', subject: 'Tom’s', stamp: 's2', at: 6 }));
  w.small.setItem('mail:unsent:v1', JSON.stringify({ v: 1, owner: MAYA, value: { subject: 'Half', to: [], text: '', at: 8 } })); w.small.setItem('mail:outbox:v1', JSON.stringify({ v: 1, owner: MAYA, value: [{ key: 'ifl-1', at: 9, draft: { subject: 'Queued', to: ['ada@byron.example'], text: 'Hello' } }] }));
  const all = one((await read()).work, 'message'); assert.deepEqual(all.map((m) => m.title).sort(), ['Half', 'Lunch', 'Queued']); const m = all.find((x) => x.title === 'Lunch')!.mail; assert.deepEqual(m.to, ['tom@reyes.example']); assert.equal(m.text, 'On Friday?\n\nOn Monday, Tom wrote:\n\n> Lunch soon?\n> \n> Tom'); assert.deepEqual(m.files.map((f) => [f.name, f.bytes?.byteLength]), [['map.txt', 5], ['old.pdf', undefined]]);
});
test('Chat, Fitness and Money are only said to have something when they do', async () => {
  await w.put('inflight', 'kv', [], `outbox:${MAYA}`); await w.put('fitness', 'files', '{}', 'me:sums'); w.small.setItem('markets:plan', '{"goal":0}'); assert.deepEqual((await read()).work, []); assert.equal(goal(), null);
  // Tom's are Tom's
  await w.put('inflight', 'kv', [{ id: hex() }], `outbox:${TOM}`); await w.put('fitness', 'files', {}, ['ride-in-progress', TOM]); assert.deepEqual((await read()).work, []); assert.deepEqual([[...(await chatting()).keys()], [...(await fits()).keys()]], [[TOM], [TOM]]); assert.equal(await countOf((await looks())!, async () => undefined, MAYA), 2);
  w.small.setItem('markets:plan', '{"goal":250}'); w.small.setItem('markets:last', JSON.stringify({ me: { id: TOM } })); assert.deepEqual((await read()).work, [], 'nor his goal'); w.small.removeItem('markets:last');
  await w.put('inflight', 'kv', [{ id: hex() }], `outbox:${MAYA}`); await w.put('fitness', 'files', JSON.stringify({ v: 1, id: MAYA, parts: ['plan'] }), 'me:outbox'); w.small.setItem('markets:plan', '{"goal":250,"add":100,"reinvest":false}'); assert.deepEqual((await read()).work.map((x) => x.sort), ['chat', 'fitness', 'goal']); assert.deepEqual([...(await chatting()).keys()].sort(), [MAYA, TOM]); assert.deepEqual(goal(), { goal: 250, add: 100, reinvest: false });
});

const LEEDS = { name: 'Leeds', lat: 53.7996, lon: -1.5491 }, code = (v: unknown) => `#places=${Buffer.from(JSON.stringify(v)).toString('base64url')}`;
test('places kept without signing in: what isn’t one is left out, and so is where someone was', () => {
  assert.deepEqual(spotsIn([LEEDS, { ...LEEDS, name: ' Leeds ', lat: 53.8 }, { ...LEEDS, name: 'Headingley' }, { name: 'Here', lat: 1, lon: 2, gps: true }, { name: '', lat: 1, lon: 1 }, { name: 'Off', lat: 91, lon: 1 }, null, 7]), [{ name: 'Leeds', lat: 53.8, lon: -1.55 }, { name: 'Headingley', lat: 53.8, lon: -1.55 }]); assert.deepEqual(spotsIn('no'), []);
  assert.deepEqual(handed(code([{ ...LEEDS, name: 'Málaga' }])), [{ name: 'Málaga', lat: 53.8, lon: -1.55 }]); for (const bad of ['#places=', '#places=!!', '#places=e30', `#places=${'a'.repeat(5000)}`, '#x']) assert.deepEqual(handed(bad), []); assert.equal(handed(code(Array.from({ length: 40 }, (_, i) => ({ name: `P${i}`, lat: i, lon: i })))).length, 40);
});
test('places an account was keeping are that person’s, and come with their Weather: they’re never offered to whoever’s signed in', async () => {
  Object.assign(globalThis, { location: new URL('https://in.example/weather') }); w.small.setItem('wx:places', JSON.stringify([LEEDS])); w.small.setItem('wx:acct', JSON.stringify({ id: TOM, ver: 3 })); await offer(notesIn('theirs')); assert.deepEqual(spots.value, []);
  // (they’re known, to be shown at Weather’s own address with nobody signed in, as they were there)
  assert.deepEqual(theirs(), [{ name: 'Leeds', lat: 53.8, lon: -1.55 }]); assert.ok(w.small.getItem('wx:places') && w.small.getItem('wx:acct'), 'and stay as they were'); w.small.removeItem('wx:acct'); assert.deepEqual(theirs(), []);
});
test('fifty kept here are all offered, and a second address adds to what a first handed over', async () => {
  Object.assign(globalThis, { location: new URL('https://in.example/weather'), history: { state: null, replaceState() {} } }); w.small.setItem('wx:places', JSON.stringify(Array.from({ length: 50 }, (_, i) => ({ name: `P${i}`, lat: i, lon: 1 })))); await offer(notesIn('fifty')); assert.equal(spots.value.length, 50);
  w.small.removeItem('wx:places'); const n = notesIn('two'); for (const p of [LEEDS, { name: 'Lisbon', lat: 38.72, lon: -9.14 }]) { Object.assign(globalThis, { location: new URL(`https://in.example/weather${code([p])}`) }); await offer(n); } assert.deepEqual(spots.value.map((x) => x.name), ['Leeds', 'Lisbon']); spots.value = [];
});
test('with twenty handed over and twenty kept here, all forty are offered', async () => {
  const some = (n: number) => Array.from({ length: 20 }, (_, i) => ({ name: `P${n + i}`, lat: n + i, lon: 1 })); w.small.removeItem('wx:acct'); Object.assign(globalThis, { location: new URL(`https://in.example/weather${code(some(0))}`), history: { state: null, replaceState() {} } }); w.small.setItem('wx:places', JSON.stringify(some(30))); await offer(notesIn('forty')); assert.equal(spots.value.length, 40); spots.value = [];
});
test('they’re offered until each is somewhere else, and only that one goes', async () => {
  const notes = notesIn(); Object.assign(globalThis, { location: Object.assign(new URL(`https://in.example/weather?a=1${code([{ name: 'Lisbon', lat: 38.72, lon: -9.14 }])}`)), history: { state: null, replaceState(_: unknown, __: string, to: string) { location.href = `https://in.example${to}`; } } }); w.small.setItem('wx:places', JSON.stringify([LEEDS, { ...LEEDS, name: 'Headingley' }]));
  const now = () => spots.value.map((s) => s.name), again = async () => { spots.value = []; await offer(notes); return now(); }; await offer(notes); assert.equal(location.href, 'https://in.example/weather?a=1', 'it’s taken out of the address'); assert.deepEqual(now(), ['Lisbon', 'Leeds', 'Headingley']); assert.deepEqual(await again(), ['Lisbon', 'Leeds', 'Headingley']);
  await letGo([{ name: 'Leeds', lat: 53.8, lon: -1.55 }], notes); assert.deepEqual(now(), ['Lisbon', 'Headingley']); assert.deepEqual(await again(), ['Lisbon', 'Headingley']); assert.equal((await left(notes)).length, 1, 'so it isn’t cleared away either'); await letGo([{ name: 'Lisbon', lat: 38.72, lon: -9.14 }], notes); assert.deepEqual(await again(), ['Headingley']);
  // (one kept there since is news, but for whoever answered for all of them before)
  await letGo(spots.value, notes); assert.deepEqual(await again(), []); w.small.setItem('wx:places', JSON.stringify([LEEDS, { name: 'Girona', lat: 41.98, lon: 2.82 }])); assert.deepEqual(await again(), ['Girona']); await notes.set('places said', true); assert.deepEqual(await again(), []); assert.deepEqual(await left(notes), []);
});
/** An account as InFlite keeps it: what's removed for good leaves an empty row, and an old request makes nothing of it. */
function account(who = WHO) {
  const rows = new Map<string, Item>(), queue: (() => void)[] = []; let asked: Record<string, number> = {}, n = 0; const all = () => [...rows.values()].filter((i) => !i.deleted), stamp = () => new Date(Date.now() + ++n).toISOString();
  const put = (id: string, x: object) => { rows.set(id, { ...rows.get(id)!, ...x, updated: stamp() } as Item); }, make = (p: { id?: string; title: string; data: object }) => { NewItem.parse(p); if (!rows.has(p.id!)) rows.set(p.id!, { ...p, owner: who, space: 'me', version: 1, updated: stamp() } as unknown as Item); return rows.get(p.id!)!; };
  const x = { on: true, no: '', made: 0, home: null as Spot | null }; return Object.assign(x, { rows, queue, names: () => all().flatMap((i) => i.type === 'place' && i.data.saved ? [i.title] : []).sort(), online() { x.on = true; for (const go of queue.splice(0)) go(); }, bin: (id: string) => { put(id, { deleted: stamp() }); }, purge: (id: string) => { put(id, { title: '', data: { lat: 0, lon: 0, saved: false }, deleted: stamp() }); }, put,
    a: { who, there: async () => x.on && !queue.length ? { places: all(), home: x.home } : null, here: async () => ({ places: all(), home: x.home }), make: async (p) => { x.made++; if (p.title === x.no) throw new Error('refused'); if (x.on) return make(p as never); queue.push(() => { make(p as never); }); return null; },
      save: async (id) => { put(id, { data: { ...rows.get(id)!.data, saved: true } }); }, restore: async (id) => { const i = rows.get(id)!; if (!i.title) return false; put(id, { deleted: undefined }); return true; }, asked: async () => asked, ask: async (to) => { asked = to; } } as Account });
}
const HERE = { name: 'Leeds', lat: 53.8, lon: -1.55 }, ALSO = { ...HERE, name: 'Headingley' }, LISBON = { name: 'Lisbon', lat: 38.72, lon: -9.14 };
/** What's offered of what's on a device, and what's left there after. */
async function seenTo(w: ReturnType<typeof account>, all: Spot[], not: string[] = []) { let here = all; const offered = await settle(all, not, w.a, (some) => { here = here.filter((s) => !some.includes(s)); }); return [offered.map((s) => s.name), here.map((s) => s.name)]; }
test('one goes from the device only when the account has it, by the same square and name, or as the one made from it', async () => {
  const x = account(), id = await idOf(WHO, HERE); assert.deepEqual(await seenTo(x, [HERE, ALSO]), [['Leeds', 'Headingley'], ['Leeds', 'Headingley']]); await add([HERE], x.a); await add([HERE], x.a); assert.equal(x.rows.size, 1); assert.deepEqual(await seenTo(x, [HERE, ALSO]), [['Headingley'], ['Headingley']]);
  x.put(id, { title: 'Leeds, where Nan lives' }); assert.deepEqual(await seenTo(x, [HERE]), [[], []], 'renamed since'); x.put(id, { title: 'Leeds', data: { lat: 53.9, lon: -1.6, saved: true } }); assert.deepEqual(await seenTo(x, [HERE]), [[], []], 'moved since');
  // (moved and renamed, it's somewhere else)
  x.put(id, { title: 'York' }); assert.deepEqual(await seenTo(x, [HERE]), [['Leeds'], ['Leeds']]); await add([HERE], x.a); assert.deepEqual(x.names(), ['Leeds', 'York']); assert.deepEqual(await seenTo(x, [HERE]), [[], []]);
  // (somebody else's in a space they share isn't theirs to count on; their home is)
  const y = account(), o = await idOf('acc_other', HERE); await y.a.make({ id: o, type: 'place', title: 'Leeds', data: { lat: 53.8, lon: -1.55, saved: true } }); y.put(o, { owner: 'acc_other' }); assert.deepEqual(await seenTo(y, [HERE]), [['Leeds'], ['Leeds']]); y.home = HERE; assert.deepEqual(await seenTo(y, [HERE, ALSO]), [['Headingley'], ['Headingley']]);
  // (and while it can't be known they're only not offered)
  y.on = false; assert.deepEqual(await seenTo(y, [HERE]), [[], ['Leeds']]);
});
test('one they said isn’t theirs stays, whatever they have, and isn’t offered to them; it is to the next', async () => {
  const x = account(), y = account('acc_other'), not = [await idOf(WHO, HERE)]; await x.a.make({ id: 'plc_0', type: 'place', title: 'Leeds', data: { lat: 53.8, lon: -1.55, saved: true } }); assert.deepEqual(await seenTo(x, [HERE, LISBON], not), [['Lisbon'], ['Leeds', 'Lisbon']]); assert.deepEqual(await seenTo(y, [HERE], not), [['Leeds'], ['Leeds']]);
});
test('one they’ve undone adding stays, though the account still has it, is offered once it hasn’t, and isn’t added by itself', async () => {
  const x = account(), id = await idOf(WHO, HERE), gone: string[] = [], go = (some: Spot[]) => { gone.push(...some.map((s) => s.name)); }, names = async () => (await settle([HERE, LISBON], [], x.a, go, () => [id])).map((s) => s.name); await add([HERE, LISBON], x.a); assert.deepEqual(await names(), []); assert.deepEqual(gone, ['Lisbon']);
  x.put(id, { data: { lat: 53.8, lon: -1.55, saved: false } }); assert.deepEqual(await names(), ['Leeds']); await x.a.ask({ [id]: Date.now() + 6e4 }); assert.deepEqual(await names(), ['Leeds']); assert.deepEqual(x.names(), ['Lisbon']);
});
test('one they’d taken off, binned or removed for good is theirs again: once, however often it’s asked, and with no connection too', async () => {
  for (const offline of [false, true]) for (const how of ['off', 'bin', 'purge', 'purge twice'] as const) {
    const said = `${how}${offline ? ', offline' : ''}`, x = account(), id = await idOf(WHO, HERE); await add([HERE], x.a); if (how === 'off') x.put(id, { data: { lat: 53.8, lon: -1.55, saved: false } }); else if (how === 'bin') x.bin(id); else x.purge(id); if (how === 'purge twice') { await add([HERE], x.a); x.purge(await idOf(WHO, HERE, id)); } assert.deepEqual(x.names(), []); await new Promise((ok) => setTimeout(ok, 15));
    x.on = !offline; await Promise.all([add([HERE], x.a), offline ? null : add([HERE], x.a)]); if (offline) { assert.deepEqual(await seenTo(x, [HERE]), [['Leeds'], ['Leeds']], said); x.online(); } assert.deepEqual(await seenTo(x, [HERE]), [[], []], said); assert.deepEqual(x.names(), ['Leeds'], said);
    // (the same old request again makes nothing of it)
    const rows = x.rows.size; await x.a.make({ id, type: 'place', title: 'Leeds', data: { lat: 53.8, lon: -1.55, saved: true } }); assert.deepEqual([x.names(), x.rows.size], [['Leeds'], rows], said);
  }
});
test('added with no connection, then removed on another device before this one looked: it stays removed, and stays here', async () => {
  for (const how of ['bin', 'purge', 'off'] as const) { const x = account(), id = await idOf(WHO, HERE); x.on = false; await add([HERE], x.a); await new Promise((ok) => setTimeout(ok, 5)); x.online(); if (how === 'off') x.put(id, { data: { lat: 53.8, lon: -1.55, saved: false } }); else x[how](id); assert.deepEqual(await seenTo(x, [HERE]), [['Leeds'], ['Leeds']], how); assert.deepEqual(x.names(), [], how); const { made } = x; await seenTo(x, [HERE]); assert.equal(x.made, made, 'and it’s asked once'); }
});
test('one that’s refused is the only one that stays, and it’s said', async () => { const x = account(); x.no = 'Headingley'; await assert.rejects(add([HERE, ALSO, LISBON], x.a), /refused/); const made = x.made; assert.deepEqual(await seenTo(x, [HERE, ALSO, LISBON]), [['Headingley'], ['Headingley']]); assert.equal(x.made, made, 'it isn’t asked again by itself'); x.no = ''; await add([ALSO], x.a); assert.deepEqual(await seenTo(x, [ALSO]), [[], []]); });
