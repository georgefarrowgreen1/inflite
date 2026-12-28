// Files coming across from the first InFlite, against the stand-in for it: whole, counted, all at once, and nothing lost by going back.
import { after, test } from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync, readdirSync } from 'node:fs'; import { fileURLToPath } from 'node:url';
import { build } from 'esbuild'; import { Miniflare, convertV4MiniflareOptions } from 'miniflare'; import { background, newId, rawCall } from '@inflite/server';
import { bytesOf, idOf } from '../../../tools/older/files.mjs'; import { DAY, MIN, crossing, part } from './carrying.ts'; import { tom } from './scene.ts';

const LEASE = 'Lease for 4 Mill Lane.\nTwelve months from the first of April.\n', BROUGHT = 'Brought 6 files and 3 folders from the older InFlite';
const words = (b: Uint8Array | undefined) => new TextDecoder().decode(b);

test('every file, folder, version, date and favourite comes across, and both sides say the same', async () => {
  const t = await crossing(), a = await t.all(); assert.equal(a.state, 'on'); assert.deepEqual(['files', 'folders', 'versions'].map((p) => part(a, p)), [[6, 6], [3, 3], [1, 1]]); assert.deepEqual([a.stuck, a.left, a.next], [0, [], null]);
  await t.same(); await t.tidied(); for (const n of t.hands.all().filter((x) => !x.trashed && !x.pending)) { const r = (await t.all0(n.id)); assert.deepEqual([r.created, r.updated, r.space, r.owner, r.source, r.version], [n.createdAt, n.modifiedAt, 'acc_maya', 'acc_maya', 'inflite', 1], n.name); }
  // (what's in the Trash there, or was never finished, stays there; one line says what came)
  assert.deepEqual([await t.row('old'), await t.row('half')], [undefined, undefined]); assert.deepEqual(await t.told(), [BROUGHT]); assert.ok(t.touched.includes('acc_maya'));
  assert.equal((await t.row('cafe'))!.title, 'Café menu 🍰.txt'); assert.deepEqual(await t.pins(), ['Budget.csv']); assert.deepEqual(await t.found(t.bare, 'alcove'), ['Measurements.txt'], 'found by what it says inside');
  const { versions } = await t.earlier(t.bare, t.item('lease')); assert.equal(await t.db.prepare('SELECT at FROM versions').first('at'), t.hands.get(t.id('lease'))!.modifiedAt, 'from when there was a newer one'); assert.equal(Date.parse(versions[0]!.made), t.hands.get(t.id('lease'))!.createdAt);
});
test('done again it does nothing again', async () => {
  const t = await crossing(); await t.all(); const before = [await t.live(), await t.told(), [...t.b.kept.keys()]], asks = t.asked.length; const a = await t.all(); assert.equal(a.state, 'on'); assert.deepEqual([await t.live(), await t.told(), [...t.b.kept.keys()]], before); assert.deepEqual(t.asked.slice(asks), ['GET list'], 'and one look says there’s nothing to do');
});
test('stopped at any moment, it goes on from there to the same end, with nothing left over', async () => {
  // (stopped at each time it writes something down in turn: that write is lost, or it's made and nobody hears)
  const whole = await crossing(); let writes = 0; const b0 = whole.db.batch.bind(whole.db); whole.db.batch = (async (all: D1PreparedStatement[]) => { writes++; return b0(all); }) as typeof whole.db.batch; await whole.all(); assert.ok(writes > 15);
  for (let at = 1; at <= writes; at++) for (const made of [false, true]) {
    const t = await crossing(); let n = 0; const batch = t.db.batch.bind(t.db); t.db.batch = (async (all: D1PreparedStatement[]) => { if (++n !== at) return batch(all); if (made) await batch(all); throw new Error('stopped'); }) as typeof t.db.batch;
    // (the last of them are after it's all here: the words inside, which it doesn't stop for)
    const e = await t.all().then(() => null, (x: Error) => x); if (!e) assert.equal(await t.state0(), 'on', `write ${at}`); else assert.equal(e.message, 'stopped'); t.pass(6 * MIN); const a = await t.all(); assert.equal(a.state, 'on', `write ${at}, ${made}`); await t.same(); await t.tidied(); assert.deepEqual(await t.told(), [BROUGHT]);
  }
});
test('stopped with the bytes half way, they aren’t left behind', async () => {
  const t = await crossing(), put = t.b.put; let n = 0; t.b.put = (async (k: string, v: never) => { await put(k, v); if (++n === 3) { t.db.prepare = () => { throw new Error('stopped'); }; } }) as never; const prepare = t.db.prepare;
  await assert.rejects(t.all(), /stopped/); t.db.prepare = prepare; t.pass(6 * MIN); assert.equal((await t.all()).state, 'on'); await t.same(); await t.tidied();
});
test('nothing shows until all of it does', async () => {
  const t = await crossing(), seen: number[] = [], fetch = t.env.GEN1!.fetch; t.env.GEN1!.fetch = async (r, i) => { seen.push((await t.live()).length); return fetch(r, i); };
  const a = await t.all('copy'); assert.equal(a.state, 'checked'); assert.equal(a.next, null); assert.deepEqual(part(a, 'files'), [6, 6]); assert.deepEqual(await t.live(), []); assert.deepEqual(await t.told(), []);
  assert.equal((await t.all()).state, 'on'); assert.ok(seen.length > 15 && seen.every((x) => x === 0)); await t.same();
});
test('one at a time: another that’s asked for meanwhile says where it’s got to', async () => {
  const t = await crossing(), [a, b] = await Promise.all([t.go(), t.go()]); assert.equal([a, b].filter((x) => x.state === 'on').length, 1); assert.equal([a, b].find((x) => x.state !== 'on')!.next, 20); await t.same(); await t.tidied(); assert.deepEqual(await t.told(), [BROUGHT]);
});
test('two hundred and forty come a few at a time, and the biggest there can be comes whole', async () => {
  const a = await crossing('ada'), first = await a.go(); assert.equal(first.next, 0); assert.equal(first.state, 'copying'); assert.deepEqual(part(first, 'files'), [240, 11]); assert.equal((await a.all()).state, 'on'); await a.same(); await a.tidied(); assert.deepEqual(await a.told(), ['Brought 240 files and 4 folders from the older InFlite']);
  const t = await crossing('tom'), film = await t.go(); assert.equal(film.next, null); assert.equal(film.state, 'on'); await t.same(); await t.tidied();
});

