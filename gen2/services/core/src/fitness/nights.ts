// Nights' sleep, and how someone feels in the morning. Every night from everywhere is kept, and one place at a time is gone
// by: Apple's heart rate variability isn't Garmin's, so a usual range is only ever one source's own.
import { Refused, may, type AnswerOf, type Check, type FitSettings, type Fitness, type Form, type Night } from '@inflite/contract';
import { formFor, nightSeen, partsOf, readyOf, wallOf, type NightSeen } from '@inflite/fit';
import { together, type Handlers } from '@inflite/server';
import type { Ctx, Env } from '../env.ts';
import type { Row } from '../store.ts';
import { cap, lengthOf, listOf } from '../views/say.ts';
import { addDays, dayAt, daysFrom, zoneOr } from '../views/when.ts';
import { outside } from './alone.ts';
import { again, daysOf, formOf, planDue, type Asking } from './form.ts';
import { settingsOf } from './settings.ts';

interface Kept { day: string; source: string; hrv: number | null; hrv_low: number | null; hrv_high: number | null; rest: number | null; minutes: number | null; score: number | null; asleep: number | null }
const YOU = 'you', LATELY = 14, /** (sixty days to know what's usual, before the week that's read against them) */ BACK = 67, ORDER = ['garmin', 'apple-health'], LONGEST = 1100, AHEAD = 'That day hasn’t come yet. Choose today, or one before it.';
const rank = (s: string) => ORDER.includes(s) ? ORDER.indexOf(s) : ORDER.length;
const nightFrom = (r: Kept): Night => ({ day: r.day, source: r.source, ...Object.fromEntries(([['hrv', r.hrv], ['low', r.hrv_low], ['high', r.hrv_high], ['rest', r.rest], ['minutes', r.minutes], ['score', r.score], ['asleep', r.asleep]] as const).filter(([, v]) => v !== null)) });
const checkOf = async (c: Asking, day: string) => await c.env.DB.prepare('SELECT sleep, legs, mood FROM fit_checks WHERE account = ?1 AND day = ?2').bind(c.actor.account, day).first<Check>();
const COLS = 'day, source, hrv, hrv_low, hrv_high, rest, minutes, score, asleep';

