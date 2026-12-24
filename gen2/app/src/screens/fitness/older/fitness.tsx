// Fitness: this week, planned and done, with the reason for each; form and progress; routes; and what brings it all in.
// /fitness/<anything> and /astra are the first generation's own, fetched only then (./first.tsx).
import { useState } from 'preact/hooks';
import { Beside, Button, Card, Choice, Figure, Figures, Label, Line, Moment, Progress, ReadChart, RoundButton, Row, Rows, Stack, Text, Title, Waiting, WeekDay, WeekDays, type MenuItem } from '@inflite/ui';
import { me, useRoute } from '../../../data.ts'; import { go, type ScreenProps } from '../../../router.ts';
import { putBack } from '../../../parts/acts.tsx'; import { sourceOf } from '../../../parts/kinds.ts'; import { useNow } from '../../../parts/now.ts'; import { worthSaying } from '../../../parts/said.ts'; import { Failed, Older } from '../../../parts/state.tsx'; import { useSpaces } from '../../../parts/where.tsx';
import { Me } from '../../../parts/me.tsx';
import { addDays, cap, dateName, isDay, lengthName, listOf, timeAt, weekdayName } from '../../../parts/words.ts';
import { Offered } from '../offered.tsx'; import { useAstra } from '../reads.ts'; import { First } from './first.tsx'; import { ActivitySheet, MoveSession, PlanSheet, RouteSheet, type Open } from './sheets.tsx';
import { MEASURES, daysOf, figuresOf, formSaid, load, missed, mondayOf, reasonOf, saidOf, signed, sinceSaid, stateSaid, sumsOf, trainers, weekName, weeksOf, type Day, type Measure, type Session, type Week } from '../week.ts';

const PARTS = { '': 'This week', progress: 'Progress', routes: 'Routes' } as const; type Part = keyof typeof PARTS;
export default function Fitness({ params, query, pane }: ScreenProps) {
  const rest = params.rest, part: Part = (query.show ?? '') in PARTS ? (query.show ?? '') as Part : '', sections: MenuItem[] = [...(Object.keys(PARTS) as Part[]).map((p) => ({ label: PARTS[p], href: p ? `/fitness?show=${p}` : '/fitness', on: !rest && p === part })), { label: 'All of Fitness', href: '/fitness/today', on: !!rest && rest !== 'astra' }, { label: 'Astra', href: '/astra', on: rest === 'astra' }, { label: 'Bin', glyph: 'bin', href: '/bin?kind=activity', aside: true }];
  // (the older Astra's: once theirs is here it's a place of its own, and this would only lead out of Fitness. Until that's known for certain, it stays)
  const shown = useAstra() === 'here' ? sections.filter((x) => x.href !== '/astra') : sections;
  return rest ? <First key={rest === 'astra' ? 'astra' : 'all'} rest={rest} sections={shown} /> : <Native query={query} part={part} pane={pane} sections={shown} />;
}
function Native({ query, part, pane, sections }: { query: Record<string, string>; part: Part; pane: boolean; sections: MenuItem[] }) {
  const { today, zone } = useNow(), [open, set] = useState<Open | null>(query.plan ? { is: 'plan' } : null), from = mondayOf(isDay(query.from ?? '') ? query.from! : today), week = useRoute('fitness.week', { query: { from } }, { hold: true }), w = week.data, days = w ? daysOf(w, zone) : [];
  const plan = w?.plan, title = !pane && <Title title="Fitness" detail={plan ? `${plan.name}${plan.week && plan.of ? `, week ${plan.week} of ${plan.of}` : ''}` : undefined} part={part && PARTS[part]} sections={sections} end={<><RoundButton glyph="route" kind="plain" label="Plan a route" onClick={() => set({ is: 'plan' })} /><Me /></>} />;
  const progress = w && <><Form w={w} /><Progressed w={w} today={today} /></>, main = !w ? week.error ? <Failed error={week.error} what="Your training" onRetry={() => { void week.refresh(); }} /> : <Waiting lines={7} label="Loading your week" /> : <TheWeek w={w} days={days} today={today} open={set} />;
  return <Stack gap={4}>{title}{w && <Older of={week} />}{!pane && <Offered />}
    {part === 'progress' ? w ? progress : main : part === 'routes' ? <Routes open={set} /> : <Beside side={<>{progress}<Routes open={set} few /><Connected /></>}>{main}</Beside>}
    {open?.is === 'activity' && <ActivitySheet id={open.id} open={set} onClose={() => set(null)} />}{open?.is === 'move' && <MoveSession id={open.id} onClose={() => set(null)} />}{open?.is === 'route' && <RouteSheet id={open.id} onClose={() => set(null)} />}{open?.is === 'plan' && <PlanSheet session={open.for} onClose={() => set(null)} />}</Stack>;
}

