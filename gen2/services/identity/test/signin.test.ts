// Signing in, confirming it's you, carrying on from the first generation, and with a phone.
import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs'; import { mock, test } from 'node:test';
import { oneTimePair, openTo, wrapTo, type NewWrap } from '@inflite/crypto';
import type { Actor } from '@inflite/contract'; import { handle } from '@inflite/server'; import { handlers } from '../src/handlers.ts';
import { Authenticator, b64 } from './support/authenticator.ts';
import { testActor } from '@inflite/server/testing.ts'; import { jsonc } from '../../../tools/source.mjs';
import { carryOn, confirm, cookieOf, did, join, joining, refused, resolved, signIn, who, world, type Person, type World } from './support/people.ts';
const later = async (w: World, ms: number) => { await w.db.batch(['sessions SET proved = proved - ?1, seen = seen - ?1, created = created - ?1', 'accounts SET gen1_checked = gen1_checked - ?1', 'qr SET expires = expires - ?1'].map((s) => w.db.prepare(`UPDATE ${s}`).bind(ms))); };
const MIN = 60e3, DAY = 864e5, code = (r: Awaited<ReturnType<World['t']['call']>>) => r.ok ? 'fine' : r.error.code;

test('signs in on a new browser with the same passkey, and gets the locked keys', async () => {
  for (const alg of [-7, -257] as const) {
    const w = world(), p = await join(w, 'Maya', { alg, on: new Authenticator({ counts: true }) }), r = await signIn(w, p.on), out = await did<{ me: { account: string; fresh: boolean }; wraps: unknown[]; sealed: unknown[] }>(Promise.resolve(r));
    assert.equal(out.me.account, p.id); assert.equal(out.me.fresh, true); assert.equal(out.wraps.length, 2); assert.equal(out.sealed.length, 3); assert.notEqual(r.cookieValue, p.cookie);
    assert.equal((await who(w, { cookie: r.cookieValue })).account, p.id); assert.equal((await who(w, p)).account, p.id, 'the first one’s still in'); assert.ok(r.ok && r.tell!.some((t) => t.account === p.id && t.title === 'New sign-in'));
    assert.ok((await signIn(w, p.on)).ok, 'and its count goes on');
  }
});
test('replay: one ceremony is good once, two at once included, and an old answer never again', async () => {
  const w = world(), p = await join(w), { ceremony, options } = await w.t.ok(null, 'signin.start', { body: {} }), body = { ceremony, credential: await p.on.use(options), device: 'x' };
  const r = await Promise.all([1, 2, 3].map(() => w.t.call(null, 'signin.finish', { body }))); assert.deepEqual(r.map(code).sort(), ['cannot', 'cannot', 'fine']);
  const next = await w.t.ok(null, 'signin.start', { body: {} }); assert.equal(await refused(w.t.call(null, 'signin.finish', { body: { ...body, ceremony: next.ceremony } })), 'bad_request', 'an answer to another challenge');
  const late = await w.t.ok(null, 'signin.start', { body: {} }), c = await p.on.use(late.options); await w.db.prepare('UPDATE ceremonies SET expires = 1').run(); assert.equal(await refused(w.t.call(null, 'signin.finish', { body: { ceremony: late.ceremony, credential: c, device: 'x' } })), 'cannot');
});
test('wrong origin, wrong RP, nobody verified, a copied passkey, someone else’s name on it', async () => {
  const w = world(), p = await join(w, 'Maya', { on: new Authenticator({ counts: true }) }), q = await join(w, 'Tom');
  for (const [lie, want] of [[{ origin: 'https://evil.example' }, 'bad_request'], [{ rp: 'evil.example' }, 'bad_request'], [{ verified: false }, 'cannot'], [{ count: 1 }, 'cannot'], [{ user: b64(new TextEncoder().encode(q.id)) }, 'not_found'], [{ signWith: q.on.held[0] }, 'bad_request'], [{ id: q.passkey }, 'bad_request']] as const) {
    const { ceremony, options } = await w.t.ok(null, 'signin.start', { body: {} }), r = await w.t.call(null, 'signin.finish', { body: { ceremony, credential: await p.on.use(options, lie), device: 'x' } }); assert.equal(code(r), want, JSON.stringify(Object.keys(lie))); assert.deepEqual(r.ok ? 1 : 0, 0);
  }
  assert.equal((await w.row<{ n: number }>('SELECT COUNT(*) n FROM sessions'))!.n, 2);
});
test('two uses of a counting passkey at the same count: only one goes on', async () => {
  const w = world(), p = await join(w, 'Maya', { on: new Authenticator({ counts: true }) }), all = await Promise.all([1, 2].map(async () => { const s = await w.t.ok(null, 'signin.start', { body: {} }); return { ceremony: s.ceremony, credential: await p.on.use(s.options, { count: 5 }), device: 'x' }; }));
  assert.deepEqual((await Promise.all(all.map((body) => w.t.call(null, 'signin.finish', { body })))).map(code).sort(), ['cannot', 'fine']); assert.equal((await w.row<{ n: number }>('SELECT COUNT(*) n FROM sessions'))!.n, 2);
});
test('a passkey is good only at the address it’s being finished at, and not at another of ours', async () => {
  const w = world(), HERE = 'https://2.inflite.ai', HOME = 'https://inflite.ai', p = await join(w); w.env.ORIGINS = `${HERE},` + (jsonc(readFileSync(new URL('../wrangler.jsonc', import.meta.url), 'utf8')) as { vars: { ORIGINS: string } }).vars.ORIGINS; assert.ok(w.env.ORIGINS.split(',').includes(HOME));
  // (begun anywhere: whoever asks for a challenge from a program of their own says what they like of where that was)
  const signed = async (used: string, at: string, from = at) => { const s = await w.t.ok(null, 'signin.start', { body: {}, origin: from }); return code(await w.t.call(null, 'signin.finish', { body: { ceremony: s.ceremony, credential: await p.on.use(s.options, { origin: used }), device: 'x' }, origin: at })); };
  assert.equal(await signed(HOME, HERE), 'bad_request'); assert.equal(await signed(HOME, HERE, HOME), 'bad_request'); assert.equal(await signed(HERE, HOME), 'bad_request'); assert.equal((await w.row<{ n: number }>('SELECT COUNT(*) n FROM sessions'))!.n, 1, 'nobody’s in by it');
  assert.equal(await signed(HERE, HERE), 'fine'); assert.equal(await signed(HOME, HOME), 'fine', 'and once that address is InFlite’s own, there');
  // (nor confirming, nor adding one, nor joining)
  const a = await who(w, p), s = await w.t.ok(a, 'signin.start', { body: { purpose: 'confirm' } }), more = await w.t.ok(a, 'passkey.start'), j = await joining(w, 'Tom', { on: new Authenticator({ origin: HOME }) });
  assert.equal(await refused(w.t.call(a, 'signin.finish', { body: { ceremony: s.ceremony, credential: await p.on.use(s.options, { origin: HOME }), device: 'x' } })), 'bad_request'); assert.equal(await refused(w.t.call(a, 'passkey.finish', { body: { ceremony: more.ceremony, credential: await new Authenticator({ origin: HOME }).make(more.options) } })), 'bad_request'); assert.equal(await refused(w.t.call(null, 'join.finish', { body: j.body })), 'bad_request');
});
test('asking to sign in says nothing about who’s here, and an unknown passkey nothing about why', async () => {
  const w = world(), p = await join(w), a = await who(w, p), s = await w.t.ok(null, 'signin.start', { body: {} }); assert.deepEqual(s.options.allowCredentials, []); assert.equal(s.options.userVerification, 'required');
  const stranger = new Authenticator(); await stranger.make({ challenge: 'x', rp: { id: 'inflite.ai' }, user: { id: 'AAAA' } }); const never = await signIn(w, stranger); assert.equal(code(never), 'not_found');
  const two = await w.t.ok(a, 'passkey.start'), extra = new Authenticator(), made = await w.t.ok(a, 'passkey.finish', { body: { ceremony: two.ceremony, credential: await extra.make(two.options) } }); await w.t.ok(a, 'passkey.remove', { params: { id: made.id } });
  assert.deepEqual(await signIn(w, extra).then((r) => !r.ok && r.error), !never.ok && never.error);
});

