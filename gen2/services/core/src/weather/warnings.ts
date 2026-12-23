// Official warnings: those in force at a spot, and where each covers. They come through the first generation, which reads
// the weather services.
import type { AnswerOf } from '@inflite/contract';
import { gen1Json, iso, notYet, type Handlers } from '@inflite/server';
import type { Env } from '../env.ts';
import { cap } from '../views/say.ts';
import { DAY, MIN } from '../views/when.ts';
import type { Purse } from './budget.ts';
import { kept } from './forecast.ts';

type Warnings = Pick<AnswerOf<'weather.get'>, 'warnings' | 'checked' | 'covered'>;
/** `_purse`: who it's for, for when the services are asked from here. */
export async function warningsFor(env: Env, spot: { lat: number; lon: number }, now: number, _purse: Purse): Promise<Warnings> {
  type Raw = { warnings?: Record<string, unknown>[]; missing?: unknown[]; uncovered?: boolean };
  const lat = spot.lat.toFixed(1), lon = spot.lon.toFixed(1), time = (v: unknown) => { const t = typeof v === 'string' ? Date.parse(v) : NaN; return Number.isNaN(t) ? null : t; }, word = (v: unknown, most: number) => typeof v === 'string' && v.trim() ? v.trim().slice(0, most) : undefined;
  try {
    const all = await kept(env.DB, `warn2:${lat},${lon}`, now, 10 * MIN, 0, async (): Promise<Warnings> => {
      const r = await gen1Json<Raw>(env, null, 'weather', `/api/weather/warnings?lat=${spot.lat.toFixed(2)}&lon=${spot.lon.toFixed(2)}`);
      return { checked: !r.uncovered && !r.missing?.length, covered: !r.uncovered, warnings: (Array.isArray(r.warnings) ? r.warnings : []).slice(0, 12).flatMap((w) => {
        // (a flood warning has no end: it's in force for as long as it's listed)
        const from = time(w.onset) ?? now, to = time(w.expires) ?? (w.open ? null : from + DAY), level = ({ 2: 'yellow', 3: 'amber', 4: 'red' } as const)[Number(w.level) as 2 | 3 | 4], url = word(w.url, 500); if (!level) return [];
        const title = (word(w.event, 200) ?? word(w.headline, 200) ?? 'Weather warning').replace(/^(yellow|amber|orange|red)\s+(?=\S)/i, ''), advice = word(w.instruction, 2000), issuer = word(w.issuer, 100), area = word(w.area, 200);
        return [{ title: cap(title), level, from: iso(from), ...(to === null ? {} : { to: iso(to) }), text: word(w.text, 2000) ?? word(w.headline, 2000) ?? '', ...(issuer ? { issuer } : {}), ...(area ? { area } : {}), ...(advice ? { advice } : {}), ...(url && /^https:\/\/[^\s]+$/.test(url) && URL.canParse(url) ? { url } : {}) }];
      }) };
    });
    return { ...all, warnings: all.warnings.filter((w) => !w.to || Date.parse(w.to) > now) };
  } catch { return { warnings: [], checked: false, covered: true }; }
}
export const warningViews: Pick<Handlers<'core', Env>, 'weather.warnings'> = { 'weather.warnings': notYet };
