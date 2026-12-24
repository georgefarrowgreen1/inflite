// The older Fitness, asked as this person, and only ever read, but for the one setting that has two of the same rule running
// (fit-switch.ts), and rides put in its own list that were waiting there for its page to do it (fit-wait.ts). Whatever's wrong there is said as what it is, so that a bad hour of its is never taken for a ride that's lost.
import { Refused } from '@inflite/contract';
import { gen1Fetch, type Context, type Gen1Host } from '@inflite/server';
import type { Env } from '../env.ts';
import { zoneOr } from '../views/when.ts';

export type C = Context<'carry.run', Env>;
/** An activity's row there. `size` is its file's, as it's kept, which is what's given out. */
export interface Act { id: string; start: number; sport: string; indoor?: boolean; name?: string | null; device?: string | null; file?: string | null; type: 'fit' | 'gpx' | 'tcx' | null; size: number; sum: Record<string, unknown> | null; gz?: boolean }
export interface OldNight { day: string; hrv?: number; hrv_lo?: number; hrv_hi?: number; rhr?: number; sleep?: number; score?: number }
export interface OldTime { day: string; start: number; stop: number; source?: string }
export interface OldOffer { id: string; start: number; stop: number; sport?: string; name?: string; who?: string; role?: string; state?: string }
export interface OldStep { kind: string; secs?: number; metres?: number; from?: number; to?: number; cad?: [number, number]; name?: string; note?: string; repeat?: number; steps?: OldStep[] }
export interface OldWorkout { id: string; sport?: string; kind?: string; name?: string; about?: string; steps?: OldStep[] }
/** Everything someone has set there, days as the midnight of a phone (`oldDay` in @inflite/fit). */
export interface OldState {
  profile?: Partial<Record<'ftp' | 'weight' | 'heightCm' | 'lthr' | 'maxHr' | 'restHr' | 'runPace' | 'css', number>> & { set?: string[]; ftpLog?: [number, number, 0 | 1][] };
  plan?: { id: string; start: number } | null; rhythm?: { days: number[]; run?: boolean; swim?: boolean; lean?: string; mode?: string; objective?: string; level?: string; start?: number; at?: number; event?: { date: number; kind: string; name?: string } } | null;
  swaps?: Record<string, string | null>; feel?: Record<string, { sleep?: number; legs?: number; mood?: number }>; workouts?: OldWorkout[];
  prefs?: { units?: 'metric' | 'imperial'; examples?: boolean; ask?: boolean; nights?: 'apple' | 'garmin'; maps?: string; goal?: { kind: 'ftp' | 'wkg'; value: number; by?: number } };
}
export interface Me { signedIn: boolean; id: string; ver: number; data: OldState | null; acts: Act[]; more?: boolean; ids?: string[]; at: number; garmin?: { on?: boolean; well?: OldNight[]; waiting?: Waits[] } | null; health?: { on?: boolean; well?: OldNight[] } | null; strava?: { on?: boolean; waiting?: Waits[] } | null; offers?: OldOffer[]; offersToday?: boolean; times?: OldTime[] }
/** One a service has given it, whose file nobody has read yet: `id` is the service's own number. (Garmin's says nothing of what it was) */
export interface Waits { id: string; start: number | null; name?: string | null; sport?: string; indoor?: boolean; device?: string | null }
export interface OldReview { workoutId: string | null; effort: number | null; notes: string }
export interface Asked1 { id: string; day: string; workout: OldWorkout; feedback: { completion: 'completed' | 'reduced' | 'skipped'; reason?: string; effort?: number; activityId?: string } | null; created?: number }

