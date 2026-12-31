// Weather, for a place or for home. What it's made of is in ../weather: the forecast, the words, the places and the
// warnings. A day, an item and a rule take what they need of it from here.
import { Refused, type ItemData } from '@inflite/contract';
import { iso, type Context } from '@inflite/server';
import type { Env } from '../env.ts';
import { visible } from '../spaces.ts';
import { purseFor } from '../weather/budget.ts';
import { CREDIT, around, atNow, forecast, renewAhead, sureOf, why, type Spot } from '../weather/forecast.ts';
import { groundAt } from '../weather/ground.ts';
import { find, homeOf, placesOf } from '../weather/places.ts';
import { METRIC, QUARTER, sayHours } from '../weather/say.ts';
import { onClocks, warningViews, warningsFor } from '../weather/warnings.ts';
import { HOUR, dayAt } from './when.ts';
export { CREDIT, agree, airOf, atNow, forecast, hourAt, oldSince, seaOf, shape, why, type Forecast, type Hour, type Sky, type Spot } from '../weather/forecast.ts';
export { homeOf, weatherFor } from '../weather/places.ts';
import { recordFor, recordView } from '../weather/record.ts';
export { outdoors, sayHours, spells, strip, type Said } from '../weather/say.ts';

export const weatherViews = {
  ...recordView,
  ...warningViews,
  'weather.get': async (c: Context<'weather.get', Env>) => {
    const now = +c.now, q = c.query; let spot: Spot | null = null, theirs = false;
    if ((q.lat === undefined) !== (q.lon === undefined)) throw new Refused('bad_request', 'A place needs both a latitude and a longitude.', { field: 'lat' });
    if (q.lat !== undefined && q.lon !== undefined) spot = { lat: q.lat, lon: q.lon, label: q.label ?? 'Here' };
    else if (q.place) {
      const spaces = c.actor ? await visible(c.env.DB, c.actor) : [], row = spaces.length ? await c.env.DB.prepare("SELECT title, space, data FROM items WHERE id = ?1 AND type = 'place' AND deleted IS NULL").bind(q.place).first<{ title: string; space: string; data: string }>() : null;
      if (!row || !spaces.includes(row.space)) throw new Refused('not_found', 'That place isn’t here any more.');
      const d = JSON.parse(row.data) as ItemData['place']; spot = { lat: d.lat, lon: d.lon, label: q.label ?? row.title }; theirs = !!d.saved;
    } else { spot = await homeOf(c.env, c.actor, now); theirs = !!spot; }
    // (nobody signed in, or no home yet: roughly where they're asking from, as the front door has it)
    if (!spot && c.place) { const near = (await find(c.env, c.place.split(',')[0]!, now, purseFor(c.actor)).catch(() => []))[0]; if (near) spot = { lat: near.lat, lon: near.lon, label: near.label }; }
    if (!spot) throw new Refused('cannot', 'Choose a place to see its weather.', { field: 'place' });
    const purse = purseFor(c.actor, theirs), [f, w, { sure, ...rest }, ground] = await Promise.all([forecast(c.env, spot, now, purse, { later: c.later }).then((x) => atNow(x, now)), warningsFor(c.env, spot, now, purse, c.later), around(c, spot, now, purse), groundAt(c.env, spot, now, purse, c.later)]); c.later(recordFor(c.env, spot, now, purse));
    const today = dayAt(f.zone, now), ahead = f.hours.filter((h) => Date.parse(h.at) + HOUR > now), left = ahead.filter((h, i) => dayAt(f.zone, Date.parse(h.at)) === today || i < 6);
    return { place: spot.label, lat: spot.lat, lon: spot.lon, zone: f.zone, temp: q.temp ?? c.actor?.units?.temp ?? METRIC.temp, say: sayHours(left, false, { temp: q.temp ?? c.actor?.units?.temp ?? METRIC.temp, speed: q.speed ?? c.actor?.units?.speed ?? METRIC.speed }, f.soon), why: why(f, c.actor?.units), now: f.now, hours: q.day ? f.hours.filter((h) => dayAt(f.zone, Date.parse(h.at)) === q.day) : ahead.slice(0, 48), soon: f.soon.filter((x) => Date.parse(x.at) + QUARTER > now).slice(0, 16),
      days: f.days.filter((d) => d.date >= today).map((d) => sureOf(f, d, sure)), ...rest, ...onClocks(w, f.zone), updated: iso(f.updated), ...f.corrected ? { corrected: true as const } : {}, ...ground, credit: CREDIT };
  },
  'weather.ahead': (c: Context<'weather.ahead', Env>) => renewAhead(c.env, +c.now),
  'weather.places': placesOf,
  'weather.find': async (c: Context<'weather.find', Env>) => ({ places: await find(c.env, c.query.q, +c.now, purseFor(c.actor)) }),
};
