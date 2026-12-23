// Where something from the first InFlite is now, and a file it hadn't sent: one here however often it's sent, and whatever goes wrong on the way.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { createHash } from 'node:crypto';
import { FINDS, routes, type Actor, type NewItem } from '@inflite/contract';
import { tester } from '@inflite/server/testing.ts';
import { hrefOf } from '../../../app/src/parts/kinds.ts'; import { look, ways } from '../../../app/src/router.ts';
import { handlers } from '../src/handlers.ts'; import { arrived } from '../src/left.ts'; import { tidy } from '../src/leave.ts'; import { change, remove } from '../src/store.ts'; import { PART } from '../src/views/files.ts'; import { ada, add, ctx, envWith, maya, shared, tom } from './scene.ts';

const REF = 'a'.repeat(32), HOUR = 36e5, DAY = 24 * HOUR;
const coreOf = (env: ReturnType<typeof envWith>) => tester('core', handlers, env); type Core = ReturnType<typeof coreOf>;
const find = (core: Core, a: Actor, part: string, ref: string) => core.ok(a, 'left.find', { query: { part, ref } }).then((r) => r.to);
const make = () => { const env = envWith(); return { env, core: coreOf(env) }; };
const came = (env: ReturnType<typeof envWith>, account: string, source: string, ref: string, item: string) => env.DB.prepare('INSERT INTO came (account, source, ref, item, version, at) VALUES (?1, ?2, ?3, ?4, 1, 1)').bind(account, source, ref, item).run();
const copied = (env: ReturnType<typeof envWith>, account: string, area: string, kind: string, ref: string, item: string | null) => env.DB.prepare("INSERT INTO carried (account, area, ref, item, kind, state, at) VALUES (?1, ?2, ?3, ?4, ?5, 'here', 1)").bind(account, area, ref, item, kind).run();
const things: Record<string, [source: string, item: NewItem]> = {
  notes: ['gen1-notes', { type: 'document', title: 'Shed', data: { kind: 'note' } }], calendar: ['gen1-calendar', { type: 'event', title: 'Dentist', starts: '2026-12-26T09:00:00Z', data: {} }],
  people: ['gen1-people', { type: 'person', title: 'Tom', data: { kind: 'person', emails: [], phones: [] } }], reminders: ['gen1-reminders', { type: 'task', title: 'Bins', data: {} }], activities: ['gen1-fitness', { type: 'activity', title: 'Ride', allDay: '2026-12-20', data: { sport: 'ride', planned: false } }],
};

test('anything that can be asked for is found by its old name, while it’s still linked and once it has moved, at an address the app has', async () => {
  const { env, core } = make(); assert.deepEqual([...Object.keys(things), 'files', 'folders'].sort(), [...FINDS].sort());
  for (const [part, [source, item]] of Object.entries(things)) {
    const linked = await add(env, maya, item, { source, ref: REF }), moved = await add(env, maya, { ...item, title: 'Moved' }); await came(env, 'acc_maya', source, 'b'.repeat(32), moved.id);
    for (const [ref, i] of [[REF, linked], ['b'.repeat(32), moved]] as const) { const to = await find(core, maya, part, ref); assert.equal(to, hrefOf(i as never), part); assert.ok(ways.some((w) => w.screen === look(to!).list.screen || w.screen === look(to!).pane?.screen), `${to} is a screen`); }
  }
  const list = await add(env, maya, { type: 'document', title: 'Shopping', data: { kind: 'list' } }, { source: 'gen1-notes', ref: 'c'.repeat(32) }); assert.equal(await find(core, maya, 'notes', 'c'.repeat(32)), hrefOf(list as never));
  const folder = await add(env, maya, { type: 'document', title: 'House', data: { kind: 'folder' } }), file = await add(env, maya, { type: 'document', title: 'Lease.pdf', data: { kind: 'file', file: 'files/1', size: 5 } }, { file: true }), ride = await add(env, maya, things.activities![1]);
  await copied(env, 'acc_maya', 'files', 'folder', 'f1', folder.id); await copied(env, 'acc_maya', 'files', 'file', 'd1', file.id); await copied(env, 'acc_maya', 'fitness', 'activity', 'r1', ride.id);
  assert.equal(await find(core, maya, 'folders', 'f1'), `/library/folder/${folder.id}`); assert.equal(await find(core, maya, 'files', 'd1'), hrefOf(file as never)); assert.equal(await find(core, maya, 'activities', 'r1'), hrefOf(ride as never));
  assert.equal(await find(core, maya, 'files', 'f1'), null, 'a folder isn’t a file'); assert.equal(await find(core, maya, 'people', REF.replace('a', 'z')), null);
});

