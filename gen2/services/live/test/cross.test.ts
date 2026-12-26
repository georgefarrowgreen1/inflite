// Day after someone's mailbox has moved, and after it's gone back (../src/cross.ts): against a core that's really there, so
// that what's in their Day is looked at itself, and a mail that answers as ours will.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { fileURLToPath } from 'node:url';
import { Refused, connector, type Actor, type AnswerOf, type CrossJob, type Found } from '@inflite/contract'; import { testActor, testDb, tester } from '@inflite/server/testing.ts';
import { handlers as core } from '../../core/src/handlers.ts'; import type { Env as CoreEnv } from '../../core/src/env.ts'; import { cross } from '../src/cross.ts'; import { TryLater } from '@inflite/contract'; import { world } from './stand.ts';

const at = '2026-12-21T09:00:00.000Z', D = 'gen1-day', from = { readonly: true as const, from: 'From your mail' };
const booking = (ref: string, starts: string, more = {}): Found => ({ type: 'event', ref: `booking:${ref}`, title: `Booking ${ref}`, starts, data: { location: 'High Street' }, ...from, ...more }), bill = (ref: string, due?: string): Found => ({ type: 'money', ref: `bill:${ref}`, title: `Bill ${ref}`, data: { kind: 'bill', amount: -4210, currency: 'GBP', payee: ref, ...due ? { due } : {} }, ...from });
const soon = booking('soon', '2026-12-23T19:00:00Z'), spring = booking('spring', '2026-04-02T09:00:00Z'), under = booking('under', '2026-12-20T15:00:00Z', { ends: '2026-12-23T10:00:00Z' }), trip: Found = { type: 'trip', ref: 'trip:t1', title: 'Lisbon', starts: '2026-03-01T09:00:00Z', ends: '2026-03-08T09:00:00Z', data: { place: 'Lisbon', parts: [] }, ...from }, parcel: Found = { type: 'event', ref: 'parcel:old', title: 'Parcel from a shop', allDay: '2026-08-02', data: {}, ...from }, repeat = booking('class~20261225', '2026-12-25T22:00:00Z');
type Mail = AnswerOf<'mail.crossed'>;
/** Someone whose Day the older Mail has filled. `ours`: what mail gives now; `could`: every name it ever would. */
async function filled(o: { items?: Found[]; ours?: Found[]; could?: string[]; gone?: string[]; lot?: number } = {}) {
  const is = { way: 'on' as CrossJob['way'], at }, ours = o.ours ?? [soon, bill('due', '2026-12-28')], could = o.could ?? [...ours.map((i) => i.ref), 'booking:spring', 'parcel:old'], did: string[] = []; let fail: ((what: string) => boolean) | null = null; const step = (what: string) => { if (fail?.(what)) throw new Refused('source_down'); did.push(what); };
  const env = { DB: testDb(fileURLToPath(new URL('../../core/migrations', import.meta.url))) } as unknown as CoreEnv, real = tester('core', core, env), me = testActor({ account: 'acc_ada' }), live: Actor = { ...me, via: 'connector', scopes: '*' };
  const pass = (route: 'item.apply' | 'source.hand' | 'source.end') => async (c: { actor: Actor | null; body: unknown }) => { const b = c.body as { connector?: string; keep?: boolean; items?: unknown[]; gone?: string[]; refs?: string[] }; step(`${route} ${b.connector ?? ''}${b.keep === undefined ? '' : ` keep ${b.keep}`}`.trim()); return await real.call(c.actor, route, { body: b } as never) as never; };
  const w = await world({ core: { 'item.apply': pass('item.apply'), 'source.hand': pass('source.hand'), 'source.end': pass('source.end') }, mail: { 'mail.crossed': (c): Mail => {
    const b = c.body as unknown as { part: string; after?: string; refs?: string[]; way: 'on' | 'back'; at: string }; if (b.part !== 'still') step(`mail ${b.part}${b.part === 'quiet' ? ` ${b.way === 'on'}` : ''}`); if (b.way !== is.way || b.at < is.at) return { next: null, over: is.way };
    if (b.part === 'refs') { const lot = o.lot ?? 2000, i = Number(b.after ?? 0); return { refs: could.slice(i, i + lot), next: i + lot < could.length ? String(i + lot) : null }; }
    return b.part === 'items' ? { next: null, items: ours.filter((x) => b.refs!.includes(x.ref)) as unknown as Record<string, unknown>[], gone: o.gone ?? [] } : { next: null };
  } } });
  w.deps.connectors.push(connector({ id: D, name: 'InFlite Today', kind: 'inflite', gives: 'Trips', hosts: [], reads: ['event', 'trip', 'money', 'task'], signIn: { how: 'none' }, pull: async () => ({ items: [], cursor: null }) }));
  await w.env.DB.prepare("INSERT INTO connections (account, id, state, made) VALUES ('acc_ada', ?1, 'on', 1)").bind(D).run();
  await real.ok(live, 'item.apply', { body: { connector: D, items: (o.items ?? [soon, spring, under, trip, parcel, bill('due', '2026-12-28'), bill('none')]) as never } });
  const items = async () => (await env.DB.prepare('SELECT id, ref, source, title, deleted, links, data, space FROM items ORDER BY title, id').all<{ id: string; ref: string | null; source: string; title: string; deleted: number | null; links: string; data: string }>()).results, day = async () => (await items()).filter((i) => i.deleted === null && i.title !== 'Notes'), one = async (title: string) => { const all = (await items()).filter((i) => i.title === title); assert.equal(all.length, 1, title); return all[0]!; };
  const hushed: string[] = [], mood = { quiet: true as boolean | 'throws' }, say = (what: string) => async () => { if (mood.quiet === 'throws') throw new Refused('source_down'); if (mood.quiet) hushed.push(what); return mood.quiet as boolean; };
  /** `late`: they've pressed the other since */ const run = (way: CrossJob['way'] = 'on', last = false, late = false) => { if (!late) is.way = way; return cross(w.env, w.deps, { do: 'cross', account: 'acc_ada', way, at }, last, { quietOlder: say('quiet'), wakeOlder: say('wake') }); };
  return { ...w, is, real, me, live, did, items, day, one, run, hushed, mood, coreDb: env.DB, failing: (f: typeof fail) => { fail = f; }, off: () => w.env.DB.prepare('SELECT state FROM connections WHERE id = ?1').bind(D).first<string>('state') };
}
const quietly = async (f: () => Promise<unknown>) => { const was = console.error; console.error = () => {}; try { return await f(); } finally { console.error = was; } };