/* ---- when it goes wrong ---- */
for (const [as, after, what] of [['spoil', 0, 'spoilt as it was first read'], ['spoil', 1, 'spoilt as it was read again'], ['short', 0, 'that stops short'], ['short', 1, 'that stops short the second time']] as const) test(`a file ${what} is caught, and tried again`, async () => {
  const t = await crossing(); await t.wrong({ as, after, times: 1 }); const a = await t.all(); assert.equal(a.state, 'copying'); assert.equal(a.next, 5 * 60); assert.deepEqual(await t.live(), []); const bad = (await t.rows()).filter((r) => r.tries); assert.equal(bad.length, 1); assert.equal(bad[0]!.key, null); await t.tidied();
  t.pass(5 * MIN); assert.equal((await t.all()).state, 'on'); await t.same(); await t.tidied();
});
test('one that never comes right is tried five times over a day, then named, and the rest can come without it', async () => {
  const t = await crossing(), fetch = t.env.GEN1!.fetch, bad = t.id('lease'); let spoil = true; t.env.GEN1!.fetch = async (r, i) => { const u = new URL(String(r)), a = await fetch(r, i); return spoil && u.searchParams.get('id') === bad && !u.searchParams.get('versionId') && u.pathname.endsWith('content') ? new Response((await a.arrayBuffer()).slice(1)) : a; };
  const waits: (number | null)[] = []; let a = await t.all(); while (a.next !== null) { waits.push(a.next); t.pass(a.next * 1000); a = await t.all(); } assert.deepEqual(waits, [300, 3600, 5 * 3600, 18 * 3600]); assert.equal(a.state, 'copying'); assert.equal(a.stuck, 1); assert.deepEqual(a.left, ['“Lease.pdf” didn’t arrive whole.']); assert.deepEqual(part(a, 'files'), [6, 5]); assert.deepEqual(await t.live(), []);
  // (asked again, it tries again)
  a = await t.all(); assert.equal(a.next, 300); assert.equal(a.stuck, 0); while (a.next !== null) { t.pass(a.next * 1000); a = await t.all(); } assert.equal(a.stuck, 1);
  a = await t.all('here', { without: true }); assert.equal(a.state, 'on'); assert.deepEqual(part(a, 'files'), [5, 5]); assert.deepEqual(part(a, 'versions'), [0, 0]); assert.deepEqual(a.left, ['“Lease.pdf” didn’t arrive whole.']); await t.same(['lease']); await t.tidied(); assert.deepEqual(await t.told(), ['Brought 5 files and 3 folders from the older InFlite']);
  // (and it still comes, once there's something new of it there)
  spoil = false; t.hands.replace(bad, 'A new lease.\n'); a = await t.all(); assert.deepEqual([a.state, a.left], ['on', []]); await t.same(); await t.tidied();
});
test('a file replaced while it’s all being copied: the switch waits, and has the new one', async () => {
  for (const after of [0, 1, 2, 7, 13]) { const t = await crossing(); await t.wrong({ as: 'change', after, times: 1 }); let a = await t.all(); for (let i = 0; a.next !== null && i < 5; i++) { t.pass(a.next * 1000); a = await t.all(); } assert.equal(a.state, 'on', `after ${after}`); assert.ok(t.hands.all().some((n) => /changed while/.test(String(n.has)))); await t.same(); await t.tidied(); }
});
test('one taken away there while it’s being copied doesn’t come, and what was copied of it goes', async () => {
  const t = await crossing(); await t.all('copy'); t.hands.trash(t.id('lease')); const a = await t.all(); assert.equal(a.state, 'on'); assert.deepEqual(part(a, 'files'), [5, 5]); assert.equal(await t.row('lease'), undefined); await t.same(); await t.tidied();
});
test('signed out there: it waits and says nothing, and goes on once they’re back', async () => {
  const t = await crossing(); let n = 0; const fetch = t.env.GEN1!.fetch; t.env.GEN1!.fetch = async (r, i) => { if (++n === 9) t.signed.on = false; return fetch(r, i); };
  const e = await t.refused('source_signed_out'); assert.equal(e.extra.retry, 60); assert.deepEqual(await t.live(), []); assert.deepEqual(await t.told(), []); assert.ok((await t.rows()).every((r) => !r.tries), 'and it’s nobody’s fault'); t.pass(MIN); assert.equal((await t.refused('source_signed_out')).extra.retry, 120);
  t.signed.on = true; assert.equal((await t.all()).state, 'on'); await t.same(); await t.tidied();
});
test('busy, changing or away: tried again, and after longer each time', async () => {
  for (const [as, code] of [['409', 'changed_elsewhere'], ['429', 'slow_down'], ['503', 'source_down'], ['half', 'source_down']] as const) {
    const t = await crossing(); await t.wrong({ as, times: null }); const waits: number[] = []; for (let i = 0; i < 4; i++) { waits.push((await t.refused(code)).extra.retry!); t.pass(waits.at(-1)! * 1000); } assert.deepEqual(waits, [60, 120, 240, 480], as); await t.stop(); assert.equal((await t.all()).state, 'on', as); await t.same(); await t.tidied();
    // (and once it's come right, it starts from the beginning)
    await t.wrong({ as, times: null }); assert.equal((await t.refused(code)).extra.retry, 60); await t.stop();
  }
  const t = await crossing(); t.signed.up = false; for (let i = 0; i < 12; i++) await t.refused('source_down'); assert.equal((await t.refused('source_down')).extra.retry, 600, 'never longer than ten minutes');
  // (signed out needs them, so it's asked less and less often)
  t.signed.up = true; t.signed.on = false; assert.equal((await t.refused('source_signed_out')).extra.retry, 6 * 3600);
});
test('gone in the middle of a file, however often: it’s the older one that’s away, and none of the file’s own tries are used', async () => {
  for (const how of ['away', 'breaks'] as const) {
    const t = await crossing(), fetch = t.env.GEN1!.fetch; let off = true; t.env.GEN1!.fetch = async (r, i) => { if (!off || !String(r).includes('content?id=')) return fetch(r, i); const a = await fetch(r, i); t.signed.up = false; if (how === 'away') throw new Error('away'); const b = new Uint8Array(await a.arrayBuffer()); return new Response(b.slice(0, b.length >> 1)); };
    for (let i = 0; i < 12; i++) { assert.ok((await t.refused('source_down')).extra.retry! <= 600, how); assert.deepEqual((await t.rows()).filter((r) => r.tries || r.error).map((r) => r.ref), [], how); t.signed.up = true; t.pass(10 * MIN); }
    off = false; assert.equal((await t.all()).state, 'on', how); await t.same(); await t.tidied();
  }
});
test('away for the bytes and not for the list, the file is tried again, and the others aren’t held up by it for ever', async () => {
  const t = await crossing(), fetch = t.env.GEN1!.fetch, bad = t.id('budget'); let off = true; t.env.GEN1!.fetch = async (r, i) => String(r).includes(`content?id=${bad}`) && off ? new Response('no', { status: 503 }) : fetch(r, i);
  let n = 0; while ((await t.rows()).filter((r) => r.state === 'copied' && r.key).length < 6 && n++ < 9) { await t.refused('source_down').catch(() => {}); t.pass(MIN); } assert.ok(n < 9); off = false; for (let i = 0; i < 4 && (await t.all()).state !== 'on'; i++) t.pass(DAY); await t.same(); await t.tidied();
});
test('R2 away: nothing’s lost, and nothing’s left', async () => {
  const t = await crossing(), put = t.b.put; t.b.put = (async () => { throw new Error('R2 is away'); }) as never; await t.refused('busy'); t.b.put = put; t.b.down = true; t.pass(MIN); await t.refused('busy'); t.b.down = false; let a = await t.all(); for (let i = 0; a.next !== null && i < 5; i++) { t.pass(a.next * 1000); a = await t.all(); } assert.equal(a.state, 'on'); await t.same(); await t.strays(); await t.tidied();
});
test('bytes that have gone from here before the switch are found out by the count, and copied again', async () => {
  const t = await crossing(); await t.all('copy'); const key = (await t.rows()).find((r) => r.ref === t.id('sizes'))!.key!; t.b.kept.delete(key); let a = await t.all(); assert.notEqual(a.state, 'on'); assert.deepEqual(await t.live(), []); t.pass(5 * MIN); a = await t.all(); assert.equal(a.state, 'on'); await t.same(); await t.tidied();
});
test('it isn’t here while something that came can’t be opened, and it says which', async () => {
  const t = await crossing(); await t.all('copy'); const lost = (await t.rows()).find((r) => r.ref === t.id('sizes'))!.key!; let gone = false; const list = t.b.list; t.b.list = (async (o: never) => { const r = await (list as (o: never) => Promise<{ objects: { key: string }[] }>)(o); if (!(await t.live()).length) return r; gone = true; return { ...r, objects: r.objects.filter((x) => x.key !== lost) }; }) as never;
  const a = await t.go(); assert.ok(gone); assert.notEqual(a.state, 'on'); assert.equal(a.next, 5); assert.deepEqual(a.left, ['“Measurements.txt” can’t be opened here yet.']); assert.deepEqual(await t.told(), []); t.b.list = list; let b = await t.all(); for (let i = 0; b.next !== null && i < 5; i++) { t.pass(b.next * 1000); b = await t.all(); } assert.equal(b.state, 'on'); assert.deepEqual(b.left, []); await t.same(); await t.tidied(); assert.equal((await t.told()).at(-1), BROUGHT);
});
test('nor while one of them is in the Bin that wasn’t put there by its own hand, and what they remove at once is left out', async () => {
  const t = await crossing(); let did = false; await t.all('copy');
  // (the moment they're in place, and before they're looked at again)
  const list = t.b.list; t.b.list = (async (o: never) => { if (!did && (await t.live()).length) { did = true; await t.db.prepare("UPDATE items SET deleted = 5, version = version + 1 WHERE id = ?1").bind(t.item('lease')).run(); } return (list as (o: never) => unknown)(o); }) as never;
  const a = await t.go(); assert.ok(did); if (a.state !== 'on') { assert.deepEqual(a.left, ['“Lease.pdf” can’t be opened here yet.']); } const b = await t.all(); assert.equal(b.state, 'on'); assert.deepEqual(part(b, 'files'), [5, 5]); assert.deepEqual(b.left, ['1 you’ve removed here is left out.']); assert.ok((await t.row('lease'))!.deleted);
});
test('a link another mover wrote finds its file when it lands', async () => {
  const t = await crossing(), e = await t.make(t.bare, { type: 'event', title: 'See the house', starts: '2026-12-24T10:00:00Z', ends: '2026-12-24T11:00:00Z', data: {} }); await t.db.batch([t.db.prepare('INSERT INTO links (item, other) VALUES (?1, ?2)').bind(e.id, t.item('lease')), t.db.prepare('UPDATE items SET links = ?2 WHERE id = ?1').bind(e.id, JSON.stringify([t.item('lease')]))]);
  const near = async () => (await t.core.ok(t.bare, 'items.get', { params: { id: e.id } })).linked.map((l) => l.title); assert.deepEqual(await near(), []); await t.all(); assert.deepEqual(await near(), ['Lease.pdf']);
});
test('only for someone who’s signed in there, and never by asking as anyone else', async () => {
  const t = await crossing(); await assert.rejects(t.go('here', { as: background(t.bare, 'connector') }), /Sign in to the older InFlite first/); await assert.rejects(t.go('here', { as: background({ ...t.bare, gen1gone: true }, 'connector') }), /has gone/); assert.deepEqual(t.asked, []); assert.equal(await t.state0(), undefined);
  assert.equal((await t.go('back')).state, 'back', 'going back from nothing is nothing'); assert.equal(await t.state0(), undefined);
});

