// Official warnings: those in force at a spot, and where each covers, read from the weather services that issue them.
//
//   Europe   MeteoAlarm, which passes on its members' own (CC BY 4.0), for the services that draw where theirs cover. The rest
//            only name regions by codes whose map isn't public, so there's no telling which are for one place
//   US       the National Weather Service, which answers for a point
//   England  the Environment Agency's floods (Open Government Licence), for the flood areas a place is in or close to
//
// A source that doesn't answer is never taken for one with nothing to say: what it said last still stands, and it's named as
// missing. What they say is kept for everyone, already shaped, and nothing's said outside of where someone is but to a kilometre.
import { Refused, type AnswerOf } from '@inflite/contract';
import { iso, type Handlers } from '@inflite/server';
import { broke, type Env } from '../env.ts';
import { cap } from '../views/say.ts';
import { DAY, HOUR, MIN, dayAt } from '../views/when.ts';
import type { Purse } from './budget.ts';
import { beside } from './forecast.ts';

/** Where the warnings come from, and how many seconds they're kept (0: not at all), for tests. */
export type WarnEnv = Env & { METEOALARM_URL?: string; NWS_URL?: string; EA_URL?: string; WARN_TTL?: string };
/** South, west, north, east. */
type Box = [number, number, number, number];
/** An outline: its points as lat, lon, lat, lon…, and the box round it. */
export interface Ring { b: Box; p: number[] }
export interface Official {
  /** the same for as long as it's the same warning */ id: string;
  issuer: string; /** who passed it on. Theirs come in colours: the others' names say how bad it is */ via: 'MeteoAlarm' | null;
  event: string; /** yellow, amber, red */ level: 2 | 3 | 4; /** MeteoAlarm's number for what it's of: 1 is wind, 10 rain… */ type: number | null;
  headline: string | null; text: string | null; instruction: string | null; impacts: string[];
  onset: string | null; /** null: in force for as long as it's listed, as a flood is */ expires: string | null;
  url: string | null; area: string | null;
}
/** One as its source has it: with its outlines as they're drawn, or already made light. */
type Listed = Official & { polys: Ring[]; areas?: number[][]; floodArea?: string; /** the middle of that */ mid?: [number, number] };

const inBox = (lat: number, lon: number, b: Box) => lat >= b[0] && lat <= b[2] && lon >= b[1] && lon <= b[3];
/** The feeds that draw their areas, the clocks their country's on, and boxes round it. */
const FEEDS: [slug: string, zones: RegExp, ...boxes: Box[]][] = [
  ['united-kingdom', /^Europe\/London$/, [49.7, -8.8, 61, 2]], ['norway', /^(Europe\/Oslo|Arctic\/Longyearbyen)$/, [57.8, 4.3, 71.3, 31.3], [74, 10, 81, 34]], ['sweden', /^Europe\/Stockholm$/, [55.2, 10.8, 69.2, 24.3]],
  ['switzerland', /^Europe\/(Zurich|Vaduz)$/, [45.7, 5.8, 47.9, 10.6]], ['slovenia', /^Europe\/Ljubljana$/, [45.3, 13.3, 47, 16.7]], ['estonia', /^Europe\/Tallinn$/, [57.4, 21.6, 59.9, 28.3]], ['iceland', /^Atlantic\/Reykjavik$/, [63.2, -24.7, 66.7, -13.3]],
  ['israel', /^Asia\/Jerusalem$/, [29.4, 34.2, 33.4, 35.95]], ['ukraine', /^Europe\/(Kyiv|Kiev|Uzhgorod|Zaporozhye|Simferopol)$/, [44.3, 22, 52.5, 40.3]], ['latvia', /^Europe\/Riga$/, [55.6, 20.8, 58.1, 28.3]], ['netherlands', /^Europe\/Amsterdam$/, [50.7, 3.2, 53.7, 7.3]],
];
/** The lower 48, Alaska on both sides of 180°, Hawaii, Puerto Rico and the Virgin Islands, Guam and the Marianas, American Samoa. */
const NWS_BOXES: Box[] = [[24.3, -125, 49.5, -66.8], [51, -180, 71.6, -129.9], [51, 172, 53.5, 180], [18.8, -160.4, 22.4, -154.6], [17.6, -67.4, 18.6, -64.5], [13.2, 144.5, 20.6, 146.1], [-14.6, -171.1, -14.1, -168.1]];
const NWS_ZONES = /^(US\/.+|America\/(New_York|Detroit|Kentucky\/.+|Louisville|Indiana\/.+|Indianapolis|Chicago|Menominee|North_Dakota\/.+|Denver|Boise|Phoenix|Los_Angeles|Anchorage|Juneau|Sitka|Metlakatla|Yakutat|Nome|Adak|Puerto_Rico|St_Thomas)|Pacific\/(Honolulu|Guam|Saipan|Pago_Pago))$/;
/** A box round England: the flood areas in it are England's alone. */
const EA_BOX: Box = [49.8, -6.5, 55.9, 1.9], NEAR_KM = 3;
/** How far from the middle of a flood area anybody's looked for in it, and how far one's taken to reach when its outline can't be read. */
const LOOK_KM = 100, REACH_KM = 50;
const eaOf = (env: WarnEnv) => `${env.EA_URL ?? 'https://environment.data.gov.uk'}/flood-monitoring/id`;

