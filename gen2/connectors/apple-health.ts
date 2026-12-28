// Apple Health stays on the iPhone, so the iPhone sends it: a Shortcut posts last night's sleep, resting heart rate and
// heart rate variability, their heart through the day, and any workouts, to an address only it knows. It's read as Shortcuts writes it, loosely.
import { connector, key, Refused, type Found, type HeartDay, type Night } from '@inflite/contract';
import { done, only, type Sport } from './lib/rides.ts';
import { clip, hash } from './lib/text.ts';
import { addDays, dayIn, dayOf, isDay, wallAt } from './lib/time.ts';

type Loose = Record<string, unknown>;
const thing = (v: unknown): v is Loose => !!v && typeof v === 'object' && !Array.isArray(v);
/** Every value there: a list's, or one a line. (A shortcut that was made for them may have the new line written out, as a backslash and an n) */
const values = (v: unknown): unknown[] => Array.isArray(v) ? v.flatMap(values) : typeof v === 'string' ? v.split(/\r?\n|\\n|;/).map((x) => x.trim()).filter(Boolean) : v === undefined || v === null ? [] : [v];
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


/* ---- readings with when they were taken: a list of values and a list of times beside it, as that's what Shortcuts gives without going through them one by one ---- */
const MIN = 6e4, MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
/** When something was, by their own clock: "2026-12-27T14:05:00Z", or as the iPhone writes a date for people, which is by its clock already: "27 Dec 2026 at 14:05", "Dec 27, 2026 at 2:05 PM", "27/12/2026, 14:05". */
export function wallIn(v: unknown, zone: string): number | null {
  const s = String(v ?? '').replace(/[\u202f\u00a0]/g, ' ').trim(), iso = /^\d{4}-\d\d-\d\d[T ]\d\d:\d\d/.test(s); if (iso) { const own = /(?:Z|[+-]\d\d:?\d\d)$/i.test(s), t = when(own ? s : `${s.replace(' ', 'T')}Z`); return Number.isNaN(t) ? null : own ? wallAt(zone, t) : t; }
  const [, d, m, y] = /(\d{1,2})[ /.-]+([a-z]{3,}|\d{1,2})[ /.,-]+(\d{4})/i.exec(s) ?? (([, m2, d2, y2]) => [, d2, m2, y2])(/([a-z]{3,})[ .]+(\d{1,2}),? +(\d{4})/i.exec(s) ?? []), clock = /(\d{1,2}):(\d\d)(?::(\d\d))?(?: *([ap])\.?m)?/i.exec(s); if (!d || !m || !y || !clock) return null;
  const month = /\d/.test(m) ? Number(m) - 1 : MONTHS.indexOf(m.slice(0, 3).toLowerCase()), hour = Number(clock[1]) % (clock[4] ? 12 : 24) + (clock[4]?.toLowerCase() === 'p' ? 12 : 0); return month < 0 || month > 11 || +d > 31 ? null : Date.UTC(+y, month, +d, hour, Number(clock[2]), Number(clock[3] ?? 0));
}
/** One date, or one with its time, wherever it is among others. */
const EACH = /\d{4}-\d\d-\d\d(?:[T ]\d\d:\d\d(?::\d\d(?:\.\d+)?)?(?: ?(?:Z|[+-]\d\d:?\d\d))?)?|(?:\d{1,2}[ /.-]+(?:[a-z]{3,}|\d{1,2})[ /.,-]+\d{4}|[a-z]{3,}[ .]+\d{1,2},? +\d{4})(?:(?:,| at)? +\d{1,2}:\d\d(?::\d\d)?(?: *[ap]\.?m\b\.?)?)?/gi;
/** Every time there, also when they've been put one after another on a line. */
const times = (v: unknown): unknown[] => values(v).flatMap((x) => { const all = typeof x === 'string' ? x.match(EACH) : null; return all && all.length > 1 ? [...all] : [x]; });
/** The values that go with `n` times: one a line, or all on one when there are as many of them there. */
function among(v: unknown, n: number): unknown[] { const all = values(v), [one] = all; if (all.length !== 1 || n < 2 || typeof one !== 'string') return all; return [one.split(/\s*,\s*/), one.match(/\d+(?:\.\d+)?/g) ?? []].find((x) => x.length === n) ?? all; }
/** Each value with when it was. Empty where the times aren't there, or there aren't as many: which was when would be a guess. */
function timed(b: Loose, name: string, zone: string, when = wallIn): { at: number; v: unknown }[] {
  const all = b[name], ats = times(b[`${name}_at`]), vs = among(all, ats.length), one = (v: unknown, at: unknown) => { const t = when(at, zone); return t === null ? [] : [{ at: t, v }]; };
  if (Array.isArray(all) && all.some(thing)) return all.filter(thing).flatMap((x) => one(x.value ?? x.qty ?? x.v, x.at ?? x.date ?? x.start ?? x.startDate));
  return ats.length && ats.length === vs.length ? vs.flatMap((v, i) => one(v, ats[i])) : [];
}
/** Their heart through each day there's something of, in quarters of an hour. */
export function heartIn(b: Loose, zone: string, now: Date): HeartDay[] {
  const today = dayIn(zone, +now), end = wallAt(zone, +now) + 5 * MIN, days = new Map<string, { beats: Map<number, number[]>; hrv: Map<number, number> }>(), of = (at: number) => { const day = dayOf(at); if (at > end || day < addDays(today, -31)) return null; if (!days.has(day)) days.set(day, { beats: new Map(), hrv: new Map() }); return { in: days.get(day)!, minute: Math.floor(at % 864e5 / MIN) }; };
  for (const { at, v } of timed(b, 'heart', zone)) { const n = number(v), d = n >= 25 && n <= 240 && of(at); if (d) { const q = Math.floor(d.minute / 15); d.in.beats.set(q, [...d.in.beats.get(q) ?? [], n]); } }
  for (const { at, v } of timed(b, 'hrv', zone)) { const n = number(v), d = n >= 5 && n <= 300 && of(at); if (d) d.in.hrv.set(d.minute, Math.round(n * 10) / 10); }
  const one = (n: number) => Math.round(n * 10) / 10; return [...days].sort(([a], [c]) => a < c ? -1 : 1).map(([day, d]) => ({ day, beats: [...d.beats].sort((x, y) => x[0] - y[0]).map(([q, all]): HeartDay['beats'][number] => [q, all.length, one(all.reduce((x, y) => Math.min(x, y))), one(all.reduce((x, y) => x + y) / all.length), one(all.reduce((x, y) => Math.max(x, y)))]), hrv: [...d.hrv].sort((x, y) => x[0] - y[0]) }));
}
/** Nights out of readings that say when they were. Two watches and a phone may each have sent the same hours, so an hour's only slept once; and one that may not be over yet is left till it is. */
function nightsIn(b: Loose, zone: string, now: Date): Night[] {
  const clock = wallAt(zone, +now), today = dayOf(clock), out = new Map<string, { rest?: number; spans: [number, number][] }>(), of = (day: string) => { if (!out.has(day)) out.set(day, { spans: [] }); return out.get(day)!; };
  const starts = times(b.sleep_at), ends = times(b.sleep_to), stages = among(b.sleep, starts.length), known = stages.length === starts.length;
  if (starts.length === ends.length) starts.forEach((x, i) => { const a = wallIn(x, zone), z = wallIn(ends[i], zone); if (a === null || z === null || z <= a || z - a > 864e5 || known && /bed|awake/i.test(String(stages[i]))) return; const hour = Math.floor(a % 864e5 / 36e5), day = hour >= 18 ? addDays(dayOf(a), 1) : hour < 12 ? dayOf(a) : null; if (day && day <= today) of(day).spans.push([a, z]); });
  for (const { at, v } of timed(b, 'rhr', zone, (x, z) => wallIn(x, z) ?? wallIn(`${String(x ?? '').trim()} 12:00`, z))) { const n = number(v); if (n >= 25 && n <= 130 && dayOf(at) <= today) of(dayOf(at)).rest = Math.round(n); }
  return [...out].flatMap(([day, { rest, spans }]) => {
    let slept = 0, to = 0; for (const [a, z] of spans.sort((x, y) => x[0] - y[0])) { slept += Math.max(0, z - Math.max(a, to)); to = Math.max(to, z); } const over = day < today || clock % 864e5 >= 5 * 36e5 && clock - to >= 45 * MIN, minutes = over && slept >= 10 * MIN && slept <= 864e5 ? Math.round(slept / MIN) : undefined;
    return day < addDays(today, -31) || rest === undefined && minutes === undefined ? [] : [{ day, source: 'apple-health', ...only({ rest, minutes }) }];
  });
}

