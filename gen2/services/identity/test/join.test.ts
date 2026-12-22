// Joining: an invitation, a passkey and a locked key, all at once or not at all.
import assert from 'node:assert/strict'; import { test } from 'node:test';
import { openKeys, openPasskey, openRecovery } from '@inflite/crypto'; import { testActor } from '@inflite/server/testing.ts';
import { Authenticator } from './support/authenticator.ts'; import { GEN2_KEY } from './support/gen1.ts';
import { cookieOf, did, invited, join, joining, refused, resolved, who, world } from './support/people.ts';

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
