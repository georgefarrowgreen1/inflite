// A part of someone's life moves here from the first generation, and back: all of it or none, once, and with nothing
// told twice or left behind to read.
import test from 'node:test'; import assert from 'node:assert/strict';
import type { Found } from '@inflite/contract'; import { maya, shared } from './scene.ts'; import { C, N, ada, all, event, feed, here, live, note, stage } from './older.ts';

/* ---- what bites ---- */
test('sealing a note that came from 1.0 still removes 1.0’s readable copy', async () => {
  const s = stage(); await s.apply(N, [note('a'), note('b')]); await s.move(N, all('a', 'b')); const a = await s.named('Note a'); assert.equal(a.source, 'inflite');
  await s.edit(a, { data: { sealed: 'AAAA' } }); const [c, ...more] = await s.take(N); assert.deepEqual([c?.did, c?.item.ref, c?.item.title, JSON.stringify(c?.item).includes('Words'), more.length], ['removed', 'a', '', false, 0]);
  assert.equal(await s.db.prepare("SELECT 1 FROM came WHERE ref = 'a'").first(), null, 'and nothing here says what it was'); assert.equal(JSON.stringify((await s.db.prepare('SELECT * FROM items').all()).results).includes('Words of a'), false); assert.equal((await s.row(a.id)).source, 'inflite');
  // (read again before that copy has gone, or after: it never comes back to be read here)
  await s.apply(N, [note('a', { updated: 'a.2', data: { kind: 'note', body: '<p>Words of a, again</p>' } })]); await s.core.ok(live, 'outbox.done', { body: { id: c!.id, ok: true } }); await s.apply(N, [note('a', { updated: 'a.3' })]); assert.equal((await s.list('document')).length, 2); assert.deepEqual(await s.take(N), []);
});
test('sealed at the moment notes move, or once they’ve gone back, the readable copy still goes', async () => {
  const s = stage(); await s.apply(N, [note('a')]); const a = await s.named('Note a'); s.meanwhile(() => s.move(N, all('a')), (n) => n > 5);
  const r = await s.core.call(ada, 'items.change', { params: { id: a.id }, body: { version: a.version, data: { sealed: 'AAAA' } } }); assert.ok(!r.ok && r.error.code === 'changed_elsewhere'); await s.edit(await s.named('Note a'), { data: { sealed: 'AAAA' } }); assert.deepEqual((await s.take(N)).map((x) => [x.did, x.item.ref]), [['removed', 'a']]);
  const t = stage(); await t.apply(N, [note('a')]); await t.move(N, all('a')); await t.back(N); await t.edit(await t.named('Note a'), { data: { sealed: 'AAAA' } }); assert.deepEqual((await t.take(N)).map((x) => [x.did, x.item.ref]), [['removed', 'a']]);
});
test('sealed once the older Notes is disconnected, it says the copy there can still be read, and what to do', async () => {
  const said = async (s: ReturnType<typeof stage>) => { const { id } = await s.named('Note a'); await s.edit(await s.named('Note a'), { data: { sealed: 'AAAA' } }); return (await s.said()).find((e) => e.item === id)!.say; }, STILL = 'Sealed a note. The older InFlite still has a copy that can be read.', end = (s: ReturnType<typeof stage>) => s.core.ok(live, 'source.end', { body: { connector: N, keep: true } });
  const s = stage(); await s.apply(N, [note('a'), note('b')]); await end(s); await s.make({ type: 'document', title: 'New', data: { kind: 'note' } }); assert.equal(await said(s), `${STILL} Delete it there, or connect Notes again and it goes.`); assert.ok((await s.take(N)).some((x) => x.did === 'removed' && x.item.ref === 'a'), 'and it’s still on its way, for when they do');
  // (once it has moved that way it can’t be connected again)
  const t = stage(); await t.apply(N, [note('a')]); await end(t); await t.move(N, [], { closed: true }); assert.equal(await said(t), `${STILL} Delete it there.`);
  // (where the copy does go, there's nothing to say: before moving, after it, and gone back)
  for (const how of ['before', 'here', 'back']) { const u = stage(); await u.apply(N, [note('a')]); if (how !== 'before') await u.move(N, all('a')); if (how === 'back') await u.back(N); assert.equal(await said(u), 'Sealed a note', how); }
});
test('a note kept from another service is sealed here for good: connecting that again doesn’t touch it', async () => {
  const s = stage(), words = note('x', { title: 'Plans' }); await s.apply('google', [words], { whole: true }); await s.core.ok(live, 'source.end', { body: { connector: 'google', keep: true } }); const i = await s.named('Plans'); await s.edit(i, { data: { sealed: 'AAAA' } });
  assert.deepEqual({ ...await s.apply('google', [{ ...words, updated: 'x.2' }], { whole: true }) }, { added: 0, changed: 0, removed: 0, held: 0, late: [] }); const r = await s.row(i.id); assert.deepEqual([r.sealed, r.source, r.ref], [1, 'inflite', null]); assert.equal(await s.n('outbox'), 0);
});
test('something removed before the move can be put back after it, and stays here', async () => {
  const s = stage(); await s.apply(N, [note('a'), note('b')]); const a = await s.named('Note a'), { journal } = await s.drop(a); await s.sent(N); assert.deepEqual(await s.move(N, all('b')), { ...here, here: 1 });
  assert.equal((await s.row(a.id)).source, 'inflite'); await s.core.ok(ada, 'journal.undo', { params: { id: journal } }); const n = await s.named('Note a'); assert.deepEqual([n.id, n.source, n.ref], [a.id, 'inflite', undefined]); assert.deepEqual(await s.take(N), []); assert.equal(await s.n('outbox'), 0);
});
test('a change made before the move can be undone after it, and 1.0 isn’t told', async () => {
  const s = stage(); await s.apply(N, [note('a')]); await s.edit(await s.named('Note a'), { title: 'Mine' }); await s.sent(N); await s.move(N, [['a', 'pushed']]); const e = (await s.said()).find((x) => x.say === 'Renamed “Note a” to “Mine”')!; assert.equal(e.undo, 'can'); await s.core.ok(ada, 'journal.undo', { params: { id: e.id } }); const i = await s.named('Note a'); assert.deepEqual([i.source, i.ref, await s.n('outbox')], ['inflite', undefined, 0]);
});
test('something kept as a service is disconnected, and removed before, is put back as InFlite’s own', async () => {
  const s = stage(); await s.apply('google', [event('e1'), event('e2')]); const i = await s.named('Event e1'), { journal } = await s.drop(i); await s.core.ok(live, 'source.end', { body: { connector: 'google', keep: true } }); await s.core.ok(ada, 'journal.undo', { params: { id: journal } }); assert.equal((await s.named('Event e1')).source, 'inflite'); assert.equal(await s.n('outbox'), 0);
});