/** What's sent a reading a line, with when it was beside it ("2026-12-27T14:05:00Z | 52", and a night's "from | to | Core"), as the lists of values and of times that the rest of this reads. It's what a shortcut's asked for now: a list of its own for each is easily left empty. */
function inLines(b: Loose): Loose {
  const out: Loose = { ...b };
  for (const name of ['heart', 'hrv', 'rhr', 'sleep']) {
    if (values(b[`${name}_at`]).length) continue; const many = name === 'sleep' ? 2 : 1, vs: string[] = [], ats: string[] = [], tos: string[] = [], tidy = (s: string) => s.replace(/^[\s|,;:]+|[\s|,;:]+$/g, ''), add = (when: string[], v: string) => { vs.push(v); ats.push(when[0]!); if (when[1]) tos.push(when[1]); };
    const lines = (Array.isArray(b[name]) ? b[name] as unknown[] : [b[name]]).flatMap((x) => typeof x === 'string' ? x.split(/\r?\n|\\n/) : []);
    for (const line of lines) {
      const all = [...line.matchAll(EACH)]; if (all.length < many) continue; if (all.length === many) { add(all.map((m) => m[0]), tidy(line.replace(EACH, ' '))); continue; }
      // (all of them on one line: each one's value is what comes after its time, up to the next)
      for (let i = 0; i + many <= all.length; i += many) { const last = all[i + many - 1]!; add(all.slice(i, i + many).map((m) => m[0]), tidy(line.slice(last.index + last[0].length, all[i + many]?.index))); }
    }
    if (!ats.length) continue; const keep = name === 'sleep' ? vs.map(() => true) : vs.map((v) => /\d/.test(v)), some = keep.some(Boolean), of = (x: string[]) => some ? x.filter((_, i) => keep[i]) : x;
    out[name] = name === 'sleep' ? vs.map((v) => v || 'Asleep') : of(vs).filter(Boolean); out[`${name}_at`] = of(ats); if (name === 'sleep') out.sleep_to = tos;
  }
  return out;
}

