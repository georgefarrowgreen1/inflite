// Workouts: InFlite's own and theirs, at /fitness/workouts, and one of them beside the list, at /fitness/workouts/:id. Each is drawn from
// what it is (parts/fit/workout.ts), so a list with no connection has everything but what changes something.
import { useState } from 'preact/hooks';
import { Beside, Button, Card, Detail, Empty, Field, FileButton, Grid, Hidden, Label, Line, Row, Rows, Select, Shape, Sheet, Stack, StepList, Text, say } from '@inflite/ui';
import type { Session, Workout } from '@inflite/contract';
import { call, failed, kept, online, refresh, useRoute } from '../../data.ts';
import { go, useTitle, type ScreenProps } from '../../router.ts';
import { putBack } from '../../parts/acts.tsx';
import { Trouble, useDoing } from '../../parts/doing.tsx';
import { SendWorkout } from '../../parts/fit/send.tsx';
import { drawnOf, hardSaid, levelsFor, readOf, sizeOf, usedOf, type Kept, type Used } from '../../parts/fit/workout.ts';
import { isOpen } from '../../parts/item.tsx';
import { useNow } from '../../parts/now.ts';
import { Failed, Gone, NeedsConnection, NoMatch, Older, Ready } from '../../parts/state.tsx';
import { staying } from '../../parts/still-you.ts';
import { addDays, dayShort, instantOn, isDay } from '../../parts/words.ts';
import { Top } from './top.tsx';
import { KINDS, draftFrom, foundSaid, kindSaid, shownOf, whichOf } from './workout-draft.ts';
import { sportName } from './week.ts';
import { SheetIs } from '../../parts/sheet-is.tsx';

export default function Workouts(p: ScreenProps) { return p.params.is === 'workout' ? <One id={p.params.id!} /> : <All />; }
/** "Ride, Tempo, 1 h 8 min, load 72", with Strength said once. */
const lineSaid = (w: Kept, sport: boolean) => [...new Set([...sport ? [sportName(w.sport)] : [], kindSaid(w), sizeOf(w.is, w.sport)])].filter(Boolean).join(', ');
const useNumbers = (): Used => usedOf(useRoute('fitness.get', {}).data?.numbers);

/* ---- all of them ---- */
function All() {
  const of = useRoute('workouts.list', {}), used = useNumbers(), [words, look] = useState(''), [kind, only] = useState('');
  return <Stack gap={4}><Top detail="Workouts" /><Ready of={of} what="Your workouts" lines={8}>{({ workouts }) => { const groups = shownOf(workouts, { words, kind }), n = groups.reduce((t, g) => t + g.all.length, 0), asked = !!(words.trim() || kind), one = (g: (typeof groups)[number]) => <Group key={g.name} {...g} used={used} />, clear = () => { look(''); only(''); };
    return <Stack gap={4}><Grid><Field type="search" label="Find a workout" value={words} onInput={look} placeholder="Its name, or what it’s for" /><Select label="What it’s for" value={kind} onChange={only} options={[{ value: '', label: 'Anything' }, ...KINDS.map((k) => ({ value: k as string, label: k }))]} /></Grid>
      <Line><Button glyph="edit" href="/fitness/workouts/new">Write one</Button><BringIn /></Line>{asked && <Hidden live>{foundSaid(n)}</Hidden>}
      {!n ? words.trim() ? <NoMatch words={words.trim()} action={<Button onClick={clear}>See them all</Button>} /> : <Empty title="There’s nothing for that yet" action={<Button onClick={clear}>See them all</Button>}>Write one, or bring a file in, and it’s kept here.</Empty>
        : asked || groups.length < 3 ? groups.map(one) : <Beside side={groups.filter((g) => !FIRST.has(g.name)).map(one)}>{groups.filter((g) => FIRST.has(g.name)).map(one)}</Beside>}</Stack>; }}</Ready></Stack>;
}
const FIRST = new Set(['Yours', 'Rides']);
const Group = ({ name, all, used }: { name: string; all: Kept[]; used: Used }) => <div><Label>{name}</Label><Rows>{all.map((w) => { const href = `/fitness/workouts/${encodeURIComponent(w.id)}`; return <Row key={w.id} wrap title={w.name} detail={lineSaid(w, name === 'Yours')} href={href} on={isOpen(href)} end={w.sport === 'strength' ? undefined : <Shape small label="Its shape" steps={drawnOf(w, used)} />} />; })}</Rows></div>;

