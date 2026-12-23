// What the first generation still says once a part lives here: a phone that was asleep, a ride written into its calendar,
// or a list that's suddenly empty. And what's kept from a service, met again when that's connected again.
import test, { mock } from 'node:test'; import assert from 'node:assert/strict'; import type { Found } from '@inflite/contract';
import { maya, shared } from './scene.ts'; import { C, N, ada, all, event, feed, live, note, stage } from './older.ts';

const R = 'gen1-reminders', quiet = { added: 0, changed: 0, removed: 0, held: 0, late: [] as [string, string][] };
const task = (ref: string, data: Extract<Found, { type: 'task' }>['data'], o: Record<string, unknown> = {}): Found => ({ type: 'task', ref, title: `Task ${ref}`, data, updated: `${ref}.1`, clear: ['due', 'done', 'repeat', 'alert'].filter((k) => !(k in data)), ...o }) as Found;
const moved = async (...refs: string[]) => { const s = stage(); await s.apply(N, refs.map((r) => note(r))); await s.move(N, all(...refs)); return s; };
const body = (i: { data: unknown }) => (i.data as { body?: string }).body, plain = <T extends object>(r: T) => ({ ...r });

/* ---- the table ---- */
test('new there: it’s made here as theirs, once, and says it came late', async () => {
  const s = await moved('a'), r = await s.apply(N, [note('z', { title: 'Late' })]), z = await s.named('Late'); assert.deepEqual(plain(r), { ...quiet, added: 1, late: [['z', z.id]] }); assert.deepEqual([z.source, z.ref, z.readonly, z.because?.title], ['inflite', undefined, undefined, 'Came late from Notes']); assert.equal(await s.n('outbox'), 0);
  assert.deepEqual(plain(await s.apply(N, [note('z', { title: 'Late' })])), quiet); assert.equal((await s.apply(N, [note('z', { title: 'Late', updated: 'z.2', data: { kind: 'note', body: '<p>more</p>' } })])).changed, 1); assert.equal(body(await s.named('Late')), '<p>more</p>'); assert.equal((await s.said()).filter((e) => e.say === 'Added “Late”').length, 1);
  // (read by two at once, it's still one)
  s.meanwhile(() => s.apply(N, [note('y')])); await s.apply(N, [note('y')]); await s.named('Note y');
  const many = await s.apply(N, Array.from({ length: 12 }, (_, i) => note(`m${i}`))); assert.deepEqual([many.added, many.late.length], [12, 12]); assert.equal((await s.said())[0]!.say, '12 things came late from Notes'); assert.equal((await s.named('Note m3')).because, undefined);
});
test('what came late says the same on its own page as in Changes: there’s no taking it back', async () => {
  const s = await moved('a'); await s.apply(N, [note('z', { title: 'Late' })]); await s.edit(await s.named('Note a'), { data: { body: '<p>Mine</p>' } }); await s.apply(N, [note('a', { updated: 'a.2', data: { kind: 'note', body: '<p>Theirs</p>' } })]);
  for (const title of ['Late', 'Note a (from before the move)']) { const b = (await s.named(title)).because!, e = (await s.said()).find((x) => x.id === b.journal)!; assert.deepEqual([b.by, b.undo, e.undo, e.reason], ['connector', false, 'cannot', 'It came from another service. Remove it instead.'], title); }
  // (but what the older one has changed since can be put back as it was, and both say so)
  await s.apply(N, [note('a', { updated: 'a.3', data: { kind: 'note', body: '<p>Theirs again</p>' } })]); const b = (await s.named('Note a (from before the move)')).because!; assert.deepEqual([b.undo, (await s.said()).find((x) => x.id === b.journal)!.undo], [true, 'can']); await s.core.ok(ada, 'journal.undo', { params: { id: b.journal! } }); assert.equal(body(await s.named('Note a (from before the move)')), '<p>Theirs</p>');
});
test('changed there and untouched here: 1.0’s is taken, as often as it changes', async () => {
  const s = await moved('a'), a = await s.named('Note a'); for (const n of [2, 3]) { const r = await s.apply(N, [note('a', { updated: `a.${n}`, title: `Note ${n}` })]); assert.deepEqual(plain(r), { ...quiet, changed: 1, late: [['a', a.id]] }); const i = await s.named(`Note ${n}`); assert.deepEqual([i.id, i.source, i.ref], [a.id, 'inflite', undefined]); }
  assert.deepEqual(plain(await s.apply(N, [note('a', { updated: 'a.3', title: 'Note 3' })])), quiet); assert.equal(await s.n('outbox'), 0);
});
test('changed there and here too: ours stays, and a note’s other words are kept beside it', async () => {
  const s = await moved('a'), a = await s.edit(await s.named('Note a'), { data: { body: '<p>Mine</p>' } }), theirs = (n: number) => note('a', { updated: `a.${n}`, data: { kind: 'note', body: `<p>Theirs ${n}</p>` } }), r = await s.apply(N, [theirs(2)]);
  const copy = await s.named('Note a (from before the move)'); assert.deepEqual([body(await s.named('Note a')), (await s.named('Note a')).version, body(copy), copy.source, copy.space, copy.links, copy.because?.title], ['<p>Mine</p>', a.version, '<p>Theirs 2</p>', 'inflite', 'me', [a.id], 'From before the move']); assert.deepEqual(plain(r), { ...quiet, added: 1, late: [['a', copy.id]] });
  // (the same again is no news, and another change of it there is the same copy, until somebody writes in that)
  assert.deepEqual(plain(await s.apply(N, [theirs(2)])), quiet); await s.apply(N, [theirs(3)]); let again = await s.named('Note a (from before the move)'); assert.deepEqual([again.id, body(again)], [copy.id, '<p>Theirs 3</p>']); again = await s.edit(again, { title: 'Both of ours' }); await s.apply(N, [theirs(4)]); assert.equal(body(await s.named('Both of ours')), '<p>Theirs 3</p>'); assert.equal(body(await s.named('Note a (from before the move)')), '<p>Theirs 4</p>');
  // (the same change made in both is no difference)
  assert.deepEqual(plain(await s.apply(N, [note('a', { updated: 'a.9', data: { kind: 'note', body: '<p>Mine</p>', checks: [] } })])), quiet);
});
test('a change there that leaves its words out keeps the ones already beside ours', async () => {
  const s = await moved('a'); await s.edit(await s.named('Note a'), { data: { body: '<p>Mine</p>' } }); await s.apply(N, [note('a', { updated: 'a.2', data: { kind: 'note', body: '<p>Theirs</p>', checks: [] } })]);
  // (a connector gives only what's new to it: here a line to tick, and not the words again)
  await s.apply(N, [note('a', { updated: 'a.3', data: { kind: 'note', checks: [{ id: 'c1', text: 'Milk', done: false }] } })]); const copy = await s.named('Note a (from before the move)'); assert.deepEqual([body(copy), (copy.data as { checks?: { text: string }[] }).checks?.map((x) => x.text), body(await s.named('Note a'))], ['<p>Theirs</p>', ['Milk'], '<p>Mine</p>']);
});
test('changed in both and read by two at once, there’s one copy and one line', async () => {
  const s = await moved('a', 'b'), theirs = [note('a', { updated: 'a.2', data: { kind: 'note', body: '<p>Theirs</p>' } })]; await s.edit(await s.named('Note a'), { data: { body: '<p>Mine</p>' } }); let did = s.meanwhile(() => s.apply(N, theirs)); await s.apply(N, theirs); assert.ok(did()); await s.named('Note a (from before the move)');
  await s.edit(await s.named('Note b'), { title: 'Mine' }); const renamed = [note('b', { updated: 'b.2', title: 'Theirs' })]; did = s.meanwhile(() => s.apply(N, renamed)); await s.apply(N, renamed); assert.ok(did()); assert.equal((await s.said()).filter((e) => /^Kept “Mine”/.test(e.say)).length, 1);
});
test('a note sealed as 1.0’s words for it arrive leaves none of them to read', async () => {
  for (const theirs of [{ title: 'Hush' }, { data: { kind: 'note' as const, body: '<p>Hush</p>' } }]) {
    const s = await moved('a'), a = await s.edit(await s.named('Note a'), { data: { body: '<p>Mine</p>' } }), did = s.meanwhile(() => s.edit(a, { data: { sealed: 'AAAA' } })); await s.apply(N, [note('a', { updated: 'a.2', ...theirs })]); assert.ok(did());
    assert.doesNotMatch(JSON.stringify([(await s.db.prepare('SELECT * FROM items').all()).results, (await s.db.prepare('SELECT * FROM journal').all()).results]), /Hush/); assert.deepEqual((await s.take(N)).map((x) => [x.did, x.item.ref]), [['removed', 'a']]); assert.equal(await s.n('guard'), 0);
  }
});
test('sealing the copy of what 1.0 had takes that from there too', async () => {
  const s = await moved('a'); await s.edit(await s.named('Note a'), { data: { body: '<p>Mine</p>' } }); await s.apply(N, [note('a', { updated: 'a.2', data: { kind: 'note', body: '<p>Hush</p>' } })]); await s.edit(await s.named('Note a (from before the move)'), { data: { sealed: 'AAAA' } });
  assert.deepEqual((await s.take(N)).map((x) => [x.did, x.item.ref]), [['removed', 'a']]); await s.apply(N, [note('a', { updated: 'a.3', data: { kind: 'note', body: '<p>Hush</p>' } })]); assert.deepEqual((await s.list()).map((i) => i.title).sort(), ['Note a', 'Sealed note']); assert.equal(body(await s.named('Note a')), '<p>Mine</p>');
});
test('changed in both, and not a note’s words: the history says what 1.0 had', async () => {
  const s = stage(); await s.apply(C, [event('e')]); await s.move(C, all('e')); const e = await s.edit(await s.named('Event e'), { title: 'Mine' }); assert.deepEqual(plain(await s.apply(C, [event('e', { updated: 'e.2', starts: '2026-12-24T11:00:00Z', ends: '2026-12-24T12:00:00Z', data: { location: 'New Road' } })])), quiet);
  const i = await s.named('Mine'); assert.deepEqual([i.version, i.starts], [e.version, '2026-12-23T09:00:00.000Z']); const [h] = await s.said(); assert.deepEqual([h!.say, h!.why, h!.item, h!.undo], ['Kept “Mine” as you have it, though it was changed in the older InFlite too', 'There, it has the title “Event e”, the time Thu 24 Dec, 11:00 to Thu 24 Dec, 12:00 and the place “New Road”.', e.id, 'cannot']);
  const told = (await s.said()).length; await s.apply(C, [event('e', { updated: 'e.2', starts: '2026-12-24T11:00:00Z', ends: '2026-12-24T12:00:00Z', data: { location: 'New Road' } })]); assert.equal((await s.said()).length, told, 'and says it once');
  // (of a note's title too, and sealing it takes that away with the rest)
  await s.apply(N, [note('a')]); await s.move(N, all('a')); const a = await s.edit(await s.named('Note a'), { title: 'Private' }); await s.apply(N, [note('a', { updated: 'a.2', title: 'Hush' })]); const rows = async () => JSON.stringify((await s.db.prepare('SELECT say, why, before, after FROM journal').all()).results); assert.match(await rows(), /Hush/); await s.edit(a, { data: { sealed: 'AAAA' } }); assert.doesNotMatch(await rows(), /Hush|Private/);
});
test('removed here: it stays removed, whatever 1.0 does with it', async () => {
  const s = await moved('a', 'b'), { journal } = await s.drop(await s.named('Note a')); assert.deepEqual(plain(await s.apply(N, [note('a')])), quiet); assert.deepEqual(plain(await s.apply(N, [note('a', { updated: 'a.2', title: 'Again' })])), quiet); assert.deepEqual(plain(await s.apply(N, [], { gone: ['a'] })), quiet); assert.equal((await s.list()).length, 1);
  await s.core.ok(ada, 'journal.undo', { params: { id: journal } }); assert.equal((await s.named('Note a')).source, 'inflite');
  // (and one that's gone for good isn't made again)
  await s.db.prepare("DELETE FROM items WHERE title = 'Note b'").run(); assert.deepEqual(plain(await s.apply(N, [note('b', { updated: 'b.2' })])), quiet);
});
test('gone there and untouched here: removed, and it can be put back; if 1.0 has it again, so has here', async () => {
  const s = await moved('a', 'b', 'c'), a = await s.named('Note a'); assert.deepEqual(plain(await s.apply(N, [], { gone: ['a', 'never'] })), { ...quiet, removed: 1 }); assert.equal((await s.list()).length, 2); const [h] = await s.said(); assert.deepEqual([h!.say, h!.by, h!.undo], ['Removed “Note a”', 'connector', 'can']);
  assert.deepEqual(plain(await s.apply(N, [note('a', { updated: 'a.2', title: 'Note a, back' })])), { ...quiet, added: 1, late: [['a', a.id]] }); assert.equal((await s.named('Note a, back')).id, a.id);
  await s.apply(N, [], { gone: ['b'] }); await s.core.ok(ada, 'journal.undo', { params: { id: (await s.said())[0]!.id } }); await s.apply(N, [], { gone: ['b'] }); await s.named('Note b');
});
test('gone there and changed here: it stays', async () => { const s = await moved('a', 'b'); await s.edit(await s.named('Note a'), { title: 'Mine' }); assert.deepEqual(plain(await s.apply(N, [], { gone: ['a'] })), quiet); await s.named('Mine'); });