test('after the switch each thing is in Day once, with its id, its notes and its links', async () => {
  const s = await filled(), id = (await s.one('Booking soon')).id, was = await s.day(); const { item: note } = await s.real.ok(s.me, 'items.make', { body: { type: 'document', title: 'Notes', links: [id, (await s.one('Booking spring')).id], data: { kind: 'note', body: 'Row F' } } as never });
  await s.run(); const now = await s.day(); assert.deepEqual(now.map((i) => [i.id, i.title]), was.map((i) => [i.id, i.title])); assert.deepEqual(JSON.parse((await s.one('Notes')).links), note.links);
  const by = Object.fromEntries(now.map((i) => [i.title, i.source])); assert.deepEqual(by, { 'Bill due': 'mail', 'Bill none': 'inflite', 'Booking soon': 'mail', 'Booking spring': 'mail', 'Booking under': 'inflite', Lisbon: 'inflite', 'Parcel from a shop': 'mail' });
  assert.equal(await s.off(), 'off', 'and the older one is read no more'); assert.deepEqual(s.did.filter((x) => x.startsWith('mail')), ['mail quiet true', 'mail refs', 'mail items', 'mail done']);
});
test('a trip long past that nobody gives now is still there with its words, and what’s linked to it; so is what’s under way, and what has no date', async () => {
  const s = await filled({ ours: [], could: [] }), kept = ['Lisbon', 'Booking under', 'Bill none', 'Booking spring', 'Parcel from a shop'], ids = await Promise.all(kept.map(async (t) => (await s.one(t)).id)), data = (await s.one('Lisbon')).data; await s.real.ok(s.me, 'items.make', { body: { type: 'document', title: 'Notes', links: ids, data: { kind: 'note', body: 'Photos' } } as never });
  await s.run(); for (const [i, t] of kept.entries()) { const r = await s.one(t); assert.deepEqual([r.id, r.source, r.deleted], [ids[i], 'inflite', null], t); } assert.equal((await s.one('Lisbon')).data, data); assert.deepEqual(JSON.parse((await s.one('Notes')).links), ids);
});
test('one still to come that neither gives now is taken away, and Undo brings it back whole', async () => {
  const s = await filled({ ours: [], could: [] }), was = await s.one('Booking soon'); await s.run(); assert.equal((await s.day()).some((i) => i.id === was.id), false);
  const e = (await s.real.ok(s.me, 'journal.list')).entries.find((x) => x.item === was.id)!; await s.real.ok(s.me, 'journal.undo', { params: { id: e.id } }); const now = await s.one('Booking soon'); assert.deepEqual([now.id, now.data, now.deleted], [was.id, was.data, null]);
});
test('older than sixty days, or a parcel that’s come: handed over by its name, though mail says nothing more of it', async () => { const s = await filled(); await s.run(); for (const t of ['Booking spring', 'Parcel from a shop']) assert.deepEqual([(await s.one(t)).source, (await s.one(t)).deleted], ['mail', null], t); });
test('one of a repeat that the two name differently is there once', async () => {
  const ours = booking('class~2026-12-25', '2026-12-25T22:00:00Z', { title: 'Class' }), s = await filled({ items: [{ ...repeat, title: 'Class' } as Found], ours: [ours], could: [repeat.ref, ours.ref], gone: [repeat.ref] }); s.mail['mail.crossed'] = ((was) => (c: never) => { const r = (was as (c: never) => Mail)(c); return r.items ? { ...r, items: [ours] as never } : r; })(s.mail['mail.crossed']!) as never;
  await s.run(); assert.deepEqual((await s.day()).map((i) => [i.title, i.ref, i.source]), [['Class', ours.ref, 'mail']]);
});
test('one they’d removed stays removed', async () => { const s = await filled(), i = await s.one('Booking soon'); await s.coreDb.prepare('UPDATE items SET deleted = 5 WHERE id = ?1').bind(i.id).run(); await s.run(); await s.run(); assert.equal((await s.day()).some((x) => x.title === 'Booking soon'), false); });
test('done twice, or stopped between any two steps and begun again, it comes to the same', async () => {
  const want = async (s: Awaited<ReturnType<typeof filled>>) => (await s.items()).map((i) => [i.ref, i.source, i.title, i.deleted !== null]).sort(), all = await filled(); await all.run(); const right = await want(all), steps = all.did.length; await all.run(); assert.deepEqual(await want(all), right);
  for (let n = 0; n < steps; n++) { const s = await filled(); let i = 0; s.failing(() => i++ === n); await quietly(() => s.run().catch(() => {})); s.failing(null); await s.run(); assert.deepEqual(await want(s), right, `stopped at ${all.did[n]}`); }
});
test('the older one is made quiet once, first, and never holds up the rest: it’s asked again', async () => {
  const s = await filled(); await s.run(); assert.deepEqual([s.hushed, s.did[0]], [['quiet'], 'mail quiet true']);
  for (const no of [false, 'throws'] as const) { const t = await filled(); t.mood.quiet = no; await quietly(() => assert.rejects(t.run(), TryLater)); assert.ok(t.did.includes('mail done') && !t.did.includes('mail quiet true')); assert.equal((await t.one('Booking soon')).source, 'mail'); t.mood.quiet = true; await t.run(); assert.deepEqual(t.hushed, ['quiet']); }
  // (out of tries, it's let go of: the mailbox's own row says what's still to be done, and it's made quiet as soon as they have a device here, ../src/moves/mail.ts)
  const u = await filled(); u.mood.quiet = false; await quietly(() => u.run('on', true)); assert.ok(u.did.includes('mail done'));
});
test('gone back: the older one gives them again, tells them again and is read again, with the same ids', async () => {
  const s = await filled(), id = (await s.one('Booking soon')).id; await s.run(); s.did.length = 0; await s.run('back'); assert.deepEqual([s.hushed, s.did[0]], [['quiet', 'wake'], 'mail quiet false']); const now = await s.one('Booking soon'); assert.deepEqual([now.id, now.source], [id, D]); assert.equal(await s.off(), 'on'); assert.ok(!s.did.some((x) => x.startsWith('source.end'))); assert.equal(s.did.at(-1), 'mail done');
  assert.equal((await s.one('Lisbon')).source, 'inflite', 'what became theirs stays theirs'); await s.real.ok(s.live, 'item.apply', { body: { connector: D, items: [soon, trip] as never } }); assert.equal((await s.day()).filter((i) => i.title === 'Lisbon' || i.title === 'Booking soon').length, 2);
});
test('asked to follow, and overtaken by the other button: a late one changes nothing, whichever it is', async () => {
  const s = await filled(), all = async () => JSON.stringify([await s.items(), await s.off(), s.hushed]); s.mood.quiet = false; await quietly(() => assert.rejects(s.run('on'), TryLater)); s.mood.quiet = true; await s.run('back'); const back = await all(); assert.deepEqual([(await s.one('Booking soon')).source, await s.off(), s.hushed], [D, 'on', ['wake']]); await s.run('on', false, true); assert.equal(await all(), back, 'the older one still gives them, and tells of them');
  await s.run('on'); const on = await all(); await s.run('back', false, true); assert.equal(await all(), on); s.is.at = '2026-12-21T10:00:00.000Z'; s.did.length = 0; await s.run('on'); assert.deepEqual([await all(), s.did], [on, []], 'nor does an earlier one the same way');
});
test('overtaken between any two of its steps, it stops there; and once the other’s done it’s as if this had never been', async () => {
  const like = async (s: Awaited<ReturnType<typeof filled>>) => [(await s.items()).map((i) => [i.title, i.deleted !== null, i.title === 'Booking soon' ? i.source : '']).sort(), await s.off(), s.hushed.at(-1)], one = await filled(); await one.run(); const steps = one.did.length;
  for (let n = 0; n < steps; n++) { const s = await filled(); let i = 0; s.failing(() => { if (i++ === n) s.is.way = 'back'; return false; }); await quietly(() => s.run()); const after = s.did.slice(n + 1).filter((x) => !x.startsWith('mail')); assert.ok(after.length < 2, `stopped at ${one.did[n]}: ${after.join()}`); s.failing(null); await s.run('back'); assert.deepEqual((await like(s)).slice(1), ['on', 'wake'], one.did[n]); assert.equal((await s.one('Booking soon')).source, D, one.did[n]); }
});
test('names come page by page, however many there are, and with none it’s still asked once what’s left', async () => { const s = await filled({ lot: 1 }); await s.run(); assert.equal(s.did.filter((x) => x === 'mail refs').length, 4); assert.equal((await s.one('Parcel from a shop')).source, 'mail'); const t = await filled({ ours: [], could: [] }); await t.run(); assert.equal(t.did.filter((x) => x === 'source.hand').length, 1); });
test('it never ends what the older one gave without keeping it, and only ever this person’s', async () => {
  const s = await filled(), tom: Actor = { ...testActor({ account: 'acc_tom', name: 'Tom' }), via: 'connector', scopes: '*' }; await s.real.ok(tom, 'item.apply', { body: { connector: D, items: [soon] as never } }); await s.run(); await s.run('back'); await s.run(); assert.ok(s.did.filter((x) => x.startsWith('source.end')).every((x) => x === `source.end ${D} keep true`));
  assert.equal(await s.coreDb.prepare("SELECT source FROM items WHERE owner = 'acc_tom'").first('source'), D); s.actors.acc_ada = null; s.did.length = 0; await s.run(); assert.deepEqual(s.did, [], 'someone who’s gone has no Day');
});
test('it’s done from the queue, and one that can’t be done yet is kept to be tried', async () => { const s = await filled(); await quietly(async () => { await s.env.JOBS.send({ do: 'cross', account: 'acc_ada', way: 'on', at }); await s.pass(1000); }); assert.equal((await s.one('Booking soon')).source, 'mail'); assert.equal(s.queue.length, 1, 'quieting the older one is still to be done'); });
