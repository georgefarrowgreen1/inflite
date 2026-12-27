// What someone is to be told of the weather where they've asked to be: rain on its way, the sun coming out on
// their solar panels, and official warnings, new ones and ones made worse. Core says what's so. Whether it's a good time to say it is live's (services/live/src/notices.ts).
//
// What's offered is written down in `weather_told` and offered again, by the same id, until live says it has it. A source that
// can't be read is never taken for one with nothing to say: nothing is called off while one is missing.
//   told     null: not taken yet. A time: when it was. 0: taken, but never named in a notice of its own
//   offered  0: never offered, being in force when they turned the place on, or only said again by whoever gave it out
//   level    0: it was lifted, so another of its kind is news
import { blend, heaviness, isSnowCode, type Quarter, type Radar } from '@inflite/radar/point.ts';
import { Refused, type AnswerOf } from '@inflite/contract';
import { iso, type Handlers } from '@inflite/server';
import { broke, type Env } from '../env.ts';
import { during } from '../views/morning.ts';
import { cap, clip, sentence } from '../views/say.ts';
import { DAY, HOUR, MIN, dayAt, startOf, timeAt } from '../views/when.ts';
import { choseAny, chosenBy, type Place } from './choices.ts';
import { apart, forecast, type Forecast } from './forecast.ts';
import { radarFor, type Look } from './radar-point.ts';
import { FALLS, QUARTER } from './say.ts';
import { byPlace, nextLook, saySun, sunOn, sunSoon, sunUntil, type Roof } from './solar.ts';
import { COLOURS, nameOf, titleOf, warningsAt, type Asking, type Official, type Warning } from './warnings.ts';

type Notice = AnswerOf<'weather.notices'>['notices'][number];
interface Row { id: string; place: string; kind: 'rain' | 'warn' | 'base' | 'sun'; what: string | null; level: number | null; offered: number; told: number | null; until: number }
/** how far ahead rain is told of; the least worth telling, in mm an hour; how long before it's told of there again; how long a notice of it is any use */
const AHEAD = HOUR, LEAST = .4, GAP = 3 * HOUR, RAIN_LASTS = 30 * MIN;
/** how long a notice of a warning is any use, at most, though one that waits for the quiet hours to end has longer; how long a slow service is waited for; how often to look */
const WARN_LASTS = 12 * HOUR, PATIENCE = 8000, RAINS = 10 * MIN, WARNS = 15 * MIN, EVER = Date.parse('9999-01-01T00:00:00Z');

/* ---- rain ---- */
export interface Fall { from: number; /** null: not in the next few hours */ to: number | null; /** mm an hour */ peak: number; snow: boolean }
/** The next to start within the hour that's worth a notice, or null when it's falling there now. The radar leads where it sees, and what the forecast has by the quarter hour follows it. */
export function comingRain(soon: Forecast['soon'], radar: Radar | null, now: number): Fall | null {
  const all: Quarter[] = soon.map((s) => ({ t: Date.parse(s.at), precip: s.mm, code: s.mm < FALLS ? 3 : s.snow ? 73 : 61 })), q = (radar ? blend(all, radar.steps, radar.at) as Quarter[] : all).filter((x) => x.t + QUARTER > now), wet = (x?: Quarter) => (x?.precip ?? 0) >= FALLS;
  if (wet(q[0])) return null;
  for (let i = 1; i < q.length; i++) {
    if (q[i]!.t > now + AHEAD) return null; if (!wet(q[i])) continue;
    // (it's over at the first dry half hour)
    let j = i; while (j < q.length && (wet(q[j]) || wet(q[j + 1]))) j++; const its = q.slice(i, j), peak = Math.max(...its.map((x) => (x.precip ?? 0) * 4));
    if (peak >= LEAST) return { from: q[i]!.t, to: q[j]?.t ?? null, peak, snow: its.some((x) => isSnowCode(x.code)) }; i = j;
  }
  return null;
}
/** "Heavy rain in about 25 min", and "Home: around 14:10, clearing around 15:00." */
export function sayFall(f: Fall, label: string, zone: string, now: number): Pick<Notice, 'title' | 'body'> {
  const min = Math.round((f.from - now) / MIN / 5) * 5, what = f.snow ? 'Snow' : ['Light rain', 'Rain', 'Heavy rain'][heaviness(f.peak) - 1]!;
  return { title: `${what} in ${min <= 5 ? 'a few minutes' : min >= 60 ? 'about an hour' : `about ${min} min`}`, body: `${clip(label, 60)}: around ${timeAt(zone, f.from)}${f.to ? `, clearing around ${timeAt(zone, f.to)}` : ''}.` };
}
async function rainAt(env: Env, p: Place, had: Row[], look: Look, now: number): Promise<{ notice: Notice; row: Row } | null> {
  const last = had.filter((r) => r.kind === 'rain' && r.place === p.key && r.offered > now - GAP).sort((a, b) => b.offered - a.offered)[0]; if (last && last.told !== null) return null;
  const [f, radar] = await Promise.all([forecast(env, p, now, 'rain'), look(p)]), fall = comingRain(f.soon, radar, now); if (!fall) return null;
  const id = last?.id ?? `rain:${p.key}:${fall.from}`;
  return { row: { id, place: p.key, kind: 'rain', what: null, level: null, offered: now, told: null, until: now + GAP }, notice: { id, ...sayFall(fall, p.label, f.zone, now), url: `/weather/map${p.key === 'home' ? '' : `?place=${encodeURIComponent(p.key)}`}`, tag: `rain:${p.key}`.slice(0, 80), until: iso(Math.min(fall.from, now + RAIN_LASTS)), urgent: false } };
}

