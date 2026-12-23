// The owner's mailbox moved here from the first generation's own Mail, gone back to it, and moved again, with all of both
// generations running: its accounts, its Today and its Mail, and every Worker here. It needs a running first generation (see
// gen1.test.ts); services/mail/test has the same move against that Mail's code by itself, stopped at every step.
//
// Live, that Mail and this one are given the same database and storage. Here each has its own, so what one of them has
// written is copied to where the other looks (`thereToHere`, `hereToThere`), as it would be at that moment. Whatever was in
// that mailbox before is put back at the end, for the tests after this one.
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict'; import { readdirSync } from 'node:fs'; import { join } from 'node:path'; import { DatabaseSync } from 'node:sqlite';
import { convertV4MiniflareOptions, Miniflare } from 'miniflare'; import type { Browser } from 'playwright';
import type { AnswerOf, BodyOf } from '@inflite/contract';
import { launch } from '../../tools/browser.mjs'; import { fill } from '../../tools/older/mail.mjs';
import { device, type Device } from './people.ts'; import { gen1Of, signInThere, stack, type Gen1, type Stack } from './stack.ts'; import type {} from './mail-move-page.tsx';

const folder = process.env.GEN1_STATE, skip = folder ? false : 'GEN1_STATE isn’t set', g = folder ? gen1Of(folder) as Gen1 & { persist: { mail: string; gf: string }; origins: Record<string, string> } : null, MIN = 6e4, DAY = 864e5;
type Row = Record<string, string | number | null>;
/** Where a Mail keeps everything. */ interface Place { db: D1Database; files: R2Bucket }
let s: Stack, b: Browser, d: Device, beside: Miniflare, there: Place, here: Place, first: Place | null = null, told1: { mail: { inflite: boolean } | null }, level1: string, week1: Week | null = null;

/* ---- the older one's own database and storage ---- */
const rows = async (db: D1Database, sql: string, ...v: (string | number)[]) => (await db.prepare(sql).bind(...v).all<Row>()).results, q = (n: string) => `"${n}"`;
const parts = async (db: D1Database) => (await rows(db, "SELECT type, name, sql FROM sqlite_master WHERE sql IS NOT NULL AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' ORDER BY type <> 'table', rowid")) as { type: string; name: string; sql: string }[];
const keys = async (files: R2Bucket) => { const all: R2Object[] = []; for (let cursor: string | undefined;;) { const l = await files.list({ cursor, include: ['httpMetadata', 'customMetadata'] }); all.push(...l.objects); if (!l.truncated) return all; cursor = l.cursor; } };
/** Makes one hold just what the other does. The two are open in more than one program at a time, so one that's busy is asked again. */
async function same(from: Place, to: Place): Promise<void> {
  const all = await parts(from.db), had = new Set((await parts(to.db)).map((p) => p.name)), ops: D1PreparedStatement[] = [];
  for (const p of all) if (!had.has(p.name)) ops.push(to.db.prepare(p.sql));
  for (const { name } of all.filter((p) => p.type === 'table')) { ops.push(to.db.prepare(`DELETE FROM ${q(name)}`)); for (const r of await rows(from.db, `SELECT * FROM ${q(name)} ORDER BY rowid`)) ops.push(to.db.prepare(`INSERT INTO ${q(name)} (${Object.keys(r).map(q).join(', ')}) VALUES (${Object.keys(r).map((_, i) => `?${i + 1}`).join(', ')})`).bind(...Object.values(r))); }
  for (let i = 0; ; i++) try { await to.db.batch(ops); break; } catch (e) { if (i > 8) throw e; await new Promise((f) => setTimeout(f, 400)); }
  const now = await keys(from.files), then = new Map((await keys(to.files)).map((o) => [o.key, o.etag])), kept = new Set(now.map((o) => o.key));
  for (const o of now) if (then.get(o.key) !== o.etag) await to.files.put(o.key, await (await from.files.get(o.key))!.arrayBuffer(), { httpMetadata: o.httpMetadata, customMetadata: o.customMetadata });
  const gone = [...then.keys()].filter((k) => !kept.has(k)); if (gone.length) await to.files.delete(gone);
}
const thereToHere = () => same(there, here), hereToThere = () => same(here, there);
/** All of one, held here, so that it can be put back as it was. */
async function held(from: Place): Promise<Place> {
  const all = await parts(from.db), data = new Map<string, Row[]>(), files = new Map<string, { o: R2Object; bytes: ArrayBuffer }>(); for (const p of all) if (p.type === 'table') data.set(p.name, await rows(from.db, `SELECT * FROM ${q(p.name)} ORDER BY rowid`)); for (const o of await keys(from.files)) files.set(o.key, { o, bytes: await (await from.files.get(o.key))!.arrayBuffer() });
  return {
    db: { prepare: (sql: string) => ({ bind: () => ({ all: async () => ({ results: /sqlite_master/.test(sql) ? all : data.get(/FROM "(\w+)"/.exec(sql)![1]!)! }) }) }) } as unknown as D1Database,
    files: { list: async () => ({ objects: [...files.values()].map((f) => f.o), truncated: false }), get: async (key: string) => ({ arrayBuffer: async () => files.get(key)!.bytes }) } as unknown as R2Bucket,
  };
}