const WAIT = 20e3, LONG = 60e3;
async function ask(c: C, host: Gen1Host, path: string, init: RequestInit = {}, wait = WAIT): Promise<Response> {
  const me = c.actor.gen1; if (!me) throw new Refused('source_signed_out');
  // (with whose it's meant to be on every call, whatever it's for: it refuses when the sign-in turns out to be somebody else's)
  const r = await gen1Fetch(c.env, c.actor, host, path, { ...init, headers: { ...init.headers as Record<string, string> | undefined, 'x-inflite-route-owner': me.id } }, wait); if (r.ok) return r;
  const said = await r.json().catch(() => null) as { error?: string } | null; if (r.status === 401) throw new Refused('source_signed_out'); if (r.status === 404 && said?.error) throw new Refused('not_found'); if (r.status === 409) throw new Refused('changed_elsewhere', said?.error); if (r.status === 429) throw new Refused('slow_down', said?.error, { retry: 60 });
  if (r.status === 403 && said?.error) throw new Refused('cannot', said.error); throw new Refused('source_down');
}
async function asked<T>(c: C, host: Gen1Host, path: string, init?: RequestInit): Promise<T> {
  const r = await ask(c, host, path, init); let b: unknown; try { b = await r.json(); } catch { throw new Refused('source_down'); } if (!b || typeof b !== 'object') throw new Refused('source_down'); return b as T;
}
const isAct = (a: Act) => !!a && typeof a.id === 'string' && /^[\w-]{1,40}$/.test(a.id) && Number.isFinite(a.start) && Number.isFinite(a.size), listed = (all: unknown): Act[] => { if (!Array.isArray(all) || !all.every(isAct)) throw new Refused('source_down'); return all as Act[]; };
/** Everything it says of them, with their newest activities; or, `since` then, only those that have changed, and the ids of them all. Refuses an answer that's about somebody else. */
export async function meThere(c: C, since?: number): Promise<Me> {
  const me = await asked<Me>(c, 'fitness', `/api/fitness/me?today=1&tz=${encodeURIComponent(zoneOr(c.actor.zone))}${since ? `&since=${Math.floor(since)}` : ''}`); if (!me.signedIn) throw new Refused('source_signed_out');
  if (me.id !== c.actor.gen1!.id) throw new Refused('cannot', 'The older InFlite answered as somebody else. Nothing has been brought. Sign in to it again as yourself.'); listed(me.acts); if (!Number.isFinite(me.at) || since && !Array.isArray(me.ids)) throw new Refused('source_down'); return me;
}
/** Those before one there, a page at a time. */
export async function olderThere(c: C, from: { start: number; id: string }): Promise<{ acts: Act[]; more: boolean }> { const r = await asked<{ acts: Act[]; more?: boolean }>(c, 'fitness', `/api/fitness/me/older?start=${from.start}&id=${encodeURIComponent(from.id)}`); return { acts: listed(r.acts), more: !!r.more }; }
/** A file, as it's kept there. */
export async function fileThere(c: C, id: string): Promise<Uint8Array> { const r = await ask(c, 'fitness', `/api/fitness/acts/${encodeURIComponent(id)}`, {}, LONG); try { return new Uint8Array(await r.arrayBuffer()); } catch { throw new Refused('source_down'); } }
/** The file of one that's waiting there: a zip from Garmin, and Strava's packed. */
export async function waitingThere(c: C, by: 'garmin' | 'strava', id: string): Promise<Uint8Array> { const r = await ask(c, 'fitness', `/api/fitness/${by}/new/${encodeURIComponent(id)}`, {}, LONG); try { return new Uint8Array(await r.arrayBuffer()); } catch { throw new Refused('source_down'); } }
/** Puts one that was waiting in its own list, with its file, as its page would. (Its size has to be said, so it's made whole first) */
export async function handThere(c: C, act: Omit<Act, 'size'> & { sum: object }, file: Uint8Array): Promise<void> {
  const f = new FormData(); f.set('meta', JSON.stringify(act)); f.set('file', new Blob([file as Uint8Array<ArrayBuffer>]), act.file ?? 'file'); const whole = new Response(f), body = new Uint8Array(await whole.arrayBuffer()); await ask(c, 'fitness', '/api/fitness/acts', { method: 'POST', body, headers: { 'content-type': whole.headers.get('content-type')!, 'content-length': String(body.length) } }, LONG);
}
/** What they said of one, or null. */
export async function reviewThere(c: C, id: string): Promise<OldReview | null> { try { return (await asked<{ review: OldReview | null }>(c, 'fitness', `/api/fitness/acts/${encodeURIComponent(id)}/review`)).review ?? null; } catch (e) { if (e instanceof Refused && e.code === 'not_found') return null; throw e; } }
/** Whether anything brings their rides or nights there. In `Me`, one that couldn't be read is said as not connected; asked by itself, it says so. */
export const joinedThere = async (c: C): Promise<boolean> => (await Promise.all(['garmin', 'health', 'strava'].map((id) => asked<{ on?: boolean }>(c, 'fitness', `/api/fitness/${id}`)))).some((x) => { if (typeof x.on !== 'boolean') throw new Refused('source_down'); return x.on; });
export const askedThere = async (c: C): Promise<Asked1[]> => { const r = await asked<{ records?: Asked1[] }>(c, 'fitness', '/api/fitness/rhythm2'); if (!Array.isArray(r.records)) throw new Refused('source_down'); return r.records; };
const post = <T>(c: C, path: string, body: object) => asked<T>(c, 'fitness', path, { method: 'POST', body: JSON.stringify(body) });

