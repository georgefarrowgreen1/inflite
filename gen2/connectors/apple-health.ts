// Apple Health stays on the iPhone, so the iPhone sends it: a Shortcut posts last night's sleep, resting heart rate and
// heart rate variability, and any workouts, to an address only it knows. It's read as Shortcuts writes it, loosely.
import { connector, key, Refused, type Found, type Night } from '@inflite/contract';
import { done, only, type Sport } from './lib/rides.ts';
import { clip, hash } from './lib/text.ts';
import { addDays, dayIn, isDay } from './lib/time.ts';

type Loose = Record<string, unknown>;
const thing = (v: unknown): v is Loose => !!v && typeof v === 'object' && !Array.isArray(v);
/** Every value there: a list's, or one a line. */
const values = (v: unknown): unknown[] => Array.isArray(v) ? v.flatMap(values) : typeof v === 'string' ? v.split(/[\n;]+/).map((x) => x.trim()).filter(Boolean) : v === undefined || v === null ? [] : [v];
const number = (v: unknown) => typeof v === 'number' ? v : Number(/-?\d+(?:\.\d+)?/.exec(String(v).replace(/,(?=\d{3}\b)/g, ''))?.[0] ?? NaN);
/** "7 hr 12 min", "1:03:00", 25920, "25920 s". A bare number under 24 is hours, under a day of minutes minutes, or else seconds. */
export function secondsOf(all: unknown[]): number | undefined {
  let sum = 0, bare = 0;
  for (const v of all) {
    const s = String(v).toLowerCase(), clock = /^(\d+):(\d\d)(?::(\d\d))?$/.exec(s); if (clock) { sum += Number(clock[1]) * 3600 + Number(clock[2]) * 60 + Number(clock[3] ?? 0); continue; }
    const parts = [...s.matchAll(/(\d+(?:\.\d+)?)\s*(h(?:ou)?rs?|h|min(?:ute)?s?|m|s(?:ec(?:ond)?s?)?)\b/g)]; if (parts.length) for (const [, n, u] of parts) sum += Number(n) * (u![0] === 'h' ? 3600 : u![0] === 'm' ? 60 : 1); else if (Number.isFinite(number(v))) bare += number(v);
  }
  const t = sum + (bare <= 24 ? bare * 3600 : bare <= 1440 ? bare * 60 : bare); return t > 0 ? t : undefined;
}
const metres = (v: unknown) => { const q = thing(v) ? `${String(v.qty)} ${String(v.units ?? 'km')}` : String(v ?? ''), n = number(q); return !Number.isFinite(n) ? undefined : /\bmi/.test(q) ? n * 1609.344 : /\bm\b|met/i.test(q) ? n : n * 1000; };
// ("2026-12-21 08:00:00 +0000", as some apps write it)
const when = (v: unknown) => Date.parse(String(v ?? '').replace(/^(\d{4}-\d\d-\d\d) (\d\d:\d\d(?::\d\d)?) ?([+-]\d\d):?(\d\d)$/, '$1T$2$3:$4'));
const sport = (s: string): Sport => /cycl|bik|ride/i.test(s) ? 'ride' : /run/i.test(s) ? 'run' : /swim/i.test(s) ? 'swim' : /walk|hik/i.test(s) ? 'walk' : /\browing|\brower\b/i.test(s) ? 'row' : /strength|weight|core|functional|hiit/i.test(s) ? 'strength' : 'other';
async function workout(w: Loose): Promise<Found[]> {
  const start = when(w.start ?? w.startDate), end = when(w.end ?? w.endDate), name = clip(w.name ?? w.type, 200) || 'Workout', heart = w.heart ?? w.avgHeartRate ?? w.averageHeartRate, given = values(w.duration ?? w.minutes);
  if (Number.isNaN(start)) return []; const seconds = end > start ? (end - start) / 1000 : secondsOf(given);
  // (known by when it began and what it was, so one sent twice is one. Rowing was `other` before 2.4, and is still known by that)
  const is = sport(name); return done({ ref: `workout:${(await hash(`${start} ${is === 'row' ? 'other' : is}`, 24))}`, title: name, sport: sport(name), start, seconds, metres: metres(w.distance), heart: heart === undefined ? undefined : number(thing(heart) ? heart.qty : heart), indoor: /indoor/i.test(name) || undefined });
}
/** What was sent of a night, when any of it can be one. A heart beats faster now and then as someone sleeps, so its resting rate is the middle of what's sent. */
function night(b: Loose, zone: string, now: Date): Night | null {
  const good = (v: unknown, low: number, high: number) => values(v).map(number).filter((n) => n >= low && n <= high).sort((x, y) => x - y);
  const s = secondsOf(values(b.sleep)), minutes = s !== undefined && s >= 600 && s <= 86400 ? Math.round(s / 60) : undefined, hearts = good(b.rhr ?? b.restingHeartRate, 25, 130), rest = hearts.length ? Math.round(hearts[hearts.length >> 1]!) : undefined, beats = good(b.hrv, 5, 300), hrv = beats.length ? Math.round(beats.reduce((x, n) => x + n, 0) / beats.length * 10) / 10 : undefined;
  if (minutes === undefined && rest === undefined && hrv === undefined) return null;
  // (a missed morning may be sent late, but not from next week)
  const today = dayIn(zone, +now), said = String(b.day ?? '').slice(0, 10), day = isDay(said) && said <= addDays(today, 1) && said >= addDays(today, -60) ? said : today;
  return { day, source: 'apple-health', ...only({ hrv, rest, minutes }) };
}