/* ---- asking each of them ---- */
/** The older Mail, as its own page asks it. */
const mail1 = async (path: string, body?: unknown, method = body === undefined ? 'GET' : 'POST') => { const r = await fetch(`http://127.0.0.1:${g!.ports.email}/api${path}`, { method, headers: { cookie: g!.admin.cookie, 'x-inflite': '1', origin: g!.origins.email!, 'content-type': 'application/json' }, ...body === undefined ? {} : { body: JSON.stringify(body) } }), t = await r.text(); if (!r.ok) throw new Error(`${method} ${path}: ${r.status} ${t.slice(0, 200)}`); return (t ? JSON.parse(t) : {}) as never; };
/** Its Today, as its own page asks that. (It takes so many a minute from anyone, and all of these at a run are more than a person asks: the rest wait for the next.) */
async function today1<T>(path: string, method = 'GET', body?: object, at?: number): Promise<T> { const p = g!.admin, ask = () => fetch(`http://127.0.0.1:${g!.ports.account}/api/account/today/${path}`, { method, headers: { cookie: p.cookie, origin: g!.hub, 'content-type': 'application/json', 'x-inflite': '1', 'x-inflite-owner': p.id, 'x-forwarded-for': p.ip, ...at ? { 'x-today-at': String(at) } : {} }, body: body && JSON.stringify(body) }); let r = await ask(); for (let n = 0; r.status === 429 && n < 14; n++) { await new Promise((f) => setTimeout(f, 5000)); r = await ask(); } const t = await r.text(); assert.equal(r.status, 200, `${path}: ${t}`); return JSON.parse(t) as T; }
/** The days ahead as its Fitness last sent them, which only that says; and sent again, as it does each time it's opened. */
interface Week { tz: string; units: string; days: Record<string, object> }
/** The database of its account, its Today and its Fitness, for the two things nothing it answers can do. */
function inside1<T>(f: (db: DatabaseSync) => T): T {
  const folder = join(g!.persist.gf, 'v3/d1/miniflare-D1DatabaseObject');
  for (const name of readdirSync(folder).filter((n) => n.endsWith('.sqlite') && n !== 'metadata.sqlite')) { const db = new DatabaseSync(join(folder, name)); try { db.exec('PRAGMA busy_timeout = 5000'); if (db.prepare("SELECT 1 FROM sqlite_master WHERE name = 'fx_today'").get()) return f(db); } finally { db.close(); } }
  throw new Error('its database isn’t there');
}
const weekThere = () => inside1((db): Week => { const r = db.prepare('SELECT tz, units, days FROM fx_today WHERE user_id = ?').get(g!.admin.id) as { tz: string; units: string; days: string }; return { ...r, days: JSON.parse(r.days) as Week['days'] }; });
/** As though it had never planned that day, nor added a ride: it does neither a second time. */
const unplanned = (day: string) => inside1((db) => { db.prepare('DELETE FROM td_acts WHERE user_id = ? AND day = ?').run(g!.admin.id, day); db.prepare('DELETE FROM td_plans WHERE user_id = ? AND day = ?').run(g!.admin.id, day); });
const sendWeek = async (w: Week) => { const p = g!.admin, r = await fetch(`http://127.0.0.1:${g!.ports.fitness}/api/fitness/today`, { method: 'POST', headers: { cookie: p.cookie, origin: g!.origins.fitness!, 'content-type': 'application/json', 'x-inflite': '1', 'x-inflite-owner': p.id, 'x-forwarded-for': p.ip }, body: JSON.stringify(w) }); assert.equal(r.status, 200, await r.text()); };
/** A message comes the old way. (What brings them here won't take one with no name of its own, and that Mail's own tests have those) */
async function come1(from: string, to: string, raw: Uint8Array | string) {
  const b = Buffer.from(raw as string), named = /^message-id:/im.test(b.subarray(0, b.indexOf('\r\n\r\n')).toString()); const r = await fetch(`http://127.0.0.1:${g!.ports.mail}/cdn-cgi/handler/email?${new URLSearchParams({ from, to })}`, { method: 'POST', headers: { 'content-type': 'message/rfc822' }, body: named ? b : Buffer.concat([Buffer.from(`Message-ID: <${crypto.randomUUID()}@field.example>\r\n`), b]) }); if (!r.ok) throw new Error(`It turned one away: ${r.status} ${await r.text()}`);
}
const clock1 = async () => { const r = await fetch(`http://127.0.0.1:${g!.ports.mail}/cdn-cgi/handler/scheduled?cron=${encodeURIComponent('*/5 * * * *')}`); if (!r.ok) throw new Error(`Its clock: ${r.status}`); };
const until = async <T>(what: string, f: () => Promise<T | null | undefined | false>, tries = 120): Promise<T> => { for (let i = 0; i < tries; i++) { const x = await f(); if (x) return x; await new Promise((r) => setTimeout(r, 500)); } throw new Error(`never happened: ${what}`); };

