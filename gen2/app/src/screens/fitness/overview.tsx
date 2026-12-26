// Fitness's front page: today first, and large; how they are; the week; then form, the next race, what was done lately and what brings it all in.
import type { ComponentType } from 'preact';
import { useState } from 'preact/hooks';
import { Banner, Beside, Button, Card, Checklist, Choice, Figure, Figures, Fold, Label, Line, Progress, ReadChart, Row, Rows, Scale, Stack, Text, Waiting, WeekStrip, minutesSaid, say, type Step } from '@inflite/ui';
import type { AnswerOf, Check, FitBrief, Fitness, Session } from '@inflite/contract';
import { changes, me, online } from '../../data.ts'; import type { ScreenProps } from '../../router.ts';
import { linksOf, offeredTo } from '../../parts/getting-in.ts'; import { Trouble, useDoing, useLatest } from '../../parts/doing.tsx'; import { FELT_ENDS, usedOf } from '../../parts/fit/workout.ts'; import { useNow } from '../../parts/now.ts'; import { Failed, NeedsConnection, Older } from '../../parts/state.tsx';
import { addDays, cap, count, dateName, dayName, daysFrom, distance, listOf, timeAt, weekdayName } from '../../parts/words.ts';
import { DoneRow, Large, OlderAstra, Start, ofLine, whenSize } from './bits.tsx'; import { Asked, type Ask } from './change.tsx'; import { felt, move, tell, useBests, useFitness, useForm, useLately, useSources, useTraining, waits } from './reads.ts'; import { Left } from './left.tsx'; import { Offered } from './offered.tsx'; import { Top } from './top.tsx';
import { asNow, bestSaid, comingSaid, formSaid, lateOf, linesOf, load, matchSaid, mondayOf, nextSaid, nightSaid, sendSaid, signed, sinceSaid, stateSaid, stoppedOf, stripOf, todayOf, trainers, weekSums, type Line as Entry } from './week.ts';

type Connections = AnswerOf<'connections.list'>['connections'];
const Overview: ComponentType<ScreenProps> = () => {
  const f = useFitness(), { today, zone } = useNow(), from = mondayOf(today), w = useTraining(from), lately = useLately(), sources = useSources(), all = sources.data?.connections, [ask, open] = useState<Ask | null>(null), d = f.data && asNow(f.data, w.data?.days.flatMap((x) => x.sessions) ?? [], changes.value, zone, today);
  const plan = w.data?.plan, detail = plan ? `${plan.name}${plan.week && plan.of ? `, week ${plan.week} of ${plan.of}` : ''}` : undefined;
  if (!d) return <Stack gap={4}><Top on="today" />{f.error && !f.waiting ? <Failed error={f.error} what="Your training" onRetry={() => { void f.refresh(); }} /> : <Beside side={<><Waiting lines={4} label="Loading your form" /><Waiting lines={3} label="Loading what you did lately" /></>}><Waiting lines={5} label="Loading today" /><Waiting lines={4} label="Loading your week" /></Beside>}</Stack>;
  // (nothing connected, planned or recorded: the ways to begin are the whole of the page. They stay until something's come in, each ticked once it's done)
  const on = all ? trainers(all).on.length > 0 : false, week = w.data ? linesOf(w.data, zone, today, changes.value) : [], done = lately.data && lateOf(lately.data.activities, week, zone, Infinity), late = done?.slice(0, 3), began = d.count > 0 || !!late?.length, plain = d.settings.plan.is === 'none', own = week.find((x) => x.date === today)?.lines.filter((l) => l.state === 'ahead' && !l.it) ?? [], nothing = !began && plain && !on && !d.next && !d.today.session && !own.length, coming = all && comingSaid(all, d.count, d.waiting), stopped = all ? stoppedOf(all) : [];
  const begin = !began && <Begin from={all} on={on} plan={!plain} ready={(!!all || !!sources.error) && !lately.waiting && !w.waiting} />;
  return <Stack gap={4}><Top on="today" detail={detail} /><Older of={f} /><Left /><Offered />
    {stopped.map((s) => <Banner key={s.id} action={<Button href={`/settings/connections/${s.id}`}>{s.todo}</Button>}>{s.say}</Banner>)}{coming && <Banner>{coming}</Banner>}
    {nothing ? begin : <Beside side={<><Form f={d} today={today} /><NextRace race={d.race} today={today} /><Lately of={lately} all={late} /><Sources of={all} /></>}>
      <Stack gap={4}><Today f={d} own={own} done={done} sources={all} open={open} />{begin}{f.data!.today.day === today && <HowYouAre f={d} />}
        <TheWeek w={w} race={d.race} today={today} /></Stack></Beside>}
    <Asked ask={ask} onClose={() => open(null)} /></Stack>;
};
export default Overview;

