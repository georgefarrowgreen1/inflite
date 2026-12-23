// Wahoo: workouts from its computers and trainers, newest first, a page at a time (Cloud API v1), and the file behind each.
import { connector, oauth, type Api, type Found } from '@inflite/contract';
import { json } from './lib/json.ts';
import { done, fileOf, given, type Sport } from './lib/rides.ts';
import { differing, type Marks } from './lib/since.ts';
import { cursorOf, each } from './lib/text.ts';
import { DAY, dayOf } from './lib/time.ts';

/** (its figures come as text) */
interface Summary { duration_active_accum?: string | null; duration_total_accum?: string | null; distance_accum?: string | null; ascent_accum?: string | null; power_avg?: string | null; heart_rate_avg?: string | null; power_bike_tss_last?: string | null; power_bike_np_last?: string | null; cadence_avg?: string | null; calories_accum?: string | null; file?: { url?: string | null } | null }
interface Workout { id: number; name?: string | null; starts: string; minutes?: number | null; workout_type_id?: number; workout_summary?: Summary | null }
interface Cursor { page?: number; marks?: Marks }
const API = 'https://api.wahooligan.com/v1', PAGE = 60, KINDS: [Sport, number[]][] = [['ride', [0, 11, 12, 13, 14, 15, 16, 21, 49, 61]], ['run', [1, 3, 4, 5, 19]], ['walk', [6, 7, 8, 9]], ['swim', [25, 26]], ['strength', [42]]], INDOOR = [5, 12, 19, 21, 25, 49, 61];
const page = async (api: Api, n: number) => (await json<{ workouts?: Workout[] }>(api, `${API}/workouts?page=${n}&per_page=${PAGE}`)).body.workouts ?? [];
async function found(api: Api, all: Workout[]): Promise<Found[]> {
  // (one still to come is a plan of its own, and a list may leave out the figures)
  const past = all.filter((w) => Date.parse(w.starts) <= +api.now), whole = await each(past, 3, async (w) => w.workout_summary ? w : { ...w, ...(await json<Workout>(api, `${API}/workouts/${w.id}`, { take: [404] })).body });
  return whole.flatMap((w) => { const s = w.workout_summary; if (!s) return []; const kind = w.workout_type_id ?? -1; return done({ ref: String(w.id), title: w.name ?? undefined, sport: KINDS.find(([, ids]) => ids.includes(kind))?.[0] ?? 'other', start: Date.parse(w.starts), seconds: s.duration_active_accum ?? (w.minutes ? w.minutes * 60 : undefined), metres: s.distance_accum, climb: s.ascent_accum, watts: s.power_avg, heart: s.heart_rate_avg, load: s.power_bike_tss_last, indoor: INDOOR.includes(kind),
    detail: { seconds: s.duration_total_accum, moving: s.duration_active_accum, np: s.power_bike_np_last, tss: s.power_bike_tss_last, cadence: s.cadence_avg, kcal: s.calories_accum } }); });
}

export default connector({
  id: 'wahoo', name: 'Wahoo', kind: 'rides', gives: 'Rides from your Wahoo', soon: 'Coming once Wahoo has approved InFlite.',
  signIn: oauth({ authorize: 'https://api.wahooligan.com/oauth/authorize', token: 'https://api.wahooligan.com/oauth/token', scopes: ['user_read', 'workouts_read', 'offline_data'], id: 'WAHOO_ID', secret: 'WAHOO_SECRET' }), reads: ['activity'], hosts: ['api.wahooligan.com', 'cdn.wahooligan.com'], every: 30,
  async who({ api }) { const { body: u } = await json<{ first?: string; last?: string }>(api, `${API}/user`); return [u.first, u.last].filter(Boolean).join(' ') || 'Wahoo'; },
  async pull({ since, api }) {
    const c = cursorOf<Cursor>(since);
    if (!c.marks) { const n = c.page ?? 1, all = await page(api, n), more = all.length >= PAGE; return { items: await found(api, all), cursor: JSON.stringify(more ? { page: n + 1 } : { marks: {} }), ...(more ? { more: true } : {}) }; }
    const from = Math.floor(+api.now / DAY) * DAY - 14 * DAY, recent: Workout[] = []; for (let n = 1; n < 10; n++) { const all = await page(api, n); recent.push(...all.filter((w) => Date.parse(w.starts) >= from)); if (all.length < PAGE || all.some((w) => Date.parse(w.starts) < from)) break; }
    const d = await differing(c.marks, await found(api, recent), dayOf(from + DAY)); return { items: d.items, gone: d.gone, cursor: JSON.stringify({ marks: d.marks }) };
  },
  /** (its address is asked for each time, as one may not last) */
  async record({ ref, api }: { ref: string; api: Api }) {
    if (!/^\d{1,20}$/.test(ref)) return null; const w = given(await api.fetch(`${API}/workouts/${ref}`, { headers: { accept: 'application/json' } }), 'Wahoo'), url = w && (await w.json() as Workout).workout_summary?.file?.url;
    const f = url ? given(await api.fetch(url), 'Wahoo') : null; return f && await fileOf(f);
  },
});
