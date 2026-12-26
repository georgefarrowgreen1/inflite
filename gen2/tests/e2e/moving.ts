// Moving here from the first generation, end to end: what practice.test.ts (the stand-in) and move-gen1.test.ts (the real one) both do and look at.
import assert from 'node:assert/strict'; import { randomBytes } from 'node:crypto'; import { globSync } from 'node:fs'; import { DatabaseSync } from 'node:sqlite'; import { Response as Said } from 'miniflare';
import type { AnswerOf, Item, ItemOf, ItemType, MoveId } from '@inflite/contract';
import { textOf } from '../../connectors/lib/text.ts';
import { hands as handsOf, icsOf, rowsOf, type Action, type Hands, type Kind, type Rec } from '../../tools/older/diary.mjs';
import type { State } from '../../tools/older/index.mjs'; import type { Device } from './people.ts'; import type { Gen1, Stack } from './stack.ts';

export type Move = AnswerOf<'moves.list'>['moves'][number];
export const PARTS = ['gen1-people', 'gen1-calendar', 'gen1-notes', 'gen1-reminders'] as const, KIND = { person: 'people', event: 'calendar', document: 'notes', task: 'reminders' } as const;
export const wait = (ms: number) => new Promise((f) => setTimeout(f, ms));
export async function until<T>(what: string, f: () => Promise<T | null | undefined | false>, secs = 60): Promise<T> { for (const end = Date.now() + secs * 1000; Date.now() < end; await wait(400)) { const x = await f(); if (x) return x; } throw new Error(`never happened: ${what}`); }