/* ---- whose it is there ---- */
test('what was made here and given to the older one is told from what came from there', async () => {
  const s = stage(), made = async (connector: string) => (await s.core.ok(live, 'source.made', { query: { connector } })).refs; await s.apply(N, [note('a')]); assert.deepEqual(await made(N), []);
  await s.make({ type: 'document', title: 'Mine', data: { kind: 'note' } }); assert.deepEqual(await made(N), [], 'it hasn’t been given it yet'); await s.sent(N); const { ref } = await s.named('Mine'); assert.ok(ref); assert.deepEqual([await made(N), await made(C)], [[ref], []]);
  // (changed here since, one that came from there is still theirs. And one of ours that's removed is there until the older one has heard)
  await s.edit(await s.named('Note a'), { title: 'Changed' }); await s.sent(N); assert.deepEqual(await made(N), [ref]); await s.drop(await s.named('Mine')); assert.deepEqual(await made(N), [ref]);
});

/* ---- coming here ---- */
test('a part moves in one go, and every item keeps its id, links and history', async () => {
  const s = stage(); await s.apply(C, [event('e')]); const e = await s.named('Event e'); await s.apply(N, [note('a', { links: [`${C}:e`] }), note('b')]); const pull = async (since = '') => (await s.core.ok(ada, 'sync.pull', { query: { since } })).spaces.find((x) => x.space === 'me')!, { seq } = await pull(); const was = await s.list(), a = was.find((i) => i.title === 'Note a')!; assert.deepEqual(a.links, [e.id]); const history = async () => (await s.core.ok(ada, 'journal.list', { query: { item: a.id } })).entries.map((x) => x.id), before = await history();
  assert.deepEqual(await s.move(N, all('a', 'b')), { ...here, here: 2 }); const now = await s.list(); assert.deepEqual(now.map((i) => i.id).sort(), was.map((i) => i.id).sort()); const n = now.find((i) => i.id === a.id)!; assert.deepEqual([n.source, n.ref, n.links, n.data, n.version, n.updated], ['inflite', undefined, [e.id], a.data, a.version + 1, a.updated]); assert.deepEqual(await history(), before);
  assert.equal((await s.named('Event e')).source, C, 'and only that part'); assert.equal((await s.said())[0]!.say, 'Your notes live in InFlite now. 2 came across.'); assert.deepEqual((await s.core.ok(live, 'source.homes')).homes.map((h) => h.part), [N]); for (const t of ['wholes', 'guard', 'outbox']) assert.equal(await s.n(t), 0, t);
  assert.deepEqual((await pull(`me:${seq}`)).items.map((i) => [i.title, i.source]).sort(), [['Note a', 'inflite'], ['Note b', 'inflite']], 'and every device hears of it in the ordinary way');
});
test('nothing moves while a change is on its way there', async () => {
  const s = stage(); await s.apply(N, [note('a')]); await s.edit(await s.named('Note a'), { title: 'Mine' }); assert.deepEqual(await s.move(N, all('a')), { moved: false, here: 1, waiting: 1, differ: [] }); assert.equal((await s.named('Mine')).source, N); assert.equal(await s.n('came'), 0); assert.equal(await s.n('homes'), 0); assert.equal(await s.n('wholes'), 0);
  await s.sent(N); assert.deepEqual(await s.move(N, [['a', 'pushed']]), { ...here, here: 1 });
  // (nor if it's made as the move is)
  const t = stage(); await t.apply(N, [note('a')]); const did = t.meanwhile(async () => t.edit(await t.named('Note a'), { title: 'Mine' }), (n) => n > 8); assert.deepEqual(await t.move(N, all('a')), { moved: false, here: 1, waiting: 1, differ: [] }); assert.ok(did()); assert.equal((await t.named('Mine')).source, N); assert.equal(await t.n('homes'), 0);
});
test('a record there that isn’t here, or is at another version, stops it and says which', async () => {
  const s = stage(); await s.apply(N, [note('a'), note('b'), note('c')]); const no = (differ: string[]) => ({ moved: false, here: 3, waiting: 0, differ });
  assert.deepEqual(await s.move(N, all('a', 'b', 'c', 'd')), no(['d'])); assert.deepEqual(await s.move(N, all('a', 'b')), no(['c'])); assert.deepEqual(await s.move(N, [['a', 'a.2'], ...all('b', 'c')]), no(['a'])); assert.deepEqual(await s.move(N, all('a', 'b', 'c'), { hurt: 1 }), no([])); assert.deepEqual(await s.move(N, all('a', 'b', 'c'), { own: ['feed:x'] }), no(['feed:x']));
  assert.deepEqual([await s.n('homes'), await s.n('came'), await s.n('wholes')], [0, 0, 0]); assert.deepEqual(new Set((await s.list()).map((i) => i.source)), new Set([N]));
  // (what they removed here isn't missing, though it's still there; and what they've been asked about, and kept, is theirs)
  await s.drop(await s.named('Note b')); await s.sent(N); assert.deepEqual(await s.move(N, all('a', 'b'), { keep: true }), { ...here, here: 2 }); await s.apply(N, [note('b', { updated: 'b.9' }), note('c', { updated: 'c.9', title: 'Not this' })]); assert.deepEqual((await s.list()).map((i) => i.title).sort(), ['Note a', 'Note c']);
});
test('moving twice is the same as once', async () => {
  const s = stage(); await s.apply(N, [note('a'), note('b')]); const once = await s.move(N, all('a', 'b')), seq = await s.db.prepare('SELECT max(seq) n FROM items').first('n'), told = (await s.said()).length; await s.make({ type: 'document', title: 'New', data: { kind: 'note' } });
  assert.deepEqual(await s.move(N, all('a', 'b')), once); assert.deepEqual(await s.move(N, [], { closed: true }), once); assert.equal((await s.said()).length, told + 1); assert.equal(await s.db.prepare("SELECT seq n FROM items WHERE title = 'Note b'").first('n'), seq);
  // (and asked for by two at once)
  const t = stage(); await t.apply(N, [note('a')]); t.meanwhile(() => t.move(N, all('a')), (n) => n > 8); assert.deepEqual(await t.move(N, all('a')), { ...here, here: 1 }); assert.equal((await t.said()).filter((e) => /live in InFlite now/.test(e.say)).length, 1);
});
test('thousands move at once', async () => {
  const s = stage(), refs = Array.from({ length: 6000 }, (_, i) => `${i}`.padStart(300, 'r')); for (let i = 0; i < refs.length; i += 500) await s.apply('gen1-people', refs.slice(i, i + 500).map((ref) => ({ type: 'person', ref, title: 'Tom', data: {}, updated: '1' })));
  assert.deepEqual(await s.move('gen1-people', refs.map((r) => [r, '1'])), { ...here, here: 6000 }); assert.equal(await s.n('came'), 6000); assert.equal((await s.said())[0]!.say, 'Your contacts live in InFlite now. 6,000 came across.');
});
test('a note made at the very moment of the switch lives here', async () => {
  const s = stage(); await s.apply(N, [note('a')]); const did = s.meanwhile(() => s.move(N, all('a'))); const n = await s.make({ type: 'document', title: 'New', data: { kind: 'note', body: '<p>x</p>' } }); assert.ok(did()); assert.deepEqual([n.source, (await s.named('New')).source], ['inflite', 'inflite']); assert.equal(await s.n('outbox'), 0);
});
test('a change made at the very moment of the switch is merged, never sent to 1.0', async () => {
  const s = stage(); await s.apply(N, [note('a')]); const a = await s.named('Note a'); s.meanwhile(() => s.move(N, all('a'))); const r = await s.core.call(ada, 'items.change', { params: { id: a.id }, body: { version: a.version, title: 'Mine' } }); assert.ok(!r.ok && r.error.code === 'changed_elsewhere'); assert.equal(r.error.current, a.version + 1);
  // (which their device merges, and sends again)
  assert.equal((await s.edit(await s.named('Note a'), { title: 'Mine' })).source, 'inflite'); assert.equal(await s.n('outbox'), 0);
});
test('a read that was under way as it moved makes nothing at the old place', async () => {
  const s = stage(); await s.apply(N, [note('a')]); const did = s.meanwhile(() => s.move(N, all('a'))); await s.apply(N, [note('a', { updated: 'a.2', title: 'Renamed' }), note('z')]); assert.ok(did()); assert.deepEqual((await s.list()).map((i) => [i.title, i.source]).sort(), [['Note z', 'inflite'], ['Renamed', 'inflite']]);
});
test('a part they’d disconnected brings nothing, and new things live here', async () => {
  const s = stage(); await s.make({ type: 'document', title: 'Never sent', data: { kind: 'note' } }); assert.equal(await s.n('outbox'), 1); assert.deepEqual(await s.move(N, [], { closed: true }), { ...here, here: 0 }); assert.equal(await s.n('outbox'), 0); assert.equal((await s.named('Never sent')).source, 'inflite'); assert.equal((await s.make({ type: 'document', title: 'New', data: { kind: 'note' } })).source, 'inflite');
  assert.equal((await s.said()).some((e) => e.say === 'New notes live in InFlite now.'), true); assert.deepEqual((await s.core.ok(live, 'source.homes')).homes[0]!.was, { here: 0, closed: true });
  // (and back again there's nothing to give, but new ones go there)
  assert.deepEqual(await s.back(N), { sent: 0, kept: 0, turns: 1 }); assert.equal((await s.make({ type: 'document', title: 'Newer', data: { kind: 'note' } })).source, N); assert.equal((await s.named('New')).source, 'inflite');
});
test('an account that’s deleted leaves no homes and no memory of refs', async () => {
  const s = stage(); await s.apply(N, [note('a')]); await s.move(N, all('a')); await s.core.ok({ ...ada, via: 'system' }, 'core.remove'); assert.deepEqual([await s.n('homes'), await s.n('came'), await s.n('items')], [0, 0, 0]);
});

