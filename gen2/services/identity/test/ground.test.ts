// What someone chooses about how InFlite reads and tells them things, kept with their account; and that all of it is in
// their copy and goes when they do.
import { mock, test } from 'node:test'; import assert from 'node:assert/strict'; import { routes } from '@inflite/contract'; import { testActor } from '@inflite/server/testing.ts';
import { carryOn, join, who, world } from './support/people.ts';
const UNITS = { temp: 'f', speed: 'mph', rain: 'mm', distance: 'mi', pressure: 'hpa' }, system = (account: string) => testActor({ account, via: 'system', access: '', fresh: false });

test('units, quiet hours, kinds turned off and rides: nothing until chosen, kept as chosen, and put back to never chosen', async () => {
  const w = world(), p = await join(w), a = await who(w, p), change = (body: object) => w.t.ok(a, 'me.change', { body: body as never }), was = await w.t.ok(a, 'me.get'); assert.deepEqual([was.units, was.quiet, was.off, was.ride, was.setup, was.leaves], [null, null, [], null, { shut: false }, undefined]);
  const now = await change({ units: UNITS, quiet: '22:00-07:00', off: ['mail', 'mail'], ride: 'apps', setup: { shut: true } }); assert.deepEqual([now.units, now.quiet, now.off, now.ride, now.setup], [UNITS, '22:00-07:00', ['mail'], 'apps', { shut: true }]); assert.deepEqual((await who(w, p)).units, UNITS, 'and every service hears it');
  assert.deepEqual((await change({ quiet: '' })).quiet, '', 'none is a choice too'); const back = await change({ units: null, quiet: null, off: [], setup: { shut: false } }); assert.deepEqual([back.units, back.quiet, back.off, back.ride, back.setup], [null, null, [], 'apps', { shut: false }]);
  for (const bad of [{ quiet: '22-07' }, { quiet: '25:00-07:00' }, { off: ['reminder'] }, { off: ['account'] }, { ride: 'some' }, { units: { temp: 'k' } }]) await assert.rejects(change(bad), JSON.stringify(bad));
});
test('what Day shows goes with them, and neither it nor the units loses the other', async () => {
  const w = world(), a = await who(w, await join(w)), change = (body: object) => w.t.ok(a, 'me.change', { body: body as never }), day = { off: ['weather', 'money'], order: ['money', 'whole'] }; assert.deepEqual((await w.t.ok(a, 'me.get')).day, { off: [], order: [] }, 'everything, as it comes');
  let now = await change({ day }); assert.deepEqual([now.day, now.units], [day, null], 'and they’ve still chosen no units'); now = await change({ units: UNITS }); assert.deepEqual([now.day, now.units], [day, UNITS]);
  now = await change({ day: { off: ['trips'], order: [] } }); assert.deepEqual([now.day, now.units], [{ off: ['trips'], order: [] }, UNITS]); now = await change({ units: null }); assert.deepEqual([now.day, now.units], [{ off: ['trips'], order: [] }, null]);
  now = await change({ units: UNITS, day }); assert.deepEqual([now.day, now.units], [day, UNITS], 'both at once'); assert.ok(JSON.stringify(await w.t.ok(system(a.account), 'identity.export')).includes('"off":["weather","money"]'), 'and it’s in their copy');
  now = await change({ day: { off: [], order: [] } }); assert.deepEqual([now.day, now.units], [{ off: [], order: [] }, UNITS]); for (const bad of [{ off: ['whole'], order: [] }, { off: ['post'], order: [] }, { off: [] }]) await assert.rejects(change({ day: bad }), JSON.stringify(bad));
});
test('an address counts as proved once it was proved here, or by the first generation; never for having come with an invitation', async () => {
  const w = world(), p = await join(w), a = await who(w, p), proved = async () => (await w.t.ok(a, 'me.get')).emailProved, set = (sql: string) => w.db.prepare(`UPDATE accounts SET ${sql} WHERE id = ?`).bind(p.id).run(); assert.equal(await proved(), false, 'there’s none');
  await set("email = 'maya@home.example', gen1_made = 1"); assert.equal(await proved(), false, 'only written down'); await set('gen1 = NULL'); assert.equal(await proved(), false); await set('email_own = 1'); assert.equal(await proved(), true); await set('email = NULL'); assert.equal(await proved(), false);
  const v = world(), older = await who(v, await carryOn(v, v.gen1.add({ authAt: Date.now() }))); assert.equal((await v.t.ok(older, 'me.get')).emailProved, true, 'the first generation proved its own');
});
test('every service hears that someone is leaving, and only while they are', async () => {
  const w = world(), p = await join(w), set = (at: number | null) => w.db.prepare('UPDATE accounts SET leaves = ? WHERE id = ?').bind(at, p.id).run(); assert.equal((await who(w, p)).leaving, undefined); await set(Date.now() + 14 * 864e5); assert.equal((await who(w, p)).leaving, true); await set(null); assert.equal((await who(w, p)).leaving, undefined);
});
test('deleting an account is described as what it does', async () => {
  // (what it does without `now` is in leaving.test.ts)
  const w = world(), a = await who(w, await join(w)), r = await w.t.ok(a, 'me.delete', { body: { sure: 'delete my account', now: true } }); assert.equal(r.leaves ?? null, null); assert.equal(await w.row('SELECT 1 FROM accounts WHERE id = ?', a.account), null); assert.match(routes['me.delete'].body.shape.now.description!, /^at once/);
  for (const n of ['me.delete', 'identity.gone'] as const) assert.match(routes[n].summary, /fourteen days/);
});
test('once the older account is gone, nothing is asked of it as them, though its sign-in is still kept', async () => {
  const w = world(), p = await join(w); assert.ok((await who(w, p)).gen1); await w.db.prepare('UPDATE accounts SET gen1_gone = 1 WHERE id = ?').bind(p.id).run();
  const a = await who(w, p), { has } = await w.t.ok(a, 'me.get'); assert.deepEqual([a.gen1, a.gen1gone, has.gen1, has.older], [undefined, true, false, 'gone']);
});
test('what they chose, told us and were known by is in their copy, and goes with them. What someone told us about them stays, without the name', async () => {
  const w = world(), maya = await join(w), tom = await join(w, 'Tom'), a = await who(w, maya), run = (sql: string, ...v: unknown[]) => w.db.prepare(sql).bind(...v).run(); await w.t.ok(a, 'me.change', { body: { units: UNITS, quiet: '22:00-07:00', off: ['mail'], ride: 'apps' } });
  await run("INSERT INTO email_changes (account, email, code, expires, day) VALUES (?, 'maya.new@home.example', 'c0de', 9, 1)", maya.id); await run("INSERT INTO email_undos (hash, account, email, at, expires) VALUES ('h45h', ?, 'maya.old@home.example', 1, 9)", maya.id);
  for (const [id, by, about, words] of [['r1', maya.id, null, 'It stopped'], ['r2', tom.id, maya.id, 'About Maya']] as const) await run("INSERT INTO reports (id, code, kind, by, about, words, at) VALUES (?, 'IF-P-0001', 'person', ?, ?, ?, 1)", id, by, about, words);
  const copy = JSON.stringify(await w.t.ok(system(maya.id), 'identity.export')); for (const s of ['"temp":"f"', '22:00-07:00', '"off":["mail"]', '"ride":"apps"', 'maya.new@', 'maya.old@', 'It stopped']) assert.ok(copy.includes(s), s); for (const s of ['c0de', 'h45h', 'About Maya']) assert.ok(!copy.includes(s), s);
  await w.t.ok(system(maya.id), 'identity.remove'); for (const t of ['email_changes', 'email_undos']) assert.equal(await w.row(`SELECT * FROM ${t}`), null, t); assert.deepEqual((await w.db.prepare('SELECT id, by, about FROM reports ORDER BY id').all()).results, [{ id: 'r1', by: null, about: null }, { id: 'r2', by: tom.id, about: null }]);
});
test('a tip waits in each place for somebody new: for the first day they open it, until it’s put away, and never for anyone who was here before', async (t) => {
  const DAY = 864e5; mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-26T22:30:00Z') }); t.after(() => mock.timers.reset());
  const w = world(), p = await join(w), a = await who(w, p), tips = async () => (await w.t.ok(a, 'me.get')).tips, tip = async (of: string, is: string) => (await w.t.ok(a, 'me.change', { body: { tip: { of, is } } as never })).tips, row = () => w.db.prepare("SELECT COUNT(*) AS n FROM settings WHERE k LIKE 'tips:%'").first<number>('n');
  assert.deepEqual(await tips(), ['mail', 'money', 'astra']); assert.deepEqual(await tip('mail', 'opened'), ['mail', 'money', 'astra'], 'it’s there all that day'); assert.deepEqual(await tip('money', 'away'), ['mail', 'astra']); assert.deepEqual(await tip('money', 'opened'), ['mail', 'astra'], 'put away is for good');
  mock.timers.setTime(Date.now() + DAY); assert.deepEqual(await tips(), ['astra'], 'they’ve used Mail before today'); assert.deepEqual(await tip('mail', 'opened'), ['astra']); mock.timers.setTime(Date.now() + 40 * DAY); assert.deepEqual(await tip('astra', 'opened'), ['astra'], 'whenever that first day is');
  assert.equal((await w.t.ok(a, 'me.change', { body: { name: 'Maya' } })).tips?.length, 1, 'and nothing else changes them'); await assert.rejects(tip('weather', 'opened'));
  // (no telling what somebody had used before there were any)
  await w.db.prepare("DELETE FROM settings WHERE k LIKE 'tips:%'").run(); assert.equal(await tips(), undefined); assert.equal(await tip('mail', 'opened'), undefined); assert.equal(await row(), 0);
  const v = world(), older = await who(v, await carryOn(v, v.gen1.add({ authAt: Date.now() }))); assert.equal((await v.t.ok(older, 'me.get')).tips, undefined);
  const q = await join(w, 'Tom'); assert.equal(await row(), 1); await w.t.ok(system(q.id), 'identity.remove'); assert.equal(await row(), 0, 'and they go with the account');
});