/* ---- the sun on their panels ---- */
/** Twice a day at most, and once for a spell, however the forecast moves it: `what` is when the one that's been told of ends. */
async function sunAt(env: Env, roofs: Roof[], places: Place[], had: Row[], now: number): Promise<{ notice: Notice; row: Row } | null> {
  const [r] = roofs, spot = `${r!.lat},${r!.lon}`, { zone, days } = await sunOn(env, roofs, now, 'rain'), s = sunSoon(days[0], now); if (!s) return null;
  const its = had.filter((x) => x.kind === 'sun' && x.place === spot && x.offered >= startOf(zone, dayAt(zone, now))), waiting = its.find((x) => x.told === null); if (its.some((x) => x.told !== null && s.from < Number(x.what)) || its.filter((x) => x.told !== null).length > 1) return null;
  const id = waiting?.id ?? `sun:${spot}:${s.from}`, near = places.filter((p) => apart(p, r!) <= 2), at = near.find((p) => p.key === 'home') ?? near[0], to = at ? at.key === 'home' ? '' : `?place=${encodeURIComponent(at.key)}` : `?${new URLSearchParams({ lat: String(r!.lat), lon: String(r!.lon), label: r!.place })}`;
  return { row: { id, place: spot, kind: 'sun', what: String(s.to), level: null, offered: now, told: null, until: now + DAY }, notice: { id, ...saySun(s, days[0]!.best, at?.label ?? r!.place, zone, now), url: `/weather${to}`, tag: `sun:${spot}`, until: iso(sunUntil(s)), urgent: false } };
}

