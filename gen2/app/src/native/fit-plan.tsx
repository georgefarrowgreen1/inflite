// Their plan, for the app to draw. It asks for what the web's own page does (../screens/fitness/plan.tsx), and the season for the weeks that are too far off for that.
import { PLANS } from '@inflite/fit';
import { changes, me, online } from '../data.ts';
import { useNow } from '../parts/now.ts';
import { addDays } from '../parts/words.ts';
import { go } from '../router.ts';
import { Asked, carry, menuOf, useSpots, type Ask } from '../screens/fitness/change.tsx';
import { AwaySheet, HurtSheet, IllSheet } from '../screens/fitness/off.tsx';
import { mine } from '../screens/fitness/race-reads.ts';
import { bothOf, useAstra, useFitness, useFitnessHome, useForm, usePlan, useSeason, useTraining, waits } from '../screens/fitness/reads.ts';
import { ofLine } from '../screens/fitness/starts.ts';
import { asNow, askedDay, linesOf, mondayOf, planWeeks, spotsOf } from '../screens/fitness/week.ts';
import { older } from './bits.ts';
import { insides } from './here.ts';
import { planPaper, type Press } from './fit-plan-paper.ts';
import type { Does, Maker, MakerProps } from './made.ts';
import { AGAIN, lost } from './page-bits.ts';
import { Not, sheet, usePaper, useShellSaid } from './wires.tsx';

/** (a month of it, and making one, are the web's own pages, read) */
const Plan: Maker = (p) => { const { is, error } = useFitnessHome(); return !me.value || p.query.as === 'month' || is === 'older' || !is && error ? <Not say={p.say} wait={false} /> : !is ? <Not say={p.say} wait /> : <Weeks {...p} />; };
export default Plan;
const link = (from: string, today: string, day?: string) => { const q = new URLSearchParams({ ...(from === mondayOf(today) ? {} : { from }), ...(day ? { day } : {}) }).toString(); return `/fitness/plan${q ? `?${q}` : ''}`; };
function Weeks({ at, query, say }: MakerProps) {
  const clock = useNow(), { today, zone, now } = clock, day = askedDay(query.day), monday = mondayOf(today), from = mondayOf(askedDay(query.from) ?? day ?? today), f = useFitness(), w = useTraining(from), season = useSeason(), astra = useAstra() === 'here', shell = useShellSaid(at), spots = useSpots(from);
  const plan = f.data?.settings.plan, long = plan?.is === 'programme' ? PLANS.find((p) => p.id === plan.id)?.weeks ?? 12 : 0, start = plan?.is === 'programme' ? mondayOf(plan.from) : addDays(monday, -7 * 9), last = plan?.is === 'programme' ? addDays(start, long * 7) : addDays(monday, 21), begins = start > monday ? start : monday;
  const ahead = usePlan(begins, last > begins ? last : addDays(begins, 7)), was = useForm(start < monday ? start : monday, addDays(today, 1)), of = bothOf(f, w), week = w.data?.from === from ? w.data : undefined, fit = f.data && week && asNow(f.data, week.days.flatMap((d) => d.sessions), changes.value, zone, today);
  const days = week && linesOf(week, zone, today, changes.value), open = (ask: Ask) => sheet((shut) => <Asked ask={ask} onClose={shut} />), menus = Object.fromEntries((days ?? []).flatMap((d) => d.lines.filter((l) => l.state === 'ahead' || l.state === 'missed').map((l) => [l.id, menuOf({ ...ofLine(l), day: d.date }, open, today, { missed: l.state === 'missed', held: l.it?.held, eased: !!l.it?.eased })])));
  const weeks = ahead.data && was.data ? planWeeks({ from: start, to: addDays(last, -1), done: was.data.weeks, spots: spotsOf(ahead.data.sessions, changes.value, zone), phases: ahead.data.weeks, counted: plan?.is === 'programme' ? start : undefined, today }) : [];
  const got = fit && days ? planPaper({ f: fit, plan: week.plan, from, days, ...(day ? { day } : {}), today, now, zone, astra, inside: insides(), owner: mine(), menus, waits: Object.keys(menus).filter(waits), weeks, phase: ahead.data?.weeks.find((x) => x.from === from)?.phase ?? null, season: season.data?.season ?? null, changed: ahead.data?.changed ?? [], notes: [...shell, ...older(of, online.value, clock)] }) : undefined;
  const to = (monday: string) => go(link(monday, today), { replace: true });
  const press = (p: Press) => (value = '') => {
    if (typeof p === 'object') { if ('move' in p) return open({ is: 'move', of: p.move }); if ('menu' in p) return menus[p.menu]?.[p.at]?.onPick?.(); return to(p.turn ? addDays(from, p.turn * 7) : mondayOf(today)); }
    if (p === 'week') { const x = askedDay(value); return x && to(mondayOf(x)); } if (p === 'carry') { const [id, day] = value.split(' '), l = days?.flatMap((d) => d.lines).find((x) => x.id === id && x.state === 'ahead'), on = askedDay(day); return l && on && days!.some((d) => d.date === on) && !days!.some((d) => d.date === on && d.lines.includes(l)) ? carry(ofLine(l), on, spots, open, today) : undefined; }
    if (p === 'ill') return sheet((shut) => <IllSheet had={fit?.today.off ?? undefined} onClose={shut} />); if (p === 'hurt') return sheet((shut) => <HurtSheet settings={fit!.settings} onClose={shut} />); return p === 'away' ? sheet((shut) => <AwaySheet onClose={shut} />) : open({ is: 'end' });
  };
  const does: Does = { [AGAIN]: () => of.refresh(), ...Object.fromEntries(Object.entries(got?.does ?? {}).map(([id, p]) => [id, press(p)])) }, lostIt = of.error && !of.waiting && !week;
  usePaper(say, plan?.is === 'none' ? null : got?.paper ?? (lostIt ? lost(f.data ? 'That week' : 'Your plan', of.error!, online.value, { up: { href: '/fitness', label: 'Fitness' } }) : undefined), does); return null;
}