/** Why none of it could be read, for whoever's looking at what their shortcut was told. How a date's written is shown with none of its numbers. */
function whyNot(b: Loose, zone: string): string {
  const all = ['heart', 'hrv', 'rhr', 'sleep'].filter((n) => b[n] !== undefined || b[`${n}_at`] !== undefined), none = (n: string) => !values(b[n]).length && !values(b[`${n}_at`]).length; if (!all.length) return 'It looks for sleep, rhr, hrv, heart and workouts.';
  // (lines with nothing on them are readings that were found, and whose details never were. Nothing at all is none found, which is also all that Health says when it isn't allowed)
  const blank = (n: string) => Math.max(0, ...[b[n], b[`${n}_at`]].map((v) => typeof v === 'string' ? v.split(/\r?\n|\\n/).length - 1 : Array.isArray(v) ? v.length : 0));
  if (all.every(none)) return all.some(blank) ? 'The shortcut sent blank lines in place of your readings. Make it again with a new prompt from InFlite.' : 'The shortcut sent no readings. If Shortcuts can already read your heart and sleep in the Health app, make it again with a new prompt from InFlite.';
  return all.map((n) => {
    if (none(n)) return blank(n) ? `${n} is all blank lines.` : `${n} is empty.`; const at = times(b[`${n}_at`]), v = among(b[n], at.length); if (!at.length) return `${n} has no dates.`; if (!v.length) return `${n} has dates but no values.`;
    if (at.every((x) => wallIn(x, zone) === null)) return at.some((x) => wallIn(`${String(x)} 12:00`, zone) !== null) ? `${n} has dates with no time.` : `${n} has dates written like “${clip(at[0], 40).replace(/\d/g, '0')}”.`;
    if (n !== 'sleep' && v.length !== at.length) return `${n} has ${v.length} ${v.length === 1 ? 'value' : 'values'} and ${at.length} ${at.length === 1 ? 'date' : 'dates'}.`; if (n === 'sleep' && times(b.sleep_to).length !== at.length) return `sleep has ${at.length} starts and ${times(b.sleep_to).length} ends.`; return `${n} has nothing to keep.`;
  }).join(' ');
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
    const inner = inLines(thing(b.data) ? b.data : b), all = Array.isArray(inner.workouts) ? inner.workouts.filter(thing).slice(0, 500) : [], items = (await Promise.all(all.map(workout))).flat(), heart = heartIn(inner, api.zone, api.now), some = nightsIn(inner, api.zone, api.now);
    // (what says when it was is read by that, and what doesn't is last night's. How variable a heart was at tea time says nothing of the night)
    const plain = { ...inner, ...(inner.sleep_at === undefined ? {} : { sleep: undefined }), ...(inner.rhr_at === undefined ? {} : { rhr: undefined }), ...(inner.hrv_at === undefined ? {} : { hrv: undefined }) }, slept = night(plain, api.zone, api.now), nights = [...slept ? [slept] : [], ...some], was = slept ? inDiary(plain, slept.day) : null, others = some.flatMap((n) => inDiary({ sleep: n.minutes && `${n.minutes} min`, rhr: n.rest }, n.day) ?? []);
    if (!items.length && !nights.length && !heart.length) throw new Refused('bad_request', `There was nothing in that InFlite could read. ${whyNot(inner, api.zone)}`); return { items: [...new Map(items.map((i) => [i.ref, i])).values()], ...(nights.length ? { nights } : {}), ...(heart.length ? { heart } : {}), ...(was || others.length ? { diary: [...others, ...(was ? [was] : [])] } : {}), cursor: null };
  },
});
