// Joining: an invitation, a passkey and a locked key, all at once or not at all.
import assert from 'node:assert/strict'; import { test } from 'node:test';
import { openKeys, openPasskey, openRecovery } from '@inflite/crypto'; import { testActor } from '@inflite/server/testing.ts';
import { Authenticator } from './support/authenticator.ts'; import { GEN2_KEY } from './support/gen1.ts';
import { carryOn, cookieOf, did, invited, join, joining, refused, resolved, who, world, type Person, type World } from './support/people.ts';

test('joins with a passkey, is signed in, and can open their own key', async () => {
  const w = world(), code = await invited(w), look = await w.t.ok(null, 'invite.look', { params: { code } }); assert.deepEqual({ ...look, expires: 0 }, { from: 'InFlite', space: null, role: 'member', expires: 0 });
  const { body, ak, recovery, on, passkey } = await joining(w, '  Maya\u202e \n Reed ', { code }), r = await w.t.call(null, 'join.finish', { body }), { me } = await did<{ me: { account: string; name: string; has: unknown; fresh: boolean; role: string } }>(Promise.resolve(r));
  assert.equal(me.name, 'Maya Reed', 'nothing hidden in a name'); assert.equal(me.fresh, true); assert.equal(me.role, 'member'); assert.deepEqual(me.has, { password: false, passkeys: 1, recovery: true, trusted: 0, gen1: true, renew: false });
  assert.match(r.ok ? r.cookie![0]! : '', /^__Host-inflite=[\w-]{43}; Path=\/; Max-Age=\d+; HttpOnly; Secure; SameSite=Lax$/);
  const a = await who(w, { cookie: cookieOf(r) }); assert.equal(a.account, me.account); assert.equal(a.via, 'session'); assert.equal(a.fresh, true); assert.equal(a.scopes, '*');
  const got = await w.t.ok(a, 'keys.get'), mine = got.wraps.find((x) => x.kind === 'passkey')!; assert.equal(mine.for, passkey); assert.deepEqual(await openPasskey(mine, await on.prf(passkey)), ak);
  assert.deepEqual(await openRecovery(got.wraps.find((x) => x.kind === 'recovery')!, recovery), ak); assert.equal((await openKeys(ak, got.sealed)).keys.box, got.keys!.box);
  assert.doesNotMatch(JSON.stringify(got), /proof/, 'what proves the recovery key isn’t given back');
  // (nothing that would let someone in is kept as it is)
  const kept = JSON.stringify([await w.row('SELECT * FROM sessions'), await w.row('SELECT * FROM invites'), await w.row("SELECT * FROM wraps WHERE kind = 'recovery'"), await w.row('SELECT * FROM accounts')]);
  for (const secret of [cookieOf(r), code, body.wraps[1]!.proof!, a.gen1!.cookie, a.gen1!.bearer!, GEN2_KEY]) assert.ok(!kept.includes(secret));
});
test('a first-generation account is made too, with the same key, so Chat works between them', async () => {
  const w = world(), p = await join(w, 'Tom'), a = await who(w, p), theirs = w.gen1.all.get(a.gen1!.id)!; assert.equal(theirs.name, 'Tom'); assert.equal(theirs.made, true); assert.ok(a.gen1!.bearer);
  assert.equal(Buffer.from((theirs.pub as { x: string }).x, 'base64url').toString('hex'), Buffer.from(p.keys.keys.box, 'base64url').subarray(1, 33).toString('hex')); assert.ok(!('d' in (theirs.pub as object)));
});
test('the others are told it was only made for them: not while it’s still to be made, once it’s gone, or of one that was theirs before', async () => {
  const w = world(), p = await join(w, 'Tom'), a = await who(w, p); assert.deepEqual([a.gen1made, !!a.gen1], [true, true]); const own: unknown[] = [], now = async (set: string) => { await w.db.prepare(`UPDATE accounts SET ${set}`).run(); const b = await who(w, p); own.push(b.gen1own); return [b.gen1made, !!b.gen1, b.gen1gone]; };
  // (signed out of it there: it's still so)
  assert.deepEqual(await now('gen1_kept = NULL'), [true, false, undefined]); assert.deepEqual(await now('gen1_wanted = 1'), [undefined, false, undefined]); assert.deepEqual(await now('gen1_wanted = 0, gen1_gone = 1'), [undefined, false, true]); assert.deepEqual(await now('gen1_gone = NULL, gen1_made = 0'), [undefined, false, undefined]);
  const g = w.gen1.add({ name: 'Ada' }), { cookie } = await carryOn(w, g), b = await who(w, { cookie }); assert.deepEqual([b.gen1made, b.gen1!.id], [undefined, g.id]);
  // (one of their own is said to be that, signed in to it or not, for as long as it's there)
  assert.deepEqual([a.gen1own, ...own, b.gen1own], [undefined, undefined, undefined, undefined, true, true]); await w.db.prepare('UPDATE accounts SET gen1_kept = NULL WHERE id = ?1').bind(b.account).run(); const out = await who(w, { cookie }); assert.deepEqual([out.gen1, out.gen1own], [undefined, true]); await w.db.prepare('UPDATE accounts SET gen1_gone = 1 WHERE id = ?1').bind(b.account).run(); assert.equal((await who(w, { cookie })).gen1own, undefined);
  const alone = world({ gen1: false }); assert.equal((await who(alone, await join(alone))).gen1made, undefined);
});
test('without the first generation, joining works just the same', async () => {
  const w = world({ gen1: false }), a = await who(w, await join(w)); assert.equal(a.gen1, undefined); assert.equal((await w.t.ok(a, 'me.get')).has.gen1, false);
});
test('if it isn’t answering, joining still works and the account’s made there once it does', async () => {
  const w = world(); w.gen1.down = true; const p = await join(w), a = await who(w, p); assert.equal(a.gen1, undefined); assert.equal((await w.t.ok(a, 'me.get')).has.gen1, false);
  w.gen1.down = false; await w.db.prepare('UPDATE accounts SET gen1_checked = 0').run(); await who(w, p); const b = await who(w, p); assert.ok(b.gen1!.bearer); assert.equal(w.gen1.all.size, 1); assert.equal((await w.t.ok(b, 'me.get')).has.gen1, true);
});