/** Where their nights are taken from by a day: the one with the most of the last fourteen, which it then stays with for as long as that has any. What they write in themselves is only that when nothing else has one: it stands for its own day whatever this is (`on`). `all`: which had one on which day, oldest first. */
export function sourceOn(all: { day: string; source: string }[], day: string): string | null {
  let now: string | null = null; const had = new Map<string, string[]>(), of = (s: string) => had.get(s)?.length ?? 0;
  const look = (on: string) => { const since = addDays(on, 1 - LATELY); for (const d of had.values()) while (d.length && d[0]! < since) d.shift(); if (now && now !== YOU && of(now)) return; now = [...had.keys()].filter(of).sort((a, b) => Number(a === YOU) - Number(b === YOU) || of(b) - of(a) || rank(a) - rank(b) || (a < b ? -1 : 1))[0] ?? now; };
  for (let i = 0; i < all.length; i++) { const { day: on, source } = all[i]!; if (on > day) break; had.set(source, [...had.get(source) ?? [], on]); if (all[i + 1]?.day !== on) look(on); } if (all.length) look(day); return now;
}
export interface Nights { source: string | null; /** the night that counts for a day */ on(day: string): Night | null; /** it read against their usual */ read(day: string): NightSeen | null; usual(day: string): AnswerOf<'fitness.nights'>['usual']; /** that night's, each beside what's usual for them */ facts(day: string): Fitness['today']['why'] }
/** Their nights from one day to another, both of them, and what's needed to read them. */
export async function nightsOf(c: Asking, from: string, to: string, chosen?: FitSettings['nights']): Promise<Nights> {
  const db = c.env.DB, me = c.actor.account, is = chosen ?? (await settingsOf(db, me)).settings.nights;
  const [{ results: rows }, { results: when }] = await Promise.all([db.prepare(`SELECT ${COLS} FROM fit_nights WHERE account = ?1 AND day BETWEEN ?2 AND ?3 ORDER BY day`).bind(me, addDays(from, -BACK), to).all<Kept>(), is === 'auto' ? db.prepare('SELECT day, source FROM fit_nights WHERE account = ?1 AND day <= ?2 ORDER BY day').bind(me, to).all<{ day: string; source: string }>() : { results: [] }]);
  const source = is === 'auto' ? sourceOn(when, to) : is, its = new Map(rows.flatMap((r) => r.source === source ? [[r.day, r]] : [])), typed = new Map(rows.flatMap((r) => r.source === YOU ? [[r.day, r]] : []));
  // (what they wrote in themselves stands for its day, over a watch's)
  const on = (day: string): Night | null => { const a = its.get(day), b = typed.get(day); if (!b || a === b) return a ? nightFrom(a) : b ? nightFrom(b) : null; return nightFrom({ ...b, hrv: b.hrv ?? a?.hrv ?? null, hrv_low: b.hrv === null ? a?.hrv_low ?? null : null, hrv_high: b.hrv === null ? a?.hrv_high ?? null : null, rest: b.rest ?? a?.rest ?? null, minutes: b.minutes ?? a?.minutes ?? null, score: b.minutes === null ? a?.score ?? null : null, asleep: a?.asleep ?? null }); };
  const asNight = (r: Pick<Night, 'hrv' | 'low' | 'high' | 'rest' | 'minutes' | 'score' | 'asleep'>) => ({ hrv: r.hrv ?? null, hrv_lo: r.low ?? null, hrv_hi: r.high ?? null, rhr: r.rest ?? null, sleep: r.minutes === undefined ? null : r.minutes * 60, score: r.score ?? null, asleep: r.asleep ?? null });
  // (a heart rate variability they wrote in isn't measured as the watch's is, so it's never read against it)
  const well = Object.fromEntries([...new Set([...its.keys(), ...typed.keys()])].map((d) => { const { hrv, ...rest } = on(d)!; return [wallOf(d), asNight(source !== YOU && typed.get(d)?.hrv != null ? rest : { ...rest, hrv })]; }));
  const spread = (xs: number[]): [number, number] | null => { if (xs.length < 7) return null; const m = xs.reduce((a, b) => a + b, 0) / xs.length, sd = Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / xs.length); return [m - sd, m + sd]; };
  return {
    source, on,
    facts(day) {
      const n = on(day), r = n && nightSeen(well, wallOf(day)), before = (k: 'minutes' | 'rest' | 'hrv') => spread(Array.from({ length: 30 }, (_, i) => on(addDays(day, -i - 1))).flatMap((x) => x?.[k] === undefined || k === 'hrv' && x.source !== source ? [] : [x[k]!])); if (!n || !r) return [];
      const of = (what: 'sleep' | 'hrv' | 'rest', now: number | undefined, range: [number, number] | null, ok: boolean) => now === undefined || !range ? [] : [{ what, now, low: Math.round(range[0]), high: Math.round(range[1]), ok }], own: [number, number] | null = n.low && n.high ? [n.low, n.high] : null;
      return [...of('sleep', n.minutes, before('minutes'), !r.short), ...of('hrv', n.hrv, own ?? before('hrv'), !r.hrvLow && !r.trendLow), ...of('rest', n.rest, before('rest'), !r.rhrUp)];
    },
    read: (day) => nightSeen(well, wallOf(day)),
    usual(day) {
      const last = [...its.values()].filter((r) => r.day <= day && r.day > addDays(day, -30)), own = last.findLast((r) => r.hrv_low && r.hrv_high);
      const range = (all: (number | null)[]): [number, number] | undefined => { const xs = all.filter((v): v is number => !!v); if (xs.length < 7) return; const m = xs.reduce((a, b) => a + b, 0) / xs.length, sd = Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / xs.length); return [Math.round(m - sd), Math.round(m + sd)]; };
      const hrv: [number, number] | undefined = own ? [Math.round(own.hrv_low!), Math.round(own.hrv_high!)] : range(last.map((r) => r.hrv)), rest = range(last.map((r) => r.rest)), asleep = range(last.map((r) => r.asleep)), /* (new since the apps that ask were let in, so they aren't given it) */ minutes = outside(c.actor) ? undefined : range(last.map((r) => r.minutes)); return { ...(hrv ? { hrv } : {}), ...(rest ? { rest } : {}), ...(asleep ? { asleep } : {}), ...(minutes ? { minutes } : {}) };
    },
  };
}