/* ---- their words ---- */
type Raw = Record<string, unknown>;
const rec = (v: unknown): Raw => v && typeof v === 'object' ? v as Raw : {}, all = (v: unknown): unknown[] => Array.isArray(v) ? v : [], str = (v: unknown) => typeof v === 'string' ? v : '';
/** The names their senders give, made short. */
const ISSUERS: [RegExp, string][] = [[/met office/i, 'Met Office'], [/^MET Norway/i, 'MET Norway'], [/Norwegian Water Resources/i, 'NVE'], [/^SMHI/i, 'SMHI'], [/MeteoSwiss/i, 'MeteoSwiss'], [/ARSO/i, 'ARSO'], [/^IMO\b|Icelandic Met/i, 'Icelandic Met Office'], [/^KNMI/i, 'KNMI'],
  [/Latvian Environment/i, 'LVĢMC'], [/Estonian Environment/i, 'Estonian Environment Agency'], [/Israel Meteorological/i, 'Israel Met Service'], [/Ukrainian Hydromet/i, 'Ukrainian Hydromet Center'], [/Black and Azov/i, 'Black Sea Hydromet Center']];
const issuerOf = (s: string) => ISSUERS.find(([re]) => re.test(s))?.[1] ?? (s.length > 32 ? `${s.slice(0, 32).replace(/\s+\S*$/, '')}…` : s);
/** Some send it in capitals: "COASTAL EVENT" is a coastal event. */
const calm = (s: string | null) => s && s === s.toUpperCase() && /[A-Z]{3}/.test(s) ? s.charAt(0) + s.slice(1).toLowerCase() : s;
/** Cut at a word, its lines left as they are. */
const cut = (v: unknown, most: number) => { const t = str(v).trim(); return !t ? null : t.length <= most ? t : `${t.slice(0, most - 1).replace(/\s+\S*$/, '')}…`; };
const STAMP = /,?\s*\d{4}-\d\d-\d\d(?:T\d\d:\d\d(?::\d\d)?(?:[+-]\d\d:?\d\d|Z)?)?/g;
/** A headline a machine made, with its dates in it, isn't one to read: the first sentence of what it says instead, or failing that the headline without them. */
function leadOf(headline: string, text: string): string | null {
  if (!/\d{4}-\d\d-\d\d/.test(headline)) return headline; const first = /^[^.!?]+[.!?]/.exec(text.trim())?.[0];
  return first ? cap(first) : headline.replace(STAMP, '').trim() || null;
}
const link = (u: unknown) => /^https?:\/\/[^\s"<>]+$/.test(str(u)) && str(u).length <= 500 ? str(u) : null, time = (s: unknown) => Number.isFinite(Date.parse(str(s))) ? str(s) : null;

/* ---- where they cover ---- */
const r4 = (n: number) => Math.round(n * 1e4) / 1e4;
/** (one at a time: an outline can have more points than a call can have arguments) */
function ringOf(p: number[]): Ring { const b: Box = [Infinity, Infinity, -Infinity, -Infinity]; for (let i = 0; i < p.length; i += 2) { const y = p[i]!, x = p[i + 1]!; if (y < b[0]) b[0] = y; if (x < b[1]) b[1] = x; if (y > b[2]) b[2] = y; if (x > b[3]) b[3] = x; } return { b, p }; }
/** "lat,lon lat,lon …", as MeteoAlarm draws one, or null when it isn't an outline. */
export function polygon(s: unknown): Ring | null {
  const p: number[] = [];
  for (const pair of str(s).trim().split(/\s+/)) { const [a, o] = pair.split(',').map(Number); if (a === undefined || o === undefined || !Number.isFinite(a) || !Number.isFinite(o) || Math.abs(a) > 90 || Math.abs(o) > 180) return null; p.push(r4(a), r4(o)); }
  return p.length < 8 ? null : ringOf(p);
}
/** GeoJSON's outlines, each ring by itself. (Its points are lon, lat.) */
export function outlineOf(j: unknown): Ring[] {
  const o = rec(j), g = rec(rec(all(o.features)[0]).geometry ?? o.geometry ?? j), rings: Ring[] = [];
  const add = (ring: unknown) => { const pts = all(ring), p: number[] = []; if (pts.length < 4) return; for (const x of pts) { const [lon, lat] = all(x); if (typeof lon !== 'number' || typeof lat !== 'number' || !Number.isFinite(lon) || !Number.isFinite(lat)) return; p.push(r4(lat), r4(lon)); } rings.push(ringOf(p)); };
  if (g.type === 'Polygon') all(g.coordinates).forEach(add); else if (g.type === 'MultiPolygon') all(g.coordinates).forEach((x) => all(x).forEach(add));
  return rings.slice(0, 200);
}
/** An outline made light enough to send: the points that hardly change its shape are left out, and the rest are to about 100 m.
 *  `off` is how many degrees one may be from the line it's left out of, doubled until there are no more than `most`. */
export function simplify(p: number[], off = .004, most = 120): number[] {
  const n = p.length / 2, r3 = (v: number) => Math.round(v * 1000) / 1000; if (n <= 4) return p.map(r3);
  for (let t = off; ; t *= 2) {
    const keep = new Uint8Array(n), todo: [number, number][] = [[0, n - 1]]; keep[0] = keep[n - 1] = 1;
    for (let span = todo.pop(); span; span = todo.pop()) {
      const [a, b] = span, ay = p[2 * a]!, ax = p[2 * a + 1]!, dy = p[2 * b]! - ay, dx = p[2 * b + 1]! - ax, l = Math.hypot(dx, dy); let far = -1, worst = t;
      for (let i = a + 1; i < b; i++) { const y = p[2 * i]! - ay, x = p[2 * i + 1]! - ax, e = l ? Math.abs(dy * x - dx * y) / l : Math.hypot(y, x); if (e > worst) { worst = e; far = i; } }
      if (far >= 0) { keep[far] = 1; todo.push([a, far], [far, b]); }
    }
    const out: number[] = []; for (let i = 0; i < n; i++) if (keep[i]) out.push(r3(p[2 * i]!), r3(p[2 * i + 1]!)); if (out.length / 2 <= most || t > 1) return out;
  }
}
const light = (rings: Ring[]) => rings.slice(0, 12).map((r) => simplify(r.p)).filter((p) => p.length >= 8);
export function inside(lat: number, lon: number, { b, p }: Ring): boolean {
  if (!inBox(lat, lon, b)) return false; let is = false;
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) { const y = p[i]!, x = p[i + 1]!, y2 = p[j]!, x2 = p[j + 1]!; if (y > lat !== y2 > lat && lon < (x2 - x) * (lat - y) / (y2 - y) + x) is = !is; }
  return is;
}
const KM = 111.32;
/** How far a place is from an outline: 0 inside it, else to its nearest edge. */
export function kmFrom(lat: number, lon: number, rings: Ring[]): number {
  let best = Infinity; const wide = KM * Math.cos(lat * Math.PI / 180);
  for (const r of rings) {
    if (inside(lat, lon, r)) return 0;
    for (let i = 0; i + 3 < r.p.length; i += 2) { const ay = (r.p[i]! - lat) * KM, ax = (r.p[i + 1]! - lon) * wide, dy = (r.p[i + 2]! - lat) * KM - ay, dx = (r.p[i + 3]! - lon) * wide - ax, l = dx * dx + dy * dy, t = l ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / l)) : 0; best = Math.min(best, Math.hypot(ax + t * dx, ay + t * dy)); }
  }
  return best;
}

