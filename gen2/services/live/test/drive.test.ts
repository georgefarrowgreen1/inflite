// Files kept in someone's own Google Drive: live and core as they really are, joined, with a Drive that isn't Google's.
import test from 'node:test'; import assert from 'node:assert/strict'; import { createHash } from 'node:crypto';
import type { Actor, Call, ServiceBinding } from '@inflite/contract'; import { background, handle, handleRaw } from '@inflite/server';
import drive from '../../../connectors/google-drive.ts'; import { pretendDrive } from '../../../connectors/test/pretend-drive.ts';
import { healthy } from '../../core/src/health.ts'; import { handlers as coreHandlers } from '../../core/src/handlers.ts'; import { ada, maya } from '../../core/test/scene.ts'; import { shelf } from '../../core/test/shelf.ts';
import { handlers } from '../src/handlers.ts'; import { world } from './stand.ts';

(crypto as { DigestStream?: unknown }).DigestStream ??= class extends WritableStream<Uint8Array> { digest: Promise<ArrayBuffer>; constructor(kind: string) { let done = (_: ArrayBuffer) => {}; const sum = createHash(kind.replace('-', '').toLowerCase()), p = new Promise<ArrayBuffer>((y) => { done = y; }); super({ write(b) { sum.update(b); }, close() { done(new Uint8Array(sum.digest()).buffer); } }); this.digest = p; } };
const HOUR = 36e5, ID = 'google-drive';
/** Someone's InFlite, whole as far as files go, and their Google Drive. */
async function joined(o: Parameters<typeof pretendDrive>[0] & { gb?: string } = {}) {
  const g = pretendDrive(o), s = await shelf(o.gb ? { ROOM_GB: o.gb } as never : {}), w = await world(), waits: Promise<unknown>[] = [], wait = (p: Promise<unknown>) => { waits.push(p); };
  const to = (name: 'core' | 'live', its: never, env: object): ServiceBinding => ({ call: (c: Call) => handle(name, its, env, JSON.parse(JSON.stringify(c)) as Call, wait), fetch: (r: Request) => handleRaw(name, its, env, r, wait) }) as unknown as ServiceBinding;
  w.deps.connectors.push(drive); Object.assign(w.env, { GOOGLE_ID: 'id', GOOGLE_SECRET: 'hush', CORE: to('core', coreHandlers as never, s.env) }); s.env.LIVE = to('live', handlers(w.deps) as never, w.env); w.web.answer = (u, i) => g.answer(u, i);
  const j = {
    g, s, w,
    /** all that's to be done now, and in the hours after */
    async pass(ms = 5000) { for (let i = 0; i < 4; i++) { await s.settled(); await Promise.all(waits); await w.pass(i ? 1000 : ms); } },
    start: async (who: Actor = ada) => new URL((await w.t.ok(who, 'connections.start', { params: { id: ID }, body: {} })).url!),
    /** to Google's page and back, saying where they end up */
    async connect(who: Actor = ada, back: Record<string, string> = { code: 'c0de' }) { const u = await j.start(who), r = await w.t.raw(who, 'connections.back', { params: { id: ID }, query: { state: u.searchParams.get('state')!, ...back } }); return r.headers.get('location')!; },
    room: async (who: Actor = ada) => (await s.room(who)).drive, set: (x: 'all' | 'back' | 'stop', who: Actor = ada) => s.core.ok(who, 'drive.set', { body: { do: x } }), row: async (id: string) => (await s.all<Record<string, unknown>>("SELECT s.* FROM stored s JOIN items i ON json_extract(i.data, '$.file') = s.key WHERE i.id = ?1", id))[0]!,
    state: (who: Actor = ada) => w.state(ID, who),
  }; return j;
}
const says = (r: Response) => r.text();