let mins = 0;
/** Mail's own minute, each a minute after the last, whatever the time really is. What it looked at then mustn't seem to be held now. */
async function minute(n = 1) { for (; n; n--) { await ((await s.mf.getWorker('mail')) as unknown as { scheduled(o: { scheduledTime: Date; cron: string }): Promise<unknown> }).scheduled({ scheduledTime: new Date(Date.now() + ++mins * MIN), cron: '* * * * *' }); await (await s.db('mail')).prepare('UPDATE crossings SET looked = min(looked, ?1)').bind(Date.now()).run(); } }
type Crossing = AnswerOf<'mail.crossing'>; type Seen = { box: string; subject: string; count: number; unread: boolean; flag: boolean; messages: { id: string }[] };
const how = () => d.page.evaluate(() => hands.data.call('mail.crossing')) as Promise<Crossing>, move = () => d.page.evaluate(async () => (await hands.data.call('moves.list')).moves.find((m) => m.id === 'mail')!);
/** All of it as this Mail shows it, box by box and message by message, by its id. */
const shown = () => d.page.evaluate(async () => {
  const all: [string, Seen][] = [], who = (w: { name: string; address: string }) => `${w.name} <${w.address}>`;
  for (const box of ['inbox', 'later', 'sent', 'drafts', 'archive', 'spam', 'bin'] as const) for (let cursor: string | undefined;;) {
    const l = await hands.data.call('mail.list', { query: { box, limit: 100, ...cursor ? { cursor } : {} } as never });
    for (let i = 0; i < l.threads.length; i += 8) all.push(...await Promise.all(l.threads.slice(i, i + 8).map(async (r): Promise<[string, Seen]> => { const { messages } = await hands.data.call('mail.thread', { params: { id: r.id } }); return [`${box} ${r.id}`, { box, subject: r.subject, count: r.count, unread: r.unread, flag: !!r.flag, messages: messages.map((m) => ({ id: m.id, state: m.state, ...m.state === 'draft' ? {} : { from: who(m.from), files: m.files.map((f) => `${f.name} ${f.mime} ${f.size}`) }, to: m.to.map(who), at: m.at, text: m.text.replace(/\s+/g, ' ').trim(), html: !!m.html })) }]; })));
    if (!l.next) break; cursor = l.next;
  }
  return Object.fromEntries(all);
}) as Promise<Record<string, Seen>>;
/** What their mail brought to each day, from the day before yesterday on, whichever of the two found it: what Day itself draws. */
const days = () => d.page.evaluate(async () => {
  const all: { day: string; title: string; at: string; from: string; source: string }[] = [], on = (n: number) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
  for (let n = -2; n < 40; n += 14) for (const x of (await hands.data.call('day.get', { query: { from: on(n), to: on(Math.min(n + 14, 40)) } })).days) for (const m of x.moments) if (['gen1-day', 'mail'].includes(m.source) || m.from === 'From your mail' || m.title === 'Table at The Long Room') all.push({ day: x.date, title: m.title, at: m.at ?? m.slot, from: m.from ?? '', source: m.source });
  return all;
});
type Days = Awaited<ReturnType<typeof days>>;
const named = (l: Days) => l.map((x) => `${x.day} ${x.at} ${x.title}`).sort();
/** Each thing is there once, by the clock and by its name. */
const once = (l: Days, when: string) => { const each = named(l); assert.deepEqual(each.filter((x, i) => each.indexOf(x) !== i), [], `twice in Day ${when}`); };
/** Day once it's mail that tells it, and it says the same twice: it's read a fortnight at a time, and what mail sends it goes by a queue. */
const caughtUp = async () => { let last = ''; return until('Day has caught up', async () => { const l = await days(), now = named(l).join(); if (now === last && !l.some((x) => x.source === 'gen1-day')) return l; last = now; return null; }); };
const letter = (from: string, subject: string, text: string, id = crypto.randomUUID()) => `From: ${from}\r\nTo: hello@inflite.ai\r\nSubject: ${subject}\r\nDate: ${new Date().toUTCString()}\r\nMessage-ID: <${id}@field.example>\r\nMIME-Version: 1.0\r\nContent-Type: text/plain; charset=utf-8\r\n\r\n${text}\r\n`;
/** As it was, but for those that are meant to have changed. (One binned out of a conversation has one of its own in the Bin here, as it's put back from there by itself: those are compared by what they say.) */
function alike(now: Record<string, Seen>, then: Record<string, Seen>, when: string, but: string[] = []) {
  const kept = (all: Record<string, Seen>) => Object.keys(all).filter((k) => !k.startsWith('bin ') && !but.includes(all[k]!.subject.replace(/^Re: /, ''))).sort(), bin = (all: Record<string, Seen>) => Object.values(all).filter((t) => t.box === 'bin').map((t) => [t.subject, t.count, t.unread]).sort();
  assert.deepEqual(kept(now), kept(then), `other conversations ${when}`); for (const k of kept(then)) assert.deepEqual(now[k], then[k], `${k} ${when}`); assert.deepEqual(bin(now), bin(then), `the Bin ${when}`);
}
/* ---- Settings ---- */
const pane = () => d.page.locator('#pane'), press = (name: string | RegExp) => pane().getByRole('button', { name, exact: typeof name === 'string' }).click(), says = (w: string | RegExp) => pane().getByText(w).filter({ visible: true }).first().waitFor({ timeout: 60_000 });
const settings = async () => { await d.page.evaluate(() => hands.router.go('/settings/mail')); await d.page.evaluate(() => { const pane = document.querySelector('#pane')!, into = document.createElement('div'); for (const x of pane.children) if (x.querySelector('.i-detail') || x.matches('.i-detail')) (x as HTMLElement).style.display = 'none'; pane.append(into as never); globalThis.moving(into); }); };

