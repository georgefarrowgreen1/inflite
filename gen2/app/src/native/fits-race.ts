// Race: how long there is, each week to it as tall as its hours, and how long it would take them. A week that's still to come is drawn only where there's a plan they made. Pure.
import type { Fitness, Season, SeasonWeek } from '@inflite/contract';
import { minutesShort } from '@inflite/ui/more/written.ts';
import { addDays, dateName, daysFrom, weekdayName } from '../parts/words.ts';
import { timeSaid } from '../screens/fitness/race.ts';
import { mainNext, racesAhead } from '../screens/fitness/season-words.ts';
import { minutesOf, mondayOf } from '../screens/fitness/week.ts';
import type { FitsAsk, FitsMade } from './fits-paper.ts';
import type { FitsRace } from './parts-fits.ts';
import type { Act } from './paper.ts';
import { agreed } from './fits-shape.ts';
import { aloud } from './fits-week.ts';

type Week = FitsRace['weeks'][number]; type Phase = NonNullable<Week['phase']>;
const AS: Record<SeasonWeek['phase'], Phase | null> = { base: 'steady', build: 'building', taper: 'easing', race: 'race', /** as the one before it: it's the shorter bar that says so */ easier: null };
const NAMES: Record<Phase, string> = { steady: 'Steady', building: 'Building', easing: 'Easing off', race: 'Race week' };
/** How far back, how far on with nothing to go to, and the most there's room for. */
const BACK = 5, ON = 12, MOST = 40;

/** The season as it may be gone by. Today's answer says which race is next as well, so where that came after it (`at` and `f.at`: when each was asked for) and says another, one's been moved, renamed, added or taken away
 *  since: then the whole of it is of a year that isn't so any more, and there's none till it's been asked for again. */
export function seasonBy(season: { data: Season | undefined; at: number }, f: { data: Pick<Fitness, 'race'> | undefined; at: number }, today: string): Season | null {
  const s = season.data; if (!s || !f.data || season.at >= f.at) return s ?? null; const next = f.data.race, first = racesAhead(s, today)[0]; if (!next || next.day < today) return first ? null : s;
  // (one that's further off than the season goes isn't in it)
  const its = s.races.find((r) => r.id === next.id); return (its ? its.day === next.day && its.name === next.name : next.day > s.to) && !(first && first.day < next.day) ? s : null;
}
/** The one it all goes to: the season's next main one, or whatever InFlite has as next. One that's been never is, however old the season is. */
export const raceFor = (o: { a: Pick<FitsAsk['a'], 'f' | 'today'>; season: FitsAsk['season'] }): { id: string; name: string; day: string } | null => { const m = o.season && mainNext(o.season, o.a.today); return m ? { id: m.id, name: m.name, day: m.day } : o.a.f.race && o.a.f.race.day >= o.a.today ? o.a.f.race : null; };
/** "7 h 55", and what's under an hour to the second. */
export const howLong = (secs: number): string => secs < 3600 ? timeSaid(secs) : minutesShort(Math.round(secs / 60));

/** The weeks as bars, up to `until`: only up to this one where nothing's agreed. */
function weeksOf(o: FitsAsk, until: string | null): Pick<FitsRace, 'weeks' | 'now' | 'phases'> & { building?: string } {
  const { today, f } = o.a, s = o.season; if (!s) return { weeks: [], now: 0, phases: [] }; const monday = mondayOf(today), on = agreed(f, s), name = (from: string) => from === monday ? 'This week' : `Week of ${dateName(from, today)}`;
  // (each beside the last: one that's missing ends it there, as the bars are weeks and nothing says so of a gap)
  const past: typeof s.past = []; for (let m = addDays(monday, -7); past.length < BACK; m = addDays(m, -7)) { const w = s.past.find((x) => x.from === m); if (!w) break; past.unshift(w); }
  const come = on ? s.weeks.filter((w) => w.from >= monday && (!until || w.from <= until)).slice(0, until ? MOST - past.length : ON + 1) : [], phases = [...past.map((w) => w.phase), ...(on ? come.map((w) => w.phase) : [undefined])], is: (Phase | undefined)[] = [];
  phases.forEach((p) => { is.push(p === undefined ? undefined : AS[p] ?? is.at(-1)); });
  // (from this week on each has a name: an easier one with none before it is as the one after. One that's been is only what's known of it)
  for (let i = is.length - 2; i >= past.length; i--) if (!is[i]) is[i] = is[i + 1]; if (on) for (let i = past.length; i < is.length; i++) is[i] ??= 'steady';
  const so = Math.round(o.six?.weeks.find((w) => w.from === monday)?.minutes ?? 0), week = (from: string, minutes: number, i: number, text: string): Week => ({ id: from, minutes, ...(is[i] ? { phase: is[i] } : {}), title: name(from), text, says: `${name(from)}: ${text}` });
  const weeks = [...past.map((w, i) => week(w.from, w.minutes, i, w.minutes ? minutesShort(w.minutes) : 'Nothing recorded')), ...(on ? come.map((w, i) => week(w.from, w.minutes, past.length + i, `${NAMES[is[past.length + i]!]}, ${w.minutes ? `about ${minutesShort(w.minutes)}` : 'nothing planned'}`)) : [week(monday, so, past.length, so ? `${minutesShort(so)} so far` : 'Nothing yet')])];
  const now = Math.min(past.length, Math.max(0, weeks.length - 1)), starts = is.findIndex((p, i) => i > now && p === 'building'); return { weeks, now, phases: is.flatMap((p, i) => p && p !== is[i - 1] ? [{ at: i, label: NAMES[p] }] : []), ...(is[now] === 'steady' && starts > 0 ? { building: weeks[starts]!.id } : {}) };
}

