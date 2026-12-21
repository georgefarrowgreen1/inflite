// Strava: what you've recorded. It can say what started since a day, but not what was edited or deleted, so the last
// fortnight is looked at again each time. Its limits are shared by everyone who uses InFlite, so it's asked sparingly.
import { connector, oauth } from '@inflite/contract';
import { json } from './lib/json.ts';
import { done, type Sport } from './lib/rides.ts';
import { differing, type Marks } from './lib/since.ts';
import { cursorOf } from './lib/text.ts';
import { DAY, dayOf } from './lib/time.ts';

interface Activity { id: number; name?: string; sport_type?: string; type?: string; start_date: string; moving_time?: number; elapsed_time?: number; distance?: number; total_elevation_gain?: number; average_watts?: number; average_heartrate?: number; trainer?: boolean }
interface Cursor { /** the first reading: since when, and how far it's got */ from?: number; page?: number; marks?: Marks }
const API = 'https://www.strava.com/api/v3', PAGE = 200;
const sport = (a: Activity): Sport => { const t = a.sport_type ?? a.type ?? ''; return /Ride|Handcycle|Velomobile/.test(t) ? 'ride' : /Run/.test(t) ? 'run' : /Swim/.test(t) ? 'swim' : /^(Walk|Hike)$/.test(t) ? 'walk' : /WeightTraining|Workout|Crossfit/.test(t) ? 'strength' : 'other'; };
const found = (all: Activity[]) => all.flatMap((a) => done({ ref: String(a.id), title: a.name, sport: sport(a), start: Date.parse(a.start_date), seconds: a.moving_time ?? a.elapsed_time, metres: a.distance, climb: a.total_elevation_gain, watts: a.average_watts, heart: a.average_heartrate, indoor: a.trainer || /^Virtual/.test(a.sport_type ?? ''), page: `https://www.strava.com/activities/${a.id}` }));

export default connector({
  id: 'strava', name: 'Strava', kind: 'rides', gives: 'Rides, runs and swims you’ve recorded',
  // (Strava wants its scopes in one piece, with commas)
  signIn: oauth({ authorize: 'https://www.strava.com/oauth/authorize', token: 'https://www.strava.com/oauth/token', revoke: 'https://www.strava.com/oauth/revoke', scopes: ['read,activity:read_all'], id: 'STRAVA_ID', secret: 'STRAVA_SECRET', extra: { approval_prompt: 'auto' }, pkce: false }),
  reads: ['activity'], hosts: ['www.strava.com'], every: 30,
  async who({ api }) { const { body: a } = await json<{ firstname?: string; lastname?: string }>(api, `${API}/athlete`); return [a.firstname, a.lastname].filter(Boolean).join(' ') || 'Strava'; },
  async pull({ since, api }) {
    const c = cursorOf<Cursor>(since), list = async (after: number, page: number) => (await json<Activity[]>(api, `${API}/athlete/activities?after=${Math.floor(after / 1000)}&page=${page}&per_page=${PAGE}`)).body;
    if (!c.marks) { const from = c.from ?? +api.now - 730 * DAY, page = c.page ?? 1, all = await list(from, page), more = all.length >= PAGE; return { items: found(all), cursor: JSON.stringify(more ? { from, page: page + 1 } : { marks: {} }), ...(more ? { more: true } : {}) }; }
    const from = Math.floor(+api.now / DAY) * DAY - 14 * DAY, all: Activity[] = []; for (let page = 1; page < 10; page++) { const some = await list(from, page); all.push(...some); if (some.length < PAGE) break; }
    // (one that started on the first day looked at may have ended the day before in UTC, so that day says nothing about what has gone)
    const d = await differing(c.marks, found(all), dayOf(from + DAY)); return { items: d.items, gone: d.gone, cursor: JSON.stringify({ marks: d.marks }) };
  },
});
