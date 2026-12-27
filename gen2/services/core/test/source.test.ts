// One source giving what another gave (../src/source.ts): what the first generation's Mail had put in someone's Day is
// given by ours once their mailbox has moved, each thing once and as they'd left it, and the other way about.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import type { Found, Item } from '@inflite/contract';
import { ada, live, stage } from './older.ts'; import { shared, tom } from './scene.ts';
const DAY = 'gen1-day', at = '2026-12-21T09:00:00.000Z', day = '2026-12-21';
const from = { readonly: true, from: 'From your mail' }, booking = (ref: string, starts: string, o: Partial<Extract<Found, { type: 'event' }>> = {}): Found => ({ type: 'event', ref: `booking:${ref}`, title: `Booking ${ref}`, starts, data: { location: 'High Street' }, ...from, ...o });
const bill = (ref: string, due?: string): Found => ({ type: 'money', ref: `bill:${ref}`, title: `Bill ${ref}`, data: { kind: 'bill', amount: -4210, currency: 'GBP', payee: `Bill ${ref}`, ...(due ? { due } : {}) }, ...from }), parcel = (ref: string, on: string): Found => ({ type: 'event', ref: `parcel:${ref}`, title: `Parcel ${ref}`, allDay: on, data: {}, ...from });
const soon = booking('soon', '2026-12-23T19:00:00Z', { ends: '2026-12-23T21:00:00Z' }), past = booking('past', '2026-04-02T09:00:00Z'), long = booking('long', '2026-12-20T15:00:00Z', { ends: '2026-12-23T10:00:00Z' });
/** Someone whose Day the first generation's Mail has filled, and who's added to it. */
async function filled(items: Found[] = [soon, past, long, bill('due', '2026-12-28'), bill('none'), parcel('p1', '2026-12-22')]) {
  const s = stage(); await s.apply(DAY, items); const note = await s.make({ type: 'document', title: 'Seats', data: { kind: 'note', body: 'Row F' } }), row = async (ref: string) => (await s.db.prepare("SELECT * FROM items WHERE ref = ?1 AND source IN ('gen1-day', 'mail') AND owner = ?2 ORDER BY deleted IS NOT NULL LIMIT 1").bind(ref, ada.account).first<{ id: string; source: string; version: number; deleted: number | null; links: string; title: string; space: string }>())!;
  const link = async (ref: string) => { const r = await row(ref); await s.edit({ id: note.id, version: (await s.row(note.id)).version } as Item, { links: [...JSON.parse((await s.row(note.id)).links) as string[], r.id] }); return r.id; };
  return { ...s, noteId: note.id, item: row, link, hand: (refs: string[], o: { from?: string; to?: string; at?: string; day?: string } = {}) => s.core.ok(live, 'source.hand', { body: { from: DAY, to: 'mail', at, day, refs, ...o } }), everything: async () => (await s.db.prepare('SELECT ref, source, title, deleted IS NOT NULL AS gone FROM items WHERE type <> \'document\' ORDER BY title, id').all<{ ref: string | null; source: string; title: string; gone: number }>()).results };
}