test('connecting: Google’s page, back to Storage, new files go there, and those here wait to be asked about', async () => {
  const j = await joined(), { s, g } = j, was = await s.up(ada, 'Old.txt', 'old words'); assert.equal(await j.room(), undefined);
  const u = await j.start(); assert.equal(u.host, 'accounts.google.com'); assert.deepEqual([u.searchParams.get('scope'), u.searchParams.get('access_type'), u.searchParams.get('prompt'), u.searchParams.get('login_hint')], ['https://www.googleapis.com/auth/drive.file', 'offline', 'consent select_account', null]); assert.match(u.searchParams.get('redirect_uri')!, /\/v2\/connections\/google-drive\/back$/);
  assert.equal(await j.connect(), '/settings/storage?on=google-drive'); await j.pass(); assert.deepEqual(g.names(), []); assert.equal((await j.state()).account, 'ada@example.com');
  assert.deepEqual(await j.room(), { who: 'ada@example.com', state: 'on', count: 0, size: 0, used: 6.2e9, limit: 15e9, full: false, here: { count: 1, size: 9 } });
  const it = await s.up(ada, 'Survey.txt', 'new words'); await j.pass(); assert.deepEqual(g.names(), ['Survey.txt']); const f = g.of('Survey.txt')!; assert.equal(g.files.get(f.parents[0]!)!.name, 'InFlite'); assert.equal(s.kept(), 1, 'and it has left here'); assert.equal((await s.room(ada)).used, 9);
  assert.equal(await s.open(ada, it.id), 'new words'); assert.equal(await s.open(ada, was.id), 'old words'); const part = await s.core.raw(ada, 'file.get', { params: { id: it.id }, headers: { range: 'bytes=4-8' } }); assert.deepEqual([part.status, part.headers.get('content-range'), await says(part)], [206, 'bytes 4-8/9', 'words']);
  const look = await s.core.ok(ada, 'drive.look'); assert.deepEqual(look.files, [{ item: it.id, file: f.id }]); assert.equal(look.folder, f.parents[0]); assert.deepEqual(await s.found(ada, 'words'), await s.found(ada, 'words'));
});
test('the ways back that aren’t yes: each says which, and nothing’s connected', async () => {
  const j = await joined(), { g, w } = j; assert.equal(await j.connect(ada, { error: 'access_denied' }), '/settings/storage?not=google-drive&why=no'); assert.equal(await j.connect(ada, { code: 'wrong' }), '/settings/storage?not=google-drive&why=failed');
  g.trouble.push(() => new Response('', { status: 500 })); assert.equal(await j.connect(), '/settings/storage?not=google-drive&why=down');
  const u = await j.start(); await w.pass(11 * 60e3); assert.equal((await w.t.raw(ada, 'connections.back', { params: { id: ID }, query: { state: u.searchParams.get('state')!, code: 'c0de' } })).headers.get('location'), '/settings/storage?not=google-drive&why=late');
  g.scope = 'openid'; assert.equal(await j.connect(), '/settings/storage?not=google-drive&why=ticked'); assert.equal((await j.state()).state, 'off'); assert.equal(await j.room(), undefined); g.scope = 'https://www.googleapis.com/auth/drive.file'; assert.equal(await j.connect(), '/settings/storage?on=google-drive');
});
test('moving all of them: large ones in pieces, one that’s cut off goes on from there, and none leaves before it’s checked', async () => {
  const j = await joined(), { s, g, w } = j, big = new Uint8Array(9 * 1024 ** 2).fill(66); const { upload } = await s.start(ada, 'Film.mov', big.length, { mime: 'video/quicktime' }); for (const n of [1, 2]) assert.equal((await s.core.raw(ada, 'file.part', { params: { id: upload, n }, raw: big.slice((n - 1) * 8388608, n * 8388608) })).status, 200); await s.core.ok(ada, 'file.finish', { params: { id: upload }, body: { etags: ['p1', 'p2'] } }); await s.up(ada, 'Small.txt', 'small'); await s.up(ada, 'Empty.txt', ''); await j.connect(); await j.pass();
  g.garble = true; await j.set('all'); await j.pass(); assert.equal((await j.room())!.moving!.of, 2); assert.equal(s.kept(), 3, 'what’s there isn’t what was sent, so it’s kept here'); assert.deepEqual(g.names(), [], 'and that one’s binned');
  g.garble = false; let cut = 0; g.trouble.push((p, m) => p.includes('/upload/') && m === 'PUT' && ++cut > 0 ? new Response('', { status: 500 }) : null); await s.env.DB.prepare('UPDATE stored SET wait = NULL').run(); await w.pass(5 * HOUR); await j.pass();
  assert.deepEqual(g.names(), ['Film.mov', 'Small.txt']); assert.equal(g.of('Film.mov')!.bytes.length, big.length); assert.equal(s.kept(), 1, 'the empty one has nothing to move'); const r = (await j.room())!; assert.deepEqual([r.count, r.here.count, r.moving], [2, 0, undefined]); assert.ok((await s.room(ada)).used < 10);
  assert.ok(g.asked.some((a) => a.range === `bytes 8388608-${big.length - 1}/${big.length}`)); const id = (await s.all<{ id: string }>("SELECT id FROM items WHERE title = 'Film.mov'"))[0]!.id; assert.equal((await s.open(ada, id)).length, big.length);
});
test('a Drive that’s full, or signed out: new files wait here, open here, and go when they can', async () => {
  const j = await joined({ limit: 6.2e9 + 10 }), { s, g, w } = j; await j.connect(); await j.pass(); const it = await s.up(ada, 'Long.txt', 'longer than ten letters'); await j.pass(); assert.equal((await j.room())!.full, true); assert.equal(await s.open(ada, it.id), 'longer than ten letters'); assert.deepEqual(g.names(), []); assert.equal((await j.state()).state, 'on');
  g.limit = 15e9; await w.pass(HOUR); await j.pass(); assert.deepEqual(g.names(), ['Long.txt']); assert.equal((await j.room())!.full, false);
  g.signOut(); const two = await s.up(ada, 'Two.txt', 'two'); await j.pass(); assert.equal((await j.state()).state, 'signed-out'); assert.equal(await s.open(ada, two.id), 'two'); const no = await s.core.raw(ada, 'file.get', { params: { id: it.id } }); assert.notEqual(no.status, 200); assert.match(await no.text(), /Sign in again in Settings, under Storage/);
  assert.equal((await j.start()).searchParams.get('login_hint'), 'ada@example.com', 'and it’s that account it asks for'); g.who = 'other@example.com'; assert.equal(await j.connect(), '/settings/storage?not=google-drive&why=other'); g.who = 'ada@example.com'; assert.equal(await j.connect(), '/settings/storage?on=google-drive'); await j.pass(); assert.deepEqual(g.names(), ['Long.txt', 'Two.txt']); assert.equal(await s.open(ada, it.id), 'longer than ten letters');
});
test('what’s changed here is so there, and what they do there is so here', async () => {
  const j = await joined(), { s, g, w } = j; await j.connect(); const it = await s.up(ada, 'Plan.txt', 'first'); await j.pass(); const f = g.of('Plan.txt')!;
  await s.alter(ada, it.id, { title: 'Final plan.txt' }); await w.pass(HOUR); await j.pass(); assert.equal(f.name, 'Final plan.txt');
  await s.up(ada, 'Final plan.txt', 'second', { replaces: it.id }); await j.pass(); assert.equal(await s.open(ada, it.id), 'second'); await w.pass(HOUR); await j.pass(); const old = [...g.files.values()].find((x) => x.name === 'Earlier versions')!; assert.deepEqual(g.names(old.id), ['Final plan.txt']); assert.equal(g.text(f.id), 'first'); const v = (await s.earlier(ada, it.id)).versions[0]!; assert.equal(await s.opens(ada, it.id, v.id), 'first');
  const now = [...g.files.values()].find((x) => x.name === 'Final plan.txt' && x.id !== f.id)!; g.edit(now.id, 'changed there'); await w.pass(HOUR); await j.pass(); assert.equal(await s.open(ada, it.id), 'changed there'); assert.equal(((await s.item(ada, it.id)).data as { size?: number }).size, 13);
  g.trash(now.id); await w.pass(HOUR); await j.pass(); await assert.rejects(s.item(ada, it.id)); const bin = (await s.core.ok(ada, 'bin.list')).items; assert.equal(bin.length, 1); await s.core.ok(ada, 'bin.restore', { params: { id: it.id } } as never); await w.pass(HOUR); await j.pass(); assert.equal(now.trashed, false, 'put back here, it’s put back there'); assert.equal(await s.open(ada, it.id), 'changed there');
});
test('emptied here for good, it goes to Google’s bin; gone there for good, it goes from here', async () => {
  const j = await joined(), { s, g, w } = j; await j.connect(); const a = await s.up(ada, 'A.txt', 'a words'), b = await s.up(ada, 'B.txt', 'b words'); await j.pass(); const fa = g.of('A.txt')!, fb = g.of('B.txt')!;
  await s.remove(ada, a.id); await w.pass(HOUR); await j.pass(); assert.equal(fa.trashed, false, 'in the Bin here, it’s still there'); await s.tidy(31); await s.tidy(33); await w.pass(HOUR); await j.pass(); assert.equal(fa.trashed, true); assert.equal((await s.all('SELECT 1 FROM stored WHERE place = ?1', fa.id)).length, 0);
  g.erase(fb.id); await w.pass(HOUR); await j.pass(); await assert.rejects(s.item(ada, b.id)); assert.equal((await j.room())!.count, 0);
});
test('people in a space open what’s in someone’s Drive with nothing of Google’s; what others have too is never only there', async () => {
  const j = await joined(), { s, g } = j; await j.connect(); const it = await s.up(ada, 'Shared.txt', 'for everyone', { space: 'spc_home' }); await j.pass(); assert.deepEqual(g.names(), ['Shared.txt']); assert.equal(await s.open(maya, it.id), 'for everyone');
  await assert.rejects(s.copy(maya, it.id), /someone else’s Google Drive/); assert.equal((await s.room(maya)).drive, undefined); assert.deepEqual((await s.core.ok(maya, 'drive.look')).files, []);
  g.signOut(); await j.w.pass(2 * HOUR); await j.pass(); const no = await s.core.raw(maya, 'file.get', { params: { id: it.id } }); assert.match(await no.text(), /whoever added it/);
});
test('disconnecting: brought back first, or left there and opened again later', async () => {
  const j = await joined(), { s, g } = j; await j.connect(); const it = await s.up(ada, 'Keep.txt', 'keep me'); await j.pass(); assert.equal(s.kept(), 0);
  await j.w.t.ok(ada, 'connections.end', { params: { id: ID }, query: { keep: '1' } }); assert.equal(g.revoked, 0); assert.equal((await j.state()).state, 'off'); const r = (await j.room())!; assert.deepEqual([r.state, r.count], ['off', 1]); assert.deepEqual(g.names(), ['Keep.txt']); assert.equal((await s.core.raw(ada, 'file.get', { params: { id: it.id } })).status === 200, false); const later = await s.up(ada, 'Later.txt', 'stays'); await j.pass(); assert.deepEqual(g.names(), ['Keep.txt']);
  assert.equal(await j.connect(), '/settings/storage?on=google-drive'); await j.pass(); assert.equal(await s.open(ada, it.id), 'keep me'); assert.equal(await s.open(ada, later.id), 'stays');
  await j.set('back'); await j.pass(); assert.equal(await s.open(ada, it.id), 'keep me'); assert.equal(s.kept(), 2); assert.deepEqual(g.names(), ['Keep.txt'], 'nothing there is deleted'); assert.equal((await j.state()).state, 'off'); assert.equal(g.revoked, 1); assert.equal(await j.room(), undefined);
});
test('bringing back needs room for it', async () => {
  const j = await joined({ gb: '0.000001' }), { s } = j; await j.connect(); await s.up(ada, 'One.txt', 'x'.repeat(700)); await j.pass(); await s.up(ada, 'Two.txt', 'y'.repeat(700)); await j.pass(); assert.equal((await j.room())!.count, 2); await assert.rejects(j.set('back'), /isn’t room/); assert.equal((await j.room())!.state, 'on');
});
test('leaving InFlite: what others have comes back first, their Drive keeps the rest, and Google’s told to forget InFlite', async () => {
  const j = await joined(), { s, g } = j; await j.connect(); const it = await s.up(ada, 'Home.txt', 'for the house', { space: 'spc_home' }); await s.up(ada, 'Mine.txt', 'mine'); await j.pass(); assert.equal(s.kept(), 0);
  await s.core.ok(background(ada, 'system'), 'drive.leave'); await j.w.t.ok(background(ada, 'system'), 'live.remove'); await s.gone(ada); assert.equal(g.revoked, 1); assert.deepEqual(g.names(), ['Home.txt', 'Mine.txt']); assert.deepEqual(await s.all('SELECT * FROM drives'), []);
  const has = await s.all<{ id: string }>('SELECT id FROM items WHERE deleted IS NULL AND title = ?1', 'Home.txt'); if (has.length) assert.equal(await s.open(maya, it.id), 'for the house');
});
test('a picture in a note stays with the note; one that isn’t in any goes, once it’s had time to be', async () => {
  const j = await joined(), { s, g, w } = j; await j.connect(); const pic = await s.up(ada, 'Boiler.png', 'a picture', { mime: 'image/png' }), loose = await s.up(ada, 'Garden.png', 'another', { mime: 'image/png' });
  await j.pass(); assert.deepEqual(g.names(), [], 'neither’s been long enough here to know'); await s.core.ok(ada, 'items.make', { body: { type: 'document', title: 'Boiler', space: 'me', data: { kind: 'note', body: `<p>This one</p><img src="/v2/files/${pic.id}" alt="">` } } } as never);
  // (core's clock is the real one)
  await s.env.DB.prepare('UPDATE stored SET made = made - 180000').run(); await s.env.DB.prepare('UPDATE drives SET after = after - 180000, at = at - 180000').run(); await w.pass(3 * 60e3); await j.pass(); assert.deepEqual(g.names(), ['Garden.png']); assert.equal((await j.room())!.here.count, 0); await j.set('all'); await w.pass(HOUR); await j.pass(); assert.deepEqual(g.names(), ['Garden.png']); assert.equal(await s.open(ada, pic.id), 'a picture'); assert.equal(await s.open(ada, loose.id), 'another'); assert.equal((await j.room())!.moving, undefined);
});

