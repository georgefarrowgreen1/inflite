// The plan: a week, a row to a day, where a session's carried to another by hand, by key or from its menu; or a month of it. Under or beside
// that, the plan itself: every week there is of it, what it keeps to and what it has changed.
import type { ComponentType } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { Beside, Button, Card, Carry, Changed, Choice, Empty, Facts, Label, Line, MonthLoad, ReadChart, Row, Rows, SessionCard, Stack, Text, Waiting, WeekDay, WeekDays, minutesSaid } from '@inflite/ui';
import { PLANS } from '@inflite/fit';
import type { FitBrief, Fitness } from '@inflite/contract';
import { changes } from '../../data.ts'; import { at as where, go, type ScreenProps } from '../../router.ts';
import { sizeOf, usedOf } from '../../parts/fit/workout.ts'; import { useNow } from '../../parts/now.ts'; import { Failed, More, Older } from '../../parts/state.tsx'; import { Turning, useStay } from '../../parts/weeks.tsx';
import { addDays, cap, count, dateName, dayAt, dayName, daysFrom, dayShort, monthName, timeAt, weekdayName } from '../../parts/words.ts';
import { DoneRow, Small, Start } from './bits.tsx'; import { Asked, carry, menuOf, useSpots, type Ask, type Of } from './change.tsx'; import { bothOf, useDone, useFitness, useForm, usePlan, useTraining, waits } from './reads.ts'; import { Top } from './top.tsx';
import { askedDay, fitsSaid, headSaid, lightSaid, linesOf, loadOf, matchSaid, minutesOf, mondayOf, monthLoad, planWeeks, spotsOf, weekDetail, weekName, weeksChart, type FullDay, type Line as Entry, type Spot, type Week } from './week.ts';

const NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'], VIEWS = [{ value: 'week', label: 'Week' }, { value: 'month', label: 'Month' }] as const;
const link = (o: { from?: string; day?: string; month?: boolean }) => { const q = new URLSearchParams({ ...(o.month ? { as: 'month' } : {}), ...(o.from ? { from: o.from } : {}), ...(o.day ? { day: o.day } : {}) }).toString(); return `/fitness/plan${q ? `?${q}` : ''}`; };
const Plan: ComponentType<ScreenProps> = ({ query, pane }) => {
  const { today, zone } = useNow(), month = query.as === 'month', day = askedDay(query.day), at = askedDay(query.from) ?? day ?? today, from = mondayOf(at), f = useFitness(), w = useTraining(month ? mondayOf(today) : from), [ask, open] = useState<Ask | null>(null), stay = useStay();
  const first = month ? `${at.slice(0, 7)}-01` : from, turn = (n: number) => month ? link({ month, from: addMonths(first, n) }) : link({ from: addDays(from, n * 7) === mondayOf(today) ? undefined : addDays(from, n * 7) }), here = month ? first.slice(0, 7) === today.slice(0, 7) : from === mondayOf(today);
  const plan = w.data?.plan ?? null, now = usePlan(mondayOf(today), addDays(mondayOf(today), 7)), phase = now.data?.weeks[0]?.phase ?? null, detail = plan && [plan.name, headSaid(plan, from === mondayOf(today) || month ? phase : null)].filter(Boolean).join('. ');
  const of = bothOf(f, w), head = <Line spread><Turning what={month ? 'month' : 'week'} title={month ? `${monthName(first)}${first.slice(0, 4) === today.slice(0, 4) ? '' : ` ${first.slice(0, 4)}`}` : weekName(from, today)} before={turn(-1)} after={turn(1)} today={here ? undefined : link({ month })} /><Choice label="Show" value={month ? 'month' : 'week'} onChange={(v) => go(link({ month: v === 'month', from: here ? undefined : v === 'month' ? `${from.slice(0, 7)}-01` : mondayOf(first) }), { replace: true })} options={[...VIEWS]} /></Line>;
  if (!of.data) return <Stack gap={4}>{!pane && <Top on="plan" />}{of.error && !of.waiting ? <Failed error={of.error} what="Your plan" onRetry={() => { void of.refresh(); }} /> : <Beside side={<Waiting lines={5} label="Loading the plan itself" />}><Stack gap={4}>{head}<Waiting lines={7} label="Loading your week" /></Stack></Beside>}</Stack>;
  const [fit, week] = of.data, none = fit.settings.plan.is === 'none', quiet = beside();
  return <div onClick={stay}><Stack gap={4}><Top on="plan" detail={detail || undefined} />{(month || week.from === from) && <Older of={of} />}<Beside side={none ? undefined : <ThisPlan f={fit} name={plan?.name ?? 'Your plan'} today={today} open={open} />}><Stack gap={4}>{none && <NoPlan quiet={quiet} />}{head}{month ? <TheMonth first={first} day={day} f={fit} /> : week.from === from ? <TheWeek w={week} f={fit} day={day} open={open} zone={zone} /> : w.error && !w.waiting ? <Failed error={w.error} what="That week" onRetry={() => { void w.refresh(); }} /> : <Waiting lines={7} label="Loading your week" />}</Stack></Beside><Asked ask={ask} onClose={() => open(null)} /></Stack></div>;
};
export default Plan;
/** A session's open beside this, and has the lime button. */
const beside = () => where.value.path.startsWith('/fitness/session/');
const addMonths = (first: string, n: number) => { const m = Number(first.slice(0, 4)) * 12 + Number(first.slice(5, 7)) - 1 + n; return `${Math.floor(m / 12)}-${String(m % 12 + 1).padStart(2, '0')}-01`; };
const NoPlan = ({ quiet }: { quiet: boolean }) => <Card title={<Text as="span" size={4} strong>No plan yet</Text>} actions={<><Button kind={quiet ? undefined : 'go'} href="/fitness/plan/new">Make a plan</Button><Button href="/fitness/workouts">Choose a workout</Button></>}>InFlite can make one that fits your week, and change it as you go.</Card>;