/* ---- the first time ---- */
function Begin({ from, on, plan, ready }: { from?: Connections; on: boolean; plan: boolean; ready: boolean }) {
  if (!ready) return <Waiting lines={4} />; const step = (id: string, title: string, detail: string, href: string, done?: boolean): Step => ({ id, title, detail, href, state: done ? 'done' : undefined });
  // (one that can't be connected here yet isn't offered)
  const names = from ? Object.values(trainers(offeredTo(linksOf(from, false), me.value?.role))).flat().map((c) => c.name) : [];
  return <Checklist title="Your training, in one place" detail="Any of these is enough to begin with." items={[step('bring', 'Bring in what you’ve done', me.value?.role === 'guest' ? 'From files you have' : `From ${names.length ? names.join(', ') : 'a watch or an app you use'}, or files you have`, '/fitness/sources', on), step('plan', 'Say when you can train', 'InFlite makes a plan that fits your week, and changes it as you go', '/fitness/plan/new', plan), step('record', 'Record one now', 'With this phone or computer, and any sensors you have', '/fitness/record')]} />;
}

/* ---- today ---- */
function Today({ f, own, done, sources, open }: { f: Fitness; /** what they put in today themselves, and haven't done */ own: Entry[]; done?: FitBrief[]; sources?: Connections; open: (a: Ask) => void }) {
  const { zone, today, now } = useNow(), t = todayOf(f), n = usedOf(f.numbers), said = nextSaid(f.next, today);
  if (t.is === 'session') {
    const s = t.session, best = f.today.best && Date.parse(f.today.best.to) > now ? f.today.best : null, at = best && timeAt(zone, best.from), late = !!at && Date.parse(best.from) < now - 5 * 6e4;
    return <section><Label end={waits(s.id) ? <Text size={2} tone="mut" as="span">Waiting for a connection</Text> : undefined}>Today</Label><Card title={<Text as="span" size={5} strong>{s.workout.name}</Text>} href={`/fitness/session/${s.id}`} actions={<><Start of={s} /><Button onClick={() => open({ is: 'change', of: s })}>Change</Button>{s.sport !== 'strength' && <Button onClick={() => open({ is: 'send', of: s })}>{sendSaid(sources ?? [])}</Button>}</>}><Stack gap={3}>
      <Text strong>{whenSize(s, zone)}</Text><Large of={s} n={n} /><OlderAstra of={s} />{s.why && <Text>{`Why: ${s.why.charAt(0).toLowerCase()}${s.why.slice(1)}`}</Text>}{s.eased && <Text>{s.eased.say}</Text>}
      {best && <Line spread><Text size={2}>{`${best.say.replace(/\.$/, '')}.`}</Text>{at !== (s.starts && timeAt(zone, s.starts)) && !late && <Button onClick={() => { move(s, today, at); }}>{`Put it at ${at}`}</Button>}</Line>}</Stack></Card></section>;
  }
  if (t.is === 'done') { const a = done?.find((x) => x.id === t.at); return <section><Label>Today</Label>{a ? <Finished a={a} s={t.session} said={said} /> : <Card title={`${t.session?.workout.name ?? 'Today’s activity'}, done`}>{[t.session?.state === 'reduced' && 'You cut it short.', !t.at && 'Nothing was recorded for it.', said].filter(Boolean).join(' ')}</Card>}</section>; }
  if (t.is === 'skipped') return <section><Label>Today</Label><Card title={<Text as="span" size={5} strong>{`${t.session.workout.name}, skipped`}</Text>}>{said || 'What’s next is up to you.'}</Card></section>;
  if (own.length) return <section><Label>Today</Label><Stack gap={2}>{own.map(ofLine).map((s, i) => <Card key={s.id} title={<Text as="span" size={5} strong>{s.workout.name}</Text>} href={`/fitness/session/${s.id}`} actions={<Start of={s} quiet={i > 0} />}><Text strong>{whenSize(s, zone)}</Text></Card>)}</Stack></section>;
  if (t.is === 'rest') return <section><Label>Today</Label><Card title={<Text as="span" size={5} strong>Rest today</Text>}><Stack gap={2}><Text>Fitness is built while you recover.</Text>{said && <Text strong>{said}</Text>}</Stack></Card></section>;
  return <section><Label>Today</Label><Card title={<Text as="span" size={5} strong>Nothing planned today</Text>} actions={<><Button kind="go" href="/fitness/plan/new">Make a plan</Button><Button href="/fitness/workouts">Choose a workout</Button></>}>{said || 'InFlite can make a plan that fits your week, and change it as you go.'}</Card></section>;
}
/** What was done, how that compares, and what it was like. */
function Finished({ a, s, said }: { a: FitBrief; s: Session | null; said: string }) {
  const { today } = useNow(), bests = useBests(a.records.length ? a.sport : null), best = bests.data && bestSaid(a.id, bests.data.bests), how = useLatest((n: number) => felt(a.id, n)), figures = [[minutesSaid(a.minutes), 'time'], a.distance && [distance(a.distance), 'distance'], a.load && [load(a.load), 'load'], a.power && [`${a.power} W`, 'average power']].filter((x): x is [string, string] => !!x);
  return <Card title={<Text as="span" size={5} strong>{a.title}</Text>} href={`/fitness/activities/${a.id}`} actions={<Button href={`/fitness/activities/${a.id}`}>Look at it</Button>}><Stack gap={3}>{best && <Text strong>{best}</Text>}<Figures>{figures.map(([v, of]) => <Figure key={of} value={v}>{of}</Figure>)}</Figures>{s && <Text>{`Planned as ${s.workout.name}. ${matchSaid(s.is.minutes, a.minutes)}.`}</Text>}{said && <Text>{said}</Text>}
    {online.value ? <Scale label="How did it feel?" value={how.shown ?? a.effort ?? null} onChange={how.put} ends={FELT_ENDS} /> : <NeedsConnection>Saying how it felt needs a connection.</NeedsConnection>}<Trouble of={how.error} /></Stack></Card>;
}