export interface Trial { key: [string, ...(string | number)[]]; revision: number; deleted?: boolean }
/** Races paced there. Nobody but whoever runs InFlite has any, and everyone else is told so. */
export async function trialsThere(c: C): Promise<Trial[]> { try { const r = await post<{ entries?: Trial[] }>(c, '/api/fitness/time-trial/library', { op: 'list' }); if (!Array.isArray(r.entries)) throw new Refused('source_down'); return r.entries.filter((e) => !e.deleted); } catch (e) { if (e instanceof Refused && e.code === 'cannot') return []; throw e; } }
export const trialThere = async (c: C, key: Trial['key']): Promise<unknown> => (await post<{ value: unknown }>(c, '/api/fitness/time-trial/library', { op: 'read', key })).value;

export interface OldOuting { id: string; title: string; place?: string | null; start: number; end: number; sport?: string; clubName?: string | null; distance?: number | null; ascent?: number | null; description?: string | null; mine?: boolean | number; joined?: boolean | number; inCalendar?: boolean | number }
/** (it asks whose it's meant to be in what it's sent, too) */
const social = <T>(c: C, body: object) => post<T>(c, '/api/fitness/social', { ...body, owner: c.actor.gen1?.id });
/** Outings and clubs. `me` is null for someone who never joined in. */
export const socialThere = (c: C) => social<{ me: unknown; clubs?: { id: string; name: string; mine?: boolean | number; joined?: boolean | number }[]; events?: OldOuting[] }>(c, { op: 'read' });
export const savedThere = async (c: C): Promise<number> => { const r = await social<{ posts?: unknown[]; events?: unknown[] }>(c, { op: 'saved' }); return (r.posts?.length ?? 0) + (r.events?.length ?? 0); };
/** The way an outing goes, each point [lon, lat], or null when there's none to be had. */
export async function trackThere(c: C, id: string): Promise<[number, number][] | null> { try { const { coords } = await social<{ coords?: [number, number][] }>(c, { op: 'track', id }); return Array.isArray(coords) && coords.length > 1 ? coords : null; } catch (e) { if (e instanceof Refused && ['not_found', 'cannot'].includes(e.code)) return null; throw e; } }

export type Level = 'do' | 'suggest' | 'quiet';
const RULE = '/api/account/today/rules', levelOf = (v: unknown): Level | null => v === 'do' || v === 'suggest' || v === 'quiet' ? v : null;
/** How much its own "add your usual ride" does by itself. */
export async function usualThere(c: C): Promise<Level> { const r = await asked<{ rules?: { rule: string; level: string }[] }>(c, 'account', RULE), l = levelOf(r.rules?.find((x) => x.rule === 'addRide')?.level); if (!l) throw new Refused('source_down'); return l; }
/** Sets it, and takes its word for nothing: it's read again. */
export async function setUsualThere(c: C, level: Level): Promise<void> { await asked(c, 'account', RULE, { method: 'PUT', body: JSON.stringify({ rule: 'addRide', level }) }); if (await usualThere(c) !== level) throw new Refused('source_down'); }