test('what 1.0 says of something they’ve shared since is told to them alone', async () => {
  const s = stage(); await shared(s.env, 'spc_home', 'Home', [[ada, 'owner'], [maya, 'edit']]); await s.apply(C, [event('e')]); await s.apply(N, [note('a')]); await s.move(C, all('e')); await s.move(N, all('a')); await s.edit(await s.named('Event e'), { space: 'spc_home' }); await s.edit(await s.named('Note a'), { space: 'spc_home' });
  await s.apply(C, [event('e', { updated: 'e.2', data: { location: 'Clinic' } })]); await s.apply(N, [note('a', { updated: 'a.2', data: { kind: 'note', body: '<p>Clinic</p>' } })]); assert.match(JSON.stringify(await s.said()), /Clinic/); assert.equal(body(await s.named('Note a (from before the move)')), '<p>Clinic</p>');
  assert.doesNotMatch(JSON.stringify([await s.core.ok(maya, 'journal.list'), await s.core.ok(maya, 'items.list', { query: { limit: 100 } })]), /Clinic|before the move/);
});

/* ---- writes that nobody made ---- */
test('linked by the move, then changed in 1.0: the change is taken', async () => {
  const s = stage(), linked = note('a', { links: [`${C}:e`, 'inflite:itm_4f3a'] }); await s.apply(N, [linked, note('b')]); assert.deepEqual((await s.named('Note a')).links, ['itm_4f3a'], 'a file may be named before it comes'); await s.apply(C, [event('e')]); await s.move(N, all('a', 'b')); await s.move(C, all('e')); const e = await s.named('Event e'), told = (await s.said()).length;
  assert.deepEqual(plain(await s.apply(N, [linked])), quiet); assert.equal((await s.named('Note a')).links.length, 1, 'only when asked'); assert.deepEqual(plain(await s.apply(N, [linked], { links: true })), quiet); assert.deepEqual((await s.named('Note a')).links, ['itm_4f3a', e.id]); assert.equal((await s.said()).length, told); const v = (await s.named('Note a')).version; await s.apply(N, [linked], { links: true }); assert.equal((await s.named('Note a')).version, v);
  assert.equal((await s.apply(N, [{ ...linked, updated: 'a.2', title: 'Taken' } as Found])).changed, 1); assert.deepEqual((await s.named('Taken')).links, ['itm_4f3a', e.id]);
  // (and in a part that hasn't moved, it adds them without telling 1.0)
  await s.apply('gen1-people', [{ type: 'person', ref: 'p', title: 'Tom', data: {}, links: [`${N}:late`], updated: '1' }]); await s.apply(N, [note('late')]); await s.apply('gen1-people', [{ type: 'person', ref: 'p', title: 'Tom', data: {}, links: [`${N}:late`], updated: '1' }], { links: true }); assert.deepEqual((await s.named('Tom')).links, [(await s.named('Note late')).id]); assert.equal(await s.n('outbox'), 0);
});
test('only the first generation may name an item by its own id', async () => { const s = stage(); await s.apply('google', [event('e', { links: ['inflite:itm_4f3a'] })]); assert.deepEqual((await s.named('Event e')).links, []); });
test('a late note that links to a moved event finds it', async () => { const s = stage(); await s.apply(C, [event('e'), feed('1', 'Club')]); await s.apply(N, []); await s.move(C, all('e'), { own: ['feed:1'] }); await s.move(N, []); await s.apply(N, [note('z', { links: [`${C}:e`, `${C}:feed:1`] })]); assert.deepEqual((await s.named('Note z')).links, [(await s.named('Event e')).id, (await s.named('Event 1')).id]); });