test('fixation: a sign-in never keeps the token the browser came with, and ends the one it had', async () => {
  const w = world(), p = await join(w), a = await who(w, p), r = await signIn(w, p.on, { as: a }); assert.ok(r.cookieValue && r.cookieValue !== p.cookie); assert.equal(await resolved(w, { cookie: p.cookie }), null); assert.equal(await resolved(w, { cookie: 'x'.repeat(43) }), null);
  assert.equal(await resolved(w, { cookie: (await w.row<{ hash: string }>('SELECT hash FROM sessions'))!.hash }), null, 'what’s in the database isn’t a way in');
});
test('confirming: this sign-in, this person, this passkey', async () => {
  const w = world(), p = await join(w), q = await join(w, 'Tom'); await later(w, 11 * MIN); let a = await who(w, p); assert.equal(a.fresh, false); assert.equal(await refused(w.t.call(a, 'signout.others')), 'confirm');
  await confirm(w, p); a = await who(w, p); assert.equal(a.fresh, true); assert.equal((await who(w, q)).fresh, false); assert.equal((await w.row<{ n: number }>('SELECT COUNT(*) n FROM sessions'))!.n, 2, 'the same sign-in');
  const s = await w.t.ok(a, 'signin.start', { body: { purpose: 'confirm' } }); assert.deepEqual((s.options.allowCredentials as { id: string }[]).map((x) => x.id), [p.passkey]);
  assert.equal(await refused(w.t.call(a, 'signin.finish', { body: { ceremony: s.ceremony, credential: await q.on.use(s.options, {}, q.passkey), device: 'x' } })), 'cannot', 'someone else’s passkey');
  for (const other of [await who(w, q), null, await who(w, { cookie: (await signIn(w, p.on)).cookieValue })]) { const t = await w.t.ok(a, 'signin.start', { body: { purpose: 'confirm' } }); assert.equal(await refused(w.t.call(other, 'signin.finish', { body: { ceremony: t.ceremony, credential: await p.on.use(t.options), device: 'x' } })), 'cannot'); }
  assert.equal(await refused(w.t.call(null, 'signin.start', { body: { purpose: 'confirm' } })), 'signed_out');
});
test('a sign-in runs out after 180 quiet days, or a year whatever happens, and its cookie’s renewed as it’s used', async () => {
  const w = world(), p = await join(w); let r = await w.t.ok(null, 'actor.resolve', { body: { cookie: p.cookie } }); assert.equal(r.cookie, undefined); await later(w, 2 * 3600e3); r = await w.t.ok(null, 'actor.resolve', { body: { cookie: p.cookie } }); assert.match(r.cookie![0]!, new RegExp(`^__Host-inflite=${p.cookie};`));
  await later(w, 179 * DAY); assert.ok(await resolved(w, p)); await later(w, 181 * DAY); r = await w.t.ok(null, 'actor.resolve', { body: { cookie: p.cookie } }); assert.equal(r.actor, null); assert.match(r.cookie![0]!, /^__Host-inflite=; .*Max-Age=0/);
  const q = await join(w, 'Tom'); for (let i = 0; i < 4; i++) { await later(w, 100 * DAY); const a = await resolved(w, q); assert.equal(!!a, i < 3, `after ${(i + 1) * 100} days`); }
});
test('signing out ends this one, and everywhere else ends the others', async () => {
  const w = world(), p = await join(w), more = [await signIn(w, p.on), await signIn(w, p.on)], a = await who(w, p); assert.equal((await w.t.ok(a, 'signout.others')).ended, 2); for (const m of more) assert.equal(await resolved(w, { cookie: m.cookieValue }), null);
  const r = await w.t.call(a, 'signout'); assert.match(r.ok ? r.cookie![0]! : '', /Max-Age=0/); assert.equal(await resolved(w, p), null);
});