/* ---- the week ---- */
function TheWeek({ w, days, today, open }: { w: Week; days: Day[]; today: string; open: (o: Open) => void }) {
  const { zone, now } = useNow(), { done, left } = sumsOf(days, zone, today, now), here = w.from === mondayOf(today), to = (n: number) => { const f = addDays(w.from, n * 7); return f === mondayOf(today) ? '/fitness' : `/fitness?from=${f}`; }, told = days.every((d) => [...d.planned, ...d.done.map((x) => x.of)].every((i) => i.data.load !== undefined)), any = days.some((d) => d.planned.length || d.done.length), linked = !!me.value?.has.gen1 && !w.plan;
  return <div><Line spread><Line gap={1}><RoundButton glyph="back" kind="plain" label="The week before" onClick={() => go(to(-1), { replace: true })} /><Text as="h2" size={4} strong live>{weekName(w.from, today)}</Text><RoundButton glyph="next" kind="plain" label="The week after" onClick={() => go(to(1), { replace: true })} /></Line>{!here && <Button kind="plain" onClick={() => go('/fitness', { replace: true })}>This week</Button>}</Line>
    <Stack gap={4}>{any && <Card><Stack gap={3}><Progress label="Time" value={done.minutes / Math.max(done.minutes + left.minutes, 1)} said={saidOf(done.minutes, left.minutes, lengthName)} />{told && done.load + left.load > 0 && <Progress label="Load" value={done.load / (done.load + left.load)} said={saidOf(done.load, left.load, load)} />}</Stack></Card>}
      {!any && <Card title={here ? 'Nothing planned or done this week yet' : w.from > today ? 'Nothing planned that week yet' : 'Nothing was recorded that week'} actions={here ? <>{linked && <Button href="/fitness/training">Choose a plan</Button>}<Button href="/settings/connections">Connect a service</Button></> : undefined}>{here ? `${linked ? 'A plan puts a session on each day, and moves it when the weather or your day gets in the way. ' : ''}What you record on a watch or a bike computer comes here by itself, once it’s connected.` : undefined}</Card>}</Stack>
    {any && <WeekDays>{days.map((d) => <WeekDay key={d.date} name={d.date === today ? 'Today' : weekdayName(d.date)} date={dateName(d.date, today)} on={d.date === today}>{d.planned.map((i) => <Planned key={i.id} i={i} open={open} />)}{d.done.map(({ of, was }) => <DoneLine key={of.id} i={of} was={was} open={open} />)}{!d.planned.length && !d.done.length && <Text size={2} tone="mut">{d.date < today ? 'Nothing recorded' : 'Rest'}</Text>}</WeekDay>)}</WeekDays>}</div>;
}
const timeOf = (i: Session, zone: string) => i.starts ? { time: timeAt(zone, i.starts), dateTime: i.starts } : { time: 'Any' };
function Planned({ i, open }: { i: Session; open: (o: Open) => void }) {
  const { zone, now, today } = useNow(), { spaces, may } = useSpaces(), over = missed(i, zone, today, now), fixed = i.readonly || !may(i.space), b = i.because, undo = !fixed && worthSaying(b) && b.undo && b.journal, reason = reasonOf(i);
  return <Moment {...timeOf(i, zone)} title={i.title} source={sourceOf(i, spaces) ?? 'Fitness'} detail={<>{over ? 'Not done. ' : ''}{figuresOf(i)}{reason && <><br />{reason}</>}</>} onOpen={() => open({ is: 'activity', id: i.id })} actions={fixed ? undefined : <><Button label={`${over ? 'Do it another day' : 'Move'}: ${i.title}`} onClick={() => open({ is: 'move', id: i.id })}>{over ? 'Do it another day' : 'Move'}</Button>{undo && !over && <Button label={`Undo: ${b.title}`} onClick={() => { void putBack(b.journal!); }}>Undo</Button>}</>} />;
}
const DoneLine = ({ i, was, open }: { i: Session; was?: Session; open: (o: Open) => void }) => { const { zone } = useNow(), { spaces } = useSpaces(); return <Moment {...timeOf(i, zone)} title={i.title} source={sourceOf(i, spaces) ?? 'Fitness'} detail={<>{figuresOf(i) || 'Done'}{i.data.load ? `, load ${load(i.data.load)}` : ''}{was && <><br />{`Planned as ${was.title}${was.data.minutes ? `, ${lengthName(was.data.minutes)}` : ''}`}</>}</>} onOpen={() => open({ is: 'activity', id: i.id })} />; };