/* ---- the brake ---- */
test('a list of one, of ten, and four of thirteen are kept and asked about; three of thirteen go', async () => {
  const refs = (n: number) => Array.from({ length: n }, (_, i) => `r${i}`); for (const [of, go, held] of [[1, 1, 1], [10, 10, 10], [13, 4, 4], [13, 3, 0], [2, 1, 0], [100, 20, 0], [100, 21, 21]] as const) {
    const s = await moved(...refs(of)), r = await s.apply(N, [], { gone: refs(go) }); assert.deepEqual([r.held, r.removed, (await s.list()).length], [held, held ? 0 : go, held ? of : of - go], `${go} of ${of}`); if (held) assert.equal((await s.apply(N, [])).held, held, 'and it’s said for as long as they are');
  }
});
test('a long list that’s suddenly empty loses none of it, though it’s said a part at a time', async () => {
  const s = stage(), refs = Array.from({ length: 2000 }, (_, i) => `r${i}`); await s.db.prepare("INSERT INTO items (id, type, title, space, owner, source, ref, data, mark, seq, created, updated) SELECT 'per_' || value, 'person', 'Tom', 'acc_ada', 'acc_ada', 'gen1-people', value, '{\"kind\":\"person\",\"emails\":[],\"phones\":[]}', '{\"u\":\"1\"}', 1, 1, 1 FROM json_each(?1)").bind(JSON.stringify(refs)).run(); await s.move('gen1-people', refs.map((r) => [r, '1']));
  let last; for (let i = 0; i < refs.length; i += 400) { last = await s.apply('gen1-people', [], { gone: refs.slice(i, i + 400) }); assert.equal(last.removed, 0); } assert.equal(last!.held, 2000);
});
test('three an hour isn’t a way round it, and neither is one that’s changed here', async () => {
  const refs = Array.from({ length: 13 }, (_, i) => `r${i}`), s = await moved(...refs); assert.equal((await s.apply(N, [], { gone: refs.slice(0, 3) })).removed, 3); assert.deepEqual(plain(await s.apply(N, [], { gone: refs.slice(3, 6) })), { ...quiet, held: 3 }); assert.deepEqual(plain(await s.apply(N, [], { gone: refs.slice(6, 7) })), { ...quiet, held: 4 }); assert.equal((await s.list()).length, 10);
  mock.timers.enable({ apis: ['Date'], now: Date.now() + 25 * 36e5 }); try { const t = await moved(...refs); await t.apply(N, [], { gone: refs.slice(0, 3) }); mock.timers.tick(25 * 36e5); assert.equal((await t.apply(N, [], { gone: refs.slice(3, 5) })).removed, 2, 'a day later it’s an ordinary removal'); } finally { mock.timers.reset(); }
  const u = await moved('a', 'b', 'c'); await u.edit(await u.named('Note a'), { title: 'Mine' }); assert.deepEqual(plain(await u.apply(N, [], { gone: ['a', 'b', 'c'] })), { ...quiet, held: 2 }, 'nothing at all is left there');
});
test('what was kept because they said so is never asked about again', async () => {
  const s = await moved('a', 'b', 'c', 'd'), gone = ['a', 'b', 'c', 'd']; assert.equal((await s.apply(N, [], { gone })).held, 4); assert.deepEqual(await s.core.ok(live, 'source.missing', { body: { connector: N, do: 'keep' } }), { count: 4 }); assert.deepEqual(plain(await s.apply(N, [], { gone })), quiet); assert.deepEqual(plain(await s.apply(N, [note('a', { updated: 'a.2', title: 'x' })])), quiet); assert.equal((await s.list()).length, 4); assert.deepEqual(await s.core.ok(live, 'source.missing', { body: { connector: N, do: 'remove' } }), { count: 0 });
});
test('removed because they said so, each can be put back; one they’ve changed since stays; one that turned up again isn’t asked about', async () => {
  const s = await moved('a', 'b', 'c', 'd'); await s.apply(N, [], { gone: ['a', 'b', 'c', 'd'] }); await s.edit(await s.named('Note b'), { title: 'Mine' }); assert.deepEqual(plain(await s.apply(N, [note('c')])), { ...quiet, held: 3 }); assert.deepEqual(await s.core.ok(live, 'source.missing', { body: { connector: N, do: 'remove' } }), { count: 2 }); assert.deepEqual((await s.list()).map((i) => i.title).sort(), ['Mine', 'Note c']);
  await s.core.ok(ada, 'journal.undo', { params: { id: (await s.said()).find((e) => e.say === 'Removed “Note a”')!.id } }); await s.named('Note a'); assert.equal((await s.apply(N, [])).held, 0);
  // (it was their word that did it, so it waits in the Bin like anything else they remove; and going back, the older one isn't told that what it lost has gone)
  const { items } = await s.core.ok(ada, 'bin.list'); assert.deepEqual(items.map((i) => [i.title, i.who]), [['Note d', undefined]]); await s.back(N); assert.deepEqual((await s.take(N)).map((x) => [x.did, x.item.title]).sort(), [['changed', 'Mine'], ['changed', 'Note a']]);
  const t = await moved('a', 'b', 'c', 'd'); await t.apply(N, [], { gone: ['a', 'b', 'c', 'd'] }); await t.core.ok(live, 'source.missing', { body: { connector: N, do: 'remove' } }); const bin = (await t.core.ok(ada, 'bin.list')).items; assert.equal(bin.length, 4); await t.core.ok(ada, 'bin.restore', { params: { id: bin.find((i) => i.title === 'Note c')!.id } }); await t.named('Note c');
  // (what stays there isn't brought back by the older one having it again)
  assert.deepEqual(plain(await t.apply(N, [note('a')])), quiet); assert.equal((await t.list()).length, 1);
});
test('before a part moves, the same is kept and counted, and only when that’s asked', async () => {
  const s = stage(), refs = ['a', 'b', 'c', 'd', 'e']; await s.apply(N, refs.map((r) => note(r))); assert.deepEqual(plain(await s.apply(N, [], { whole: true, batch: 'x', careful: true })), { ...quiet, held: 5 }); assert.equal((await s.list()).length, 5); assert.deepEqual(plain(await s.apply(N, [note('a'), note('b'), note('c')], { whole: true, batch: 'y', careful: true })), { ...quiet, removed: 2 }); assert.deepEqual(plain(await s.apply(N, [note('a')], { whole: true, batch: 'z', careful: true })), { ...quiet, held: 2 }, 'with what went today');
  assert.deepEqual(plain(await s.apply(N, [], { whole: true, batch: 'w' })), { ...quiet, removed: 3 });
  // (a calendar that only reads is its owner's to empty)
  await s.apply(C, [feed('1', 'Club')]); assert.equal((await s.apply(C, [], { whole: true, careful: true })).removed, 1);
});