/* ---- calendars ---- */
test('an imported calendar read again after the switch makes and changes nothing', async () => {
  const s = stage(), club = [feed('1', 'Club', { title: 'Match' }), feed('2', 'Club', { title: 'Social' })]; await s.apply(C, [event('e'), ...club]); assert.deepEqual(await s.move(C, all('e'), { own: ['feed:1', 'feed:2'] }), { ...here, here: 1 });
  const quiet = async (why: string, titles = ['Event e', 'Match', 'Social']) => { assert.deepEqual((await s.list('event')).map((i) => i.title).sort(), titles, why); }, nothing = { added: 0, changed: 0, removed: 0, held: 0, late: [] };
  assert.deepEqual({ ...await s.apply(C, club.map((f) => ({ ...f, title: `${f.title} (moved)` }))) }, nothing); await quiet('read again'); let m = await s.named('Match'); assert.deepEqual([m.source, m.readonly], ['inflite', undefined]); m = await s.edit(m, { title: 'Match at home', starts: '2026-12-24T09:00:00Z' });
  assert.deepEqual({ ...await s.apply(C, club) }, nothing); assert.deepEqual({ ...await s.apply(C, [], { gone: ['feed:1', 'feed:2'] }) }, nothing); await quiet('no longer listed', ['Event e', 'Match at home', 'Social']);
  await s.back(C); assert.equal((await s.named('Event e')).source, C); assert.deepEqual({ ...await s.apply(C, club) }, nothing); assert.deepEqual({ ...await s.apply(C, [], { gone: ['feed:2'] }) }, nothing); await quiet('gone back', ['Event e', 'Match at home', 'Social']); m = await s.edit(m, { title: 'Match' }); assert.deepEqual([m.source, await s.n('outbox')], ['inflite', 0]);
  // (and it moves again with them as they are)
  assert.deepEqual(await s.move(C, all('e'), { own: ['feed:1', 'feed:2'] }), { ...here, here: 1 }); assert.deepEqual({ ...await s.apply(C, club) }, nothing); await quiet('moved again'); await s.drop(await s.named('Social')); assert.deepEqual({ ...await s.apply(C, club) }, nothing); await quiet('and one removed', ['Event e', 'Match']);
});
test('a linked calendar with the same name as an imported one isn’t taken with it', async () => {
  const s = stage(); await s.apply(C, [feed('1', 'Club', { title: 'Imported' }), feed('2', 'Club', { title: 'Linked' })]); assert.deepEqual(await s.move(C, [], { own: ['feed:1'] }), { ...here, here: 0 }); const l = await s.named('Linked'); assert.deepEqual([l.source, l.readonly, (await s.named('Imported')).source], [C, true, 'inflite']);
  await s.apply(C, [feed('2', 'Club', { title: 'Linked, later' }), feed('3', 'Club', { title: 'Another' })]); assert.deepEqual([(await s.named('Linked, later')).id, (await s.named('Another')).source], [l.id, C]); await s.apply(C, [], { gone: ['feed:2', 'feed:3'] }); assert.deepEqual((await s.list('event')).map((i) => i.title), ['Imported'], 'its own calendar takes them away, without asking');
});
test('a feed’s events can still be linked and given an alert after the calendar has moved', async () => {
  const s = stage(); await s.apply(C, [event('e'), feed('1', 'School')]); await s.move(C, all('e')); const f = await s.named('Event 1'), n = await s.edit(f, { links: [(await s.named('Event e')).id], data: { alerts: [30] } }); assert.deepEqual([n.links.length, (n.data as { alerts?: number[] }).alerts, n.readonly, n.source], [1, [30], true, C]); assert.equal(await s.n('outbox'), 0);
});