/* ---- a week ---- */
function TheWeek({ w, f, day, open, zone }: { w: Week; f: Fitness; day?: string; open: (a: Ask) => void; zone: string }) {
  const { today } = useNow(), days = linesOf(w, zone, today, changes.value), spots = useSpots(w.from), box = useRef<HTMLDivElement>(null), done = days.flatMap((d) => d.lines), any = done.length > 0, light = lightSaid(days);
  // (a day that was pressed on somewhere else is brought into sight)
  useEffect(() => { if (day) box.current?.querySelector(`[data-date="${day}"]`)?.scrollIntoView({ block: 'center' }); }, [day, w.from]);
  const find = (id: string) => done.find((l) => l.id === id);
  return <div ref={box}><Stack gap={4}>{!any && w.from >= mondayOf(today) && f.settings.plan.is !== 'none' && <Text tone="mut">Nothing’s planned this far ahead yet. Your plan is made as you go, so that it can follow how you’re doing.</Text>}{!any && w.from < mondayOf(today) && <Text tone="mut">Nothing was planned or recorded that week.</Text>}{light && <Text size={2} tone="mut">{light}</Text>}
    <WeekDays onMove={(id, to) => { const l = find(id); if (l) carry(ofLine(l), to, spots, open, today); }}>{days.map((d) => <ADay key={d.date} d={d} f={f} open={open} race={f.race?.day === d.date ? f.race.name : null} />)}</WeekDays></Stack></div>;
}
/** A session as it is on this device now: where its item says, not where InFlite last did. */
const ofLine = ({ item: i, it }: Entry): Of => ({ id: i.id, day: i.allDay ?? it?.day ?? (i.starts ?? '').slice(0, 10), starts: i.starts ?? null, sport: i.data.sport as Of['sport'], workout: it?.workout ?? { id: i.id, sport: i.data.sport as Of['sport'], kind: '', name: i.title, about: '', steps: [] }, is: it?.is ?? { minutes: i.data.minutes ?? 60, load: i.data.load ?? 0, intensity: 0, hard: false } });
function ADay({ d, f, open, race }: { d: FullDay; f: Fitness; open: (a: Ask) => void; race: string | null }) {
  const { today, zone } = useNow(), first = d.date === today && d.lines.find((l) => l.state === 'ahead')?.id;
  return <WeekDay name={d.date === today ? 'Today' : weekdayName(d.date)} date={dateName(d.date, today)} day={d.date} on={d.date === today}>{race && <Text strong>{race}</Text>}{d.lines.map((l) => <AnEntry key={l.id} l={l} day={d.date} f={f} open={open} zone={zone} today={today} start={l.id === first} />)}{!d.lines.length && !race && <Text size={2} tone="mut">{d.date < today ? 'Nothing recorded' : f.settings.plan.is === 'none' ? 'Nothing planned' : 'Rest'}</Text>}</WeekDay>;
}
function AnEntry({ l, day, f, open, zone, today, start }: { l: Entry; day: string; f: Fitness; open: (a: Ask) => void; zone: string; today: string; start: boolean }) {
  const { item: i, it, state } = l, time = i.starts && timeAt(zone, i.starts), n = usedOf(f.numbers), of = { ...ofLine(l), day }, size = [time, sizeOf({ minutes: minutesOf(l), load: Math.round(loadOf(l)) }, i.data.sport)].filter(Boolean).join(', ');
  if (state === 'done' && !i.data.planned) return <SessionCard past title={i.title} href={`/fitness/activities/${i.id}`} detail={size} note={it && `Planned as ${it.workout.name}. ${matchSaid(it.is.minutes, i.data.minutes ?? 0)}`} shape={it && <Small of={it} n={n} />} />;
  const href = `/fitness/session/${i.id}`, shape = it && <Small of={it} n={n} />;
  if (state === 'done' || state === 'skipped') return <SessionCard past title={i.title} href={href} detail={size} note={state === 'skipped' ? 'Skipped' : it?.state === 'reduced' ? 'Done, and cut short' : 'Done, with nothing recorded'} shape={shape} />;
  const missed = state === 'missed', card = <SessionCard past={missed} title={i.title} href={href} detail={size} shape={shape} note={waits(i.id) ? 'Waiting for a connection' : missed ? 'Not done' : it?.eased?.say ?? it?.why} more={menuOf(of, open, today, { missed, held: it?.held, eased: !!it?.eased })} actions={start ? <Start of={of} quiet={beside() || f.settings.plan.is === 'none'} /> : undefined} />;
  return missed ? card : <Carry id={i.id} day={day} label={i.title}>{card}</Carry>;
}