/* ---- reminders ---- */
test('silencing 1.0’s reminder doesn’t take its alert away here', async () => {
  const s = stage(), due = '2026-12-24T09:00:00.000Z', on = task('t', { due, alert: due }), day = task('d', { due: '2026-12-24', alert: '2026-12-24T09:00:01.000Z' }); await s.apply(R, [on, day]); await s.move(R, all('t', 'd')); const alert = async (t: string) => (await s.named(t)).data as { due?: string; alert?: string; done?: string };
  // (told of the change InFlite made itself, there's nothing to take; and if it weren't, its silence still isn't theirs)
  await s.core.ok(live, 'source.mark', { body: { connector: R, marks: [['t', 't.1', 't.2']] } }); const silent = task('t', { due }, { updated: 't.2' }); assert.deepEqual(plain(await s.apply(R, [silent])), quiet); assert.deepEqual(plain(await s.apply(R, [task('t', { due }, { updated: 't.3' }), task('d', { due: '2026-12-24' }, { updated: 'd.2' })])), quiet); assert.deepEqual([(await alert('Task t')).alert, (await alert('Task d')).alert], [due, '2026-12-24T09:00:01.000Z']);
  await s.apply(R, [task('t', { due: '2026-12-25T10:30:00.000Z' }, { updated: 't.4' }), task('d', { due: '2026-12-26' }, { updated: 'd.3' })]); assert.deepEqual([(await alert('Task t')).alert, (await alert('Task d')).alert], ['2026-12-25T10:30:00.000Z', '2026-12-26T09:00:01.000Z'], 'it moves with the time it’s for'); await s.apply(R, [task('t', { due: '2026-12-25T10:30:00.000Z', done: '2026-12-22T10:00:00.000Z' }, { updated: 't.5' })]); assert.ok((await alert('Task t')).done);
  // (silenced by us and changed by them here: no line about 1.0)
  await s.edit(await s.named('Task d'), { title: 'Mine' }); const told = (await s.said()).length; await s.apply(R, [task('d', { due: '2026-12-26' }, { updated: 'd.4', title: 'Mine' })]); assert.equal((await s.said()).length, told);
});

