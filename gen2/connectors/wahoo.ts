// Wahoo: workouts from its computers and trainers, newest first, a page at a time (Cloud API v1), and the file behind each. It rings when
// there's a new one. And a workout or a route from here put straight on someone's computer, the next time it's on their Wi-Fi.
// Its limits are shared by everyone who uses InFlite, and are small until Wahoo has looked InFlite over (25 asks in five minutes, 100 an
// hour and 250 a day; then 200, 1,000 and 5,000). So fetching recordings stops while there's still room for what's new and what's sent.
import { Refused, SignedOut, TryLater, connector, oauth, type Api, type Found, type Given } from '@inflite/contract';
import { json } from './lib/json.ts';
import { done, fileOf, given, type Sport } from './lib/rides.ts';
import { differing, type Marks } from './lib/since.ts';
import { clip, cursorOf, each, textOf } from './lib/text.ts';
import { DAY, dayOf } from './lib/time.ts';
import { FAMILY, followed, minutesFor, planOf } from './lib/wahoo-plan.ts';

/** (its figures come as text) */
interface Summary { duration_active_accum?: string | null; duration_total_accum?: string | null; distance_accum?: string | null; ascent_accum?: string | null; power_avg?: string | null; heart_rate_avg?: string | null; power_bike_tss_last?: string | null; power_bike_np_last?: string | null; cadence_avg?: string | null; calories_accum?: string | null; file?: { url?: string | null } | null }
interface Workout { id: number; name?: string | null; starts: string; minutes?: number | null; workout_type_id?: number; workout_token?: string | null; workout_summary?: Summary | null }
interface Cursor { page?: number; marks?: Marks }
const API = 'https://api.wahooligan.com/v1', PAGE = 60, KINDS: [Sport, number[]][] = [['ride', [0, 11, 12, 13, 14, 15, 16, 21, 49, 61, 64, 68, 70]], ['run', [1, 3, 4, 5, 19, 67, 71]], ['walk', [6, 7, 8, 9]], ['swim', [25, 26]], ['strength', [42]], ['row', [39]]], INDOOR = [5, 12, 19, 21, 25, 49, 61, 68, 71];
/** (it says how many there are, and how many it gives at once, which may be fewer than were asked for) */
async function page(api: Api, n: number): Promise<{ all: Workout[]; more: boolean }> { const { body: b } = await json<{ workouts?: Workout[]; total?: number; per_page?: number }>(api, `${API}/workouts?page=${n}&per_page=${PAGE}`), all = b.workouts ?? []; const size = b.per_page || PAGE; return { all, more: all.length > 0 && (typeof b.total === 'number' ? n * size < b.total : all.length >= size) }; }
/** Until when a connection that's been lent fetches no more recordings, by what Wahoo last said is left for everyone. */
const rests = new WeakMap<Api, number>();
function heed(api: Api, r: Response): Response {
  // (three of each, for the day, the hour and five minutes, in the same order as one another)
  const said = (k: string) => (r.headers.get(`x-ratelimit-${k}`) ?? '').split(',').map((x) => x.trim() ? Number(x) : NaN), most = said('limit'), left = said('remaining'), again = said('reset');
  for (const [i, n] of left.entries()) if (n < most[i]! * .4 && again[i]! >= 0) rests.set(api, Math.max(rests.get(api) ?? 0, +api.now + Math.min(again[i]! * 1000, DAY)));
  return r;
}
async function found(api: Api, all: Workout[]): Promise<Found[]> {
  // (one still to come is a plan of its own, and a list may leave out the figures. One with none is a plan nobody did, unless it's only just been done)
  const past = all.filter((w) => Date.parse(w.starts) <= +api.now), whole = await each(past, 3, async (w) => w.workout_summary || w.workout_summary === null && Date.parse(w.starts) < +api.now - 2 * DAY ? w : { ...w, ...(await json<Workout>(api, `${API}/workouts/${w.id}`, { take: [404] })).body });
  return whole.flatMap((w) => { const s = w.workout_summary; if (!s) return []; const kind = w.workout_type_id ?? -1; return done({ ref: String(w.id), title: w.name ?? undefined, sport: KINDS.find(([, ids]) => ids.includes(kind))?.[0] ?? 'other', start: Date.parse(w.starts), seconds: s.duration_active_accum ?? (w.minutes ? w.minutes * 60 : undefined), metres: s.distance_accum, climb: s.ascent_accum, watts: s.power_avg, heart: s.heart_rate_avg, load: s.power_bike_tss_last, indoor: INDOOR.includes(kind),
    detail: { seconds: s.duration_total_accum, moving: s.duration_active_accum, np: s.power_bike_np_last, tss: s.power_bike_tss_last, cadence: s.cadence_avg, kcal: s.calories_accum } }); });
}