test('something of somebody else’s that has one’s id here is never taken for it, or given any of it', async () => {
  for (const [gone, again] of [[false, false], [true, false], [true, true]]) { const t = await crossing(), { id } = await t.make(tom, { id: t.item('lease'), type: 'document', title: 'Mine', data: { kind: 'note', body: 'x' } }); if (gone) await t.remove(tom, id); if (again) { await t.wrong({ as: '503', after: 1, times: 99 }); await t.all().catch(() => {}); await t.stop(); t.pass(60 * MIN); } const a = await t.all(); assert.equal(a.state, 'on'); assert.deepEqual(part(a, 'files'), [5, 5]); assert.deepEqual(a.left, ['“Lease.pdf” couldn’t be put here, as something else has its place.']); assert.deepEqual(await t.sql('SELECT * FROM versions WHERE item = ?1', id), []); assert.equal((await t.all0(t.id('lease'))).owner, 'acc_tom'); await t.same(['lease']); await t.tidied(); }
});
test('however many can’t be opened, what’s said of them fits', async () => {
  const t = await crossing(); for (const n of t.hands.all()) if (n.kind === 'file') t.hands.rename(n.id, `${'A very long name '.repeat(9)}${n.name}`); await t.all('copy'); const list = t.b.list; t.b.list = (async (o: never) => (await t.live()).length ? { objects: [], truncated: false } : (list as (o: never) => unknown)(o)) as never; const a = await t.go(); assert.match(a.left[0]!, /^“A very long name .+” and 6 more can’t be opened here yet\.$/); t.b.list = list;
});
test('it asks only so much of the older one in one go, however much there is', async () => {
  const t = await crossing('ada'); for (let a = null as Awaited<ReturnType<typeof t.go>> | null; a?.next !== null;) { const n = t.asked.length; a = await t.go(); assert.ok(t.asked.length - n <= 30, `${t.asked.length - n}`); } await t.same();
});

