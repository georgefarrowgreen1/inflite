// Somebody who has only ever used the older InFlite, and the passkey they made there: they come in with it, press for everything (twice, as people do), and
// close InFlite. All of it comes, from the first generation's own code, and both sides are counted. It needs a running one (see gen1.test.ts).
//   GEN1_STATE=/tmp/gen1 node tools/gen1.mjs     and then     GEN1_STATE=/tmp/gen1 node --test tests/e2e/bring-all-gen1.test.ts
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict'; import { randomBytes } from 'node:crypto'; import type { DatabaseSync } from 'node:sqlite'; import type { Browser } from 'playwright';
import { launch } from '../../tools/browser.mjs'; import * as diary from '../../tools/older/diary.mjs'; import { seedFiles } from '../../tools/older/files.mjs'; import { older } from '../../tools/older/index.mjs';
import { calendarsAt, database, given, notified, once, real, same, start, until, wait } from './moving.ts'; import { device, type Device } from './people.ts'; import { gen1Of, stack, type Gen1Person, type Stack } from './stack.ts'; import type {} from './hands.ts';

const folder = process.env.GEN1_STATE, skip = folder ? false : 'GEN1_STATE isn’t set', g = folder ? gen1Of(folder) as ReturnType<typeof gen1Of> & { maya: Gen1Person } : null, EVERY = ['diary', 'files', 'photo', 'weather', 'fitness'] as const, MOVES = EVERY.map((a) => `${a}:ask`).join();
const DIARY = ['ifl_records', 'ifl_actions', 'ifl_action_repeats', 'ifl_calendars', 'td_rules'], op = () => randomBytes(18).toString('base64url'), PLACES = [{ name: 'Lewes', lat: 50.8739, lon: 0.0088 }, { name: 'Keswick', lat: 54.6013, lon: -3.1347 }, { name: 'Ditchling', lat: 50.9203, lon: 0.1152 }]; let s: Stack, b: Browser, q: DatabaseSync, d: Device, pass = '';

/** Asked there as its own pages ask. It answers one person only so many times in a minute: then it's asked again. */
async function ask(host: 'account' | 'fitness' | 'weather', path: string, { method = 'GET', body, raw, headers }: { method?: string; body?: object; raw?: Uint8Array; headers?: Record<string, string> } = {}): Promise<{ s: number; j: any; t: string }> {
  const p = g!.maya, at = host === 'account' ? [g!.ports.account, g!.hub] as const : host === 'fitness' ? [g!.ports.ifl, g!.hub] as const : [g!.ports.weather, `http://weather.${new URL(g!.hub).host}`] as const;
  for (;;) { const r = await fetch(`http://127.0.0.1:${at[0]}${path}`, { method, headers: { cookie: p.cookie, origin: at[1], ...body ? { 'content-type': 'application/json' } : {}, 'x-inflite': '1', 'x-inflite-owner': p.id, 'x-inflite-files-owner': p.id, 'x-inflite-route-owner': p.id, 'x-forwarded-for': p.ip, ...Object.fromEntries(Object.entries(headers ?? {}).map(([k, v]) => [k.toLowerCase(), v])) }, body: raw as BodyInit ?? (body && JSON.stringify(body)) }), t = await r.text(); if (r.status === 429) { await wait(10e3); continue; } let j: unknown = null; try { j = JSON.parse(t); } catch { /* an outage page */ } return { s: r.status, j, t }; }
}
const good = (what: string, r: { s: number; j: unknown; t?: string }) => { assert.ok(r.s < 300, `${what}: ${r.s} ${r.t}`); return r.j; };
/** All she has there, but for the diary (which is looked at from behind). */
async function there() {
  const files: { id: string; name: string; kind: string; size: number }[] = []; for (let cursor: string | null = null; ;) { const r = good('her files', await ask('account', `/api/account/today/files/list?view=search&sort=name${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`)) as { items: typeof files; cursor: string | null }; files.push(...r.items); if (!(cursor = r.cursor)) break; }
  const rides = (good('her training', await ask('fitness', '/api/fitness/me')) as { acts: { id: string; name: string }[] }).acts, places = (good('her places', await ask('weather', '/api/weather/me')) as { data: { places: { name: string }[] } }).data.places;
  return { files: files.map((f) => [f.id, f.name, f.kind, f.size]).sort(), rides: rides.map((a) => a.id).sort(), names: rides.map((a) => a.name).sort(), places: places.map((p) => p.name).sort() };
}
before(async () => {
  if (!g) return; q = database(folder!); const pretended = older({ diary }, { key: 'nobody-asks-with-this-one' }); await pretended.order({ area: 'diary', do: 'fill' }); const state = pretended.state('diary'); given(q, state, 'maya', g.maya.id);
  if (!(await there()).files.length) await seedFiles({ ask: (path: string, o?: object) => ask('account', path, o), good, op, account: g.hub.replace('://', '://account.') }); const w = (await ask('weather', '/api/weather/me')).j as { ver: number; data: object }; good('her places', await ask('weather', '/api/weather/me', { method: 'PUT', body: { base: w.ver, data: { ...w.data, places: PLACES } } }));
  [s, b] = await Promise.all([stack({ entry: 'tests/e2e/hands.ts', gen1: folder, vars: { live: { MOVES } }, outside: calendarsAt(state) }), launch()]);
}, { timeout: 240_000 });
// (she's who fitness-gen1.test.ts is about too, and has no diary there)
after(async () => { await b?.close(); await s?.stop(); if (q) { for (const t of DIARY) q.prepare(`DELETE FROM ${t} WHERE user_id = ?`).run(g!.maya.id); q.prepare('DELETE FROM pg_passkeys WHERE id = ?').run(pass); q.close(); } });