/* ---- warnings ---- */
/** MeteoAlarm's own numbers, and otherwise the words of its name. */
const KINDS: Record<number, string> = { 1: 'wind', 2: 'snow', 3: 'storm', 4: 'fog', 5: 'heat', 6: 'cold', 7: 'coast', 8: 'fire', 9: 'avalanche', 10: 'rain', 12: 'flood', 13: 'rain' };
const WORDS: [RegExp, string][] = [[/tornado|thunder|lightning/, 'storm'], [/flood/, 'flood'], [/frost|freez/, 'frost'], [/snow|blizzard|winter|\bice|icy|sleet/, 'snow'], [/hurricane|tropical|typhoon|wind|gale|storm/, 'wind'], [/rain/, 'rain'], [/heat/, 'heat'], [/cold|chill/, 'cold'], [/fog|smoke|dust|visibility/, 'fog'], [/fire|red flag/, 'fire'], [/avalanche/, 'avalanche']];
/** What it's a warning of. Another of the same, no worse, is only the first said again. */
export function subjectOf(w: Pick<Official, 'type' | 'event' | 'via'>): string { const name = titleOf(w).toLowerCase(); return KINDS[w.type ?? 0] ?? WORDS.find(([re]) => re.test(name))?.[1] ?? (name.replace(/[^a-z0-9]+/g, '-').slice(0, 30) || 'other'); }
const warnTag = (place: string, what: string) => `warn:${place}:${what}`.slice(0, 80);
export interface News { rows: Row[]; /** the worst of what's new, how many more there are, and whether it's an old one made worse */ first: { id: string; w: Warning; what: string; raised: boolean } | null; more: number; over: string[] }
/** What's new at a place, given what's in force there (the worst first) and what they've been told. */
export function newsAt(place: string, { warnings, missing }: { warnings: Warning[]; missing: string[] }, all: Row[], now: number): News {
  const its = all.filter((r) => r.place === place), base = its.find((r) => r.kind === 'base'), rows = its.filter((r) => r.kind === 'warn'), whole = !missing.length, write: Row[] = [], of = warnings.filter((w) => w.id).map((w) => ({ w, what: subjectOf(w), id: `warn:${place}:${w.id}:${w.level}` }));
  const until = (w: Warning) => Math.max(now + DAY, w.expires ? Date.parse(w.expires) : 0), row = (o: (typeof of)[number], x: Partial<Row> = {}): Row => ({ id: o.id, place, kind: 'warn', what: o.what, level: o.w.level, offered: 0, told: 0, until: until(o.w), ...x });
  // (what's in force when they turn a place on is on the screen in front of them, so it isn't news. Nor is what a source has when it's first heard from, if that's within the hour)
  const unheard = !base ? null : base.offered > now - HOUR ? (base.what ?? '').split(' ').filter(Boolean) : []; if (!unheard) write.push({ id: `base:${place}`, place, kind: 'base', what: missing.join(' '), level: null, offered: now, told: 0, until: EVER });
  else { const still = unheard.filter((s) => missing.includes(s)); if (still.length < unheard.length) write.push({ ...base!, what: still.join(' ') }); }

  // the notice last given of each kind here, and whether it's still so: one that was lifted, or is another colour now, isn't
  const last = new Map<string, Row>(), over: string[] = [], again = new Set<number>(), lifted = new Set<Row>();
  for (const r of rows) if (r.told !== 0 && r.offered > now - DAY && r.offered >= (last.get(r.what!)?.offered ?? 0)) last.set(r.what!, r);
  if (whole) {
    for (const [what, r] of last) if (!of.some((o) => o.what === what && o.w.level === r.level)) { over.push(warnTag(place, what)); if (r.level === 2) again.add(r.offered); }
    for (const r of rows) if (r.level && !of.some((o) => o.what === r.what)) { lifted.add(r); write.push({ ...r, level: 0 }); }
  }
  const alive = rows.filter((r) => r.level && !lifted.has(r)), said = new Map<string, number>(), fresh: { o: (typeof of)[number]; raised: boolean; id: string }[] = [];
  for (const o of of) {
    // (one that was only "1 more" in a notice that never came, since what it was about was lifted, is still to be told)
    const mine = alive.find((r) => r.id === o.id || r.id.startsWith(`${o.id}:`)), uncounted = mine?.told === 0 && again.has(mine.offered), before = Math.max(0, ...alive.filter((r) => r.what === o.what && r.told !== null && r !== mine).map((r) => r.level!));
    if (unheard === null || unheard.includes(o.w.src)) { if (!mine || mine.told === null) write.push(row(o, { id: mine?.id ?? o.id })); continue; }
    if (mine && mine.told !== null && !uncounted) { if (mine.until < (o.w.expires ? Date.parse(o.w.expires) : now + DAY / 4)) write.push({ ...mine, until: until(o.w) }); continue; }
    if (before >= o.w.level) { write.push(row(o, { id: mine?.id ?? o.id })); continue; }
    if ((said.get(o.what) ?? 0) >= o.w.level) { write.push(row(o, { id: mine?.id ?? o.id, offered: now })); continue; }
    // (the very one that was lifted, back again, is told of as another would be)
    said.set(o.what, o.w.level); fresh.push({ o, raised: before > 0, id: mine?.id ?? (rows.some((r) => r.id === o.id) ? `${o.id}:${now}` : o.id) });
  }
  for (const f of fresh) write.push(row(f.o, { id: f.id, offered: now, told: null }));
  const [f] = fresh; return { rows: write, first: f ? { id: f.id, w: f.o.w, what: f.o.what, raised: f.raised } : null, more: Math.max(0, fresh.length - 1), over: over.filter((t) => t !== (f && warnTag(place, f.o.what))) };
}
/** "Raised to amber: wind warning", and "Home: Met Office. From 03:00 to 15:00 tomorrow. Strong winds may cause some disruption." `waits`: they'll have it later, when tomorrow may be another day. */
export function sayWarning({ w, raised }: Pick<NonNullable<News['first']>, 'w' | 'raised'>, more: number, label: string, zone: string, now: number, waits = false): Pick<Notice, 'title' | 'body'> {
  const name = raised && w.via ? `Raised to ${COLOURS[w.level]}: ${titleOf(w).toLowerCase()}` : nameOf(w), what = w.headline ?? w.text;
  return { title: `${clip(name, 180)}${more ? ` (and ${more} more)` : ''}`, body: clip(`${clip(label, 60)}: ${[w.issuer, cap(during(w, zone, now, waits).trim()) || 'In force now', what && sentence(what)].filter(Boolean).map((s) => sentence(s!)).join(' ')}`, 240) };
}
async function warnedAt(env: Env, p: Place, had: Row[], now: number, asking: Asking, later: (x: Promise<unknown>) => void, mine: string, held: boolean): Promise<{ notice: Notice | null; rows: Row[]; over: string[] }> {
  const { rows, first, more, over } = newsAt(p.key, await warningsAt(env, p, now, { asking, soon: { ms: PATIENCE, later } }), had, now); if (!first) return { notice: null, rows, over };
  // (as the clocks there have it, which is what the page it opens says. Their home is on their own)
  const { w, id, what } = first, waits = held && w.level < 3, zone = p.key === 'home' ? mine : await forecast(env, p, now, 'rain').then((f) => f.zone, () => mine), to = new URLSearchParams({ ...p.key === 'home' ? {} : { place: p.key }, warning: w.id }).toString();
  return { rows, over, notice: { id, ...sayWarning(first, more, p.label, zone, now, waits), url: `/weather?${to.length > 480 ? p.key === 'home' ? '' : `place=${p.key}` : to}`, tag: warnTag(p.key, what), until: iso(Math.min(w.expires ? Date.parse(w.expires) : EVER, now + (waits ? DAY : WARN_LASTS))), urgent: w.level > 2 } };
}