/* ---- while both run ---- */
const settled = async () => { const t = await crossing(); await t.all(); t.pass(60 * MIN); return t; };
test('new there: added here', async () => { const t = await settled(); t.hands.folder('garden', 'Garden'); t.hands.file('seeds', 'Seeds.txt', 'text/plain', 'Beans.\n', { parentId: t.id('garden'), favourite: true }); const a = await t.all(); assert.equal(a.state, 'on'); assert.deepEqual(part(a, 'files'), [7, 7]); await t.same(); await t.tidied(); assert.deepEqual(await t.told(), [BROUGHT, 'Brought 1 file and 1 folder from the older InFlite']); });
test('what they moved is theirs, and what comes by itself afterwards is the older InFlite’s doing', async () => {
  const t = await settled(), log = async () => (await t.core.ok(t.me, 'journal.list')).entries.map((e) => [e.say, e.by, e.who]); assert.deepEqual(await log(), [[BROUGHT, 'you', 'Maya']]);
  t.hands.file('seeds', 'Seeds.txt', 'text/plain', 'Beans.\n'); await t.all(); t.pass(MIN); t.hands.replace(t.id('sizes'), 'North wall 3.45 m\n'); await t.all();
  const older = ['connector', 'The older InFlite'], all = await log(); assert.deepEqual(all.find(([say]) => say === 'Brought 1 file from the older InFlite')?.slice(1), older); assert.deepEqual(all.find(([say]) => say!.startsWith('Brought a newer'))?.slice(1), older); assert.ok(all.every(([say, by]) => (by === 'you') === (say === BROUGHT)), JSON.stringify(all));
  // (gone back and moved again, by them)
  t.pass(MIN); await t.go('back'); t.pass(MIN); await t.all(); assert.deepEqual((await log()).slice(0, 2).map((x) => x.slice(1)), [['you', 'Maya'], ['you', 'Maya']]);
});
test('moved again by them, what’s newer there of a file they’d put back is theirs too, as it only came for being asked', async () => {
  const t = await settled(); await t.go('back'); await t.core.ok(t.bare, 'bin.restore', { params: { id: t.item('sizes') } }); t.pass(MIN); t.hands.replace(t.id('sizes'), 'North wall 3.45 m\n'); await t.all();
  const { entries } = await t.core.ok(t.me, 'journal.list'), e = entries.find((x) => x.say.startsWith('Brought a newer'))!; assert.deepEqual([e.by, e.who, e.undo], ['you', 'Maya', 'can']); await t.same(); await t.tidied();
});
test('replaced there, and untouched here: replaced here, with the old one under Earlier versions', async () => {
  const t = await settled(), was = (await t.row('sizes'))!; t.hands.replace(t.id('sizes'), 'North wall 3.45 m\n'); await t.all(); await t.same(); await t.tidied(); assert.equal((await t.row('sizes'))!.version, was.version + 1); assert.equal((await t.told()).at(-1), 'Brought a newer “Measurements.txt” from the older InFlite'); assert.deepEqual(await t.found(t.bare, '3.45'), ['Measurements.txt']);
  // (twice between two looks: the one in the middle is an earlier version too)
  t.pass(MIN); t.hands.replace(t.id('sizes'), 'Two\n'); t.pass(MIN); t.hands.replace(t.id('sizes'), 'Three\n'); await t.all(); await t.same(); await t.tidied(); const a = await t.all(); assert.deepEqual(part(a, 'versions'), [4, 4]);
});
test('the one that was replaced is one earlier version, not two, if reading it goes wrong at first; and versions that hold the same are each there', async () => {
  for (const after of [0, 1, 2, 3, 4]) { const t = await settled(); t.hands.replace(t.id('sizes'), 'New.\n'); await t.wrong({ as: 'short', after, times: 1 }); for (let i = 0; i < 4; i++) { const a = await t.all(); if (a.next === null) break; t.pass(a.next * 1000); } await t.same(); await t.tidied(); }
  for (const after of [0, 1, 2]) { const t = await settled(); t.hands.replace(t.id('sizes'), 'New.\n'); await t.wrong({ as: 'spoil', after, times: 1 }); for (let i = 0; i < 4; i++) { const a = await t.all(); if (a.next === null) break; t.pass(a.next * 1000); } await t.same(); await t.tidied(); }
  const t = await settled(), was = 'North wall 3.42 m\nEast wall 2.88 m\nAlcove 0.91 m\n'; for (const x of ['Two\n', 'Two\n', was]) { t.pass(MIN); t.hands.replace(t.id('sizes'), x); } const a = await t.all(); assert.deepEqual(part(a, 'versions'), [4, 4]); await t.same(); await t.tidied();
});
test('replaced there, and changed here: theirs stays, and the new one goes beside it', async () => {
  const t = await settled(); await t.alter(t.bare, t.item('lease'), { title: 'Lease, mine.pdf' }); t.hands.replace(t.id('lease'), `${LEASE}Again.\n`); let a = await t.all(); const beside = (await t.live()).find((i) => i.title === 'Lease (from the older InFlite).pdf')!; assert.ok(beside); assert.equal(await t.open(t.bare, beside.id), `${LEASE}Again.\n`); assert.equal((await t.row('lease'))!.title, 'Lease, mine.pdf'); assert.equal(await t.open(t.bare, t.item('lease')), `${LEASE}Signed.\n`); assert.deepEqual(await t.inside(t.bare, t.item('house')), ['Lease (from the older InFlite).pdf', 'Lease, mine.pdf', 'Plans']); await t.tidied(); assert.deepEqual(part(a, 'files'), [6, 6]);
  // (and it's that one which goes on being as it is there)
  t.hands.replace(t.id('lease'), 'Once more.\n'); a = await t.all(); assert.equal(await t.open(t.bare, beside.id), 'Once more.\n'); assert.equal((await t.live()).length, 10); assert.equal(await t.open(t.bare, t.item('lease')), `${LEASE}Signed.\n`); await t.tidied();
  const b = await t.go('back'); assert.equal(b.state, 'back'); assert.deepEqual((await t.live()).map((i) => i.title).sort(), ['House', 'Lease, mine.pdf']); await t.tidied();
  // (and forward again, it's that one which comes out of the Bin)
  assert.equal((await t.all()).state, 'on'); assert.equal((await t.live()).length, 10); assert.equal(await t.open(t.bare, beside.id), 'Once more.\n'); assert.equal((await t.row('lease'))!.title, 'Lease, mine.pdf'); await t.tidied();
});
test('renamed, moved or starred there: the same here if it’s untouched, and left if it isn’t', async () => {
  const t = await settled(); t.hands.rename(t.id('beach'), 'Beach in March.jpg'); t.hands.move(t.id('beach'), t.id('house')); t.hands.rename(t.id('plans'), 'Drawings'); t.hands.favourite(t.id('cafe')); t.hands.favourite(t.id('budget'), false); const keys = [...t.b.kept.keys()].sort(); await t.all(); await t.same(); assert.deepEqual([...t.b.kept.keys()].sort(), keys, 'its bytes are the same ones'); await t.tidied();
  assert.deepEqual(await t.pins(), ['Café menu 🍰.txt']);
  await t.alter(t.bare, t.item('beach'), { title: 'My beach.jpg' }); await t.alter(t.bare, t.item('house'), { title: 'Mill Lane' }); t.hands.rename(t.id('beach'), 'Theirs.jpg'); t.hands.rename(t.id('house'), 'Theirs'); const a = await t.all(); assert.equal(a.state, 'on'); assert.deepEqual([(await t.row('beach'))!.title, (await t.row('house'))!.title], ['My beach.jpg', 'Mill Lane']); assert.equal((await t.live()).length, 9); await t.tidied();
});
test('changed here, then only starred there: it’s still theirs, and nothing later is written over it', async () => {
  const t = await settled(), was = await t.row('sizes'); await t.alter(t.bare, t.item('sizes'), { data: { kind: 'file', folder: t.item('empty') } }); await t.alter(t.bare, t.item('lease'), { space: 'spc_home' }); await t.alter(t.bare, t.item('cafe'), { links: [t.item('budget')] }); for (const w of ['sizes', 'lease', 'cafe']) t.hands.favourite(t.id(w)); t.hands.move(t.id('cafe'), t.id('plans')); await t.all();
  const mine = await Promise.all(['sizes', 'lease', 'cafe'].map((w) => t.row(w))); assert.equal(JSON.parse(mine[0]!.data).folder, t.item('empty')); t.pass(MIN); t.hands.replace(t.id('sizes'), 'Not over theirs\n'); t.hands.replace(t.id('lease'), 'Not for everyone at home\n'); t.hands.rename(t.id('cafe'), 'Tea menu.txt'); await t.all();
  assert.deepEqual(await Promise.all(['sizes', 'lease', 'cafe'].map((w) => t.row(w))), mine); assert.equal(await t.open(tom, t.item('lease')), `${LEASE}Signed.\n`); assert.equal(await t.open(t.bare, t.item('sizes')), words(bytesOf(t.hands.get(t.id('sizes'))!.history![0]!.has))); assert.ok(was); assert.deepEqual((await t.live()).filter((i) => i.title.includes('older InFlite')).map((i) => i.title), ['Lease (from the older InFlite).pdf', 'Measurements (from the older InFlite).txt']); await t.tidied();
});
test('shared here in the same change as it was moved, then moved, replaced and renamed there: what everyone at home can open is never written over', async () => {
  const t = await settled(); await t.alter(t.bare, t.item('lease'), { space: 'spc_home', data: { kind: 'file', folder: null } }); const shared = await t.row('lease'); t.hands.move(t.id('lease'), null); await t.all(); t.pass(MIN);
  t.hands.replace(t.id('lease'), 'Only mine to read\n', { name: 'Private.txt' }); await t.all(); assert.deepEqual(await t.row('lease'), shared); assert.equal(await t.open(tom, t.item('lease')), `${LEASE}Signed.\n`);
  const beside = (await t.live()).find((i) => i.title === 'Private (from the older InFlite).txt')!; assert.ok(beside); assert.equal(await t.open(t.bare, beside.id), 'Only mine to read\n'); await assert.rejects(t.open(tom, beside.id)); await t.tidied();
});
test('shared here, then replaced there and put back as it was: what it said in between isn’t an earlier version anyone else can open', async () => {
  const t = await settled(); await t.alter(t.bare, t.item('lease'), { space: 'spc_home' }); const had = (await t.earlier(tom, t.item('lease'))).versions.length; t.pass(MIN); t.hands.replace(t.id('lease'), 'Only mine to read\n'); t.pass(MIN); t.hands.replace(t.id('lease'), `${LEASE}Signed.\n`); const a = await t.all();
  console.log(JSON.stringify([had, await t.earlier(tom, t.item('lease')), await t.earlier(t.bare, t.item('lease')), await t.sql('SELECT * FROM versions'), await t.sql('SELECT * FROM journal WHERE item = ?1', t.item('lease')), (await t.rows()).filter(r=>r.ref===t.id('lease'))],null,1)); assert.equal((await t.earlier(tom, t.item('lease'))).versions.length, had); console.log(a, await t.live()); await t.tidied();
});
test('shared here, gone back from, replaced there twice, and brought again: nothing of it is put with what’s shared', async () => {
  const t = await settled(); await t.alter(t.bare, t.item('lease'), { space: 'spc_home' }); const had = (await t.earlier(tom, t.item('lease'))).versions.length; await t.go('back'); t.pass(MIN); t.hands.replace(t.id('lease'), 'Only mine to read\n'); t.pass(MIN); t.hands.replace(t.id('lease'), 'And this\n'); const a = await t.all();
  console.log(a, await t.live()); assert.equal((await t.earlier(tom, t.item('lease'))).versions.length, had);  await t.tidied();
});
test('stopped at any moment while something newer is coming, it’s the same in the end, and still nobody’s but the older one’s', async () => {
  const change = (t: Awaited<ReturnType<typeof settled>>) => { t.hands.replace(t.id('sizes'), 'Newer.\n'); t.hands.rename(t.id('beach'), 'Sand.jpg'); t.hands.move(t.id('cafe'), t.id('house')); t.hands.file('seeds', 'Seeds.txt', 'text/plain', 'Beans.\n', { parentId: t.id('house') }); };
  const whole = await settled(); let writes = 0; change(whole); const b0 = whole.db.batch.bind(whole.db); whole.db.batch = (async (all: D1PreparedStatement[]) => { writes++; return b0(all); }) as typeof whole.db.batch; await whole.all(); assert.ok(writes > 8);
  for (let at = 1; at <= writes; at++) for (const made of [false, true]) {
    const t = await settled(); change(t); let n = 0; const batch = t.db.batch.bind(t.db); t.db.batch = (async (all: D1PreparedStatement[]) => { if (++n !== at) return batch(all); if (made) await batch(all); throw new Error('stopped'); }) as typeof t.db.batch; await t.all().catch((e: Error) => { assert.equal(e.message, 'stopped'); }); t.db.batch = batch; t.pass(6 * MIN); await t.all(); await t.same(); assert.equal((await t.live()).length, 10, `write ${at}, ${made}`); await t.tidied();
    t.pass(MIN); for (const w of ['sizes', 'beach', 'cafe']) t.hands.rename(t.id(w), `${w}, again.txt`); await t.all(); await t.same(); assert.equal((await t.live()).length, 10, `write ${at}, ${made}`);
  }
});
test('moved there into what’s inside it here: it’s as it is there, or stays where it is, and never goes round', async () => {
  const t = await settled(); await t.alter(t.bare, t.item('house'), { data: { kind: 'folder', folder: t.item('empty') } }); t.hands.move(t.id('empty'), t.id('house')); const a = await t.all(); assert.equal(a.state, 'on'); assert.equal(JSON.parse((await t.row('empty'))!.data).folder, undefined); assert.equal(JSON.parse((await t.row('house'))!.data).folder, t.item('empty'));
});
test('removed there: it stays here, and so does everything they do with it', async () => {
  const t = await settled(); t.hands.trash(t.id('house')); const a = await t.all(); assert.equal((await t.live()).length, 9); assert.deepEqual([part(a, 'files'), part(a, 'folders'), part(a, 'versions')], [[4, 6], [1, 3], [0, 1]], 'what’s been removed there is still here'); await t.tidied(); t.hands.restore(t.id('house')); t.hands.restore(t.id('plans')); t.hands.restore(t.id('lease')); t.hands.restore(t.id('sizes')); assert.equal((await t.all()).state, 'on'); await t.same(); await t.tidied();
});
test('removed here after it came: it doesn’t come back, whatever’s done with it there', async () => {
  const t = await settled(); await t.remove(t.bare, t.item('lease')); let a = await t.all(); assert.deepEqual(a.left, ['1 you’ve removed here is left out.']); assert.deepEqual(part(a, 'files'), [5, 5]); t.hands.replace(t.id('lease'), 'Again.\n'); a = await t.all(); assert.equal(a.state, 'on'); assert.ok((await t.row('lease'))!.deleted); assert.equal((await t.live()).length, 8); t.hands.rename(t.id('lease'), 'Other.pdf'); await t.all(); assert.equal((await t.live()).length, 8); await t.tidied();
  // (taken out of the Bin by them, it's theirs again)
  await t.core.ok(t.bare, 'bin.restore', { params: { id: t.item('lease') } }); a = await t.all(); assert.deepEqual([a.left, part(a, 'files')], [[], [6, 6]]); assert.equal(await t.open(t.bare, t.item('lease')), `${LEASE}Signed.\n`);
  // (and what's newer there isn't kept from them: it goes beside it, once)
  const newer = (await t.live()).filter((i) => i.title === 'Other (from the older InFlite).pdf'); assert.equal(newer.length, 1); assert.equal(await t.open(t.bare, newer[0]!.id), 'Again.\n'); await t.all(); assert.equal((await t.live()).length, 10); await t.tidied();
});
test('one that can’t be had later is tried for a day, then once a day, and named', async () => {
  const t = await settled(); t.hands.replace(t.id('sizes'), 'New.\n'); await t.wrong({ as: 'short', times: null }); let a = await t.all(); assert.equal(a.state, 'on'); for (let i = 0; a.next !== null && i < 6; i++) { t.pass(a.next * 1000); a = await t.all(); } assert.deepEqual([a.stuck, a.left], [2, ['“Measurements.txt” didn’t arrive whole.', 'An earlier version of “Measurements.txt” didn’t arrive whole.']]); assert.match(await t.open(t.bare, t.item('sizes')), /3\.42/, 'what came before is still here'); const asks = t.asked.length; await t.all(); assert.deepEqual(t.asked.slice(asks), ['GET list']); await t.stop(); t.pass(DAY); a = await t.all(); assert.deepEqual([a.stuck, a.left], [0, []]); await t.same(); await t.tidied();
});

