// What the first generation kept on a device, read back from what its own code wrote.
import { beforeEach, test } from 'node:test'; import assert from 'node:assert/strict';
import { LeftThing, NewItem } from '@inflite/contract';
import { looks } from '../src/left/find.ts'; import { chatting, countOf, fits, goal, inWords, markOf, workOf, type Work } from '../src/left/read.ts'; import { handed, offer, notMine, add, putRight, spots, spotsIn, theirs } from '../src/left/places.ts'; import { notesIn } from '../src/left/state.ts';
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
  assert.deepEqual(spotsIn([LEEDS, { ...LEEDS, name: 'Leeds again' }, { name: 'Here', lat: 1, lon: 2, gps: true }, { name: '', lat: 1, lon: 1 }, { name: 'Off', lat: 91, lon: 1 }, null, 7]), [{ name: 'Leeds', lat: 53.8, lon: -1.55 }]); assert.deepEqual(spotsIn('no'), []);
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
test('one that was taken off or binned is one of their places again once it’s added', async () => {
  const did: string[] = [], how = { restore: async (id: string) => { did.push(`restore ${id}`); }, save: async (id: string) => { did.push(`save ${id}`); } }, of = (x: object) => ({ id: 'plc_1', type: 'place', data: { lat: 1, lon: 1, saved: true }, ...x }) as never;
  await putRight(of({}), how); assert.deepEqual(did, []); await putRight(null, how); assert.deepEqual(did, []); await putRight(of({ data: { lat: 1, lon: 1 } }), how); assert.deepEqual(did.splice(0), ['save plc_1']); await putRight(of({ deleted: '2026-12-01T00:00:00Z' }), how); assert.deepEqual(did.splice(0), ['restore plc_1']); await putRight(of({ deleted: '2026-12-01T00:00:00Z', data: {} }), how); assert.deepEqual(did, ['restore plc_1', 'save plc_1']);
});
test('with twenty handed over and twenty kept here, all forty are offered', async () => {
  const some = (n: number) => Array.from({ length: 20 }, (_, i) => ({ name: `P${n + i}`, lat: n + i, lon: 1 })); w.small.removeItem('wx:acct'); Object.assign(globalThis, { location: new URL(`https://in.example/weather${code(some(0))}`), history: { state: null, replaceState() {} } }); w.small.setItem('wx:places', JSON.stringify(some(30))); await offer(notesIn('forty')); assert.equal(spots.value.length, 40); spots.value = [];
});
test('they’re offered once, whatever’s said, and adding them twice is once', async () => {
  const notes = notesIn(); Object.assign(globalThis, { location: Object.assign(new URL(`https://in.example/weather?a=1${code([{ name: 'Lisbon', lat: 38.72, lon: -9.14 }])}`)), history: { state: null, replaceState(_: unknown, __: string, to: string) { location.href = `https://in.example${to}`; } } }); w.small.setItem('wx:places', JSON.stringify([LEEDS]));
  await offer(notes); assert.equal(location.href, 'https://in.example/weather?a=1', 'it’s taken out of the address'); assert.deepEqual(spots.value.map((s) => s.name), ['Lisbon', 'Leeds']); await offer(notes); assert.equal(spots.value.length, 2);
  const made: { id: string }[] = [], ids = await add(WHO, spots.value, (p) => { NewItem.parse(p); made.push(p); }); await notMine(notes); assert.deepEqual(made.map((m) => m.id), ids); assert.equal(spots.value.length, 0); await offer(notes); assert.equal(spots.value.length, 0);
  const again = notesIn('fresh'); await offer(again); assert.deepEqual(await add(WHO, spots.value, () => {}), [ids[1]]); await offer(again); await notMine(again); assert.deepEqual(spots.value, []);
});
