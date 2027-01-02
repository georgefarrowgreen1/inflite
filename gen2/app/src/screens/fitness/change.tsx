// Everything that can be done with a session, the same from the front page, the plan and the session itself: moving it, making it easier or
// shorter, another in its place, a rest instead, and saying how one went that nothing recorded. Each sheet does one of them.
import type { ComponentType } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { Banner, Button, Choice, Field, Label, ReadChart, Row, Rows, Scale, Select, Shape, Sheet, Stack, Text, Waiting, minutesSaid, say, type MenuItem } from '@inflite/ui';
import type { Session, Went } from '@inflite/contract';
import { changes, failed, load, me, online } from '../../data.ts';
import { AddSheet } from '../../parts/add.tsx'; import { Trouble, useDoing } from '../../parts/doing.tsx'; import { FELT_ENDS, drawnOf, sizeOf, usedOf } from '../../parts/fit/workout.ts'; import { useNow } from '../../parts/now.ts'; import { writable } from '../../parts/rights.ts'; import { More, NeedsConnection, NoMatch, Ready } from '../../parts/state.tsx'; import { useSpaces } from '../../parts/where.tsx';
import { addDays, dayName, daysFrom, instantOn, timeAt, weekdayName } from '../../parts/words.ts';
import { endPlan, giveBack, instead, move, moveDay, rest, swap, useFitness, usePlan, useSession, useSky, useWorkouts, went } from './reads.ts';
import { LEVELS, REASONS, badStart, betterTime, clashOf, mondayOf, outThen, spotsOf, swapOf, weekAfter, type Spot, type Swap } from './week.ts';
import { SheetIs } from '../../parts/sheet-is.tsx';

/** What's needed of a session here. One moved on this device a moment ago has its new day and time. */
export type Of = Pick<Session, 'id' | 'day' | 'starts' | 'sport' | 'workout' | 'is'>;
export type Ask = { is: 'move' | 'went' | 'another' | 'send' | 'along' | 'change'; of: Of } | { is: 'clash'; of: Of; to: string } | { is: 'end' };
/** Every session from last week to a month on, or a week past `until`, each where it is now: what a move is measured against. Null until it's known. */
export function useSpots(around: string, until = around): Spot[] | null { const { zone } = useNow(), from = addDays(mondayOf(around), -7), all = usePlan(from, addDays(from, Math.max(42, daysFrom(from, until) + 14))); return all.data ? spotsOf(all.data.sessions, changes.value, zone) : null; }

/* ---- what can be done, as a menu ---- */
const NEEDS = 'That needs a connection. Moving it, or resting instead, doesn’t.', orNot = (label: string) => online.value ? label : `${label} (needs a connection)`;
/** Does it, and says so either way. */
const doing = (go: () => Promise<unknown>) => { if (!online.peek()) say(NEEDS); else go().catch((e: unknown) => say(failed(e).message)); };
const swapTo = (of: Of, to: Swap) => doing(async () => { const x = swapOf(await instead(of.id), to); if (x) await swap(of.id, x.workout); else say(to === 'easier' ? 'It’s as easy as it gets already.' : 'It’s as short as it’s worth being already.'); });
/** `whole`: on the session's own screen, which has room for all of it. */
export function menuOf(of: Of, open: (a: Ask) => void, today: string, o: { whole?: boolean; held?: boolean; eased?: boolean; missed?: boolean; onRest?: () => void } = {}): MenuItem[] {
  const ahead = !o.missed, sheet = (is: Exclude<Ask['is'], 'clash' | 'end'>) => () => open({ is, of });
  return [
    { label: o.missed ? 'Do it another day' : 'Move', onPick: sheet('move') }, ...(ahead ? [{ label: orNot('Shorter'), onPick: () => swapTo(of, 'shorter') }, { label: orNot('Easier'), onPick: () => swapTo(of, 'easier') }] : []), ...(o.whole && ahead ? [{ label: orNot('Another workout'), onPick: sheet('another') }] : []),
    ...(ahead ? [{ label: of.day === today ? 'Rest today' : 'Rest instead', onPick: () => { if (rest(of, today)) o.onRest?.(); } }] : []), ...(ahead && (o.held || o.eased) ? [{ label: orNot('Put it back as planned'), onPick: () => doing(() => giveBack(of.id)) }] : []),
    ...(of.day <= today ? [{ label: orNot('I did this without recording it'), onPick: sheet('went') }] : []), ...(o.whole && ahead ? [{ label: 'Ask someone along', onPick: sheet('along') }, { label: 'Change your numbers', href: '/fitness/numbers' }] : []),
  ];
}
/** Something carried to another day: done, asked about first when it's hard and so is what it would be next to, or refused. */
export function carry(of: Of, to: string, spots: Spot[] | null, open: (a: Ask) => void, today: string): void {
  if (to < today) return say('That day has passed. Choose today or a later one.'); if (spots && clashOf(spots, of.id, to)) open({ is: 'clash', of, to }); else moveDay(of, of.starts, to);
}

