// The address someone's written to: a code to the new one, a way back in the old one, and how anyone may be reached.
import assert from 'node:assert/strict'; import { mock, test, type TestContext } from 'node:test';
import { newRecoveryKey, oneTimePair, recoveryHint, recoveryProof, wrapPasskey, wrapRecovery } from '@inflite/crypto'; import type { Actor } from '@inflite/contract'; import { testActor } from '@inflite/server/testing.ts';
import { sweep } from '../src/sweep.ts'; import { Authenticator } from './support/authenticator.ts';
import { answered, asking, carryOn, confirm, cookieOf, helped, join, refused, resolved, signIn, trust, who, world, type Person, type World } from './support/people.ts';
import { help, owner, parts, use } from './support/owner.ts';
const MIN = 60e3, DAY = 864e5, NEW = 'maya.new@home.example', OLD = 'maya@home.example', system = (account: string) => testActor({ account, via: 'system', access: '', fresh: false });
function clock(t: TestContext) { mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-22T09:00:00Z') }); t.after(() => mock.timers.reset()); return { on: (ms: number) => mock.timers.setTime(Date.now() + ms) }; }
const change = async (w: World, a: Actor, email = NEW) => (await w.t.ok(a, 'email.change', { body: { email } })).post!.values, confirms = (w: World, a: Actor, code: string) => w.t.call(a, 'email.confirm', { body: { code } });
/** What it's refused with, in words. */
const words = async (p: ReturnType<typeof confirms>) => { const r = await p; assert.ok(!r.ok); assert.equal(r.error.code, 'cannot'); return r.error.message; }, not = (code: string) => String((Number(code) + 1) % 1e6).padStart(6, '0');
const own = (w: World, p: Person, email = OLD) => w.db.prepare('UPDATE accounts SET email = ?, email_own = 1 WHERE id = ?').bind(email, p.id).run();
/** Changed, and the code in the letter that goes to the old address. */
const changed = async (w: World, a: Actor, email = NEW) => { const { code } = await change(w, a, email), r = await w.t.ok(a, 'email.confirm', { body: { code: code! } }); return r.post?.values.code; };
const addressOf = async (w: World, p: Person) => (await w.row<{ email: string | null }>('SELECT email FROM accounts WHERE id = ?', p.id))!.email;
const adds = async (w: World, a: Actor, p: Person) => { const on = new Authenticator(), s = await w.t.ok(a, 'passkey.start'), credential = await on.make(s.options), id = credential.id as string; await w.t.ok(a, 'passkey.finish', { body: { ceremony: s.ceremony, credential, wrap: await wrapPasskey(p.ak, 1, id, await on.prf(id)) } }); return { on, id }; };

test('a code goes to the new address, and typing it makes the address theirs', async (t) => {
  clock(t); const w = world(), p = await join(w), a = await who(w, p), r = await w.t.ok(a, 'email.change', { body: { email: NEW } }); assert.deepEqual([r.to, r.expires, r.post!.to, r.post!.kind], [NEW, '2026-12-22T09:30:00.000Z', NEW, 'email-code']); const code = r.post!.values.code!; assert.match(code, /^\d{6}$/); assert.deepEqual(Object.keys(r.post!.values), ['code']);
  assert.equal(await addressOf(w, p), null, 'nothing’s changed until it’s typed'); assert.ok(!JSON.stringify(await w.row('SELECT * FROM email_changes')).includes(code)); const x = await confirms(w, a, code); assert.ok(x.ok); const me = x.body as { email: string; emailProved: boolean; post?: unknown }; assert.deepEqual([me.email, me.emailProved, me.post], [NEW, true, undefined], 'and with none before, nobody else is written to');
  assert.deepEqual(x.tell!.map((n) => [n.account, n.title, n.url, n.kind]), [[p.id, 'An email address was added', '/settings/access', 'account']]); assert.equal(await words(confirms(w, a, code)), 'That code can’t be used any more. Send another.', 'once'); assert.equal(await refused(w.t.call({ ...a, fresh: false }, 'email.change', { body: { email: OLD } })), 'confirm'); assert.equal(await refused(w.t.call(a, 'email.change', { body: { email: 'MAYA.new@home.example' } })), 'cannot', 'it’s theirs already');
});
test('five wrong tries end it, and many at once are no more than five', async (t) => {
  clock(t); const w = world(), p = await join(w), a = await who(w, p), { code } = await change(w, a); for (const n of ['4 tries', '3 tries', '2 tries', '1 try']) assert.equal(await words(confirms(w, a, not(code!))), `That isn’t the code. ${n} left.`); const OVER = 'That code can’t be used any more. Send another.'; assert.equal(await words(confirms(w, a, not(code!))), OVER); assert.equal(await words(confirms(w, a, code!)), OVER, 'nor by the right one then');
  const next = (await change(w, a)).code!, all = await Promise.all(Array.from({ length: 12 }, () => words(confirms(w, a, not(next))))); assert.equal(all.filter((x) => x !== OVER).length, 4); assert.equal(await words(confirms(w, a, next)), OVER); assert.equal(await addressOf(w, p), null);
});
test('a code works for half an hour, and only the last one sent, for whoever asked', async (t) => {
  const c = clock(t), w = world(), a = await who(w, await join(w)), b = await who(w, await join(w, 'Tom')), one = (await change(w, a)).code!; assert.ok(!(await confirms(w, b, one)).ok); const two = (await change(w, a, 'ada@home.example')).code!; if (one !== two) assert.ok(!(await confirms(w, a, one)).ok); c.on(30 * MIN); assert.ok(!(await confirms(w, a, two)).ok); const three = (await change(w, a)).code!; c.on(30 * MIN - 1); assert.ok((await confirms(w, a, three)).ok);
});
test('five codes a day, however they came to nothing, and then again the next', async (t) => {
  const c = clock(t), w = world(), a = await who(w, await join(w)); for (let i = 0; i < 5; i++) { await change(w, a, `ada${i}@home.example`); if (i % 2) await w.t.ok(a, 'email.cancel'); if (i === 3) { c.on(2 * MIN); await sweep(w.env); } } const no = await w.t.call(a, 'email.change', { body: { email: NEW } }); assert.ok(!no.ok && no.error.code === 'slow_down' && no.error.retry! > 80000);
  c.on(DAY - 3 * MIN); assert.equal(await refused(w.t.call(a, 'email.change', { body: { email: NEW } })), 'slow_down'); c.on(3 * MIN); for (let i = 0; i < 5; i++) await change(w, a); assert.equal(await refused(w.t.call(a, 'email.change', { body: { email: NEW } })), 'slow_down');
});
test('taken back, the code’s no good and the address they have stays', async (t) => {
  clock(t); const w = world(), p = await join(w); await own(w, p); const a = await who(w, p), { code } = await change(w, a); await w.t.ok(a, 'email.cancel'); await w.t.ok(a, 'email.cancel'); assert.ok(!(await confirms(w, a, code!)).ok); assert.equal(await addressOf(w, p), OLD);
});
test('someone else’s address isn’t given away: it’s answered the same, and only the email says', async (t) => {
  clock(t); const w = world(), p = await join(w), q = await join(w, 'Tom'), a = await who(w, p); await own(w, q, NEW); const [x, y] = [await w.t.call(a, 'email.change', { body: { email: 'Maya.New@home.example' } }), await w.t.call(a, 'email.change', { body: { email: 'free@home.example' } })]; assert.ok(x.ok && y.ok);
  const body = (r: typeof x) => ({ ...(r.ok ? r.body as object : {}), to: 0, post: 0 }); assert.deepEqual(body(x), body(y)); assert.deepEqual({ ...x, body: 0 }, { ...y, body: 0 }); assert.deepEqual((x.body as { post: unknown }).post, { to: 'Maya.New@home.example', kind: 'email-code', values: { taken: 'yes' } });
  await change(w, a, NEW); assert.equal(await words(confirms(w, a, '123456')), 'That isn’t the code. 4 tries left.', 'as for any other'); assert.equal((await w.t.ok(await who(w, q), 'me.get')).email, NEW);
  // (one that's only written down on an account is nobody's yet)
  await w.db.prepare('UPDATE accounts SET email_own = 0 WHERE id = ?').bind(q.id).run(); assert.ok((await change(w, a, NEW)).code);
});
test('two people proving one address: the first has it', async (t) => {
  clock(t); const w = world(), a = await who(w, await join(w)), b = await who(w, await join(w, 'Tom')), codes = [await change(w, a), await change(w, b)], r = await Promise.all([a, b].map((x, i) => confirms(w, x, codes[i]!.code!))); assert.equal(r.filter((x) => x.ok).length, 1); const no = r.find((x) => !x.ok)!; assert.ok(!no.ok && no.error.field === 'email' && /another InFlite account now/.test(no.error.message)); assert.equal((await w.row<{ n: number }>('SELECT COUNT(*) n FROM accounts WHERE email = ?', NEW))!.n, 1);
});

test('the first generation never puts the old address back', async () => {
  const w = world(), on = new Authenticator(), g = w.gen1.add({ authAt: Date.now() }); await w.gen1.passkey(g, on); const { cookie } = await carryOn(w, g), a = { ...await who(w, { cookie }), fresh: true }; assert.equal((await w.t.ok(a, 'me.get')).email, OLD); assert.ok(await changed(w, a), 'the one it proved is told'); const mine = async () => (await w.t.ok(a, 'me.get')).email; assert.equal(await mine(), NEW);
  await carryOn(w, g); assert.equal(await mine(), NEW); assert.ok((await signIn(w, on)).ok); const other = new Authenticator(); await w.gen1.passkey(g, other); assert.ok((await signIn(w, other)).ok, 'nor when a passkey’s brought across'); assert.equal(await mine(), NEW); await sweep(w.env); assert.equal(await mine(), NEW);
  // (one that wasn't changed here goes on following it)
  const x = world(), h = x.gen1.add({ authAt: Date.now() }), b = await who(x, await carryOn(x, h)); h.email = 'moved@home.example'; await carryOn(x, h); assert.equal((await x.t.ok(b, 'me.get')).email, 'moved@home.example');
});
test('someone locked out is found by the new address and not by the old', async () => {
  const w = world(), p = await join(w), pal = await join(w, 'Tom'); await trust(w, p, pal); await own(w, p); await changed(w, await who(w, p)); const seen = async () => (await w.t.ok(await who(w, pal), 'recover.asks')).asks.map((x) => [x.account, x.email]);
  await asking(w, OLD); assert.deepEqual(await seen(), []); const s = await asking(w, NEW.toUpperCase()); assert.deepEqual(await seen(), [[p.id, NEW]]); const h = await answered(w, pal, p.id); assert.ok((await h.help(await s.words())).ok); await w.db.prepare('UPDATE recoveries SET ready = 0').run(); const now = await s.wait(); assert.equal(now.whose?.email, NEW, 'and they see whose it is');
});

test('undo puts the old address back and signs everyone out', async (t) => {
  const c = clock(t), w = world(), p = await join(w); await own(w, p); c.on(DAY); await confirm(w, p); const a = await who(w, p), other = await signIn(w, p.on), token = await w.t.ok(a, 'token.make', { body: { name: 'x', scopes: ['day:read'] } }), grant = 'g'.repeat(40); await w.t.ok(system(p.id), 'app.grant', { body: { name: 'An app', scopes: ['day:read'], grant } });
  const { code: typed } = await change(w, a), done = await confirms(w, a, typed!); assert.ok(done.ok); const post = (done.body as { post: { to: string; kind: string; values: { code: string } } }).post; assert.deepEqual([post.to, post.kind], [OLD, 'email-changed']); const code = post.values.code; assert.match(code, /^[\w.-]{8,200}$/); assert.ok(!JSON.stringify(await w.row('SELECT * FROM email_undos')).includes(code));
  const waiting = await change(w, a, 'third@home.example'); c.on(7 * DAY - 1); const r = await w.t.call(null, 'email.undo', { body: { code } }); assert.ok(r.ok); assert.deepEqual(r.body, { email: OLD, signedOut: p.id, since: new Date(Date.now() - 7 * DAY + 1).toISOString() }, 'whose streams end, and what’s been connected since, is for the front door alone'); assert.deepEqual(r.cookie, []); assert.deepEqual(r.tell!.map((n) => [n.account, n.title]), [[p.id, 'Your old email address was put back']]);
  for (const x of [{ cookie: p.cookie }, { cookie: other.cookieValue }, { token: token.token }, { token: grant }]) assert.equal(await resolved(w, x), null); assert.equal(await addressOf(w, p), OLD); const back = await signIn(w, p.on); assert.ok(back.ok); const b = await who(w, { cookie: back.cookieValue }); assert.equal((await w.t.ok(b, 'me.get')).emailProved, true); assert.ok(!(await confirms(w, b, waiting.code!)).ok, 'nor does one that was on its way go on');
  assert.deepEqual(await w.t.ok(null, 'email.undo', { body: { code } }), { email: null }, 'used'); assert.deepEqual(await w.t.ok(null, 'email.undo', { body: { code: 'not-one-of-ours' } }), { email: null });
});
test('after seven days there’s no way back', async (t) => {
  const c = clock(t), w = world(), p = await join(w); await own(w, p); const code = await changed(w, await who(w, p)); c.on(7 * DAY); assert.deepEqual(await w.t.ok(null, 'email.undo', { body: { code: code! } }), { email: null }); assert.equal(await addressOf(w, p), NEW); assert.ok(await resolved(w, p)); await sweep(w.env, Date.now() + 1); assert.equal(await w.row('SELECT * FROM email_undos'), null);
});
test('each change has its own way back, and undoing one undoes those after it', async (t) => {
  const c = clock(t), w = world(), p = await join(w); await own(w, p); const a = await who(w, p), first = await changed(w, a, 'two@home.example'); c.on(MIN); const second = await changed(w, a, 'three@home.example'); c.on(MIN); assert.equal((await w.t.ok(null, 'email.undo', { body: { code: first! } })).email, OLD); assert.equal((await w.t.ok(null, 'email.undo', { body: { code: second! } })).email, null, 'or whoever made both could undo that'); assert.equal(await addressOf(w, p), OLD);
  const v = world(), q = await join(v); await own(v, q); const b = await who(v, q), one = await changed(v, b, 'two@home.example'); c.on(MIN); const two = await changed(v, b, 'three@home.example'); assert.equal((await v.t.ok(null, 'email.undo', { body: { code: two! } })).email, 'two@home.example'); assert.equal((await v.t.ok(null, 'email.undo', { body: { code: one! } })).email, OLD, 'the first is still good');
});
test('undo takes away the passkeys and the recovery key made since, if something from before still gets them in', async (t) => {
  const c = clock(t), w = world(), p = await join(w); await own(w, p); c.on(DAY); await confirm(w, p); const a = await who(w, p), before = await adds(w, a, p); c.on(MIN); const code = await changed(w, a); c.on(MIN); const since = await adds(w, a, p); await w.db.prepare("UPDATE wraps SET created = ? WHERE account = ? AND kind = 'recovery'").bind(Date.now(), p.id).run();
  await w.t.ok(null, 'email.undo', { body: { code: code! } }); assert.equal((await signIn(w, since.on)).ok, false); for (const on of [p.on, before.on]) assert.ok((await signIn(w, on)).ok); const b = await who(w, { cookie: (await signIn(w, p.on)).cookieValue }), me = await w.t.ok(b, 'me.get'); assert.deepEqual([me.has.passkeys, me.has.recovery], [2, false]);
  const { wraps } = await w.t.ok(b, 'keys.get'); assert.ok(!wraps.some((x) => x.for === since.id)); assert.ok(wraps.some((x) => x.kind === 'recovery' && x.left), 'its copy stays, and gets nobody in');
});
test('undo leaves a passkey made since when it’s the only way in, and the only copy of a key when it’s the only one', async (t) => {
  const c = clock(t), w = world(), p = await join(w); await own(w, p); const a = await who(w, p); c.on(MIN); const code = await changed(w, a); await w.db.batch([w.db.prepare("DELETE FROM wraps WHERE kind = 'recovery'"), w.db.prepare('UPDATE passkeys SET created = ?').bind(Date.now()), w.db.prepare("UPDATE wraps SET created = ? WHERE kind = 'passkey'").bind(Date.now())]);
  assert.equal((await w.t.ok(null, 'email.undo', { body: { code: code! } })).email, OLD); assert.ok((await signIn(w, p.on)).ok);
  // (the older InFlite still gets this one in, but opens nothing here)
  const v = world(), g = v.gen1.add({ authAt: Date.now() }), b = { ...await who(v, await carryOn(v, g)), fresh: true }, back = await changed(v, b); c.on(MIN); await v.db.prepare("INSERT INTO passkeys (id, account, key, alg, rp, created) VALUES ('since', ?, 'k', -7, 'inflite.ai', ?)").bind(b.account, Date.now()).run(); await v.db.prepare("INSERT INTO wraps (id, account, kind, whose, alg, box, epoch, created) VALUES ('wrp', ?, 'passkey', 'since', 'a', 'b', 1, ?)").bind(b.account, Date.now()).run();
  await v.t.ok(null, 'email.undo', { body: { code: back! } }); assert.equal(await v.row('SELECT * FROM passkeys'), null); assert.ok(await v.row("SELECT * FROM wraps WHERE id = 'wrp'")); assert.equal(cookieOf((await carryOn(v, g)).r), '', 'a sign-in made there before is ended too'); g.cookies.add('a-new-sign-in-there-1'); g.authAt = Date.now() + 1; assert.ok(cookieOf((await carryOn(v, g, 'a-new-sign-in-there-1')).r));
});
test('undo ends what was on its way in since: a phone that was let in, a new recovery key in use, and whoever was chosen to help', async (t) => {
  const c = clock(t), w = world(), p = await join(w), [ada, tom] = [await join(w, 'Ada'), await join(w, 'Tom')]; await own(w, p); await trust(w, p, ada); c.on(DAY); for (const x of [p, ada, tom]) await confirm(w, x); const a = await who(w, p), code = await changed(w, a); c.on(MIN);
  await trust(w, p, tom); const said = await helped(w, tom, p), asked = await helped(w, ada, p), key = (await newRecoveryKey()).code, x = await wrapRecovery(p.ak, 1, key); await w.t.ok(a, 'keys.wrap', { params: { id: x.id }, body: x }); const using = await w.t.ok(null, 'recover.start', { body: { account: await recoveryHint(key), by: 'recovery', proof: await recoveryProof(key) } });
  const pair = await oneTimePair(), qr = await w.t.ok(null, 'signin.qr.start', { body: { device: 'A phone', key: pair.key } }); await w.t.ok(a, 'signin.qr.look', { params: { id: qr.id } }); const typed = (await w.t.ok(a, 'signin.qr.answer', { params: { id: qr.id }, body: { yes: true } })).code; assert.equal((await said.wait()).state, 'held');
  await w.t.ok(null, 'email.undo', { body: { code: code! } }); assert.equal((await w.t.ok(null, 'signin.qr.wait', { params: { id: qr.id }, body: { secret: qr.secret, code: typed } })).state, 'expired'); assert.equal((await said.wait()).state, 'refused'); assert.equal((await w.t.ok(null, 'recover.wait', { params: { id: using.id }, body: { secret: using.secret } })).state, 'refused');
  assert.equal((await asked.wait()).state, 'held', 'someone chosen before it may be helping whoever’s really there'); const { has } = await w.t.ok(await who(w, { cookie: (await signIn(w, p.on)).cookieValue }), 'me.get'); assert.deepEqual([has.trusted, has.recovery, has.renew], [1, false, true], 'and whoever was in may have the account key');
});
test('undo ends a link sent to the address that was put there, and leaves one that went to theirs', async (t) => {
  const c = clock(t), w = world(), ada = await owner(w), p = await join(w); await own(w, p); c.on(DAY); await confirm(w, p); const theirs = await help(w, ada.sys, p.id); assert.equal(theirs.post!.to, OLD); c.on(MIN); const first = await changed(w, await who(w, p)); await w.t.ok(null, 'email.undo', { body: { code: first! } }); c.on(2 * DAY - 2 * MIN);
  assert.ok((await use(w, ...parts(theirs.post!.values.code!))).ok, 'sent before it was changed'); assert.ok((await signIn(w, p.on)).ok); const a = { ...await who(w, { cookie: (await signIn(w, p.on)).cookieValue }), fresh: true }, code = await changed(w, a); c.on(MIN); const link = await help(w, ada.sys, p.id); assert.equal(link.post!.to, NEW);
  await w.t.ok(null, 'email.undo', { body: { code: code! } }); c.on(DAY + MIN); assert.equal(await refused(use(w, ...parts(link.post!.values.code!))), 'not_found'); assert.deepEqual((await w.db.prepare("SELECT tag FROM notices WHERE account = ? AND tag LIKE '%bk_%'").bind(p.id).all()).results, [], 'nor is anything still to be said of it'); assert.equal((await help(w, ada.sys, p.id)).post!.to, OLD, 'and another can be sent');
});
test('undo takes back the invitations made since, and leaves those from before', async (t) => {
  const c = clock(t), w = world(), p = await join(w); await own(w, p); const a = await who(w, p), make = async () => (await w.t.ok(a, 'invite.make', { body: { space: 'spc_home', spaceName: 'Home', spaceKind: 'household', spaceRole: 'edit' } })).code, opens = async (code: string) => (await w.t.call(null, 'invite.look', { params: { code } })).ok;
  const before = await make(); c.on(MIN); const code = await changed(w, a); c.on(MIN); const since = await make(); assert.deepEqual([await opens(before), await opens(since)], [true, true]); await w.t.ok(null, 'email.undo', { body: { code: code! } }); assert.deepEqual([await opens(before), await opens(since)], [true, false]);
});
test('undo keeps an account that whoever was in asked to have deleted', async (t) => {
  const c = clock(t), w = world(), p = await join(w); await own(w, p); const a = await who(w, p), code = await changed(w, a); await w.t.ok(a, 'me.delete', { body: { sure: 'delete my account' } }); c.on(MIN); const r = await w.t.call(null, 'email.undo', { body: { code: code! } }); assert.ok(r.ok); assert.match(r.tell![0]!.body!, /won’t be deleted/);
  assert.deepEqual(await w.row('SELECT leaves, leaves_told FROM accounts WHERE id = ?', p.id), { leaves: null, leaves_told: null }); assert.equal((await who(w, { cookie: (await signIn(w, p.on)).cookieValue })).leaving, undefined); assert.ok(await w.row("SELECT 1 FROM events WHERE say = 'Kept your account'"));
});
test('undo doesn’t keep an account that whoever runs InFlite removed', async (t) => {
  const c = clock(t), w = world(), p = await join(w); await own(w, p); const code = await changed(w, await who(w, p)); await w.db.prepare("UPDATE accounts SET leaves = ?, leaves_by = 'owner', leaves_told = 1 WHERE id = ?").bind(Date.now() + DAY, p.id).run(); c.on(MIN); const r = await w.t.call(null, 'email.undo', { body: { code: code! } }); assert.ok(r.ok); assert.equal(await addressOf(w, p), OLD);
  assert.deepEqual(await w.row('SELECT leaves, leaves_by, leaves_told FROM accounts WHERE id = ?', p.id), { leaves: Date.parse('2026-12-23T09:00:00Z'), leaves_by: 'owner', leaves_told: 1 }); assert.doesNotMatch(r.tell![0]!.body!, /won’t be deleted/); assert.equal(await w.row("SELECT 1 FROM events WHERE say = 'Kept your account'"), null);
});
test('a passkey added at the very moment of undoing goes too', async (t) => {
  const c = clock(t), w = world(), p = await join(w); await own(w, p); c.on(MIN); const code = await changed(w, await who(w, p)); c.on(MIN); const real = w.db.batch.bind(w.db);
  w.db.batch = (async (all: D1PreparedStatement[]) => { w.db.batch = real; await w.db.prepare("INSERT INTO passkeys (id, account, key, alg, rp, created) VALUES ('late', ?, 'k', -7, 'inflite.ai', ?)").bind(p.id, Date.now()).run(); return real(all); }) as never; assert.equal((await w.t.ok(null, 'email.undo', { body: { code: code! } })).email, OLD); assert.deepEqual((await w.db.prepare('SELECT id FROM passkeys').all()).results, [{ id: p.passkey }]);
});
test('an old address that’s since become another account’s isn’t taken from it', async (t) => {
  const c = clock(t), w = world(), p = await join(w), q = await join(w, 'Tom'); await own(w, p); const code = await changed(w, await who(w, p)); c.on(MIN); await own(w, q); const r = await w.t.call(null, 'email.undo', { body: { code: code! } }); assert.ok(!r.ok && r.error.code === 'cannot' && /another InFlite account now/.test(r.error.message)); assert.equal(await addressOf(w, p), NEW);
});

test('how someone may be reached: only a proved address, what they’ve chosen, and whose InFlite it is', async () => {
  const w = world(), ada = await join(w, 'Ada'), p = await join(w), a = await who(w, p), reach = () => w.t.ok(system(p.id), 'identity.reach'); assert.deepEqual(await reach(), { name: 'Maya', email: null, owner: null, zone: 'Europe/London', quiet: null, off: [], ride: null });
  await w.db.prepare('UPDATE accounts SET email = ? WHERE id = ?').bind(OLD, p.id).run(); await w.db.prepare("UPDATE accounts SET role = 'owner' WHERE id = ?").bind(ada.id).run(); await w.t.ok(a, 'me.change', { body: { quiet: '22:00-07:00', off: ['mail'], ride: 'apps', zone: 'Europe/Paris' } }); assert.deepEqual(await reach(), { name: 'Maya', email: null, owner: ada.id, zone: 'Europe/Paris', quiet: '22:00-07:00', off: ['mail'], ride: 'apps' });
  await own(w, p); assert.equal((await reach()).email, OLD); const waits = (at: number | null) => w.db.prepare('UPDATE accounts SET waiting = ? WHERE id = ?').bind(at, p.id).run(); await waits(1); assert.equal((await reach()).email, null, 'nor whoever has never come, who doesn’t know there’s an account here'); await waits(null); assert.equal((await reach()).email, OLD);
  assert.equal(await refused(w.t.call(a, 'identity.reach')), 'not_found', 'only InFlite itself may ask'); assert.equal(await refused(w.t.call(system('acc_nobody'), 'identity.reach')), 'not_found');
});
test('put back in Settings, the address in between is given no way to come back', async (t) => {
  const c = clock(t), w = world(), p = await join(w); await own(w, p); const a = await who(w, p); assert.ok(await changed(w, a, 'theirs@else.example')); c.on(MIN); assert.equal(await changed(w, a, OLD), undefined); assert.equal(await addressOf(w, p), OLD); c.on(MIN); assert.ok(await changed(w, a, NEW), 'any other change has one, as ever');
});
test('“This wasn’t me”, confirmed: an address put there these last days gets nobody in, and only the first way back is left', async (t) => {
  const c = clock(t), w = world(), p = await join(w); await own(w, p); const a = await who(w, p), first = await changed(w, a, 'theirs@else.example'); c.on(MIN); const second = await changed(w, a, 'theirs.too@else.example'); c.on(MIN); await confirm(w, p); await w.t.ok(await who(w, p), 'access.notme');
  // (with nothing else of theirs left to get in by, which is when a code is sent)
  const bare = async (x: World) => { for (const t of ['passkeys', 'wraps']) await x.db.prepare(`DELETE FROM ${t}`).run(); }; await bare(w);
  const r = await w.t.ok(null, 'signin.code', { body: { email: 'theirs.too@else.example' } }); assert.equal(r.post, undefined, 'no code goes to it'); assert.deepEqual(await w.t.ok(null, 'email.undo', { body: { code: second! } }), { email: null }); assert.equal((await w.t.ok(null, 'email.undo', { body: { code: first! } })).email, OLD);
  const v = world(), q = await join(v); await own(v, q); await confirm(v, q); await v.t.ok(await who(v, q), 'access.notme'); await bare(v); assert.ok((await v.t.ok(null, 'signin.code', { body: { email: OLD } })).post, 'one that’s been theirs all along works as before');
});
