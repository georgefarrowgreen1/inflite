// Garmin Connect, by a person's own Personal API key: Garmin's way of letting someone read their own data, and nothing
// else. The key is swapped for a day's token each time; neither is kept anywhere but where live keeps sign-ins.
// What they've done, the files behind it, and their nights, each only ever read.
import { connector, fields, Refused, SignedOut, TryLater, type Api, type Found, type Night } from '@inflite/contract';
import { done, fileOf, given, type Sport } from './lib/rides.ts';
import { differing, type Marks } from './lib/since.ts';
import { cursorOf } from './lib/text.ts';
import { addDays, DAY, dayIn, dayOf, HOUR, isDay } from './lib/time.ts';

interface Activity { activityId?: number | string; activityName?: string; startTimeGMT?: string; beginTimestamp?: number; duration?: number; elapsedDuration?: number; movingDuration?: number; distance?: number; elevationGain?: number; averageHR?: number; maxHR?: number; avgPower?: number; maxPower?: number; normPower?: number; averageBikingCadenceInRevPerMinute?: number; averageRunningCadenceInStepsPerMinute?: number; calories?: number; activityTrainingLoad?: number; activityType?: { typeKey?: string } }
interface Cursor { /** the first reading, of everything, goes back in windows, newest first: where the next one ends, and its days */ to?: number; span?: number; /** it's been done. (Until their Fitness is here it goes back two years, so one without this is read again, once, when it is) */ all?: 1; marks?: Marks; nights?: Asked }
/** When nights were last asked for, the last few and the last month, and the day the first reading of them has still to go back from. */
interface Asked { few?: number; month?: number; back?: string }
const HOST = 'https://personal.connectapi.garmin.com', FIRST = Date.UTC(2000, 0, 1), YEARS = 730 * DAY, SPAN = 180, PAGE = 100, MOST = 2000;
/** One token does for as long as a connection's lent. */
const tokens = new WeakMap<Api, Promise<string>>();
function token(api: Api): Promise<string> { let t = tokens.get(api); if (!t) { t = swap(api); tokens.set(api, t); t.catch(() => tokens.delete(api)); } return t; }
async function swap(api: Api): Promise<string> {
  const key = (api.fields.key ?? '').trim(); if (!/^[\x21-\x7e]{16,2048}$/.test(key)) throw new Refused('cannot', 'That doesn’t look like a Personal API key. Copy it again from Garmin Connect.', { field: 'key' });
  const r = await api.fetch(`${HOST}/personalapitoken-service/personal-api/personal-api-key/token`, { method: 'POST', headers: { authorization: `ApiKey ${key}`, accept: '*/*' } });
  if ([400, 401, 403].includes(r.status)) throw new SignedOut(); if (!r.ok) throw new TryLater(600, `Garmin answered ${r.status}`);
  // (the token itself, as text, though it has been known to come wrapped)
  let t = (await r.text()).trim(); if (t.startsWith('{') || t.startsWith('"')) try { const j = JSON.parse(t) as string | { access_token?: string; accessToken?: string; token?: string }; t = typeof j === 'string' ? j : j.access_token ?? j.accessToken ?? j.token ?? ''; } catch { t = ''; }
  if (!t || /\s/.test(t)) throw new TryLater(600, 'Garmin gave no token'); return t;
}
async function list(api: Api, t: string, from: number, to: number): Promise<Activity[]> {
  const all: Activity[] = [];
  for (let start = 0; start < MOST; start += PAGE) {
    const r = await api.fetch(`${HOST}/activitylist-service/activities/search/activities?start=${start}&limit=${PAGE}&startDate=${dayOf(from)}&endDate=${dayOf(to)}`, { headers: { authorization: `Bearer ${t}`, accept: 'application/json' } });
    if (r.status === 401 || r.status === 403) throw new SignedOut(); if (!r.ok) throw new TryLater(600, `Garmin answered ${r.status}`);
    const b = await r.json() as Activity[] | { activities?: Activity[]; activityList?: Activity[] }, some = Array.isArray(b) ? b : b.activities ?? b.activityList; if (!some) throw new TryLater(600, 'Garmin’s list wasn’t one'); all.push(...some); if (some.length < PAGE) break;
  }
  return all;
}
const sport = (k: string): Sport => /cycling|biking|_ride$|^ride$|cyclocross|bmx|e_bike/.test(k) ? 'ride' : /running|_run$|^run$/.test(k) ? 'run' : /swim/.test(k) ? 'swim' : /walking|hiking|^walk$|^hike$/.test(k) ? 'walk' : /rowing/.test(k) ? 'row' : /strength|weight|crossfit|hiit/.test(k) ? 'strength' : 'other';
const began = (a: Activity) => a.beginTimestamp ?? Date.parse(`${(a.startTimeGMT ?? '').replace(' ', 'T').replace(/Z$/, '')}Z`);
/** (its runs count both feet; recordings, and everyone else, count one) */
const cadence = (a: Activity) => a.averageBikingCadenceInRevPerMinute ?? (a.averageRunningCadenceInStepsPerMinute ? a.averageRunningCadenceInStepsPerMinute / 2 : undefined);
const found = (all: Activity[]) => all.flatMap((a) => { const id = String(a.activityId ?? ''), k = (a.activityType?.typeKey ?? '').toLowerCase(); return /^\d{1,20}$/.test(id) ? done({ ref: id, title: a.activityName, sport: sport(k), start: began(a), seconds: a.duration, metres: a.distance, climb: a.elevationGain, watts: a.avgPower, heart: a.averageHR, load: a.activityTrainingLoad, indoor: /indoor|virtual|treadmill|lap_swimming/.test(k), page: `https://connect.garmin.com/modern/activity/${id}`,
  detail: { seconds: a.elapsedDuration ?? a.duration, moving: a.movingDuration ?? a.duration, np: a.normPower, garmin: a.activityTrainingLoad, maxPower: a.maxPower, maxHeart: a.maxHR, cadence: cadence(a), kcal: a.calories, trusted: sport(k) === 'ride' && a.avgPower ? true : undefined } }) : []; });

