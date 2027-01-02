// Their plan, for the app to draw. It asks for what the web's own page does (../screens/fitness/plan.tsx), and the season for the weeks that are too far off for that.
import type { FitSettings, Fitness } from '@inflite/contract';
import { PLANS } from '@inflite/fit';
import { changes, me, online } from '../data.ts';
import { useNow } from '../parts/now.ts';
import { addDays } from '../parts/words.ts';
import { go } from '../router.ts';
import { Asked, carry, menuOf, useSpots, type Ask } from '../screens/fitness/change.tsx';
import { AwaySheet, HurtSheet, IllSheet } from '../screens/fitness/off.tsx';
import { mine } from '../screens/fitness/race-reads.ts';
import { bothOf, useAstra, useDone, useFitness, useFitnessHome, useForm, usePlan, useSeason, useTraining, waits } from '../screens/fitness/reads.ts';
import { ofLine } from '../screens/fitness/starts.ts';
import { asNow, askedDay, linesOf, mondayOf, monthAfter, placed, planWeeks, spotsOf } from '../screens/fitness/week.ts';
import { older } from './bits.ts';
import { monthAsked, monthPaper, type Press as MonthPress } from './deep-month.ts';
import { deep14, insides } from './here.ts';
import { planPaper, type Press } from './fit-plan-paper.ts';
import type { Does, Maker, MakerProps } from './made.ts';
import { AGAIN, lost } from './page-bits.ts';
import { Not, sheet, usePaper, useShellSaid } from './wires.tsx';

