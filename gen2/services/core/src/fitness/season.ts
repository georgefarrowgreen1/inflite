// The year they're in the middle of: how fit they've been week by week, where it's going, and what's in it. The sums are packages/fit's
// (season.ts there). Here is what they're done from, what they come to in words, and what a change would do before anyone makes it.
import { Refused, type FitSettings, type Race, type Season, type SeasonRace, type Stretch } from '@inflite/contract';
import { LEVELS, easyAfter, seasonOf, taperOf, wallOf, type Load, type SeasonAsk } from '@inflite/fit';
import type { Handlers } from '@inflite/server';
import type { Env } from '../env.ts';
import { cap, count, dateName, weekdayName } from '../views/say.ts';
import { addDays, dayAt, daysFrom, isDay, weekday, zoneOr } from '../views/when.ts';
import { breaksOf, broken, offNow, right } from './breaks.ts';
import { daysOf, formOf, seriesOf, type Asking, type DayDone } from './form.ts';
import { personOf } from './plan.ts';
import { racesOf, weighed } from './races.ts';
import { sessionsOf } from './sessions.ts';
import { chosenIn } from './settings.ts';

const BACK = 2, MONTHS = 12, LATELY = 56, WEEK = 7, monday = (d: string) => addDays(d, 1 - weekday(d));
/** The first of the month so many on from this day's. */
const month = (day: string, n: number) => { const m = Number(day.slice(0, 4)) * 12 + Number(day.slice(5, 7)) - 1 + n; return `${Math.floor(m / 12)}-${String(m % 12 + 1).padStart(2, '0')}-01`; };
interface Ground { today: string; from: string; to: string; settings: FitSettings; ask: SeasonAsk; races: Race[]; breaks: Stretch[]; past: Season['past']; /** this week's so far, and today's of that */ done: { load: number; minutes: number; today: number }; guessed: boolean; series: Load[] }