before(async () => {
  if (!g) return;
  beside = new Miniflare(convertV4MiniflareOptions({ host: '127.0.0.1', port: 0, cf: false, telemetry: { enabled: false }, resourcePersistencePath: join(g.persist.mail, 'v3'), workers: [{ name: 'beside', modules: true, script: 'export default {}', compatibilityDate: '2026-10-01', d1Databases: { DB: 'DB' }, r2Buckets: { MAIL: 'MAIL' } }] }));
  await beside.ready; there = { db: await beside.getD1Database('DB', 'beside') as unknown as D1Database, files: await beside.getR2Bucket('MAIL', 'beside') as unknown as R2Bucket };
  [s, b] = await Promise.all([stack({ entry: 'tests/e2e/mail-move-page.tsx', gen1: folder, vars: { identity: { OWNER_GEN1: g.admin.id }, live: { MOVES: 'mail:owner' } } }), launch()]);
  here = { db: await s.mf.getD1Database('OLD_DB', 'mail') as unknown as D1Database, files: await s.mf.getR2Bucket('OLD_MAIL', 'mail') as unknown as R2Bucket };
}, { timeout: 180_000 });
after(async () => {
  try {
    if (first) { await same(first, there); await today1('rules', 'PUT', { rule: 'addRide', level: level1 }); if (told1.mail) await today1('notify', 'PATCH', { mail: { inflite: told1.mail.inflite } }); } if (week1) { await sendWeek(week1); unplanned(Object.keys(week1.days).sort()[3]!); }
  } finally { await b?.close(); await s?.stop(); await beside?.dispose(); }
}, { timeout: 120_000 });