/** One that never comes whole, until `well`: they've gone on without it. */
const without = async () => {
  const t = await crossing(), fetch = t.env.GEN1!.fetch, bad = t.id('lease'); let spoil = true; t.env.GEN1!.fetch = async (r, i) => { const u = new URL(String(r)), a = await fetch(r, i); return spoil && u.searchParams.get('id') === bad && u.pathname.endsWith('content') ? new Response((await a.arrayBuffer()).slice(1)) : a; };
  let a = await t.all('here', { without: true }); while (a.state !== 'on') { t.pass(a.next! * 1000); a = await t.all('here', { without: true }); } assert.deepEqual(a.left, ['“Lease.pdf” didn’t arrive whole.']); return { ...t, bad, well: () => { spoil = false; } };
};
test('what was left behind is tried again by itself, once a day, and comes with its earlier versions once it can', async () => {
  const t = await without(), n = () => t.asked.filter((x) => x.startsWith(`GET content ${t.bad}`)).length; let was = n(); t.pass(DAY / 2); assert.deepEqual((await t.all()).left, ['“Lease.pdf” didn’t arrive whole.']); assert.equal(n(), was, 'not before a day has gone');
  for (let i = 0; i < 3; i++) { t.pass(DAY); for (let h = 0; h < 3; h++) { const a = await t.all(); assert.deepEqual([a.state, a.stuck, a.left], ['on', 0, ['“Lease.pdf” didn’t arrive whole.']]); } assert.ok(n() > was && n() <= was + 2, `${n() - was} asks in a day`); was = n(); } await t.tidied();
  t.well(); t.pass(DAY); const a = await t.all(); assert.deepEqual([a.state, a.left], ['on', []]); t.pass(DAY); await t.all(); await t.same(); await t.tidied(); assert.equal((await t.live()).filter((i) => i.title === 'Lease.pdf').length, 1); assert.equal((await t.told()).filter((x) => /^Brought 1 file/.test(x)).length, 1); await t.all(); assert.equal((await t.live()).length, 9);
});
test('and one they’ve put in themselves since is that one: it isn’t there twice, nor is anything there written over it', async () => {
  const t = await without(), now = `${LEASE}Signed.\n`, id = (await t.up(t.bare, 'Lease.pdf', now)).item!.id, other = (await t.up(t.bare, 'Other lease.pdf', now)).item!.id; t.well(); t.pass(DAY); const a = await t.all(); assert.deepEqual([a.state, a.left], ['on', []]); assert.deepEqual((await t.live()).filter((i) => /ease\.pdf/.test(i.title)).map((i) => i.id).sort(), [id, other].sort()); await t.tidied();
  t.hands.replace(t.bad, 'Newer there.\n'); t.pass(DAY); await t.all(); assert.equal(await t.open(t.bare, id), now); assert.equal((await t.live()).filter((i) => /ease/.test(i.title)).length, 3, 'what’s newer there goes beside it'); await t.tidied();
});
test('one that couldn’t be put here because somebody else has its place is only ever said', async () => {
  const t = await crossing(), id = t.item('lease'); await t.sql("INSERT INTO items (id, type, title, space, owner, source, data, created, updated, version, seq) VALUES (?1, 'document', 'His', ?2, ?2, 'inflite', '{\"kind\":\"note\"}', 1, 1, 1, 1)", id, tom.account); let a = await t.all(); assert.equal(a.state, 'on'); const said = a.left, n = t.asked.length; assert.equal(said.length > 0, true); for (let i = 0; i < 2; i++) { t.pass(DAY); a = await t.all(); assert.deepEqual(a.left, said); } assert.ok(t.asked.slice(n).every((x) => x === 'GET list'), 'its bytes aren’t asked for');
});