test('carries on from the first generation: the account, its passkeys, and services’ own way in', async () => {
  const w = world({ owner: 'x' }), on = new Authenticator(), g = w.gen1.add({ authAt: Date.now() }); w.env.OWNER_GEN1 = g.id; const pk = await w.gen1.passkey(g, on), { r, cookie } = await carryOn(w, g), out = await did<{ me: { account: string; name: string; email: string; role: string; zone: string; fresh: boolean; has: object }; first: boolean; wraps: unknown[] }>(Promise.resolve(r));
  assert.equal(out.first, true); assert.deepEqual([out.me.name, out.me.email, out.me.role, out.me.zone, out.me.fresh], ['Maya', 'maya@home.example', 'owner', 'Europe/Paris', true]); assert.deepEqual(out.me.has, { password: true, passkeys: 1, recovery: false, trusted: 0, gen1: true, older: 'here', renew: false }); assert.deepEqual(out.wraps, []);
  const a = await who(w, { cookie }); assert.equal(a.gen1!.id, g.id); assert.notEqual(a.gen1!.cookie, [...g.cookies][0], 'its own, not the browser’s');
  const again = await carryOn(w, g); assert.equal((await did<{ first: boolean }>(Promise.resolve(again.r))).first, false); assert.equal((await w.row<{ n: number }>('SELECT COUNT(*) n FROM accounts'))!.n, 1);
  assert.equal((await did<{ me: { account: string } }>(Promise.resolve(await signIn(w, on, { pick: pk })))).me.account, out.me.account, 'and its passkey works here now');
  const h = w.gen1.add({ name: 'Tom', authAt: Date.now() - MIN }); assert.deepEqual((await did<{ me: { fresh: boolean; role: string } }>(carryOn(w, h).then((x) => x.r))).me.fresh, true, 'as fresh as it was there');
  assert.equal(code((await carryOn(w, h, 'nobody-has-this-cookie')).r), 'signed_out'); assert.equal(code((await carryOn(w, h, '')).r), 'signed_out'); assert.equal(code((await carryOn(world({ gen1: false }), h)).r), 'source_down');
});
test('carrying on again brings the address up to date, but never over one proved here', async () => {
  const w = world(), g = w.gen1.add(), email = async () => (await w.row<{ email: string }>('SELECT email FROM accounts'))!.email; await carryOn(w, g); g.email = 'maya@work.example'; await did(carryOn(w, g).then((x) => x.r)); assert.equal(await email(), 'maya@work.example');
  await w.db.prepare("UPDATE accounts SET email = 'maya@new.example', email_own = 1").run(); await did(carryOn(w, g).then((x) => x.r)); assert.equal(await email(), 'maya@new.example');
});
test('an owner whose id was given wrongly becomes the owner by carrying on again, and nobody else does', async () => {
  const w = world({ owner: 'mistyped' }), g = w.gen1.add(), h = w.gen1.add({ name: 'Tom' }), role = async (x: typeof g) => (await did<{ me: { role: string } }>(carryOn(w, x).then((o) => o.r))).me.role;
  assert.deepEqual([await role(g), await role(h)], ['member', 'member']); w.env.OWNER_GEN1 = g.id; assert.deepEqual([await role(g), await role(h)], ['owner', 'member']);
  w.env.OWNER_GEN1 = undefined; assert.equal(await role(g), 'owner', 'and stays so');
});
test('an older sign-in that doesn’t say when it was made is let in, until something’s been ended', async () => {
  const w = world(), g = w.gen1.add({ authAt: 0 }); for (const when of ['first', 'on another browser']) assert.equal(code((await carryOn(w, g)).r), 'fine', when); const a = await who(w, await carryOn(w, g)); await w.t.ok({ ...a, fresh: true }, 'signout.others'); const cookie = `one-with-no-time-of-its-own-${crypto.randomUUID()}`; g.cookies.add(cookie); assert.equal(code((await carryOn(w, g, cookie)).r), 'signed_out');
});
test('two tabs carrying on at once make one account', async () => {
  const w = world(), g = w.gen1.add(), all = await Promise.all([1, 2, 3].map(() => carryOn(w, g))); assert.ok(all.every((x) => x.r.ok)); assert.equal((await w.row<{ n: number }>('SELECT COUNT(*) n FROM accounts'))!.n, 1);
});
test('a first-generation passkey signs in here the first time with no cookie at all, once it’s been checked', async () => {
  const w = world(), on = new Authenticator(), g = w.gen1.add(), id = await w.gen1.passkey(g, on); const bad = await w.t.ok(null, 'signin.start', { body: {} }), other = new Authenticator(); await other.make({ challenge: 'x', rp: { id: 'inflite.ai' }, user: { id: 'AAAA' } });
  assert.equal(await refused(w.t.call(null, 'signin.finish', { body: { ceremony: bad.ceremony, credential: await other.use(bad.options, { id }), device: 'x' } })), 'bad_request'); assert.equal((await w.row<{ n: number }>('SELECT COUNT(*) n FROM accounts'))!.n, 0, 'nothing’s made on the strength of a name');
  const r = await signIn(w, on); assert.ok(r.ok); const a = await who(w, { cookie: r.cookieValue }); assert.equal(a.gen1!.id, g.id); assert.equal(a.fresh, true);
  assert.equal((r.body as { first?: true }).first, true, 'and it’s said to be their first time'); const more = await signIn(w, on); assert.ok(more.ok && !('first' in (more.body as object)), 'which it isn’t again'); const sure = await confirm(w, { cookie: r.cookieValue, on }) as { ok?: boolean; body?: object } | undefined; assert.ok(!JSON.stringify(sure ?? {}).includes('"first"'));
  w.gen1.down = true; const s = new Authenticator(); await s.make({ challenge: 'x', rp: { id: 'inflite.ai' }, user: { id: 'AAAA' } }); assert.equal(code(await signIn(w, s)), 'busy', 'it isn’t said to be unknown when nobody could be asked'); assert.ok((await signIn(w, on)).ok, 'one that’s been here needs nobody');
});
test('one from the old address confirms it’s them, but doesn’t sign in here', async () => {
  const w = world(), on = new Authenticator(), g = w.gen1.add(), id = await w.gen1.passkey(g, on, 'georgefarrowgreen.com'), { cookie } = await carryOn(w, g), s = await w.t.ok(await who(w, { cookie }), 'signin.start', { body: { purpose: 'confirm' } }); assert.equal(s.options.rpId, 'georgefarrowgreen.com');
  await confirm(w, { cookie, on }); assert.equal((await who(w, { cookie })).fresh, true); const t = await w.t.ok(null, 'signin.start', { body: {} }); assert.equal(await refused(w.t.call(null, 'signin.finish', { body: { ceremony: t.ceremony, credential: await on.use({ ...t.options, rpId: 'georgefarrowgreen.com' }, {}, id), device: 'x' } })), 'not_found');
  const h = w.gen1.add({ name: 'Tom' }), b = await carryOn(w, h); const r = await w.t.call(await who(w, b), 'signin.start', { body: { purpose: 'confirm' } }); assert.deepEqual(r.ok ? null : [r.error.code, r.error.field], ['cannot', 'gen1']);
});
test('signed out of from the first generation: whoever rested on it alone is out, a passkey sign-in isn’t', async () => {
  const w = world(), on = new Authenticator(), g = w.gen1.add(); await w.gen1.passkey(g, on); const lone = await carryOn(w, g), strong = await signIn(w, on); w.gen1.end(g); await later(w, 11 * MIN);
  await resolved(w, { cookie: strong.cookieValue }); assert.equal(await resolved(w, { cookie: lone.cookie }), null); const a = await who(w, { cookie: strong.cookieValue }); assert.ok(a.gen1!.bearer && a.gen1!.bearer === g.bearer, 'with a new one for services');
  // (having signed in there again, carrying on works at once: the old one's end doesn't take the new one with it)
  const w2 = world(), h = w2.gen1.add(); await carryOn(w2, h); w2.gen1.end(h); await later(w2, MIN); const back = await carryOn(w2, h); assert.ok(await resolved(w2, back)); assert.ok((await who(w2, back)).gen1);
});
test('once a passkey’s been taken off here, a sign-in from the first generation isn’t enough, however lately it was made: it may have been that one', async () => {
  const w = world(), on = new Authenticator(), g = w.gen1.add({ authAt: Date.now() }), one = await w.gen1.passkey(g, on), { cookie } = await carryOn(w, g); await confirm(w, { cookie, on });
  const a = await who(w, { cookie }), s = await w.t.ok(a, 'passkey.start'), n = new Authenticator(); await w.t.ok(a, 'passkey.finish', { body: { ceremony: s.ceremony, credential: await n.make(s.options) } }); await w.t.ok(a, 'passkey.remove', { params: { id: one } });
  g.authAt = Date.now() + 1000; const r = await carryOn(w, g); assert.equal(code(r.r as never), 'signed_out'); assert.equal(r.cookie, ''); assert.equal(code(await signIn(w, on, { pick: one })), 'not_found'); assert.ok((await signIn(w, n)).ok, 'the one they kept signs them in');
  // (with nothing else to come in by, it's the only way they have)
  await w.db.prepare('DELETE FROM passkeys').run(); assert.equal(code((await carryOn(w, g)).r as never), 'fine');
});
test('one swapped for a new one, as everybody’s is when they come, doesn’t shut the older way in', async () => {
  const w = world(), on = new Authenticator(), g = w.gen1.add({ authAt: Date.now() }), one = await w.gen1.passkey(g, on), { cookie } = await carryOn(w, g); await confirm(w, { cookie, on });
  const a = await who(w, { cookie }), s = await w.t.ok(a, 'passkey.start'), n = new Authenticator(); await w.t.ok(a, 'passkey.finish', { body: { ceremony: s.ceremony, credential: await n.make(s.options), replaces: one } });
  g.authAt = Date.now() + 1000; assert.equal(code((await carryOn(w, g)).r as never), 'fine'); assert.equal(code(await signIn(w, on, { pick: one })), 'not_found', 'though it’s still no use here itself');
  // (one that was swapped, then another taken away: that one may be what's signing in there)
  const two = await w.gen1.passkey(g, on); await carryOn(w, g); await w.t.ok(a, 'passkey.remove', { params: { id: two } }); g.authAt = Date.now() + 2000; assert.equal(code((await carryOn(w, g)).r as never), 'signed_out');
});
test('somebody taken out by whoever runs InFlite doesn’t come back by the first generation, and a guest comes back as one', async () => {
  const w = world(), system = (account: string) => testActor({ account, via: 'system', access: '', fresh: false }), of = async (id: string) => w.row<{ id: string; role: string; lowered: number }>('SELECT id, role, lowered FROM accounts WHERE gen1 = ?', id);
  const goes = async (g: { id: string }, by: string | null, role = 'member') => { const a = (await of(g.id))!; await w.db.prepare('UPDATE accounts SET role = ?, leaves_by = ? WHERE id = ?').bind(role, by, a.id).run(); await w.t.ok(system(a.id), 'identity.remove'); await w.t.settled(); assert.equal(await of(g.id), null); };
  const come = async (g: Parameters<typeof carryOn>[1]) => { const cookie = `again-${'x'.repeat(20)}-${g.id.slice(0, 8)}`; (g as { cookies: Set<string> }).cookies.add(cookie); g.authAt = Date.now() + 1000; return code((await carryOn(w, g, cookie)).r as never); };
  const out = w.gen1.add({ name: 'Tom', authAt: Date.now() }), key = new Authenticator(), pick = await w.gen1.passkey(out, key); await carryOn(w, out); await goes(out, 'owner'); assert.equal(await come(out), 'cannot'); assert.equal((await signIn(w, key, { pick })).ok, false, 'nor by a passkey from there'); assert.equal(await of(out.id), null);
  const guest = w.gen1.add({ name: 'Bea', authAt: Date.now() }); await carryOn(w, guest); await goes(guest, null, 'guest'); assert.equal(await come(guest), 'fine'); const b = (await of(guest.id))!; assert.deepEqual([b.role, b.lowered], ['guest', 1]);
  const own = w.gen1.add({ name: 'Ada', authAt: Date.now() }); await carryOn(w, own); await goes(own, null); assert.equal(await come(own), 'fine', 'whoever left by themselves can change their mind'); assert.equal((await of(own.id))!.role, 'member');
});
test('a passkey taken off there stops working here; one taken off here stays off', async () => {
  const w = world(), on = new Authenticator(), g = w.gen1.add({ authAt: Date.now() }), one = await w.gen1.passkey(g, on), two = await w.gen1.passkey(g, on), { cookie } = await carryOn(w, g); g.passkeys = g.passkeys.filter((p) => p.id !== one); await later(w, 11 * MIN); await resolved(w, { cookie }); assert.equal(code(await signIn(w, on, { pick: one })), 'not_found');
  await confirm(w, { cookie, on: Object.assign(new Authenticator(), { held: on.held.filter((h) => h.id === two) }) }); const a = await who(w, { cookie }), s = await w.t.ok(a, 'passkey.start'), n = new Authenticator(); await w.t.ok(a, 'passkey.finish', { body: { ceremony: s.ceremony, credential: await n.make(s.options), replaces: two } });
  g.authAt = Date.now(); await carryOn(w, g); assert.equal(code(await signIn(w, on, { pick: two })), 'not_found', 'though the first generation still has it'); assert.ok((await signIn(w, n)).ok);
});