/* ---- here ---- */
export const move = async (d: Device, id: MoveId = 'diary') => (await d.page.evaluate(async () => (await hands.data.call('moves.list')).moves)).find((m) => m.id === id);
/** (each may be asked for ten times in a minute, and a test may ask more. And ten minutes after they came in, they're asked whether it's them, as anyone is) */
const patiently = async <T>(d: Device, f: () => Promise<T>): Promise<T> => { for (let i = 0; ; i++) try { return await f(); } catch (e) { const said = (e as Error).message; if (!i && /Confirm it’s you/.test(said)) { await d.page.evaluate(() => hands.session.confirm()); continue; } if (i > 6 || !/Too many tries/.test(said)) throw e; await wait(12e3); } };
export const start = (d: Device, body: { quiet?: true } = {}, id: MoveId = 'diary') => patiently(d, () => d.page.evaluate(({ id, body }) => hands.data.call('moves.start', { params: { id }, body }), { id, body })), back = (d: Device, id: MoveId = 'diary') => patiently(d, () => d.page.evaluate((id) => hands.data.call('moves.back', { params: { id } }), id));
/** Waits for it to be `state`. What it stopped for, when it stops, is the error. */
export const comes = (d: Device, state: Move['state'], secs = 60) => { let last: Move | undefined; return until(`${state}`, async () => { last = await move(d); if (state !== 'stuck' && last?.state === 'stuck') assert.fail(JSON.stringify(last)); return last?.state === state && last; }, secs).catch((e: Error) => { throw new Error(`${e.message}. It’s ${JSON.stringify(last)}`); }); };
export const counts = (m: Move) => m.parts.map((p) => [p.name, p.there, p.here]);
/** Everything of a kind that's here, whoever it's kept by. */
export const here = async <T extends ItemType>(d: Device, type: T) => await d.page.evaluate(async (type) => { const all: Item[] = []; for (let cursor: string | undefined; ;) { const r = await hands.data.call('items.list', { query: { type, limit: 100, ...cursor ? { cursor } : {} } }); all.push(...r.items); if (!r.next) return all; cursor = r.next; } }, type as ItemType) as ItemOf<T>[];
export const named = async <T extends ItemType>(d: Device, type: T, title: string) => (await here(d, type)).find((i) => i.title === title);
/** One of theirs here, made different. */
export const change = (d: Device, i: Item, body: object) => d.page.evaluate(({ id, version, body }) => hands.data.call('items.change', { params: { id }, body: { version, ...body } } as never), { id: i.id, version: i.version, body });
/** Seals a note of theirs, as its own page does. */
export const seal = (d: Device, i: Item) => d.page.evaluate(async (i) => { const it = i as ItemOf<'document'>, sealed = await hands.session.sealNote({ id: it.id, title: it.title, body: it.data.body ?? '' }); await hands.data.items.change(it.id, { title: 'Sealed note', data: { sealed, body: null, checks: null } }, it).saved; }, i as object);
/** This device can be told of things, so that the older one needn't. (Nothing's really sent: the address is a made-up one.) */
export async function notified(d: Device): Promise<void> {
  const b64 = (b: ArrayBuffer | Uint8Array) => Buffer.from(b as Uint8Array).toString('base64url'), k = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']) as CryptoKeyPair;
  await d.page.evaluate(async (body) => { await hands.data.call('push.on', { body }); }, { endpoint: `https://fcm.googleapis.com/fcm/send/${crypto.randomUUID()}`, keys: { p256dh: b64(await crypto.subtle.exportKey('raw', k.publicKey) as ArrayBuffer), auth: b64(randomBytes(16)) }, device: 'Laptop' });
}
/** How reading the older one stands, for when something hasn't come: what each part last said, and how far its move is. */
export async function standing(s: Stack): Promise<string> { const db = await s.db('live'), all = async (sql: string) => (await db.prepare(sql).all()).results; return JSON.stringify([await all("SELECT id, state, last, next, fails, note FROM connections WHERE id LIKE 'gen1-%' AND (fails > 0 OR last IS NULL OR state <> 'on')"), await all('SELECT part, state, step, note FROM moves')]).slice(0, 3000); }
/** An hour goes by without InFlite being open, and then it is: that's when it reads the older one again. (It looks at most once a minute, so this may take one; and longer when the older one has asked for a minute.) What has just moved is all read there once more, to join up what links to what, which takes every answer it gives in a minute: by then that's long over. */
export async function later(d: Device, s: Stack, parts: readonly string[] = PARTS): Promise<void> {
  const db = await s.db('live'), me = await d.page.evaluate(async () => (await hands.data.call('me.get')).account), those = `account = '${me}' AND id IN (${parts.map((p) => `'${p}'`).join()})`; await until('what links to what is joined up', async () => !await db.prepare(`SELECT 1 AS x FROM moves m WHERE account = ?1 AND area = 'diary' AND state = 'moved' AND step IN ('after', 'links') AND NOT EXISTS (SELECT 1 FROM moves o WHERE o.account = ?1 AND o.area = 'diary' AND o.state IN ('moving', 'waiting'))`).bind(me).first(), 300);
  const from = Date.now(); await db.prepare(`UPDATE connections SET last = last - 3600000 WHERE ${those}`).run();
  await until('it’s read again', async () => { await d.page.evaluate(() => hands.data.call('me.get')); return (await db.prepare(`SELECT min(last) AS last FROM connections WHERE ${those}`).first<{ last: number }>())!.last >= from; }, 240).catch(async (e: Error) => { throw new Error(`${e.message}: ${await standing(s)}`); });
}

