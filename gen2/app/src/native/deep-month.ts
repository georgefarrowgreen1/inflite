// Their plan a month at a time, for the app to draw from 14 on (../screens/fitness/plan.tsx, TheMonth and OneDay): each day as high as what's in it, one that's to come carried to another by hand, and the day that's picked under it. The sums and the words of each day are ../screens/fitness/week.ts's. Pure.
import type { AnswerOf, FitBrief, Fitness, Season } from '@inflite/contract';
import { minutesSaid, minutesShort } from '@inflite/ui/more/written.ts';
import { dateName, dayName, distance, monthName } from '../parts/words.ts';
import { offSaid } from '../screens/fitness/season-words.ts';
import { askedDay, clashOf, headSaid, mondayOf, monthLoad, type Phase, type PlanWeek, type Spot, type Week } from '../screens/fitness/week.ts';
import { list } from './bits.ts';
import { INK, shareOf } from './deep-bits.ts';
import { changedPart, itsPart, noPlan, planMenu, weeksPart } from './fit-plan-paper.ts';
import { acts, type Page } from './page-bits.ts';
import type { Act, Part, Row } from './paper.ts';
import type { DeepMonth, DeepMonthDay } from './parts-deep.ts';

export type Press = { turn: -1 | 0 | 1 } | 'as' | 'day' | 'carry' | 'ill' | 'hurt' | 'away' | 'end';
export interface Shown {
  f: Fitness; plan: Week['plan']; /** the month's own first day */ first: string; on: string | null; today: string; now: number; zone: string; owner: boolean; spots: Spot[]; done: FitBrief[]; phases: { from: string; phase: Phase }[];
  /** this week's */ phase: Phase; /** every week there is of the plan */ weeks: PlanWeek[]; season: Season | null; changed: AnswerOf<'plan.get'>['changed']; notes: Part[];
}
/** Which month, and which day of it: the one that's asked for, or today where it's this month. */
export function monthAsked(q: { from?: string; day?: string; as?: string }, today: string): { first: string; on: string | null } { const day = askedDay(q.day), first = `${(askedDay(q.from) ?? day ?? today).slice(0, 7)}-01`; return { first, on: day ?? (first.slice(0, 7) === today.slice(0, 7) ? today : null) }; }
const glyphOf = (sport: string) => sport === 'ride' ? 'bike' : sport === 'run' || sport === 'walk' ? 'shoes' : 'fitness';

