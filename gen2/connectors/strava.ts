// Strava: what you've recorded, and what you record here sent to it. It can say what started since a day, but not what was
// edited or deleted, so the last fortnight is looked at again each time. Its limits are shared by everyone who uses InFlite
// (200 asks each quarter hour and 2,000 a day, and fewer for reading), so it's asked sparingly: fetching recordings stops at
// half of a quarter hour's and well before the end of a day's, so what's new, and what someone sends, always has room.
import { connector, Id, oauth, Refused, SignedOut, TryLater, type Api, type Found, type Streams } from '@inflite/contract';
import { json } from './lib/json.ts';
import { done, given, only, type Sport } from './lib/rides.ts';
import { differing, type Marks } from './lib/since.ts';
import { clip, cursorOf, textOf } from './lib/text.ts';
import { DAY, dayOf, iso } from './lib/time.ts';

interface Activity { id: number; name?: string; sport_type?: string; type?: string; start_date: string; moving_time?: number; elapsed_time?: number; distance?: number; total_elevation_gain?: number; average_watts?: number; weighted_average_watts?: number; max_watts?: number; /** false: Strava worked the watts out for itself */ device_watts?: boolean; average_heartrate?: number; max_heartrate?: number; average_cadence?: number; device_name?: string; trainer?: boolean; external_id?: string | null }
interface Cursor { /** the first reading, of everything: the next page of it */ at?: number; /** the same until their Fitness is here, which is of two years: since when, and how far it's got */ from?: number; page?: number; /** all of it's been read, and not only two years, which happens once, when their Fitness is here */ all?: 1; marks?: Marks }
const API = 'https://www.strava.com/api/v3', PAGE = 200, FIRST = Date.UTC(2000, 0, 1), QUARTER = 15 * 60e3;
const sport = (a: Activity): Sport => { const t = a.sport_type ?? a.type ?? ''; return /Ride|Handcycle|Velomobile/.test(t) ? 'ride' : /Run/.test(t) ? 'run' : /Swim/.test(t) ? 'swim' : /^(Walk|Hike)$/.test(t) ? 'walk' : /Row/.test(t) ? 'row' : /WeightTraining|Workout|Crossfit/.test(t) ? 'strength' : 'other'; };
/** One InFlite sent carries its item's id, so it's known when it comes back. (The first generation marked its own the same way, with ids that aren't items'.) */
const SENT = 'inflite-', ours = (a: Activity) => { const id = a.external_id?.startsWith(SENT) ? a.external_id.slice(SENT.length).replace(/\..*$/, '') : ''; return Id.safeParse(id).success ? { links: [`inflite:${id}`] } : {}; };
const found = (all: Activity[]): Found[] => all.flatMap((a) => done({ ref: String(a.id), title: a.name, sport: sport(a), start: Date.parse(a.start_date), seconds: a.moving_time ?? a.elapsed_time, metres: a.distance, climb: a.total_elevation_gain, watts: a.average_watts, heart: a.average_heartrate, indoor: a.trainer || /^Virtual/.test(a.sport_type ?? ''), page: `https://www.strava.com/activities/${a.id}`,
  detail: { seconds: a.elapsed_time, moving: a.moving_time, np: a.weighted_average_watts, maxPower: a.max_watts, maxHeart: a.max_heartrate, cadence: a.average_cadence, device: a.device_name, trusted: a.device_watts } }).map((f) => ({ ...f, ...ours(a) })));

/* ---- sparingly ---- */
/** Until when a connection that's been lent fetches nothing more, by what Strava last said of everyone's use. Kept by the way in it was given, which is new each time it's lent. */
const rests = new WeakMap<Api, number>();
const after = (now: number, every: number) => Math.floor(now / every) * every + every;
function sparing(api: Api): Api {
  const now = +api.now; return { ...api, async fetch(url, init) {
    let r: Response; try { r = await api.fetch(url, init); } catch (e) { throw e instanceof TryLater ? new TryLater(Math.max(e.seconds, Math.ceil((after(now, QUARTER) - now) / 1000)), e.message) : e; }
    for (const [kind, quarter, day] of [['x-ratelimit', 200, 2000], ['x-readratelimit', 100, 1000]] as const) {
      const said = (k: string) => (r.headers.get(`${kind}-${k}`) ?? '').split(',').map(Number), used = said('usage'), most = said('limit');
      const rest = (used[1] ?? 0) > (most[1] || day) * 0.6 ? after(now, DAY) : used[0]! > (most[0] || quarter) / 2 ? after(now, QUARTER) : 0; if (rest) rests.set(api, Math.max(rest, rests.get(api) ?? 0));
    }
    return r;
  } };
}