/* ---- there ---- */
/** What it holds, looked at from behind: nobody's answers in a minute are used up by looking. */
export interface There { records(kind: Kind): Rec[]; actions(): Action[]; rides(): string }
export const pretend = (state: State, who: string): There => { const h: Hands = handsOf(state, who); return { records: (kind) => h.all(kind), actions: () => h.acts(), rides: () => (state.get<Record<string, { level: string }>>(`rules/${who}`))?.moveRide?.level ?? 'do' }; };
/** The real one's own database. */
export function database(folder: string): DatabaseSync {
  for (const f of globSync(`${folder}/gf/v3/d1/**/*.sqlite`)) { const q = new DatabaseSync(f); q.exec('PRAGMA busy_timeout = 8000'); try { q.prepare('SELECT COUNT(*) FROM ifl_records').get(); return q; } catch { q.close(); } } throw new Error(`There’s no diary in ${folder}`);
}
export function real(q: DatabaseSync, user: string): There {
  const rows = (sql: string) => q.prepare(sql).all(user) as Record<string, any>[];
  return {
    records: (kind) => rows('SELECT * FROM ifl_records WHERE user_id = ? AND deleted = 0').filter((r) => r.kind === kind).map((r) => ({ id: r.id, kind, title: r.title, ...JSON.parse(r.payload), version: r.version, deleted: false, createdAt: r.created, updatedAt: r.modified })),
    actions: () => rows('SELECT a.*, r.rule, r.completed AS times FROM ifl_actions a LEFT JOIN ifl_action_repeats r ON r.user_id = a.user_id AND r.action_id = a.id WHERE a.user_id = ? AND a.status <> \'deleted\'').map((a) => ({ id: a.id, title: a.title, notes: a.notes, dueAt: a.due_at, notify: !!a.notify, status: a.status, source: a.source && JSON.parse(a.source), files: JSON.parse(a.files), version: a.version, createdAt: a.created, updatedAt: a.modified, completedAt: a.completed, recurrence: a.rule && JSON.parse(a.rule), repetitions: a.times ?? 0 })),
    rides: () => rows("SELECT level FROM td_rules WHERE user_id = ? AND rule = 'moveRide'")[0]?.level ?? 'do',
  };
}
/** Puts one of the invented diaries in the real one, as somebody's own, in place of what they have. */
export function given(q: DatabaseSync, state: State, who: string, user: string): void {
  q.exec('BEGIN IMMEDIATE'); try { for (const t of ['ifl_records', 'ifl_actions', 'ifl_action_repeats', 'ifl_calendars', 'td_rules']) q.prepare(`DELETE FROM ${t} WHERE user_id = ?`).run(user); for (const r of rowsOf(state, who, user)) q.exec(r); q.exec('COMMIT'); } catch (e) { q.exec('ROLLBACK'); throw e; }
}
/** A sign-in of somebody's there, beside InFlite 2's own: the cookie. (An account InFlite 2 made has no password to sign in with.) */
export async function signedIn(q: DatabaseSync, user: string): Promise<string> {
  const sha = async (s: string) => Buffer.from(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))).toString('hex'), cookie = randomBytes(32).toString('base64url'), t = Date.now(); q.prepare('INSERT INTO pg_sessions (hash, user_id, created_at, seen_at, auth_at, label, site_hash) VALUES (?, ?, ?, ?, ?, ?, ?)').run(await sha(randomBytes(32).toString('hex')), user, t, t, t, 'Practice', await sha(cookie)); return cookie;
}
/** Asked there as its own page asks. It answers one person only so many times in a minute: then it's asked again. */
export const asker = (g: Gen1, user: string, cookie: string) => async (path: string, body?: object, method = body ? 'POST' : 'GET'): Promise<{ s: number; j: any }> => {
  for (;;) { const r = await fetch(`http://127.0.0.1:${g.ports.account}/api/account/today/${path}`, { method, headers: { cookie: `account=${cookie}`, origin: g.hub, ...body ? { 'content-type': 'application/json' } : {}, 'x-inflite': '1', 'x-inflite-owner': user, 'x-forwarded-for': '10.44.0.1', connection: 'close' }, ...body ? { body: JSON.stringify(body) } : {} }), t = await r.text(); if (r.status !== 429) return { s: r.status, j: t.startsWith('{') ? JSON.parse(t) : t }; await wait(5e3); }
};

/* ---- the internet ---- */
/** Answers at the addresses the invented calendars are really at, and says there's nothing at the one that's nobody's. */
export const calendarsAt = (state: State) => (url: URL) => {
  // (a reminder may come due meanwhile. A device whose notices don't arrive isn't one that reminders can be left to)
  if (url.hostname === 'fcm.googleapis.com') return new Said(null, { status: 201 });
  if (url.pathname === '/dns-query') return Said.json({ Status: 0, Answer: url.searchParams.get('type') === 'A' ? [{ name: url.searchParams.get('name'), type: 1, TTL: 60, data: '151.101.0.144' }] : [] });
  const c = handsOf(state, 'maya').calendars().find((x) => x.url === url.href && url.hostname !== 'calendar.google.com'); return c ? new Said(icsOf(c), { headers: { 'content-type': 'text/calendar' } }) : new Said('no', { status: url.hostname === 'calendar.google.com' ? 404 : 503 });
};

