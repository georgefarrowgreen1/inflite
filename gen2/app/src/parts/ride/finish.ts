// What a finished ride is before it's saved: its name, what it came to, what was lost of it; and handing it to ../rides.ts, which is the one
// way any ride gets to InFlite. Nothing of it is let go of here: saveRide does that, in the same write as the file goes in.
import { CallFailed, failed, type Answer, type Call } from '@inflite/client';
import type { SaveRide } from '../rides.ts';
import type { Ride } from './db.ts';
import type { Machine } from './machine.ts';

const NAMES = { ride: 'ride', run: 'run', walk: 'walk' } as Record<string, string>;
/** "Tuesday evening ride", where they are. (What a machine calls one is known for that in packages/fit, so others are never told when it was.) */
export function rideName(sport: string, started: number, zone: string): string {
  const of = (o: Intl.DateTimeFormatOptions) => { try { return new Intl.DateTimeFormat('en-GB', { ...o, timeZone: zone }).format(started); } catch { return new Intl.DateTimeFormat('en-GB', { ...o, timeZone: 'Europe/London' }).format(started); } }, h = Number(of({ hour: '2-digit', hourCycle: 'h23' }));
  return `${of({ weekday: 'long' })} ${h < 12 ? 'morning' : h < 17 ? 'afternoon' : h < 21 ? 'evening' : 'night'} ${NAMES[sport] ?? 'ride'}`;
}
/** One that's over, for the screen after it. `of`: all it came to. `short`: under a minute, or nothing but time in it. `lost`: how often the signal went, and metres across. */
export interface Review { ride: Ride; of: Machine; short: boolean; lost: { times: number; metres: number } }
export const reviewOf = (ride: Ride, of: Machine): Review => ({ ride, of, short: of.now().ms < 60e3 || !of.metres && !of.sensed, lost: { times: of.lost.length, metres: of.lost.reduce((n, l) => n + l.metres, 0) } });

/** What they said of it afterwards. `join`: straight lines where there was no signal. `session`: null when it wasn't the one that was planned. */
export interface Said { name?: string; effort?: number; notes?: string; gear?: string; session?: string | null; join?: boolean }
const km = (m: number) => `${(m / 1000).toFixed(1).replace(/\.0$/, '')} km`;
/** All that goes with it. The file says what the sensors did and InFlite works the rest out from that, so a distance that's partly guessed is said in words. */
export function toSave({ ride, of }: Pick<Review, 'ride' | 'of'>, said: Said): SaveRide {
  const name = said.name?.trim() || ride.name; let made; try { made = of.file(name); } catch { throw new CallFailed('cannot', 'There’s less than a second of it, so there’s nothing to save. Throw it away.'); }
  const lines = said.join ? of.lost.reduce((n, l) => n + l.metres, 0) : 0, notes = [said.notes ?? ride.note, lines ? `About ${km(lines)} of the distance is a straight line, where there was no signal.` : ''].map((x) => x?.trim()).filter(Boolean).join('\n\n'), session = said.session === undefined ? ride.session : said.session ?? undefined;
  return Object.fromEntries(Object.entries({ by: 'recorder', start: ride.started, name, sport: ride.sport, indoor: ride.indoor, ...made, session, gear: said.gear ?? ride.gear, route: ride.route, effort: said.effort ?? ride.effort, notes: notes || undefined, account: ride.account }).filter(([, v]) => v !== undefined)) as unknown as SaveRide;
}
/** Straight to InFlite, for a device with no room to keep the file while it waits. True once InFlite has shown that it has these very bytes. Sent again, or saved later when it's longer, it's the same ride. */
export async function sendNow(call: Call, id: string, r: SaveRide): Promise<boolean> {
  const query: Record<string, string | undefined> = { name: `${r.name.slice(0, 200)}.fit`, id, title: r.name.slice(0, 200), sport: r.sport, indoor: r.indoor ? '1' : '0', gear: r.gear, session: r.session, route: r.route, by: r.by }, sha256 = [...new Uint8Array(await crypto.subtle.digest('SHA-256', r.file))].map((x) => x.toString(16).padStart(2, '0')).join('');
  // (a bike, a session or a route that's gone since doesn't keep it out, as in ../rides.ts)
  const add = async (): Promise<Answer<'fitness.add'>> => { try { return await call('fitness.add', { query: Object.fromEntries(Object.entries(query).filter(([, v]) => v !== undefined)) as never, body: r.file }); } catch (e) { const { code, field } = failed(e), had = ['gear', 'session', 'route'].filter((k) => query[k] !== undefined && (!field || field === k)); if (!['not_found', 'bad_request'].includes(code) || !had.length) throw e; for (const k of had) query[k] = undefined; return add(); } };
  const { kept, added = [], already = [] } = await add(); if (kept?.size !== r.file.byteLength || kept.sha256 !== sha256) return false;
  if (r.effort !== undefined || r.notes) for (let i = 0; ; i++) try { const a = await call('fitness.activity', { params: { id: added[0] ?? already[0] ?? id } }); await call('fitness.change', { params: { id: a.id }, body: { version: a.version, effort: r.effort ?? a.effort, notes: a.notes?.includes(r.notes ?? '') ? a.notes : [r.notes, a.notes].filter(Boolean).join('\n\n').slice(0, 5000) } }); break; } catch (e) { if (i > 2 || failed(e).code !== 'changed_elsewhere') throw e; }
  return true;
}