test('someone else’s, one that’s been removed, one that never came and one they can’t see any more all answer null', async () => {
  const { env, core } = make(); await shared(env, 'spc_home', 'Home', [[ada, 'owner'], [maya, 'edit']]); const [source, item] = things.notes!;
  const hers = await add(env, maya, item, { source, ref: REF }); await copied(env, 'acc_maya', 'files', 'file', 'left', null);
  assert.equal(await find(core, tom, 'notes', REF), null); assert.equal(await find(core, maya, 'files', 'left'), null);
  await remove(ctx(env, maya, '2026-12-02T09:00:00Z'), hers.id, hers.version); assert.equal(await find(core, maya, 'notes', REF), null);
  const both = await add(env, maya, { ...item, space: 'spc_home' }); await came(env, 'acc_maya', source, 'd'.repeat(32), both.id); assert.equal(await find(core, maya, 'notes', 'd'.repeat(32)), `/note/${both.id}`); assert.equal(await find(core, ada, 'notes', 'd'.repeat(32)), null, 'it was hers there, not Ada’s');
  await env.DB.prepare("DELETE FROM members WHERE account = 'acc_maya'").run(); assert.equal(await find(core, maya, 'notes', 'd'.repeat(32)), null);
});

test('no app, key or assistant can ask any of it, and nor can a guest', () => {
  for (const n of ['left.find', 'left.send', 'left.seen'] as const) { const r = routes[n] as { access: string; scope?: string; tool?: string; guests?: boolean }; assert.deepEqual([r.access, r.scope, r.tool, r.guests], ['member', undefined, undefined, false], n); }
});