/** A file becomes one that's being written, so that it's looked at before it's kept. */
export function BringIn({ then }: { then?: () => void }) {
  const doing = useDoing();
  const bring = ([file]: File[]) => { if (file) void doing.run(async () => { const still = staying(), { workout } = await call('workouts.read', { query: { name: file.name.slice(-255) }, body: file }); if (!still()) return; const now = Date.now(); await kept.set(whichOf({ file: 'yes' }), draftFrom(workout, 'file', now)); then?.(); go(`/fitness/workouts/new?file=${now}`); }); };
  return <><FileButton accept=".zwo,.erg,.mrc,.fit" glyph="file" disabled={!!doing.busy || !online.value} onPick={bring}>{doing.busy ? 'Reading it' : 'Bring one in'}</FileButton><NeedsConnection>Bringing a file in needs a connection.</NeedsConnection><Trouble of={doing.error} /></>;
}

/* ---- one of them ---- */
function One({ id }: { id: string }) {
  const of = useRoute('workouts.get', { params: { id } }), all = useRoute('workouts.list', {}), used = useNumbers(), w = of.data?.workout ?? all.data?.workouts.find((x) => x.id === id); useTitle(w?.name);
  if (of.error?.code === 'not_found' && !of.waiting) return <Gone what="That workout" href="/fitness/workouts" back="See the workouts" />;
  if (!w) return of.error && !of.waiting ? <Failed error={of.error} what="This workout" onRetry={() => { void of.refresh(); }} /> : <Ready of={{ ...of, data: undefined, error: null }} what="This workout" lines={6}>{() => null}</Ready>;
  return <>{of.error && of.error.code !== 'offline' && <Older of={of} />}<Shown key={w.id} w={w} used={used} /></>;
}
/** What each sport is measured by, and what's said where that isn't known. */
export const KNOWN: Partial<Record<Workout['sport'], readonly [keyof Used, string]>> = { ride: ['ftp', 'How hard is a share of what you can hold for an hour. Say what that is to see it in watts.'], run: ['run', 'How hard is a share of the pace you can hold for an hour. Say what that is to see it as a pace.'], swim: ['swim', 'How hard is a share of the pace you can hold in the water. Say what that is to see it as a pace.'] };
/** Putting one in their plan, and deleting one of theirs. The iPhone app's own page does both the same way (../../native/workout.tsx). `to`: where it goes once it's in. */
export function usePutting(w: Kept | undefined, onDone?: () => void) {
  const { today, zone } = useNow(), today0 = useRoute('fitness.get', {}).data?.today.session, instead = w && today0?.sport === w.sport && today0.state === 'planned' ? today0 : null, its = instead?.workout.id === w?.id ? instead : null, doing = useDoing();
  const put = async (day: string, starts?: string, to = (s: Session) => `/fitness/session/${s.id}`) => { if (!w) return; const got = await doing.run(() => call('session.add', { body: { day, workout: w.id, ...(starts ? { starts } : {}) } })); if (!got.ok) return; const { session, journal } = got.got; void refresh((_, service) => service === 'core'); onDone?.();
    say(day === today ? instead ? `“${w.name}” is on for today, in place of “${instead.workout.name}”` : `“${w.name}” is on for today` : `“${w.name}” is on for ${dayShort(day, today)}`, () => { void putBack(journal); }); go(to(session)); };
  const drop = async () => { if (!w) return; const { is: _, mine: __, ...body } = w, again = () => refresh((n) => n.startsWith('workouts.')); if (!(await doing.run(() => call('workouts.remove', { params: { id: w.id } }))).ok) return; go('/fitness/workouts', { replace: true }); void again();
    say(`“${w.name}” is deleted`, () => { void call('workouts.set', { params: { id: w.id }, body }).then(() => { void again(); say('Put back'); }, (e: unknown) => say(failed(e).message)); }); };
  return { today, zone, instead, its, doing, put, drop };
}
/** Which day it goes in, asked by itself. */
export function PutOnDay({ w, onClose }: { w: Kept; onClose: () => void }) { const { today, zone, doing, put } = usePutting(w, onClose); return <OnDay w={w} doing={doing} today={today} zone={zone} onPick={(day, starts) => put(day, starts)} onClose={onClose} />; }
function Shown({ w, used }: { w: Kept; used: Used }) {
  const [open, show] = useState<'day' | 'send' | null>(null), { today, zone, its, doing, put, drop } = usePutting(w, () => show(null)), busy = !!doing.busy, ask = KNOWN[w.sport], lacks = ask && !used[ask[0]];
  const phases = readOf(w, used), to = encodeURIComponent(w.id);
  return <><Detail title={w.name} lead={lineSaid(w, true)}
    main={<>{its ? <Button kind="go" href={`/fitness/session/${its.id}`}>Open it for today</Button> : <Button kind="go" disabled={busy || !online.value} onClick={() => { void put(today); }}>{busy && !open ? 'Putting it in' : 'Do it today'}</Button>}<Button disabled={busy || !online.value} onClick={() => { doing.clear(); show('day'); }}>Another day</Button><Button glyph="share" onClick={() => show('send')}>Send it</Button></>}
    more={[{ label: 'Copy and change', glyph: 'edit', href: `/fitness/workouts/new?from=${to}` }, ...(w.mine ? [{ label: 'Change', href: `/fitness/workouts/new?change=${to}` }, { label: 'Delete', glyph: 'bin' as const, onPick: () => { if (online.value) void drop(); else say('Deleting it needs a connection.'); } }] : [])]}><Stack gap={4}>
    <NeedsConnection>Putting it in your plan needs a connection.</NeedsConnection>{!open && <Trouble of={doing.error} />}{w.about && <Text>{w.about.replaceAll("'", '’')}</Text>}
    {w.sport !== 'strength' && <Card><Shape label={`${w.name}, ${sizeOf(w.is, w.sport)}`} steps={drawnOf(w, used)} levels={levelsFor(w.sport)} format={(n) => hardSaid(w.sport, n, used).replace(/ (a km|a mile|for 100 m)$/, '')} /></Card>}
    {phases.map((p, i) => <div key={i}><Label end={p.detail}>{p.title}</Label><StepList steps={p.steps} /></div>)}
    {lacks && <Stack gap={2}><Text size={2} tone="mut">{ask[1]}</Text><Line><Button kind="plain" href="/fitness/numbers">Your numbers</Button></Line></Stack>}</Stack></Detail>
    {open === 'send' && <SendWorkout id={w.id} workout={w} onClose={() => show(null)} />}{open === 'day' && <OnDay w={w} doing={doing} today={today} zone={zone} onPick={(day, starts) => put(day, starts)} onClose={() => show(null)} />}</>;
}
function OnDay({ w, doing, today, zone, onPick, onClose }: { w: Kept; doing: ReturnType<typeof useDoing>; today: string; zone: string; onPick: (day: string, starts?: string) => Promise<void>; onClose: () => void }) {
  const [day, set] = useState(addDays(today, 1)), [time, at] = useState(''), [tried, trying] = useState(false), wrong = !isDay(day) ? 'Choose a day.' : day < today ? 'That day has passed. Choose one to come.' : day > addDays(today, 365) ? 'That’s more than a year away.' : '';
  return <Sheet title="Which day?" onClose={onClose} footer={<Button kind="go" disabled={!!doing.busy || !online.value} onClick={() => { trying(true); if (!wrong) void onPick(day, time ? instantOn(zone, day, time) : undefined); }}>{doing.busy ? 'Putting it in' : 'Put it in'}</Button>}><SheetIs a="w" /><Stack>
    <Grid min="small"><Field label="Day" type="date" min={today} value={day} onInput={set} error={tried && wrong ? wrong : undefined} /><Field label="Time, if you know it" type="time" value={time} onInput={at} /></Grid>
    <Text size={2} tone="mut">{`If a ${w.sport === 'strength' ? 'strength session' : w.sport} is planned for then, this takes its place. You can undo it.`}</Text><NeedsConnection /><Trouble of={doing.error} /></Stack></Sheet>;
}