/* ---- how they are ---- */
const LATER = 'ifl2:fit-ask', laterOn = () => { try { return localStorage.getItem(LATER); } catch { return null; } }, FEEL = [{ value: '0', label: 'Poor' }, { value: '1', label: 'Fine' }, { value: '2', label: 'Good' }] as const;
function HowYouAre({ f }: { f: Fitness }) {
  const { today } = useNow(), { night, check, ready } = f.today, [asking, setAsking] = useState(false), [later, setLater] = useState(laterOn), [open, set] = useState(false), wants = f.settings.ask && !check && !night && later !== today;
  if (asking || wants) return <section><Label>How you are</Label><Tell day={today} was={check} onClose={() => { setAsking(false); if (wants) { try { localStorage.setItem(LATER, today); } catch { /* storage is off: it's asked again */ } setLater(today); } }} onTold={() => setAsking(false)} /></section>;
  const from = nightSaid(night), told = check && listOf((['sleep', 'legs', 'mood'] as const).map((k) => `${k} ${FEEL[check[k] as 0 | 1 | 2].label.toLowerCase()}`)); if (!ready && !from.length && !told) return null;
  return <section><Label end={online.value && (told || f.settings.ask) ? <Button kind="plain" onClick={() => setAsking(true)}>{told ? 'Change it' : 'Say how you feel'}</Button> : undefined}>How you are</Label><Card title={<Line spread><Text as="span" size={4} strong>{ready?.word ?? 'Not known yet'}</Text>{ready && <Text as="span" size={2}><Text as="span" size={4} strong num>{ready.score}</Text> out of 100</Text>}</Line>}><Stack gap={3}>{ready && <Text>{ready.say}</Text>}{from.length > 0 && <Figures>{from.map(([v, of]) => <Figure key={of} value={v}>{of}</Figure>)}</Figures>}{told && <Text size={2}>{`You said: ${told}.`}</Text>}
    <Fold label="What this is" open={open} onToggle={set}><Text size={2}>{`It’s from ${listOf([...(night ? ['your night'] : []), ...(told ? ['how you said you feel'] : []), 'how hard your last days were'])}, against what’s usual for you. This is a guide to training, not to your health.`}</Text></Fold></Stack></Card></section>;
}
function Tell({ day, was, onClose, onTold }: { day: string; was: Check | null; onClose: () => void; onTold: () => void }) {
  // (none is chosen for them: how ready they are and the plan go by these, so each has to be theirs)
  const [c, set] = useState<Partial<Check>>(was ?? {}), whole = c.sleep !== undefined && c.legs !== undefined && c.mood !== undefined, d = useDoing(), one = (k: keyof Check, label: string) => <div key={k}><Text size={2} strong>{label}</Text><Choice label={label} value={c[k] === undefined ? '' : String(c[k])} onChange={(v) => set({ ...c, [k]: Number(v) })} options={[...FEEL]} /></div>;
  const save = async () => { const r = await d.run(() => tell(day, c as Check)); if (r.ok) { onTold(); say(r.got ?? 'Your plan stays as it is'); } };
  return <Card title="How are you today?" actions={<><Button disabled={!whole || !!d.busy || !online.value} onClick={() => { void save(); }}>{d.busy ? 'Saving it' : 'Save'}</Button><Button kind="plain" onClick={onClose}>{was ? 'Leave it' : 'Not today'}</Button></>}><Stack gap={3}>{one('sleep', 'Sleep')}{one('legs', 'Legs')}{one('mood', 'Mood')}<NeedsConnection>Saving it needs a connection.</NeedsConnection><Trouble of={d.error} /></Stack></Card>;
}