/* ---- the sheets ---- */
export function Asked({ ask, onClose, onRest }: { ask: Ask | null; onClose: () => void; onRest?: () => void }) {
  if (!ask) return null; if (ask.is === 'end') return <EndIt onClose={onClose} />; const { of } = ask;
  switch (ask.is) { case 'move': return <MoveIt of={of} onClose={onClose} />; case 'clash': return <Clash of={of} to={ask.to} onClose={onClose} />; case 'went': return <WentIt of={of} onClose={onClose} />; case 'another': return <Another of={of} onClose={onClose} />; case 'send': return <Sending of={of} onClose={onClose} />; case 'along': return <Along of={of} onClose={onClose} />; case 'change': return <ChangeIt of={of} onClose={onClose} onRest={onRest} />; }
}
/** " tomorrow", or " on Thursday 31 December" */
const onDay = (day: string, today: string) => { const n = dayName(day, today); return / /.test(n) ? ` on ${n}` : ` ${n.toLowerCase()}`; };
const After = ({ spots, id, to }: { spots: Spot[]; id: string; to: string }) => { const w = weekAfter(spots, id, to); return <div><Label>Your week, then</Label><ReadChart key={to} kind="bar" short zero least={1} first={w.points.findIndex((p) => p.at === weekdayName(to))} label="Your week, then" points={w.points} summary={w.summary} format={(h) => `${h} h`} levels={LEVELS} /></div>; };