/* ---- a month ---- */
function TheMonth({ first, day, f }: { first: string; day?: string; f: Fitness }) {
  const { today, zone } = useNow(), from = mondayOf(first), to = addDays(from, 42), plan = usePlan(from, to), done = useDone(from, to), both = bothOf(plan, done), on = day ?? (first.slice(0, 7) === today.slice(0, 7) ? today : undefined);
  if (!both.data) return both.error && !both.waiting ? <Failed error={both.error} what="This month" onRetry={() => { void both.refresh(); }} /> : <Waiting lines={9} label="Loading the month" />;
  const [p, d] = both.data, spots = spotsOf(p.sessions, changes.value, zone); return <><Older of={both} /><Card><MonthLoad label={`${monthName(first)} ${first.slice(0, 4)}`} heads={NAMES} weeks={monthLoad(first.slice(0, 7), { spots, done: d.activities, weeks: p.weeks, race: f.race, today, on, hrefOf: (x) => link({ month: true, from: first, day: x }) })} /></Card>{on && <OneDay day={on} spots={spots} done={d.activities} race={f.race?.day === on ? f.race.name : null} />}</>;
}
function OneDay({ day, spots, done, race }: { day: string; spots: Spot[]; done: FitBrief[]; race: string | null }) {
  const { today } = useNow(), did = done.filter((a) => a.day === day), left = spots.filter((s) => s.day === day && s.state !== 'done' && s.state !== 'reduced'), week = mondayOf(day) === mondayOf(today) ? link({ day }) : link({ from: mondayOf(day), day });
  return <section><Label end={<Button kind="plain" href={week}>Its week</Button>}>{dayName(day, today)}</Label>{race && <Text strong>{`${race}, race day`}</Text>}{did.length || left.length ? <Rows>{did.map((a) => <DoneRow key={a.id} a={a} />)}{left.map((s) => <Row key={s.id} wrap title={s.name} detail={[minutesSaid(s.minutes), s.state === 'skipped' ? 'skipped' : s.state === 'missed' || day < today ? 'not done' : ''].filter(Boolean).join(', ')} end={s.load ? `Load ${s.load}` : undefined} href={`/fitness/session/${s.id}`} />)}</Rows> : !race && <Text tone="mut">{day < today ? 'Nothing planned or recorded.' : 'Nothing planned.'}</Text>}</section>;
}