/** How long they've been out today, in minutes, and null where they haven't been: a race that's been ridden has no result till one's put in. */
function doneToday({ a, day }: FitsAsk): number | null { const its = a.week?.find((d) => d.date === a.today)?.lines.filter((l) => l.state === 'done') ?? []; return its.length ? its.reduce((n, l) => n + Math.round(minutesOf(l)), 0) : day.did.length ? day.did.reduce((n, b) => n + b.minutes, 0) : null; }
export function raceOf(o: FitsAsk): FitsMade {
  const { f, today, owner } = o.a, base = { id: 'race', k: 'fitsRace' as const, label: 'Race' }, race = raceFor(o), planned = f.settings.plan.is !== 'none', plan: Act = { id: 'race:plan', label: 'Make a plan', kind: 'go', href: '/fitness/plan/new' }, add: Act = { id: 'race:add', label: 'Add a race', href: '/fitness/races' }, made = (part: FitsMade['part']): FitsMade => ({ part, does: {} }), acts = (all: Act[]) => all.length ? { now: [{ id: 'race:none', k: 'acts' as const, acts: all }] } : {};
  // (whoever runs InFlite has Races for now, so nobody else is shown a way there)
  if (!race) {
    if (!planned) return made({ ...base, says: 'Race, no race yet', none: { title: 'No race yet', text: owner ? 'Make a plan, and your weeks are here. Add a race, and it builds to that.' : 'Make a plan, and your weeks are here.', acts: [plan, ...(owner ? [add] : [])] } });
    const { building: _, ...weeks } = weeksOf(o, null); return made({ ...base, says: 'Race, no race yet', got: { title: 'No race yet', ...(owner ? { text: 'Add one, and your plan builds to it.' } : {}), ...weeks }, ...acts(owner ? [{ ...add, kind: 'go' }] : []) });
  }
  const days = daysFrom(today, race.day), href = owner ? { href: `/fitness/races/${encodeURIComponent(race.id)}` } : {}; if (days <= 0) { const did = doneToday(o); return made({ ...base, says: `Race, ${race.name} is today${did === null ? '' : did ? `, ${aloud(did, true)} done` : ', and done'}`, got: { title: race.name, text: did === null ? 'Today. Go well.' : did ? `Today. ${minutesShort(did)} done.` : 'Today, and done.', ...href, now: 0, weeks: [], phases: [] } }); }
  const { building, ...weeks } = weeksOf(o, race.day), when = `${weekdayName(race.day)} ${dateName(race.day, today)}.`, more = !planned ? 'Make a plan, and every week until it is here.' : o.season?.guessed ? 'The weeks until it come once there’s a little more to go by.' : building ? `The building starts on ${dateName(building, today)}.` : '', times = owner ? timesOf(o) : [];
  return made({ ...base, says: `Race, ${days} ${days === 1 ? 'day' : 'days'} to ${race.name}`, got: { days: { value: String(days), label: days === 1 ? 'day to go' : 'days to go' }, title: race.name, text: [when, more].filter(Boolean).join(' '), ...href, ...weeks, ...(times.length ? { times } : {}) }, ...acts(planned ? [] : [plan]) });
}
/** How long it would take them as they are, and what their goal asks. Neither is a promise of the day, and nothing says it is. */
function timesOf({ more: { times: t, race }, season, a }: FitsAsk): NonNullable<FitsRace['times']> {
  if (!t || !race || race.id !== raceFor({ a, season })?.id) return []; const { are, goal } = t, asks = !goal || goal.watts === null ? '' : goal.watts > 0 ? `It asks for ${goal.watts} W more.` : 'You could do that now.';
  return [...(are ? [{ value: howLong(are), label: 'As you are' }] : []), ...(goal ? [{ value: howLong(goal.secs), label: 'Your goal', ...(asks ? { text: asks } : {}) }] : [])];
}