/** Live has these. What a notice counted as more, it has told them of too. */
const taken = (db: D1Database, account: string, ids: string[], now: number) => db.prepare(`UPDATE weather_told SET told = CASE WHEN id IN (SELECT value FROM json_each(?2)) THEN ?3 ELSE 0 END WHERE account = ?1 AND told IS NULL AND (id IN (SELECT value FROM json_each(?2))
  OR kind = 'warn' AND EXISTS (SELECT 1 FROM weather_told l WHERE l.account = ?1 AND l.kind = 'warn' AND l.place = weather_told.place AND l.offered = weather_told.offered AND l.id IN (SELECT value FROM json_each(?2))))`).bind(account, JSON.stringify(ids), now);
const write = (db: D1Database, account: string, rows: Row[]) => rows.map((r) => db.prepare('INSERT INTO weather_told (account, id, place, kind, what, level, offered, told, until) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9) ON CONFLICT (account, id) DO UPDATE SET what = ?5, level = ?6, offered = ?7, told = ?8, until = ?9').bind(account, r.id, r.place, r.kind, r.what, r.level, r.offered, r.told, r.until));

export const weatherNoticeViews: Pick<Handlers<'core', Env>, 'weather.notices'> = {
  async 'weather.notices'(c) {
    const { env, actor, body: { told, rain } } = c, db = env.DB, now = +c.now, me = actor.account;
    await db.batch([...told.length ? [taken(db, me, told, now)] : [], db.prepare('DELETE FROM weather_told WHERE until < ?1').bind(now)]);
    const [{ results: had }, any] = await Promise.all([db.prepare('SELECT id, place, kind, what, level, offered, told, until FROM weather_told WHERE account = ?1').bind(me).all<Row>(), choseAny(db, me)]);
    // (somewhere they've turned off since: what's still waiting to be told of it isn't wanted)
    const off = (on: string[]) => [...new Set(had.filter((r) => r.kind === 'warn' && r.told !== 0 && r.offered > now - DAY && !on.includes(r.place)).map((r) => warnTag(r.place, r.what!)))]; if (!any) return { notices: [], over: off([]), next: null };
    const { choices, places, unsure } = await chosenBy(env, actor, now), at = (keys: string[]) => places.filter((p) => keys.includes(p.key)), wet = rain ? at(choices.rain) : [], warn = at(choices.warn), look = radarFor(env, now), asking: Asking = new Map(), rows: Row[] = [], notices: Notice[] = [], over = off(choices.warn), roofs = rain && choices.sun ? byPlace(choices.roofs) : [];
    // (one place that can't be read takes nothing from the rest. It's looked at again in a few minutes)
    const quietly = (e: unknown) => { if (!(e instanceof Refused)) broke('weather:notices', e); return null; };
    const [warned, rains, suns] = await Promise.all([Promise.all(warn.map((p) => warnedAt(env, p, had, now, asking, c.later, actor.zone, !rain).catch(quietly))), Promise.all(wet.map((p) => rainAt(env, p, had, look, now).catch(quietly))), Promise.all(roofs.map((g) => sunAt(env, g, places, had, now).catch(quietly)))]);
    for (const w of warned) if (w) { rows.push(...w.rows); over.push(...w.over); if (w.notice) notices.push(w.notice); } for (const r of [...rains, ...suns]) if (r) { rows.push(r.row); notices.push(r.notice); }
    if (rows.length) await db.batch(write(db, me, rows));
    const looks = [...wet.length || unsure ? [now + RAINS] : [], ...warn.length ? [now + WARNS] : [], ...roofs.map(([r]) => nextLook(now, r!))];
    return { notices, over, next: looks.length ? iso(Math.min(...looks)) : null };
  },
};