test('finished here, gone back and moved again: 1.0 says of it only what it had from here, so nothing has changed and it can be undone', async () => {
  mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-23T12:00:00Z') });
  try {
    // (as gen1-reminders gives it: the day a month is said only when it isn’t the one it’s due on)
    const month = { every: 'month', interval: 1 } as const, rent = (due: string, n: number, day?: number) => task('t', { due, repeat: { ...month, ...day ? { day } : {} } }, { updated: `t.${n}` });
    for (const [was, next, day] of [['2026-12-31', '2027-01-31'], ['2027-01-31', '2027-02-28', 31], ['2027-02-28', '2027-03-31']] as const) {
      const s = stage(); await s.apply(R, [rent(was, 1, was === '2027-02-28' ? 31 : undefined)]); await s.move(R, all('t')); await s.edit(await s.named('Task t'), { data: { done: '2026-12-23T12:00:00Z' } }); await s.back(R); await s.sent(R); await s.apply(R, [rent(next, 2, day)]); await s.move(R, [['t', 't.2']]);
      const r = await s.apply(R, [rent(next, 3, day)]); assert.deepEqual(plain(r), quiet, next); const e = (await s.said()).find((x) => x.say.startsWith('Finished “Task t”')); assert.equal(((await s.core.ok(ada, 'journal.undo', { params: { id: e!.id } })).item!.data as { due: string }).due, was);
    }
  } finally { mock.timers.reset(); }
});

