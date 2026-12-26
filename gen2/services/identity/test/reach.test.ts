// What each connection may reach: as it was before anyone could choose, as it's chosen, and changing it afterwards.
import assert from 'node:assert/strict'; import { test, type TestContext } from 'node:test';
import { DIRECT, Reach, ScopeName, allowed, routes, type Actor, type RouteSpec, type Scope } from '@inflite/contract'; import { hashText } from '@inflite/server'; import { testActor } from '@inflite/server/testing.ts';
import { reachOf, wider } from '../src/reach.ts'; import { did, join, refused, resolved, who, world, type World } from './support/people.ts';
const MIN = 60e3, HOUR = 60 * MIN, iso = (t: number) => new Date(t).toISOString(), system = (account: string) => testActor({ account, via: 'system', access: '', fresh: false }), every = [...ScopeName.options];
const GRANT = `if2g_${'k'.repeat(43)}`, base: Reach = { scopes: ['day:read', 'items:read'], spaces: [], acts: 'ask', until: null };
/** The clock, which only moves when it's told to. */
function clock(t: TestContext) { t.mock.timers.enable({ apis: ['Date'], now: Date.now() }); return (ms: number) => t.mock.timers.tick(ms); }
/** Maya, and an app she let in. `old`: as a release from before this wrote it. */
async function letIn(o: { reach?: Partial<Reach>; asked?: Scope[]; old?: Scope[]; known?: boolean } = {}, w: World = world()) {
  const p = await join(w), a: Actor = { ...await who(w, p), fresh: true }, stale: Actor = { ...a, fresh: false }, reach = { ...base, ...o.reach }; let id = 'app_old';
  if (o.old) await w.db.prepare('INSERT INTO apps (id, hash, account, name, scopes, created, site) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(id, await hashText(GRANT), p.id, 'Claude', JSON.stringify(o.old), Date.now(), 'https://2.inflite.ai').run();
  else id = (await w.t.ok(system(p.id), 'app.grant', { body: { grant: GRANT, name: 'Claude', scopes: reach.scopes, reach, asked: o.asked ?? ['day:read', 'items:read', 'notes:read', 'mail:read', 'plans:write'], known: o.known } })).access;
  const set = (body: Partial<Reach>, as = a) => w.t.call(as, 'access.set', { params: { id }, body }), now = () => resolved(w, { token: GRANT }), row = () => w.row<{ scopes: string; reach: string | null; asked: string | null; known: number | null }>('SELECT scopes, reach, asked, known FROM apps WHERE id = ?', id);
  return { w, p, a, stale, id, set, now, row, ok: async (body: Partial<Reach>, as = a) => (await did<{ access: { reach: Reach; first?: boolean } }>(set(body, as))).access, listed: async () => (await w.t.ok(a, 'access.list')).access.find((x) => x.id === id)! };
}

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
test('a session and a key of hers are never said to be an app that read Mail', async () => {
  const s = await letIn(), key = await s.w.t.ok(s.a, 'token.make', { body: { name: 'Script', scopes: ['mail:read'], days: 1 } }); assert.ok(!('mailed' in (await resolved(s.w, { token: key.token }))!)); assert.ok(!('mailed' in s.a));
});
test('Mail means it always asks', async () => {
  const s = await letIn({ reach: { acts: 'own' } }); assert.equal((await s.now())!.acts, 'own'); assert.equal(await refused(s.set({ scopes: ['day:read', 'mail:read'], acts: 'own' })), 'cannot');
  assert.equal((await s.ok({ scopes: ['day:read', 'mail:read'] })).reach.acts, 'ask'); assert.equal((await s.now())!.acts, 'ask'); assert.equal(await refused(s.set({ acts: 'own' })), 'cannot');
  await s.ok({ scopes: ['day:read'] }); assert.equal((await s.now())!.acts, 'ask', 'turning Mail off doesn’t turn that back'); assert.equal(await refused(s.set({ acts: 'own' }, s.stale)), 'confirm'); await s.ok({ acts: 'own' }); assert.equal((await s.now())!.acts, 'own');
  assert.equal((await (await letIn({ reach: { scopes: ['mail:read'], acts: 'own' } })).now())!.acts, 'ask', 'nor can one be let in like that');
});
test('an hour is an hour', async (t) => {
  const on = clock(t), s = await letIn({ reach: { acts: 'own' } }), had = await s.ok({ more: { scopes: ['mail:read'], spaces: ['spc_home'], until: iso(Date.now() + HOUR) } }); assert.deepEqual([had.reach.scopes, had.reach.spaces, had.reach.more?.scopes], [['day:read', 'items:read', 'mail:read'], ['spc_home'], ['mail:read']]);
  on(59 * MIN); let by = (await s.now())!; assert.deepEqual([by.scopes, by.spaces, by.acts], [['day:read', 'items:read', 'mail:read'], ['spc_home'], 'ask']);
  // (what's on for the hour is in the list the page has, so sending that back doesn't make it for good)
  await s.ok({ scopes: ['day:read', 'mail:read'] }, s.stale); assert.deepEqual((await s.now())!.scopes, ['day:read', 'mail:read']);
  on(2 * MIN); by = (await s.now())!; assert.deepEqual([by.scopes, by.spaces, by.acts], [['day:read'], [], 'ask']); assert.equal((await s.listed()).reach!.more, undefined);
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
const PUTS_FORWARD = ['likes.suggest', 'plans.make', 'routes.plan'];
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
  yes(base, { ...base, acts: 'own' }); no({ ...base, acts: 'own' }, base); no(base, { ...base, until: later(1) }); yes({ ...base, until: later(1) }, base); yes({ ...base, until: later(1) }, { ...base, until: later(2) }); no({ ...base, until: later(2) }, { ...base, until: later(1) }); yes({ ...base, scopes: ['day:read', 'mail:read'] }, { ...base, scopes: ['money:read'], spaces: [] });
  yes(base, hour(['mail:read'])); no(hour(['mail:read']), hour(['mail:read'])); no(hour(['mail:read'], 2), hour(['mail:read'], 1)); yes(hour(['mail:read'], 1), hour(['mail:read'], 2)); no(base, hour(['day:read'])); no(hour(['mail:read']), base); yes(hour([], 1), hour([], 1, ['spc_a']));
  yes(hour(['mail:read']), { ...base, scopes: [...base.scopes, 'mail:read'] }); const as = reachOf({ scopes: '[]', reach: JSON.stringify(hour(['mail:read'])) }, now, 'app'); assert.ok(as.scopes.includes('mail:read')); yes(as, { ...base, scopes: [...base.scopes, 'mail:read'] });
});