/* ---- nights ---- */
type Loose = Record<string, unknown>;
const thing = (v: unknown): v is Loose => !!v && typeof v === 'object' && !Array.isArray(v);
/** The first number between these under any of these names, however deep: its answers have been known to change shape, though not their names. "a.b" is a name inside a name. */
function pick(o: Loose, names: string[], low: number, high: number, deep = 3): number | undefined {
  for (const n of names) { const v = n.split('.').reduce<unknown>((x, k) => thing(x) ? x[k] : undefined, o); if (typeof v === 'number' && v >= low && v <= high) return v; }
  if (deep) for (const v of Object.values(o)) if (thing(v)) { const got = pick(v, names, low, high, deep - 1); if (got !== undefined) return got; }
  return undefined;
}
/** Everything in an answer that's about one day. */
function daysIn(v: unknown, deep = 6): [string, Loose][] {
  if (!v || typeof v !== 'object' || deep < 0) return []; const inside = Object.values(v).flatMap((x) => daysIn(x, deep - 1)); if (!thing(v)) return inside;
  const day = [v.calendarDate, v.date, v.summaryDate].map((d) => typeof d === 'string' ? d.slice(0, 10) : '').find(isDay); return day ? [[day, v], ...inside] : inside;
}
type Figure = Exclude<keyof Night, 'day' | 'source'>;
const NIGHTLY: [path: (from: string, to: string) => string, figures: [Figure, string[], low: number, high: number][]][] = [
  [(a, b) => `/hrv-service/hrv/daily/${a}/${b}`, [['hrv', ['lastNightAvg', 'lastNightAvgHrv', 'hrvValue', 'avgOvernightHrv'], 5, 300], ['low', ['baseline.balancedLow', 'balancedLow', 'baselineLowUpper', 'baseline.lowUpper'], 5, 300], ['high', ['baseline.balancedUpper', 'balancedUpper'], 5, 300]]],
  [(a, b) => `/sleep-service/sleep/dailySleepSummariesByDate?startDate=${a}&endDate=${b}`, [['minutes', ['sleepTimeSeconds', 'totalSleepTimeSeconds', 'sleepTimeInSeconds', 'totalSleepSeconds'], 600, 86400], ['score', ['sleepScores.overall.value', 'overallSleepScore.value', 'overallSleepScore', 'sleepScore.value', 'sleepScore', 'overallScore'], 0, 100]]],
  [(a, b) => `/usersummary-service/v2/dailysummaries?startDate=${a}&endDate=${b}`, [['rest', ['restingHeartRate', 'restingHeartRateValue', 'restingHr', 'currentDayRestingHeartRate'], 25, 130]]],
];
async function nightsOf(api: Api, t: string, from: string, to: string): Promise<Night[]> {
  // (one of the three it hasn't got, or won't give, is nights without that. Anything else is asked again)
  const by = new Map<string, Night>(), all = await Promise.all(NIGHTLY.map(async ([path]) => { const r = await api.fetch(HOST + path(from, to), { headers: { authorization: `Bearer ${t}`, accept: 'application/json' } }); if (r.ok) return r.status === 204 ? null : await r.json().catch(() => null) as unknown; r.body?.cancel().catch(() => {}); if (r.status >= 500) throw new TryLater(600, `Garmin answered ${r.status}`); return null; }));
  NIGHTLY.forEach(([, figures], i) => { for (const [day, o] of daysIn(all[i])) for (const [k, names, low, high] of figures) { const v = pick(o, names, low, high); if (v === undefined) continue; const n = by.get(day) ?? { day, source: 'garmin' }; n[k] ??= k === 'minutes' ? Math.round(v / 60) : k === 'rest' || k === 'score' ? Math.round(v) : Math.round(v * 10) / 10; by.set(day, n); } });
  return [...by.values()];
}
/** Half a year of them to begin with, four weeks at a time as its ranges are short; then the last few every three hours, and the last four weeks once a week for a watch that was late. It never holds up a ride: what didn't come is asked for next time. */
async function nights(api: Api, t: string, had: Asked): Promise<{ nights: Night[]; asked: Asked }> {
  const now = +api.now, today = dayIn(api.zone, now), out: Night[] = [], asked = { ...had }, first = had.few === undefined || had.back !== undefined, end = addDays(today, -182);
  try {
    if (first) for (let to = had.back ?? today; ; ) { const from = addDays(to, -27); out.push(...await nightsOf(api, t, from, to)); asked.few ??= now; asked.month ??= now; if (from <= end) { delete asked.back; break; } asked.back = to = addDays(from, -1); }
    const month = now - (had.month ?? now) >= 7 * DAY; if (had.few !== undefined && (month || now - had.few >= 3 * HOUR)) { out.push(...await nightsOf(api, t, addDays(today, month ? -27 : -3), today)); asked.few = now; if (month) asked.month = now; }
  } catch { /* as far as it got */ }
  return { nights: out, asked };
}