/* ---- with a phone ---- */
async function asking(w: World) { const pair = await oneTimePair(), s = await w.t.ok(null, 'signin.qr.start', { body: { device: 'A shared laptop', key: pair.key }, place: 'Leeds' } as never), type = (code?: string) => w.t.call(null, 'signin.qr.wait', { params: { id: s.id }, body: { secret: s.secret, code } }); return { ...s, pair, type, wait: () => w.t.ok(null, 'signin.qr.wait', { params: { id: s.id }, body: { secret: s.secret } }) }; }
const wrapFor = async (p: Person, id: string, key: string): Promise<NewWrap> => wrapTo(p.ak, 1, 'device', id, key), other = (code: string) => String((Number(code) + 1) % 1e6).padStart(6, '0');
test('a phone lets another screen in: seen, a yes, the code it shows typed there, and the key locked for that screen alone', async () => {
  const w = world(), p = await join(w), a = await who(w, p), q = await asking(w); assert.equal(q.url, `https://2.inflite.ai/qr/${q.id}#${q.pair.key}`); assert.deepEqual(Object.keys(q).filter((k) => /number|code/.test(k)), [], 'nothing whoever started it could pass on'); assert.deepEqual(await q.wait(), { state: 'waiting' });
  const l = await w.t.ok(a, 'signin.qr.look', { params: { id: q.id } }); assert.equal(l.device, 'A shared laptop'); assert.equal(l.key, q.pair.key); assert.ok('here' in l); assert.deepEqual(await q.wait(), { state: 'seen' });
  assert.equal(await refused(w.t.call({ ...a, fresh: false }, 'signin.qr.answer', { params: { id: q.id }, body: { yes: true } })), 'confirm');
  const { code: shown } = await w.t.ok(a, 'signin.qr.answer', { params: { id: q.id }, body: { yes: true, wrap: await wrapFor(p, q.id, l.key) } }); assert.match(shown!, /^\d{6}$/);
  // (whoever started it hears of the yes, and no more than that)
  assert.deepEqual(await q.wait(), { state: 'approved' }); assert.ok(!JSON.stringify(await w.row('SELECT * FROM qr')).includes(shown!), 'nor is it kept');
  assert.equal(code(await q.type(other(shown!))), 'cannot'); const both = await Promise.all([1, 2].map(() => q.type(shown))), inn = both.filter((r) => r.ok && cookieOf(r)); assert.equal(inn.length, 1, 'once');
  const out = await did<{ me: { account: string; fresh: boolean }; wrap: NewWrap; sealed: unknown[] }>(Promise.resolve(inn[0]!)); assert.equal(out.me.account, p.id); assert.equal(out.me.fresh, false, 'nobody’s shown a passkey there'); assert.deepEqual(await openTo(out.wrap, q.pair.privateKey), p.ak); assert.equal(out.sealed.length, 3);
  assert.equal((await who(w, { cookie: cookieOf(inn[0]!) })).account, p.id); assert.deepEqual(await q.wait(), { state: 'expired' }); assert.equal((await w.row<{ wrap: null }>('SELECT wrap FROM qr'))!.wrap, null);
});
test('the wrong code three times, a no, a yes taken back, someone else, the wrong secret, or too late: nobody’s let in', async () => {
  const w = world(), p = await join(w), a = await who(w, p), b = await who(w, await join(w, 'Tom')), answer = (q: { id: string }, yes: boolean, as = a) => w.t.call(as, 'signin.qr.answer', { params: { id: q.id }, body: { yes } }), yes = async (q: { id: string }) => (await w.t.ok(a, 'signin.qr.answer', { params: { id: q.id }, body: { yes: true } })).code!;
  const one = await asking(w), c = await yes(one); assert.equal(code(await one.type(other(c))), 'cannot'); assert.equal(code(await one.type(other(c))), 'cannot'); assert.deepEqual(await did(one.type(other(c))), { state: 'refused' }); assert.deepEqual(await did(one.type(c)), { state: 'refused' }, 'no fourth guess'); assert.equal(code(await answer(one, true)), 'not_found');
  const all = await asking(w), k = await yes(all), many = await Promise.all(Array.from({ length: 9 }, () => all.type(other(k)))); assert.equal((await Promise.all(many.map(code))).filter((x) => x === 'cannot').length, 2, 'nor by asking all at once'); assert.deepEqual(await all.wait(), { state: 'refused' });
  const two = await asking(w); await w.t.ok(a, 'signin.qr.answer', { params: { id: two.id }, body: { yes: false } }); assert.deepEqual(await two.wait(), { state: 'refused' });
  const back = await asking(w), d = await yes(back); assert.equal(code(await answer(back, false, b)), 'not_found', 'only whoever said yes'); assert.ok((await answer(back, false)).ok); assert.deepEqual(await did(back.type(d)), { state: 'refused' });
  const three = await asking(w); await w.t.ok(a, 'signin.qr.look', { params: { id: three.id } }); assert.equal(await refused(w.t.call(b, 'signin.qr.look', { params: { id: three.id } })), 'not_found'); assert.equal(code(await answer(three, true, b)), 'not_found'); assert.equal((await w.t.ok(null, 'signin.qr.wait', { params: { id: three.id }, body: { secret: one.secret } })).state, 'expired');
  const four = await asking(w), e = await yes(four); await later(w, 4 * MIN); assert.equal(code(await answer(three, true)), 'not_found'); assert.deepEqual(await three.wait(), { state: 'expired' }); assert.deepEqual(await did(four.type(e)), { state: 'expired' }, 'and a yes runs out too'); assert.equal(await refused(w.t.call(null, 'signin.qr.start', { body: { device: 'x', key: 'AAAA' } })), 'bad_request');
});
test('a screen let in by a phone that rests on the first generation alone goes when that does', async () => {
  const w = world(), g = w.gen1.add({ authAt: Date.now() }), c = await carryOn(w, g), a = await who(w, c), q = await asking(w), { code: shown } = await w.t.ok(a, 'signin.qr.answer', { params: { id: q.id }, body: { yes: true } }), cookie = cookieOf(await q.type(shown)); assert.ok(await resolved(w, { cookie })); w.gen1.end(g); await later(w, 11 * MIN); await resolved(w, { cookie }); assert.equal(await resolved(w, { cookie }), null);
});
test('the first generation’s asked about an account once in a while, however many requests come at once', async () => {
  const w = world(), p = await join(w); await later(w, 11 * MIN); const before = w.gen1.asks('session').length; await Promise.all(Array.from({ length: 8 }, () => resolved(w, p))); await resolved(w, p); assert.equal(w.gen1.asks('session').length, before + 1);
  w.gen1.down = true; await later(w, 11 * MIN); await resolved(w, p); await resolved(w, p); assert.ok((await who(w, p)).gen1, 'what it has is still good'); assert.equal(w.gen1.asks('session').length, before + 2, 'nor again at once when it isn’t answering');
});
test('it says nothing private in the log when the first generation’s down', async () => {
  const said: string[] = [], m = mock.method(console, 'error', (s: string) => { said.push(s); }); try { const w = world(); await join(w); w.gen1.fetch = async () => Response.json({ error: 'maya@home.example is broken' }, { status: 500 }); w.env.GEN1 = w.gen1; const g = w.gen1.add(); assert.equal(code((await carryOn(w, g)).r), 'source_down'); } finally { m.mock.restore(); }
  assert.ok(said.length); assert.doesNotMatch(said.join(), /home\.example|cookie-/);
});