/* ---- going back ---- */
test('gone back from before anything showed: what was copied goes, and nobody’s told of anything', async () => {
  for (const to of ['part', 'copy'] as const) { const t = await crossing(); if (to === 'copy') await t.all('copy'); else { await t.wrong({ as: 'short', after: 4, times: null }); await t.go(); await t.stop(); } const a = await t.go('back'); assert.equal(a.state, 'back'); assert.equal(t.b.kept.size, 0); await t.tidied(); assert.deepEqual([await t.live(), await t.told()], [[], []]); assert.equal((await t.all()).state, 'on'); await t.same(); await t.tidied(); }
});
test('gone back from after: what’s untouched is in the Bin, what they’ve changed stays, and so does the folder it’s in', async () => {
  const t = await settled(); await t.alter(t.bare, t.item('sizes'), { title: 'My measurements.txt' }); const a = await t.go('back'); assert.deepEqual([a.state, a.next], ['back', null]); assert.deepEqual((await t.live()).map((i) => i.title), ['House', 'My measurements.txt', 'Plans']); await t.tidied(); assert.equal((await t.told()).at(-1), 'Went back to the older InFlite for files. 5 files and 1 folder are in the Bin. 1 file stayed here.');
  assert.match(await t.open(t.bare, t.item('sizes')), /3\.42/); const asks = t.asked.length; assert.equal((await t.go('back')).state, 'back'); assert.equal(t.asked.length, asks); assert.equal((await t.told()).length, 3);
  // (and forward again: what was put in the Bin is out of it, and theirs is as they left it)
  t.hands.replace(t.id('sizes'), 'Not wanted over theirs\n'); assert.equal((await t.all()).state, 'on'); await t.same(['sizes']); assert.equal((await t.row('sizes'))!.title, 'My measurements.txt'); assert.ok((await t.live()).some((i) => i.title === 'Measurements (from the older InFlite).txt')); await t.tidied();
});
test('back works with nobody signed in there, and when it isn’t there at all', async () => { const t = await settled(); t.signed.up = false; assert.equal((await t.go('back', { as: background(t.bare, 'connector') })).state, 'back'); assert.deepEqual(await t.live(), []); await t.tidied(); });
test('forward, back, forward, and a month: every file opens', async () => { const t = await settled(); await t.go('back'); assert.deepEqual(await t.live(), []); t.pass(DAY); assert.equal((await t.all()).state, 'on'); await t.same(); await t.tidied(); t.pass(31 * DAY); await t.month(); await t.same(); await t.tidied(); });
test('forward, back, a month, and forward: every file opens, under the ids it had', async () => { const t = await settled(), had = (await t.live()).map((i) => i.id); await t.go('back'); t.pass(31 * DAY); await t.month(); assert.equal(t.b.kept.size, 0); assert.equal((await t.all()).state, 'on'); assert.deepEqual((await t.live()).map((i) => i.id), had); await t.same(); await t.tidied(); assert.deepEqual(await t.pins(), ['Budget.csv']); });
test('what they removed stays removed: before going back, put back and removed again, and for good from the Bin', async () => {
  const t = await settled(); await t.remove(t.bare, t.item('beach')); await t.go('back'); await t.core.ok(t.bare, 'bin.restore', { params: { id: t.item('cafe') } }); await t.remove(t.bare, t.item('cafe')); await t.core.ok(t.bare, 'bin.remove', { params: { id: t.item('budget') } });
  // (and one put back stays, as it is)
  await t.core.ok(t.bare, 'bin.restore', { params: { id: t.item('none') } }); for (let i = 0; i < 2; i++) { const a = await t.all(); assert.equal(a.state, 'on'); for (const w of ['beach', 'cafe', 'budget']) assert.ok((await t.row(w))!.deleted, w); await t.same(['beach', 'cafe', 'budget']); await t.tidied(); assert.deepEqual(a.left, ['3 you’ve removed here are left out.']); t.hands.replace(t.id('cafe'), 'Changed there meanwhile.\n'); }
  t.pass(31 * DAY); await t.month(); await t.same(['beach', 'cafe', 'budget']);
});
test('replaced there while they’d gone back: the new one comes, and into the same item', async () => { const t = await settled(); await t.go('back'); t.hands.replace(t.id('lease'), 'Newer.\n'); t.hands.rename(t.id('beach'), 'Sand.jpg'); t.hands.trash(t.id('none')); assert.equal((await t.all()).state, 'on'); await t.same(); assert.ok((await t.row('none'))!.deleted); await t.tidied(); });
test('gone back from with something newer still on its way: what was here is what goes in the Bin', async () => { const t = await settled(); t.hands.replace(t.id('sizes'), 'Newer.\n'); await t.wrong({ as: 'short', times: null }); await t.all(); await t.stop(); await t.go('back'); assert.deepEqual(await t.live(), []); await t.tidied(); assert.equal((await t.all()).state, 'on'); await t.same(); await t.tidied(); });
test('a file of theirs in a folder that came keeps the folder, and one they shared stays shared', async () => {
  const t = await settled(), own = await t.up(t.bare, 'Mine.txt', 'mine', { folder: t.item('empty') }); await t.alter(t.bare, t.item('budget'), { space: 'spc_home' }); await t.go('back'); assert.deepEqual((await t.live()).map((i) => i.title), ['Budget.csv', 'Mine.txt', 'Nothing yet']); assert.equal(await t.open(tom, t.item('budget')), words(bytesOf(t.hands.get(t.id('budget'))!.has!))); assert.equal(await t.open(t.bare, own.id), 'mine'); assert.equal((await t.all()).state, 'on'); await t.tidied(); assert.equal((await t.row('budget'))!.space, 'spc_home');
});
test('somebody who goes while it’s copying leaves nothing', async () => { const t = await crossing(), fetch = t.env.GEN1!.fetch; let n = 0; t.env.GEN1!.fetch = async (r, i) => { if (++n === 12) await t.gone(t.bare); return fetch(r, i); }; await assert.rejects(t.all()); assert.equal(t.b.kept.size, 0); assert.deepEqual([await t.rows(), await t.live()], [[], []]); });

