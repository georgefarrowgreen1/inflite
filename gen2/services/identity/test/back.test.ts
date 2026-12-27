// Getting back in with nothing: a code to an address that was proved, or a link from whoever runs InFlite, which nobody is let in
// by before the person whose account it is has been told and had time to stop it.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { hashText, newId, secret } from '@inflite/server';
import { endBacks, HELD_BACKS, makeBack, whenFor } from '../src/back.ts';
import { CAME_BACK } from '../src/store.ts';
import { Authenticator } from './support/authenticator.ts';
import { cookieOf, did, join, refused, trust, who, world, type World } from './support/people.ts';
import { ago, DAY, help, letterOf, logged, lost, nowOn, owner, parts, says, told, use } from './support/owner.ts';

const code = (w: World, email: string) => w.t.call(null, 'signin.code', { body: { email } }), near = (iso: string, at: number) => assert.ok(Math.abs(Date.parse(iso) - at) < 5e3, `${iso} isn’t ${new Date(at).toISOString()}`);
const idOf = async (r: Awaited<ReturnType<typeof code>>) => (await did<{ id: string }>(Promise.resolve(r))).id;
const stop = (w: World, id: string, s: string) => w.t.ok(null, 'signin.stop', { params: { id }, body: { stop: s } });

test('a stranger’s address and a real one get the same answer', async () => {
  const w = world(), p = await lost(w, { email: 'Maya@Home.example', proved: true }), a = await code(w, 'maya@home.EXAMPLE'), b = await code(w, 'tom@home.example'); assert.ok(a.ok && b.ok);
  const bare = (r: typeof a) => { const { post: _, id, ...x } = r.body as Record<string, unknown>; assert.match(String(id), /^bk_/); near(String(x.expires), Date.now() + 15 * 60e3); return Object.keys(x); }; assert.deepEqual(bare(a), bare(b));
  assert.deepEqual([letterOf(a)?.to, letterOf(a)?.kind], ['Maya@Home.example', 'back-code']); assert.match(letterOf(a)!.values.code!, /^\d{6}$/); assert.equal(letterOf(b), undefined); assert.equal(told(a, p.id).length, 1);
  const rows = (await w.db.prepare('SELECT account, by, tries FROM backs ORDER BY created, account IS NULL').all()).results; assert.equal(rows.length, 2, 'one’s kept either way'); assert.deepEqual(rows.map((x) => x.account).sort(), [p.id, null].sort());
  const no = await use(w, await idOf(b), '123456'), wrong = await use(w, await idOf(a), letterOf(a)!.values.code === '111111' ? '222222' : '111111'); assert.ok(!no.ok && !wrong.ok); assert.deepEqual({ ...no.error, request: 0 }, { ...wrong.error, request: 0 }, 'and so does a wrong code for either');
});
test('the code lets them in once, on a sign-in that isn’t confirmed, and every device hears of it', async () => {
  const w = world(), p = await lost(w, { email: 'maya@home.example', proved: true, waiting: true }), r = await code(w, 'maya@home.example'), id = await idOf(r), c = letterOf(r)!.values.code!, got = await use(w, id, ` ${c} `);
  const { me } = await did<{ me: { account: string; has: { passkeys: number } } }>(Promise.resolve(got)); assert.equal(me.account, p.id); assert.equal(me.has.passkeys, 0); assert.match(told(got, p.id)[0]!.title, /New sign-in/); const a = await who(w, { cookie: cookieOf(got) }); assert.equal(a.fresh, false);
  assert.deepEqual(await w.row('SELECT session, waiting FROM backs b JOIN accounts a ON a.id = b.account WHERE b.id = ?', id), { session: a.access, waiting: null }); assert.match((await says(w, p.id))[0]!, /Got back in with a code/); assert.equal(await refused(use(w, id, c)), 'not_found');
  const came = () => w.db.prepare(CAME_BACK).bind(p.id, a.access, w.env.RP_ID).first(); assert.ok(await came(), 'they can make their first passkey'); await w.db.prepare("INSERT INTO passkeys (id, account, key, alg, rp, created) VALUES ('pk1', ?, 'k', -7, 'inflite.ai', 1)").bind(p.id).run(); assert.equal(await came(), null);
});
test('in with a link while a lost phone’s passkey is still listed: they can add one from here, once', async () => {
  const w = world(), ada = await owner(w), p = await join(w, 'Tom'), run = (sql: string, ...v: unknown[]) => w.db.prepare(sql).bind(...v).run(); await run('UPDATE passkeys SET created = 1 WHERE account = ?', p.id); await run('UPDATE sessions SET seen = ? WHERE account = ?', ago(DAY), p.id);
  const [id, c] = parts((await help(w, ada.sys, p.id)).url!); await nowOn(w, id); const got = await use(w, id, c), a = await who(w, { cookie: cookieOf(got) }), came = (session = a.access) => w.db.prepare(CAME_BACK).bind(p.id, session, w.env.RP_ID).first(); assert.equal(a.fresh, false);
  assert.ok(await came(), 'they’ve nothing to confirm with, though a passkey’s there'); assert.equal(await came((await who(w, p)).access), null, 'which no other sign-in of theirs may do');
  await run("INSERT INTO passkeys (id, account, key, alg, rp, created) VALUES ('pk1', ?, 'k', -7, 'inflite.ai', ?)", p.id, Date.now()); assert.equal(await came(), null, 'one added since, here or anywhere, ends it');
});
test('someone brought across is where their browser says they are, and one that was here already stays where they said', async () => {
  const w = world(), zoneOf = async (id: string) => (await w.row<{ zone: string }>('SELECT zone FROM accounts WHERE id = ?', id))!.zone, from = async (email: string, zone: string) => { const r = await code(w, email); return w.t.call(null, 'signin.back', { params: { id: await idOf(r) }, body: { code: letterOf(r)!.values.code!, device: 'A new phone', zone } }); };
  const p = await lost(w, { email: 'maya@home.example', proved: true, waiting: true }), t = await lost(w, { name: 'Tom', email: 'tom@home.example', proved: true }); assert.equal(await refused(from('maya@home.example', 'Nowhere/Here')), 'bad_request'); assert.equal((await w.row<{ n: number }>('SELECT SUM(tries) AS n FROM backs'))!.n, 0, 'which isn’t a try');
  await did(from('maya@home.example', 'Asia/Tokyo')); await did(from('tom@home.example', 'Asia/Tokyo')); assert.deepEqual([await zoneOf(p.id), await zoneOf(t.id)], ['Asia/Tokyo', 'Europe/London']);
});
test('refused for anyone with a passkey, a recovery key or someone trusted', async () => {
  const w = world(), set = (id: string) => w.db.prepare('UPDATE accounts SET email = ?, email_own = 1 WHERE id = ?').bind(`${id}@home.example`, id).run(), none = async (id: string, why: string) => { await set(id); const r = await code(w, `${id}@home.example`); assert.ok(r.ok, why); assert.equal(letterOf(r), undefined, why); assert.equal(told(r, id).length, 0, why); };
  const key = await join(w, 'Maya'); await w.db.prepare('DELETE FROM wraps WHERE account = ?').bind(key.id).run(); await none(key.id, 'a passkey'); const printed = await join(w, 'Tom'); await w.db.prepare('DELETE FROM passkeys WHERE account = ?').bind(printed.id).run(); await none(printed.id, 'a recovery key');
  const helped = await join(w, 'Bea'), ada = await join(w, 'Ada'); await trust(w, helped, ada); await w.db.prepare('DELETE FROM passkeys WHERE account = ?').bind(helped.id).run(); await w.db.prepare("DELETE FROM wraps WHERE account = ? AND kind <> 'trusted'").bind(helped.id).run(); await none(helped.id, 'someone trusted');
  await w.db.prepare('DELETE FROM wraps WHERE account = ?').bind(helped.id).run(); const r = await code(w, `${helped.id}@home.example`), sent = letterOf(r); assert.ok(sent, 'and allowed once there’s nothing');
  await w.db.prepare("INSERT INTO passkeys (id, account, key, alg, rp, created) VALUES ('pk1', ?, 'k', -7, 'inflite.ai', 1)").bind(helped.id).run(); assert.equal(await refused(use(w, await idOf(r), sent.values.code!)), 'not_found', 'a passkey made since it was sent ends it');
});
test('an address nobody proved gets no code', async () => {
  const w = world(); await lost(w, { email: 'maya@home.example' }); assert.equal(letterOf(await code(w, 'maya@home.example')), undefined);
  await w.db.prepare("UPDATE accounts SET gen1 = 'g1', gen1_made = 1").run(); assert.equal(letterOf(await code(w, 'maya@home.example')), undefined, 'an account made from here has proved nothing there'); await w.db.prepare('UPDATE accounts SET gen1_made = 0').run(); assert.ok(letterOf(await code(w, 'maya@home.example')));
  await w.db.prepare('UPDATE accounts SET gone = 1').run(); assert.equal(letterOf(await code(w, 'maya@home.example')), undefined);
});
test('the sixth try fails though it’s right', async () => {
  const w = world(); await lost(w, { email: 'maya@home.example', proved: true }); const r = await code(w, 'maya@home.example'), id = await idOf(r), c = letterOf(r)!.values.code!, bad = c === '111111' ? '222222' : '111111';
  for (let i = 0; i < 5; i++) assert.equal(await refused(use(w, id, bad)), 'not_found'); assert.equal(await refused(use(w, id, c)), 'not_found'); const again = await code(w, 'maya@home.example'), id2 = await idOf(again); for (let i = 0; i < 4; i++) await refused(use(w, id2, 'x'.repeat(6))); await did(use(w, id2, letterOf(again)!.values.code!));
});
test('five codes a day, though they’re all asked for at once, and none after fifteen minutes', async () => {
  const w = world(); await lost(w, { email: 'maya@home.example', proved: true }); const all = await Promise.all(Array.from({ length: 8 }, () => code(w, 'maya@home.example'))); assert.equal(all.filter(letterOf).length, 5); assert.ok(all.every((r) => r.ok));
  await w.db.prepare('UPDATE backs SET created = ?').bind(ago(DAY + 1e3)).run(); const r = await code(w, 'maya@home.example'), id = await idOf(r); assert.ok(letterOf(r)); await w.db.prepare('UPDATE backs SET expires = ? WHERE id = ?').bind(ago(1), id).run(); assert.equal(await refused(use(w, id, letterOf(r)!.values.code!)), 'not_found');
});
test('a link works once', async () => {
  const w = world(), ada = await owner(w), p = await lost(w), h = await help(w, ada.sys, p.id), [id, c] = parts(h.url!); assert.match(h.url!, /^https:\/\/2\.inflite\.ai\/welcome\/back#bk_/); await nowOn(w, id);
  const two = await Promise.all([use(w, id, c), use(w, id, c)]); assert.equal(two.filter((r) => r.ok).length, 1); assert.equal(await refused(use(w, id, c)), 'not_found'); assert.equal((await w.row<{ n: number }>('SELECT COUNT(*) AS n FROM sessions WHERE account = ?', p.id))!.n, 1); assert.match((await says(w, p.id))[0]!, /link from Ada/);
});
test('an answer that was lost is had by the same page asking again, on one sign-in, and by nobody else', async () => {
  const w = world(), ada = await owner(w), n = async (id: string) => (await w.row<{ n: number }>('SELECT COUNT(*) AS n FROM sessions WHERE account = ?', id))!.n, link = async (name: string) => { const p = await lost(w, { name }), [id, c] = parts((await help(w, ada.sys, p.id)).url!); await nowOn(w, id); return { p, id, c }; }, mine = 'key_the-page-alone';
  const { p, id, c } = await link('Maya'), lostOne = await use(w, id, c, mine); await did(Promise.resolve(lostOne)); for (const other of [undefined, 'key_somebody-else']) assert.equal(await refused(use(w, id, c, other)), 'not_found', 'the link by itself is used up'); assert.equal(await refused(use(w, id, 'not-the-code', mine)), 'not_found');
  const got = await use(w, id, c, mine); const { me } = await did<{ me: { account: string } }>(Promise.resolve(got)); assert.equal(me.account, p.id); assert.equal(await n(p.id), 1); await assert.rejects(who(w, { cookie: cookieOf(lostOne) }), 'the one nobody had is over'); const a = await who(w, { cookie: cookieOf(got) });
  assert.equal((await w.row<{ session: string }>('SELECT session FROM backs WHERE id = ?', id))!.session, a.access); assert.ok(await w.db.prepare(CAME_BACK).bind(p.id, a.access, w.env.RP_ID).first(), 'and it can still make their passkey');
  // Once it's been used it's somebody's, and the page has had its answer.
  assert.equal(await refused(use(w, id, c, mine)), 'not_found'); assert.equal(await n(p.id), 1); await who(w, { cookie: cookieOf(got) });
  // (the cookie may have come though the answer didn't: then it's that browser asking, and it's its own)
  const own = await use(w, id, c, mine, a); await did(Promise.resolve(own)); assert.equal(await n(p.id), 1);
  const late = await link('Tom'); await did(use(w, late.id, late.c, mine)); await w.db.prepare('UPDATE backs SET used = ? WHERE id = ?').bind(ago(10 * 60e3 + 1e3), late.id).run(); assert.equal(await refused(use(w, late.id, late.c, mine)), 'not_found', 'and only for ten minutes');
  const key = await link('Bea'); await did(use(w, key.id, key.c, mine)); await w.db.prepare("INSERT INTO passkeys (id, account, key, alg, rp, by, created) SELECT 'pk1', account, 'k', -7, 'inflite.ai', session, 1 FROM backs WHERE id = ?").bind(key.id).run(); assert.equal(await refused(use(w, key.id, key.c, mine)), 'not_found', 'nor once it’s made a passkey');
});
test('asked twice at once by the same page, both are answered and one sign-in’s left, and a code is the same', async () => {
  const w = world(), p = await lost(w, { email: 'maya@home.example', proved: true, waiting: true }), r = await code(w, 'maya@home.example'), id = await idOf(r), c = letterOf(r)!.values.code!, two = await Promise.all([use(w, id, c, 'key_the-page-alone'), use(w, id, c, 'key_the-page-alone')]);
  assert.deepEqual(two.map((x) => x.ok), [true, true]); assert.equal((await w.row<{ n: number }>('SELECT COUNT(*) AS n FROM sessions WHERE account = ?', p.id))!.n, 1); await did(use(w, id, c, 'key_the-page-alone')); assert.equal(await refused(use(w, id, c)), 'not_found');
});
test('used this week: held a day, and stopped by them', async () => {
  const w = world(), ada = await owner(w), p = await lost(w, { last: ago(2 * DAY), signedIn: true }), h = await help(w, ada.sys, p.id), [id, c] = parts(h.url!); near(h.ready, Date.now() + DAY); near(h.expires, Date.now() + 2 * DAY);
  const early = await use(w, id, c); assert.ok(!early.ok && early.error.code === 'busy'); assert.equal(early.error.message, `This starts working on ${whenFor(Date.parse(h.ready), 'Europe/London')}.`); assert.ok(Math.abs(early.error.retry! - 86400) < 5);
  const held = (await w.db.prepare(HELD_BACKS).bind(p.id, Date.now()).all<{ id: string; name: string }>()).results; assert.deepEqual(held.map((x) => [x.id, x.name]), [[id, 'Ada']]); assert.ok(await w.row("SELECT 1 FROM notices WHERE account = ? AND tag = ?", p.id, `soon-${id}`), 'and they’re told again an hour before, beside the one that can stop it');
  const mine = { ...await who(w, p), fresh: true }, r = await w.t.call(mine, 'recover.refuse', { params: { id } }); assert.ok(r.ok); assert.equal(told(r, ada.id).length, 1, 'the owner’s told'); await nowOn(w, id); assert.equal(await refused(use(w, id, c)), 'not_found'); assert.equal(await refused(w.t.call(mine, 'recover.refuse', { params: { id } })), 'not_found');
  assert.equal(await w.row("SELECT 1 FROM notices WHERE tag = ?", `soon-${id}`), null); assert.deepEqual((await w.db.prepare(HELD_BACKS).bind(p.id, Date.now()).all()).results, []);
  assert.equal(await refused(w.t.call(ada.sys, 'identity.help', { body: { account: p.id, bare: false } })), 'cannot', 'and can’t make another for a day'); await w.db.prepare('UPDATE backs SET stopped = ?').bind(ago(DAY + 1e3)).run(); await help(w, ada.sys, p.id);
});
test('nobody else can stop it from their own list', async () => { const w = world(), ada = await owner(w), p = await lost(w), tom = await join(w, 'Tom'), [id] = parts((await help(w, ada.sys, p.id)).url!); assert.equal(await refused(w.t.call({ ...await who(w, tom), fresh: true }, 'recover.refuse', { params: { id } })), 'not_found'); assert.equal((await w.row<{ stopped: null }>('SELECT stopped FROM backs WHERE id = ?', id))!.stopped, null); });
test('nothing the owner’s given ever holds a link that works now, for an account of every kind but one waiting with nothing here', async () => {
  const w = world(), ada = await owner(w); let now = 0;
  for (const email of [null, 'maya@home.example']) for (const proved of [false, true]) for (const waiting of [false, true]) for (const last of [ago(DAY), ago(30 * DAY)]) for (const bare of [false, true]) {
    const p = await lost(w, { email, proved: proved && !!email, waiting, last, signedIn: !waiting }), h = await help(w, ada.sys, p.id, bare), what = JSON.stringify({ email, proved, waiting, last, bare }), text = JSON.stringify((({ post: _, r: __, ...x }) => x)(h));
    if (h.sent) { assert.ok(proved && email, what); assert.equal(h.url, undefined, what); assert.ok(!text.includes(parts(`#${h.post!.values.code}`)[1]), what); continue; }
    const [id, c] = parts(h.url!), r = await use(w, id, c); if (r.ok) { now++; assert.ok(waiting && bare, what); near(h.expires, Date.now() + 3600e3); } else { assert.equal(r.error.code, 'busy', what); assert.ok(!(waiting && bare), what); assert.ok(Date.parse(h.ready) > Date.now() + DAY - 5e3, what); }
  }
  assert.equal(now, 6, 'which is somebody waiting, with no proved address, whichever way the rest is');
  const p = await lost(w, { waiting: true }); await w.db.prepare('UPDATE accounts SET used = ? WHERE id = ?').bind(ago(DAY), p.id).run(); near((await help(w, ada.sys, p.id, true)).ready, Date.now() + DAY);
});
test('not used this week: three days', async () => { const w = world(), ada = await owner(w), p = await lost(w), h = await help(w, ada.sys, p.id); near(h.ready, Date.now() + 3 * DAY); near(h.expires, Date.now() + 4 * DAY); });
test('every device and every address is told when it’s made, proved or not, and none of them is sent the way in', async () => {
  const w = world(), ada = await owner(w);
  for (const proved of [false, true]) {
    const p = await lost(w, { name: proved ? 'Tom' : 'Maya', email: `${proved ? 'tom' : 'maya'}@home.example`, proved, last: ago(DAY), signedIn: true }), h = await help(w, ada.sys, p.id), t = told(h.r, p.id); assert.equal(h.told, 2); assert.equal(t.length, 1); assert.equal(h.post!.to, p.id && `${proved ? 'tom' : 'maya'}@home.example`); assert.equal(h.post!.kind, proved ? 'back-link' : 'back-made');
    const way = proved ? h.post!.values.code! : h.url!, [id, c] = parts(`#${way.slice(way.indexOf('#') + 1)}`); assert.ok(!JSON.stringify(t).includes(c), 'no notification has it'); if (!proved) assert.ok(!JSON.stringify(h.post).includes(c), 'nor a letter to an address nobody proved'); assert.ok(!JSON.stringify(h.post!.values).includes(p.name), 'nor their name');
    const [sid, s] = parts(`#${h.post!.values.stop}`); assert.equal(sid, id); assert.equal(await refused(use(w, id, s)), 'not_found'); assert.ok(t[0]!.url!.endsWith(`#${id}.${s}`)); assert.match((await says(w, p.id))[0]!, /^Ada made a way back in for you/); assert.match((await logged(w))[0]!, new RegExp(p.name));
  }
  const none = await lost(w, { name: 'Bea' }), h = await help(w, ada.sys, none.id); assert.equal(h.told, 0); assert.equal(h.post, undefined);
});
test('stopped from the email: it never works, and the owner’s told', async () => {
  const w = world(), ada = await owner(w), p = await lost(w, { email: 'maya@home.example', signedIn: true }), h = await help(w, ada.sys, p.id), [id, c] = parts(h.url!), [, s] = parts(`#${h.post!.values.stop}`), r = await w.t.call(null, 'signin.stop', { params: { id }, body: { stop: s } }); assert.ok(r.ok);
  assert.equal(told(r, ada.id).length, 1); assert.equal(told(r, p.id).length, 1); await nowOn(w, id); assert.equal(await refused(use(w, id, c)), 'not_found'); const again = await w.t.call(null, 'signin.stop', { params: { id }, body: { stop: s } }); assert.ok(again.ok); assert.deepEqual(told(again, ada.id), [], 'said once');
});
test('what stops one opens nothing', async () => {
  const w = world(), ada = await owner(w), p = await lost(w, { email: 'maya@home.example' }), h = await help(w, ada.sys, p.id), [id, c] = parts(h.url!), [, s] = parts(`#${h.post!.values.stop}`); await nowOn(w, id); assert.equal(await refused(use(w, id, s)), 'not_found');
  for (const [i, x] of [[id, 'x'.repeat(32)], [id, c], ['bk_nobody', s]] as const) assert.deepEqual(await stop(w, i, x), { ok: true }, 'the same answer whatever it was'); await did(use(w, id, c)); assert.deepEqual(await stop(w, id, s), { ok: true }); assert.ok(await w.row('SELECT 1 FROM sessions WHERE account = ?', p.id), 'and it isn’t a way to sign anybody out');
});
test('the owner never gets a link that was emailed', async () => {
  const w = world(), ada = await owner(w), p = await lost(w, { email: 'maya@home.example', proved: true }), h = await help(w, ada.sys, p.id), [id, c] = parts(`#${h.post!.values.code}`); assert.equal(h.sent, 'maya@home.example'); assert.equal(h.url, undefined); assert.equal(h.post!.kind, 'back-link'); near(h.ready, Date.now());
  assert.ok(!JSON.stringify([told(h.r, ada.id), await logged(w)]).includes(c)); await did(use(w, id, c));
});
test('a new one takes the place of the last, and stopping either stops what’s left', async () => {
  const w = world(), ada = await owner(w), p = await lost(w, { email: 'maya@home.example' }), one = await help(w, ada.sys, p.id), two = await help(w, ada.sys, p.id), [a, ac] = parts(one.url!), [b, bc] = parts(two.url!); await nowOn(w, a); assert.equal(await refused(use(w, a, ac)), 'not_found'); await stop(w, ...parts(`#${one.post!.values.stop}`)); await nowOn(w, b); assert.equal(await refused(use(w, b, bc)), 'not_found');
});
test('what stopped one that’s been used does nothing to one made later', async () => {
  const w = world(), ada = await owner(w), p = await lost(w, { email: 'maya@home.example' }), one = await help(w, ada.sys, p.id), [a, ac] = parts(one.url!); await nowOn(w, a); await did(use(w, a, ac)); const two = await help(w, ada.sys, p.id), [b, bc] = parts(two.url!); await stop(w, ...parts(`#${one.post!.values.stop}`));
  await nowOn(w, b); await did(use(w, b, bc)); await w.db.prepare('UPDATE backs SET expires = ? WHERE used IS NOT NULL').bind(ago(1)).run(); const three = await help(w, ada.sys, p.id); await stop(w, ...parts(`#${two.post!.values.stop}`)); assert.equal((await w.row<{ stopped: number | null }>('SELECT stopped FROM backs WHERE id = ?', parts(three.url!)[0]))!.stopped, null);
});
test('a link that works now, as nobody had come, stops working once they have', async () => {
  const w = world(), ada = await owner(w), p = await lost(w, { waiting: true }), [id, c] = parts((await help(w, ada.sys, p.id, true)).url!); await w.db.prepare('UPDATE accounts SET waiting = NULL WHERE id = ?').bind(p.id).run(); assert.equal(await refused(use(w, id, c)), 'not_found'); assert.equal(await w.row('SELECT 1 FROM sessions WHERE account = ?', p.id), null);
});
test('somebody who comes in as the owner presses it hasn’t stopped anything', async () => {
  const w = world(), ada = await owner(w), p = await lost(w, { waiting: true }), batch = w.db.batch.bind(w.db); w.db.batch = async (all) => { await w.db.prepare('UPDATE accounts SET waiting = NULL WHERE id = ?').bind(p.id).run(); return batch(all) as never; };
  const r = await w.t.call(ada.sys, 'identity.help', { body: { account: p.id, bare: true } }); assert.ok(!r.ok); assert.equal(r.error.code, 'changed_elsewhere'); assert.doesNotMatch(r.error.message, /stopped/); assert.equal(await w.row('SELECT 1 FROM backs'), null);
});
test('only the owner is helped by this, and not for themselves or another who runs it', async () => {
  const w = world(), ada = await owner(w), p = await lost(w), tom = await join(w, 'Tom'); assert.equal(await refused(w.t.call(ada.sys, 'identity.help', { body: { account: ada.id, bare: false } })), 'not_allowed'); assert.equal(await refused(w.t.call({ ...ada.sys, account: tom.id, role: 'member' }, 'identity.help', { body: { account: p.id, bare: false } })), 'not_allowed'); assert.equal(await refused(w.t.call(ada.act, 'identity.help', { body: { account: p.id, bare: false } })), 'not_found');
});
test('one asked for with a new key ends the sign-in that asked, unless that’s who stopped it; and This wasn’t me ends them all', async () => {
  const w = world(), p = await join(w), other = newId('ses'), now = Date.now(), run = (sql: string, ...v: unknown[]) => w.db.prepare(sql).bind(...v).run(), a = { ...await who(w, p), fresh: true };
  const make = async (session: string) => { const m = await makeBack(w.db, { account: p.id, by: 'key', code: secret(), now, ready: now + DAY, expires: now + 2 * DAY, session }); await m.row.run(); return m.id; }; await run('INSERT INTO sessions (id, hash, account, created, seen, device) VALUES (?, ?, ?, ?, ?, ?)', other, await hashText('x'), p.id, now, now, 'Another phone');
  const mine = await make(a.access), theirs = await make(other); await w.t.ok(a, 'recover.refuse', { params: { id: mine } }); assert.ok(await w.row('SELECT 1 FROM sessions WHERE id = ?', a.access)); await w.t.ok(a, 'recover.refuse', { params: { id: theirs } }); assert.equal(await w.row('SELECT 1 FROM sessions WHERE id = ?', other), null);
  await make(a.access); await w.db.batch(endBacks(w.db, p.id, Date.now())); assert.deepEqual((await w.db.prepare(HELD_BACKS).bind(p.id, Date.now()).all()).results, []);
});
test('once in by a code or a link they make a passkey, and confirm with that from then on', async () => {
  const w = world(), ada = await owner(w), maya = await lost(w, { email: 'maya@home.example', proved: true }), tom = await lost(w), link = async () => { const [id, c] = parts((await help(w, ada.sys, tom.id)).url!); await nowOn(w, id); return use(w, id, c); }, r = await code(w, 'maya@home.example');
  for (const got of [await use(w, await idOf(r), letterOf(r)!.values.code!), await link()]) {
    const a = await who(w, { cookie: cookieOf(got) }); assert.equal(a.fresh, false); const on = new Authenticator(), s = await w.t.ok(a, 'passkey.start'), second = await w.t.ok(a, 'passkey.start');
    assert.equal(await refused(w.t.call(a, 'signin.start', { body: { purpose: 'confirm' } })), 'cannot');
    await w.t.ok(a, 'passkey.finish', { body: { ceremony: s.ceremony, credential: await on.make(s.options) } });
    assert.equal(await refused(w.t.call(a, 'passkey.finish', { body: { ceremony: second.ceremony, credential: await new Authenticator().make(second.options) } })), 'changed_elsewhere'); assert.equal(await refused(w.t.call(a, 'passkey.start')), 'confirm');
  }
});
test('somebody with nothing to confirm with can still stop a link from their own list', async () => {
  const w = world(), ada = await owner(w), tom = await lost(w), [id, c] = parts((await help(w, ada.sys, tom.id)).url!), a = await who(w, await join(w, 'Bea'));
  await w.t.ok({ ...a, account: tom.id, fresh: false }, 'recover.refuse', { params: { id } }); await nowOn(w, id); assert.equal(await refused(use(w, id, c)), 'not_found');
});
