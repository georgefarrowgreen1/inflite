// The status page in every state it can be in, as rows in its own tables. Nothing here is anyone's.
import type { StatusPart } from '@inflite/contract';
import { DAY, HOUR, MIN } from '../src/env.ts';
import { dayOf, lastDays } from '../src/days.ts';
import { shown } from '../src/list.ts';
import { STATES } from '../src/save.ts';

export const put = (db: D1Database, table: string, ...rows: object[]) => db.batch(rows.map((r) => db.prepare(`INSERT INTO ${table} (${Object.keys(r).join(', ')}) VALUES (${Object.keys(r).map((_, i) => `?${i + 1}`).join(', ')})`).bind(...Object.values(r))));
export type Scene = 'first' | 'fine' | 'trouble' | 'three' | 'spotted' | 'slow' | 'relies' | 'works' | 'stale' | 'some' | 'new';
type State = typeof STATES[number];
/** How each part was last seen, a minute ago unless it says. */
export const looked = (db: D1Database, at: number, of: Partial<Record<StatusPart, State>> = {}, rest: State = 'fine') => put(db, 'parts', ...shown.map((p) => ({ part: p.id, state: STATES.indexOf(of[p.id] ?? rest), ms: 240, why: of[p.id] ? 'a word for the log' : null, at, bad: of[p.id] ? 1 : 0, good: 1 })));
/** Ninety days of looks counted, with a bad day or two; or as many as there have been, and all well. */
export async function days(db: D1Database, now: number, n = 90): Promise<void> {
  const all = lastDays(now, n), rows = shown.flatMap((p) => all.map((day, i) => ({ part: p.id, day, n: i === n - 1 ? 170 : 288, ...(n < 90 ? { slow: 0, down: 0 } : { slow: p.id === 'chat' && i === n - 9 ? 14 : 0, down: p.id === 'chat' && i === n - 24 ? 9 : p.id === 'chat' && i === n - 2 ? 5 : p.id === 'x-strava' && (i === n - 12 || i === n - 40) ? 7 : p.id === 'signin' && i === n - 55 ? 1 : 0 }) })));
  for (let i = 0; i < rows.length; i += 200) await put(db, 'days', ...rows.slice(i, i + 200));
}
/** Two days of looks, every five minutes, quicker at night and slow for a while this morning; and not answering for twenty minutes yesterday. */
export async function checks(db: D1Database, now: number, part: StatusPart = 'chat'): Promise<void> {
  const rows = []; for (let at = now - 2 * DAY + MIN, i = 0; at < now; at += 5 * MIN, i++) { const ago = now - at, slow = ago < 5 * HOUR && ago > 4.4 * HOUR, down = ago < 23 * HOUR && ago > 22.6 * HOUR; rows.push({ part, at, state: down ? 2 : slow ? 1 : 0, ms: down ? null : slow ? 2100 + (i % 5) * 160 : 180 + ((i * 37) % 90) + Math.round(80 * Math.sin(i / 40)), counted: 1 }); } await put(db, 'checks', ...rows);
}
export interface Said { at: number; kind: string; words: string; own?: 1 }
export async function incident(db: D1Database, x: { id: string; title: string; parts: StatusPart[]; started: number; ended?: number; real?: 0; kind?: 'auto' | 'hand' }, ...said: Said[]): Promise<void> { await put(db, 'incidents', { kind: 'auto', ...x, parts: JSON.stringify(x.parts) }); await put(db, 'updates', ...said.map((u) => ({ incident: x.id, ...u }))); }
/** What's gone wrong before: one of several updates, one that wasn't real, and one from last month. */
async function before(db: D1Database, now: number) {
  const a = now - 23 * DAY - 2 * HOUR, b = now - 11 * DAY, c = now - 40 * DAY;
  await incident(db, { id: 'i_chat', title: 'Chat isn’t working', parts: ['chat', 'live'], started: a, ended: a + 45 * MIN }, { at: a, kind: 'spotted', words: 'Chat stopped answering. We’re looking into it.' }, { at: a + 12 * MIN, kind: 'found', words: 'The server that passes messages on had run out of room. We’re making more.', own: 1 }, { at: a + 30 * MIN, kind: 'watching', words: 'Messages are going through again. We’ll watch it for a while.', own: 1 }, { at: a + 45 * MIN, kind: 'over', words: 'It’s back, after 45 minutes. Nothing that was sent is lost.' });
  await incident(db, { id: 'i_strava', title: 'Strava isn’t answering', parts: ['x-strava'], started: b, ended: b + 35 * MIN }, { at: b, kind: 'spotted', words: 'Strava stopped answering. Rides will come across once it does.' }, { at: b + 35 * MIN, kind: 'over', words: 'It’s back, after 35 minutes.' }); await incident(db, { id: 'i_strava0', title: 'Strava isn’t answering', parts: ['x-strava'], started: c, ended: c + 35 * MIN }, { at: c, kind: 'spotted', words: 'Strava stopped answering.' }, { at: c + 35 * MIN, kind: 'over', words: 'It’s back, after 35 minutes.' });
  await incident(db, { id: 'i_out', title: 'Mail isn’t working', parts: ['mail'], started: now - 5 * DAY, ended: now - 5 * DAY + 14 * MIN, real: 0 }, { at: now - 5 * DAY, kind: 'spotted', words: 'Mail stopped answering.' }); await put(db, 'counted', { incident: 'i_out', part: 'mail', day: dayOf(now - 5 * DAY), down: 3 });
}
export async function scene(db: D1Database, now: number, which: Scene): Promise<void> {
  if (which === 'first') return; const at = now - MIN - 5e3; if (which === 'new') { await looked(db, at); await days(db, now, 9); return; }
  await days(db, now); await before(db, now); await checks(db, now); await put(db, 'versions', { version: '2.2.1', at: now - DAY - 3 * HOUR });
  const open = (id: string, part: StatusPart, title: string, ago: number, more: Said[] = []) => incident(db, { id, title, parts: [part], started: now - ago }, { at: now - ago, kind: 'spotted', words: `${title.replace(/ is.*/, '')} stopped answering. We’re looking into it.` }, ...more);
  switch (which) {
    case 'fine': await looked(db, at); break; case 'stale': await looked(db, now - 65 * MIN); break; case 'some': await looked(db, at, { chat: 'unknown' }); break; case 'slow': await looked(db, at, { live: 'slow' }); break; case 'spotted': await looked(db, at, { chat: 'down' }); break;
    case 'trouble': await looked(db, at, { chat: 'down' }); await open('i_now', 'chat', 'Chat isn’t working', 8 * MIN, [{ at: now - 3 * MIN, kind: 'looking', words: 'Messages you send are kept on your device, and go once it’s back. Everything else is working.', own: 1 }]); await put(db, 'works', { id: 'w_1', title: 'Moving where files are kept', words: 'Files can be read, and not added to.', parts: '["day"]', starts: now + 8 * HOUR, ends: now + 8.5 * HOUR }); break;
    case 'three': await looked(db, at, { chat: 'down', mail: 'down', signin: 'down' }); await open('i_1', 'chat', 'Chat isn’t working', 20 * MIN); await open('i_2', 'mail', 'Mail isn’t working', 15 * MIN); await open('i_3', 'signin', 'Signing in isn’t working', 9 * MIN); break;
    case 'relies': await looked(db, at, { 'x-strava': 'down' }); await open('i_s', 'x-strava', 'Strava isn’t answering', 30 * MIN); break;
    case 'works': await looked(db, at, { day: 'down' }); await put(db, 'works', { id: 'w_1', title: 'Moving where files are kept', words: 'Files can be read, and not added to.', parts: '["day"]', starts: now - 10 * MIN, ends: now + 20 * MIN }); break;
  }
}
/** Who's asked to be told: two of everything, one of Chat alone and not of planned work; and a browser of the owner's. */
export const asked = (db: D1Database, now: number) => put(db, 'subs', ...[['[]', 1, 0], ['[]', 1, 0], ['["chat"]', 0, 0], ['[]', 1, 1]].map(([parts, works, own], i) => ({ hash: `h${i}`, sub: 'x', parts, works, own, made: now })));