/* ---- what each source says, made one shape ---- */
/** MeteoAlarm's: in force or to come, yellow and above, with where it covers drawn, and not since replaced by another. */
export function shapeMeteoalarm(j: unknown, now: number): Listed[] {
  const alerts = all(rec(j).warnings).map((x) => ({ a: rec(rec(x).alert), uuid: rec(x).uuid })), out: Listed[] = [];
  // (an update names those it's instead of: "sender,identifier,sent …")
  const replaced = new Set(alerts.flatMap(({ a }) => str(a.references).split(/\s+/).flatMap((r) => r.split(',')[1] || [])));
  for (const { a, uuid } of alerts) {
    if (a.status !== 'Actual' || !['Alert', 'Update'].includes(str(a.msgType)) || replaced.has(str(a.identifier))) continue;
    const infos = all(a.info).map(rec), i = infos.find((x) => /^en/i.test(str(x.language))) ?? infos[0]; if (!i) continue;
    const params = all(i.parameter).map(rec), told = (name: string) => params.filter((x) => x.valueName === name).map((x) => String(x.value ?? '')), level = parseInt(told('awareness_level')[0] ?? '', 10), expires = time(i.expires), areas = all(i.area).map(rec);
    if (!expires || Date.parse(expires) <= now || (level !== 2 && level !== 3 && level !== 4) || /^cancel/i.test(str(i.event))) continue;
    const polys = areas.flatMap((x) => all(x.polygon).flatMap((s) => polygon(s) ?? [])); if (!polys.length) continue;
    out.push({ id: String(a.identifier || uuid || '').slice(0, 200), issuer: issuerOf(str(i.senderName)), via: 'MeteoAlarm', event: calm(cut(i.event, 120)) ?? 'Weather warning', level, type: parseInt(told('awareness_type')[0] ?? '', 10) || null,
      headline: cut(leadOf(str(i.headline), str(i.description)), 400), text: cut(i.description, 4000), instruction: cut(i.instruction, 2000), impacts: told('impacts').flatMap((s) => cut(s, 700) ?? []).slice(0, 8),
      onset: time(i.onset) ?? time(i.effective) ?? time(a.sent), expires, url: link(i.web), area: cut(areas.map((x) => str(x.areaDesc)).filter(Boolean).join(', '), 200), polys });
  }
  return out;
}
const SEVERITY: Record<string, Official['level']> = { Extreme: 4, Severe: 3, Moderate: 2, Minor: 2 };
/** The National Weather Service's headlines are in capitals: what's coming is in its "* WHAT..." instead. */
const whatOf = (s: string) => { const t = /\*\s*WHAT\.\.\.([\s\S]*?)(?:\n\s*\n|\n\s*\*|$)/.exec(s)?.[1]?.replace(/\s+/g, ' ').trim(); return t ? cap(t) : null; };
/** Its alerts for a point. (One for a whole forecast zone has no outline.) */
export const shapeNws = (j: unknown, lat: number, lon: number, now: number): Listed[] => all(rec(j).features).map(rec).flatMap((x): Listed[] => {
  const p = rec(x.properties), ends = time(p.ends) ?? time(p.expires); if (p.status !== 'Actual' || !['Alert', 'Update'].includes(str(p.messageType)) || !ends || Date.parse(ends) <= now) return [];
  return [{ id: str(p.id).slice(0, 200), issuer: 'National Weather Service', via: null, event: cut(p.event, 120) ?? 'Weather alert', level: SEVERITY[str(p.severity)] ?? 2, type: null, headline: cut(whatOf(str(p.description)), 400) ?? cut(p.headline, 400), text: cut(p.description, 4000), instruction: cut(p.instruction, 2000), impacts: [],
    onset: time(p.onset) ?? time(p.effective), expires: ends, url: `https://forecast.weather.gov/MapClick.php?lat=${lat}&lon=${lon}`, area: cut(p.areaDesc, 200), polys: x.geometry ? outlineOf(x.geometry) : [] }];
});
const FLOODS: Record<number, [Official['level'], string, string]> = { 1: [4, 'Severe flood warning', 'Severe flooding: danger to life.'], 2: [3, 'Flood warning', 'Flooding is expected: act now.'], 3: [2, 'Flood alert', 'Flooding is possible: be prepared.'] };
/** (its times are UTC, and don't say so) */
const floodTime = (v: unknown) => { const s = str(v); return /^\d{4}-\d\d-\d\dT\d\d:\d\d/.test(s) ? time(/z$|[+-]\d\d:?\d\d$/i.test(s) ? s : `${s}Z`) : null; };
/** The Environment Agency's floods, each with the flood area it's for. One that's no longer in force stays listed a while, as a 4. */
export const shapeEa = (j: unknown): (Listed & { floodArea: string })[] => all(rec(j).items).map(rec).flatMap((x) => {
  const of = FLOODS[Number(x.severityLevel)], id = str(x.floodAreaID); if (!of || !/^[\w-]{1,24}$/.test(id)) return []; const [level, event, headline] = of;
  return [{ id: `ea-${id}-${String(x.severityLevel)}`, issuer: 'Environment Agency', via: null, event, level, type: null, headline, text: cut(x.message, 4000), instruction: null, impacts: [], onset: floodTime(x.timeSeverityChanged) ?? floodTime(x.timeRaised), expires: null,
    url: `https://check-for-flooding.service.gov.uk/target-area/${id}`, area: cut(x.description || rec(x.floodArea).label, 200), polys: [], floodArea: id }];
});