/** All that the year's worked out from. */
async function groundOf(c: Asking): Promise<Ground> {
  const db = c.env.DB, me = c.actor.account, zone = zoneOr(c.actor.zone), today = dayAt(zone, +c.now), from = month(today, -BACK), to = addDays(month(today, MONTHS - BACK), -1), since = addDays(today, -LATELY);
  const [p, days, sessions, theyHave, breaks, times, went] = await Promise.all([personOf(db, me), daysOf(c), sessionsOf(c, today, addDays(today, 15)), racesOf(c, { from }), breaksOf(c, from, to),
    db.prepare('SELECT a.day, sum(a.seconds) / 60.0 AS minutes, sum(a.load) AS load FROM fit_activities a JOIN items i ON i.id = a.item WHERE a.account = ?1 AND a.day >= ?2 AND a.day <= ?3 AND i.deleted IS NULL GROUP BY a.day').bind(me, monday(from) < since ? monday(from) : since, today).all<{ day: string; minutes: number; load: number }>(),
    db.prepare("SELECT count(*) AS n, sum(state IN ('done', 'reduced')) AS did FROM fit_sessions WHERE account = ?1 AND day >= ?2 AND day < ?3 AND state IN ('done', 'reduced', 'skipped', 'missed')").bind(me, since, today).first<{ n: number; did: number }>()]);
  const races = weighed(theyHave, today), settings = p?.settings ?? chosenIn(null), series = seriesOf(days, today), morning = seriesOf(days as DayDone[], addDays(today, -1)).at(-1), guessed = !formOf(days, today, series), level = LEVELS[settings.level], known = !guessed && morning, by = new Map(times.results.map((t) => [t.day, t]));
  const sum = (first: string, last: string) => { let load = 0, minutes = 0; for (const [d, t] of by) if (d >= first && d <= last) { load += t.load; minutes += t.minutes; } return { load, minutes }; }, long = Math.min(LATELY, days.length ? daysFrom(days[0]!.day, today) : 0), lately = sum(since, addDays(today, -1));
  // what's planned for the days the plan has got to. One with nothing on it is a day off, and what's been done today counts with what's left of it
  const plan: { [day: string]: number } = {}, lasts: { [day: string]: number } = {}, end = p?.planned && settings.plan.is !== 'none' ? p.planned.end : today; for (let d = today; d <= end && d <= addDays(today, 14); d = addDays(d, 1)) if (d !== today || by.has(d)) { plan[d] = by.get(d)?.load ?? 0; lasts[d] = by.get(d)?.minutes ?? 0; } for (const s of sessions) if (s.state === 'planned') { plan[s.day] = (plan[s.day] ?? 0) + s.is.load; lasts[s.day] = (lasts[s.day] ?? 0) + s.is.minutes; }
  // (what a week that's been was for, as the plan had it: one it never had, or had no word for, says nothing)
  const was = new Map((p?.planned?.weeks ?? []).map((w) => [w.from, w.phase])), past: Season['past'] = []; for (let m = monday(from) < from ? addDays(monday(from), 7) : monday(from); m < monday(today); m = addDays(m, 7)) { const w = sum(m, addDays(m, 6)), at = series.find((x) => x.day === wallOf(addDays(m, 6))), phase = was.get(m); if (at) past.push({ from: m, load: Math.round(w.load), minutes: Math.round(w.minutes), fitness: Math.round(at.ctl), ...(phase ? { phase } : {}) }); }
  const theirs = races.filter((r) => !r.result && r.day >= today && r.day <= to);
  return { today, from, to, settings, races, breaks, past, done: { ...sum(monday(today), today), today: by.get(today)?.minutes ?? 0 }, guessed, series, ask: {
    today, fitness: known ? known.ctl : level, fatigue: known ? known.atl : level, days: settings.days, mode: settings.mode, planned: plan, lasts, did: by.get(today)?.minutes ?? 0, phases: Object.fromEntries((p?.planned?.weeks ?? []).map((w) => [w.from, w.phase])), until: to,
    races: theirs.map((r) => ({ id: r.id, name: r.name, day: r.day, kind: r.kind, ...(r.matters ? { matters: r.matters } : {}), ...(r.target ? { minutes: Math.round(r.target / 60) } : {}) })), breaks: breaks.map((b) => broken(b, settings)),
    ...(went && went.n >= 8 ? { kept: went.did / went.n } : {}), ...(long >= 21 && !guessed ? { usual: lately.load / long * 7, ...(lately.minutes > 300 ? { rate: lately.load / lately.minutes * 60 } : {}) } : {}) } };
}
/** The next race it's all for, or the next of any. */
const nextOf = (races: SeasonRace[]) => races.find((r) => r.days >= 0 && r.matters === 'main') ?? races.find((r) => r.days >= 0) ?? null;
const inDays = (n: number, name: string) => n === 0 ? `${name} is today` : n === 1 ? `${name} is tomorrow` : `${n} days to ${name}`;
function sayOf(r: SeasonRace | null, off: Stretch | null, g: Pick<Ground, 'ask'>): { title: string; say: string } {
  const title = r ? inDays(r.days, r.name) : 'Your year'; if (off?.kind === 'ill') return { title, say: 'Get better first. The plan waits for you.' }; if (off?.kind === 'hurt') return { title, say: 'Let that mend. The plan goes round it.' };
  if (!r) return { title, say: 'Add a race, and your plan builds to it.' }; if (r.state === 'week') return { title, say: r.days ? 'The work’s done. Rest, and turn up fresh.' : 'Go and enjoy it.' }; if (r.matters === 'main' && r.state === 'taper') return { title, say: 'You’re easing off now, so you turn up fresh.' };
  if (r.wants === 'time') return { title, say: 'It’s sooner than your training would like. Take it steadily on the day.' }; if (r.wants === 'longer') return { title, say: 'You’re on time. A longer day now and then would help.' }; if (off?.kind === 'away') return { title, say: 'You’re away. There’s time to make it up.' };
  return { title, say: r.state === 'far' ? 'There’s plenty of time. Keep ticking over.' : g.ask.mode === 'hold' || r.fitness <= Math.round(g.ask.fitness) + 1 ? 'You’re on time, and holding steady.' : 'You’re on time, and still building.' };
}
/** The year, from what there is. */
function yearOf(g: Ground, ask = g.ask, breaks = g.breaks, races: Pick<Race, 'id' | 'name' | 'day' | 'kind' | 'matters' | 'result'>[] = g.races): Season {
  const made = seasonOf(ask), at = new Map(made.races.map((r) => [r.id, r])), fit = (day: string) => Math.round(g.series.find((d) => d.day === wallOf(day))?.ctl ?? 0);
  const all: SeasonRace[] = races.filter((r) => r.day <= g.to).map((r) => { const m = at.get(r.id), is = { id: r.id, name: r.name, day: r.day, kind: r.kind, matters: r.matters ?? 'main' as const }; return m ? { ...is, days: m.days, fitness: m.fitness, low: m.low, high: m.high, form: m.form, taper: m.taper, state: m.state, wants: m.wants } : { ...is, days: daysFrom(g.today, r.day), fitness: fit(r.day), low: fit(r.day), high: fit(r.day), form: 0, taper: 0, state: 'been' as const, wants: null }; }).sort((a, b) => a.day < b.day ? -1 : a.day > b.day ? 1 : 0);
  const next = nextOf(all.filter((r) => r.state !== 'been')), before = next && next.days > 21 ? made.weeks.filter((w) => w.from > g.today && w.from < next.day && (w.phase === 'base' || w.phase === 'build')) : [], whole = before.length > 1 ? before : made.weeks.slice(1, 13), weeks = made.weeks.map(({ breaks: _, ...w }, i) => i ? w : { ...w, load: w.load + Math.round(g.done.load) - (g.ask.planned?.[g.today] !== undefined ? Math.round(lookToday(g)) : 0), minutes: Math.round((w.minutes + g.done.minutes - g.done.today) / 5) * 5 });
  return { today: g.today, from: g.from, to: g.to, fitness: Math.round(ask.fitness), guessed: g.guessed, past: g.past, weeks, races: all, breaks, ...sayOf(next, offNow(breaks, g.today), { ask }), hours: whole.length ? Math.round(whole.reduce((n, w) => n + w.minutes, 0) / whole.length / 5) * 5 : 0 };
}
/** What's been done today is in this week's sum already (its minutes too: `did`). */
const lookToday = (g: Ground) => g.series.at(-1)?.day === wallOf(g.today) ? g.series.at(-1)!.tss : 0;

