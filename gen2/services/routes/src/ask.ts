// The only thing that calls the router. Each call is a calculation on one of two machines that everyone shares, so it's calls that are counted, not questions.
import { Refused } from '@inflite/contract';
import type { Env, Limiter } from './env.ts';
import { isPoint, type LonLat } from './lonlat.ts';
import type { Feature, Riding } from './roads.ts';
import type { Search } from './turn.ts';

/** Someone's search, and when it has to have ended. */
export interface Asker { env: Env; search: Search; end: number }
/** Why there's no way. `road`: no road there, or none that joins up. `busy`: it's starting, or both machines are at work. `late`: it took too long. `gone`: it isn't answering as it should. */
export type No = 'road' | 'outside' | 'refused' | 'busy' | 'late' | 'gone';
/** `index`: which of the points sent is wrong, if it's known. `ms`: how long the router took. */
export type Answer = { no?: undefined; coords: LonLat[]; feature: Feature; ms: number } | { no: No; index?: number };
export const drew = (a: Answer): a is Extract<Answer, { no?: undefined }> => a.no === undefined;

const AT = 'https://routing.internal/', FORM = { 'content-type': 'application/x-www-form-urlencoded', accept: 'application/geo+json, application/json' }, MOST = 3 * 1024 * 1024;
/** A machine that's busy says so at once. One that took this long was working on it, and would take as long again. */
const WORKED = 15e3, /** how long to leave it when it's busy */ LEAVE = [750, 1500];
export const NOWHERE = 'Routes can’t be planned here yet.';

/** The router's own names for what's asked for. */
export const profileOf = ({ by, rough }: Riding) => by === 'gravel' || by === 'mtb' ? by : `road${by === 'quiet' ? '-quiet' : ''}${rough ? '' : '-paved'}`;
/** In words, for whoever asked. */
export function failed(no: No): Refused {
  return no === 'busy' ? new Refused('source_down', 'The route planner is starting up. Trying again.', { retry: 10 })
    : no === 'late' ? new Refused('source_down', 'That took too long to work out. Try a shorter ride, or again in a minute.', { retry: 30 })
    : no === 'refused' ? new Refused('cannot', 'A route can’t be planned from there. Move a point and try again.', { field: 'points' }) : new Refused('source_down', 'The route planner isn’t answering. Try again in a minute.', { retry: 30 });
}

async function counted({ env, search }: Asker): Promise<void> {
  // (a count that can't be kept is no reason to turn anyone away)
  const may = async (l: Limiter | undefined, key: string) => { try { return !l || (await l.limit({ key })).success; } catch { return true; } };
  if (!await may(env.MINE, search.account)) throw new Refused('slow_down', 'That’s a lot of searches. Try again in a minute.', { retry: 60 });
  if (!await may(env.CALLS, 'all')) throw new Refused('slow_down', 'A lot of people are planning routes just now. Try again in a minute.', { retry: 60 });
}
/** `task`, or a refusal once it's had `ms`. A service that's bound may not stop when it's told to, so this doesn't wait to see. */
async function within<T>(ms: number, task: (signal: AbortSignal) => Promise<T>): Promise<T> {
  const stop = new AbortController(); let timer: ReturnType<typeof setTimeout> | undefined; const late = new Promise<never>((_, no) => { timer = setTimeout(() => { no(new Error('late')); stop.abort(); }, ms); });
  try { return await Promise.race([task(stop.signal), late]); } finally { clearTimeout(timer); }
}
/** What it said, or null when that's more than `most`, or isn't JSON. */
async function read(r: Response, most: number, signal: AbortSignal): Promise<unknown> {
  const size = r.headers.get('content-length'); if (size !== null && !(Number(size) <= most)) { r.body?.cancel().catch(() => {}); return null; } if (!r.body) return null;
  const from = r.body.getReader(), stop = () => { from.cancel().catch(() => {}); }, text = new TextDecoder(); let got = 0, all = ''; signal.addEventListener('abort', stop, { once: true });
  try { for (;;) { const { done, value } = await from.read(); if (done) break; if ((got += value.byteLength) > most) { stop(); return null; } all += text.decode(value, { stream: true }); } return JSON.parse(all + text.decode()) as unknown; } catch { return null; } finally { signal.removeEventListener('abort', stop); }
}
const post = (env: Env, path: string, form: Record<string, string>, signal: AbortSignal) => env.ROUTER!.fetch(new Request(AT + path, { method: 'POST', headers: FORM, body: new URLSearchParams(form).toString(), redirect: 'manual', signal }));

/** One calculation. `pins`: it has to go to each point, where a loop's are only for its shape. `most`: how long to give it, in ms. */
export async function ask(a: Asker, points: LonLat[], profile: string, { pins = false, most = Infinity } = {}): Promise<Answer> {
  if (!a.env.ROUTER) throw new Refused('source_down', NOWHERE);
  await a.search.place(a.end); await counted(a); a.search.check(); const at = Date.now(), ms = Math.min(most, a.end - at); if (ms <= 0) return { no: 'late' };
  const call = within(ms, async (signal): Promise<Answer> => {
    const r = await post(a.env, 'route', { ...(pins ? { mode: 'pins' } : {}), profile, lonlats: points.map((p) => `${p[0]},${p[1]}`).join('|') }, signal);
    if (!r.ok && r.status !== 422) { r.body?.cancel().catch(() => {}); return { no: r.status === 503 || r.status === 429 ? Date.now() - at < WORKED ? 'busy' : 'late' : r.status === 400 ? 'refused' : 'gone' }; }
    const got = await read(r, r.ok ? MOST : 2048, signal) as { error?: string; pointIndex?: unknown; features?: Feature[] } | null;
    if (r.status === 422) { const i = got?.pointIndex; return { no: got?.error === 'outside_coverage' ? 'outside' : got?.error === 'no_route' ? 'road' : 'gone', ...(typeof i === 'number' && Number.isInteger(i) && i >= 0 && i < points.length ? { index: i } : {}) }; }
    const feature = Array.isArray(got?.features) ? got.features.find((f) => f?.geometry?.type === 'LineString') : undefined, coords = feature?.geometry?.coordinates;
    return feature && Array.isArray(coords) && coords.length >= 2 && coords.every(isPoint) ? { coords, feature, ms: Date.now() - at } : { no: 'gone' };
  }).catch((e: Error): Answer => ({ no: e.message === 'late' ? 'late' : 'gone' }));
  return a.search.hold(call);
}
/** The same, asked again twice when it's only busy. Each time is counted. */
export async function askAgain(a: Asker, points: LonLat[], profile: string, pins: boolean): Promise<Answer> {
  for (const ms of LEAVE) { const got = await ask(a, points, profile, { pins }); if (got.no !== 'busy' || Date.now() + ms >= a.end) return got; await a.search.wait(ms); } return ask(a, points, profile, { pins });
}
/** Lanes, gravel or trails near the start that a loop could go along. It's a list the router keeps, so it takes no machine; and a loop does without when it's not there. */
export async function lanesNear(a: Asker, start: LonLat, metres: number, surface: string): Promise<unknown[]> {
  await counted(a); a.search.check();
  const got = await within(1500, async (signal) => { const r = await post(a.env, 'corridors', { start: start.join(','), metres: String(metres), surface }, signal); if (r.ok) return read(r, 16384, signal); r.body?.cancel().catch(() => {}); return null; }).catch(() => null) as { corridors?: unknown } | null;
  return Array.isArray(got?.corridors) ? got.corridors : [];
}