/* ---- asking, and keeping what they say ---- */
const WAIT = 10e3, TTL = 5 * MIN, DOWN = MIN, WEEK = 7 * DAY;
/** How long what a source said last still stands while it isn't answering. */
const LAST = 12 * HOUR;
/** And how long that's as good as checked: a slow minute isn't worth a word to anyone. */
const GOOD = 30 * MIN;
/** How many ms anyone waits for where a flood's drawn, once it's known there is one. */
const OUTLINES = 2500;
/** A row can't be over 2 MB. */
const MOST = 1.5e6;
/** How many new places a day someone signed out may have a service asked about that answers place by place, all of them together, so that they can't wear out our welcome there for everybody. */
const SPOTS = 300;
/** Flood areas close by that are looked at, the worst first: far more than there ever are at once. */
const AREAS = 40;
/** What a source said. `part`: not all of it could be read. `elsewhere`: it's not for it to say. */
interface Heard { list: Listed[]; part?: true; elsewhere?: true }
type Got<T> = { v: T; /** what it said last, a while ago: it isn't answering now */ late?: true };
/** For someone who can't wait long: how many ms, and who sees to it that what comes after that is still kept for whoever asks next. */
export interface Soon { ms: number; later: (p: Promise<unknown>) => void }

/** Kept until it's `fresh` ms old. A source that fails isn't asked again for a minute, so that nobody waits on one that's down. */
async function keep<T>(env: WarnEnv, key: string, now: number, fresh: (v: T) => number, get: () => Promise<T>, { may, soon }: { may?: (() => Promise<boolean>) | undefined; soon?: Soon | undefined } = {}): Promise<Got<T>> {
  if (env.WARN_TTL === '0') return { v: await get() };
  const { results } = await env.DB.prepare('SELECT key, value, until FROM cache WHERE key IN (?1, ?2) AND until > ?3').bind(key, `down:${key}`, now).all<{ key: string; value: string; until: number }>(), had = results.find((r) => r.key === key);
  if (had && had.until - LAST > now) return { v: JSON.parse(had.value) as T };
  const put = async (k: string, value: string, until: number) => { try { await env.DB.prepare('INSERT INTO cache (key, value, until) VALUES (?1, ?2, ?3) ON CONFLICT (key) DO UPDATE SET value = ?2, until = ?3').bind(k, value, until).run(); } catch (e) { broke('warnings:keep', e); } };
  const without = (e: unknown): Got<T> => { if (had) return { v: JSON.parse(had.value) as T, ...(now - (had.until - LAST) > GOOD ? { late: true as const } : {}) }; throw e; };
  if (results.some((r) => r !== had)) return without(new Error('down a moment ago')); if (may && !await may()) return without(new Error('enough new places for a day'));
  // (which source it was is written down, and never the place)
  const who = key.split(':', 2).join(':'), going = async (): Promise<Got<T>> => {
    let v: T; try { v = await get(); } catch (e) { broke(`warnings:${who}`, e); await put(`down:${key}`, '1', now + DOWN); return without(e); }
    const text = JSON.stringify(v), size = new TextEncoder().encode(text).length;
    if (size > MOST) console.error(JSON.stringify({ service: 'core', where: 'warnings:keep', about: 'too big to keep', who, size })); else await put(key, text, now + fresh(v) + LAST);
    return { v };
  };
  return !soon ? going() : await beside(soon, going(), soon.ms) ?? without(new Error('not in time'));
}
/** Whether a stranger may have it asked about a place today: one it's been asked about already, or while there's room for one more. */
const room = async (db: D1Database, name: string, spot: string, now: number) => { const of = `spots:${dayAt('UTC', now)}:${name}`; return !!await db.prepare("INSERT INTO cache (key, value, until) SELECT ?1, '1', ?2 WHERE (SELECT count(*) FROM cache WHERE key > ?3 AND key < ?4) < ?5 OR EXISTS (SELECT 1 FROM cache WHERE key = ?1) ON CONFLICT (key) DO UPDATE SET until = ?2 RETURNING key").bind(`${of}:${spot}`, now + DAY, `${of}:`, `${of};`, SPOTS).first(); };
/** `not`: a 400 or a 404 is its way of saying that a place isn't on its map. */
async function read(url: string, by: AbortSignal, not = false): Promise<unknown> {
  const r = await fetch(url, { headers: { accept: 'application/json', 'user-agent': 'inflite/2 (+https://inflite.ai)' }, signal: by });
  if (not && (r.status === 400 || r.status === 404)) return null; if (!r.ok) throw Object.assign(new Error('not answered'), { status: r.status }); return r.json();
}
/** (an answer without its list is a page saying sorry, not one with nothing in it) */
const listed = (j: unknown, k: string) => { if (!Array.isArray(rec(j)[k])) throw new TypeError('not the list that was asked for'); return j; };
/** All the floods in England, which its service answers for at once far sooner than for one place (that can take longer than anyone waits), and so that it's never
 *  told where anybody is. Each has the middle of its area, from a list that's asked for once a week. Without that list, they're all looked at. */
