// The weather along a way, for a day: every hour of it at up to six places, so that the device can try each start itself.
import { Refused, type AnswerOf } from '@inflite/contract';
import { apart, decode, simpler, type Line } from '@inflite/fit/route/line.ts';
import { hourAt, spots as spotsOf, wind, type Wind } from '@inflite/fit/route/sample.ts';
import { iso, type Context, type Handlers } from '@inflite/server';
import { broke, type Env } from '../env.ts';
import { CREDIT, atNow, forecast, type Forecast } from '../weather/forecast.ts';
import { warningViews } from '../weather/warnings.ts';
import { addDays, dayAt, startOf } from './when.ts';

type C = Context<'routes.along', Env>; type Spot = C['body']['spots'][number]; type Along = AnswerOf<'routes.along'>; type Warning = Along['warnings'][number];
/** The square a forecast is for (forecast.ts keeps them by the same). Two that ask at once would each find nothing kept. */
const squareOf = (s: Spot) => [s.lat, s.lon].map((v) => Math.round(v / .05)).join();
const WORST = { red: 0, amber: 1, yellow: 2 } as const;

/** Those at one place, as Weather says them, with where each covers. They never take the forecast with them. */
async function warningsAt(c: C, { lat, lon }: Spot): Promise<Warning[]> {
  try { return (await warningViews['weather.warnings']({ ...c, query: { lat, lon } } as unknown as Context<'weather.warnings', Env>)).warnings; } catch (e) { if (!(e instanceof Refused)) broke('along.warnings', e); return []; }
}

type Sky = AnswerOf<'routes.sky'>['ways'][number];
/** What one way meets, going by a few places along it, to about a kilometre. */
function skyOf(way: Context<'routes.sky', Env>['body']['ways'][number], start: number, line: Line, all: { at: number; hours: Along['spots'][number]['hours'] }[]): Sky {
  if (!all.length) return null;
  const n = Math.max(2, Math.ceil(way.minutes / 15) + 1), hours = Array.from({ length: n }, (_, i) => hourAt(all, way.distance * i / (n - 1), start + way.minutes * 60e3 * i / (n - 1))).filter((h) => h !== null), each = wind(line, all, start, way.minutes); if (hours.length * 2 < n || !each.length) return null;
  const sum = (of: Wind[], what: (x: Wind) => number) => of.reduce((m, x) => m + what(x) * (x.to - x.from), 0), long = (of: Wind[]) => sum(of, () => 1), far = (is: Wind['is']) => long(each.filter((x) => x.is === is)), half = each.filter((x) => x.from >= way.distance / 2), temps = hours.map((h) => h.temp), wet = hours.filter((h) => h.rain).length, blows: NonNullable<Sky>['blows'] = [];
  for (const x of each) if (blows.at(-1)?.is === x.is) blows.at(-1)!.to = x.to; else blows.push({ to: x.to, is: x.is });
  return { blows, far: { against: far('against'), across: far('across'), behind: far('behind') }, home: sum(half, (x) => x.against) / (long(half) || 1), wind: Math.round(sum(each, (x) => x.wind) / long(each)), gust: Math.round(Math.max(...hours.map((h) => h.gust ?? h.wind))), low: Math.round(Math.min(...temps)), high: Math.round(Math.max(...temps)), rain: wet ? wet === hours.length ? 'all' : 'some' : hours.some((h) => (h.chance ?? 0) >= 40) ? 'maybe' : 'none', whole: hours.length === n };
}

export const alongViews: Pick<Handlers<'core', Env>, 'routes.along' | 'routes.sky'> = {
  async 'routes.sky'(c) {
    // (all of them in one go, as ways from one place share most of their weather)
    const start = Date.parse(c.body.starts), ways = c.body.ways.map((way) => { const line = simpler(decode(way.line), 15); return { way, line, at: spotsOf(line) }; }), spots = ways.flatMap((w) => w.at.map(({ lat, lon }) => ({ lat, lon }))); if (!spots.length) return { ways: ways.map(() => null) };
    const along = await alongViews['routes.along']({ ...c, body: { day: dayAt(c.body.zone, start), spots } } as unknown as C).catch((e) => { if (!(e instanceof Refused)) broke('along.sky', e); return null; }); let n = 0;
    return { ways: ways.map(({ way, line, at }) => skyOf(way, start, line, at.map((s) => ({ at: s.at, hours: along?.spots[n++]?.hours ?? [] })))) };
  },
  async 'routes.along'(c) {
    const now = +c.now, { day, spots } = c.body, asking = new Map<string, Promise<Forecast | null>>();
    // (put right by one record, the start's, all along it: a step where another airport takes over would look like weather)
    const at = (s: Spot) => { const k = squareOf(s); let p = asking.get(k); if (!p) asking.set(k, p = forecast(c.env, s, now, 'in', { like: spots[0]!, later: c.later }).then((f) => atNow(f, now)).catch((e) => { if (!(e instanceof Refused)) broke('along', e); return null; })); return p; };
    // (there and back ends where it began, and the furthest place is the one that may have other weather)
    const start = spots[0]!, far = spots.reduce((a, b) => apart([start.lat, start.lon], [b.lat, b.lon]) > apart([start.lat, start.lon], [a.lat, a.lon]) ? b : a), places = [...new Map([start, far, spots.at(-1)!].map((s) => [`${s.lat.toFixed(2)},${s.lon.toFixed(2)}`, s])).values()];
    const [all, warned] = await Promise.all([Promise.all(spots.map(at)), Promise.all(places.map((s) => warningsAt(c, s)))]), had = all.filter((f): f is Forecast => !!f?.days.length), zone = had[0]?.zone, until = had[0]?.days.at(-1)?.date;
    if (!zone || !until) throw new Refused('source_down', 'The forecast isn’t answering. Try again in a few minutes.');
    const told = { day, zone, until, updated: iso(Math.min(...had.map((f) => f.updated))), credit: CREDIT };
    if (!had.some((f) => f.days.some((d) => d.date === day))) return { ...told, spots: [], warnings: [] };
    const from = startOf(zone, day), end = startOf(zone, addDays(day, 1)), once = new Map(warned.flat().map((w) => [w.id, w]));
    return {
      ...told, spots: all.map((f) => { const d = f?.days.find((x) => x.date === day); return { ...(d?.sunrise && { rise: d.sunrise }), ...(d?.sunset && { set: d.sunset }), hours: f?.hours.filter((h) => dayAt(zone, Date.parse(h.at)) === day) ?? [] }; }),
      warnings: [...once.values()].filter((w) => Date.parse(w.from) < end && (!w.to || Date.parse(w.to) > from)).sort((a, b) => WORST[a.level] - WORST[b.level] || Date.parse(a.from) - Date.parse(b.from)),
    };
  },
};