const L = 'calendar-link~1a2b', stuck = async (s: ReturnType<typeof stage>, say: string, why: RegExp) => { const e = (await s.said()).find((x) => x.say === say)!; assert.equal(e.undo, 'cannot', say); assert.match(e.reason!, why); await assert.rejects(s.core.ok(ada, 'journal.undo', { params: { id: e.id } }), /cannot/); };
test('what a feed says it has let go of isn’t put back by an undo: it’s here from its own address already, and nothing of it is written anywhere', async () => {
  const s = stage(), xmas = { title: 'Christmas Day', starts: undefined, ends: undefined, allDay: '2026-12-25' }, bank = feed('1', 'Bank holidays', xmas); await s.apply(C, [event('e'), bank]); await s.move(C, all('e')); await s.apply(L, [{ ...bank, ref: 'x1' }], { whole: true }); await s.apply(C, [], { gone: ['feed:1'] });
  const same = async (why: string) => { await stuck(s, 'Removed “Christmas Day”', /^It came from a calendar you follow (by its link|in the older InFlite), and can’t be put back from here\.$/); await s.named('Christmas Day'); assert.equal(await s.n('outbox'), 0, why); assert.deepEqual((await s.core.ok(ada, 'bin.list')).items, [], why); };
  await same('moved'); await stuck(s, 'Your calendar lives in InFlite now. 1 came across.', /nothing to put back/); assert.equal((await s.named('Christmas Day')).source, L);
  // (and once either has been disconnected, and what it gave is theirs)
  for (const connector of [C, L]) { await s.core.ok(live, 'source.end', { body: { connector, keep: true } }); await same(`${connector} disconnected`); }
});
test('the same for a feed that’s been disconnected, kept or not; and what a calendar they can change let go of can still be put back', async () => {
  for (const keep of [true, false]) { const s = stage(); await s.apply(L, [feed('1', 'Club'), feed('2', 'Club')], { whole: true }); await s.apply(L, [feed('2', 'Club')], { whole: true }); await stuck(s, 'Removed “Event 1”', /can’t be put back from here/); await s.core.ok(live, 'source.end', { body: { connector: L, keep } }); await stuck(s, keep ? 'Removed “Event 1”' : 'Changed something from a service you’ve disconnected', keep ? /can’t be put back from here/ : /wasn’t kept/); assert.equal((await s.list()).length, keep ? 1 : 0); }
  const s = stage(); await s.apply('google', [event('e')]); await s.apply('google', [], { gone: ['e'] }); await s.core.ok(ada, 'journal.undo', { params: { id: (await s.said())[0]!.id } }); assert.deepEqual((await s.take('google')).map((x) => x.did), ['made']);
});
test('a feed’s event they removed while it was theirs comes out of the Bin, or back by an undo, as the feed’s own, and the older InFlite is told of neither', async () => {
  for (const how of ['bin', 'undo']) {
    const s = stage(), both = [event('e'), feed('1', 'Club')]; await s.apply(C, both); await s.core.ok(live, 'source.end', { body: { connector: C, keep: true } }); const { id } = await s.named('Event 1'), { journal } = await s.drop(await s.named('Event 1')); await s.apply(C, both); await s.move(C, all('e')); assert.equal((await s.back(C)).sent, 0); assert.deepEqual(await s.take(C), [], 'its going isn’t sent');
    await (how === 'bin' ? s.core.ok(ada, 'bin.restore', { params: { id } }) : s.core.ok(ada, 'journal.undo', { params: { id: journal } })); const i = await s.named('Event 1'); assert.deepEqual([i.source, i.ref, i.readonly, await s.n('outbox')], [C, 'feed:1', true, 0], how); await s.apply(C, both); assert.equal((await s.named('Event 1')).id, id, 'read again, it’s the same one');
  }
});
test('a booking InFlite’s own reading of mail took away can still be put back, once, and taken out again: it’s nowhere else, and nobody’s told', async () => {
  const s = stage(), table = { ...event('booking:1', { title: 'Table at Nonna' }), readonly: true } as Found; await s.apply('mail', [table]); await s.apply('mail', [], { gone: ['booking:1'] }); const undo = (id: string) => s.core.ok(ada, 'journal.undo', { params: { id } });
  const [off, on] = await s.said(); assert.deepEqual([off!.say, off!.undo], ['Removed “Table at Nonna”', 'can']); await undo(off!.id); const i = await s.named('Table at Nonna'); assert.deepEqual([i.source, i.ref, i.readonly, await s.n('outbox')], ['mail', 'booking:1', true, 0]); await assert.rejects(undo(off!.id), /already_done/); await undo(on!.id); assert.equal((await s.list()).length, 0);
});
test('what someone else shared from a feed isn’t put back by anyone it was shared with either', async () => {
  const s = stage(); await shared(s.env, 'spc_home', 'Home', [[ada, 'owner'], [maya, 'edit']]); await s.apply(C, [event('e'), feed('1', 'Club')]); await s.edit(await s.named('Event 1'), { space: 'spc_home' }); await s.apply(C, [], { gone: ['feed:1'] });
  for (const who of [ada, maya]) { const e = (await s.core.ok(who, 'journal.list')).entries.find((x) => x.say === 'Removed “Event 1”')!; assert.equal(e.undo, 'cannot'); await assert.rejects(s.core.ok(who, 'journal.undo', { params: { id: e.id } }), /cannot/); } assert.equal(await s.n('outbox'), 0);
});
test('a feed’s event kept when it was disconnected is still theirs after going back, however they’ve left it, and the older InFlite isn’t told to remove it', async () => {
  for (const how of ['untouched', 'renamed', 'repeating', 'shared']) {
    const s = stage(), e = event('e'), one = feed('1', 'Club'); await s.apply(C, [e, one]); await s.core.ok(live, 'source.end', { body: { connector: C, keep: true } }); let i = await s.named('Event 1');
    if (how === 'renamed') i = await s.edit(i, { title: 'Ours' }); if (how === 'repeating') i = await s.edit(i, { data: { repeat: { every: 'year' } } }); if (how === 'shared') { await shared(s.env, 'spc_home', 'Home', [[ada, 'owner'], [maya, 'edit']]); i = await s.edit(i, { space: 'spc_home' }); }
    await s.apply(C, [e]); await s.move(C, all('e')); assert.equal((await s.back(C)).sent, 0, how); assert.deepEqual(await s.take(C), [], how);
    // (nor does it go with the feed, or come twice from it)
    await s.apply(C, [e], { whole: true }); assert.equal((await s.named(i.title)).id, i.id, how); await s.apply(C, [e, one], { whole: true }); assert.equal((await s.list()).length, 2, how); assert.equal((await s.named(i.title)).source, 'inflite', how);
  }
});
test('one an undo had already put on its way to the older InFlite, before that was mended, doesn’t go', async () => {
  const s = stage(); await s.apply(C, [event('e'), feed('1', 'Club')]); const { id } = await s.named('Event 1'); await s.db.batch([s.db.prepare('UPDATE items SET ref = NULL, mark = NULL WHERE id = ?1').bind(id), s.db.prepare("INSERT INTO outbox (id, account, connector, item, did, version, due, at) VALUES ('out_1', ?1, ?2, ?3, 'made', 1, 0, 0)").bind(ada.account, C, id)]);
  await s.edit(await s.named('Event e'), { title: 'Mine' }); assert.deepEqual((await s.take(C)).map((x) => x.item.title), ['Mine']);
});