/* ---- looking at whose the older InFlite's sign-in is ---- */
test('whoever’s just signed in there and then signs out here is asked for the passkey they have, and not sent there again', async () => {
  const w = world(), g = w.gen1.add({ authAt: Date.now() - MIN }); await w.gen1.passkey(g, new Authenticator()); const mine = await who(w, await carryOn(w, g)), has = async () => (await looks(w, g.cookie) as { body: { passkey?: boolean } }).body.passkey;
  assert.equal(await has(), undefined); await w.t.call(mine, 'signout'); assert.equal(await has(), true);
});
const looks = (w: World, cookie?: string, as: Actor | null = null) => handle('identity', handlers, w.env, { route: 'signin.gen1.look', actor: as, params: {}, query: {}, body: undefined, request: 'req_1', origin: 'https://2.inflite.ai', agent: 'Test', headers: cookie ? { gen1: cookie } : {} } as never), NOBODY = { name: null, known: false, same: false, at: null };
test('whoever’s cookie it is, looking signs nobody in and sets nothing', async () => {
  const w = world(), at = Date.now() - 5 * MIN, g = w.gen1.add({ authAt: at }), tables = ['accounts', 'sessions', 'passkeys', 'events', 'notices', 'owed'], all = async () => JSON.stringify(await Promise.all(tables.map(async (x) => (await w.db.prepare(`SELECT * FROM ${x}`).all()).results))), before = await all();
  const r = await looks(w, g.cookie); assert.deepEqual(r, { ok: true, status: 200, body: { name: 'Maya', known: false, same: false, at: new Date(at).toISOString() }, touched: [], cookie: [], tell: [] }); assert.equal(await all(), before); assert.deepEqual(w.gen1.asked.map((x) => x.path), ['adopt'], 'and nothing’s done there'); assert.ok(!JSON.stringify(r).includes(g.email!));
  const mine = await who(w, await carryOn(w, g)), tom = await who(w, await join(w, 'Tom')), had = await all(), say = async (as: Actor | null) => { const x = await looks(w, g.cookie, as) as { body: { known: boolean; same: boolean } }; return [x.body.known, x.body.same]; }; assert.deepEqual([await say(null), await say(mine), await say(tom)], [[true, false], [true, true], [true, false]]); assert.equal(await all(), had);
});
test('with a passkey for here, a sign-in there isn’t enough to come in with, before they’ve come or after, unless it’s just been made', async () => {
  const w = world(), long = Date.now() - 11 * MIN, said = async (g: { cookie: string }) => (await looks(w, g.cookie) as { body: { known: boolean; passkey?: boolean } }).body, g = w.gen1.add({ authAt: long }), tom = w.gen1.add({ name: 'Tom', authAt: long }), ada = w.gen1.add({ name: 'Ada', authAt: long }); await w.gen1.passkey(g, new Authenticator()); await w.gen1.passkey(tom, new Authenticator(), 'georgefarrowgreen.com');
  const count = async () => (await w.db.prepare('SELECT count(*) AS n FROM sessions').first<{ n: number }>())!.n;
  // (one from the first address is no way in here, so it doesn't stand in anybody's)
  for (const x of [tom, ada]) for (const known of [false, true]) { assert.deepEqual([(await said(x)).known, (await said(x)).passkey], [known, undefined], x.name); assert.ok((await carryOn(w, x)).r.ok, x.name); }
  for (const known of [false, true]) {
    Object.assign(g, { authAt: long }); const n = await count(); assert.deepEqual([(await said(g)).known, (await said(g)).passkey], [known, true]); const { r } = await carryOn(w, g); assert.equal(code(r), 'signed_out'); assert.match(r.ok ? '' : r.error.message, /^You have a passkey for InFlite, so sign in with that\./); assert.equal(await count(), n, 'nobody’s in');
    Object.assign(g, { authAt: Date.now() - 9 * MIN }); assert.equal((await said(g)).passkey, undefined); assert.ok((await carryOn(w, g)).r.ok);
  }
});
test('looking never fails: with no older InFlite, no cookie, one that’s no good, or no answer, it’s nobody', async () => {
  const w = world(), g = w.gen1.add(), said = async (x: World, cookie?: string) => { const r = await looks(x, cookie); assert.ok(r.ok); return r.body; }; for (const cookie of [undefined, 'short', 'x'.repeat(200), 'a-cookie-nobody-was-ever-given', `${g.cookie}; other=1`]) assert.deepEqual(await said(w, cookie), NOBODY);
  assert.deepEqual(await said(world({ gen1: false }), g.cookie), { ...NOBODY, shut: true }); assert.deepEqual(await said(world({ gen1: false })), { ...NOBODY, shut: true }, 'and that it isn’t asked any more is said to anyone'); const m = mock.method(console, 'error', () => {}); try { w.gen1.down = true; assert.deepEqual(await said(w, g.cookie), NOBODY); w.gen1.down = false; w.gen1.fetch = async () => new Response('<html>', { status: 502 }); assert.deepEqual(await said(w, g.cookie), NOBODY); } finally { m.mock.restore(); }
  const v = world(), a = await who(v, await join(v, 'Tom')), made = v.gen1.all.get(a.gen1!.id)!; made.cookies.add(g.cookie); assert.deepEqual(await said(v, g.cookie), NOBODY, 'one made from here isn’t anybody’s own');
});
test('signing in as somebody else tells the one whose sign-in this browser had that it’s over', async () => {
  const w = world(), p = await join(w), tom = await join(w, 'Tom'), a = await who(w, p), touched = (r: Awaited<ReturnType<typeof signIn>>) => r.ok ? [...new Set((r.touched ?? []).map((t) => t.space))].sort() : [];
  assert.deepEqual(touched(await signIn(w, tom.on, { as: a })), [p.id, tom.id].sort()); assert.equal(await resolved(w, p), null); assert.deepEqual(touched(await signIn(w, tom.on)), [tom.id]);
});