/* ---- putting something on their computer ---- */
/** Asks it to keep something. What it won't have is said in its own words, and leave it hasn't been given isn't being signed out. */
async function put<T>(api: Api, method: 'GET' | 'POST' | 'PUT', path: string, form?: Record<string, string | number | undefined>): Promise<T> {
  const body = form && new URLSearchParams(Object.entries(form).flatMap(([k, v]) => v === undefined ? [] : [[k, String(v)]])).toString(), r = await api.fetch(`${API}${path}`, { method, headers: { accept: 'application/json', ...(body === undefined ? {} : { 'content-type': 'application/x-www-form-urlencoded' }) }, ...(body === undefined ? {} : { body }) });
  if (r.status === 401) throw new SignedOut(); const text = await r.text(); let b: unknown; try { b = JSON.parse(text); } catch { /* not one */ }
  if (r.ok && b && typeof b === 'object') return b as T; if (r.ok || r.status >= 500 || r.status === 408) throw new TryLater(300, `it answered ${r.status}`);
  if (r.status === 403) throw new Refused('not_allowed', 'Wahoo hasn’t said InFlite may send to it. Disconnect Wahoo, then connect it again.');
  const said = b as { error?: unknown; message?: unknown } | undefined, say = [said?.error, said?.message].find((x) => typeof x === 'string'); throw new Refused('cannot', `Wahoo couldn’t take it${say ? `: ${clip(textOf(say as string), 200)}` : '.'}`);
}
interface Mine { id: number; external_id?: string | null }
/** The same one again, or a new one: so that sending it twice leaves one there. */
async function keepOne(api: Api, what: 'plan' | 'route', ref: string, form: Record<string, string | number | undefined>): Promise<number> {
  const had = await put<Mine[] | Record<string, Mine[]>>(api, 'GET', `/${what}s?external_id=${encodeURIComponent(ref)}`), all = Array.isArray(had) ? had : had[`${what}s`] ?? [], same = all.find((x) => x.external_id === ref);
  const f = Object.fromEntries(Object.entries({ ...form, ...(same ? {} : { external_id: ref }), provider_updated_at: api.now.toISOString() }).map(([k, v]) => [`${what}[${k}]`, v])), got = await put<Mine>(api, same ? 'PUT' : 'POST', same ? `/${what}s/${same.id}` : `/${what}s`, f);
  const id = got.id ?? same?.id; if (typeof id !== 'number') throw new TryLater(300, 'it didn’t say what it kept'); return id;
}
const data = (kind: string, bytes: Uint8Array) => { let s = ''; for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192)); return `data:${kind};base64,${btoa(s)}`; };
async function give(what: Given, api: Api): Promise<void> {
  if (what.kind === 'route') { await keepOne(api, 'route', `inflite-${what.id}`, { file: data('application/vnd.fit', what.file), filename: 'route.fit', name: clip(what.title, 100) || 'Route', workout_type_family_id: FAMILY.ride, start_lat: what.start.lat, start_lng: what.start.lon, distance: Math.round(what.distance), ascent: what.climb === undefined ? undefined : Math.round(what.climb) }); return; }
  const w = what.workout; if (!followed(w.sport)) throw new Refused('cannot', 'A Wahoo only follows rides and runs.'); const mine = { ...w, sport: w.sport };
  const plan = await keepOne(api, 'plan', `inflite-${w.id}`, { file: data('application/json', new TextEncoder().encode(JSON.stringify(planOf(mine, what)))), filename: 'plan.json' });
  // (a plan is only on a shelf until there's a workout on a day that uses it)
  const token = `inflite-${w.id}-${what.day}`, had = (await page(api, 1)).all.find((x) => x.workout_token === token && !x.workout_summary);
  await put(api, had ? 'PUT' : 'POST', had ? `/workouts/${had.id}` : '/workouts', { 'workout[name]': clip(w.name, 60) || 'Workout', 'workout[workout_token]': token, 'workout[workout_type_id]': w.sport === 'run' ? 1 : 0, 'workout[starts]': what.starts, 'workout[minutes]': minutesFor(mine, what.run), 'workout[plan_id]': plan });
}
/** What each part of it needs them to have agreed to. */
const LEAVE = { workout: ['workouts_write', 'plans_write', 'plans_read'], route: ['routes_write', 'routes_read'] } as const;