test('one invitation, one person: two finishing at once, and again after', async () => {
  const w = world(), code = await invited(w), all = await Promise.all(['Maya', 'Tom', 'Ada'].map((n) => joining(w, n, { code }))), r = await Promise.all(all.map((x) => w.t.call(null, 'join.finish', { body: x.body })));
  assert.equal(r.filter((x) => x.ok).length, 1); for (const x of r) if (!x.ok) assert.equal(x.error.code, 'not_found');
  for (const t of ['accounts', 'passkeys', 'sessions']) assert.equal((await w.row<{ n: number }>(`SELECT COUNT(*) n FROM ${t}`))!.n, 1, `${t}: nothing left of the others`); assert.equal((await w.row<{ n: number }>('SELECT COUNT(*) n FROM guard'))!.n, 0);
  assert.equal(await refused(w.t.call(null, 'join.start', { body: { invite: code, name: 'Tom' } })), 'not_found'); assert.equal(await refused(w.t.call(null, 'invite.look', { params: { code } })), 'not_found');
});
test('one ceremony, one finish', async () => {
  const w = world(), { body } = await joining(w, 'Maya'), r = await Promise.all([1, 2, 3].map(() => w.t.call(null, 'join.finish', { body }))); assert.equal(r.filter((x) => x.ok).length, 1); assert.deepEqual(r.flatMap((x) => x.ok ? [] : [x.error.field]), ['ceremony', 'ceremony']);
  const late = await joining(w, 'Tom'); await w.db.prepare('UPDATE ceremonies SET expires = ?').bind(Date.now() - 1).run(); assert.equal(await refused(w.t.call(null, 'join.finish', { body: late.body })), 'cannot');
});
test('an unknown, used, cancelled or old invitation are told apart by nobody', async () => {
  const w = world(), p = await join(w), a = await who(w, p), old = await invited(w), inv = await w.t.ok(a, 'invite.make', { body: {} }); await w.t.ok(a, 'invite.cancel', { params: { id: inv.id } }); await w.db.prepare('UPDATE invites SET expires = 1 WHERE used IS NULL').run();
  const say = await Promise.all(['nobody-made-this-one-up', old, inv.code].map(async (code) => { const r = await w.t.call(null, 'invite.look', { params: { code } }); return r.ok ? 'found' : `${r.error.code} ${r.error.message}`; })); assert.equal(new Set(say).size, 1); assert.match(say[0]!, /^not_found/);
});
test('what’s locked has to be locked for this passkey, at the first epoch, with everything there', async () => {
  const w = world(), { body } = await joining(w, 'Maya'), other = (await joining(w, 'Tom')).body, [pk, rec] = body.wraps as [typeof body.wraps[0], typeof body.wraps[0]];
  const tries: [string, Partial<typeof body>][] = [['another’s passkey', { wraps: [other.wraps[0]!, rec] }], ['a later epoch', { wraps: [{ ...pk, epoch: 2 }] }], ['no proof', { wraps: [pk, { ...rec, proof: undefined } as never] }], ['proof where it doesn’t belong', { wraps: [{ ...pk, proof: 'x'.repeat(43) }] }], ['a password', { wraps: [{ ...pk, kind: 'password' as never }] }], ['only a device', { wraps: [{ ...pk, kind: 'device' as never }] }], ['for someone else', { wraps: [pk, { ...pk, id: 'wrp_x', kind: 'trusted' as never }] }],
    ['one name for two', { wraps: [pk, { ...rec, id: pk.id }] }], ['no signing key', { sealed: body.sealed.filter((s) => s.name !== 'sign') }], ['one twice', { sealed: [...body.sealed, body.sealed[0]!] }], ['not on the curve', { keys: { ...body.keys, box: Buffer.concat([Buffer.from([4]), Buffer.alloc(64, 7)]).toString('base64url') } }], ['no key at all', { keys: { ...body.keys, sign: '' } }], ['a zone that isn’t', { zone: 'Mars/Olympus' }], ['far too big', { wraps: [{ ...pk, box: 'A'.repeat(5000) }] }]];
  for (const [name, bad] of tries) {
    const { ceremony, options } = await w.t.ok(null, 'join.start', { body: { invite: await invited(w), name: 'Maya' } }), on = new Authenticator(), credential = await on.make(options, -7, { id: pk.for });
    const r = await w.t.call(null, 'join.finish', { body: { ...body, ceremony, credential, ...bad } }); assert.ok(!r.ok && ['bad_request', 'changed_elsewhere'].includes(r.error.code), `${name}: ${r.ok ? 'let in' : r.error.code}`);
  }
  assert.equal((await w.row<{ n: number }>('SELECT COUNT(*) n FROM accounts'))!.n, 0);
});
test('a passkey that’s already someone’s can’t join again', async () => {
  const w = world(), p = await join(w), { ceremony, options } = await w.t.ok(null, 'join.start', { body: { invite: await invited(w), name: 'Tom' } }), credential = await new Authenticator().make(options, -7, { id: p.passkey }), { body } = await joining(w, 'Tom');
  assert.equal(await refused(w.t.call(null, 'join.finish', { body: { ...body, ceremony, credential, wraps: [body.wraps[1]!] } })), 'already_done'); assert.equal((await w.row<{ n: number }>('SELECT COUNT(*) n FROM accounts'))!.n, 1);
});
test('a ceremony for joining is no use for anything else, or from anywhere else', async () => {
  const w = world(), p = await join(w), { ceremony, options } = await w.t.ok(null, 'join.start', { body: { invite: await invited(w), name: 'Tom' } });
  assert.equal(await refused(w.t.call(null, 'signin.finish', { body: { ceremony, credential: await p.on.use({ challenge: options.challenge, rpId: 'inflite.ai' }), device: 'x' } })), 'cannot');
  for (const origin of ['https://evil.example', 'https://inflite.ai', 'https://2.inflite.ai:8443']) assert.equal(await refused(w.t.call(null, 'join.finish', { body: (await joining(w, 'Tom', { on: new Authenticator({ origin }) })).body })), 'bad_request', origin);
});