type Ready = Fitness['today']['ready']; type Facts = Fitness['today']['why'];
const FAR = -25, MORE = -5, RESTED = 5, ODD = 'one reading’s out of its usual, but nothing else agrees with it', /** "5 h 10", as its page has it beside it */ short = (secs: number) => { const m = Math.round(secs / 60), h = Math.floor(m / 60); return !h ? `${m} min` : m % 60 ? `${h} h ${m % 60}` : `${h} h`; };
/** What the score's made of, and why each of the three is what it is. Nothing unless all three are really known, and none is past its end: then the score's whole, with its reasons under it. */
function partsSaid(form: Pick<Form, 'form' | 'fitness'> | null, check: Check | null, n: NightSeen | null, facts: Facts): NonNullable<Ready>['parts'] {
  const tsb = form ? formFor(form.form, form.fitness) : 0, up = !!n && (n.hrvLow || n.trendLow || n.rhrUp), hrv = n?.hrv ? facts.find((f) => f.what === 'hrv') : undefined, rest = n?.rhr ? facts.find((f) => f.what === 'rest') : undefined, usual = hrv || rest;
  if (!check && !(n?.sleep && form && (up || n.odd || usual))) return; const parts = partsOf(tsb, check, n); if (!parts) return;
  const said = (all: (string | false | undefined | null)[]) => { const is = all.filter((x): x is string => !!x); return `${cap(is.length === 2 ? is.join(', and ') : listOf(is))}.`; }, slept = n?.sleep ? `you slept ${short(n.sleep)}` : null, well = check?.sleep === 2, badly = check?.sleep === 0;
  // (the same things are looked at as the score is, so that what's said is why it's what it is)
  const night = !n ? null : !well && n.short ? n.sleep && n.sleep < 6 * 3600 ? slept : 'you didn’t sleep well' : !well && n.debt ? 'you’ve had three short nights' : n.green && !badly ? 'a good night' : slept;
  const sleep = said(night ? [night, well ? n!.green ? 'you said so' : 'you said you slept well' : badly && (night === slept || night === 'you’ve had three short nights') && 'you said you slept badly'] : [well ? 'you slept well' : badly ? 'you slept badly' : 'you said you slept fine']);
  // (as usual is only said where a usual's known, and it's inside it: over the top is as far out as under the foot. One that's a little out of it, and not by enough to mean anything, is close to it)
  const off = (f: Facts[number] | undefined, least: number) => f ? Math.max(f.low - f.now, f.now - f.high, 0) / Math.max((f.high - f.low) / 2, least) : 0, out = [off(hrv, 1), off(rest, 3)], still = !Math.max(...out) ? 'your heart’s as usual' : Math.max(...out) <= 1 ? 'your heart’s close to its usual' : hrv && rest && Math.min(...out) === 0 ? ODD : 'your heart’s out of its usual';
  const heart = up ? [n!.hrvLow && `your heart rate variability is under its usual${n!.trendLow ? ', as it’s been all week' : ''}`, n!.rhrUp && (n!.over ? `your heart beat ${n!.over} faster than usual as you slept` : `your resting heart rate is ${Math.round(n!.rhr! - n!.rb!)} over its usual`), !n!.hrvLow && n!.trendLow && 'your heart rate variability has been low all week'] : [n?.odd ? ODD : usual && still], mood = check?.mood === 2 ? 'you’re in good spirits' : check?.mood === 0 && 'you’re not feeling up to much';
  const body = said([...heart, mood || !heart.some(Boolean) && 'you said you feel fine']);
  const legs = said([form && (tsb <= FAR ? 'you’ve done far more than usual lately' : tsb <= MORE ? 'you’ve done more than usual lately' : tsb >= RESTED ? 'you’re rested' : 'neither fresh nor tired'), check && `your legs are ${['heavy', 'fine', 'good'][check.legs]!}`]);
  const why = { sleep, body, legs }; return parts.map((p) => ({ ...p, say: why[p.what] }));
}
/** How ready they are, out of 100, and the one or two things that most say so. Null with nothing at all to go by. `facts`: that night's beside what's usual (`Nights.facts`), for whoever's to be told what it's made of. */
export function readySaid(form: Pick<Form, 'form' | 'fitness'> | null, check: Check | null, n: NightSeen | null, facts?: Facts): Ready {
  if (form === null && !check && !n) return null; const tsb = form ? formFor(form.form, form.fitness) : 0, r = readyOf(form?.form ?? 0, form?.fitness, check, n), well = check?.sleep === 2;
  const bad = [n?.hrvLow && 'your heart rate variability is under its usual', n?.rhrUp && (n.over ? `your heart beat ${n.over} faster than usual as you slept` : `your resting heart rate is ${Math.round(n.rhr! - n.rb!)} over its usual`), !n?.hrvLow && n?.trendLow && 'your heart rate variability has been low all week', !well && n?.short && (n.sleep && n.sleep < 6 * 3600 ? `you slept ${lengthOf(n.sleep / 60)}` : 'you didn’t sleep well'), !well && !n?.short && n?.debt && 'you’ve had three short nights',
    check?.sleep === 0 && !n?.short && 'you slept badly', check?.legs === 0 && 'your legs are heavy', check?.mood === 0 && 'you’re not feeling up to much', tsb <= FAR ? 'you’ve done far more than usual lately' : tsb <= MORE && 'you’ve done more than usual lately'];
  const good = [n?.green ? 'you slept well' : well && 'you slept well', check?.legs === 2 && 'your legs are good', tsb >= RESTED && 'you’re rested', check?.mood === 2 && 'you’re in good spirits'];
  const say = (all: (string | false | undefined | null)[]) => all.filter((x): x is string => !!x).slice(0, 2), why = r.tone === 'good' ? [...say(good), ...say(bad)].slice(0, 2) : say(bad).length ? say(bad) : say(good), parts = facts && partsSaid(form, check, n, facts); return { score: r.v, word: r.word, say: why.length ? `${cap(listOf(why))}.` : 'Much as you usually are.', ...(parts ? { parts } : {}) };
}
/** The same for any day, from all that's known of it. */
export async function readyOn(c: Asking, day: string, had: { form?: Form | null; nights?: Nights; check?: Check | null } = {}): Promise<Ready> {
  const [form, nights, check] = await Promise.all([had.form === undefined ? daysOf(c).then((d) => formOf(d, day)) : had.form, had.nights ?? nightsOf(c, day, day), had.check === undefined ? checkOf(c, day) : had.check]); /* (what it's made of is for them, and not for an app that was let see how they are) */ return readySaid(form, check, nights.read(day), outside(c.actor) ? undefined : nights.facts(day));
}