test('it’s between services, never a person’s to ask', async () => { const s = await filled(), r = await s.core.call(ada, 'source.hand', { body: { from: DAY, to: 'mail', refs: [], at, day } }); assert.ok(!r.ok && r.error.code === 'not_found'); });
test('each is in Day once, with its id, what’s linked to it and its history, and every device hears', async () => {
  const s = await filled(), id = await s.link('booking:soon'), was = await s.row(id), pull = async (since = '') => (await s.core.ok(ada, 'sync.pull', { query: { since } })).spaces.find((x) => x.space === 'me')!, { seq } = await pull();
  const r = await s.hand(['booking:soon', 'booking:nobody', 'bill:due']); assert.deepEqual(r, { moved: ['bill:due', 'booking:soon'], ahead: ['parcel:p1'] });
  const now = await s.row(id); assert.deepEqual([now.source, now.ref, now.title, now.data, now.space, now.chip, now.readonly, now.created, now.updated], ['mail', 'booking:soon', was.title, was.data, was.space, was.chip, 1, was.created, was.updated]);
  assert.deepEqual((await pull(`me:${seq}`)).items.map((i) => [i.title, i.source]).sort(), [['Bill due', 'mail'], ['Booking soon', 'mail']]);
  // (and what mail says of it is the same thing, not another)
  assert.deepEqual({ ...await s.apply('mail', [{ ...soon, title: 'Dinner' }]) }, { added: 0, changed: 1, removed: 0, held: 0, late: [] }); assert.equal((await s.row(id)).title, 'Dinner'); assert.ok(JSON.parse((await s.row(s.noteId)).links).includes(id)); assert.equal((await s.everything()).filter((i) => !i.gone).length, 6);
  // (nor, if the old one is ever read again, does it make a second)
  await s.apply(DAY, [soon]); await s.apply(DAY, [], { gone: ['booking:soon'] }); assert.deepEqual((await s.everything()).filter((i) => i.title.match(/soon|Dinner/)).map((i) => [i.title, i.source, i.gone]), [['Dinner', 'mail', 0]]);
});
test('a past trip the older one no longer gives is still there, with its words and what’s linked to it; so is one with no date, and one under way', async () => {
  const s = await filled(), ids = await Promise.all(['booking:past', 'booking:long', 'bill:none'].map(async (r) => (await s.item(r)).id)); for (const r of ['booking:past', 'booking:long', 'bill:none']) await s.link(r);
  const { ahead } = await s.hand([]); assert.deepEqual(ahead, ['bill:due', 'booking:soon', 'parcel:p1'], 'only what’s still to come'); await s.apply(DAY, [], { gone: ahead }); await s.core.ok(live, 'source.end', { body: { connector: DAY, keep: true } });
  for (const [i, title] of ['Booking past', 'Booking long', 'Bill none'].entries()) { const r = await s.row(ids[i]!); assert.deepEqual([r.title, r.source, r.deleted, r.readonly], [title, 'inflite', null, 0]); assert.notEqual(r.data, '{}'); } assert.deepEqual(JSON.parse((await s.row(s.noteId)).links), [ids[0], ids[1], ids[2]]);
});
test('one still to come that neither gives is removed as anything a source lets go of is, and Undo brings it back whole', async () => {
  const s = await filled(), id = await s.link('booking:soon'), was = await s.row(id), { ahead } = await s.hand([]); await s.apply(DAY, [], { gone: ahead }); await s.core.ok(live, 'source.end', { body: { connector: DAY, keep: true } }); assert.notEqual((await s.row(id)).deleted, null);
  const e = (await s.said()).find((x) => x.item === id)!; assert.match(e.say, /^Removed “Booking soon”/); await s.core.ok(ada, 'journal.undo', { params: { id: e.id } }); const now = await s.row(id); assert.deepEqual([now.title, now.data, now.starts, now.deleted, now.source], [was.title, was.data, was.starts, null, 'inflite']);
});
test('done twice, or stopped before anyone heard, it’s the same, and says the same', async () => {
  const s = await filled(), refs = ['booking:soon', 'booking:past'], first = await s.hand(refs), all = await s.everything(), v = (await s.item('booking:soon')).version; assert.deepEqual(await s.hand(refs), first); assert.deepEqual(await s.everything(), all); assert.equal((await s.item('booking:soon')).version, v, 'nothing’s written again'); assert.equal(await s.n('guard'), 0);
  const t = await filled(), did = t.meanwhile(async () => { await t.db.prepare("UPDATE items SET version = version + 1 WHERE ref = 'booking:soon'").run(); }, (n) => n > 4); assert.deepEqual(await t.hand(refs), first); assert.ok(did(), 'changed at that very moment: it’s read again');
});
test('one they’d removed stays removed, whoever says it', async () => {
  const s = await filled(); await s.db.prepare("UPDATE items SET deleted = 5 WHERE ref = 'booking:soon'").run(); assert.deepEqual((await s.hand(['booking:soon'])).moved, []); await s.apply('mail', [soon]); await s.apply(DAY, [soon]); assert.equal((await s.everything()).filter((i) => i.title === 'Booking soon' && !i.gone).length, 0); assert.equal((await s.item('booking:soon')).source, 'mail');
});
test('one mail gave already is mail’s: nothing is handed over it, and one it had let go of makes way', async () => {
  const s = await filled(); await s.apply('mail', [soon]); const mine = await s.db.prepare("SELECT id FROM items WHERE source = 'mail'").first<string>('id'); assert.deepEqual(await s.hand(['booking:soon']), { moved: [], ahead: ['bill:due', 'booking:soon', 'parcel:p1'] }); assert.equal((await s.item('booking:soon')).id !== undefined && (await s.row(mine!)).deleted, null);
  const t = await filled(), id = await t.link('booking:soon'); await t.apply('mail', [soon]); await t.apply('mail', [], { gone: ['booking:soon'] }); assert.deepEqual((await t.hand(['booking:soon'])).moved, ['booking:soon']); const now = await t.row(id); assert.deepEqual([now.source, now.deleted], ['mail', null]); await t.apply('mail', [soon]); assert.equal((await t.everything()).filter((i) => i.title === 'Booking soon' && !i.gone).length, 1);
});
test('there and back: the same items, with the same ids, once each', async () => {
  const s = await filled(), id = await s.link('booking:soon'), refs = ['booking:soon', 'booking:past', 'bill:due']; await s.hand(refs); await s.apply('mail', [soon]); const { moved } = await s.hand(refs, { from: 'mail', to: DAY }); assert.deepEqual(moved, [...refs].sort()); await s.apply(DAY, [soon, bill('due', '2026-12-28')]); assert.equal((await s.item('booking:soon')).id, id); assert.equal((await s.item('booking:soon')).source, DAY);
  assert.deepEqual((await s.hand(refs)).moved, [...refs].sort()); assert.equal((await s.item('booking:soon')).id, id); assert.equal((await s.everything()).filter((i) => !i.gone).length, 6);
});
test('another person’s are never touched, and one shared with others goes on being', async () => {
  const s = await filled(), his = { ...tom, gen1: { id: 'g2', cookie: 'd' }, via: 'connector' as const }; await s.core.ok(his, 'item.apply', { body: { connector: DAY, items: [soon as never] } }); await shared(s.env, 'spc_house', 'Home', [[ada, 'owner'], [tom, 'view']]); const id = (await s.item('booking:soon')).id; await s.db.prepare("UPDATE items SET space = 'spc_house', version = version + 1 WHERE id = ?1").bind(id).run();
  await s.hand(['booking:soon']); const { results } = await s.db.prepare("SELECT owner, source, space FROM items WHERE ref = 'booking:soon' ORDER BY owner").all(); assert.deepEqual(results, [{ owner: 'acc_ada', source: 'mail', space: 'spc_house' }, { owner: 'acc_tom', source: DAY, space: 'acc_tom' }]);
});
test('as many as there are at once', async () => {
  const items = Array.from({ length: 2000 }, (_, i) => bill(String(i).padStart(4, '0'), i % 2 ? '2026-12-28' : '2026-01-05')), s = stage(); for (let i = 0; i < 2000; i += 500) await s.apply(DAY, items.slice(i, i + 500)); const r = await s.core.ok(live, 'source.hand', { body: { from: DAY, to: 'mail', at, day, refs: items.map((i) => i.ref) } }); assert.deepEqual([r.moved.length, r.ahead.length], [2000, 0]);
});