test('inviting: shown once, listed, taken back; who joined and where they go is said', async () => {
  const w = world(), p = await join(w), a = await who(w, p), i = await w.t.ok(a, 'invite.make', { body: { name: 'Tom', role: 'guest', space: 'spc_home1', spaceName: 'Home', spaceKind: 'household', spaceRole: 'view' } });
  assert.equal(i.url, `https://2.inflite.ai/join#${i.code}`); assert.deepEqual({ ...await w.t.ok(null, 'invite.look', { params: { code: i.code } }), expires: 0 }, { from: 'Maya', space: { name: 'Home', kind: 'household' }, role: 'guest', expires: 0 });
  const { body } = await joining(w, 'Tom', { code: i.code }), r = await w.t.call(null, 'join.finish', { body }), out = await did<{ me: { role: string }; enter: unknown }>(Promise.resolve(r)); assert.equal(out.me.role, 'guest'); assert.deepEqual(out.enter, { space: 'spc_home1', role: 'view', by: p.id }); assert.ok(r.ok && r.tell!.some((t) => t.account === p.id && /Tom joined/.test(t.title)));
  assert.deepEqual((await w.t.ok(a, 'invite.list')).invites.map((x) => [x.name, x.state]), [['Tom', 'used']]); assert.equal(await refused(w.t.call(a, 'invite.cancel', { params: { id: i.id } })), 'not_found');
  const guest = await who(w, { cookie: cookieOf(r) }); assert.equal(await refused(w.t.call(guest, 'invite.make', { body: {} })), 'not_allowed'); assert.equal(await refused(w.t.call({ ...a, fresh: false }, 'invite.make', { body: {} })), 'confirm');
  assert.equal(await refused(w.t.call(a, 'invite.make', { body: { space: 'me' } })), 'bad_request'); const mine = await w.t.ok(a, 'invite.make', { body: {} }); assert.equal(await refused(w.t.call(testActor({ account: 'acc_other' }), 'invite.cancel', { params: { id: mine.id } })), 'not_found', 'nobody else’s');
  const all = await Promise.all(Array.from({ length: 25 }, () => w.t.call(a, 'invite.make', { body: {} }))); assert.equal(all.filter((x) => x.ok).length, 19, 'twenty open at a time');
});
test('signed in as one person, joining as another ends the first on that browser', async () => {
  const w = world(), p = await join(w), a = await who(w, p), { body } = await joining(w, 'Tom'), r = await w.t.call(a, 'join.finish', { body }); assert.ok(r.ok); assert.notEqual(cookieOf(r), p.cookie); assert.equal(await resolved(w, { cookie: p.cookie }), null);
});

