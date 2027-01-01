// What's so of their training over a stretch of days, for "how's it going?": what was done and how that is beside what came before, what was done of
// what was planned, how fit and how tired they are, and when they stopped and began again. It's all read through the look-ups' own `c` and worked
// out here. Nothing's said (./going-answer.ts says it), and whatever can't be known is null and not a guess.
import type { AnswerOf, Session, Sport } from '@inflite/contract';
import { formFor } from '@inflite/fit';
import { addDays, cap, count, dateName, daysFrom, listOf, weekday } from '../../../parts/words.ts';
import { betterIn, sharedBy, was, type Shared } from '../mind/coach-back.ts';
import { clockOf, middle, soon } from '../mind/coach-reads.ts';
import { stopped } from '../mind/coach-life.ts';
import { saidToThem, signsOf } from '../mind/coach-session.ts';
import { askedPast, stretchIn, type Stretch } from '../mind/period.ts';
import { sportIn } from '../mind/totals.ts';
import type { Ctx } from '../mind/types.ts';
import type { Clock } from '../when.ts';

type Done = AnswerOf<'fitness.figures'>['activities'][number]; export type Of = 'ride' | 'run' | 'swim';
/** One bar: a day, a week or a month, and how long was spent training in it. `so`: it isn't over. */
export interface Span { from: string; minutes: number; so?: true }
export interface Facts {
  today: string; from: string; to: string; /** they didn't say which days, so it's the last four weeks */ usual: boolean; /** it's over: it ended before today */ over: boolean; /** under a fortnight of it */ short: boolean; sport: Of | null;
  each: 'day' | 'week' | 'month'; /** whole ones, so one that begins or ends the stretch may hold days outside it */ spans: Span[]; minutes: number; times: number; /** the same days of the week before it, as many of them, where they're known: what's held against what has as many weekends in it. `weeks`: how long before; `same`: it's right up against it */ before: { minutes: number; weeks: number; same: boolean } | null;
  /** over a few days: what's usual for the same days of a week of theirs */ like: number | null;
  /** how fit they are, and were as it began, or as soon after as it can be said (`on`). Null: too little to say */ fit: { now: number; then: number; on: string } | null; /** they've done far more than they're used to: the same as Fitness has it */ tired: boolean;
  /** the last seven days of all of it, and what's usual for a week of theirs */ week: { minutes: number; usual: number; /** how much more it asked of them than a usual one: 1.4 is 40% harder. Null: it can't be said */ harder: number | null } | null;
  /** what was planned and is past. `off`: how many weren't done as they were ill, hurt, away or busy, which aren't missed and aren't in `of`; `left`: still to come in the days they said; `missed`: newest first */ plan: { of: number; done: number; off: number; why: string; missed: Session[]; left: number; shared: Shared | null } | null;
  /** what Fitness has of their being ill, hurt or away for some days of it, as it's said: "you’ve been ill since 14 December" */ broke: string | null;
  /** days with nothing that came to an end in the last four weeks, and what's been done since */ back: { off: number; days: number; times: number } | null; last: Done | null; /** the first day there's anything of theirs */ first: string | null;
  /** power for twenty minutes, now and in as long before it */ power: { now: number; then: number } | null; better: { title: string; detail: string } | null; /** the last four weeks, where no four weeks since then had as much */ most: { minutes: number; since: string } | null;
  /** how long each sport had, the most first */ sports: { sport: Of; minutes: number; times: number }[];
  /** how ready they are, where that's less than usual, and it isn't only for how much they've done */ ready: { word: string; say: string } | null; /** what's next, and only where nothing says to stop */ next: Session | null;
}
const DAY = 14, AGES = 370, sum = (all: readonly { minutes: number }[]) => all.reduce((n, a) => n + a.minutes, 0), MOST = 26, FAR = -25, /** as Fitness has it (services/core/src/fitness/form.ts): with fewer than six in six weeks there's too little to put a number on */ FEW = 6, SIX_WEEKS = 42, /** as far back as Fitness can be asked for */ YEARS = 1000;
const mondayOf = (d: string) => addDays(d, 1 - weekday(d)), monthOf = (d: string) => `${d.slice(0, 7)}-01`;