test('one for the 1st that’s put off to the 3rd this once is for the 1st again, and what 1.0 leaves unsaid of its day is no change', async () => {
  mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-23T12:00:00Z') });
  try {
    for (const timed of [false, true]) {
      // (nine in the evening in Auckland is another day in UTC when it’s nine in the morning there, and it’s their day that counts)
      const me = { ...ada, zone: 'Pacific/Auckland' }, s = stage(), on = (day: string) => timed ? new Date(`${day}T09:00:00+13:00`).toISOString() : day, data = async () => (await s.named('Task t')).data as { due: string; repeat: { day?: number } }, finish = async () => s.core.ok(me, 'items.change', { params: { id: (await s.named('Task t')).id }, body: { version: (await s.named('Task t')).version, data: { done: new Date().toISOString() } } }), rent = (due: string, n: number) => task('t', { due: on(due), repeat: { every: 'month', interval: 1 } }, { updated: `t.${n}` });
      await s.apply(R, [rent('2027-01-01', 1)]); await s.move(R, all('t')); await finish(); assert.equal((await data()).due, on('2027-02-01')); const told = (await s.said()).length;
      assert.deepEqual(plain(await s.core.ok({ ...live, zone: me.zone }, 'item.apply', { body: { connector: R, items: [rent('2027-02-01', 2)] } })), quiet); assert.equal((await s.said()).length, told);
      await s.edit(await s.named('Task t'), { data: { due: on('2027-02-03') } }); await finish(); assert.equal((await data()).due, on('2027-03-01'), 'and not the 3rd for ever');
    }
  } finally { mock.timers.reset(); }
});