/* ---- an invitation, and someone who has an account already ---- */
test('the front door can ask who sent one that still works, and of any other hears nobody', async () => {
  const w = world(), tom = await join(w, 'Tom'), maya = await join(w), a = { ...await who(w, maya), via: 'system' as const }, code = await invite(w, tom, home), whose = async (c: string) => (await w.t.ok(a, 'invite.whose', { body: { code: c } })).by; assert.equal(await whose(code), (await who(w, tom)).account); assert.equal(await whose('not-one-of-ours'), null);
  await w.t.ok(await who(w, maya), 'invite.accept', { body: { code } }); assert.equal(await whose(code), null, 'used');
});
const invite = async (w: World, by: Person, body: object = {}) => (await w.t.ok(await who(w, by), 'invite.make', { body: body as never })).code, home = { space: 'spc_home', spaceName: 'Home', spaceKind: 'household' as const }, left = (w: World, code: string) => w.t.call(null, 'invite.look', { params: { code } }).then((r) => r.ok);
test('an invitation taken by someone already here makes no account, and lets them in to the space', async () => {
  const w = world(), tom = await join(w, 'Tom'), maya = await join(w), a = await who(w, maya), code = await invite(w, tom, { ...home, spaceRole: 'view' }), accept = (o = {}) => w.t.call(a, 'invite.accept', { body: { code }, ...o }), r = await accept(); assert.ok(r.ok);
  assert.deepEqual(r.body, { space: { name: 'Home', kind: 'household' }, already: false, enter: { space: 'spc_home', role: 'view', by: tom.id } }); assert.deepEqual(r.tell!.map((x) => [x.account, x.title, x.body, x.kind]), [[tom.id, 'Maya accepted your invitation', 'They’ve joined Home.', 'space']]); assert.equal((await w.row<{ n: number }>('SELECT COUNT(*) n FROM accounts'))!.n, 2);
  assert.equal((await w.row<{ say: string }>('SELECT say FROM events WHERE account = ? ORDER BY rowid DESC LIMIT 1', maya.id))!.say, 'Accepted an invitation from Tom'); assert.equal(await left(w, code), false); assert.equal((await w.t.ok(await who(w, tom), 'invite.list')).invites[0]!.state, 'used');
  // (again, as someone whose front door stopped half way would: they're let in again, but not for ever, or somebody taken out of a space could put themselves back)
  const again = await accept(); assert.deepEqual(again.ok && [again.body, again.tell], [{ space: { name: 'Home', kind: 'household' }, already: true, enter: { space: 'spc_home', role: 'view', by: tom.id } }, []]); await w.db.prepare('UPDATE invites SET used = used - 660000').run(); const late = await accept(); assert.deepEqual(late.ok && late.body, { space: { name: 'Home', kind: 'household' }, already: true });
  assert.equal(await refused(w.t.call(await who(w, await join(w, 'Ada')), 'invite.accept', { body: { code } })), 'not_found'); for (const code of ['not-one-of-ours', 'x'.repeat(80)]) assert.equal(await refused(w.t.call(a, 'invite.accept', { body: { code } })), 'not_found');
});
test('a guest becomes a member if that’s what it offers, and it never lowers what they were', async () => {
  const w = world(), tom = await join(w, 'Tom'), maya = await join(w, 'Maya', { code: await invited(w, { role: 'guest' }) }), role = async (p: Person) => (await w.t.ok(await who(w, p), 'me.get')).role, accept = async (p: Person, body: object) => w.t.ok(await who(w, p), 'invite.accept', { body: { code: await invite(w, tom, body) } }); assert.equal(await role(maya), 'guest');
  assert.equal((await accept(maya, { role: 'guest', ...home })).already, false); assert.equal(await role(maya), 'guest'); assert.deepEqual(await accept(maya, { role: 'member' }), { space: null, already: false }); assert.equal(await role(maya), 'member');
  await accept(maya, { role: 'guest', ...home }); assert.equal(await role(maya), 'member'); await w.db.prepare("UPDATE accounts SET role = 'owner' WHERE id = ?").bind(maya.id).run(); for (const r of ['guest', 'member']) await accept(maya, { role: r, ...home }); assert.equal(await role(maya), 'owner');
});
test('with no space it’s left for someone else', async () => {
  const w = world(), tom = await join(w, 'Tom'), maya = await join(w), guest = await join(w, 'Zoe', { code: await invited(w, { role: 'guest' }) }), one = await invite(w, tom), two = await invite(w, tom, { role: 'guest' }); assert.deepEqual(await w.t.ok(await who(w, maya), 'invite.accept', { body: { code: one } }), { space: null, already: true }); assert.deepEqual(await w.t.ok(await who(w, guest), 'invite.accept', { body: { code: two } }), { space: null, already: true });
  assert.ok(await left(w, one) && await left(w, two)); assert.equal((await join(w, 'Ada', { code: one })).name, 'Ada');
});
test('their own is refused, and still good for whoever it’s for', async () => {
  const w = world(), tom = await join(w, 'Tom'), code = await invite(w, tom, home), r = await w.t.call(await who(w, tom), 'invite.accept', { body: { code } }); assert.ok(!r.ok && r.error.code === 'cannot' && r.error.field === 'yours'); assert.equal(r.error.message, 'This is an invitation you sent. Give the link to the person it’s for.'); assert.ok(await left(w, code));
});
test('two people at once: one gets it, whether they’ve an account or are making one; and one person twice is let in once', async () => {
  const w = world(), tom = await join(w, 'Tom'), all = await Promise.all([await join(w), await join(w, 'Ada'), await join(w, 'Zoe')].map((p) => who(w, p))), code = await invite(w, tom, home), fresh = await joining(w, 'Sam', { code });
  const r = await Promise.all([...all.map((a) => w.t.call(a, 'invite.accept', { body: { code } })), w.t.call(null, 'join.finish', { body: fresh.body })]); assert.equal(r.filter((x) => x.ok).length, 1); for (const x of r) if (!x.ok) assert.equal(x.error.code, 'not_found'); assert.equal((await w.row<{ n: number }>("SELECT COUNT(*) n FROM events WHERE say LIKE 'Accepted%'"))!.n, r.slice(0, 3).filter((x) => x.ok).length);
  const next = await invite(w, tom, home), twice = await Promise.all([1, 2].map(() => w.t.ok(all[0]!, 'invite.accept', { body: { code: next } }))); assert.deepEqual(twice.map((x) => x.already).sort(), [false, true]);
});