/* ---- a file it hadn't sent ---- */
/** (only how much there is of a file is kept, so what's in one is that many nothings) */
const bytes = (n: number) => new Uint8Array(n);
(crypto as { DigestStream?: unknown }).DigestStream ??= class extends WritableStream<Uint8Array> { digest: Promise<ArrayBuffer>; constructor() { let done = (_: ArrayBuffer) => {}; const sum = createHash('sha256'), p = new Promise<ArrayBuffer>((y) => { done = y; }); super({ write: (b) => { sum.update(b); }, close: () => { done(new Uint8Array(sum.digest()).buffer); } }); this.digest = p; } };
/** R2, small enough to see through. `lose`: the next time a file is joined, it's done, and nothing more is heard from it before that call ends. `meet`: that many begin at the very same time. */
function bucket() {
  const kept = new Map<string, number>(), up = new Map<string, Map<number, number>>(); let n = 0; const at = { lose: false, out: false, meet: 1 }; let waiting: (() => void)[] = []; const none = () => { throw new Error('The specified upload does not exist. NoSuchUpload'); };
  const FILES = {
    createMultipartUpload: async () => { const uploadId = `u${++n}`; up.set(uploadId, new Map()); await new Promise<void>((go) => { waiting.push(go); if (waiting.length >= at.meet) { for (const w of waiting) w(); waiting = []; at.meet = 1; } }); return { uploadId }; }, head: async (k: string) => { if (at.out) { at.out = false; throw new Error('gone quiet'); } return kept.has(k) ? { size: kept.get(k) } : null; }, get: async (k: string) => kept.has(k) ? new Response(bytes(kept.get(k)!)) : null, delete: async (k: string | string[]) => { for (const x of [k].flat()) kept.delete(x); }, put: async (k: string, v: Uint8Array) => { kept.set(k, v.length); },
    resumeMultipartUpload: (k: string, u: string) => ({
      complete: async (all: { partNumber: number }[]) => { const p = up.get(u) ?? none(); if (all.some((x) => !p.has(x.partNumber))) none(); up.delete(u); kept.set(k, [...p.values()].reduce((a, b) => a + b, 0)); if (at.lose) { at.lose = false; at.out = true; throw new Error('gone quiet'); } },
      abort: async () => { if (!up.delete(u)) none(); }, uploadPart: async (part: number, size: number) => { (up.get(u) ?? none()).set(part, size); return { etag: `e${part}` }; },
    }),
  };
  return { FILES, kept, up, at };
}
function stage() {
  const b = bucket(), env = envWith({ FILES: b.FILES as never }), core = coreOf(env);
  const start = (from: string | undefined = 'op-1234567890abcdef', o: { size?: number; space?: string; name?: string; folder?: string } = {}, who = maya) => core.ok(who, 'file.start', { body: { name: 'Lease.pdf', size: 5, mime: 'application/pdf', ...o, ...from ? { from } : {} } });
  /** (the bytes of a part go straight in: how they get there is another test's) */
  const send = async (id: string, size = 5) => { const u = (await env.DB.prepare('SELECT key, upload FROM uploads WHERE id = ?1').bind(id).first<{ key: string; upload: string }>())!; await b.FILES.resumeMultipartUpload(u.key, u.upload).uploadPart(1, size); };
  const finish = (id: string, etags = ['e1'], who = maya) => core.call(who, 'file.finish', { params: { id }, body: { etags } }), done = async (id: string, etags = ['e1']) => { const r = await finish(id, etags); assert.ok(r.ok, JSON.stringify(r)); return (r.body as { item: { id: string; title: string; version: number; deleted?: string } }).item; };
  const count = async (sql: string) => (await env.DB.prepare(`SELECT count(*) AS n FROM ${sql}`).first<number>('n'))!, files = () => count("items WHERE type = 'document'");
  return { ...b, env, core, start, send, finish, done, count, files, 
    /** nothing to send: as the app does it, one part with nothing in it, and then the file */
    rest: async (u: { upload: string; part: number; parts: number }) => { assert.deepEqual([u.part, u.parts], [0, 1]); const r = await core.raw(maya, 'file.part', { params: { id: u.upload, n: 1 }, headers: { 'content-length': '0' } }); assert.equal(r.status, 200, await r.clone().text()); return done(u.upload, [(await r.json() as { etag: string }).etag]); },
    whole: async (from?: string) => { const u = await start(from); await send(u.upload); return done(u.upload); } };
}
test('sent twice, it’s one file, and the second time there’s nothing to send', async () => {
  const s = stage(), one = await s.whole(), again = await s.start(); assert.equal((await s.rest(again)).id, one.id);
  assert.deepEqual([await s.files(), s.kept.size, s.up.size, await s.count('uploads')], [1, 1, 0, 0]);
  assert.equal(await find(s.core, maya, 'files', 'op-1234567890abcdef'), `/file/${one.id}`); assert.equal(await s.count("carried WHERE area = 'left' AND state = 'here'"), 1); assert.equal(await s.count("carried WHERE area = 'files'"), 0, 'the ordinary copy counts its own');
  assert.notEqual((await s.whole('op-another-0000000')).id, one.id); assert.equal(await s.files(), 2);
});
test('one that came by the ordinary copy already is that one', async () => {
  const s = stage(), had = await add(s.env, maya, { type: 'document', id: `itm_${'Q_-x'.repeat(8)}`, title: 'Lease.pdf', data: { kind: 'file', file: 'files/1', size: 5 } }, { file: true }); await copied(s.env, 'acc_maya', 'files', 'file', 'node1', had.id);
  assert.equal((await s.rest(await s.start('node1'))).id, had.id); assert.equal(await s.files(), 1);
});
test('one the older InFlite had all along, by an id the device never heard, isn’t kept twice; anything that’s another file is', async () => {
  const s = stage(), sha = (n: number) => createHash('sha256').update(bytes(n)).digest('base64url'), folder = await add(s.env, maya, { type: 'document', title: 'House', data: { kind: 'folder' } }), had = await add(s.env, maya, { type: 'document', title: 'Lease.pdf', data: { kind: 'file', file: 'files/1', size: 5 } }, { file: true });
  await s.env.DB.prepare("INSERT INTO carried (account, area, ref, item, kind, state, key, size, sha, at) VALUES ('acc_maya', 'files', 'node1', ?1, 'file', 'here', 'files/1', 5, ?2, 1)").bind(had.id, sha(5)).run(); const files = await s.files(), sent = async (o: Parameters<typeof s.start>[1] = {}, op = `op-${JSON.stringify(o).length}-${'0'.repeat(12)}`) => { const u = await s.start(op, o); await s.send(u.upload, o.size ?? 5); return (await s.done(u.upload)).id; };
  assert.equal(await sent({}, 'op-lost-0000000000'), had.id); assert.deepEqual([await s.files(), s.kept.size, await s.count('uploads')], [files, 0, 0], 'and what was sent is let go of'); assert.equal((await s.rest(await s.start('op-lost-0000000000'))).id, had.id, 'asked again'); assert.equal(await find(s.core, maya, 'files', 'op-lost-0000000000'), `/file/${had.id}`);
  for (const [i, o] of [{ name: 'Other.pdf' }, { size: 6 }, { folder: folder.id }].entries()) assert.notEqual(await sent(o, `op-other-${i}00000000`), had.id, JSON.stringify(o)); await s.env.DB.prepare("UPDATE carried SET sha = ?1 WHERE ref = 'node1'").bind(sha(4)).run(); assert.notEqual(await sent({}, 'op-differs-00000000'), had.id, 'the same name and size, and something else in it');
  // (nor is a file somebody adds here themselves ever taken for one)
  await s.env.DB.prepare("UPDATE carried SET sha = ?1 WHERE ref = 'node1'").bind(sha(5)).run(); const u = await s.start(''); await s.send(u.upload); assert.notEqual((await s.done(u.upload)).id, had.id);
});
test('begun and never finished, begun twice at once, or its answer lost: it still goes on to be one', async () => {
  const s = stage(); s.at.meet = 2; const [a, b] = await Promise.all([s.start(), s.start()]); assert.equal(a.upload, b.upload); assert.equal(await s.count('uploads'), 1); assert.equal(s.up.size, 1, 'and nothing is left half begun');
  await s.send(a.upload); const again = await s.start(); assert.deepEqual(again, a); await s.send(again.upload); const one = await s.done(again.upload); assert.equal((await s.done(a.upload)).id, one.id); assert.equal(await s.files(), 1);
  // (joined, and then it stopped: only the last step is left)
  const c = await s.start('op-lost-0000000000'); await s.send(c.upload); s.at.lose = true; assert.ok(!(await s.finish(c.upload)).ok); await s.rest(await s.start('op-lost-0000000000')); assert.deepEqual([await s.files(), s.kept.size], [2, 2]);
  const none = await s.start('op-empty-000000000', { size: 0 }); assert.deepEqual(await s.start('op-empty-000000000', { size: 0 }), none); await s.done(none.upload, ['empty']); assert.equal(await s.files(), 3);
});
test('one that has stood for a day is begun afresh, and one that’s given up on leaves nothing', async () => {
  const s = stage(), a = await s.start(); await s.env.DB.prepare('UPDATE uploads SET at = at - ?1').bind(DAY + HOUR).run(); const b = await s.start(); assert.equal(b.upload, a.upload); assert.deepEqual([...s.up.keys()], ['u2']); await s.send(b.upload); await s.done(b.upload);
  await s.start('op-left-0000000000'); assert.equal(await s.count("carried WHERE state = 'found'"), 1); await s.env.DB.prepare('UPDATE uploads SET at = at - ?1').bind(8 * DAY).run(); await s.start('');
  for (let i = 0; i < 50 && await s.count('uploads') !== 1; i++) await new Promise((r) => setTimeout(r, 5)); assert.equal(await s.count("carried WHERE state = 'found'"), 0); assert.equal(await s.files(), 1);
});
test('one they’ve removed here since stays removed, and the device is still told it came', async () => {
  const s = stage(), one = await s.whole(); await remove(ctx(s.env, maya, Date.now()), one.id, one.version); const got = await s.rest(await s.start()); assert.equal(got.id, one.id); assert.ok(got.deleted); assert.equal(await s.files(), 1);
  // (nor once it has gone from the Bin for good)
  await tidy(s.env, 'acc_maya', Date.now() + 31 * DAY); assert.equal(s.kept.size, 0); assert.equal((await s.rest(await s.start())).id, one.id); assert.deepEqual([await s.files(), s.kept.size, await s.count('uploads')], [1, 0, 0]);
  // (an ordinary upload that was removed is as it always was)
  const v = await s.start(''); await s.send(v.upload); const other = await s.done(v.upload); await remove(ctx(s.env, maya, Date.now()), other.id, other.version); assert.ok(!(await s.finish(v.upload)).ok);
});
test('the same name from someone else is their own file, and nobody can finish another’s', async () => {
  const s = stage(), hers = await s.start(), his = await s.start(undefined, {}, tom); assert.notEqual(hers.upload, his.upload); await s.send(hers.upload); await s.done(hers.upload); assert.ok(!(await s.finish(hers.upload, ['e1'], tom)).ok);
  assert.equal(await find(s.core, tom, 'files', 'op-1234567890abcdef'), null);
});
test('one that’s now somewhere they can’t open says so, and isn’t sent again', async () => {
  const s = stage(); await shared(s.env, 'spc_home', 'Home', [[ada, 'owner'], [maya, 'edit']]); const one = await s.whole(); const row = (await s.env.DB.prepare('SELECT version FROM items WHERE id = ?1').bind(one.id).first<number>('version'))!; await change(ctx(s.env, maya, Date.now()), one.id, { version: row, space: 'spc_home' });
  await s.env.DB.prepare("DELETE FROM members WHERE account = 'acc_maya'").run(); const r = await s.core.call(maya, 'file.start', { body: { name: 'Lease.pdf', size: 5, mime: 'application/pdf', from: 'op-1234567890abcdef' } }); assert.ok(!r.ok); assert.equal(r.error.code, 'already_done', 'which a device takes as an answer: anything it could try again would be tried for ever'); assert.match(r.error.message, /can’t open any more/); assert.equal(await s.files(), 1);
});
test('one that says no name is an ordinary file, not the same one each time', async () => {
  const s = stage(), start = (name: string) => s.core.ok(maya, 'file.start', { body: { name, size: 5, mime: 'text/plain', from: '' } }), a = await start('a.txt'); await s.send(a.upload); const one = await s.done(a.upload);
  const b = await start('b.txt'); assert.equal(b.part, PART); await s.send(b.upload); assert.notEqual((await s.done(b.upload)).id, one.id); assert.equal(await s.files(), 2); assert.equal(await s.count('carried'), 0);
});
test('one that’s someone else’s by now, where they can still open it, is still the one they sent', async () => {
  const s = stage(); await shared(s.env, 'spc_home', 'Home', [[ada, 'owner'], [maya, 'edit']]); const u = await s.start(undefined, { space: 'spc_home' }); await s.send(u.upload); const one = await s.done(u.upload); await s.env.DB.prepare("UPDATE items SET owner = 'acc_ada' WHERE id = ?1").bind(one.id).run();
  assert.equal((await s.rest(await s.start(undefined, { space: 'spc_home' }))).id, one.id); assert.equal(await s.files(), 1);
});
test('what one became is what’s kept, whichever file that was', async () => {
  // (one that takes another’s place is that one from then on, and has none of its own)
  const s = stage(), other = await s.whole('op-another-0000000'), u = await s.start(); await s.env.DB.batch([arrived(s.env.DB, 'acc_maya', `itm_${u.upload.slice(4)}`, { id: other.id, version: 2 }), s.env.DB.prepare('DELETE FROM uploads')]);
  assert.equal((await s.done(u.upload)).id, other.id, 'asked again, its first answer having been lost'); assert.equal((await s.rest(await s.start())).id, other.id); assert.equal(await find(s.core, maya, 'files', 'op-1234567890abcdef'), `/file/${other.id}`); assert.equal(await s.files(), 1);
});
test('its folder may have gone since, or be where others are by now: then it goes to the top, where only they see it', async () => {
  const s = stage(); await shared(s.env, 'spc_home', 'Home', [[ada, 'owner'], [maya, 'edit']]); const folder = (space = 'me') => add(s.env, maya, { type: 'document', title: 'House', space, data: { kind: 'folder' } }), mine = await folder(), ours = await folder('spc_home');
  for (const [i, f] of [ours.id, 'itm_gone0000000000000000000'].entries()) { const u = await s.start(`op-moved-${i}0000000`, { folder: f }); await s.send(u.upload); const { id } = await s.done(u.upload), r = (await s.env.DB.prepare('SELECT space, data FROM items WHERE id = ?1').bind(id).first<{ space: string; data: string }>())!; assert.deepEqual([r.space, JSON.parse(r.data).folder], ['acc_maya', undefined]); }
  assert.ok(!(await s.core.call(maya, 'file.start', { body: { name: 'x', size: 5, mime: 'text/plain', folder: ours.id } })).ok, 'anyone putting one there by hand is told');
  // (begun before its folder had come across: it goes in it all the same)
  const a = await s.start('op-early-000000000'), b = await s.start('op-early-000000000', { folder: mine.id }); assert.equal(b.upload, a.upload); await s.send(b.upload); const { id } = await s.done(b.upload); assert.equal(await s.env.DB.prepare("SELECT json_extract(data, '$.folder') AS f FROM items WHERE id = ?1").bind(id).first('f'), mine.id);
});
test('a part that comes as the file’s being joined is there already, not refused for good', async () => {
  // (Node hasn't got the Worker's own stream that knows its length)
  Object.assign(globalThis, { FixedLengthStream: class extends TransformStream { constructor() { super(); } } }); const s = stage(), u = await s.start(), put = s.FILES.resumeMultipartUpload; await s.send(u.upload);
  s.FILES.resumeMultipartUpload = (k, id) => ({ ...put(k, id), uploadPart: async (n: number) => { await put(k, id).complete([{ partNumber: 1 }]); return put(k, id).uploadPart(n, 5); } });
  const r = await s.core.raw(maya, 'file.part', { params: { id: u.upload, n: 1 }, raw: new Uint8Array(5) }); assert.equal(r.status, 200, await r.clone().text()); s.FILES.resumeMultipartUpload = put; await s.done(u.upload, [(await r.json() as { etag: string }).etag]); assert.deepEqual([await s.files(), s.kept.size], [1, 1]);
});