/* ---- what if ---- */
const WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'], inWords = (n: number, one: string) => `${WORDS[n] ?? n} ${one}${n === 1 ? '' : 's'}`, weeksOf = (days: number) => inWords(Math.max(1, Math.round(days / WEEK)), 'week');
const main = (all: SeasonRace[]) => all.filter((r) => r.state !== 'been' && r.matters === 'main');
/** What it costs, or gives, on the days that matter. */
const moved = (was: Season, now: Season) => { const by = new Map(was.races.map((r) => [r.id, r])); return main(now.races).flatMap((r) => { const b = by.get(r.id); return b ? [r.fitness - b.fitness] : []; }); };
export const seasonViews: Pick<Handlers<'core', Env>, 'season.get' | 'season.try'> = {
  async 'season.get'(c) { return { season: yearOf(await groundOf(c)) }; },
  async 'season.try'(c) {
    const g = await groundOf(c), now = yearOf(g), b = c.body, says: string[] = [], no = (field: string, say: string) => new Refused('bad_request', say, { field });
    if (b.do === 'race') {
      if (!isDay(b.day) || b.day < g.today) throw no('day', 'Choose a day that’s still to come.'); if (b.day > g.to) throw no('day', `Choose a day up to ${dateName(g.to, g.today)}.`);
      const r = { id: 'new', name: b.name, day: b.day, kind: b.kind, matters: b.matters }, then = yearOf(g, { ...g.ask, races: [...g.ask.races, r] }, g.breaks, [...g.races, r]), its = then.races.find((x) => x.id === 'new')!, mains = main(then.races).filter((x) => x.id !== 'new'), prev = mains.filter((x) => x.day <= b.day).at(-1), next = mains.find((x) => x.day > b.day), apart = prev ? daysFrom(prev.day, b.day) : Infinity, gap = next ? daysFrom(b.day, next.day) : Infinity;
      const close = b.matters === 'main' && Math.min(apart, gap) < 21, soon = its.wants === 'time' || b.matters === 'main' && its.days < 28, when = `${b.name} on ${dateName(b.day, g.today)}${prev ? `, ${weeksOf(apart)} after ${prev.name}` : ''}.`;
      if (close) says.push(`It’s too near ${(gap < apart ? next : prev)!.name} to train for both. Make one of them for fun`); const easy = taperOf(b.matters, its.fitness); if (b.matters !== 'fun') says.push(`${cap(inWords(easy, 'easier day'))} before it, and a few after`); else says.push('Your plan stays as it is, but for the day itself');
      if (next && b.matters === 'main' && prev) says.push(`${next.name} gets ${weeksOf(gap)}, not ${WORDS[Math.round(daysFrom(prev.day, next.day) / WEEK)] ?? Math.round(daysFrom(prev.day, next.day) / WEEK)}`); if (its.wants === 'longer') says.push('A longer day now and then would help');
      return { season: { ...then, title: close ? 'You could, but not for both' : soon ? 'You could, but it’s soon' : 'Yes, there’s room for it', say: when }, says };
    }
    if (b.do === 'break') {
      right(b, g.today); const { do: _, ...stretch } = b, it: Stretch = { id: 'new', revision: 0, ...stretch }, all = [...g.breaks, it].sort((x, y) => x.from < y.from ? -1 : 1), then = yearOf(g, { ...g.ask, breaks: all.map((x) => broken(x, g.settings)) }, all), cost = -Math.min(0, ...moved(now, then)), long = b.to ? daysFrom(b.from, b.to) + 1 : 0, hit = main(then.races).find((r) => b.to && r.day >= b.from && r.day <= b.to);
      const nothing = broken(it, g.settings).share === 0, span = b.to ? b.from === b.to ? `on ${dateName(b.from, g.today)}` : `from ${b.from.slice(0, 7) === b.to.slice(0, 7) ? Number(b.from.slice(8)) : dateName(b.from, g.today)} to ${dateName(b.to, g.today)}` : 'until you’re better';
      if (nothing && easyAfter(long)) says.push(`Then ${inWords(easyAfter(long), 'easy day')}, and back into it from there`); const next = main(then.races).find((r) => r.day > (b.to ?? g.today)); if (next && cost <= 3) says.push(`The build to ${next.name} carries on after it`); if (cost > 3) says.push('Don’t try to make it up all at once: that’s when people get hurt');
      return { season: { ...then, title: hit ? `You’d miss ${hit.name}` : !main(now.races).length ? 'You’d soon have it back' : cost <= 3 ? 'You’d still make it' : cost <= 8 ? 'You’d feel it a little' : 'It would cost you', say: `${nothing ? 'Nothing at all' : 'Less than usual'} ${span}.` }, says };
    }
    // the day furthest from the others they have, and an hour at most
    const days = [...g.settings.days], free = days.flatMap((m, i) => m ? [] : [i]), had = days.filter((m) => m > 0).sort((x, y) => x - y); if (!free.length) throw new Refused('cannot', 'You’ve something every day already. A rest day would do you more good.');
    const far = (i: number) => Math.min(...days.flatMap((m, j) => m ? [Math.min((i - j + 7) % 7, (j - i + 7) % 7)] : [])), add = free.sort((x, y) => far(y) - far(x) || y - x)[0]!, mins = had.length ? Math.min(60, had[had.length >> 1]!) : 45, total = days.reduce((n, m) => n + m, 0); days[add] = mins;
    // (somebody who already does more than the time they've said does that much more again)
    const then = yearOf(g, { ...g.ask, days, ...(g.ask.usual && total ? { usual: g.ask.usual * (1 + mins / total) } : {}) }), gain = Math.max(0, ...moved(now, then)), left = days.filter((m) => !m).length;
    says.push(left ? `${cap(inWords(left, 'rest day'))} a week, not ${WORDS[left + 1]}` : 'No rest day at all: take one whenever you need it'); says.push('Every fourth week still eases off');
    return { season: { ...then, title: gain >= 1 ? 'Stronger, if you sleep' : 'Not much in it', say: `An easy ${mins === 60 ? 'hour' : count(mins, 'minute')} every ${weekdayName(addDays(monday(g.today), add))}.` }, says, days };
  },
};