/* ---- the week ---- */
function TheWeek({ w, race, today }: { w: ReturnType<typeof useTraining>; race: Fitness['race']; today: string }) {
  const { zone } = useNow(), a = w.data, more = <Button kind="plain" href="/fitness/plan">Open it</Button>; if (!a) return <section><Label>This week</Label>{w.error && !w.waiting ? <Failed error={w.error} what="Your week" onRetry={() => { void w.refresh(); }} /> : <Waiting lines={3} label="Loading your week" />}</section>;
  const days = linesOf(a, zone, today, changes.value), s = weekSums(days), any = days.some((d) => d.lines.length), bar = (done: number, left: number, name: (n: number) => string) => done + left > 0 && <Progress label={name(done)} value={done / (done + left)} said={left ? `${name(left)} to go` : 'All done'} />;
  return <section><Label end={more}>This week</Label><Card><Stack gap={4}><WeekStrip days={stripOf(days, today, race, (day) => `/fitness/plan?day=${day}`)} today={today} />{any ? <Stack gap={3}>{bar(s.done.minutes, s.left.minutes, (n) => n ? minutesSaid(n) : 'No time')}{bar(s.done.load, s.left.load, (n) => `Load ${load(n)}`)}{s.asked.count > 0 && <Text size={2}>{`${s.kept} of ${count(s.asked.count, 'session')} done`}</Text>}</Stack> : <Text size={2}>Nothing planned or done this week yet.</Text>}</Stack></Card></section>;
}

