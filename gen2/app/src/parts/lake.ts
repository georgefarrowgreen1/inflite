// The lake, in each light and weather it's drawn in: tools/build.mjs puts the pictures' addresses here. Only the one there is now is ever asked for.
import type { View } from './days.ts';
import { HOUR, MIN, daysFrom, instantOn } from './words.ts';

/* ---- the lake, in the light and weather there is ---- */
export type Light = 'dawn' | 'day' | 'cloud' | 'rain' | 'sunset' | 'night' | 'snow' | 'fog';
export const LIGHT: Record<Light, string> = { dawn: 'A mountain lake at sunrise', day: 'A mountain lake on a clear day', cloud: 'A mountain lake under cloud', rain: 'A mountain lake in the rain', sunset: 'A mountain lake at sunset', night: 'A mountain lake by moonlight', snow: 'A mountain lake in the snow', fog: 'A mountain lake in fog' };
export type Weather = NonNullable<View['weather']>; export type Hour = Weather['hours'][number];
/** The hour it is now, where that's known. */
export const hourNow = (w: Weather | null | undefined, now: number): Hour | undefined => w?.hours.find((h) => { const t = Date.parse(h.at); return t <= now && now < t + HOUR; });
/** When it gets light and dark. Where the forecast doesn't say, or there isn't one, it's near enough for a picture: as it is over a year halfway up the world. */
export function sunOf(w: Weather | null | undefined, zone: string, day: string): [up: number, down: number] {
  const d = w?.day; if (d?.sunrise && d.sunset) return [Date.parse(d.sunrise), Date.parse(d.sunset)];
  const long = 12 - 4.2 * Math.cos((daysFrom(`${day.slice(0, 4)}-01-01`, day) + 10) / 365.25 * 2 * Math.PI), noon = Date.parse(instantOn(zone, day, long > 12.4 ? '13:00' : '12:00')); return [noon - long / 2 * HOUR, noon + long / 2 * HOUR];
}
/** Which picture it has. `seen`: false when they've hidden the weather, so that it only says what time of day it is. */
export function lightOf(w: Weather | null | undefined, now: number, zone: string, day: string, seen = true): Light {
  const [up, down] = sunOf(w, zone, day), h = seen ? hourNow(w, now) : undefined, dark = now < up - 40 * MIN || now > down + 40 * MIN; if (h && (h.rain || h.sky === 'rain' || h.sky === 'storm') && h.sky !== 'snow') return 'rain';
  if (dark) return 'night'; if (h?.sky === 'snow' || h?.sky === 'fog') return h.sky; if (h?.sky === 'cloud') return 'cloud';
  return now < up + HOUR ? 'dawn' : now > down - HOUR ? 'sunset' : 'day';
}

/* ---- its pictures ---- */
declare const LAKE_FILES: /** as JSON */ string | null | undefined;
const files = typeof LAKE_FILES === 'string' ? JSON.parse(LAKE_FILES) as Partial<Record<Light, string>> : {};
export const lakeOf = (light: Light): string | undefined => files[light];