/* ---- one after another, from here down: each carries on from the last ---- */
type Rules = { rules: { rule: string; level: string }[] }; type Told = { mail: { inflite: boolean } | null };
let was: Record<string, Seen>, before1: Days, now: Record<string, Seen>;
const notices = async () => (await today1<Told>('notify')).mail?.inflite, passkey = async () => { await d.page.evaluate(async () => { await hands.session.confirm(); }); };
const step = async (name: 'copy' | 'switch') => { await d.page.evaluate((step) => hands.data.call('moves.start', { params: { id: 'mail' }, body: { step } }), name); }, state = (...want: Crossing['state'][]) => until(want.join(' or '), async () => { const c = await how(); return want.includes(c.state) && c; });
/** How many messages there are of that name. (One conversation can be in two boxes: what's in Sent, and in the one it's kept in) */
const count = (all: Record<string, Seen>, subject: string) => new Set(Object.values(all).filter((t) => t.box !== 'bin' && t.subject.replace(/^Re: /, '') === subject).flatMap((t) => t.messages.map((m) => m.id))).size;

/** What was done here while it was away from there: the draft as it was finished, beside the older one's own, and what was put away. */
const stands = (all: Record<string, Seen>, when: string) => { for (const words of ['A whole thought', 'Half a thought']) assert.equal(JSON.stringify(Object.values(all).filter((t) => t.box === 'drafts')).split(words).length - 1, 1, `“${words}” ${when}`); assert.deepEqual(Object.values(all).filter((t) => t.subject === 'By the old way').map((t) => [t.box, t.unread]), [['archive', false]], when); };