/* ---- beside it ---- */
function Form({ f, today }: { f: Fitness; today: string }) {
  const from = addDays(today, -41), all = useForm(from, addDays(today, 1)), x = f.form; if (!x) return f.count ? <section><Label>Form</Label><Card title="Not enough to go on yet">Form comes from how hard each day was over the last six weeks. It’s here once there’s a little more to go by.</Card></section> : null;
  const said = formSaid(x.form), days = all.data?.days ?? [], points = days.map((d, i) => ({ at: dayName(d.day, today), value: d.fitness, second: d.fatigue, said: `fitness ${Math.round(d.fitness)}, tiredness ${Math.round(d.fatigue)}, form ${signed(Math.round(d.form))}`, tick: d.day === today ? 'Today' : i === 0 || i === Math.floor(days.length / 2) ? dateName(d.day, today) : undefined }));
  return <section><Label end={<Button kind="plain" href="/fitness/progress">See more</Button>}>Form</Label><Card title={said.word}><Stack gap={3}><Text size={2}>{said.say}</Text><Figures><Figure value={x.fitness}>{`fitness, ${sinceSaid(x.fitness, x.before)}`}</Figure><Figure value={x.fatigue}>tiredness</Figure><Figure value={signed(x.form)}>form</Figure></Figures>
    {points.length > 1 ? <ReadChart short zero label="Fitness and tiredness over six weeks" names={['Fitness', 'Tiredness']} points={points} first={points.length - 1} format={(n) => String(Math.round(n))} summary={`Fitness ${sinceSaid(x.fitness, x.before)}`} /> : all.waiting && <Waiting lines={2} label="Loading six weeks of it" />}{x.said < x.of && <Text size={2}>{`${x.of - x.said} of your last ${x.of} activities don’t say how hard they were, so they aren’t in this.`}</Text>}</Stack></Card></section>;
}
const NextRace = ({ race, today }: { race: Fitness['race']; today: string }) => race && race.day >= today && <section><Label>Next race</Label><Card title={race.name} href={me.value?.role === 'owner' ? `/fitness/races/${race.id}` : undefined}>{race.day === today ? 'Today. Go well.' : `${count(daysFrom(today, race.day), 'day')} to go, on ${weekdayName(race.day)} ${dateName(race.day, today)}`}</Card></section>;
function Lately({ of, all }: { of: ReturnType<typeof useLately>; all?: FitBrief[] | null }) {
  if (all && !all.length) return null;
  return <section><Label end={<Button kind="plain" href="/fitness/activities">All of them</Button>}>Lately</Label>{all ? <Rows>{all.map((a) => <DoneRow key={a.id} a={a} />)}</Rows> : of.error && !of.waiting ? <Failed error={of.error} what="What you did lately" onRetry={() => { void of.refresh(); }} /> : <Waiting lines={3} label="Loading what you did lately" />}</section>;
}
function Sources({ of }: { of?: Connections }) {
  const { now, zone } = useNow(); if (!of) return null; const { on, off } = trainers(offeredTo(of, me.value?.role)); if (!on.length && !off.length) return null;
  return <section><Label end={<Button kind="plain" href="/fitness/sources">See all</Button>}>Where it comes from</Label><Rows>{on.map((c) => <Row key={c.id} wrap title={c.name} detail={stateSaid(c, now, zone).say} href={`/settings/connections/${c.id}`} />)}{!on.length && <Row wrap title="Connect a watch or a service" detail={cap(listOf(off.slice(0, 4).map((c) => c.name), off.length > 4 ? 'or' : 'and')) + (off.length > 4 ? ' and more' : '')} href="/fitness/sources" />}</Rows></section>;
}
