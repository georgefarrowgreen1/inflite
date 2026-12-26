// The year, at /fitness/season: how fit they've been, where it's going, and what's in it, as ground to go over. This week and what's coming are under it.
import type { ComponentType } from 'preact';
import { useState } from 'preact/hooks';
import { Button, Card, ComingRows, Glance, Glances, Label, Season as Picture, SeasonCols, SeasonWait, Stack, Text, Waiting, WeekTo, useRoomy } from '@inflite/ui';
import type { Race, Season, Stretch } from '@inflite/contract';
import { changes, call, failed, online } from '../../data.ts'; import { say } from '@inflite/ui'; import { usedOf } from '../../parts/fit/workout.ts'; import { useNow } from '../../parts/now.ts'; import { Failed, NeedsConnection, Older } from '../../parts/state.tsx'; import type { ScreenProps } from '../../router.ts';
import { Start } from './bits.tsx'; import { AwaySheet, StretchSheet } from './off.tsx'; import { mine } from './race-reads.ts'; import { RaceSheet } from './race-sheets.tsx'; import { useFitness, useSeason, useTraining } from './reads.ts'; import { Top } from './top.tsx';
import { answerOf, awayIn, barsOf, comingIn, figuresIn, flagsIn, monthsIn, nowIn, phaseSaid, pictureSaid, weeksIn } from './season-words.ts'; import { asNow, linesOf, mondayOf, todayOf } from './week.ts';

type Open = { is: 'race'; of?: Race } | { is: 'away'; of?: Stretch } | null;
const SeasonPage: ComponentType<ScreenProps> = () => {
  const r = useSeason(), s = r.data?.season, roomy = useRoomy(), [open, set] = useState<Open>(null), shut = () => set(null);
  if (!s) return <Stack gap={4}><Top on="season" />{r.error && !r.waiting ? <Failed error={r.error} what="Your season" onRetry={() => { void r.refresh(); }} /> : <><SeasonWait label="Loading your season" /><Waiting lines={4} label="Loading what’s coming up" /></>}</Stack>;
  const race = async (id: string) => { try { set({ is: 'race', of: (await call('races.get', { params: { id } })).race }); } catch (e) { say(failed(e).message); } }, week = <ThisWeek key="week" s={s} />, coming = <Coming key="coming" s={s} onRace={(id) => { void race(id); }} onStretch={(of) => set({ is: 'away', of })} onAdd={() => set({ is: 'away' })} />;
  return <Stack gap={4}><Top on="season" /><Older of={r} />
    <Picture title={s.title} detail={s.say} label={pictureSaid(s)} weeks={weeksIn(s)} now={nowIn(s)} months={monthsIn(s)} flags={flagsIn(s)} away={awayIn(s)}><Button kind="sun" href="/fitness/season/what-if">What if?</Button><Button disabled={!online.value} onClick={() => set({ is: 'race' })}>Add a race</Button></Picture>
    <NeedsConnection>Changing your season needs a connection.</NeedsConnection>
    <SeasonCols>{roomy ? [<OneAnswer key="today" />, week, coming] : [coming, week]}</SeasonCols>
    <Glances>{figuresIn(s).map((f) => <Glance key={f.name} value={f.value} name={f.name} href="/fitness/progress" />)}</Glances>
    {open?.is === 'race' ? <RaceSheet race={open.of} onClose={shut} onDone={shut} removes={!mine()} /> : open?.is === 'away' && (open.of ? <StretchSheet of={open.of} onClose={shut} /> : <AwaySheet onClose={shut} />)}</Stack>;
};
export default SeasonPage;

function Coming({ s, onRace, onStretch, onAdd }: { s: Season; onRace: (id: string) => void; onStretch: (b: Stretch) => void; onAdd: () => void }) {
  const all = comingIn(s); return <section><Label end={<Button kind="plain" disabled={!online.value} onClick={onAdd}>I’ll be away</Button>}>Coming up</Label>{all.length ? <ComingRows label="Coming up" rows={all.map(({ race, stretch, ...row }) => ({ ...row, ...(race ? mine() ? { href: `/fitness/races/${encodeURIComponent(race.id)}` } : { onOpen: () => onRace(race.id) } : { onOpen: () => onStretch(stretch!) }) }))} /> : <Card title="Nothing yet">Add a race and your plan builds to it. Say when you’re away and it goes round that.</Card>}</section>;
}
function ThisWeek({ s }: { s: Season }) {
  const { today, zone } = useNow(), w = useTraining(mondayOf(today)), f = useFitness(), its = w.data && barsOf(linesOf(w.data, zone, today, changes.value), today, f.data?.race ?? null);
  return <section><Label end={<Button kind="plain" href="/fitness/plan">Open it</Button>}>This week</Label>{its ? <WeekTo days={its.days} today={today} foot={its.foot} aside={phaseSaid(s.weeks[0])} /> : w.error && !w.waiting ? <Failed error={w.error} what="Your week" onRetry={() => { void w.refresh(); }} /> : <Waiting lines={3} label="Loading your week" />}</section>;
}
/** Today in two words, where there's room for it beside the rest. */
function OneAnswer() {
  const { today, zone } = useNow(), f = useFitness(), w = useTraining(mondayOf(today)); if (!f.data) return f.error ? null : <section><Label>Today</Label><Waiting lines={3} label="Loading today" /></section>;
  const d = asNow(f.data, w.data?.days.flatMap((x) => x.sessions) ?? [], changes.value, zone, today), t = todayOf(d), s = t.is === 'session' ? t.session : null, a = answerOf(d, s, { zone, today, n: usedOf(d.numbers) }), done = t.is === 'done';
  return <section><Label end={<Button kind="plain" href="/fitness">Open it</Button>}>Today</Label><Card title={<Text as="span" size={5} strong>{done ? 'Done' : a.word}</Text>} actions={s ? <Start of={s} kind="sun" /> : undefined}><Stack gap={2}>{!done && a.why && <Text>{a.why}</Text>}<Text strong>{done ? t.session?.workout.name ?? 'You’ve been out today' : a.what}</Text></Stack></Card></section>;
}