test('an invented mailbox in the older Mail is all in this one’s, and in Day once', { skip, timeout: 300_000 }, async () => {
  first = await held(there); told1 = await today1<Told>('notify'); level1 = (await today1<Rules>('rules')).rules.find((r) => r.rule === 'addRide')!.level;
  await fill({ now: Date.now(), owner: g!.admin.id, big: false, ask: mail1, run: (sql, ...v) => there.db.prepare(sql).bind(...v).run(), come: come1 });
  // (one that's just over, which the older one gives for twelve hours more)
  const end = Date.now() - 36e5; await there.db.prepare("INSERT INTO spots (id, kind, title, sub, facts, start_at, end_at, tz, place, ref, thread_id, message_id, sender, source, status, hidden, mail_date, created, updated) SELECT 'table-practice', 'restaurant', 'Table at The Long Room', '2 people', '[]', ?1, ?2, 'Europe/London', 'The Long Room', 'LR2', thread_id, message_id, sender, 'words', 'confirmed', 0, mail_date, created, updated FROM spots WHERE id = 'train-practice'").bind(end - 36e5, end).run();
  await today1('notify', 'PATCH', { mail: { inflite: true } }); assert.equal(await notices(), true); await today1('rules', 'PUT', { rule: 'addRide', level: 'quiet' });
  d = await device(b, s); await d.context.addCookies([{ name: 'account', value: await signInThere(g!), url: s.url }]); await d.page.evaluate(async () => { await hands.session.carryOn(); });
  // (their sign-in there is looked at again five seconds after the last time at the soonest, and that Mail wants a passkey's)
  await new Promise((f) => setTimeout(f, 5500)); await d.page.evaluate(async () => { await hands.session.addPasskey(); }); await passkey();
  await until('its Mail answers here', async () => (await d.page.evaluate(() => hands.data.call('mail.list', { query: { box: 'inbox' } }))).threads.length > 5);
  before1 = await until('all of it in Day', async () => { const l = await days(); return l.some((x) => x.title === 'Table at The Long Room') && l.some((x) => /^Parcel from/.test(x.title)) && l; });
  once(before1, 'before anything has moved'); assert.ok(before1.every((x) => x.source === 'gen1-day'), JSON.stringify(before1)); assert.ok(before1.filter((x) => x.title === 'Thursday ride').length >= 3);
  was = await shown(); assert.ok(Object.keys(was).length > 45, `${Object.keys(was).length}`);
});
test('copied, every count is the same, and nothing has changed on either side', { skip, timeout: 180_000 }, async () => {
  await thereToHere(); await settings(); await press('Copy my mail'); const c = await state('copied'); await says('Everything matches');
  assert.deepEqual([c.same, c.stuck, c.waiting, c.problem ?? null], [true, [], 0, null], JSON.stringify(c)); for (const x of c.counts) assert.equal(x.here, x.there, x.what); assert.ok(c.counts[0]!.there > 45);
  alike(await shown(), was, 'once it’s copied'); assert.deepEqual(named(await days()), named(before1)); assert.equal(await notices(), true);
});
test('switched: what came in between is here too, every conversation is the same, and Day has each thing once', { skip, timeout: 300_000 }, async () => {
  await come1('maya@lane.example', 'hello@inflite.ai', letter('Maya <maya@lane.example>', 'One before the switch', 'Just in time.')); was = await until('it’s in the older one', async () => { const l = await shown(); return count(l, 'One before the switch') === 1 && l; });
  // (once found, and then let go of there, so that neither of the two gives it now. It's over, so it's theirs)
  await there.db.prepare("DELETE FROM spots WHERE id = 'table-practice'").run(); await thereToHere();
  await press('Switch to this InFlite'); await state('on'); await until('Day has been told', async () => (await how()).told); await says('New mail still arrives at the older InFlite');
  now = await shown(); alike(now, was, 'once it’s switched'); assert.ok(Object.keys(now).length > 45);
  const l = await caughtUp(), at = new Set(l.map((x) => `${x.day} ${x.at}`)); once(l, 'once it’s switched'); for (const x of before1) assert.ok(at.has(`${x.day} ${x.at}`), `${JSON.stringify(x)} has gone from Day: ${named(l).join(' | ')}`);
  assert.equal(l.find((x) => x.title === 'Table at The Long Room')?.source, 'inflite', 'what neither gives now is theirs'); assert.ok(l.filter((x) => x.source === 'mail').length > 5);
  const m = await move(); assert.deepEqual([m.state, m.parts[0]!.needs], ['moved', 'rule'], JSON.stringify(m));
});
test('a conversation that was copied opens on its own page, with all that was said in it', { skip, timeout: 60_000 }, async () => {
  const [k, t] = Object.entries(now).find(([, t]) => t.box === 'inbox' && t.subject === 'Dinner on Friday')!; await d.page.goto(`${s.url}/mail/${k.split(' ')[1]}`); await pane().getByText('Dinner on Friday').first().waitFor(); assert.equal(t.messages.length, 2);
  // (a letter with a look of its own is in a frame, away from the page)
  const said = async () => (await Promise.all(d.page.frames().map((f) => f.evaluate(() => document.querySelector('#pane')?.textContent ?? document.body.textContent).catch(() => '')))).join(' '); await until('both of them are there to read', async () => { const all = await said(); return all.includes('Eight o’clock at ours?') && all.includes('I’ll bring wine'); }, 40);
});
test('nobody’s told by neither: the older one’s notices go on until there’s a device here', { skip, timeout: 120_000 }, async () => {
  assert.equal(await notices(), true); const k = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']) as CryptoKeyPair, b64 = (x: ArrayBuffer | Uint8Array) => Buffer.from(x as Uint8Array).toString('base64url');
  await d.page.evaluate((body) => hands.data.call('push.on', { body }), { endpoint: `https://fcm.googleapis.com/fcm/send/here-${crypto.randomUUID()}`, keys: { p256dh: b64(await crypto.subtle.exportKey('raw', k.publicKey) as ArrayBuffer), auth: b64(crypto.getRandomValues(new Uint8Array(16))) }, device: 'This one' } as BodyOf<'push.on'>);
  await d.page.evaluate(() => hands.data.call('moves.start', { params: { id: 'mail' }, body: { step: 'again' } })); await until('its notices are off', async () => await notices() === false);
});
test('one that comes the old way is here within a minute, once, and one that comes straight here says the rule is done', { skip, timeout: 180_000 }, async () => {
  await come1('tom@field.example', 'hello@inflite.ai', letter('Tom <tom@field.example>', 'By the old way', 'The gate is open until six.')); await thereToHere(); await minute(3); now = await shown(); assert.equal(count(now, 'By the old way'), 1); assert.equal((await how()).direct, null);
  assert.deepEqual(await s.deliver('maya@lane.example', 'hello@inflite.ai', letter('Maya <maya@lane.example>', 'Straight here', 'By the new way.')), {}); const c = await until('it’s known', async () => { const c = await how(); return c.direct ? c : null; }); assert.ok(c.old); assert.equal(count(await shown(), 'Straight here'), 1); const m = await until('the move knows', async () => { await d.page.evaluate(() => hands.data.call('moves.start', { params: { id: 'mail' }, body: { step: 'again' } })); const m = await move(); return m.parts[0]!.needs !== 'rule' && m; }); assert.equal(m.state, 'moved');
  await settings(); await says(/^Mail has come straight here since/);
});
test('written, sent and put away here: a copied draft is finished, and an answer goes from their inflite.ai address', { skip, timeout: 120_000 }, async () => {
  const draft = Object.entries(now).find(([, t]) => t.box === 'drafts')![0].split(' ')[1]!; await d.page.evaluate((id) => hands.data.call('mail.draft', { params: { id }, body: { to: ['tom@field.example'], subject: 'Tiles for the loft', text: 'Tom,\n\nA whole thought' } }), draft);
  await d.page.evaluate(() => hands.data.call('mail.send', { body: { from: 'hello@inflite.ai', to: ['maya@lane.example'], cc: [], bcc: [], files: [], subject: 'Sent from here', text: 'It works.' } })); const sent = await until('it’s sent', async () => { await s.tick('mail'); return (await s.sent()).find((m) => JSON.stringify(m).includes('Sent from here')); }); assert.match(JSON.stringify(sent), /hello@inflite\.ai/);
  const old = Object.entries(now).find(([, t]) => t.subject === 'By the old way')![0].split(' ')[1]!; await d.page.evaluate((id) => hands.data.call('mail.change', { params: { id }, body: { unread: false, box: 'archive' } }), old);
  now = await shown(); assert.equal(count(now, 'Sent from here'), 1); assert.match(JSON.stringify(Object.values(now).find((t) => t.box === 'drafts')), /A whole thought/); assert.deepEqual(Object.values(now).filter((t) => t.subject === 'By the old way').map((t) => [t.box, t.unread]), [['archive', false]]); once(await caughtUp(), 'after all that');
});
test('with mail moved and Fitness not, the older one still adds a usual ride, and it’s in Day', { skip, timeout: 180_000 }, async () => {
  type Act = { id: string; rule: string; state: string; kind: string; said: string }; await today1('rules', 'PUT', { rule: 'addRide', level: 'do' }); let act: Act | undefined;
  // (seven of the last eight of that weekday were ridden; once it's a day off, it's one to ride again. It plans each day once, when its Today is first read that day)
  week1 = weekThere(); const on = Object.keys(week1.days).sort(); await sendWeek({ ...week1, days: { ...week1.days, [on[5]!]: { state: 'rest', why: 'A day off.' } } });
  for (let i = 0; i < 20 && !act; i++) { act = (await today1<{ acts?: Act[] }>('cards?v=2', 'GET', undefined, Date.parse(`${on[3]}T12:00:00Z`))).acts?.find((a) => a.rule === 'addRide' && a.state === 'done'); if (!act) await new Promise((f) => setTimeout(f, 700)); }
  assert.ok(act, 'it added none'); const fitness = (await d.page.evaluate(() => hands.data.call('connections.list'))).connections.find((c) => c.id === 'gen1-fitness')!; assert.ok(fitness);
  const rides = () => d.page.evaluate(async () => (await hands.data.call('items.list', { query: { type: 'activity', limit: 100 } })).items.filter((i) => i.source === 'gen1-fitness' && i.ref?.startsWith('offer:')).map((i) => ({ title: i.title, starts: i.starts }))); const sync = () => d.page.evaluate((id) => hands.data.call('connections.set', { params: { id }, body: { sync: true } }), fitness.id);
  // (InFlite's own asking is counted in those so many a minute too, and refused it leaves it a while: so it's asked again now and then, as they'd press it again)
  let n = 0; const [ride, ...more] = await until('it’s in Day', async () => { if (n++ % 20 === 0) await sync(); const l = await rides(); return l.length > 0 && l; }, 200); assert.equal(more.length, 0); assert.ok(Date.parse(ride!.starts!) > Date.now()); assert.equal((await days()).some((x) => x.source === 'gen1-day'), false, 'and nothing of mail’s came back with it');
  await today1('act/undo', 'POST', { id: act.id }); await today1('rules', 'PUT', { rule: 'addRide', level: 'quiet' });
});
test('gone back: the older Mail reads in what came and went here, once each, and everything else is as it was', { skip, timeout: 420_000 }, async () => {
  await passkey(); await settings(); await press('Go back to the older InFlite with your mail'); const sheet = d.page.getByRole('dialog'); await sheet.getByText('The catch-all is back').click(); await sheet.getByRole('button', { name: 'Go back', exact: true }).click(); await state('back'); await until('the older one’s notices are back', async () => await notices() === true);
  await hereToThere(); assert.ok((await keys(there.files)).some((o) => o.key.startsWith('pending/')), 'left where it keeps what it hasn’t read'); for (let i = 0; i < 4 && (await keys(there.files)).some((o) => o.key.startsWith('pending/')); i++) await clock1(); assert.ok(!(await keys(there.files)).some((o) => o.key.startsWith('pending/')), 'and all of it read');
  await thereToHere(); await minute(2); const c = await how(); assert.deepEqual([c.state, c.stuck, c.waiting], ['back', [], 0], JSON.stringify(c)); const l = await shown(); for (const subject of ['By the old way', 'Straight here', 'Sent from here', 'One before the switch']) assert.equal(count(l, subject), 1, subject);
  alike(l, was, 'once it’s back', ['By the old way', 'Straight here', 'Sent from here', 'Tiles for the loft']); stands(l, 'once it’s back'); const t = await mail1('/threads/search', { q: 'Straight here', limit: 5 }) as { threads: { subject: string }[] }; assert.equal(t.threads.filter((x) => x.subject === 'Straight here').length, 1);
  await says('The older InFlite has your mail again'); const back = await until('Day is the older one’s again', async () => { const l = await days(); return l.some((x) => x.source === 'gen1-day') && !l.some((x) => x.source === 'mail') && l; }); once(back, 'once it’s back');
});
test('moved again: nothing is there twice, and Day still has each thing once', { skip, timeout: 420_000 }, async () => {
  const then = await shown(); await passkey(); await step('copy'); const c = await state('copied'); assert.deepEqual([c.same, c.stuck], [true, []], JSON.stringify(c)); await step('switch'); await state('on'); await until('Day has been told', async () => (await how()).told);
  now = await shown(); alike(now, then, 'the second time', ['Tiles for the loft', 'Sent from here']); stands(now, 'the second time'); for (const subject of ['By the old way', 'Straight here', 'Sent from here', 'One before the switch']) assert.equal(count(now, subject), 1, subject); once(await caughtUp(), 'the second time'); assert.deepEqual(d.errors, []);
});