async function floods(env: WarnEnv, now: number): Promise<Heard> {
  const base = eaOf(env), by = AbortSignal.timeout(WAIT), [j, mid] = await Promise.all([read(`${base}/floods`, by), keep(env, 'floodareas', now, () => WEEK, async () => {
    const found = all(rec(listed(await read(`${base}/floodAreas?_limit=10000`, by), 'items')).items).map(rec).flatMap((x) => typeof x.lat === 'number' && typeof x.long === 'number' && x.notation ? [[str(x.notation), [Math.round(x.lat * 100) / 100, Math.round(x.long * 100) / 100]] as const] : []); if (!found.length) throw new TypeError('no areas'); return Object.fromEntries(found) as Record<string, readonly [number, number]>;
  }).then((g) => g.v, () => null)]);
  return { list: shapeEa(listed(j, 'items')).map((w) => { const c = mid?.[w.floodArea]; return c ? { ...w, mid: [c[0], c[1]] } : w; }) };
}
/** Those of them whose area a place is in or within 3 km of, by its outline. An area reaches a long way from its middle, so that only says which to look at. */
async function floodsNear(env: WarnEnv, { list }: Heard, lat: number, lon: number, now: number, soon?: Soon): Promise<Heard> {
  const far = (w: Listed) => w.mid ? Math.hypot((w.mid[0] - lat) * KM, (w.mid[1] - lon) * KM * Math.cos(lat * Math.PI / 180)) : 0, close = list.filter((w) => far(w) <= LOOK_KM); if (!close.length) return { list: [] };
  // (the box round each one whose outline's been read, so that what's nowhere near isn't read again)
  const had = env.WARN_TTL === '0' ? [] : (await env.DB.prepare("SELECT key, value FROM cache WHERE key IN (SELECT 'floodbox:' || value FROM json_each(?1)) AND until > ?2").bind(JSON.stringify(close.map((w) => w.floodArea)), now).all<{ key: string; value: string }>()).results, boxes = new Map(had.map((r) => [r.key.slice(9), JSON.parse(r.value) as Box])), y = NEAR_KM / KM, x = y / Math.cos(lat * Math.PI / 180);
  const near = close.filter((w) => { const b = boxes.get(w.floodArea!); return !b || inBox(lat, lon, [b[0] - y, b[1] - x, b[2] + y, b[3] + x]); }).sort((a, b) => b.level - a.level || far(a) - far(b)), by = AbortSignal.timeout(WAIT), learnt: [string, Box][] = [];
  const got = await Promise.all(near.slice(0, AREAS).map(async (w): Promise<Listed | null | undefined> => {
    try {
      const { v } = await keep(env, `flood:${w.floodArea}`, now, () => WEEK, async () => { const rings = outlineOf(await read(`${eaOf(env)}/floodAreas/${encodeURIComponent(w.floodArea!)}/polygon`, by)); if (!rings.length) throw new TypeError('no outline'); return rings; }, { soon: soon && { ...soon, ms: Math.min(soon.ms, OUTLINES) } });
      if (!boxes.has(w.floodArea!)) learnt.push([w.floodArea!, v.reduce<Box>((a, { b }) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])], [90, 180, -90, -180])]); return kmFrom(lat, lon, v) <= NEAR_KM ? { ...w, areas: light(v) } : null;
    } catch { return far(w) <= REACH_KM ? undefined : null; }
  }));
  if (learnt.length && env.WARN_TTL !== '0') { const p = env.DB.prepare("INSERT INTO cache (key, value, until) SELECT 'floodbox:' || json_extract(value, '$[0]'), json_extract(value, '$[1]'), ?2 FROM json_each(?1) WHERE true ON CONFLICT (key) DO UPDATE SET value = excluded.value, until = excluded.until").bind(JSON.stringify(learnt), now + WEEK).run().catch((e) => { broke('warnings:keep', e); }); if (soon) soon.later(p); else await p; }
  return { list: got.flatMap((w) => w ?? []), ...(near.length > AREAS || got.includes(undefined) ? { part: true } : {}) };
}