/** Everything the answer to a beginning says, but what's made up afresh each time. */
const shape = (x: Record<string, unknown>) => { const o = x.options as Record<string, unknown> & { user: { id: string } }; return { ...x, ceremony: 0, post: undefined, options: { ...o, challenge: 0, user: { ...o.user, id: 0 } } }; };
test('opening an invitation answers the same for an address that’s here and one that isn’t', async () => {
  const w = world(), tom = await join(w, 'Tom'), g = w.gen1.add({ email: 'Maya@home.example' }); await carryOn(w, g); const here = await invite(w, tom, { email: 'maya@home.example', ...home }), not = await invite(w, tom, { email: 'ada@home.example', ...home });
  const [x, y] = await Promise.all([here, not].map((code) => w.t.ok(null, 'invite.look', { params: { code } }))); assert.deepEqual({ ...x, expires: 0 }, { ...y, expires: 0 });
  const [p, q] = await Promise.all([here, not].map((invite) => w.t.call(null, 'join.start', { body: { invite, name: 'Maya' } }))); assert.ok(p!.ok && q!.ok); assert.deepEqual({ ...p, body: shape(p!.body as never) }, { ...q, body: shape(q!.body as never) }, 'but for the letter, which the front door takes off'); assert.ok((p!.body as { post?: unknown }).post && !(q!.body as { post?: unknown }).post);
  for (const code of [here, not]) { const b = await joining(w, 'Maya', { code }), r = await w.t.call(null, 'join.finish', { body: b.body }); assert.ok(r.ok, 'and both can go on and join'); }
});
test('the one who’s here hears of it by email, once a week at most', async () => {
  const w = world(), tom = await join(w, 'Tom'), maya = await join(w); await w.db.prepare("UPDATE accounts SET email = 'maya@home.example', email_own = 1 WHERE id = ?").bind(maya.id).run();
  const opens = async () => (await w.t.ok(null, 'join.start', { body: { invite: await invite(w, tom, { email: 'MAYA@home.example' }), name: 'x' } })).post; assert.deepEqual(await opens(), { to: 'maya@home.example', kind: 'invited', values: {} }); assert.equal(await opens(), undefined); const on = (days: number) => w.db.prepare('UPDATE accounts SET invited_told = invited_told - ? WHERE id = ?').bind(days * 864e5, maya.id).run();
  await on(6.9); assert.equal(await opens(), undefined); await on(0.2); assert.ok(await opens()); assert.equal(await opens(), undefined); await on(8); assert.equal((await Promise.all([1, 2, 3].map(opens))).filter(Boolean).length, 1, 'three at once are one');
});
test('an address nobody proved is never written to', async () => {
  const w = world(), tom = await join(w, 'Tom'), email = 'maya@home.example'; await join(w, 'Maya', { code: await invite(w, tom, { email }) }); assert.equal((await w.row<{ email: string }>("SELECT email FROM accounts WHERE name = 'Maya'"))!.email, email); assert.equal((await w.t.ok(null, 'join.start', { body: { invite: await invite(w, tom, { email }), name: 'x' } })).post, undefined);
  assert.equal((await w.t.ok(null, 'join.start', { body: { invite: await invite(w, tom), name: 'x' } })).post, undefined, 'nor when there’s none on it');
});