/* ---- the samples of one ---- */
type Column = (number | null)[];
/** As Strava has them, a list for each kind, in the contract's one shape. */
function streamsOf(start: number, s: Record<string, { data?: unknown } | undefined>): Streams | null {
  const time = s.time?.data, n = Array.isArray(time) ? time.length : 0; if (!n || !Number.isFinite(start)) return null;
  const column = (k: string, times = 1, pick = (v: unknown) => v): Column | undefined => { const d = s[k]?.data; if (!Array.isArray(d)) return; const all = Array.from({ length: n }, (_, i) => { const v = pick(d[i]); return typeof v === 'number' && Number.isFinite(v) ? Math.round(v * times) : null; }); return all.some((v) => v !== null) ? all : undefined; };
  // (rounded first, then the differences, so that the small errors of thousands of them never add up)
  const steps = (all: Column | undefined) => { let last = 0; return all?.map((v) => { if (v === null) return null; const d = v - last; last = v; return d; }); }, place = (i: 0 | 1) => steps(column('latlng', 1e6, (v) => Array.isArray(v) ? v[i] : null));
  return { v: 1, start: iso(start), n, t: steps(column('time'))?.map((v) => v ?? 0) ?? [], ...only({ lat: place(0), lon: place(1), alt: steps(column('altitude', 10)), dist: steps(column('distance')), power: column('watts'), heart: column('heartrate'), cadence: column('cadence'), speed: column('velocity_smooth', 100), temp: column('temp', 10) }) } as Streams;
}

/* ---- sending one ---- */
interface Upload { id?: number; id_str?: string; activity_id?: number | null; error?: string | null; status?: string; message?: string; errors?: { field?: string; code?: string }[] }
const LEAVE = 'Strava hasn’t said InFlite may add to it. Sign in to Strava again, and leave “Upload your activities” ticked.', TYPES: Record<Sport, string> = { ride: 'Ride', run: 'Run', swim: 'Swim', walk: 'Walk', row: 'Rowing', strength: 'WeightTraining', other: 'Workout' };
/** How it ended, or null while Strava's still working it through. */
function ended(u: Upload): { ref: string; had?: boolean } | null {
  if (u.activity_id) return { ref: String(u.activity_id) }; const said = clip(textOf(u.error ?? ''), 200), twin = /duplicate of\D{0,80}?(\d{1,20})/i.exec(u.error ?? '')?.[1];
  if (twin) return { ref: twin, had: true };
  // (its words begin with the file's name, which is ours and nobody's business)
  if (said) throw new Refused('cannot', `Strava couldn’t take it: ${said.replace(/^\S+\.(?:fit|gpx|tcx)(?:\.gz)?:?\s+/i, '')}`); if (/deleted/i.test(u.status ?? '')) throw new Refused('cannot', 'It’s been deleted from Strava since.'); return null;
}