/** "Slept 7 h 12 min", read back out of the words Apple Health's nights were kept as. */
export function nightIn(r: Pick<Row, 'title' | 'data' | 'ref'>) {
  const notes = (JSON.parse(r.data) as { notes?: string }).notes ?? '', of = (re: RegExp) => { const m = re.exec(notes); return m ? Number(m[1]) : null; }, t = /^Slept (?:(\d+) h)? ?(?:(\d+) min)?$/.exec(r.title), minutes = t && (t[1] || t[2]) ? Number(t[1] ?? 0) * 60 + Number(t[2] ?? 0) : null;
  return { day: r.ref!.slice(6), hrv: of(/Heart rate variability ([\d.]+)/), rest: of(/Resting heart rate (\d+)/), minutes };
}
const put = (db: D1Database, me: string, rows: Kept[], now: number) => db.prepare(`INSERT INTO fit_nights (account, ${COLS}, at) SELECT ?1, ${COLS.split(', ').map((k) => `json_extract(w.value, '$.${k}')`).join(', ')}, ?3 FROM json_each(?2) w WHERE true ON CONFLICT (account, day, source) DO UPDATE SET ${COLS.split(', ').slice(2).map((k) => `${k} = excluded.${k}`).join(', ')}, at = excluded.at`).bind(me, JSON.stringify(rows), now);
const FIGURES = ['hrv', 'hrv_low', 'hrv_high', 'rest', 'minutes', 'score', 'asleep'] as const, same = (a: Kept, b: Kept) => FIGURES.every((k) => a[k] === b[k]);