test('in with a passkey made there, one press for everything, and InFlite closed: everything comes, once, and is the same on both sides, but for training that comes out differently, which asks first', { skip, timeout: 900_000 }, async () => {
  const had = await there(), older1 = real(q, g!.maya.id), records = older1.records('notes').length + older1.records('people').length + older1.records('calendar').length, rang = older1.actions().filter((a) => a.status === 'open' && a.notify).length; assert.ok(had.files.length > 5 && had.rides.length > 15 && records > 20 && rang);
  // (the passkey's made at this address, and is written down there as one of hers, as if it had been made there)
  d = await device(b, s, { path: '/signin' }); const p = d.page, k = await p.evaluate(async (id) => {
    const b64 = (x: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(x))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''), c = await navigator.credentials.create({ publicKey: { rp: { id: location.hostname, name: 'InFlite' }, user: { id: new TextEncoder().encode(id), name: 'maya', displayName: 'Maya' }, challenge: crypto.getRandomValues(new Uint8Array(32)), pubKeyCredParams: [{ type: 'public-key', alg: -7 }], authenticatorSelection: { residentKey: 'required', userVerification: 'required' } } }) as PublicKeyCredential, r = c.response as AuthenticatorAttestationResponse;
    return { id: c.id, key: b64(r.getPublicKey()!), rp: location.hostname }; }, g!.maya.id); pass = k.id; q.prepare('INSERT INTO pg_passkeys (id, user_id, public_key, alg, sign_count, rp, label, created_at) VALUES (?, ?, ?, -7, 0, ?, ?, ?)').run(k.id, g!.maya.id, k.key, k.rp, 'Her laptop', Date.now() - 864e5);
  const came = p.waitForResponse((r) => r.request().method() === 'POST' && /\/v2\/signin\/finish/.test(r.url())); await p.getByRole('button', { name: 'Sign in with a passkey' }).click(); const said = await (await came).json() as { first?: true }; assert.equal(said.first, true, JSON.stringify(said).slice(0, 300)); await p.waitForFunction(() => !!hands.data.me.value); const me = await p.evaluate(() => hands.data.call('me.get')); assert.equal(me.has.gen1, true);

  // signing in has begun nothing. What it would bring is said, and how much there is
  // (but for what's kept of the offer itself, which begins nothing: services/live/src/moves/nothing.ts)
  const db = await s.db('live'), rows = async () => (await db.prepare("SELECT area, part, state, step, note, there, here FROM moves WHERE account = ?1 AND area <> 'offer' ORDER BY area, part").bind(me.account).all<{ area: string; part: string; state: string; step: string; note: string | null; there: number; here: number }>()).results; await wait(3000); assert.deepEqual(await rows(), []); const { offer } = await p.evaluate(() => hands.data.call('moves.list')); assert.deepEqual([offer?.areas, offer?.show, offer?.notYet], [[...EVERY], true, ['money', 'astra', 'chat']]);
  const look = (id: typeof EVERY[number]) => p.evaluate((id) => hands.data.call('moves.look', { params: { id } }), id); assert.deepEqual(await look('fitness'), { parts: [{ id: 'activities', there: had.rides.length }] }); assert.deepEqual(await look('weather'), { parts: [{ id: 'places', there: PLACES.length }] }); assert.ok((await look('files')).size! >= had.files.reduce((n, f) => n + (f[3] as number ?? 0), 0)); 
  // (what's new to InFlite is read as they come in, and it only answers one person so many times in a minute: till then it can't be told, and that's what's said)
  const few = await until('her diary’s counted there', () => look('diary').catch(async (e: Error) => { assert.match(e.message, /isn’t answering/); await wait(15e3); return null; }), 180); assert.ok(few.parts.length); for (const x of few.parts) if (x.id !== 'gen1-reminders') assert.equal(x.there, older1.records(({ 'gen1-people': 'people', 'gen1-calendar': 'calendar', 'gen1-notes': 'notes' } as const)[x.id as 'gen1-people']).length, x.id);
  assert.deepEqual(await rows(), []);

  await notified(d); const both = await p.evaluate((areas) => Promise.all([1, 2].map(() => hands.data.call('moves.begin', { body: { areas: [...areas] } }))), EVERY); for (const { moves } of both) assert.ok(moves.length === EVERY.length && moves.every((m) => ['moving', 'moved', 'waiting'].includes(m.state)), JSON.stringify(moves)); await p.goto('about:blank');
  // (nobody's here now. It's the server that carries on)
  const till = async (done: (all: Awaited<ReturnType<typeof rows>>) => boolean) => { let now = await rows(); for (const end = Date.now() + 500_000; !done(now); now = await rows()) { assert.ok(!now.some((r) => r.state === 'stuck') && Date.now() < end, JSON.stringify(now.filter((r) => r.state !== 'moved'))); await wait(1000); } };
  await till((all) => all.every((r) => r.state === 'moved' || r.area === 'fitness' && r.state === 'waiting' && r.step === 'copy')); const core = await s.db('core'), home = () => core.prepare('SELECT count(*) AS n FROM homes WHERE account = ?1 AND part = \'gen1-fitness\' AND back IS NULL').bind(me.account).first<number>('n');
  await p.goto('/'); await p.waitForFunction(() => !!globalThis.hands?.data.me.value);

  // (files are documents too, and those are compared one by one at the end)
  await same(d, older1, had.files.map(([, name]) => name as string)); await once(d, older1, rang);
  // (her training has something in it that comes out differently here, so for that alone she's asked. All of it's copied, and none of it's used)
  const training = (await d.page.evaluate(() => hands.data.call('moves.list'))).moves.find((m) => m.id === 'fitness')!; assert.deepEqual([training.state, training.parts[0]!.needs, training.parts[0]!.note, training.parts[0]!.here, await home()], ['waiting', 'switch', 'Some of it comes out differently here. Look, then use it here.', had.rides.length, 0], JSON.stringify(training)); assert.ok(training.left.some((x) => /^Your plan comes out differently here/.test(x)));
  await start(d, { step: 'switch' } as never, 'fitness'); await till((all) => all.every((r) => r.state === 'moved')); assert.equal(await home(), 1);

  const all = (await d.page.evaluate(() => hands.data.call('moves.list'))); assert.deepEqual(all.moves.map((m) => [m.id, m.state]), EVERY.map((a) => [a, 'moved'])); assert.deepEqual([all.offer?.areas, all.offer?.show], [[], false]); for (const m of all.moves) for (const x of m.parts) assert.equal(x.here, x.there, `${m.id} ${x.id}`);
  const list = async (sql: string) => (await core.prepare(sql).bind(me.account).all<{ x: string }>()).results.map((r) => r.x);
  const rides = await list('SELECT i.title AS x FROM fit_activities a JOIN items i ON i.id = a.item WHERE i.owner = ?1 AND i.deleted IS NULL ORDER BY i.title'); assert.equal(rides.length, had.rides.length, 'each ride once'); assert.deepEqual((await list("SELECT i.id AS x FROM items i WHERE i.owner = ?1 AND i.deleted IS NULL")).filter((id) => had.files.some(([x]) => id === `itm_${x as string}`)).sort(), had.files.map(([id]) => `itm_${id as string}`).sort(), 'and each file and folder');
  assert.deepEqual((await d.page.evaluate(async () => (await hands.data.call('weather.places')).places.map((x) => x.label))).sort(), had.places); assert.deepEqual(await there(), had, 'and all of it’s still there'); assert.equal(older1.records('notes').length + older1.records('people').length + older1.records('calendar').length, records);
  assert.deepEqual(d.errors, []);
});