export default connector({
  id: 'strava', name: 'Strava', kind: 'rides', gives: 'Rides, runs and swims you’ve recorded',
  // (Strava wants its scopes in one piece, with commas; and `force`, or someone who left a box unticked is never shown it again)
  signIn: oauth({ authorize: 'https://www.strava.com/oauth/authorize', token: 'https://www.strava.com/oauth/token', revoke: 'https://www.strava.com/oauth/revoke', scopes: ['read,activity:read_all,activity:write'], id: 'STRAVA_ID', secret: 'STRAVA_SECRET', extra: { approval_prompt: 'force' }, pkce: false }),
  reads: ['activity'], hosts: ['www.strava.com'], every: 30, asks: true,
  async who({ api }) { const { body: a } = await json<{ firstname?: string; lastname?: string }>(api, `${API}/athlete`); return [a.firstname, a.lastname].filter(Boolean).join(' ') || 'Strava'; },
  async pull({ since, api }) {
    const c = cursorOf<Cursor>(since), list = async (after: number, page: number) => (await json<Activity[]>(api, `${API}/athlete/activities?after=${Math.floor(after / 1000)}&page=${page}&per_page=${PAGE}`)).body;
    // (a page may come short with more behind it, so only an empty one is the end)
    if (!api.fitness && !c.marks) { const from = c.from ?? +api.now - 730 * DAY, page = c.page ?? 1, all = await list(from, page), more = all.length > 0; return { items: found(all), cursor: JSON.stringify(more ? { from, page: page + 1 } : { marks: {} }), ...(more ? { more: true } : {}) }; }
    if (api.fitness && !c.all) { const at = c.at ?? 1, marks = c.marks ?? {}, all = await list(FIRST, at), more = all.length > 0; return { items: found(all), cursor: JSON.stringify(more ? { at: at + 1, marks } : { all: 1, marks }), ...(more ? { more: true } : {}) }; }
    const from = Math.floor(+api.now / DAY) * DAY - 14 * DAY, all: Activity[] = []; for (let page = 1; page < 10; page++) { const some = await list(from, page); all.push(...some); if (some.length < PAGE) break; }
    // (one that started on the first day looked at may have ended the day before in UTC, so that day says nothing about what has gone)
    const d = await differing(c.marks, found(all), dayOf(from + DAY)); return { items: d.items, gone: d.gone, cursor: JSON.stringify({ ...(c.all ? { all: 1 } : {}), marks: d.marks }) };
  },
  /** Strava gives no files, only each activity's samples. `starts` is when its list said it began, which saves asking. */
  async record({ ref, starts, api }: { ref: string; starts?: string; api: Api }) {
    if (!/^\d{1,20}$/.test(ref)) return null; const now = +api.now, until = rests.get(api) ?? 0; if (until > now) throw new TryLater(Math.ceil((until - now) / 1000), 'enough has been asked of Strava for now');
    const to = sparing(api), ask = async <T>(path: string) => { const r = given(await to.fetch(`${API}/activities/${ref}${path}`, { headers: { accept: 'application/json' } }), 'Strava'); return r && await r.json() as T; };
    const began = starts ?? (await ask<Activity>(''))?.start_date, s = began && await ask<Parameters<typeof streamsOf>[1]>('/streams?keys=time,latlng,altitude,distance,watts,heartrate,cadence,velocity_smooth,temp&key_by_type=true'), all = s && streamsOf(Date.parse(began), s);
    return all ? { bytes: new TextEncoder().encode(JSON.stringify(all)), kind: 'streams' } : null;
  },
  async upload({ bytes, kind, id, title, sport: what, indoor, notes, api }) {
    const to = sparing(api), type = bytes[0] === 0x1f && bytes[1] === 0x8b ? `${kind}.gz` : kind, form = new FormData();
    form.append('file', new Blob([bytes as BlobPart], { type: 'application/octet-stream' }), `${id}.${type}`);
    for (const [k, v] of Object.entries({ data_type: type, name: clip(title, 200) || 'Activity', description: clip(notes, 5000), external_id: SENT + id, sport_type: TYPES[what], trainer: indoor ? '1' : '' })) if (v) form.append(k, v);
    const r = await to.fetch(`${API}/uploads`, { method: 'POST', headers: { accept: 'application/json' }, body: form }).catch((e: unknown) => { if (e instanceof SignedOut) return null; throw e; });
    if (!r || r.status === 401 || r.status === 403) {
      // (InFlite itself turned off there is nothing they could put right by signing in)
      if (/inactive/i.test(await r?.text() ?? '')) throw new TryLater(6 * 3600, 'Strava has turned InFlite off for now');
      // (is it everything, or only this? If it can't be read either, they're signed out, and this says so)
      await json(to, `${API}/athlete`); throw new Refused('not_allowed', LEAVE);
    }
    if (r.status >= 500) { r.body?.cancel().catch(() => {}); throw new Error(`Strava answered ${r.status}`); }
    let u = await r.json() as Upload; if (!r.ok) throw new Refused('cannot', `Strava couldn’t take it: ${clip(textOf(u.message ?? ''), 200) || r.status}`);
    // (a few seconds' work, as a rule. Sent again later it's a duplicate, and says of which)
    for (const wait of [1, 2, 4, 6, 0]) { const end = ended(u), at = u.id_str ?? u.id; if (end) return end; if (!wait || !at) break; await new Promise((f) => setTimeout(f, wait * 1000)); u = (await json<Upload>(to, `${API}/uploads/${at}`)).body; }
    throw new TryLater(120, 'Strava is still working it through');
  },
});