export default connector({
  id: 'wahoo', name: 'Wahoo', kind: 'rides', gives: 'Rides from your Wahoo, and workouts and routes to it',
  signIn: oauth({ authorize: 'https://api.wahooligan.com/oauth/authorize', token: 'https://api.wahooligan.com/oauth/token', revoke: `${API}/permissions`, letsGo: 'delete', scopes: ['user_read', 'workouts_read', 'offline_data', ...LEAVE.workout, ...LEAVE.route], id: 'WAHOO_ID', secret: 'WAHOO_SECRET',
    // (it has one or the other: with a secret of InFlite's own, or with PKCE)
    pkce: false }), reads: ['activity'], hosts: ['api.wahooligan.com', 'cdn.wahooligan.com'], unsigned: ['cdn.wahooligan.com'], every: 30,
  async who({ api }) { const { body: u } = await json<{ id?: number; first?: string; last?: string }>(api, `${API}/user`), name = [u.first, u.last].filter(Boolean).join(' ') || 'Wahoo'; return typeof u.id === 'number' ? { name, there: String(u.id) } : name; },
  rings: { word: 'WAHOO_WORD', read(body) { const b = body as { webhook_token?: unknown; user?: { id?: unknown } } | null; return typeof b?.webhook_token === 'string' && Number.isSafeInteger(b.user?.id) ? { word: b.webhook_token, there: String(b.user!.id) } : null; } },
  takes: (scope) => (['workout', 'route'] as const).filter((k) => scope === undefined || LEAVE[k].every((x) => scope.split(/[\s,]+/).includes(x))),
  give: ({ what, api }) => give(what, api),
  async pull({ since, api }) {
    const c = cursorOf<Cursor>(since);
    if (!c.marks) { const n = c.page ?? 1, { all, more } = await page(api, n); return { items: await found(api, all), cursor: JSON.stringify(more ? { page: n + 1 } : { marks: {} }), ...(more ? { more: true } : {}) }; }
    const from = Math.floor(+api.now / DAY) * DAY - 14 * DAY, recent: Workout[] = []; for (let n = 1; n < 10; n++) { const { all, more } = await page(api, n); recent.push(...all.filter((w) => Date.parse(w.starts) >= from)); if (!more || all.some((w) => Date.parse(w.starts) < from)) break; }
    const d = await differing(c.marks, await found(api, recent), dayOf(from + DAY)); return { items: d.items, gone: d.gone, cursor: JSON.stringify({ marks: d.marks }) };
  },
  /** (its address is asked for each time, as one may not last) */
  async record({ ref, api }: { ref: string; api: Api }) {
    if (!/^\d{1,20}$/.test(ref)) return null; const until = rests.get(api) ?? 0; if (until > +api.now) throw new TryLater(Math.ceil((until - +api.now) / 1000), 'enough has been asked of Wahoo for now');
    const w = given(heed(api, await api.fetch(`${API}/workouts/${ref}`, { headers: { accept: 'application/json' } })), 'Wahoo'), url = w && (await w.json() as Workout).workout_summary?.file?.url;
    const f = url ? given(await api.fetch(url), 'Wahoo') : null; return f && await fileOf(f);
  },
});
