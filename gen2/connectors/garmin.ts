// Garmin Connect, by a person's own Personal API key: Garmin's way of letting someone read their own data, and nothing
// else. The key is swapped for a day's token each time; neither is kept anywhere but where live keeps sign-ins.
import { connector, fields, Refused, SignedOut, TryLater, type Api } from '@inflite/contract';
import { done, type Sport } from './lib/rides.ts';
import { differing, type Marks } from './lib/since.ts';
import { cursorOf } from './lib/text.ts';
import { DAY, dayOf } from './lib/time.ts';

interface Activity { activityId?: number | string; activityName?: string; startTimeGMT?: string; beginTimestamp?: number; duration?: number; movingDuration?: number; distance?: number; elevationGain?: number; averageHR?: number; avgPower?: number; activityTrainingLoad?: number; activityType?: { typeKey?: string } }
interface Cursor { /** the first reading goes back in windows, newest first */ to?: number; marks?: Marks }
const HOST = 'https://personal.connectapi.garmin.com', FIRST = 730 * DAY, SPAN = 180 * DAY, PAGE = 100;
async function token(api: Api): Promise<string> {
  const key = (api.fields.key ?? '').trim(); if (!/^[\x21-\x7e]{16,2048}$/.test(key)) throw new Refused('cannot', 'That doesn’t look like a Personal API key. Copy it again from Garmin Connect.', { field: 'key' });
  const r = await api.fetch(`${HOST}/personalapitoken-service/personal-api/personal-api-key/token`, { method: 'POST', headers: { authorization: `ApiKey ${key}`, accept: '*/*' } });
  if ([400, 401, 403].includes(r.status)) throw new SignedOut(); if (!r.ok) throw new TryLater(600, `Garmin answered ${r.status}`);
  // (the token itself, as text, though it has been known to come wrapped)
  let t = (await r.text()).trim(); if (t.startsWith('{') || t.startsWith('"')) try { const j = JSON.parse(t) as string | { access_token?: string; accessToken?: string; token?: string }; t = typeof j === 'string' ? j : j.access_token ?? j.accessToken ?? j.token ?? ''; } catch { t = ''; }
  if (!t || /\s/.test(t)) throw new TryLater(600, 'Garmin gave no token'); return t;
}
async function list(api: Api, t: string, from: number, to: number): Promise<Activity[]> {
  const all: Activity[] = [];
  for (let start = 0; start < 2000; start += PAGE) {
    const r = await api.fetch(`${HOST}/activitylist-service/activities/search/activities?start=${start}&limit=${PAGE}&startDate=${dayOf(from)}&endDate=${dayOf(to)}`, { headers: { authorization: `Bearer ${t}`, accept: 'application/json' } });
    if (r.status === 401 || r.status === 403) throw new SignedOut(); if (!r.ok) throw new TryLater(600, `Garmin answered ${r.status}`);
    const b = await r.json() as Activity[] | { activities?: Activity[]; activityList?: Activity[] }, some = Array.isArray(b) ? b : b.activities ?? b.activityList; if (!some) throw new TryLater(600, 'Garmin’s list wasn’t one'); all.push(...some); if (some.length < PAGE) break;
  }
  return all;
}
const sport = (k: string): Sport => /cycling|biking|_ride$|^ride$|cyclocross|bmx|e_bike/.test(k) ? 'ride' : /running|_run$|^run$/.test(k) ? 'run' : /swim/.test(k) ? 'swim' : /walking|hiking|^walk$|^hike$/.test(k) ? 'walk' : /strength|weight|crossfit|hiit/.test(k) ? 'strength' : 'other';
const began = (a: Activity) => a.beginTimestamp ?? Date.parse(`${(a.startTimeGMT ?? '').replace(' ', 'T').replace(/Z$/, '')}Z`);
const found = (all: Activity[]) => all.flatMap((a) => { const id = String(a.activityId ?? ''), k = (a.activityType?.typeKey ?? '').toLowerCase(); return /^\d{1,20}$/.test(id) ? done({ ref: id, title: a.activityName, sport: sport(k), start: began(a), seconds: a.duration, metres: a.distance, climb: a.elevationGain, watts: a.avgPower, heart: a.averageHR, load: a.activityTrainingLoad, indoor: /indoor|virtual|treadmill|lap_swimming/.test(k), page: `https://connect.garmin.com/modern/activity/${id}` }) ?? [] : []; });

export default connector({
  id: 'garmin', name: 'Garmin', kind: 'rides', gives: 'Rides, runs and swims from your Garmin',
  signIn: fields({ id: 'key', label: 'Personal API key', type: 'password', hint: 'Make one in Garmin Connect, under Settings, then Personal API Key.' }), reads: ['activity'], hosts: ['personal.connectapi.garmin.com'], every: 30,
  async who({ api }) { try { await token(api); } catch (e) { if (e instanceof SignedOut) throw new Refused('cannot', 'Garmin didn’t take that key. Check it’s the whole key, and that it hasn’t been deleted.', { field: 'key' }); throw e; } return 'Garmin Connect'; },
  async pull({ since, api }) {
    const c = cursorOf<Cursor>(since), t = await token(api), tomorrow = Math.floor(+api.now / DAY) * DAY + DAY;
    if (!c.marks) { const to = c.to ?? tomorrow, from = to - SPAN, more = from > tomorrow - FIRST; return { items: found(await list(api, t, from, to)), cursor: JSON.stringify(more ? { to: from } : { marks: {} }), ...(more ? { more: true } : {}) }; }
    const from = tomorrow - 15 * DAY, d = await differing(c.marks, found(await list(api, t, from, tomorrow)), dayOf(from + 2 * DAY)); return { items: d.items, gone: d.gone, cursor: JSON.stringify({ marks: d.marks }) };
  },
});