export function monthPaper(a: Shown): { paper: Page; does: Record<string, Press> } {
  const { f, first, on, today, spots, done } = a, does: Record<string, Press> = { as: 'as', month: 'day', carry: 'carry' }, press = (id: string, label: string, p: Press, o: Partial<Act> = {}): Act => { does[id] = p; return { id, label, ...o }; }, none = f.settings.plan.is === 'none', here = first.slice(0, 7) === today.slice(0, 7), bad = !!f.today.off && !!offSaid(f.today.off, today);
  const grid = monthLoad(first.slice(0, 7), { spots, done, weeks: a.phases, race: f.race, today, hrefOf: () => '' }), all = grid.flatMap((w) => w.days), most = Math.max(1, ...all.map((d) => d.load ?? 0)), days = all.map((d) => d.date);
  const cell = (d: (typeof all)[number]): DeepMonthDay => {
    const its = spots.filter((s) => s.day === d.date), did = done.some((x) => x.day === d.date), go = d.date >= today ? its.find((s) => s.state === 'planned') : undefined, hard = its.some((s) => s.hard && (d.ahead ? s.state === 'planned' : s.state === 'done' || s.state === 'reduced')), name = d.said.slice(0, d.said.indexOf(', '));
    // (it can still be put there: it's asked about once more when it's let go)
    const meets = go?.hard ? Object.fromEntries(days.filter((x) => x >= today && x !== d.date).flatMap((x) => { const c = clashOf(spots, go.id, x); return c ? [[x, c.replace(' Move it anyway?', '')]] : []; })) : {};
    return { day: d.date, n: d.number, name, said: d.said, ...(d.load ? { part: shareOf(d.load, most), ink: hard ? INK.hard : INK.middle } : {}), ...(did ? { done: true as const } : {}), ...(d.mark ? { race: true as const } : {}), ...(d.today ? { today: true as const } : {}), ...(d.date < today ? { past: true as const } : {}), ...(d.out ? { out: true as const } : {}), ...(go ? { carry: go.id } : {}), ...(Object.keys(meets).length ? { meets } : {}) };
  };
  const month: DeepMonth = { ...(on && days.includes(on) ? { on } : {}), weeks: grid.map((w) => { const from = w.days[0]!.date, long = w.days.reduce((n, d) => n + done.reduce((m, x) => m + (x.day === d.date ? x.minutes : 0), 0) + spots.reduce((m, s) => m + (s.day === d.date && s.state === 'planned' && d.date >= today ? s.minutes : 0), 0), 0); return { id: from, label: [dateName(from, today), w.phase.toLowerCase()].filter(Boolean).join(', '), ...(long ? { end: minutesShort(long) } : {}), days: w.days.map(cell) }; }) };
  const turn = [press('before', 'The month before', { turn: -1 }, { glyph: 'back', small: true }), ...(here ? [] : [press('here', 'This month', { turn: 0 })]), press('after', 'The month after', { turn: 1 }, { glyph: 'next', small: true })], head = headSaid(a.plan, a.phase), says = [a.plan?.name, head].filter(Boolean).join('. ');
  return { does, paper: { title: `${monthName(first)}${first.slice(0, 4) === today.slice(0, 4) ? '' : ` ${first.slice(0, 4)}`}`, ...(says ? { says } : {}), look: 'plain', up: { href: '/fitness', label: 'Fitness' }, acts: [planMenu({ none, bad, other: { id: 'week', label: 'See the week', glyph: 'calendar', href: '/fitness/plan' }, press })],
    parts: [...(none ? [noPlan()] : []), ...a.notes, { id: 'as', k: 'choose', label: 'Show', on: 'month', items: [{ id: 'week', label: 'Week' }, { id: 'month', label: 'Month' }] }, { id: 'month', k: 'deepMonth', ...month }, ...acts('turn', turn), ...(on ? dayPart(a, on) : []), ...weeksPart({ weeks: a.weeks, season: none ? null : a.season, today, from: mondayOf(on ?? first), race: f.race }), ...itsPart(a), ...changedPart(a.changed, a.zone, today)] } };
}
/** What's in the day that's picked, and the way to its week. */
function dayPart({ f, spots, done, today }: Shown, day: string): Part[] {
  const did = done.filter((x) => x.day === day), left = spots.filter((s) => s.day === day && s.state !== 'done' && s.state !== 'reduced'), race = f.race?.day === day ? f.race.name : null, monday = mondayOf(day), rows: Row[] = [
    ...(race ? [{ id: 'day:race', title: `${race}, race day`, glyph: 'flag' }] : []), ...did.map((x): Row => ({ id: x.id, title: x.title, detail: [minutesSaid(x.minutes), x.distance ? distance(x.distance) : ''].filter(Boolean).join(', '), ...(x.load ? { end: `Load ${x.load}` } : {}), glyph: glyphOf(x.sport), href: `/fitness/activities/${x.id}` })),
    ...left.map((s): Row => ({ id: s.id, title: s.name, detail: [minutesSaid(s.minutes), s.state === 'skipped' ? 'skipped' : s.state === 'missed' || day < today ? 'not done' : ''].filter(Boolean).join(', '), ...(s.load ? { end: `Load ${s.load}` } : {}), glyph: glyphOf(s.sport), href: `/fitness/session/${s.id}` }))];
  return list('day', rows.length ? rows : [{ id: 'day:none', title: day < today ? 'Nothing planned or recorded' : 'Nothing planned', tone: 'past' }], { title: dayName(day, today), end: { id: 'its', label: 'Its week', href: `/fitness/plan?${monday === mondayOf(today) ? '' : `from=${monday}&`}day=${day}` } });
}