/* ---- going back ---- */
test('going back gives each item its old ref, and sends only what changed', async () => {
  const s = stage(); await s.apply(N, ['a', 'b', 'c', 'd'].map((r) => note(r))); await s.move(N, all('a', 'b', 'c', 'd')); const b = await s.named('Note b'); await s.edit(b, { title: 'B, mine' }); await s.drop(await s.named('Note c')); const fresh = await s.make({ type: 'document', title: 'New', data: { kind: 'note', body: '<p>new</p>' } }), brief = await s.make({ type: 'document', title: 'Made and removed', data: { kind: 'note' } }); await s.drop(brief);
  await s.core.ok(live, 'source.mark', { body: { connector: N, marks: [['a', 'a.1', 'a.2'], ['d', 'wrong', 'd.2']] } }); const r = await s.back(N, 2); assert.equal(r.sent, 3); assert.ok(r.turns >= 3, 'some at a time');
  const at = async (t: string) => { const x = await s.row((await s.named(t)).id); return [x.source, x.ref, JSON.parse(x.mark ?? '{}').u]; }; assert.deepEqual([await at('Note a'), await at('B, mine'), await at('Note d'), await at('New')], [[N, 'a', 'a.2'], [N, 'b', 'b.1'], [N, 'd', 'd.1'], [N, null, undefined]]);
  assert.deepEqual((await s.take(N)).map((x) => [x.did, x.item.ref, x.item.title, x.before]).sort(), [['changed', 'b', 'B, mine', undefined], ['made', undefined, 'New', undefined], ['removed', 'c', 'Note c', undefined]].sort()); assert.equal((await s.named('New')).id, fresh.id); assert.equal(await s.n('came'), 0);
  assert.equal((await s.said())[0]!.say, 'Your notes live in the older InFlite again. 3 changes made here are on the way there.'); assert.deepEqual(await s.back(N), { sent: 0, kept: 0, turns: 1 }); assert.deepEqual((await s.core.ok(live, 'source.homes')).homes, []);
  // (and as if nothing had happened, the same read again is no news)
  assert.deepEqual({ ...await s.apply(N, [note('a', { updated: 'a.2' }), note('d'), note('c', { updated: 'c.7' })]) }, { added: 0, changed: 0, removed: 0, held: 0, late: [] });
});
test('going back keeps here what 1.0 can’t hold, and takes its old copy away', async () => {
  const s = stage(); await shared(s.env, 'spc_home', 'Home', [[ada, 'owner'], [maya, 'edit']]); await s.apply(C, [event('e1'), event('e2')]); await s.move(C, all('e1', 'e2')); const e = await s.edit(await s.named('Event e1'), { data: { repeat: { every: 'week' } } }); await s.edit(await s.named('Event e2'), { space: 'spc_home' }); await s.make({ type: 'event', title: 'Weekly', starts: '2026-12-25T09:00:00Z', data: { repeat: { every: 'week', interval: 1 } } });
  const r = await s.back(C); assert.deepEqual([r.sent, r.kept], [2, 3]); for (const t of ['Event e1', 'Event e2', 'Weekly']) assert.equal((await s.named(t)).source, 'inflite', t); assert.deepEqual((await s.take(C)).map((x) => [x.did, x.item.ref, x.item.title]).sort(), [['removed', 'e1', ''], ['removed', 'e2', '']]); assert.match((await s.said())[0]!.say, /3 it has no place for stayed here\.$/);
  await s.apply(C, [event('e1', { updated: 'e1.5' })]); assert.equal((await s.named('Event e1')).id, e.id, 'and it doesn’t come back as a second one');
});
test('something shared and then removed stays removed once things go back, though its space has closed or they’ve left it', async () => {
  for (const how of ['spaces.remove', 'spaces.leave'] as const) {
    const s = stage(); await shared(s.env, 'spc_home', 'Home', how === 'spaces.remove' ? [[ada, 'owner'], [maya, 'edit']] : [[maya, 'owner'], [ada, 'edit']]); await s.apply(C, [event('e1'), event('e2')]); await s.move(C, all('e1', 'e2')); await s.drop(await s.edit(await s.named('Event e1'), { space: 'spc_home' })); await (how === 'spaces.remove' ? s.core.ok(ada, how, { params: { id: 'spc_home' } }) : s.core.ok(ada, how, { params: { id: 'spc_home', account: ada.account } }));
    // (a space that closes leaves it in their own Bin, by its name)
    assert.equal((await s.back(C)).sent, 1, how); assert.deepEqual((await s.take(C)).map((x) => [x.did, x.item.ref, x.item.title]), [['removed', 'e1', how === 'spaces.remove' ? 'Event e1' : '']]); await s.apply(C, [event('e1', { updated: 'e1.2' })]); assert.deepEqual((await s.list()).map((i) => i.title), ['Event e2']);
  }
});
test('what 1.0 said had gone, and they were never asked about, stays theirs when the rest goes back', async () => {
  const s = stage(); await s.apply(N, ['a', 'b', 'c', 'd'].map((r) => note(r))); await s.move(N, all('a', 'b', 'c', 'd')); assert.equal((await s.apply(N, [], { gone: ['a', 'b', 'c', 'd'] })).held, 4); await s.apply(N, [note('d')]); assert.equal((await s.back(N)).sent, 0); assert.deepEqual((await s.list()).map((i) => [i.title, i.source]).sort(), [['Note a', 'inflite'], ['Note b', 'inflite'], ['Note c', 'inflite'], ['Note d', N]]);
  await s.apply(N, [note('d')], { whole: true }); assert.equal((await s.list()).length, 4, 'and nothing after that takes them'); await s.apply(N, [note('a', { updated: 'a.2' })]); await s.named('Note a');
});
test('a note made or changed while things are going back isn’t missed', async () => {
  const s = stage(); await s.apply(N, [note('a'), note('b')]); await s.move(N, all('a', 'b')); const r = await s.core.ok(live, 'source.back', { body: { connector: N, limit: 1 } }); assert.deepEqual(r, { left: 1, sent: 0, kept: 0 }); assert.equal((await s.make({ type: 'document', title: 'New', data: { kind: 'note' } })).source, N); await s.edit(await s.named('Note b'), { title: 'B' });
  s.meanwhile(async () => s.edit(await s.named('B'), { title: 'B again' }), (n) => n > 4); await s.back(N); assert.deepEqual((await s.take(N)).map((x) => [x.did, x.item.title]).sort(), [['changed', 'B again'], ['made', 'New']]);
});