/** The days they said, as far as they've been. Null: they said none that can be looked back on, which may be as they said none at all. What's only going on ("going this month") has to have today in it, or it's another year's April. */
export function daysSaid(asked: string, before: readonly { asked: string }[], k: Clock): Stretch | null {
  const { today } = k; if (/\btoday\b/i.test(asked)) return { from: today, to: today, said: 'today' }; const now = stretchIn(asked, k, true), x = askedPast(asked, before, k) ?? (now && now.to === today ? now : null); return x && x.from <= today ? { ...x, to: x.to < today ? x.to : today } : null;
}
/** Of a page that InFlite's own suggestion led to, the days are the ones the page before it had. */
const daysBefore = (before: readonly { asked: string }[], k: Clock): Stretch | null => { for (let i = before.length - 1; i >= 0; i--) { const x = daysSaid(before[i]!.asked, before.slice(0, i), k); if (x) return x; if (!/^What about just \w+\?$/.test(before[i]!.asked)) return null; } return null; };
/** How long they were ill, hurt or away for in a stretch, the longest of those, as it's said to them. Under three days of it is nothing to speak of. */
function brokenBy(breaks: readonly { kind: string; from: string; to?: string | undefined }[], from: string, to: string, today: string): string | null {
  const by = breaks.flatMap((b) => { const a = b.from > from ? b.from : from, z = (b.to ?? to) < to ? b.to ?? to : to; return b.kind === 'busy' || a > z ? [] : [{ kind: b.kind, since: b.from, n: daysFrom(a, z) + 1, still: to === today && (b.to ?? today) >= today }]; }).sort((a, b) => b.n - a.n)[0];
  return !by || by.n < 3 ? null : by.still ? `you’ve been ${by.kind} since ${dateName(by.since, today)}` : `you were ${by.kind} for ${count(by.n, 'day')}`;
}
/** The last four weeks beside every other four there's been: since when none of them had as much. Null where it's no more than they often do, or there's too little to hold it to. */
function mostSince(all: readonly Done[], end: string): { minutes: number; since: string } | null {
  const oldest = all[0]?.day, by = new Map<string, number>(); if (!oldest) return null; for (const a of all) by.set(a.day, (by.get(a.day) ?? 0) + a.minutes); const four = (to: string) => { let n = 0; for (let i = 0; i < 28; i++) n += by.get(addDays(to, -i)) ?? 0; return n; }, now = four(end); let to = addDays(end, -28); if (!now) return null;
  while (addDays(to, -27) >= oldest && four(to) * 1.1 <= now) to = addDays(to, -1); return daysFrom(to, end) < 84 ? null : { minutes: now, since: monthOf(addDays(to, -27) < oldest ? oldest : to) };
}