/** The same night as InFlite kept it before Fitness was here, word for word: one that's in the diary already is that one. (fitness/nights.ts, in core, reads it back out of them) */
function inDiary(b: Loose, day: string): Found | null {
  const mean = (v: unknown, low: number, high: number) => { const all = values(v).map(number).filter((n) => n >= low && n <= high); return all.length ? Math.round(all.reduce((x, n) => x + n, 0) / all.length) : undefined; };
  const s = secondsOf(values(b.sleep)), slept = s !== undefined && s >= 600 && s <= 86400 ? Math.round(s / 60) : undefined, rest = mean(b.rhr ?? b.restingHeartRate, 25, 130), hrv = mean(b.hrv, 5, 300); if (slept === undefined && rest === undefined && hrv === undefined) return null;
  const notes = [rest !== undefined && `Resting heart rate ${rest}`, hrv !== undefined && `Heart rate variability ${hrv} ms`].filter(Boolean).join('\n');
  return { type: 'activity', ref: `night:${day}`, title: slept === undefined ? 'Last night' : `Slept ${Math.floor(slept / 60)} h ${slept % 60} min`, readonly: true, allDay: day, data: { sport: 'other', planned: false, done: true, notes } };
}

export default connector({
  id: 'apple-health', name: 'Apple Health', kind: 'health', gives: 'Sleep, heart rate and workouts, sent by a Shortcut', label: 'Apple Health', signIn: key(), reads: ['activity'], hosts: [],
  async receive({ body, api }) {
    let b = body; if (typeof b === 'string') try { b = JSON.parse(b); } catch { b = null; } if (!thing(b)) throw new Refused('bad_request', 'Apple Health sends a list of names and values. Set the Shortcut’s Request Body to JSON.');
    const inner = thing(b.data) ? b.data : b, all = Array.isArray(inner.workouts) ? inner.workouts.filter(thing).slice(0, 500) : [], slept = night(inner, api.zone, api.now), was = slept && inDiary(inner, slept.day), items = (await Promise.all(all.map(workout))).flat();
    if (!items.length && !slept) throw new Refused('bad_request', 'There was nothing in that InFlite could read. It looks for sleep, rhr, hrv and workouts.'); return { items: [...new Map(items.map((i) => [i.ref, i])).values()], ...(slept ? { nights: [slept] } : {}), ...(was ? { diary: [was] } : {}), cursor: null };
  },
});