/* ---- the same on both sides ---- */
/** What's in Maya's two calendars that came from a file: how many, and what they're called. They become her own here, and are no records of hers there. */
export const IMPORTED = { 'Spring league': 12, 'Club dinner': 1, 'Monday meeting': 40, 'Leaving lunch': 1, 'Pension starts': 1 };
export const imported = async (d: Device) => { const n: Record<string, number> = {}; for (const e of await here(d, 'event')) if (Object.hasOwn(IMPORTED, e.title)) n[e.title] = (n[e.title] ?? 0) + 1; return n; };
const iso = (t: number) => new Date(t).toISOString(), plain = (s: string) => s.replace(/\s+/g, ' ').trim();
/** (nine o'clock and one second is how it has a day with no time) */
const dueThere = (t: number | null) => t === null ? null : t % 6e4 === 1000 ? iso(t).slice(0, 10) : iso(t);
/** Each thing there is here, and says the same. `but`: titles that were changed on one side only. */
export async function same(d: Device, there: There, but: string[] = []): Promise<void> {
  const [people, events, notes, tasks] = await Promise.all([here(d, 'person'), here(d, 'event'), here(d, 'document'), here(d, 'task')]), mine = <T extends Item>(all: T[]) => all.filter((i) => !i.sealed && (i.source === 'inflite' || i.source.startsWith('gen1-')));
  // (only what differs is said: a whole diary is a lot to read)
  const alike = (what: string, h: unknown[][], t: unknown[][]) => { const [a, z] = [h, t].map((all) => all.filter((x) => !but.includes(x[0] as string)).map((x) => JSON.stringify(x))) as [string[], string[]], over = (x: string[], y: string[]) => { const left = [...y]; return x.filter((one) => { const at = left.indexOf(one); if (at < 0) return true; left.splice(at, 1); return false; }).map((l) => l.slice(0, 200)); }; assert.deepEqual({ onlyHere: over(a, z), onlyThere: over(z, a) }, { onlyHere: [], onlyThere: [] }, what); };
  alike('people', mine(people).map((p) => [p.title, p.data.emails[0] ?? '', p.data.phones[0] ?? '']), there.records('people').map((r) => [r.title, r.email, r.phone]));
  alike('events', mine(events).filter((e) => !e.readonly && !Object.hasOwn(IMPORTED, e.title)).map((e) => [e.title, e.starts ?? e.allDay, e.ends ?? null]), there.records('calendar').map((r) => [r.title, r.allDay ? r.startDate : iso(r.start!), r.allDay ? null : iso(r.end!)]));
  alike('notes', mine(notes).map((n) => [n.title, plain(textOf(n.data.body ?? '')), (n.data.checks ?? []).map((c) => [c.text, c.done])]), there.records('notes').map((r) => [r.title, plain(r.text!), r.checklist!.map((c) => [c.text, c.done])]));
  alike('reminders', mine(tasks).map((t) => [t.title, !!t.data.done, t.data.due ?? null, t.data.repeat?.every ?? null]), there.actions().filter((a) => a.title !== 'New reminder').map((a) => [a.title, a.status === 'done', dueThere(a.dueAt), a.recurrence ? { daily: 'day', weekly: 'week', monthly: 'month', yearly: 'year' }[a.recurrence.frequency] : null]));
}
/** Nobody's told twice: what rings here doesn't ring there. And not never: each that was to ring there rings here. */
export async function once(d: Device, there: There, rang: number): Promise<void> {
  await until('nothing rings there', async () => !there.actions().some((a) => a.status === 'open' && a.notify), 240); assert.equal((await here(d, 'task')).filter((t) => t.data.alert && !t.data.done).length, rang, 'each of them rings here');
}