/** 'elsewhere': their training isn't here. `well`: nothing they've said stops them. `on`: it goes on from the page before, so it's of the same sport as that, and the same days, unless they say. It throws where what they did can't be read: that's nothing to say of them. */
export async function factsOf(c: Ctx, well: boolean, on_ = false): Promise<Facts | 'elsewhere'> {
  const k = clockOf(c), { today, zone } = k, x = daysSaid(c.asked, c.before, k) ?? (on_ ? daysBefore(c.before, k) : null), usual = !x || x.to === today && daysFrom(x.from, today) === 27, to = x?.to ?? today, over = to < today, in_ = sportIn(c.asked) ?? (on_ ? sportIn(c.before.at(-1)?.asked ?? '') : undefined), sport: Of | null = in_ === 'ride' || in_ === 'run' || in_ === 'swim' ? in_ : null;
  /* (where the days they said aren't over, what's planned in the rest of them is still to come) */ const all_ = over || usual ? null : x?.said === 'today' ? null : stretchIn(c.asked, k), till = all_ && all_.from <= today && all_.to > today ? [all_.to, addDays(today, 60)].sort()[0]! : to;
  const fit = await c.read('fitness.get', {}); if (fit.home !== 'here') return 'elsewhere'; const { first } = fit;
  const said = usual ? addDays(today, -28) : x!.from < addDays(to, -YEARS) ? addDays(to, -YEARS) : x!.from, /* (nothing's known from before their first day) */ from_ = !usual && first && first > said && first <= to ? first : said, days_ = daysFrom(from_, to) + 1, then = usual ? said : first && from_ < addDays(first, DAY) && addDays(first, SIX_WEEKS) <= addDays(to, -DAY) ? addDays(first, SIX_WEEKS) : from_;
  const query = { from: addDays(today, -395), to: addDays(today, 1) }, asOf = (s?: Of) => soon(c.read('fitness.figures', { query: { ...query, ...(s ? { sport: s } : {}) } })), /* (that's as much of a plan as can be asked for, and part of it isn't what they did of it) */ whole_ = days_ <= 119;
  const [progress, plan, all, ride, run, swim, seen, season] = await Promise.all([c.read('fitness.progress', { query: { sport: sport ?? 'all', from: then < from_ ? then : from_, to: addDays(to, 1) } }), whole_ ? soon(c.read('plan.get', { query: { from: from_, to: addDays(till, 1) } })) : null, asOf(), asOf('ride'), asOf('run'), asOf('swim'), soon(c.r.days(days_ > 56 ? addDays(to, -55) : from_, to)), soon(c.read('season.get', {}))]);
  const own = sport ? { ride, run, swim }[sport] : all; if (!all || !own) throw new Error('What they did couldn’t be read.'); const whole = all.activities, mine = own.activities, within = (a: Done, f: string, t: string) => a.day >= f && a.day <= t, known = (d: string) => !!first && first <= d, spent = (f: string, t: string) => sum(mine.filter((a) => within(a, f, t)));
  /* (today only counts once there's something done in it, or an evening that's still to come would be held against one that's been. So the four weeks are 28 days, and the four before them are too) */
  const end = over || mine.some((a) => a.day === today) ? to : addDays(today, -1), from = usual ? addDays(end, -27) : from_, days = usual ? 28 : days_, short = days < DAY, far = days > AGES, its = mine.filter((a) => within(a, from, to)), n = Math.max(1, daysFrom(from, end) + 1), back_ = Math.ceil(n / 7);
  /* ---- as bars ---- */
  const each = short ? 'day' as const : days / 7 > MOST ? 'month' as const : 'week' as const, spans: Span[] = [], weeks = far ? progress.weeks : null;
  // (they're whole weeks and whole months, whatever day the stretch begins or ends on. With no days said it's this week and the three before it, and so early in one that there's little of it to see, there's one more)
  const step = (d: string) => each === 'day' ? addDays(d, 1) : each === 'week' ? addDays(d, 7) : monthOf(addDays(monthOf(d), 32)), at = usual ? addDays(mondayOf(today), weekday(today) < 4 ? -28 : -21) : each === 'day' ? from : each === 'week' ? mondayOf(from) : monthOf(from);
  for (let d = at; d <= to; d = step(d)) { const last = addDays(step(d), -1); spans.push({ from: d, minutes: weeks ? sum(weeks.filter((w) => w.from >= d && w.from <= last)) : spent(d, last), ...(d <= today && last >= today ? { so: true as const } : {}) }); }
  const part = (s: Span) => weeks ? s.from < from : s.from < query.from; while (spans.length > 2 && each !== 'day' && (part(spans[0]!) || first && step(spans[0]!.from) <= first)) spans.shift(); if (weeks && over && spans.length > 2 && addDays(step(spans.at(-1)!.from), -1) > to) spans.pop();
  const minutes = weeks ? sum(weeks) : sum(its), times = weeks ? weeks.reduce((m, w) => m + w.count, 0) : its.length, prior = addDays(from, -7 * back_), before = !far && end >= from && prior >= query.from && known(prior) ? { minutes: spent(prior, addDays(end, -7 * back_)), weeks: back_, same: n % 7 === 0 } : null;
  const likes = short && end >= from ? Array.from({ length: 8 }, (_, i) => -7 * (i + 1)).filter((w) => known(addDays(from, w)) && spent(addDays(from, w), addDays(from, w + Math.max(6, n - 1))) > 0).map((w) => spent(addDays(from, w), addDays(end, w))) : [], like = likes.length >= 4 ? Math.round(middle(likes) ?? 0) || null : null;
  /* ---- how fit, and how tired ---- */
  const enough = (d: string) => addDays(d, 1 - SIX_WEEKS) < query.from || mine.filter((y) => within(y, addDays(d, 1 - SIX_WEEKS), d)).length >= FEW, { form } = fit, a = progress.days.find((d) => d.day >= then), b = progress.days.at(-1), fitness = (over || form) && a && b && a.day === then && known(addDays(then, -DAY)) && enough(then) && enough(to) ? { now: Math.round(b.fitness), then: Math.round(a.fitness), on: then } : null, tired = !over && !!form && formFor(form.form, form.fitness) <= FAR;
  const lately = addDays(today, -6), each7 = Array.from({ length: 8 }, (_, i) => sum(whole.filter((y) => within(y, addDays(lately, -7 * (i + 1)), addDays(lately, -7 * i - 1))))).filter((n) => n > 0), typical = each7.length >= 4 ? middle(each7) : null, loads = Array.from({ length: 9 }, (_, i) => whole.filter((y) => within(y, addDays(lately, -7 * i), addDays(today, -7 * i))).reduce((n, y) => n + y.load, 0)), hard = middle(loads.slice(1).filter((n) => n > 0)), week = typical ? { minutes: sum(whole.filter((y) => within(y, lately, today))), usual: Math.round(typical), harder: hard ? loads[0]! / hard : null } : null;
  /* ---- what was planned ---- */
  const breaks = season?.season.breaks ?? [], away = (s: Session) => breaks.find((y) => y.from <= s.day && (y.to ?? today) >= s.day), asked = (plan?.sessions ?? []).filter((s) => (!sport || s.sport === sport as Sport) && s.day >= from && s.day <= till && s.workout.kind !== 'Event').sort((p, q) => p.day < q.day ? -1 : 1), undone = asked.filter((s) => was(s, today) === 'missed'), off_ = undone.filter(away), past = asked.filter((s) => was(s, today) === 'done' || was(s, today) === 'missed' && !away(s)), missed = undone.filter((s) => !away(s)).reverse(), why = [...new Set(off_.map((s) => away(s)!.kind))];
  // (where the season can't be read, nobody knows which of them fell while they were ill, so nothing's said of any)
  const planned = past.length && (season || !undone.length) ? { of: past.length, done: past.length - missed.length, off: off_.length, why: listOf(why, 'or'), missed, left: usual ? 0 : asked.filter((s) => was(s, today) === null).length, shared: sharedBy(past, today, seen ?? [], zone, fit.settings.at) } : null;
  /* ---- when they stopped, and began again ---- */
  const on = [...new Set(mine.filter((y) => y.day <= today).map((y) => y.day))], gap = on.map((d, i) => ({ d, off: i ? daysFrom(on[i - 1]!, d) - 1 : 0 })).filter((y) => y.off >= DAY && daysFrom(y.d, today) < 28).at(-1), since = gap ? mine.filter((y) => within(y, gap.d, today)) : [];
  const power = (at_: number) => ({ now: progress.curve.find((p) => p.at === at_), then: progress.before.find((p) => p.at === at_) }), w = power(1200), most = !over && usual ? mostSince(mine.filter((y) => y.day <= today), end) : null;
  /* ---- how they are today ---- */
  const { off, ready, session, done } = fit.today, poor = signsOf(fit), /* (how much they've done is said already, where that's what it is) */ body = poor.filter((y) => !/\bweek\b/.test(y)), one = [session?.state === 'planned' && !done.includes(session.id) ? session : null, fit.next].find((s): s is Session => !!s && s.state === 'planned' && s.day >= today && (!sport || s.sport === sport as Sport)) ?? null;
  const stop = !well || over || !!off && (off.kind === 'ill' || off.kind === 'hurt') || !!one && (stopped(off, one) || (tired || one.day === today && poor.length > 1) && one.is.hard);
  const sports = ([['ride', ride], ['run', run], ['swim', swim]] as const).map(([s, v]) => { const y = (v?.activities ?? []).filter((z) => within(z, from, to)); return { sport: s, minutes: sum(y), times: y.length }; }).filter((y) => y.times).sort((p, q) => q.minutes - p.minutes);
  return { today, from, to, usual, over, short, sport, each, spans, minutes, times, before, like, fit: fitness, tired, week, plan: planned, broke: brokenBy(breaks, usual ? then : from, to, today), back: gap && !over ? { off: gap.off, days: daysFrom(gap.d, today) + 1, times: since.length } : null, last: mine.filter((y) => y.day <= today).at(-1) ?? null, first: first ?? null, power: w.now && w.then && sport !== 'run' && sport !== 'swim' ? { now: Math.round(w.now.value), then: Math.round(w.then.value) } : null,
    better: betterIn({ ...progress, days: [] }, sport ?? 'all').find((y) => y.up) ?? null, most, sports, ready: over || !ready ? null : tired ? body.length ? { word: ready.word, say: `${cap(saidToThem(listOf(body)))}.` } : null : poor.length ? { word: ready.word, say: ready.say } : null, next: stop ? null : one };
}