export type Asking = Map<string, Promise<Got<Heard>>>;
/** One in force or to come at a place: with where it covers, for a map, and which source it's from. */
export type Warning = Official & { areas: number[][]; src: string };
/** The warnings at a place, the worst first and then the soonest. `missing`: sources that couldn't be read just now, or not all of them,
 *  so that something may be in force that isn't here. `uncovered`: nothing that's read here speaks for this place. With no source
 *  answering and nothing kept from them, it's refused: that isn't the same as none. `stranger`: nobody's signed in. `asking`: what's been
 *  asked already, for someone looking at several places at once. `soon`: what a slow source said last will do, and else it's missing. */
export async function warningsAt(env: WarnEnv, spot: { lat: number; lon: number }, now: number, { stranger = false, asking = new Map() as Asking, soon }: { stranger?: boolean; asking?: Asking; soon?: Soon | undefined } = {}): Promise<{ warnings: Warning[]; missing: string[]; uncovered: boolean }> {
  const near = (v: number) => Math.round(v * 100) / 100 || 0, lat = near(spot.lat), lon = near(spot.lon), at = `${lat},${lon}`, ttl = env.WARN_TTL ? Number(env.WARN_TTL) * 1000 : TTL;
  const hear = (key: string, get: () => Promise<Heard>, may?: () => Promise<boolean>) => { let p = asking.get(key); if (!p) asking.set(key, p = keep(env, key, now, (h) => h.part ? Math.min(DOWN, ttl) : ttl, get, { may, soon })); return p; };
  // (a service asked place by place is asked for a stranger only while there's room)
  const by = (name: string, get: () => Promise<Heard>) => hear(`feed:${name}:${at}`, get, stranger ? () => room(env.DB, name, at, now) : undefined), asks: [src: string, Promise<Got<Heard>>][] = [];
  for (const [slug, , ...boxes] of FEEDS) if (boxes.some((b) => inBox(lat, lon, b))) asks.push([`meteoalarm:${slug}`, hear(`feed:${slug}`, async () => ({ list: shapeMeteoalarm(listed(await read(`${env.METEOALARM_URL ?? 'https://feeds.meteoalarm.org'}/api/v1/warnings/feeds-${slug}`, AbortSignal.timeout(WAIT)), 'warnings'), now) }))]);
  if (NWS_BOXES.some((b) => inBox(lat, lon, b))) asks.push(['nws', by('nws', async () => { const j = await read(`${env.NWS_URL ?? 'https://api.weather.gov'}/alerts/active?point=${at}`, AbortSignal.timeout(WAIT), true); return j === null ? { list: [], elsewhere: true } : { list: shapeNws(listed(j, 'features'), lat, lon, now) }; })]);
  if (inBox(lat, lon, EA_BOX)) asks.push(['floods', hear('feed:floods', () => floods(env, now)).then(async (g) => ({ ...g, v: await floodsNear(env, g.v, lat, lon, now, soon) }))]);
  const got = await Promise.all(asks.map(async ([src, p]) => { try { const { v, late } = await p; return { src, v, late }; } catch { return { src, v: null, late: undefined }; } }));
  if (got.every((g) => g.v?.elsewhere)) return { warnings: [], missing: [], uncovered: true };
  if (got.every((g) => !g.v)) throw new Refused('source_down', 'Official warnings couldn’t be checked just now. Try again in a few minutes.');
  const seen = new Set<string>(), warnings = got.flatMap(({ src, v }) => (v?.list ?? []).flatMap(({ polys, areas, floodArea: _, mid: __, ...w }): Warning[] => {
    // (some are given out twice over, under two names)
    const same = `${w.issuer}|${w.event}|${w.level}|${w.onset}|${w.expires}|${w.area}`; if ((w.expires && Date.parse(w.expires) <= now) || (src.startsWith('meteoalarm') && !polys.some((r) => inside(spot.lat, spot.lon, r))) || (w.id && seen.has(w.id)) || seen.has(same)) return [];
    seen.add(w.id); seen.add(same); return [{ ...w, areas: areas ?? light(polys), src }];
  })).sort((a, b) => b.level - a.level || Date.parse(a.onset ?? '1970-01-01') - Date.parse(b.onset ?? '1970-01-01'));
  return { warnings, missing: got.flatMap((g) => !g.v || g.late || g.v.part ? [g.src] : []), uncovered: false };
}