/* ---- form and progress ---- */
function Form({ w }: { w: Week }) {
  const { today } = useNow(), f = w.form; if (!f) return <div><Label>Form</Label><Card title="Not enough to go on yet">Form comes from how hard each day was over the last six weeks. It’s here once enough of what you’ve done says its load.</Card></div>;
  const said = formSaid(f.form); return <div><Label>Form</Label><Card title={`${said.word}${f.on === today ? '' : `, on ${dateName(f.on, today)}`}`}><Stack gap={3}><Text size={2}>{said.say}</Text><Figures><Figure value={f.fitness}>{`fitness, ${sinceSaid(f.fitness, f.before)}`}</Figure><Figure value={f.fatigue}>tiredness, from the last week</Figure><Figure value={signed(f.form)}>{f.on === today ? 'form, as today began' : 'form, as that day began'}</Figure></Figures>{f.said < f.of && <Text size={2}>{`${f.of - f.said} of your last ${f.of} activities don’t say how hard they were, so they aren’t in this.`}</Text>}</Stack></Card></div>;
}
function Progressed({ w, today }: { w: Week; today: string }) {
  const [by, set] = useState<Measure>('minutes'), m = MEASURES.find((x) => x.value === by)!; if (!w.weeks.some((x) => x.count)) return null; const all = w.weeks.reduce((n, x) => n + x[by], 0);
  return <div><Label>The last twelve weeks</Label><Stack gap={3}><Choice label="Show" value={by} onChange={set} options={MEASURES.map(({ value, label }) => ({ value, label }))} /><Card><ReadChart key={by} kind="bar" zero first={w.weeks.length - 1} label={`${m.label}, week by week`} points={weeksOf(w, by, today)} format={m.axis} summary={`${cap(m.name(all))} in twelve weeks`} /></Card></Stack></div>;
}

/* ---- routes ---- */
function Routes({ open, few }: { open: (o: Open) => void; few?: boolean }) {
  const all = useRoute('library.get', { query: { kind: 'route', limit: 50 } }), list = all.data?.items ?? [], show = few ? list.slice(0, 4) : list;
  return <div><Label end={<Button kind="plain" onClick={() => open({ is: 'plan' })}>Plan one</Button>}>Routes</Label>{all.error && !all.data ? <Failed error={all.error} what="Your routes" onRetry={() => { void all.refresh(); }} /> : !all.data ? <Waiting lines={2} /> : <Rows>{!list.length && <Row wrap title="No routes yet" detail="Say where you’ll start and how far, and see a way to go before you set off." onOpen={() => open({ is: 'plan' })} />}{show.map((r) => <Row key={r.id} wrap title={r.title} detail={r.detail} onOpen={() => open({ is: 'route', id: r.id })} />)}{few && list.length > show.length && <Row title={`All ${list.length} routes`} href="/fitness?show=routes" />}</Rows>}</div>;
}

/* ---- what it's connected to ---- */
function Connected() {
  const { now, zone } = useNow(), all = useRoute('connections.list', {}, { fresh: 60e3 }); if (!all.data) return null; const { on, off } = trainers(all.data.connections); if (!on.length && !off.length) return null;
  return <div><Label>Where it comes from</Label><Rows>{on.map((c) => { const s = stateSaid(c, now, zone); return <Row key={c.id} wrap title={c.name} detail={s.say} href={`/settings/connections/${c.id}`} end={s.wrong ? c.state === 'signed-out' ? 'Sign in again' : 'Look' : undefined} />; })}{off.length > 0 && <Row wrap title={on.length ? 'Connect something else' : 'Connect a watch or a service'} detail={`${listOf(off.slice(0, 4).map((c) => c.name), off.length > 4 ? 'or' : 'and')}${off.length > 4 ? ' and more' : ''}`} href="/settings/connections" />}</Rows></div>;
}