/** (to an app from before 14 a month of it, and one that's not made yet, are the web's own pages, read) */
const Plan: Maker = (p) => { const { is, error } = useFitnessHome(), month = p.query.as === 'month'; return !me.value || month && !deep14() || is === 'older' || !is && error ? <Not say={p.say} wait={false} /> : !is ? <Not say={p.say} wait /> : month ? <TheMonth {...p} /> : <Weeks {...p} />; };
export default Plan;
const link = (from: string, today: string, day?: string) => { const q = new URLSearchParams({ ...(from === mondayOf(today) ? {} : { from }), ...(day ? { day } : {}) }).toString(); return `/fitness/plan${q ? `?${q}` : ''}`; };
/** What isn't about one session: the same four on the week and the month. */
const off = (p: 'ill' | 'hurt' | 'away' | 'end', f: Fitness, open: (a: Ask) => void) => p === 'ill' ? sheet((shut) => <IllSheet had={f.today.off ?? undefined} onClose={shut} />) : p === 'hurt' ? sheet((shut) => <HurtSheet settings={f.settings} onClose={shut} />) : p === 'away' ? sheet((shut) => <AwaySheet onClose={shut} />) : open({ is: 'end' });
/** Every week there is of it: what was done in those that have been, and what's to come. */
function useEvery(plan: FitSettings['plan'] | undefined, today: string, zone: string) {
  const monday = mondayOf(today), long = plan?.is === 'programme' ? PLANS.find((p) => p.id === plan.id)?.weeks ?? 12 : 0, start = plan?.is === 'programme' ? mondayOf(plan.from) : addDays(monday, -7 * 9), last = plan?.is === 'programme' ? addDays(start, long * 7) : addDays(monday, 21), begins = start > monday ? start : monday, ahead = usePlan(begins, last > begins ? last : addDays(begins, 7)), was = useForm(start < monday ? start : monday, addDays(today, 1));
  return { ahead, weeks: plan?.is !== 'none' && ahead.data && was.data ? planWeeks({ from: start, to: addDays(last, -1), done: was.data.weeks, spots: spotsOf(ahead.data.sessions, changes.value, zone), phases: ahead.data.weeks, counted: plan?.is === 'programme' ? start : undefined, today }) : [] };
}
function Weeks({ at, query, say }: MakerProps) {
  const clock = useNow(), { today, zone, now } = clock, day = askedDay(query.day), from = mondayOf(askedDay(query.from) ?? day ?? today), f = useFitness(), w = useTraining(from), season = useSeason(), astra = useAstra() === 'here', shell = useShellSaid(at), spots = useSpots(from);
  const plan = f.data?.settings.plan, { ahead, weeks } = useEvery(plan, today, zone), of = bothOf(f, w), week = w.data?.from === from ? w.data : undefined, fit = f.data && week && asNow(f.data, week.days.flatMap((d) => d.sessions), changes.value, zone, today);
  const days = week && linesOf(week, zone, today, changes.value), open = (ask: Ask) => sheet((shut) => <Asked ask={ask} onClose={shut} />), menus = Object.fromEntries((days ?? []).flatMap((d) => d.lines.filter((l) => l.state === 'ahead' || l.state === 'missed').map((l) => [l.id, menuOf({ ...ofLine(l), day: d.date }, open, today, { missed: l.state === 'missed', held: l.it?.held, eased: !!l.it?.eased })])));
  const got = fit && days ? planPaper({ f: fit, plan: week.plan, from, days, ...(day ? { day } : {}), today, now, zone, astra, inside: insides(), owner: mine(), menus, waits: Object.keys(menus).filter(waits), weeks, phase: ahead.data?.weeks.find((x) => x.from === from)?.phase ?? null, season: season.data?.season ?? null, changed: ahead.data?.changed ?? [], notes: [...shell, ...older(of, online.value, clock)] }) : undefined;
  const to = (monday: string) => go(link(monday, today), { replace: true });
  const press = (p: Press) => (value = '') => {
    if (typeof p === 'object') { if ('move' in p) return open({ is: 'move', of: p.move }); if ('menu' in p) return menus[p.menu]?.[p.at]?.onPick?.(); return to(p.turn ? addDays(from, p.turn * 7) : mondayOf(today)); }
    if (p === 'week') { const x = askedDay(value); return x && to(mondayOf(x)); } if (p === 'carry') { const [id, day] = value.split(' '), l = days?.flatMap((d) => d.lines).find((x) => x.id === id && x.state === 'ahead'), on = askedDay(day); return l && on && days!.some((d) => d.date === on) && !days!.some((d) => d.date === on && d.lines.includes(l)) ? carry(ofLine(l), on, spots, open, today) : undefined; }
    return fit && off(p, fit, open);
  };
  const does: Does = { [AGAIN]: () => of.refresh(), ...Object.fromEntries(Object.entries(got?.does ?? {}).map(([id, p]) => [id, press(p)])) }, lostIt = of.error && !of.waiting && !week;
  usePaper(say, plan?.is === 'none' && !deep14() ? null : got?.paper ?? (lostIt ? lost(f.data ? 'That week' : 'Your plan', of.error!, online.value, { up: { href: '/fitness', label: 'Fitness' } }) : undefined), does); return null;
}
/** A month of it (../screens/fitness/plan.tsx, TheMonth). */
function TheMonth({ at, query, say }: MakerProps) {
  const clock = useNow(), { today, zone, now } = clock, { first, on } = monthAsked(query, today), from = mondayOf(first), f = useFitness(), w = useTraining(mondayOf(today)), month = usePlan(from, addDays(from, 42)), done = useDone(from, addDays(from, 42)), season = useSeason(), shell = useShellSaid(at), { ahead, weeks } = useEvery(f.data?.settings.plan, today, zone), of = bothOf(bothOf(f, w), bothOf(month, done));
  const data = of.data, spots = data && spotsOf(data[1][0].sessions, changes.value, zone), open = (ask: Ask) => sheet((shut) => <Asked ask={ask} onClose={shut} />), to = (x: string, day?: string) => go(`/fitness/plan?as=month&from=${x}${day ? `&day=${day}` : ''}`, { replace: true });
  const got = data && spots && monthPaper({ f: data[0][0], plan: data[0][1].plan, first, on, today, now, zone, owner: mine(), spots, done: data[1][1].activities, phases: data[1][0].weeks, phase: ahead.data?.weeks.find((x) => x.from === mondayOf(today))?.phase ?? null, weeks, season: season.data?.season ?? null, changed: ahead.data?.changed ?? [], notes: [...shell, ...older(of, online.value, clock)] });
  const press = (p: MonthPress) => (value = '') => {
    if (typeof p === 'object') return p.turn ? to(monthAfter(first, p.turn)) : to(`${today.slice(0, 7)}-01`); if (p === 'day') { const x = askedDay(value); return x && to(first, x); } if (p === 'as') return value === 'week' ? go(first.slice(0, 7) === today.slice(0, 7) ? '/fitness/plan' : link(mondayOf(first), today), { replace: true }) : undefined;
    if (p !== 'carry') return data && off(p, data[0][0], open); const [id, day] = value.split(' '), s = data?.[1][0].sessions.map((x) => placed(x, changes.value, zone)).find((x) => !!x && x.id === id && x.state === 'planned'), x = askedDay(day); return s && x && x !== s.day ? carry(s, x, spots ?? null, open, today) : undefined;
  };
  const does: Does = { [AGAIN]: () => of.refresh(), ...Object.fromEntries(Object.entries(got?.does ?? {}).map(([id, p]) => [id, press(p)])) };
  usePaper(say, got?.paper ?? (of.error && !of.waiting ? lost('This month', of.error, online.value, { up: { href: '/fitness', label: 'Fitness' } }) : undefined), does); return null;
}