/* ---- never the last copy ---- */
const done = (j: Awaited<ReturnType<typeof joined>>, id: string, file: { id: string; bytes: Uint8Array }, name: string) => j.row(id).then((r) => j.s.core.ok(background(ada, 'system'), 'drive.did', { body: { did: 'sent', key: r.key as string, file: file.id, md5: createHash('md5').update(file.bytes).digest('hex'), size: file.bytes.length, who: 'ada@example.com', name, old: false } }));
test('letting go while a file’s being checked: it isn’t left only in a Drive nobody can open', async () => {
  const j = await joined(), { s, g } = j; await j.connect(); await j.pass(); const it = await s.up(ada, 'Big.txt', 'still here'), key = (await j.row(it.id)).key as string, real = s.env.FILES.get.bind(s.env.FILES); g.files.set('there', { id: 'there', name: 'Big.txt', mimeType: 'text/plain', parents: [], bytes: new TextEncoder().encode('still here'), trashed: false });
  s.env.FILES.get = (async (k: string, o?: never) => { if (k === key && !o) await s.core.ok(background(ada, 'system'), 'drive.off'); return real(k, o); }) as never; assert.deepEqual(await done(j, it.id, g.files.get('there')!, 'Big.txt'), { ok: false }); s.env.FILES.get = real as never;
  assert.equal((await j.row(it.id)).place, null); assert.equal(await s.open(ada, it.id), 'still here');
});
test('leaving while files are still going there: nothing shared is sent after what was there has come back', async () => {
  const j = await joined(), { s, g } = j; await j.connect(); const it = await s.up(ada, 'Home.txt', 'for the house', { space: 'spc_home' }); await j.pass(); assert.equal(s.kept(), 0);
  await s.core.ok(background(ada, 'system'), 'drive.leave'); assert.equal(s.kept(), 1); const { job } = await s.core.ok(background(ada, 'system'), 'drive.next'); assert.notEqual(job.do, 'send'); assert.deepEqual(await done(j, it.id, g.of('Home.txt')!, 'Home.txt'), { ok: false }); assert.equal(s.kept(), 1); assert.equal(await s.open(maya, it.id), 'for the house');
});
test('deleted there and then restored there: it comes out of the Bin here, and is never binned after them', async () => {
  const j = await joined(), { s, g, w } = j; await j.connect(); const it = await s.up(ada, 'Will.txt', 'my will'), two = await s.up(ada, 'Lease.txt', 'a lease'); await j.pass(); const f = g.of('Will.txt')!, f2 = g.of('Lease.txt')!; g.trash(f.id); g.trash(f2.id); await w.pass(HOUR); await j.pass(); await assert.rejects(s.item(ada, it.id));
  f.trashed = false; g.touch(f.id); await w.pass(HOUR); await j.pass(); assert.equal(await s.open(ada, it.id), 'my will');
  // (one that had already gone from the Bin here stays theirs)
  await s.core.ok(ada, 'bin.remove', { params: { id: two.id } } as never); f2.trashed = false; g.touch(f2.id); await w.pass(HOUR); await j.pass(); await s.tidy(33); await w.pass(HOUR); await j.pass(); assert.equal(f2.trashed, false); assert.equal((await s.all('SELECT 1 FROM stored WHERE place = ?1', f2.id)).length, 0);
});
test('what’s done there while it’s disconnected is known when it’s connected again', async () => {
  const j = await joined({ page: 2 }), { s, g, w } = j; await j.connect(); const log = await s.up(ada, 'Log.txt', 'one'), gone = await s.up(ada, 'Gone.txt', 'gone'), same = await s.up(ada, 'Same.txt', 'same'), bin = await s.up(ada, 'Bin.txt', 'binned'); await j.pass();
  await w.t.ok(ada, 'connections.end', { params: { id: ID }, query: { keep: '1' } }); g.edit(g.of('Log.txt')!.id, 'one two three'); g.erase(g.of('Gone.txt')!.id); g.trash(g.of('Bin.txt')!.id);
  await j.connect(); await j.pass(); assert.equal(await s.open(ada, log.id), 'one two three'); assert.equal(await s.open(ada, same.id), 'same'); await assert.rejects(s.item(ada, bin.id)); assert.equal((await s.item(ada, gone.id)).title, 'Gone.txt', 'not being listed isn’t having gone');
  await j.set('back'); await j.pass(); await w.pass(HOUR); await j.pass(); assert.equal(await s.open(ada, log.id), 'one two three', 'what they last put in it, not as much of it as there used to be'); await assert.rejects(s.item(ada, gone.id)); assert.equal((await j.state()).state, 'off', 'and it’s over');
});
test('a Drive that shows InFlite nothing at all isn’t one where everything’s been deleted', async () => {
  const j = await joined(), { s, g, w } = j; await j.connect(); const it = await s.up(ada, 'Here.txt', 'here'); await j.pass(); await w.pass(HOUR); await j.pass(); const all = new Map(g.files); g.files.clear(); await j.set('back'); await j.pass(); assert.equal((await s.item(ada, it.id)).title, 'Here.txt'); assert.equal((await j.row(it.id)).lost, null);
  for (const [k, v] of all) g.files.set(k, v); await s.env.DB.prepare('UPDATE stored SET wait = NULL').run(); await w.pass(7 * HOUR); await j.pass(); assert.equal(await s.open(ada, it.id), 'here'); assert.equal((await j.state()).state, 'off');
});
test('changed there a moment ago: it says so, rather than sending it cut short', async () => {
  const j = await joined(), { s, g } = j; await j.connect(); const it = await s.up(ada, 'Fast.txt', 'short'); await j.pass(); g.edit(g.of('Fast.txt')!.id, 'a good deal longer'); const r = await s.core.raw(ada, 'file.get', { params: { id: it.id } }); assert.match(await r.text(), /just been changed in Google Drive/); await j.pass(); assert.equal(await s.open(ada, it.id), 'a good deal longer');
});
test('what somebody else put in it stays here: it may say where they were, or be a draft of theirs', async () => {
  const j = await joined(), { s, g } = j; await j.connect(); const it = await s.up(ada, 'Ours.txt', 'from ada', { space: 'spc_home' }); await j.pass(); await s.up(maya, 'Ours.txt', 'from maya', { replaces: it.id }); await j.set('all'); await j.pass(); assert.ok(![...g.files.values()].some((f) => new TextDecoder().decode(f.bytes) === 'from maya')); assert.equal(await s.open(ada, it.id), 'from maya');
});
test('another Google account, with nothing in the first: new files go to the new one', async () => {
  const j = await joined(), { s, g } = j; await j.connect(); await j.pass(); g.who = 'other@example.com'; assert.equal(await j.connect(), '/settings/storage?on=google-drive'); assert.deepEqual([(await j.room())!.state, (await j.room())!.who], ['on', 'other@example.com']); await s.up(ada, 'New.txt', 'new'); await j.pass(); assert.deepEqual(g.names(), ['New.txt']);
});
test('one they may not rename, or that Google won’t hand over, doesn’t sign it out or hold up the rest', async () => {
  const j = await joined(), { s, g, w } = j; await j.connect(); const a = await s.up(ada, 'A.txt', 'a'), b = await s.up(ada, 'B.txt', 'bb'), c = await s.up(ada, 'C.txt', 'ccc'); await j.pass(); const fa = g.of('A.txt')!.id;
  const no = (reason: string, on: (p: string, m: string) => boolean) => { const t = (p: string, m: string): Response | null => { if (!on(p, m)) return null; g.trouble.push(t); return new Response(JSON.stringify({ error: { code: 403, message: 'The user does not have sufficient permissions for this file.', errors: [{ reason }] } }), { status: 403 }); }; g.trouble.push(t); };
  no('insufficientFilePermissions', (p, m) => p.endsWith(fa) && m === 'PATCH'); await s.alter(ada, a.id, { title: 'A2.txt' }); await s.alter(ada, b.id, { title: 'B2.txt' }); await w.pass(HOUR); await j.pass(); assert.equal((await j.state()).state, 'on'); assert.deepEqual(g.names(), ['A.txt', 'B2.txt', 'C.txt']); g.trouble.length = 0;
  let asks = 0; const real = g.answer; g.answer = async (u, i) => u.includes(`${fa}?alt=media`) ? (asks++, new Response(JSON.stringify({ error: { code: 403, errors: [{ reason: 'cannotDownloadAbusiveFile' }] } }), { status: 403 })) : real(u, i);
  await j.set('back'); await j.pass(); assert.equal(await s.open(ada, b.id), 'bb'); assert.equal(await s.open(ada, c.id), 'ccc'); assert.equal((await j.state()).state, 'on'); assert.match(await (await s.core.raw(ada, 'file.get', { params: { id: a.id } })).text(), /Try it in Google Drive/); const n = asks; await w.pass(60e3); await j.pass(); assert.ok(asks - n < 2, 'it isn’t asked for again and again');
});
test('an answer that’s lost once it’s all there: it’s asked about again, and not put there twice', async () => {
  const j = await joined(), { s, g, w } = j; await j.connect(); await j.pass(); await s.up(ada, 'Once.txt', 'once'); const core = w.env.CORE as unknown as { call(c: Call): Promise<unknown> }, real = core.call; let lost = 0;
  core.call = async (c) => { if (c.route === 'drive.did' && lost < 3) { lost++; throw new Error('gone quiet'); } return real(c); }; for (let i = 0; i < 6; i++) { await j.pass(); await s.env.DB.prepare('UPDATE stored SET wait = NULL').run(); await w.pass(HOUR); } core.call = real; await j.pass(); assert.ok(lost > 1); assert.equal([...g.files.values()].filter((f) => f.name === 'Once.txt').length, 1); assert.equal(s.kept(), 0);
});
test('signed out for a week with something waiting for Google’s bin: InFlite doesn’t say it’s unwell', async () => {
  const j = await joined(), { s, g } = j; await j.connect(); const it = await s.up(ada, 'Old.txt', 'old'); await j.pass(); g.signOut(); await s.remove(ada, it.id); await s.tidy(31); await s.tidy(33); await s.env.DB.prepare('UPDATE stored SET gone = 1').run(); const h = await healthy(s.env as never, Date.now()); assert.ok(!(h.jobs ?? []).some((x) => /cleared/.test(x.say ?? '')), JSON.stringify(h.jobs));
});
test('a great many notes and files: finding what may go doesn’t take longer for it', async () => {
  const j = await joined(), { s } = j; await j.connect(); await j.pass(); const db = s.env.DB, body = 'x'.repeat(3000), one = (await s.up(ada, 'P.png', 'p', { mime: 'image/png' })).id;
  await db.prepare(`INSERT INTO items (id, space, owner, type, title, data, links, version, seq, created, updated, source) WITH RECURSIVE k(n) AS (SELECT 1 UNION ALL SELECT n + 1 FROM k WHERE n < 2300) SELECT printf('itm_%020d', k.n), i.space, i.owner, 'document', 'n' || k.n, CASE WHEN k.n > 300 THEN json_set(i.data, '$.file', 'k' || k.n) ELSE json_object('kind', 'note', 'body', '<img src="/v2/files/' || printf('itm_%020d', k.n + 300) || '">${body}') END, '[]', 1, 1000 + k.n, 1, 1, i.source FROM k JOIN items i ON i.id = ?1`).bind(one).run(); await db.prepare("INSERT INTO stored (key, account, size, mime, made) SELECT json_extract(data, '$.file'), owner, 10, 'image/png', 1 FROM items WHERE title LIKE 'n%' AND json_extract(data, '$.file') IS NOT NULL").run();
  const t = performance.now(), here = (await j.room())!.here.count, took = performance.now() - t; assert.equal(here, 1701, 'the three hundred in notes stay'); assert.ok(took < 1500, `${Math.round(took)} ms`);
});
test('put there, and deleted there before InFlite had written it down: it’s sent again, and never left only in Google’s bin', async () => {
  const j = await joined(), { s, g, w } = j; await j.connect(); await j.pass(); const it = await s.up(ada, 'Deed.txt', 'the deed'); const core = w.env.CORE as unknown as { call(c: Call): Promise<unknown> }, real = core.call; let lost = 0;
  core.call = async (c) => { if (c.route === 'drive.did' && !lost) { lost++; throw new Error('gone quiet'); } return real(c); }; await j.pass(); core.call = real; assert.equal(lost, 1); const f = g.of('Deed.txt')!; g.trash(f.id); await w.pass(HOUR); await j.pass();
  await s.env.DB.prepare('UPDATE stored SET wait = NULL').run(); await w.pass(HOUR); await j.pass(); const at = (await j.row(it.id)).place; assert.ok(at && at !== f.id); g.erase(f.id); assert.equal(await s.open(ada, it.id), 'the deed');
});
test('leaving InFlite with shared files they’ve changed there since: others have them as they are now', async () => {
  const j = await joined(), { s, g } = j; await j.connect(); const a = await s.up(ada, 'Long.txt', 'first', { space: 'spc_home' }), b = await s.up(ada, 'Even.txt', 'aaaaa', { space: 'spc_home' }); await j.pass(); g.edit(g.of('Long.txt')!.id, 'first and more'); g.edit(g.of('Even.txt')!.id, 'bbbbb');
  await s.core.ok(background(ada, 'system'), 'drive.leave'); await j.w.t.ok(background(ada, 'system'), 'live.remove'); assert.equal(s.kept(), 2); assert.equal(await s.open(maya, a.id), 'first and more'); assert.equal(await s.open(maya, b.id), 'bbbbb');
});
test('one put in another account’s Drive isn’t written down as being in this one', async () => {
  const j = await joined(), { s, g } = j; await j.connect(); await j.pass(); const it = await s.up(ada, 'Mixed.txt', 'whose'), r = await j.row(it.id), b = new TextEncoder().encode('whose'); assert.deepEqual(await s.core.ok(background(ada, 'system'), 'drive.did', { body: { did: 'sent', key: r.key as string, file: 'theirs', md5: createHash('md5').update(b).digest('hex'), size: b.length, who: 'other@example.com', name: 'Mixed.txt', old: false } }), { ok: false }); assert.equal(await s.open(ada, it.id), 'whose'); await j.pass(); assert.deepEqual(g.names(), ['Mixed.txt']);
});
test('made shorter there, or gone and then back: neither’s mistaken for something else', async () => {
  const j = await joined(), { s, g, w } = j; await j.connect(); const it = await s.up(ada, 'Notes.txt', 'a long list of things'); await j.pass(); const f = g.of('Notes.txt')!; g.edit(f.id, 'short'); assert.match(await (await s.core.raw(ada, 'file.get', { params: { id: it.id }, headers: { range: 'bytes=10-15' } })).text(), /just been changed/); await j.pass(); assert.equal(await s.open(ada, it.id), 'short');
  g.trash(f.id); await w.pass(HOUR); await j.pass(); g.files.delete(f.id); g.touch(f.id); await w.pass(HOUR); await j.pass(); await assert.rejects(s.item(ada, it.id)); f.trashed = false; g.files.set(f.id, f); g.touch(f.id); await w.pass(HOUR); await j.pass(); assert.equal(await s.open(ada, it.id), 'short');
});