/** Nights somewhere gave: a figure it doesn't say stays as it was. */
export async function keepNights(c: Ctx, connector: string, nights: Night[]): Promise<{ added: number; changed: number }> {
  const db = c.env.DB, me = c.actor.account, came = new Map<string, Kept>(); if (connector === YOU || !nights.length) return { added: 0, changed: 0 };
  const { results } = await db.prepare(`SELECT ${COLS} FROM fit_nights WHERE account = ?1 AND source = ?2 AND day IN (SELECT value FROM json_each(?3))`).bind(me, connector, JSON.stringify([...new Set(nights.map((n) => n.day))])).all<Kept>(), had = new Map(results.map((r) => [r.day, r]));
  for (const n of nights) { const was = came.get(n.day) ?? had.get(n.day), low = n.low ?? was?.hrv_low ?? null, high = n.high ?? was?.hrv_high ?? null; came.set(n.day, { day: n.day, source: connector, hrv: n.hrv ?? was?.hrv ?? null, hrv_low: low, hrv_high: high, rest: n.rest ?? was?.rest ?? null, minutes: n.minutes ?? was?.minutes ?? null, score: n.score ?? was?.score ?? null, asleep: n.asleep ?? was?.asleep ?? null }); }
  const news = [...came.values()].filter((n) => FIGURES.some((k) => n[k] !== null) && !(had.has(n.day) && same(had.get(n.day)!, n))), added = news.filter((n) => !had.has(n.day)).length;
  if (news.length) { await together(db, [put(db, me, news, +c.now), planDue(db, me, +c.now)]); c.touch(me, 'fitness'); } return { added, changed: news.length - added };
}
export const nightViews: Pick<Handlers<'core', Env>, 'fitness.nights' | 'fitness.night' | 'fitness.check' | 'fitness.nights.apply'> = {
  async 'fitness.nights'(c) {
    const { to } = c.query, last = addDays(to, -1), from = c.query.from < addDays(to, -LONGEST) ? addDays(to, -LONGEST) : c.query.from; if (from > last) return { nights: [], usual: {} };
    const all = await nightsOf(c, from, last); return { nights: Array.from({ length: daysFrom(from, to) }, (_, i) => all.on(addDays(last, -i))).filter((n) => n !== null), usual: all.usual(last) };
  },
  async 'fitness.night'(c) {
    const db = c.env.DB, me = c.actor.account, { day } = c.params, b = c.body, today = dayAt(zoneOr(c.actor.zone), +c.now); if (day > today) throw new Refused('cannot', AHEAD, { field: 'day' });
    if (b && b.hrv === undefined && b.rest === undefined && b.minutes === undefined) throw new Refused('bad_request', 'Write in how long you slept, your resting heart rate or your heart rate variability.');
    const had = await db.prepare(`SELECT ${COLS} FROM fit_nights WHERE account = ?1 AND day = ?2 AND source = ?3`).bind(me, day, YOU).first<Kept>(), now: Kept | null = b && { day, source: YOU, hrv: b.hrv ?? null, hrv_low: null, hrv_high: null, rest: b.rest ?? null, minutes: b.minutes ?? null, score: null, asleep: null };
    if (now ? !had || !same(had, now) : had) { await together(db, [now ? put(db, me, [now], +c.now) : db.prepare('DELETE FROM fit_nights WHERE account = ?1 AND day = ?2 AND source = ?3').bind(me, day, YOU), planDue(db, me, +c.now)]); c.touch(me, 'fitness'); if (!now) c.touch(me, 'gone'); if (day === today) await again(c, today); }
    // (a key that may only write is told of nothing but what it wrote)
    if (outside(c.actor) && !may(c.actor, 'rides:read')) return { night: now && nightFrom(now) }; return { night: (await nightsOf(c, day, day)).on(day) };
  },
  async 'fitness.check'(c) {
    const db = c.env.DB, me = c.actor.account, { day } = c.params, b = c.body, today = dayAt(zoneOr(c.actor.zone), +c.now); if (day > today) throw new Refused('cannot', AHEAD, { field: 'day' });
    const had = await checkOf(c, day); let changed: string | null = null;
    if (b ? !had || (['sleep', 'legs', 'mood'] as const).some((k) => had[k] !== b[k]) : had) {
      await together(db, [b ? db.prepare('INSERT INTO fit_checks (account, day, sleep, legs, mood, at) VALUES (?1, ?2, ?3, ?4, ?5, ?6) ON CONFLICT (account, day) DO UPDATE SET sleep = excluded.sleep, legs = excluded.legs, mood = excluded.mood, at = excluded.at').bind(me, day, b.sleep, b.legs, b.mood, +c.now) : db.prepare('DELETE FROM fit_checks WHERE account = ?1 AND day = ?2').bind(me, day), planDue(db, me, +c.now)]);
      c.touch(me, 'fitness'); if (day === today) changed = await again(c, today);
    }
    return outside(c.actor) && !may(c.actor, 'rides:read') ? { ready: null, changed: null } : { ready: await readyOn(c, day, { check: b }), changed };
  },
  /** Every night a connection reads, however many times it reads them. One that comes back with less than it had keeps what it had: each figure is asked for by itself, and any may not have been given. */
  async 'fitness.nights.apply'(c) { return keepNights(c, c.body.connector, c.body.nights); },
};