/* ---- a calendar by another way ---- */
test('what they’d put on a calendar’s events goes with it, and what has no match is counted', async () => {
  const s = stage(), L = 'calendar-link~1a2b'; await shared(s.env, 'spc_home', 'Home', [[ada, 'owner'], [maya, 'edit']]); const at = (d: string) => ({ starts: `2026-12-${d}T09:00:00Z`, ends: `2026-12-${d}T10:00:00Z` });
  await s.apply(C, [feed('1', 'Club', { title: 'Match', ...at('23') }), feed('2', 'Club', { title: 'Swimming', ...at('24') }), feed('3', 'Club', { title: 'Social', ...at('25') }), feed('4', 'Club', { title: 'Plain', ...at('25') }), feed('5', 'School', { title: 'Match', ...at('23') })]); await s.apply(N, [note('a', { links: [`${C}:feed:1`] })]); await s.move(N, all('a')); await s.move(C, []);
  const old = async (title: string) => (await s.list('event')).find((i) => i.title === title && i.source === C)!; const tom = await s.make({ type: 'person', title: 'Tom', data: {} }), task = await s.make({ type: 'task', title: 'Boots', data: { from: (await old('Match')).id } });
  const rows = (await s.db.prepare("SELECT id FROM items WHERE title = 'Match' AND chip = 'Club'").first<{ id: string }>())!, match = (await s.list('event')).find((i) => i.id === rows.id)!; await s.edit(task, { data: { from: match.id } }); await s.edit(match, { data: { alerts: [30], leave: '2026-12-23T08:20:00Z', people: [tom.id] }, links: [tom.id], space: 'spc_home' }); await s.edit(await old('Swimming'), { data: { alerts: [60] } }); await s.edit(await old('Social'), { data: { alerts: [10] } });
  await s.apply(L, [{ ...feed('x', 'Club', { title: 'Match', ...at('23') }), ref: 'x' }, { ...feed('y', 'Club', { title: 'Swimming', starts: '2026-11-05T09:00:00Z', ends: '2026-11-05T10:00:00Z', data: { repeat: { every: 'week', interval: 1 } } }), ref: 'y' }], { whole: true }); const said = (await s.said()).length;
  assert.deepEqual(await s.core.ok(live, 'source.carry', { body: { from: C, chip: 'Club', to: L } }), { carried: 2, left: 1 }); const now = (await s.list('event')), m = now.find((i) => i.source === L && i.title === 'Match')!, w = now.find((i) => i.source === L && i.title === 'Swimming')!, d = m.data as { alerts?: number[]; leave?: string; people?: string[] };
  assert.deepEqual([d.alerts, d.leave, d.people, m.links, m.space, (w.data as typeof d).alerts], [[30], '2026-12-23T08:20:00.000Z', [tom.id], [tom.id], 'spc_home', [60]]); const o = now.find((i) => i.id === match.id)!; assert.deepEqual([o.links, o.space, (o.data as typeof d).alerts, (o.data as typeof d).leave], [[], 'me', undefined, undefined], 'nothing rings twice');
  assert.deepEqual([(await s.named('Note a')).links, ((await s.named('Boots')).data as { from?: string }).from], [[m.id], m.id]); assert.equal((await s.said()).length, said); assert.deepEqual(await s.core.ok(live, 'source.carry', { body: { from: C, chip: 'Club', to: L } }), { carried: 0, left: 1 }); assert.deepEqual((now.find((i) => i.id !== match.id && i.source === C && i.title === 'Match')!.data as typeof d).alerts, undefined);
  // (the note was given that link by the move, and by nobody: 1.0's next change of it is still taken)
  await s.apply(N, [note('a', { updated: 'a.2', title: 'Note a, later' })]); assert.deepEqual((await s.named('Note a, later')).links, [m.id]);
});
test('a file kept in InFlite is nobody else’s to be told of', async () => { const s = stage(), d = await s.make({ type: 'place', title: 'Lewes', data: { lat: 50.8, lon: 0 } }); await s.db.prepare("UPDATE items SET source = 'file' WHERE id = ?1").bind(d.id).run(); await s.edit(await s.named('Lewes'), { title: 'Lewes station' }); assert.equal(await s.n('outbox'), 0); });