/* ---- as they're told ---- */
export const COLOURS = { 2: 'yellow', 3: 'amber', 4: 'red' } as const;
/** Its own name, without a colour that's said beside it. (Where they don't come in colours, it's part of the name: a red flag warning.) */
export const titleOf = (w: Pick<Official, 'event' | 'via'>) => cap(w.via ? w.event.replace(/^(yellow|amber|orange|red)\s+(?=\S)/i, '') : w.event);
/** For a sentence, or a notice: "Amber wind warning", "Flood alert". */
export const nameOf = (w: Pick<Official, 'event' | 'via' | 'level'>) => { const name = titleOf(w).toLowerCase(); return cap(w.via ? `${COLOURS[w.level]} ${name}` : name); };

type Told = Pick<AnswerOf<'weather.get'>, 'warnings' | 'checked' | 'covered' | 'unread'>;
/** At most this many to anyone, the worst first, and how many ms anyone waits for a slow service to say. */
const SHOWN = 12, PATIENCE = 4000;
/** Those at a place, each with what `more` says of it. When they can't be read it says so, and is never refused. */
async function shown<T extends object>(env: Env, spot: { lat: number; lon: number }, now: number, stranger: boolean, later: Soon['later'] | undefined, more: (w: Warning) => T) {
  try {
    const { warnings, missing, uncovered } = await warningsAt(env, spot, now, { stranger, soon: later && { ms: PATIENCE, later } });
    return { checked: !uncovered && !missing.length, covered: !uncovered, ...(missing.length === 1 && missing[0] === 'floods' ? { unread: 'floods' as const } : {}), warnings: warnings.slice(0, SHOWN).map((w) => ({ id: w.id, title: titleOf(w), level: COLOURS[w.level], from: iso(w.onset ? Date.parse(w.onset) : now), ...(w.expires ? { to: iso(Date.parse(w.expires)) } : {}), ...(w.issuer ? { issuer: w.issuer } : {}), ...(w.url?.startsWith('https:') && URL.canParse(w.url) ? { url: w.url } : {}), ...more(w) })) };
  } catch (e) { if (!(e instanceof Refused)) broke('warnings', e); return { warnings: [], checked: false, covered: true }; }
}
/** As the weather screen shows them: they never take the forecast with them, or keep it waiting long. */
export const warningsFor = (env: Env, spot: { lat: number; lon: number }, now: number, purse: Purse, later?: Soon['later']): Promise<Told> => shown(env, spot, now, purse === 'out', later, (w) => ({ text: cut(w.text, 2000) ?? w.headline ?? '', ...(w.area ? { area: w.area } : {}), ...(w.instruction ? { advice: w.instruction } : {}) }));
/** The same, once it's known what clocks the place is on. A box round one country takes in some of the next, where none in force would
 *  only mean that nobody who'd know was asked. (Out at sea the clocks don't say whose it is.) */
export const onClocks = (w: Told, zone: string): Told => w.warnings.length || !w.covered || /^(UTC|GMT|Etc\/)/.test(zone) || NWS_ZONES.test(zone) || FEEDS.some(([, zones]) => zones.test(zone)) ? w : { ...w, checked: false, covered: false };

export const warningViews: Pick<Handlers<'core', Env>, 'weather.warnings'> = {
  'weather.warnings': (c) => shown(c.env, c.query, +c.now, !c.actor, c.later, (w) => ({ areas: w.areas })),
};