function MoveIt({ of, onClose }: { of: Of; onClose: () => void }) {
  const { zone, now, today } = useNow(), first = useRef({ day: of.day < today ? today : of.day, time: of.starts ? timeAt(zone, of.starts) : '' }).current, [day, setDay] = useState(first.day), [time, setTime] = useState(first.time), [tried, setTried] = useState(false), spots = useSpots(today, first.day);
  // (four weeks on, or a week past where it is)
  const far = Math.max(28, daysFrom(today, first.day) + 8), bad = time ? badStart(day, time, zone, now) : null, same = day === of.day && time === (of.starts ? timeAt(zone, of.starts) : ''), clash = spots && day !== of.day ? clashOf(spots, of.id, day) : null, starts = time && !bad ? instantOn(zone, day, time) : '';
  // (what it's like out, for something that's done out there)
  const home = me.value?.home, inside = of.sport === 'strength' || of.sport === 'swim' || /-in$/.test(of.workout.id), sky = useSky(home && !inside ? day : null), hours = sky.data?.hours ?? [], then = starts ? outThen(hours, Date.parse(starts), of.is.minutes) : null, better = starts ? betterTime(hours, day, time, of.is.minutes, zone, now) : null;
  const go = () => { if (bad) return setTried(true); if (move(of, day, time || null)) onClose(); };
  return <Sheet title={`Move “${of.workout.name}”`} onClose={onClose} footer={<Button kind="go" disabled={same} onClick={go}>{same ? 'It’s here now' : clash ? 'Move it anyway' : 'Move it'}</Button>}><SheetIs a="w" /><Stack>
    <Select label="Day" value={day} onChange={setDay} options={Array.from({ length: far }, (_, n) => addDays(today, n)).map((d) => ({ value: d, label: dayName(d, today) }))} /><Field label="Start" type="time" value={time} onInput={setTime} error={tried && bad ? bad : undefined} hint="Leave it empty for any time that day." />
    {then && <div role="status"><Text strong tone={then.wet ? 'bad' : undefined}>{then.say}</Text><Text size={2} tone="mut">{`${minutesSaid(of.is.minutes)} from ${time}, near ${home!.label}.`}</Text></div>}
    {better && <Button wide glyph="weather" onClick={() => setTime(better.time)}>{`${better.time} looks better: ${better.say.charAt(0).toLowerCase()}${better.say.slice(1)}`}</Button>}
    {clash && <Banner>{clash.replace(' Move it anyway?', '')}</Banner>}{spots?.some((s) => s.id === of.id) && <After spots={spots} id={of.id} to={day} />}</Stack></Sheet>;
}
function Clash({ of, to, onClose }: { of: Of; to: string; onClose: () => void }) {
  const { today } = useNow(), spots = useSpots(today, of.day > to ? of.day : to), says = spots && clashOf(spots, of.id, to); return <Sheet title={`“${of.workout.name}”${onDay(to, today)}`} onClose={onClose} footer={<><Button onClick={onClose}>Leave it</Button><Button kind="go" onClick={() => { if (moveDay(of, of.starts, to)) onClose(); }}>Move it</Button></>}><SheetIs a="q" /><Stack><Text>{says ?? 'Move it there?'}</Text>{spots && <After spots={spots} id={of.id} to={to} />}</Stack></Sheet>;
}
function WentIt({ of, onClose }: { of: Of; onClose: () => void }) {
  const [all, setAll] = useState<'completed' | 'reduced'>('completed'), [effort, setEffort] = useState<number | null>(null), [reason, setReason] = useState<Went['reason']>('none'), d = useDoing();
  const save = async () => { const r = await d.run(() => went(of.id, { completion: all, reason: all === 'reduced' ? reason : 'none', effort: effort ?? 0 })); if (r.ok) { say(r.got ?? `“${of.workout.name}” is done`); onClose(); } };
  return <Sheet title="How did it go?" onClose={onClose} footer={<Button kind="go" disabled={!!d.busy || !online.value || effort === null} onClick={() => { void save(); }}>{d.busy ? 'Saving it' : 'Save'}</Button>}><SheetIs a="f" /><Stack>
    <Text tone="mut">{`${of.workout.name}, ${sizeOf(of.is, of.sport)}`}</Text><Choice label="Did you do all of it?" value={all} onChange={setAll} options={[{ value: 'completed', label: 'I did all of it' }, { value: 'reduced', label: 'I cut it short' }]} />
    {all === 'reduced' && <Select label="Why" value={reason} onChange={setReason} options={[...REASONS]} />}<Scale label="How hard was it?" value={effort} onChange={setEffort} ends={FELT_ENDS} /><NeedsConnection>Saying how it went needs a connection.</NeedsConnection><Trouble of={d.error} /></Stack></Sheet>;
}
/** Another in its place, from InFlite's own and theirs, for the same sport. */
function Another({ of, onClose }: { of: Of; onClose: () => void }) {
  const all = useWorkouts(of.sport), f = useFitness(), n = usedOf(f.data?.numbers), [q, set] = useState(''), [most, more] = useState(12), d = useDoing(), words = q.trim().toLowerCase();
  const pick = async (id: string) => { const r = await d.run(() => swap(of.id, id), id); if (r.ok) onClose(); };
  return <Sheet title="Another workout" onClose={onClose}><SheetIs a="i" /><Stack><Field label="Find one" type="search" value={q} onInput={(v) => { set(v); more(12); }} /><NeedsConnection>Changing it needs a connection.</NeedsConnection><Trouble of={d.error} />
    <Ready of={all} what="Workouts" lines={8}>{({ workouts }) => { const found = workouts.filter((w) => w.id !== of.workout.id && (!words || `${w.name} ${w.kind} ${w.about}`.toLowerCase().includes(words))); return !found.length ? words ? <NoMatch words={q} /> : <Text tone="mut">There are no others for this sport yet.</Text> :
      <Stack gap={2}><Rows>{found.slice(0, most).map((w) => <Row key={w.id} wrap title={w.name} detail={`${sizeOf(w.is, w.sport)}${w.mine ? ', yours' : ''}`} end={d.busy === w.id ? 'Choosing' : <Shape small label={`The shape of ${w.name}`} steps={drawnOf(w, n)} />} onOpen={online.value ? () => { void pick(w.id); } : undefined} />)}</Rows><More next={found.length > most ? 'more' : null} onMore={() => more(most + 24)} /></Stack>; }}</Ready></Stack></Sheet>;
}
/** What today could be instead, with what each would come to: more use, on the front page, than a menu of words. */
function ChangeIt({ of, onClose, onRest }: { of: Of; onClose: () => void; onRest?: () => void }) {
  const { today } = useNow(), all = useSession(of.id), [moving, set] = useState(false), d = useDoing(), off = !online.value; if (moving) return <MoveIt of={of} onClose={onClose} />;
  const to = (is: Swap, title: string) => { const x = all.data && swapOf(all.data.instead, is); return x && <Row key={is} wrap title={title} detail={off ? 'Needs a connection' : `${is === 'indoors' ? 'The same, on a trainer or a treadmill' : x.workout.name}, ${sizeOf(x.is, of.sport)}`} end={d.busy === is ? 'Changing it' : undefined} onOpen={off ? undefined : () => { void d.run(() => swap(of.id, x.workout), is).then((r) => { if (r.ok) onClose(); }); }} />; };
  return <Sheet title={`Change “${of.workout.name}”`} onClose={onClose}><SheetIs a="c" /><Stack><Trouble of={d.error} />{all.waiting ? <Waiting lines={4} /> : null}<Rows>{to('was', 'What it was going to be')}{to('shorter', 'Shorter')}{to('easier', 'Easier')}{to('indoors', 'Indoors')}
    {!all.waiting && <Row wrap title="Move it" detail="Another day, or another time" onOpen={() => set(true)} />}{!all.waiting && <Row wrap title={of.day === today ? 'Rest today' : 'Rest instead'} detail="It’s taken out, and you can undo that" onOpen={() => { if (rest(of, today)) { onRest?.(); onClose(); } }} />}</Rows></Stack></Sheet>;
}
/** A plan with whoever's in one of their spaces, on the same day and for as long. */
function Along({ of, onClose }: { of: Of; onClose: () => void }) {
  const { zone } = useNow(), { spaces, ready } = useSpaces(), all = writable(spaces), from = of.starts ? timeAt(zone, of.starts) : '09:00', to = timeAt(zone, Date.parse(instantOn(zone, of.day, from)) + of.is.minutes * 6e4); if (!ready) return <Sheet title="Ask someone along" onClose={onClose}><SheetIs a="p" /><Waiting lines={3} /></Sheet>;
  if (!all.length) return <Sheet title="Ask someone along" onClose={onClose} footer={<Button kind="go" href="/people">Go to People</Button>}><SheetIs a="p" /><Text>This makes a plan that you and someone else both see. You don’t share a space with anyone yet: start one in People first.</Text></Sheet>;
  return <AddSheet kind="event" over={{ title: of.workout.name, space: all[0]!.id, day: of.day, from, to, notes: `${sizeOf(of.is, of.sport)}. ${of.workout.about}`.trim() }} onClose={onClose} onDone={() => { say('They can see it now'); }} />;
}
/** (made with a file for a bike computer, so it's fetched when it's asked for) */
function Sending({ of, onClose }: { of: Of; onClose: () => void }) {
  const [Send, set] = useState<ComponentType<{ id: string; workout: Session['workout']; day?: string; starts?: string; onClose: () => void }> | null>(null); useEffect(() => { let on = true; void load(() => import('../../parts/fit/send.tsx')).then((m) => { if (on) set(() => m.SendWorkout); }, () => { if (on) onClose(); }); return () => { on = false; }; }, []);
  return Send ? <Send id={of.id} workout={of.workout} day={of.day} starts={of.starts ?? undefined} onClose={onClose} /> : <Sheet title="Send it" onClose={onClose}><SheetIs a="c" /><Waiting lines={4} /></Sheet>;
}
function EndIt({ onClose }: { onClose: () => void }) {
  const d = useDoing(); return <Sheet title="End this plan?" onClose={onClose} footer={<><Button onClick={onClose}>Keep it</Button><Button kind="go" disabled={!!d.busy || !online.value} onClick={() => { void d.run(endPlan).then((r) => { if (r.ok) onClose(); }); }}>{d.busy ? 'Ending it' : 'End this plan'}</Button></>}><SheetIs a="q" /><Stack><Text>Your activities stay. What’s planned from tomorrow goes.</Text><NeedsConnection>Ending it needs a connection.</NeedsConnection><Trouble of={d.error} /></Stack></Sheet>;
}