/* ---- anything, in any order ---- */
test('whatever’s done on either side, in any order, and stopped or spoilt anywhere: what they did here stands, the rest is as it is there, and nothing’s lost or left over', async () => {
  for (let seed = 1; seed <= 60; seed++) {
    let x = seed * 7919 + 13; const rnd = (n: number) => { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; return (x >>> 0) % n; }, pick = <T>(all: T[]): T | undefined => all[rnd(all.length || 1)], log: string[] = [], t = await crossing(), h = t.hands, f0 = t.env.GEN1!.fetch; t.env.GEN1!.fetch = async (r, i) => { t.pass(1); return f0(r, i); };
    interface I { id: string; title: string; deleted: number | null; data: string; space: string; version: number } const items = () => t.sql<I>("SELECT * FROM items WHERE type = 'document'"), fileOf = (i: I) => (JSON.parse(i.data) as { file?: string }).file ?? null, as = (i: I) => i.deleted === null ? { title: i.title, file: fileOf(i), space: i.space } : null;
    // (what they did here, and how it was once they had)
    const mine = new Map<string, ReturnType<typeof as>>(), did = async (f: () => Promise<unknown>) => { const was = new Map((await items()).map((i) => [i.id, i.version])); await f().catch((e: Error) => { if (!e.message.includes('isn’t empty')) throw e; }); for (const i of await items()) if (was.get(i.id) !== i.version) mine.set(i.id, as(i)); };
    const within = (id: string | null, of: (id: string) => boolean): boolean => !!id && (of(id) || within(h.get(id)?.parentId ?? null, of)), stands = async () => { const by = new Map((await items()).map((i) => [i.id, i])); for (const [id, m] of mine) assert.deepEqual(as(by.get(id)!), m, `theirs: ${id}`); for (const i of by.values()) if (i.deleted === null && fileOf(i)) assert.ok(t.b.kept.has(fileOf(i)!), `${i.title} opens`); await t.tidied(); };
    try {
      for (let n = 1; n <= 14; n++) {
        t.pass((1 + rnd(300)) * MIN); const there = h.all().filter((z) => !z.trashed && !z.pending), f = pick(there.filter((z) => z.kind === 'file'))!, any = pick(there)!, folder = (not?: string) => pick([null, ...there.filter((z) => z.kind === 'folder' && !within(z.id, (id) => id === not)).map((z) => z.id)]) ?? null, on = await t.state0() === 'on', all = on ? await items() : [], i = pick(all.filter((z) => z.deleted === null && z.space === 'acc_maya')), k = rnd(18); log.push(`${k}`);
        if (k < 2) h.file(`n${n}`, `New ${n}.txt`, 'text/plain', `new ${n}`, { parentId: folder(), favourite: !rnd(3) }); else if (k === 2) h.folder(`n${n}`, `Folder ${n}`, { parentId: folder() }); else if (k < 5) h.replace(f.id, `other ${n}`); else if (k === 5) h.rename(any.id, `Renamed ${n}`); else if (k === 6) h.move(any.id, folder(any.id)); else if (k === 7) h.favourite(f.id, !f.favourite); else if (k === 8) h.trash(rnd(3) ? f.id : any.id);
        else if (k === 9) { const z = pick(h.all().filter((o) => o.trashed)); if (z) { if (z.parentId && h.get(z.parentId)!.trashed) h.move(z.id, null); h.restore(z.id); } }
        else if (k === 10 && i) await did(() => t.alter(t.bare, i.id, { title: `Mine ${n}` })); else if (k === 11 && i) await did(() => t.remove(t.bare, i.id)); else if (k === 12) { const r = pick(all.filter((z) => z.deleted !== null && z.title)); if (r) await did(() => t.core.ok(t.bare, 'bin.restore', { params: { id: r.id } })); }
        else if (k === 13 && i && fileOf(i)) await did(() => rnd(2) ? t.up(t.bare, i.title, `mine ${n}`, { replaces: i.id }) : t.alter(t.bare, i.id, { space: 'spc_home' })); else if (k === 14 && on) { assert.equal((await t.go('back')).state, 'back'); await stands(); } else if (k === 15) { t.pass(32 * DAY); await t.month(); }
        else if (k > 15) {
          const how = rnd(4), stopAt = 1 + rnd(30), made = !!rnd(2), batch = t.db.batch; let w = 0; if (how === 0) t.db.batch = (async (q: D1PreparedStatement[]) => { if (++w !== stopAt) return batch.call(t.db, q); if (made) await batch.call(t.db, q); throw new Error('stopped'); }) as typeof batch; if (how === 1) await t.wrong({ as: pick(['spoil', 'short', 'change', '503', '429', '409'])!, after: rnd(6), times: 1 });
          if (how < 2) { await t.all().catch((e: Error & { code?: string }) => { if (e.message !== 'stopped' && !e.code) throw e; }); t.db.batch = batch; await t.stop(); t.pass(6 * MIN); }
          let a = await t.all(); for (let j = 0; a.next !== null && j < 12; j++) { t.pass(a.next * 1000); a = await t.all(); } assert.deepEqual([a.state, a.stuck], ['on', 0]); const open = new Set((await items()).filter((z) => z.deleted === null).map((z) => z.id)), only = (await t.rows()).filter((r) => h.get(r.ref)?.trashed && open.has(r.item)).map((r) => r.part ? 'versions' : `${h.get(r.ref)!.kind}s`); for (const p of a.parts) assert.equal(p.here, p.there + only.filter((o) => o === p.id).length, `${p.name}, with what’s only been removed there`); await stands(); const { length } = t.asked; await t.all(); assert.deepEqual(t.asked.slice(length), ['GET list'], 'and then there’s nothing to do');
          // (as it is there, but for what they've touched here and what's in it)
          await t.same(h.all().filter((z) => within(z.id, (id) => mine.has(`itm_${id}`))).map((z) => z.id.slice(5)));
        }
      }
    } catch (e) { throw new Error(`seed ${seed}, ${log.join(' ')}`, { cause: e }); }
  }
});