/* ---- connected again ---- */
test('connecting a service again after keeping what it gave makes no second copies', async () => {
  const s = stage(), G = 'google', first = ['e1', 'e2', 'e3', 'e4', 'e5'].map((r) => event(r, { from: 'Home' })), end = () => s.core.ok(live, 'source.end', { body: { connector: G, keep: true } }); await s.apply(G, first, { whole: true }); const ids = new Map((await s.list()).map((i) => [i.title, i.id])); await s.drop(await s.named('Event e5')); await s.sent(G); await s.edit(await s.named('Event e4'), { title: 'Never sent' }); await end();
  await s.edit(await s.named('Event e2'), { title: 'Mine', data: { alerts: [30] } }); await s.drop(await s.named('Event e3'));
  const r = await s.apply(G, [event('e1', { from: 'Home', updated: 'e1.2', title: 'Event e1, moved on' }), ...first.slice(1)], { whole: true }); assert.deepEqual(plain(r), { ...quiet, changed: 1 }); const now = await s.list(); assert.deepEqual(now.map((i) => [i.title, i.id, i.source, i.ref]).sort(), [['Event e1, moved on', ids.get('Event e1'), G, 'e1'], ['Mine', ids.get('Event e2'), G, 'e2'], ['Never sent', ids.get('Event e4'), G, 'e4']]);
  assert.deepEqual((await s.take(G)).map((x) => [x.did, x.item.ref, x.item.title]).sort(), [['changed', 'e2', 'Mine'], ['changed', 'e4', 'Never sent']]); assert.equal(await s.n('came'), 2, 'the ones that were removed'); assert.deepEqual(plain(await s.apply(G, first, { whole: true })).added, 0);
});
test('a calendar that only reads, connected again, says what’s so, and what InFlite adds to it stays', async () => {
  const s = stage(), L = 'calendar-link~1a2b', f = (o = {}) => ({ ...event('x', { from: 'Club', updated: undefined, ...o }), readonly: true }) as Found; await s.apply(L, [f()], { whole: true }); await s.core.ok(live, 'source.end', { body: { connector: L, keep: true } }); const i = await s.edit(await s.named('Event x'), { title: 'Mine', data: { alerts: [30], location: 'Elsewhere' } }); await s.apply(L, [f({ title: 'Match' })], { whole: true });
  const n = await s.named('Match'); assert.deepEqual([n.id, n.readonly, n.source, n.data], [i.id, true, L, { location: 'High Street', alerts: [30] }]); assert.equal(await s.n('outbox'), 0); assert.equal((await s.said())[0]!.who, 'Your calendar');
});
test('a calendar kept under the one name there used to be is the same one, connected again under its own', async () => {
  const s = stage(), OLD = 'calendar-link', NEW = 'calendar-link~0123abcd', f = (r: string, o = {}) => ({ ...event(r, { from: 'Club', updated: undefined, ...o }), readonly: true }) as Found, three = ['a', 'b', 'c'].map((r) => f(r)); await s.apply(OLD, three, { whole: true }); await s.core.ok(live, 'source.end', { body: { connector: OLD, keep: true } });
  const a = await s.edit(await s.named('Event a'), { data: { alerts: [30] } }); await s.drop(await s.named('Event c')); assert.deepEqual(plain(await s.apply(NEW, [...three, f('d')], { whole: true })), { ...quiet, added: 1 });
  assert.deepEqual((await s.list()).map((i) => [i.title, i.source]).sort(), ['a', 'b', 'd'].map((x) => [`Event ${x}`, NEW])); const n = await s.named('Event a'); assert.deepEqual([n.id, (n.data as { alerts?: number[] }).alerts], [a.id, [30]]); assert.deepEqual((await s.db.prepare('SELECT ref FROM came').all()).results, [{ ref: 'c' }], 'only the one they removed, which stays that way'); assert.deepEqual(plain(await s.apply(NEW, [...three, f('d')], { whole: true })), quiet);
});
test('what was kept before this was remembered is known by being exactly the same', async () => {
  const s = stage(), G = 'google', two = [event('e1'), event('e2')]; await s.apply(G, two, { whole: true }); await s.core.ok(live, 'source.end', { body: { connector: G, keep: true } }); await s.db.prepare('DELETE FROM came').run(); const a = await s.edit(await s.named('Event e1'), { data: { alerts: [30] } }); await s.edit(await s.named('Event e2'), { data: { location: 'Elsewhere' } });
  const r = await s.apply(G, [...two, note('n', { links: ['e1'] })], { whole: true }); assert.equal(r.added, 2); const n = await s.named('Event e1'); assert.deepEqual([n.id, n.source, n.ref, (n.data as { alerts?: number[] }).alerts], [a.id, G, 'e1', [30]]); assert.deepEqual((await s.named('Note n')).links, [a.id]); assert.equal((await s.list()).filter((i) => i.title === 'Event e2').length, 2, 'one that’s different isn’t'); assert.equal(await s.n('outbox'), 0);
});
test('something of their own that’s only like what a calendar gives later stays their own', async () => {
  const s = stage(), G = 'google'; await s.apply(G, [event('e1')], { whole: true }); await s.make({ type: 'event', title: 'Event e2', starts: '2026-12-23T09:00:00Z', ends: '2026-12-23T10:00:00Z', data: { location: 'High Street' } }); const mine = async () => (await s.list()).filter((i) => i.title === 'Event e2').map((i) => i.source).sort();
  assert.equal((await s.apply(G, [event('e1'), event('e2')], { whole: true })).added, 1); assert.deepEqual(await mine(), ['gen1-calendar', G]); await s.apply(G, [event('e1')], { whole: true }); assert.deepEqual(await mine(), ['gen1-calendar']);
  // (InFlite's own is what could be taken for one that was kept)
  await s.db.prepare("UPDATE items SET source = 'inflite' WHERE title = 'Event e2' AND deleted IS NULL").run(); assert.equal((await s.apply(G, [event('e1'), event('e3'), event('x', { title: 'Event e2' })], { whole: true })).added, 2); assert.deepEqual(await mine(), [G, 'inflite']);
});
test('something kept, shared, and removed before they left isn’t made again', async () => {
  const s = stage(); await shared(s.env, 'spc_home', 'Home', [[maya, 'owner'], [ada, 'edit']]); await s.apply('google', [event('e1')]); await s.core.ok(live, 'source.end', { body: { connector: 'google', keep: true } }); await s.drop(await s.edit(await s.named('Event e1'), { space: 'spc_home' })); await s.core.ok(ada, 'spaces.leave', { params: { id: 'spc_home', account: ada.account } }); assert.equal((await s.apply('google', [event('e1', { updated: 'e1.2' })])).added, 0); assert.deepEqual(await s.list(), []);
});
test('something kept that’s with someone else now is theirs, and the calendar’s own is made again', async () => {
  const s = stage(); await s.apply('google', [event('e1')]); await s.core.ok(live, 'source.end', { body: { connector: 'google', keep: true } }); const i = await s.named('Event e1'); await s.db.prepare("UPDATE items SET owner = 'acc_tom', space = 'acc_tom' WHERE id = ?1").bind(i.id).run(); assert.equal((await s.apply('google', [event('e1', { updated: 'e1.2' })])).added, 1); assert.notEqual((await s.named('Event e1')).id, i.id); assert.equal((await s.row(i.id)).owner, 'acc_tom');
});