export default connector({
  id: 'garmin', name: 'Garmin', kind: 'rides', gives: 'Rides, runs and swims from your Garmin',
  signIn: fields({ id: 'key', label: 'Personal API key', type: 'password', hint: 'Make one in Garmin Connect, under Settings, then Personal API Key.' }), reads: ['activity'], hosts: ['personal.connectapi.garmin.com'], every: 15, asks: true,
  async who({ api }) { try { await token(api); } catch (e) { if (e instanceof SignedOut) throw new Refused('cannot', 'Garmin didn’t take that key. Check it’s the whole key, and that it hasn’t been deleted.', { field: 'key' }); throw e; } return 'Garmin Connect'; },
  async pull({ since, api }) {
    const c = cursorOf<Cursor>(since), t = await token(api), tomorrow = Math.floor(+api.now / DAY) * DAY + DAY;
    const go = async (items: Found[], next: Cursor, more?: boolean) => { const slept = api.fitness ? await nights(api, t, c.nights ?? {}) : { nights: [], asked: c.nights }; return { items, nights: slept.nights, cursor: JSON.stringify({ ...next, nights: slept.asked }), ...(more ? { more } : {}) }; };
    if (api.fitness ? !c.all : !c.marks) {
      // (many years with nothing in them are gone through in longer steps, and a window with more in it than it will list in shorter ones)
      const to = c.to ?? tomorrow, span = c.span ?? SPAN, all = await list(api, t, to - span * DAY, to), full = all.length >= MOST && span > 1, on = full ? to : to - span * DAY, marks = api.fitness ? { marks: c.marks ?? {} } : {};
      return on > (api.fitness ? FIRST : tomorrow - YEARS) ? go(found(all), { to: on, span: full ? Math.ceil(span / 2) : all.length ? span : Math.min(span * 2, SPAN * 6), ...marks }, true) : go(found(all), { ...(api.fitness ? { all: 1 } : {}), marks: c.marks ?? {} });
    }
    const from = tomorrow - 15 * DAY, d = await differing(c.marks, found(await list(api, t, from, tomorrow)), dayOf(from + 2 * DAY)); return { ...await go(d.items, { ...(c.all ? { all: 1 } : {}), marks: d.marks }), gone: d.gone };
  },
  /** The file the watch made, as Garmin gives it: a zip with a FIT in it, as a rule. 404 is one written in by hand. */
  async record({ ref, api }) {
    if (!/^\d{1,20}$/.test(ref)) return null; const t = await token(api), r = await api.fetch(`${HOST}/download-service/files/activity/${ref}`, { headers: { authorization: `Bearer ${t}`, accept: 'application/zip, application/x-zip-compressed, application/octet-stream' } });
    // (is it everything, or only this one? If the list can't be read either, they're signed out, and this says so)
    if (r.status === 403) await list(api, t, +api.now, +api.now); const f = given(r, 'Garmin'); return f && await fileOf(f);
  },
});