/* ---- real workerd ---- */
let mf: Miniflare | undefined; after(() => mf?.dispose());
test('it all holds on a real D1 and R2, with the stand-in as a Worker of its own', async () => {
  const here = (p: string) => fileURLToPath(new URL(p, import.meta.url)), made = async (contents: string, dir: string) => (await build({ stdin: { contents, resolveDir: here(dir), loader: 'ts' }, bundle: true, write: false, format: 'esm', target: 'es2024', conditions: ['workerd'], external: ['cloudflare:*'] })).outputFiles[0]!.text;
  const core = await made("import { service } from '@inflite/server/service.ts'; import { carryViews } from './carry/run.ts'; import { fileViews } from './views/files.ts'; export default class extends service('core', { ...carryViews, ...fileViews }) {}", '../src'), first = await made(`import { older } from './index.mjs'; import * as files from './files.mjs'; const g = older({ files }, { key: '${'k'.repeat(40)}' }); export default { async fetch(r) { const u = new URL(r.url); if (u.pathname === '/-/fill') { await g.order({ area: 'files', do: 'fill' }); return Response.json({ maya: await g.as('maya'), tom: await g.as('tom') }); } return g.fetch(r); } }`, '../../../tools/older');
  const date = '2026-10-01', front = 'export default { fetch: (r, env) => (new URL(r.url).pathname === "/-/fill" ? env.GEN1 : env.CORE).fetch(r) }'; mf = new Miniflare(convertV4MiniflareOptions({ port: 0, cf: false, workers: [{ name: 'front', modules: true, script: front, compatibilityDate: date, serviceBindings: { CORE: 'core', GEN1: 'older' } }, { name: 'older', modules: true, script: first, compatibilityDate: date }, { name: 'core', modules: true, script: core, compatibilityDate: date, d1Databases: { DB: 'core' }, r2Buckets: { FILES: 'files' }, serviceBindings: { GEN1: 'older' } }] }));
  const url = await mf.ready, DB = await mf.getD1Database('DB', 'core'), FILES = await mf.getR2Bucket('FILES', 'core'); for (const f of readdirSync(here('../migrations')).sort()) for (const q of readFileSync(here(`../migrations/${f}`), 'utf8').replace(/--.*$/gm, '').split(/;\s*(?:\n|$)/)) if (q.trim()) await DB.prepare(q).run();
  const who = await (await fetch(new URL('/-/fill', url))).json() as Record<'maya' | 'tom', { id: string; cookie: string }>, ask = (w: 'maya' | 'tom', route: string, o: object) => fetch(url, { headers: { 'x-inflite-call': rawCall({ route, actor: { ...background({ account: `acc_${w}`, name: w === 'maya' ? 'Maya' : 'Tom', role: 'member', via: 'session', access: 'ses_1', scopes: '*', fresh: true, zone: 'Europe/London' } as never, route === 'carry.run' ? 'connector' : 'system'), gen1: { id: who[w].id, cookie: who[w].cookie } }, params: {}, query: {}, ...o, request: newId('req'), origin: 'https://2.inflite.ai' } as never) } });
  const run = async (w: 'maya' | 'tom', to: string, area = 'files') => { for (let i = 0; i < 20; i++) { const r = await ask(w, 'carry.run', { body: { area, to, without: false } }); assert.equal(r.status, 200, await r.clone().text()); const a = await r.json() as { state: string; next: number | null; left: string[] }; if (a.next !== 0) return a; } throw new Error('it never ends'); };
  for (const [w, n] of [['maya', 9], ['tom', 2]] as const) { const a = await run(w, 'here'); assert.equal(a.state, 'on', JSON.stringify(a)); assert.equal(await DB.prepare('SELECT count(*) AS n FROM items WHERE owner = ?1 AND deleted IS NULL').bind(`acc_${w}`).first('n'), n); }
  const film = await ask('tom', 'file.get', { params: { id: `itm_${idOf('tom', 'film')}` } }); assert.equal(film.status, 200); assert.ok(Buffer.from(await film.arrayBuffer()).equals(bytesOf({ n: 7, size: 25 * 1024 ** 2 }))); assert.equal((await FILES.list()).objects.length, 9); assert.equal(await DB.prepare('SELECT count(*) AS n FROM stored WHERE gone IS NULL AND sha IS NOT NULL').first('n'), 9);
  assert.equal((await run('maya', 'here', 'photo')).state, 'on'); const p = (await DB.prepare("SELECT key, size, gen1, owed FROM photos WHERE account = 'acc_maya'").first<{ key: string; size: number; gen1: number; owed: number }>())!; assert.equal((await FILES.head(p.key))!.size, p.size); assert.ok(p.gen1 && !p.owed);
  await run('maya', 'back'); assert.equal(await DB.prepare("SELECT count(*) AS n FROM items WHERE owner = 'acc_maya' AND deleted IS NULL").first('n'), 0); assert.equal((await run('maya', 'here')).state, 'on'); assert.equal(await DB.prepare("SELECT count(*) AS n FROM items WHERE owner = 'acc_maya' AND deleted IS NULL").first('n'), 9);
});