/* ---- the plan itself ---- */
function ThisPlan({ f, name, today, open }: { f: Fitness; name: string; today: string; open: (a: Ask) => void }) {
  const { zone } = useNow(), plan = f.settings.plan, long = plan.is === 'programme' ? PLANS.find((p) => p.id === plan.id)?.weeks ?? 12 : 0, monday = mondayOf(today), start = plan.is === 'programme' ? mondayOf(plan.from) : addDays(monday, -7 * 9), last = plan.is === 'programme' ? addDays(start, long * 7) : addDays(monday, 21);
  // (a plan is asked for from this week on, or from its first when that's to come: what was done says the weeks before.)
  const begins = start > monday ? start : monday, ahead = usePlan(begins, last > begins ? last : addDays(begins, 7)), was = useForm(start < monday ? start : monday, addDays(today, 1)), both = bothOf(ahead, was), [most, more] = useState(4); if (plan.is === 'none') return null;
  const fits = <section><Label>How it fits you</Label><Card actions={<><Button href="/fitness/plan/new">Change your week</Button><Button onClick={() => open({ is: 'end' })}>End this plan</Button></>}><Facts items={fitsSaid(f.settings)} /></Card></section>;
  if (!both.data) return <>{both.error && !both.waiting ? <Failed error={both.error} what="The plan itself" onRetry={() => { void both.refresh(); }} /> : <Waiting lines={4} label="Loading the plan itself" />}{fits}</>;
  const [p, progress] = both.data, spots = spotsOf(p.sessions, changes.value, zone), all = planWeeks({ from: start, to: addDays(last, -1), done: progress.weeks, spots, phases: p.weeks, counted: plan.is === 'programme' ? start : undefined, today }), from = all.findIndex((w) => w.minutes > 0), shown = plan.is === 'programme' ? all : all.slice(from < 0 ? all.length - 4 : from).filter((w) => w.is !== 'ahead' || w.minutes), c = weeksChart(shown, today, f.race), next = all.filter((w) => w.is !== 'past' && (w.minutes || plan.is === 'programme'));
  return <><section><Label>This plan</Label><Card title={name}><Stack gap={3}>{plan.is === 'programme' && start > today && <Text size={2}>{`It begins on ${weekdayName(start)} ${dateName(start, today)}.`}</Text>}{f.race && <Text size={2}>{`${f.race.name}, on ${weekdayName(f.race.day)} ${dateName(f.race.day, today)}. ${count(Math.max(0, daysFrom(today, f.race.day)), 'day')} to go.`}</Text>}<ReadChart kind="bar" short zero label="Hours a week" points={c.points} ahead={c.ahead} first={c.first} marks={c.marks} format={(h) => `${h} h`} summary={c.summary} /></Stack></Card></section>
    {next.length > 0 && <section><Label>The weeks to come</Label><Stack gap={2}><Rows>{next.slice(0, most).map((w) => <Row key={w.from} wrap title={w.n ? `Week ${w.n}${w.is === 'now' ? ', this week' : ''}` : weekName(w.from, today)} detail={weekDetail(w)} end={w.load ? `Load ${w.load}` : undefined} on={w.is === 'now'} href={w.is === 'now' ? link({}) : link({ from: w.from })} />)}</Rows><More next={next.length > most ? 'more' : null} onMore={() => more(next.length)} /></Stack></section>}
    {fits}{p.changed.length > 0 && <section><Label>What it has changed</Label><Stack gap={2}>{p.changed.slice(0, 3).map((x) => <Changed key={`${x.at}${x.say}`}>{`${x.say} ${cap(dayShort(dayAt(zone, x.at), today))}.`}</Changed>)}</Stack></section>}</>;
}
