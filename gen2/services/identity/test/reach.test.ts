// What each connection may reach: as it was before anyone could choose, as it's chosen, and changing it afterwards.
import assert from 'node:assert/strict'; import { readFileSync, readdirSync } from 'node:fs'; import { join as join_ } from 'node:path'; import { DatabaseSync } from 'node:sqlite'; import { test, type TestContext } from 'node:test';
import { DIRECT, Reach, ScopeName, allowed, routes, type Actor, type AnswerOf, type Area, type BodyOf, type RouteSpec, type Scope } from '@inflite/contract'; import { hashText } from '@inflite/server'; import { testActor } from '@inflite/server/testing.ts';
import { reachOf, wider } from '../src/reach.ts'; import { sweep } from '../src/sweep.ts'; import { did, join, migrations, refused, resolved, who, world, type World } from './support/people.ts';
const MIN = 60e3, HOUR = 60 * MIN, iso = (t: number) => new Date(t).toISOString(), system = (account: string) => testActor({ account, via: 'system', access: '', fresh: false }), every = [...ScopeName.options];
const GRANT = `if2g_${'k'.repeat(43)}`, base: Reach = { scopes: ['day:read', 'items:read'], spaces: [], acts: 'ask', until: null };
type Set = BodyOf<'access.set'>;
/** The clock, which only moves when it's told to. */
function clock(t: TestContext) { t.mock.timers.enable({ apis: ['Date'], now: Date.now() }); return (ms: number) => t.mock.timers.tick(ms); }
/** Maya, and an app she let in. `old`: as a release from before this wrote it. */
async function letIn(o: { reach?: Partial<Reach>; asked?: Scope[]; old?: Scope[]; known?: boolean } = {}, w: World = world()) {
  const p = await join(w), a: Actor = { ...await who(w, p), fresh: true }, stale: Actor = { ...a, fresh: false }, reach = { ...base, ...o.reach }; let id = 'app_old';
  if (o.old) await w.db.prepare('INSERT INTO apps (id, hash, account, name, scopes, created, site) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(id, await hashText(GRANT), p.id, 'Claude', JSON.stringify(o.old), Date.now(), 'https://2.inflite.ai').run();
  else id = (await w.t.ok(system(p.id), 'app.grant', { body: { grant: GRANT, name: 'Claude', scopes: reach.scopes, reach, asked: o.asked ?? ['day:read', 'items:read', 'notes:read', 'mail:read', 'plans:write'], known: o.known } })).access;
  const set = (body: Set, as = a) => w.t.call(as, 'access.set', { params: { id }, body }), now = () => resolved(w, { token: GRANT }), row = () => w.row<{ scopes: string; reach: string | null; asked: string | null; known: number | null }>('SELECT scopes, reach, asked, known FROM apps WHERE id = ?', id);
  return { w, p, a, stale, id, set, now, row, ok: async (body: Set, as = a) => (await did<{ access: { reach: Reach; first?: boolean } }>(set(body, as))).access, listed: async () => (await w.t.ok(a, 'access.list')).access.find((x) => x.id === id)! };
}
type Let = Awaited<ReturnType<typeof letIn>>;
/** Connected again, under a name, with nothing of Mail's. Whether it's known to have read any. */
async function back(s: Let, name: string, account = s.p.id) { const grant = `if2g_${`${name}${account}`.replace(/\W/g, 'q').padEnd(43, 'z')}`; await s.w.t.ok(system(account), 'app.grant', { body: { grant, name, scopes: ['day:read'], reach: { ...base, scopes: ['day:read'] }, asked: ['day:read', 'mail:read'] } }); return (await resolved(s.w, { token: grant }))!.mailed; }

test('one from before keeps what it had', async () => {
  const s = await letIn({ old: ['items:read'] }), by = (await s.now())!; assert.deepEqual([by.scopes, by.acts, by.app, by.known, 'spaces' in by, 'held' in by], [['items:read', 'notes:read'], 'ask', 'Claude', false, false, false]);
  const x = await s.listed(); assert.deepEqual([x.first, x.reach, x.scopes, x.asked], [true, { scopes: ['items:read', 'notes:read'], spaces: 'all', acts: 'ask', until: null }, ['items:read', 'notes:read'], ['items:read', 'notes:read']]);
  assert.deepEqual((await (await letIn({ old: ['day:read', ...DIRECT] })).now())!.scopes, ['day:read'], 'but for what changes things directly');
});
test('a new one gives an older release nothing', async () => {
  const s = await letIn(), t = await s.w.t.ok(s.a, 'token.make', { body: { name: 'Script', scopes: ['day:read', 'items:write'], days: 1 } }); assert.equal((await s.row())!.scopes, '[]'); assert.equal((await s.w.row<{ scopes: string }>('SELECT scopes FROM tokens'))!.scopes, '[]');
  const by = (await resolved(s.w, { token: t.token }))!; assert.deepEqual([by.scopes, 'spaces' in by, 'acts' in by, 'app' in by], [['day:read', 'items:write'], false, false, false], 'and a token has all it was made with'); assert.deepEqual((await s.w.t.ok(s.a, 'access.list')).access.find((x) => x.id === t.id)!.scopes, ['day:read', 'items:write']);
  assert.deepEqual((await s.now())!.spaces, []); assert.equal((await s.listed()).first, undefined);
});
test('a token from before keeps all it had, what changes things too', async () => {
  const w = world(), p = await join(w), token = `if2_${'t'.repeat(43)}`; await w.db.prepare("INSERT INTO tokens (id, hash, account, name, scopes, created, expires) VALUES ('tok_old', ?, ?, 'Script', ?, 1, 9e12)").bind(await hashText(token), p.id, JSON.stringify(['items:read', ...DIRECT])).run();
  assert.deepEqual([...(await resolved(w, { token }))!.scopes].sort(), ['items:read', 'notes:read', ...DIRECT].sort());
});
test('one let in with nothing said of its reach gets nothing shared', async () => {
  const w = world(), p = await join(w); await w.t.ok(system(p.id), 'app.grant', { body: { grant: GRANT, name: 'Planner', scopes: ['day:read', 'items:write'] } }); const by = (await resolved(w, { token: GRANT }))!; assert.deepEqual([by.scopes, by.spaces, by.acts], [['day:read'], [], 'ask']);
  // (and one kept by identity from before, which knew only of the scopes beside it, and there the front door sends none)
  const s = await letIn({ old: [] }); assert.deepEqual((await s.now())!.scopes, []); assert.equal(await refused(s.set({ scopes: ['day:read'] })), 'cannot');
});
test('less is at once, more needs a passkey', async () => {
  const s = await letIn({ reach: { scopes: ['day:read', 'items:read', 'mail:read'], spaces: ['spc_home', 'spc_club'] } });
  await s.ok({ scopes: ['day:read', 'items:read'] }, s.stale); assert.deepEqual((await s.now())!.scopes, ['day:read', 'items:read']); await s.ok({ spaces: ['spc_home'] }, s.stale); assert.deepEqual((await s.now())!.spaces, ['spc_home']);
  for (const more of [{ scopes: ['day:read', 'items:read', 'mail:read'] }, { spaces: 'all' }, { spaces: ['spc_club'] }, { acts: 'own' }, { more: { scopes: ['mail:read'], spaces: [], until: iso(Date.now() + HOUR) } }] as Partial<Reach>[]) { assert.equal(await refused(s.set(more, s.stale)), 'confirm', JSON.stringify(more)); }
  assert.deepEqual([(await s.now())!.scopes, (await s.now())!.spaces], [['day:read', 'items:read'], ['spc_home']], 'and nothing of it was kept');
  assert.equal(await refused(s.set({ scopes: ['money:read'] })), 'cannot', 'never asked for'); assert.equal(await refused(s.set({ more: { scopes: ['money:read'], spaces: [], until: iso(Date.now() + HOUR) } })), 'cannot'); assert.equal(await refused(s.set({ scopes: ['items:write'] })), 'cannot', 'nor does anyone give this one');
  assert.deepEqual((await s.ok({ scopes: ['mail:read'], spaces: 'all' })).reach, { scopes: ['mail:read'], spaces: 'all', acts: 'ask', until: null }); assert.ok(!('spaces' in (await s.now())!)); await s.ok({ scopes: [] }, s.stale); assert.deepEqual((await s.now())!.scopes, []);
});
test('what it lasts is the same: sooner is at once, later needs a passkey', async () => {
  const s = await letIn(), at = (ms: number) => ({ until: iso(Date.now() + ms) }); await s.ok(at(48 * HOUR), s.stale); await s.ok(at(24 * HOUR), s.stale); assert.equal(await refused(s.set(at(30 * HOUR), s.stale)), 'confirm'); assert.equal(await refused(s.set({ until: null }, s.stale)), 'confirm'); assert.equal((await s.ok({ until: null })).reach.until, null);
});
test('it works on the next request', async () => { const s = await letIn({ reach: { spaces: 'all' } }); assert.deepEqual((await s.now())!.scopes, ['day:read', 'items:read']); await s.ok({ scopes: ['day:read'], spaces: [] }); const by = (await s.now())!; assert.deepEqual([by.scopes, by.spaces, by.access], [['day:read'], [], s.id]); });
test('it ends when it said it would, and then it has to be connected again', async (t) => {
  const on = clock(t), s = await letIn({ reach: { until: iso(Date.now() + 24 * HOUR) } }); on(24 * HOUR - MIN); assert.ok(await s.now()); on(MIN); assert.equal(await s.now(), null); assert.ok(await s.listed(), 'it’s still there to be seen, and ended');
  // (the sign-in library lets go of it for good the first time it's refused, so InFlite mustn't say that it's let in again)
  for (const body of [{ until: null }, { until: iso(Date.now() + HOUR) }, { scopes: [] }, { more: { scopes: ['mail:read'], spaces: [], until: iso(Date.now() + HOUR) } }] as Partial<Reach>[]) { const r = await s.set(body); assert.ok(!r.ok); assert.deepEqual([r.error.code, r.error.message], ['cannot', 'Its time is up. To let it in again, connect it again from the app.']); } assert.equal(await s.now(), null);
  const u = await letIn({ reach: { until: iso(Date.now() + HOUR) } }); on(59 * MIN); await u.ok({ until: iso(Date.now() + 2 * HOUR) }); on(90 * MIN); assert.ok(await u.now(), 'one that still has time goes on being changed'); await u.ok({ until: null }); on(900 * HOUR); assert.ok(await u.now());
});
test('one that has been able to read Mail is known to have been, for good', async (t) => {
  const on = clock(t), mail = async (s: Awaited<ReturnType<typeof letIn>>) => (await s.now())?.mailed, never = await letIn(); assert.equal(await mail(never), undefined); await never.ok({ scopes: ['day:read', 'notes:read'] }); assert.ok(!('mailed' in (await never.now())!));
  // (let in with it, given it later, or only for an hour)
  const had = await letIn({ reach: { scopes: ['day:read', 'mail:read'] } }); assert.equal(await mail(had), true); await had.ok({ scopes: ['day:read'] }, had.stale); assert.deepEqual([await mail(had), (await had.now())!.scopes], [true, ['day:read']], 'after it’s taken away');
  await never.ok({ scopes: ['day:read', 'mail:read'] }); await never.ok({ scopes: ['day:read'] }); await never.ok({ spaces: 'all' }); assert.equal(await mail(never), true);
  const hour = await letIn(); await hour.ok({ more: { scopes: ['mail:read'], spaces: [], until: iso(Date.now() + HOUR) } }); assert.equal(await mail(hour), true); on(2 * HOUR); assert.deepEqual([await mail(hour), (await hour.now())!.scopes], [true, ['day:read', 'items:read']], 'after its hour'); await hour.ok({ scopes: ['day:read'] }); assert.equal(await mail(hour), true);
});
test('one from before that could read Mail counts, before and after it’s first changed', async () => {
  const s = await letIn({ old: ['day:read', 'mail:read'] }); assert.equal((await s.now())!.mailed, true); await s.ok({ scopes: ['day:read'] }); assert.equal((await s.now())!.mailed, true); assert.equal((await (await letIn({ old: ['day:read'] })).now())!.mailed, undefined);
  // (one kept by the release before this, which had its reach and said nothing of Mail, and had it for an hour that's over)
  for (const [reach, want] of [[{ ...base, scopes: ['mail:read'] }, true], [{ ...base, more: { scopes: ['mail:read'], spaces: [], until: iso(1000) } }, true], [base, undefined]] as const) { const u = await letIn(); await u.w.db.prepare('UPDATE apps SET mailed = NULL, reach = ? WHERE id = ?').bind(JSON.stringify(reach), u.id).run(); assert.equal((await u.now())!.mailed, want); await u.ok({ scopes: ['day:read'] }); assert.equal((await u.now())!.mailed, want); }
});
test('connected again under the same name, it’s still one that has read Mail; asking for Mail and not being given it isn’t reading it', async () => {
  const s = await letIn({ reach: { scopes: ['mail:read'] } }), again = async (name: string, account = s.p.id) => { const grant = `if2g_${`${name}${account}`.replace(/\W/g, 'q').padEnd(43, 'z')}`; await s.w.t.ok(system(account), 'app.grant', { body: { grant, name, scopes: ['day:read'], reach: { ...base, scopes: ['day:read'] }, asked: ['day:read', 'mail:read'] } }); return (await resolved(s.w, { token: grant }))!.mailed; };
  assert.equal(await again('Claude'), true); assert.equal(await again('Planner'), undefined); assert.equal(await again('Claude', (await join(s.w, 'Tom')).id), undefined, 'and it’s Maya’s, not Tom’s');
});
test('one that has read Mail is known to have when it’s ended and connected again, however it ended, until the account goes', async () => {
  for (const [how, end] of [['ended', (s: Let) => s.w.t.ok(s.a, 'access.end', { params: { id: s.id } })], ['with everything else', (s: Let) => s.w.t.ok(s.stale, 'access.notme')], ['by itself', (s: Let) => s.w.db.prepare('DELETE FROM apps').run()]] as const) for (const gave of ['at once', 'at once, for an hour', 'later', 'for an hour'] as const) {
    const s = await letIn({ reach: gave === 'at once' ? { scopes: ['mail:read'] } : gave === 'at once, for an hour' ? { more: { scopes: ['mail:read'], spaces: [], until: iso(Date.now() + HOUR) } } : {} }), names = async () => (await s.w.t.ok(system(s.p.id), 'identity.export') as { readMail: string[] }).readMail; if (gave === 'later') await s.ok({ scopes: ['mail:read'] }); if (gave === 'for an hour') await s.ok({ more: { scopes: ['mail:read'], spaces: [], until: iso(Date.now() + HOUR) } });
    await end(s); assert.equal((await s.w.row<{ n: number }>('SELECT count(*) AS n FROM apps'))!.n, 0); assert.equal(await back(s, 'claude'), true, `${gave}, ${how}`); assert.equal(await back(s, 'Planner'), undefined); assert.equal(await back(s, 'Claude', (await join(s.w, 'Tom')).id), undefined); assert.deepEqual(await names(), ['Claude'], 'and it’s in the copy of everything');
    await s.w.db.prepare('DELETE FROM accounts WHERE id = ?').bind(s.p.id).run(); assert.deepEqual((await s.w.db.prepare('SELECT * FROM read_mail').all()).results, []);
  }
  const never = await letIn(); await never.w.t.ok(never.a, 'access.end', { params: { id: never.id } }); assert.equal(await back(never, 'Claude'), undefined);
  const more = await asker(); await did(more.want('mail')); await did(more.more({ what: 'mail', yes: true, hour: true })); await more.w.t.ok(more.a, 'access.end', { params: { id: more.id } }); assert.equal(await back(more, 'Claude'), true, 'given it when it asked');
});
test('those that could read Mail before any of this was written down are written down as it comes', () => {
  const db = new DatabaseSync(':memory:'), all = readdirSync(migrations).filter((f) => f.endsWith('.sql')).sort(), run = (f: string) => db.exec(readFileSync(join_(migrations, f), 'utf8')); for (const f of all.filter((f) => f < '0014')) run(f);
  const n = (db.prepare("SELECT count(*) AS n FROM pragma_table_info('accounts') WHERE \"notnull\" = 1 AND dflt_value IS NULL").get() as { n: number }).n; assert.ok(n > 0); db.exec('PRAGMA foreign_keys = OFF');
  const put = db.prepare("INSERT INTO apps (id, hash, account, name, scopes, reach, created) VALUES (?, ?, 'acc_maya', ?, ?, ?, 1)"); put.run('a', 'a', 'Claude', '["day:read","mail:read"]', null); put.run('b', 'b', 'claude', '[]', JSON.stringify({ ...base, more: { scopes: ['mail:read'], spaces: [], until: iso(1000) } })); put.run('c', 'c', 'Planner', '[]', JSON.stringify(base));
  for (const f of all.filter((f) => f.startsWith('0014'))) run(f); assert.deepEqual(db.prepare('SELECT id, mailed FROM apps ORDER BY id').all().map((r) => [r.id, r.mailed]), [['a', 1], ['b', 1], ['c', null]]); assert.deepEqual(db.prepare('SELECT account, name FROM read_mail').all().map((r) => [r.account, r.name]), [['acc_maya', 'Claude']]);
});
test('a session and a key of hers are never said to be an app that read Mail', async () => {
  const s = await letIn(), key = await s.w.t.ok(s.a, 'token.make', { body: { name: 'Script', scopes: ['mail:read'], days: 1 } }); assert.ok(!('mailed' in (await resolved(s.w, { token: key.token }))!)); assert.ok(!('mailed' in s.a));
});
test('Mail means it always asks', async () => {
  const s = await letIn({ reach: { acts: 'own' } }); assert.equal((await s.now())!.acts, 'own'); assert.equal(await refused(s.set({ scopes: ['day:read', 'mail:read'], acts: 'own' })), 'cannot');
  assert.equal((await s.ok({ scopes: ['day:read', 'mail:read'] })).reach.acts, 'ask'); assert.equal((await s.now())!.acts, 'ask'); assert.equal(await refused(s.set({ acts: 'own' })), 'cannot');
  await s.ok({ scopes: ['day:read'] }); assert.equal((await s.now())!.acts, 'ask', 'turning Mail off doesn’t turn that back'); assert.equal(await refused(s.set({ acts: 'own' }, s.stale)), 'confirm'); await s.ok({ acts: 'own' }); assert.equal((await s.now())!.acts, 'own');
  assert.equal((await (await letIn({ reach: { scopes: ['mail:read'], acts: 'own' } })).now())!.acts, 'ask', 'nor can one be let in like that');
});
test('a yes in the chat is between the two, for one that’s known and can’t read Mail', async () => {
  const s = await letIn({ known: true }); assert.equal(await refused(s.set({ acts: 'chat' }, s.stale)), 'confirm', 'more than it was'); assert.equal((await s.ok({ acts: 'chat' })).reach.acts, 'chat'); assert.deepEqual([(await s.now())!.acts, (await s.listed()).reach!.acts], ['chat', 'chat']); assert.equal(await refused(s.set({ acts: 'own' }, s.stale)), 'confirm', 'and at once is more than that');
  await s.ok({ acts: 'own' }); await s.ok({ acts: 'chat' }, s.stale); assert.equal((await s.now())!.acts, 'chat', 'less'); await s.ok({ scopes: [...base.scopes, 'mail:read'] }); assert.equal((await s.now())!.acts, 'ask', 'Mail means it always asks'); await s.ok({ scopes: base.scopes }, s.stale); assert.equal((await s.now())!.acts, 'ask', 'and only she moves it back'); assert.equal(await refused(s.set({ acts: 'chat', scopes: ['mail:read'] })), 'cannot'); assert.equal(await refused(s.set({ acts: 'chat', more: { scopes: ['mail:read'], spaces: [], until: iso(Date.now() + MIN) } })), 'cannot');
  for (const known of [false, undefined]) { const x = await letIn({ known, reach: { acts: 'chat' } }); assert.equal((await x.now())!.acts, 'ask', 'nor as it’s let in'); assert.equal(await refused(x.set({ acts: 'chat' })), 'cannot'); await x.ok({ acts: 'own' }); assert.equal((await x.now())!.acts, 'own'); }
  await s.ok({ acts: 'chat' }); assert.match(await (await s.w.t.raw(s.a, 'me.export')).text(), /"acts":"chat"/, 'and a copy of what’s held says so');
  // (one that's taken off the list of those InFlite knows, by a release, asks in InFlite from then)
  await s.w.db.prepare('UPDATE apps SET known = 0 WHERE id = ?').bind(s.id).run(); assert.deepEqual([(await s.now())!.acts, (await s.listed()).reach!.acts], ['ask', 'ask']);
});
test('an hour is an hour', async (t) => {
  const on = clock(t), s = await letIn({ reach: { acts: 'own' } }), had = await s.ok({ more: { scopes: ['mail:read'], spaces: ['spc_home'], until: iso(Date.now() + HOUR) } }); assert.deepEqual([had.reach.scopes, had.reach.spaces, had.reach.more?.scopes], [['day:read', 'items:read', 'mail:read'], ['spc_home'], ['mail:read']]);
  on(59 * MIN); let by = (await s.now())!; assert.deepEqual([by.scopes, by.spaces, by.acts], [['day:read', 'items:read', 'mail:read'], ['spc_home'], 'ask']);
  // (what's on for the hour is in the list the page has, so sending that back doesn't make it for good)
  await s.ok({ scopes: ['day:read', 'mail:read'] }, s.stale); assert.deepEqual((await s.now())!.scopes, ['day:read', 'mail:read']);
  on(2 * MIN); by = (await s.now())!; assert.deepEqual([by.scopes, by.spaces, by.acts], [['day:read'], [], 'ask']); assert.equal((await s.listed()).reach!.more, undefined);
});
test('an hour that ends while the page is open leaves nothing of itself, whatever the page sends', async (t) => {
  const on = clock(t), start = async () => { const s = await letIn(); await s.ok({ more: { scopes: ['mail:read'], spaces: ['spc_home'], until: iso(Date.now() + HOUR) } }); return s; }, after = async (s: Awaited<ReturnType<typeof letIn>>) => { const by = (await s.now())!; return [by.scopes, by.spaces]; }, list: Partial<Reach> = { scopes: ['day:read', 'mail:read'], spaces: ['spc_home', 'spc_club'] }, hour = { scopes: ['mail:read' as const], spaces: ['spc_home'] }, only = [['day:read'], ['spc_club']];
  // (the list was drawn while the hour was on, and is sent once it's over: by a page that says what was for the hour, and by one that says nothing of it, however just they've shown it's them)
  for (const body of [{ ...list, hour }, list]) { const s = await start(); on(61 * MIN); await s.ok(body); assert.deepEqual(await after(s), only); on(HOUR); await s.ok(body); assert.deepEqual(await after(s), only, 'nor the next time'); }
  // (something else changed meanwhile, and there's been another hour since)
  const s = await start(); on(61 * MIN); await s.ok({ until: iso(Date.now() + 90 * HOUR) }); await s.ok(list); assert.deepEqual(await after(s), only); await s.ok({ more: { scopes: ['items:read'], spaces: [], until: iso(Date.now() + HOUR) } }); on(61 * MIN); await s.ok({ scopes: ['day:read', 'mail:read', 'items:read'] }); assert.deepEqual((await s.now())!.scopes, ['day:read']);
  // (and what's only taken off is still at once, for anyone signed in as them)
  const less = await start(); on(61 * MIN); await less.ok({ scopes: ['day:read', 'mail:read'] }, less.stale); assert.deepEqual((await less.now())!.scopes, ['day:read']);
});
test('chosen once the hour’s over, it’s for good; and while it’s on, what the page says was for the hour stays so', async (t) => {
  const on = clock(t), s = await letIn(), none = { scopes: [], spaces: [] }, hour = { scopes: ['mail:read' as const], spaces: [] }; await s.ok({ more: { ...hour, until: iso(Date.now() + HOUR) } }); await s.ok({ scopes: ['day:read', 'items:read', 'mail:read'], spaces: ['spc_home'], hour }); on(61 * MIN); assert.deepEqual([(await s.now())!.scopes, (await s.now())!.spaces], [['day:read', 'items:read'], ['spc_home']]);
  assert.equal(await refused(s.set({ scopes: ['day:read', 'mail:read'], hour: none }, s.stale)), 'confirm'); await s.ok({ scopes: ['day:read', 'mail:read'], hour: none }); on(61 * MIN); assert.deepEqual((await s.now())!.scopes, ['day:read', 'mail:read']);
  await s.ok({ scopes: ['mail:read'] }); assert.deepEqual((await s.now())!.scopes, ['mail:read'], 'what lasts by now goes on lasting, whoever says nothing of an hour'); assert.ok(!('once' in (await s.listed()).reach!));
});
test('no longer than an hour, whatever’s asked, and taken away before it’s over it’s gone at once', async (t) => {
  const on = clock(t), s = await letIn(), give = { more: { scopes: ['mail:read' as const], spaces: [], until: iso(Date.now() + 900 * HOUR) } }; await s.ok(give); await s.ok({ scopes: ['day:read'] }, s.stale); assert.deepEqual((await s.now())!.scopes, ['day:read']); await s.ok(give); on(61 * MIN); assert.deepEqual((await s.now())!.scopes, ['day:read']);
});
test('no app can change its own reach, and nobody somebody else’s', async () => {
  const s = await letIn(), by = (await s.now())!; assert.equal(await refused(s.set({ scopes: ['day:read'] }, by)), 'not_allowed'); assert.equal(await refused(s.set({ scopes: ['day:read'] }, { ...by, fresh: true, scopes: '*' })), 'not_allowed');
  const tom = { ...await who(s.w, await join(s.w, 'Tom')), fresh: true }; assert.equal(await refused(s.set({ scopes: [] }, tom)), 'not_found'); assert.deepEqual((await s.now())!.scopes, ['day:read', 'items:read']);
  const t = await s.w.t.ok(s.a, 'token.make', { body: { name: 'Script', scopes: ['day:read'], days: 1 } }); for (const id of [t.id, s.a.access, 'app_nobody']) assert.equal(await refused(s.w.t.call(s.a, 'access.set', { params: { id }, body: { scopes: [] } })), 'not_found', id);
});
/** What an app may ask for that isn't a GET: each only puts something forward, or works something out. */
const PUTS_FORWARD = ['likes.suggest', 'plans.make', 'plans.move', 'plans.wish', 'routes.plan'];
test('no app is let change anything directly, new or old, whatever it asked for; a token still is', async () => {
  const fresh = await letIn({ reach: { scopes: every, spaces: 'all' }, asked: every }), old = await letIn({ old: every }), writes = (Object.entries(routes) as unknown as [string, RouteSpec][]).filter(([, r]) => r.method !== 'GET' && r.scope), may = (a: Actor) => writes.filter(([, r]) => allowed(a, r.scope!)).map(([n]) => n);
  for (const s of [fresh, old]) assert.deepEqual(may((await s.now())!).sort(), PUTS_FORWARD); assert.ok(writes.length > 30); const t = await fresh.w.t.ok(fresh.a, 'token.make', { body: { name: 'Script', scopes: every, days: 1 } }); assert.equal(may((await resolved(fresh.w, { token: t.token }))!).length, writes.length);
});
test('going back after less gives less', async () => {
  const s = await letIn({ old: ['day:read', 'items:read', 'mail:read', 'mail:send'] }), x = await s.ok({ scopes: ['day:read', 'items:read'] }, s.stale); assert.equal(x.first, undefined); const row = (await s.row())!; assert.equal(row.scopes, '[]'); assert.deepEqual(JSON.parse(row.asked!), ['day:read', 'items:read', 'mail:read', 'notes:read'], 'what it had is the most it can be given again');
  assert.deepEqual((await s.now())!.scopes, ['day:read', 'items:read']); assert.ok(!('spaces' in (await s.now())!), 'what wasn’t touched is as it was'); await s.ok({ scopes: ['mail:read', 'notes:read'] }); assert.equal(await refused(s.set({ scopes: ['mail:send'] })), 'cannot');
});
test('two changes at once: neither puts back what the other took away', async () => {
  const s = await letIn({ reach: { scopes: ['day:read', 'items:read', 'mail:read'], spaces: 'all' } }); await Promise.all([s.ok({ scopes: ['day:read'] }, s.stale), s.ok({ spaces: [] }, s.stale)]); const by = (await s.now())!; assert.deepEqual([by.scopes, by.spaces], [['day:read'], []]);
});
test('stopped, whoever asks is told so, and a front door from before that doesn’t look finds that it may do nothing', async () => { for (const old of [undefined, ['day:read', 'items:read'] as Scope[]]) { const s = await letIn({ old }); await s.w.db.prepare('UPDATE apps SET held = 1').run(); const by = (await s.now())!; assert.deepEqual([by.held, by.scopes, by.spaces], ['person', [], []]); await s.w.db.prepare('UPDATE apps SET held = NULL').run(); assert.ok((await s.now())!.scopes.length); } });
test('one InFlite doesn’t know is put down as only what it calls itself', async () => {
  const last = async (known: boolean) => { const s = await letIn({ known }); return (await s.w.t.ok(s.a, 'access.list')).recent.map((e) => e.say); }; assert.ok((await last(true)).includes('Let Claude in')); const says = await last(false); assert.ok(says.includes('Let in an app that calls itself “Claude”')); assert.ok(!says.includes('Let Claude in'));
});
test('whether it was let in at an address InFlite knows is kept with it', async () => { const s = await letIn({ known: true }); assert.equal((await s.now())!.known, true); assert.equal((await s.listed()).known, true); assert.equal((await letIn()).id.startsWith('app_'), true); });
test('a change is in the list of what’s happened, and a copy of what’s held says what each may reach', async () => {
  const s = await letIn({ reach: { spaces: ['spc_home'] } }); for (const spaces of [[], 'all', [], 'all', [], 'all', []] as Reach['spaces'][]) await s.ok({ spaces }); const says = (await s.w.t.ok(s.a, 'access.list')).recent.map((e) => e.say).filter((x) => /Claude/.test(x)); assert.equal(says.filter((x) => x === 'Changed what Claude may reach').length, 5, 'the last few, so the rest aren’t pushed out');
  const all = JSON.parse(await (await s.w.t.raw(s.a, 'me.export')).text()) as { apps?: unknown[]; identity?: { apps: unknown[] } }; assert.match(JSON.stringify(all), /"scopes":\["day:read","items:read"\]/);
});

/* ---- one that reads far too much, and what whoever runs InFlite allows ---- */
/** What an app of hers is given, as the front door counts it; what she's told; and pausing it or letting it go on. */
async function counted(t: TestContext, o: Parameters<typeof letIn>[0] = {}) {
  const on = clock(t), s = await letIn({ known: true, ...o }), told: { account: string; title: string; body?: string; url?: string }[] = [], use = async (route: string, access = s.id) => { const r = await s.w.t.call(system('acc_inflite'), 'access.used', { body: { access, route } }); if (!r.ok) throw new Error(r.error.code); told.push(...r.tell ?? []); return (r.body as { held: boolean }).held; };
  return { ...s, on, told, use, many: async (route: string, n: number) => { for (let i = 0; i < n; i++) assert.equal(await use(route), false, `${route} ${i + 1}`); }, hold: (hold: boolean, as = s.a, id = s.id) => s.w.t.call(as, 'access.hold', { params: { id }, body: { on: hold } }) };
}
test('the 61st email in an hour pauses it, and she’s told once, of how many and never which', async (t) => {
  const s = await counted(t, { reach: { scopes: ['mail:read'] } }), from = Date.now(); await s.many('mail.thread', 40); s.on(20 * MIN); await s.many('mail.thread', 20); assert.deepEqual([s.told, (await s.now())!.held], [[], undefined]);
  assert.equal(await s.use('mail.thread'), true); for (let i = 0; i < 3; i++) assert.equal(await s.use('mail.thread'), true, 'one that was on its way'); const by = (await s.now())!; assert.deepEqual([by.held, by.scopes, by.spaces], ['person', [], []]);
  assert.deepEqual(s.told.map(({ account, title, body, url }) => ({ account, title, body, url })), [{ account: s.p.id, title: 'Claude is paused', body: 'It opened 60 emails in an hour. Let it go on, or end it.', url: `/settings/access/${s.id}` }]);
  const x = await s.listed(); assert.deepEqual([x.paused!.why, x.paused!.at, x.paused!.changed, x.barred, x.reach!.scopes], ['mail', iso(Date.now()), false, undefined, ['mail:read']]); assert.ok(from - Date.parse(x.paused!.from!) >= 0 && from - Date.parse(x.paused!.from!) < MIN, 'since the first of them, to the minute');
  assert.ok((await s.w.t.ok(s.a, 'access.list')).recent.some((e) => e.say === 'Paused Claude. It opened 60 emails in an hour.'));
});
test('one from before any of this that’s paused has nothing where an older release looks, and goes on with what it had', async (t) => {
  const old: Scope[] = ['day:read', 'items:read', 'mail:read'], s = await counted(t, { old }), had = (await s.now())!, sorted = (x: readonly string[]) => [...x].sort();
  const stopped = async (how: string) => { assert.deepEqual([(await s.now())!.scopes, (await s.row())!.scopes], [[], '[]'], how); await s.hold(false); const now = (await s.now())!; assert.deepEqual([sorted(now.scopes as readonly string[]), now.spaces, now.acts], [sorted(had.scopes as readonly string[]), had.spaces, had.acts], how); };
  assert.equal((await s.row())!.reach, null); await s.hold(true); await stopped('by her'); await s.w.db.prepare('UPDATE apps SET scopes = ?, reach = NULL, asked = NULL').bind(JSON.stringify(old)).run(); await s.many('mail.thread', 60); assert.equal(await s.use('mail.thread'), true); await stopped('by itself');
});
test('and so does the 601st thing of any sort, changes and all', async (t) => {
  const s = await counted(t); await s.many('day.get', 299); await s.many('access.want', 1); await s.many('plans.make', 5); await s.many('search', 295); assert.equal(await s.use('items.get'), true); assert.equal(s.told[0]!.body, 'It asked for 600 things in an hour. Let it go on, or end it.'); const x = await s.listed(); assert.deepEqual([x.paused!.why, x.paused!.changed], ['much', true]);
});
test('a change that was on its way when it was paused is still said', async (t) => { const s = await counted(t); await s.many('mail.thread', 60); await s.use('mail.thread'); await s.use('access.want'); assert.equal((await s.listed()).paused!.changed, false, 'asking to see more changes nothing'); await s.use('plans.make'); assert.equal((await s.listed()).paused!.changed, true); });
test('what it was refused isn’t kept as something it was given, and what it changed is', async (t) => {
  const s = await counted(t), kept = async (route: string) => (await s.w.row<{ n: number; d: number }>('SELECT TOTAL(n) AS n, (SELECT COUNT(*) FROM did WHERE route = ?1) AS d FROM uses WHERE route = ?1', route))!; await s.many('mail.thread', 60); for (let i = 0; i < 3; i++) await s.use('mail.thread'); await s.use('plans.make'); assert.deepEqual([await kept('mail.thread'), await kept('plans.make')], [{ n: 60, d: 60 }, { n: 1, d: 1 }]);
});
test('she’s told that it’s paused even if the line in her history can’t be written', async (t) => {
  t.mock.method(console, 'error', () => {}); const s = await counted(t); await s.many('mail.thread', 60); await s.w.db.prepare("CREATE TRIGGER no_line BEFORE INSERT ON events WHEN NEW.say LIKE 'Paused%' BEGIN SELECT RAISE(ABORT, 'not now'); END").run();
  assert.equal(await s.use('mail.thread'), true); assert.deepEqual(s.told.map((x) => x.title), ['Claude is paused']); assert.equal(await s.use('mail.thread'), true); assert.equal(s.told.length, 1);
});
test('the list tells one InFlite can’t check from one it never noted who made', async () => {
  const s = await letIn({ known: false }), old = await letIn({ old: ['items:read'] }); assert.equal((await s.listed()).known, false); assert.equal((await old.listed()).known, undefined); await old.ok({ scopes: [] }); assert.equal((await old.listed()).known, undefined, 'changed since or not');
});
test('of many at the same moment each is counted, and one of them pauses it', async (t) => {
  const s = await counted(t), held = await Promise.all(Array.from({ length: 80 }, () => s.use('mail.thread'))); assert.equal(held.filter((x) => !x).length, 60); assert.equal(s.told.length, 1);
});
test('it’s the last hour that counts, whatever the clock says: sixty and sixty more an hour on is fine, and half an hour on isn’t', async (t) => {
  const s = await counted(t); await s.many('mail.thread', 60); s.on(HOUR); await s.many('mail.thread', 60); s.on(30 * MIN); assert.equal(await s.use('mail.thread'), true); const u = await counted2(s); await u.many(60); assert.equal((await u.now())!.held, undefined, 'each has an hour of its own');
});
/** Another of hers, beside it. */
async function counted2(s: Awaited<ReturnType<typeof counted>>) { const grant = `if2g_${'z'.repeat(43)}`, { access } = await s.w.t.ok(system(s.p.id), 'app.grant', { body: { grant, name: 'Planner', scopes: ['day:read'], known: false } }); return { id: access, now: () => resolved(s.w, { token: grant }), many: async (n: number) => { for (let i = 0; i < n; i++) assert.equal(await s.use('mail.thread', access), false); } }; }
test('the count outlasts a night’s tidying, and goes a day later', async (t) => {
  const s = await counted(t); await s.many('mail.thread', 60); await sweep(s.w.env, Date.now()); assert.equal(await s.use('mail.thread'), true); await sweep(s.w.env, Date.now() + 25 * HOUR); assert.equal((await s.w.row<{ n: number }>('SELECT COUNT(*) AS n FROM paces'))!.n, 0); assert.equal((await s.now())!.held, 'person', 'and it’s still paused');
});
test('letting it go on needs a passkey, and starts the hour again', async (t) => {
  const s = await counted(t); await s.many('mail.thread', 60); await s.use('mail.thread'); assert.equal(await refused(s.hold(false, s.stale)), 'confirm'); assert.equal((await s.now())!.held, 'person');
  assert.ok((await s.hold(false)).ok); assert.deepEqual([(await s.now())!.held, (await s.now())!.scopes, (await s.listed()).paused], [undefined, ['day:read', 'items:read'], undefined]); await s.many('mail.thread', 60); assert.equal(await s.use('mail.thread'), true); assert.equal(s.told.length, 2, 'and she’s told again');
});
test('she can pause it herself, without a passkey, and it’s hers alone to do', async (t) => {
  const s = await counted(t); assert.ok((await s.hold(true, s.stale)).ok); assert.equal((await s.now())!.held, 'person'); assert.deepEqual((await s.listed()).paused, { at: iso(Date.now()), why: 'you' }); const at = (await s.listed()).paused!.at; s.on(MIN); assert.ok((await s.hold(true)).ok); assert.equal((await s.listed()).paused!.at, at, 'twice is once'); assert.deepEqual(s.told, []);
  const tom = { ...await who(s.w, await join(s.w, 'Tom')), fresh: true }; for (const on of [true, false]) assert.equal(await refused(s.hold(on, tom)), 'not_found'); assert.equal(await refused(s.hold(false, { ...(await s.now())!, fresh: true, scopes: '*' })), 'not_allowed');
  assert.equal(await refused(s.hold(true, s.a, s.a.access)), 'not_found', 'only an app is'); assert.ok((await s.hold(false)).ok); assert.equal((await s.now())!.held, undefined); assert.ok((await s.w.t.ok(s.a, 'access.list')).recent.some((e) => e.say === 'Let Claude go on'));
});
test('one whose time is up isn’t let go on: it’s connected again', async (t) => { const s = await counted(t, { reach: { until: iso(Date.now() + HOUR) } }); await s.hold(true); s.on(HOUR); assert.equal(await refused(s.hold(false)), 'cannot'); assert.equal(await s.now(), null); });
test('a token of her own is never paused, however much it reads', async (t) => {
  const s = await counted(t), { id, token } = await s.w.t.ok(s.a, 'token.make', { body: { name: 'Script', scopes: ['mail:read'], days: 1 } }); for (let i = 0; i < 70; i++) assert.equal(await s.use('mail.thread', id), false); const by = (await resolved(s.w, { token }))!; assert.deepEqual([by.held, by.scopes], [undefined, ['mail:read']]); assert.equal(await refused(s.hold(true, s.a, id)), 'not_found');
});
test('a copy of what’s held says that it’s paused, and ending it takes its count', async (t) => {
  const s = await counted(t); await s.many('mail.thread', 60); await s.use('mail.thread'); const all = await (await s.w.t.raw(s.a, 'me.export')).text(); assert.match(all, /"paused":\{"at":"[^"]+","why":"mail"/); assert.ok((await s.w.t.call(s.a, 'access.end', { params: { id: s.id } })).ok); assert.equal((await s.w.row<{ n: number }>('SELECT COUNT(*) AS n FROM paces'))!.n, 0); assert.equal(await s.use('mail.thread'), false, 'nor is one that’s gone counted');
});

/** Two people with an assistant each, and Ada, who runs InFlite. Tom's is one InFlite can't check. */
async function run(t: TestContext) {
  const s = await counted(t), tom = await join(s.w, 'Tom'), grant = `if2g_${'m'.repeat(43)}`; await s.w.t.ok(system(tom.id), 'app.grant', { body: { grant, name: 'Planner', scopes: ['day:read'] } }); const ada = await join(s.w, 'Ada'); await s.w.db.prepare("UPDATE accounts SET role = 'owner' WHERE id = ?").bind(ada.id).run(); const owner = await who(s.w, ada);
  return { ...s, tom, ada: owner, his: () => resolved(s.w, { token: grant }), choose: (to: 'anyone' | 'checked' | 'off', as = owner) => s.w.t.call(as, 'assistants.set', { body: { who: to } }), look: (as = owner) => s.w.t.call(as, 'assistants.get') };
}
test('off stops every app on its next request, and anyone’s brings each back as it was', async (t) => {
  const s = await run(t), before = [await s.now(), await s.his()], { token } = await s.w.t.ok(s.a, 'token.make', { body: { name: 'Script', scopes: ['day:read'], days: 1 } }); assert.ok((await s.choose('off')).ok);
  for (const by of [await s.now(), await s.his()]) assert.deepEqual([by!.held, by!.scopes, by!.spaces], ['owner', [], []]); assert.equal((await s.listed()).barred, 'off'); assert.equal((await s.listed()).paused, undefined); assert.equal((await resolved(s.w, { token }))!.held, undefined, 'a person’s own key isn’t touched');
  assert.ok((await s.choose('anyone')).ok); assert.deepEqual([await s.now(), await s.his()], before); assert.equal((await s.listed()).barred, undefined);
});
test('checked leaves a checked one alone, and stops the rest', async (t) => {
  const s = await run(t); await s.choose('checked'); assert.deepEqual([(await s.now())!.held, (await s.his())!.held], [undefined, 'unchecked']); await s.choose('off'); assert.equal((await s.now())!.held, 'owner'); await s.choose('checked'); assert.deepEqual([(await s.now())!.held, (await s.his())!.held], [undefined, 'unchecked']);
});
test('one its person paused is still paused once they’re back on', async (t) => {
  const s = await run(t); await s.hold(true); await s.choose('off'); assert.equal((await s.now())!.held, 'owner'); assert.deepEqual([(await s.listed()).barred, (await s.listed()).paused?.why], ['off', 'you']); await s.choose('anyone'); assert.equal((await s.now())!.held, 'person');
  await s.choose('off'); await s.hold(false); assert.equal((await s.now())!.held, 'owner', 'nor can she let it past that'); await s.choose('anyone'); assert.equal((await s.now())!.held, undefined);
});
test('a release from before there was a choice finds each marked as stopped, and gives it nothing', async (t) => {
  const s = await run(t), marks = async () => (await s.w.db.prepare('SELECT held IS NOT NULL AS h FROM apps ORDER BY known DESC').all<{ h: number }>()).results.map((r) => r.h); for (const [to, is] of [['checked', [0, 1]], ['off', [1, 1]], ['checked', [0, 1]], ['anyone', [0, 0]]] as const) { await s.choose(to); assert.deepEqual(await marks(), is, to); }
});
test('none is let in that isn’t allowed, and what can’t be understood here allows none', async (t) => {
  const s = await run(t), let1 = (known: boolean) => s.w.t.call(system(s.tom.id), 'app.grant', { body: { grant: `if2g_${String(Math.random())}${'q'.repeat(40)}`, name: 'Another', scopes: ['day:read'], known } }); await s.choose('checked'); assert.equal(await refused(let1(false)), 'cannot'); assert.ok((await let1(true)).ok); await s.choose('off'); assert.equal(await refused(let1(true)), 'cannot');
  await s.w.db.prepare("UPDATE settings SET v = 'later' WHERE k = 'assistants'").run(); assert.equal((await s.now())!.held, 'owner'); assert.equal(await refused(let1(true)), 'cannot');
});
test('only whoever runs InFlite reads it or sets it, and it says how many people and never who', async (t) => {
  const s = await run(t); for (const as of [s.a, { ...s.a, role: 'guest' as const }, { ...s.ada, via: 'app' as const, scopes: [] }, { ...s.ada, via: 'token' as const }]) { assert.equal(await refused(s.look(as)), 'not_allowed'); assert.equal(await refused(s.choose('off', as)), 'not_allowed'); } assert.equal(await refused(s.w.t.call(null, 'assistants.get')), 'signed_out');
  const r = await did<object>(s.look()); assert.deepEqual(r, { who: 'anyone', connected: 2 }); await counted2(s); assert.deepEqual(await did(s.choose('checked')), { who: 'checked', connected: 2 }, 'people, and not connections'); assert.equal((await s.now())!.held, undefined); assert.ok((await s.w.t.ok({ ...s.ada, fresh: true }, 'people.all')).log.some((l) => l.say === 'Let people connect only checked assistants'));
  await s.ok({ until: iso(Date.now() + HOUR) }); s.on(HOUR); assert.equal((await did<{ connected: number }>(s.look())).connected, 2, 'she has another'); await s.w.db.prepare("DELETE FROM apps WHERE name = 'Planner' AND account = ?").bind(s.p.id).run(); assert.equal((await did<{ connected: number }>(s.look())).connected, 1, 'one whose time is up isn’t connected');
});

/* ---- the sums ---- */
test('what’s kept and can’t be read, or isn’t known here, is nothing rather than something', () => {
  const now = Date.now(), of = (reach: unknown, kind: 'app' | 'token' = 'app') => reachOf({ scopes: '["mail:read"]', reach: typeof reach === 'string' ? reach : JSON.stringify(reach) }, now, kind);
  for (const bad of ['', '{', 'null', '[]', '7', '{}']) { const r = of(bad); assert.deepEqual([r.scopes, r.spaces, r.acts], [[], [], 'ask'], bad); assert.ok(r.until && Date.parse(r.until) <= now, 'and it’s over'); }
  for (const acts of ['chat', 'all', null, 1, undefined]) assert.equal(of({ ...base, acts }).acts, 'ask', String(acts)); assert.deepEqual(of({ ...base, scopes: ['day:read', 'later:read', 'items:write', 'day:read'] }).scopes, ['day:read']); assert.deepEqual(of({ ...base, spaces: ['spc_home', 'acc_tom', "spc_x') OR 1", 7, 'spc_home'] }).spaces, ['spc_home']); assert.deepEqual(of({ ...base, spaces: 'every' }).spaces, []);
  assert.deepEqual(of({ ...base, scopes: ['items:write'] }, 'token').scopes, ['items:write']); assert.ok(Reach.safeParse(of({ ...base, until: 'soon' })).success); assert.ok(Date.parse(of({ ...base, until: 'soon' }).until!) <= now);
  assert.equal(of({ ...base, acts: 'own', more: { scopes: ['mail:read'], spaces: [], until: iso(now + MIN) } }).acts, 'ask'); assert.deepEqual(of({ ...base, more: { scopes: ['mail:read'], spaces: ['spc_home'], until: iso(now) } }), base, 'over is over, to the moment');
});
test('more is more in any of the four, and never less', () => {
  const now = Date.now(), later = (h: number) => iso(now + h * HOUR), hour = (scopes: Scope[], h = 1, spaces: string[] = []) => ({ ...base, more: { scopes, spaces, until: later(h) } }), yes = (a: Reach, b: Reach) => assert.equal(wider(a, b), true, JSON.stringify([a, b])), no = (a: Reach, b: Reach) => assert.equal(wider(a, b), false, JSON.stringify([a, b]));
  no(base, base); no(base, { ...base, scopes: [] }); yes(base, { ...base, scopes: ['mail:read'] }); no({ ...base, spaces: 'all' }, { ...base, spaces: ['spc_a'] }); yes({ ...base, spaces: ['spc_a'] }, { ...base, spaces: 'all' }); yes({ ...base, spaces: ['spc_a'] }, { ...base, spaces: ['spc_b'] });
  yes(base, { ...base, acts: 'chat' }); yes({ ...base, acts: 'chat' }, { ...base, acts: 'own' }); no({ ...base, acts: 'own' }, { ...base, acts: 'chat' }); no({ ...base, acts: 'chat' }, base); yes(base, { ...base, acts: 'own' }); no({ ...base, acts: 'own' }, base); no(base, { ...base, until: later(1) }); yes({ ...base, until: later(1) }, base); yes({ ...base, until: later(1) }, { ...base, until: later(2) }); no({ ...base, until: later(2) }, { ...base, until: later(1) }); yes({ ...base, scopes: ['day:read', 'mail:read'] }, { ...base, scopes: ['money:read'], spaces: [] });
  yes(base, hour(['mail:read'])); no(hour(['mail:read']), hour(['mail:read'])); no(hour(['mail:read'], 2), hour(['mail:read'], 1)); yes(hour(['mail:read'], 1), hour(['mail:read'], 2)); no(base, hour(['day:read'])); no(hour(['mail:read']), base); yes(hour([], 1), hour([], 1, ['spc_a']));
  yes(hour(['mail:read']), { ...base, scopes: [...base.scopes, 'mail:read'] }); const as = reachOf({ scopes: '[]', reach: JSON.stringify(hour(['mail:read'])) }, now, 'app'); assert.ok(as.scopes.includes('mail:read')); yes(as, { ...base, scopes: [...base.scopes, 'mail:read'] });
});

/* ---- asking for more ---- */
const ASKED: Scope[] = ['day:read', 'items:read', 'notes:read', 'rides:read', 'mail:read', 'plans:write'];
/** An app that asks, as the front door does for it, and the page the person's sent to. */
async function asker(o: Parameters<typeof letIn>[0] = {}, w?: World) {
  const s = await letIn({ asked: ASKED, known: true, ...o }, w), app = { ...system(s.p.id), access: s.id }, at = { params: { id: s.id } };
  return { ...s, app, want: (what: Area, as = app, again?: true) => s.w.t.call(as, 'access.want', { body: { what, ...(again && { again }) }, origin: 'https://2.inflite.ai' }), wanted: (as = s.a) => s.w.t.call(as, 'access.wanted', at), more: (body: BodyOf<'access.more'>, as = s.a) => s.w.t.call(as, 'access.more', { ...at, body }) };
}
test('one given Mail for the hour it asked for has read Mail, whatever it’s given once that’s over', async (t) => {
  const on = clock(t), s = await asker(); await did(s.want('mail')); assert.ok(!('mailed' in (await s.now())!), 'asking isn’t reading'); await did(s.more({ what: 'mail', yes: true, hour: true })); assert.equal((await s.now())!.mailed, true);
  on(2 * HOUR); await did(s.want('notes')); await did(s.more({ what: 'notes', yes: true, hour: false })); const by = (await s.now())!; assert.deepEqual([by.mailed, by.scopes.includes('mail:read'), by.scopes.includes('notes:read')], [true, false, true]);
});
type Wanted = AnswerOf<'access.wanted'>;
test('nothing’s asking unless it really did, in the last ten minutes', async (t) => {
  const on = clock(t), s = await asker(), look = () => did<Wanted>(s.wanted()); assert.equal(await refused(s.wanted()), 'not_found');
  assert.deepEqual(await did(s.want('mail')), { open: `https://2.inflite.ai/ask/more/${s.id}` }, 'the link holds which connection it is, and no more'); const q = await look(); assert.deepEqual([q.name, q.what, q.known, q.reach.scopes], ['Claude', 'mail', true, ['day:read', 'items:read']]);
  assert.deepEqual((await s.now())!.scopes, ['day:read', 'items:read'], 'asking changes nothing'); on(10 * MIN - 1); await look(); on(MIN + 1); assert.equal(await refused(s.wanted()), 'not_found', '11 minutes on');
  assert.equal(await refused(s.more({ yes: true, what: 'mail', hour: true })), 'not_found'); assert.deepEqual((await s.now())!.scopes, ['day:read', 'items:read']);
});
test('it can only ask for what it asked for when it was connected, and what isn’t on already', async () => {
  const s = await asker(); for (const what of ['people', 'money'] as const) assert.equal(await refused(s.want(what)), 'cannot', what); assert.equal(await refused(s.want('day')), 'cannot', 'on already');
  assert.equal(await refused(s.wanted()), 'not_found'); await did(s.want('shared')); assert.equal(await refused((await asker({ reach: { spaces: 'all' } })).want('shared')), 'cannot', 'it has them all');
  // (one that was on for part of what it asked for can ask for the rest)
  const some = await asker({ reach: { scopes: ['items:read'] } }); await did(some.want('day'));
});
test('only the app itself asks, and only whoever let it in is asked', async () => {
  const s = await asker(); await did(s.want('mail')); const by = { ...(await s.now())!, fresh: true }, tom = { ...await who(s.w, await join(s.w, 'Tom')), fresh: true };
  for (const as of [by, s.a, tom]) assert.equal(await refused(s.want('training', as)), 'not_found'); for (const access of ['', 'app_nobody', s.a.access]) assert.equal(await refused(s.want('mail', { ...s.app, access })), 'not_found'); assert.equal(await refused(s.want('mail', { ...s.app, account: tom.account })), 'not_found');
  for (const as of [by, { ...by, scopes: '*' as const }]) { assert.equal(await refused(s.wanted(as)), 'not_allowed'); assert.equal(await refused(s.more({ yes: true, what: 'mail', hour: true }, as)), 'not_allowed'); }
  assert.equal(await refused(s.wanted(tom)), 'not_found', 'Tom has Maya’s link'); assert.equal(await refused(s.more({ yes: true, what: 'mail', hour: true }, tom)), 'not_found'); assert.equal(await refused(s.more({ yes: false, what: 'mail' }, tom)), 'not_found');
  assert.deepEqual((await s.now())!.scopes, ['day:read', 'items:read']); assert.equal((await did<Wanted>(s.wanted())).what, 'mail', 'and it’s still being asked');
});
test('for an hour, and then it’s off again', async (t) => {
  const on = clock(t), s = await asker({ reach: { acts: 'own' } }); await did(s.want('mail')); assert.equal(await refused(s.more({ yes: true, what: 'mail', hour: true }, s.stale)), 'confirm'); assert.ok(!(await s.now())!.scopes.includes('mail:read'));
  await did(s.more({ yes: true, what: 'mail', hour: true })); let by = (await s.now())!; assert.deepEqual([by.scopes, by.acts], [['day:read', 'items:read', 'mail:read'], 'ask']); assert.equal(await refused(s.wanted()), 'not_found', 'it’s been answered'); assert.equal(await refused(s.want('mail')), 'cannot');
  on(60 * MIN); by = (await s.now())!; assert.deepEqual([by.scopes, by.acts], [['day:read', 'items:read'], 'ask'], 'it goes on asking first until they say it needn’t'); await did(s.want('mail'));
});
test('a second thing for an hour ends with the first, so neither’s on for longer than was said', async (t) => {
  const on = clock(t), s = await asker(), yes = async (what: Area, spaces?: string[]) => { await did(s.want(what)); await did(s.more({ yes: true, what, hour: true, ...(spaces && { spaces }) })); }; await yes('mail'); on(20 * MIN); await yes('shared', ['spc_home']);
  let by = (await s.now())!; assert.deepEqual([by.scopes, by.spaces], [['day:read', 'items:read', 'mail:read'], ['spc_home']]); on(40 * MIN); by = (await s.now())!; assert.deepEqual([by.scopes, by.spaces], [['day:read', 'items:read'], []]);
});
test('until they end it, and that’s all that changes', async (t) => {
  const on = clock(t), s = await asker(); await did(s.want('mail')); await did(s.more({ yes: true, what: 'mail', hour: true })); await did(s.want('training')); await did(s.more({ yes: true, what: 'training', hour: false }));
  on(61 * MIN); assert.deepEqual((await s.now())!.scopes, ['day:read', 'items:read', 'rides:read'], 'what was for the hour still was'); await did(s.want('shared')); await did(s.more({ yes: true, what: 'shared', hour: true, spaces: ['spc_home', 'spc_club'] }));
  await did(s.want('shared')); await did(s.more({ yes: true, what: 'shared', hour: false, spaces: ['spc_home'] })); on(61 * MIN); assert.deepEqual((await s.now())!.spaces, ['spc_home'], 'on for the hour, and then for good');
});
test('no is no for a day, for that and nothing else', async (t) => {
  const on = clock(t), s = await asker(); await did(s.want('mail')); await did(s.more({ yes: false, what: 'mail' }, s.stale)); assert.equal(await refused(s.wanted()), 'not_found'); assert.equal(await refused(s.want('mail')), 'cannot'); assert.deepEqual((await s.now())!.scopes, ['day:read', 'items:read']);
  await did(s.want('training')); await did(s.more({ yes: true, what: 'training', hour: false })); on(24 * HOUR - 1); assert.equal(await refused(s.want('mail')), 'cannot', 'whatever else was asked and answered since'); on(1); await did(s.want('mail'));
});
test('something shared is only what they chose', async () => {
  const s = await asker(); await did(s.want('shared')); for (const spaces of [undefined, [], ['home']]) assert.equal(await refused(s.more({ yes: true, what: 'shared', hour: true, ...(spaces && { spaces }) })), 'bad_request'); assert.deepEqual((await s.now())!.spaces, []);
  await did(s.more({ yes: true, what: 'shared', hour: true, spaces: ['spc_home'] })); assert.deepEqual((await s.now())!.spaces, ['spc_home']); await did(s.want('mail')); assert.equal(await refused(s.more({ yes: true, what: 'mail', hour: true, spaces: ['spc_club'] })), 'bad_request', 'and nothing shared comes along with anything else');
});
test('asking for something else while they’re reading gives neither', async () => {
  const s = await asker(); await did(s.want('training')); assert.equal((await did<Wanted>(s.wanted())).what, 'training'); await did(s.want('mail')); for (const as of [s.a, s.stale]) assert.equal(await refused(s.more({ yes: true, what: 'training', hour: false }, as)), 'changed_elsewhere');
  assert.deepEqual((await s.now())!.scopes, ['day:read', 'items:read']); assert.equal(await refused(s.more({ yes: false, what: 'training' })), 'changed_elsewhere'); assert.equal((await did<Wanted>(s.wanted())).what, 'mail', 'and the page shows what it’s asking now');
});
test('one whose time is up, or that’s been stopped or ended, isn’t given more', async (t) => {
  const on = clock(t), s = await asker({ reach: { until: iso(Date.now() + 5 * MIN) } }); await did(s.want('mail')); on(5 * MIN); assert.equal(await refused(s.wanted()), 'not_found'); assert.equal(await refused(s.more({ yes: true, what: 'mail', hour: false })), 'not_found'); assert.equal(await refused(s.want('mail')), 'not_found'); assert.equal(await s.now(), null);
  const h = await asker(); await did(h.want('mail')); await h.w.db.prepare('UPDATE apps SET held = 1 WHERE id = ?').bind(h.id).run(); assert.equal(await refused(h.wanted()), 'not_found'); assert.equal(await refused(h.want('mail')), 'not_found'); assert.equal(await refused(h.more({ yes: true, what: 'mail', hour: true })), 'not_found');
  const x = await asker(); await did(x.want('mail')); await x.w.t.ok(x.a, 'access.end', { params: { id: x.id } }); assert.equal(await refused(x.wanted()), 'not_found'); assert.equal(await refused(x.more({ yes: true, what: 'mail', hour: true })), 'not_found');
});
test('what’s kept of its asking is what it asked for and when; anything else there is nothing', async () => {
  const s = await asker(), kept = () => s.w.row<{ wants: string | null }>('SELECT wants FROM apps WHERE id = ?', s.id), put = (v: string) => s.w.db.prepare('UPDATE apps SET wants = ? WHERE id = ?').bind(v, s.id).run(); await did(s.want('mail')); assert.deepEqual(Object.keys(JSON.parse((await kept())!.wants!) as object).sort(), ['at', 'no', 'what']);
  for (const v of ['nonsense', 'null', '[]', '{"what":"everything","at":9e15}', '{"what":"mail"}', `{"what":"mail","at":${Date.now() + 9e9}}`, '{"what":"mail","at":"now"}']) { await put(v); assert.equal(await refused(s.wanted()), 'not_found', v); assert.equal(await refused(s.more({ yes: true, what: 'mail', hour: true })), 'not_found', v); } await did(s.want('mail'));
});
test('it can hear what’s been said to what it asked, and hearing asks nothing', async (t) => {
  const on = clock(t), s = await asker(), hear = async (what: Area) => (await did<AnswerOf<'access.want'>>(s.want(what, s.app, true))), open = `https://2.inflite.ai/ask/more/${s.id}`; assert.deepEqual(await hear('mail'), { open }, 'nothing had been asked, so it’s asked now'); assert.equal((await did<Wanted>(s.wanted())).what, 'mail');
  on(9 * MIN); assert.deepEqual(await hear('mail'), { open, state: 'waiting' }); on(MIN); assert.equal(await refused(s.wanted()), 'not_found', 'and it’s no newer for it'); await did(s.want('mail')); await did(s.more({ yes: false, what: 'mail' })); assert.equal((await hear('mail')).state, 'no'); assert.equal(await refused(s.wanted()), 'not_found'); assert.equal(await refused(s.want('mail')), 'cannot');
  await did(s.want('training')); await did(s.more({ yes: true, what: 'training', hour: true })); assert.equal((await hear('training')).state, 'on'); for (const what of ['people', 'money'] as const) assert.equal(await refused(s.want(what, s.app, true)), 'cannot', 'nor what it never asked for');
  await did(s.want('shared')); await did(s.more({ yes: true, what: 'shared', hour: true, spaces: ['spc_home'] })); assert.deepEqual(await hear('shared'), { open, state: 'on' }, 'some of them is a yes, and it isn’t told which');
});
test('knowing when they’re busy is off until it’s turned on, needs a passkey, and stays as it is when something else is changed', async () => {
  const s = await letIn({ reach: { scopes: ['day:read', 'plans:write'] } }); assert.ok(!('busy' in (await s.now())!)); assert.equal(await refused(s.set({ busy: true }, s.stale)), 'confirm'); assert.ok(!('busy' in (await s.now())!));
  assert.equal((await s.ok({ busy: true })).reach.busy, true); assert.equal((await s.now())!.busy, true); for (const more of [{ acts: 'own' }, { scopes: ['day:read', 'items:read', 'plans:write'] }, { spaces: ['spc_home'] }] as Partial<Reach>[]) { await s.ok(more); assert.equal((await s.now())!.busy, true, JSON.stringify(more)); }
  assert.equal((await s.ok({ busy: false }, s.stale)).reach.busy, undefined, 'less is at once'); assert.ok(!('busy' in (await s.now())!)); await s.ok({ acts: 'ask' }); assert.ok(!('busy' in (await s.now())!)); assert.equal(wider(base, { ...base, busy: true }), true); assert.equal(wider({ ...base, busy: true }, base), false);
});
