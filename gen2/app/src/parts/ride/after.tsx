// After it's finished: what it came to, and what they'd say of it. It's all on this device already, so nothing's lost by leaving this and
// coming back. What's typed is kept as it's typed.
import type { ReadonlySignal } from '@preact/signals';
import { useEffect, useRef, useState } from 'preact/hooks';
import { Banner, Button, Card, Choice, Field, Figure, Figures, Label, RidePage, RoundButton, Row, Rows, Scale, Select, Sheet, Stack, Text } from '@inflite/ui';
import { back } from '../../router.ts';
import { useDoing } from '../doing.tsx'; import { FELT_ENDS } from '../fit/workout.ts'; import { useNow } from '../now.ts'; import { cap, dayAt, dayName, height, timeAt } from '../words.ts';
import type { Review, Said } from './finish.ts';
import { recorder } from './here.ts';
import type { Machine } from './machine.ts';
import { CannotKeep, Refused } from './notes.tsx';
import { useGear, useSession, useToday } from './reads.ts'; import { Went } from './road.tsx';
import { clock, clockSaid, farName, figure, lapsOf, lostSaid, oneOf, went } from './say.ts';
import { SheetIs } from '../sheet-is.tsx';

const FELT = 'How did it feel?', NO = 'none';
/** What they say of it, and all that's worked out from that. `onSave`: they've said save. `onGone`: there's nothing of it here any more. */
export function useAfter(review: Review, onSave: (said: Said) => Promise<void>, onGone: () => void) {
  const { ride, short, lost } = review, [first] = useState(ride.session), { now, zone } = useNow(), one = oneOf(ride.sport), gear = useGear(ride.sport), today = useToday(), theirs = useSession(first), usual = gear.find((g) => g.usual.some((s) => s === ride.sport))?.id, planned = first ? theirs.data?.session ?? today.sessions.find((s) => s.id === first) : today.sessions.find((s) => s.sport === ride.sport && s.day === dayAt(zone, ride.started));
  const [name, setName] = useState(ride.name), [effort, setEffort] = useState<number | null>(ride.effort ?? null), [notes, setNotes] = useState(ride.note ?? ''), [on, setOn] = useState<string | undefined>('gear' in ride ? ride.gear ?? NO : undefined), [match, setMatch] = useState(!!first), [join, setJoin] = useState(false), [joined, setJoined] = useState<Machine | null>(null), doing = useDoing(), away = useDoing();
  const it = join && joined || review.of, bike = on ?? usual ?? NO, said: Said = { name: name.trim() || ride.name, ...(effort === null ? {} : { effort }), notes, gear: bike === NO ? undefined : bike, session: match ? planned?.id ?? first ?? null : null, join };
  // (kept a moment after they stop, and at once if they go: with no bike at all if that's what they said, and with nothing of one if they haven't. Never with another ride that's come since)
  const latest = useRef(said), due = useRef<ReturnType<typeof setTimeout>>(undefined), touched = useRef(false), chose = useRef(false), gone = useRef(false), keep = () => { clearTimeout(due.current); if (!touched.current || gone.current || recorder.done.peek()?.ride.id !== ride.id) return; touched.current = false; const { join: _, notes: note, gear, ...rest } = latest.current; void recorder.keep({ ...rest, note, ...(chose.current ? { gear } : {}) }).catch(() => {}); }; latest.current = said; chose.current = on !== undefined;
  const did = <T,>(set: (v: T) => void) => (v: T) => { set(v); touched.current = true; clearTimeout(due.current); due.current = setTimeout(keep, 500); };
  useEffect(() => { const hide = () => { if (document.visibilityState === 'hidden') keep(); }; document.addEventListener('visibilitychange', hide); addEventListener('pagehide', keep); return () => { document.removeEventListener('visibilitychange', hide); removeEventListener('pagehide', keep); keep(); }; }, []);
  const v = { ...it.now(), sport: ride.sport as 'ride', indoor: ride.indoor, metres: it.metres, climb: it.climb, spd: null, quiet: false, laps: it.laps, lap: it.lap(), where: ride.where }, far = !ride.indoor && went(it.metres), guess = join && !!joined, average = figure('average', v), day = dayAt(zone, ride.started), laps = lapsOf(it);
  const straight = async (yes: boolean) => { if (yes && !joined) { const r = await doing.run(() => recorder.result(true), 'join'); if (!r.ok) return; setJoined(r.got); } setJoin(yes); };
  const save = () => { void doing.run(async () => { keep(); gone.current = true; try { await onSave(latest.current); } catch (e) { gone.current = false; throw e; } }, 'save'); }, busy = !!doing.busy || !!away.busy;
  const throwAway = () => away.run(async () => { gone.current = true; try { await recorder.throwAway(); } catch (e) { gone.current = false; throw e; } onGone(); }, 'away');
  return { ride, short, lost, one, gear, planned, now, zone, name, setName: did(setName), effort, setEffort: did((n: number) => setEffort(n)), notes, setNotes: did(setNotes), bike, setBike: did(setOn), match, setMatch: did(setMatch), join, straight, it, v, far, guess, average, day, laps, said, save, throwAway, busy, doing, away, onGone };
}
export type AfterIt = ReturnType<typeof useAfter>;
export function After({ of: review, onSave, onGone }: { of: Review; onSave: (said: Said) => Promise<void>; onGone: () => void }) {
  const { ride, short, lost, one, gear, planned, now, zone, name, setName, effort, setEffort, notes, setNotes, bike, setBike, match, setMatch, join, straight, it, v, far, guess, average, day, laps, said, save, throwAway, busy, doing, away } = useAfter(review, onSave, onGone), [asking, ask] = useState(false);
  return <RidePage title={`Your ${one}`} detail={`${dayName(day, dayAt(zone, now))}, ${timeAt(zone, ride.started)}`} back={<RoundButton glyph="close" label="Leave it here for now" onClick={back} />}
    foot={<><Refused of={doing.error} /><Button kind="plain" disabled={busy} onClick={() => ask(true)}>Throw it away</Button><Button kind="go" disabled={busy} onClick={save}>{doing.busy === 'save' ? 'Saving' : 'Save'}</Button></>}
    side={<><Field label="Name" value={name} onInput={setName} maxLength={200} /><Scale label={FELT} value={effort} onChange={setEffort} ends={FELT_ENDS} />
      {planned && <div><Label>{`Does this match ${planned.workout.name}?`}</Label><Choice label={`Does this match ${planned.workout.name}?`} value={match ? 'yes' : 'no'} onChange={(x: 'yes' | 'no') => setMatch(x === 'yes')} options={[{ value: 'yes', label: 'Yes' }, { value: 'no', label: 'No' }]} /></div>}
      {gear.length > 0 && <Select label={ride.sport === 'ride' ? 'Bike' : 'Shoes'} value={bike} onChange={setBike} options={[...gear.map((g) => ({ value: g.id, label: g.name })), { value: NO, label: 'None of these' }]} />}<Field label="Notes" value={notes} onInput={setNotes} rows={3} maxLength={4000} /></>}>
    {recorder.held.value > 0 && <CannotKeep one={one} said={said} onSent={onGone} />}{short && <Banner>That was very short. Keep it?</Banner>}
    <Card><Figures>{!far ? <Figure main value={clock(v.ms)}>time</Figure> : <><Figure main value={`${guess ? 'About ' : ''}${farName(it.metres, ride.sport)}`}>{guess ? 'some of it in straight lines' : 'distance'}</Figure><Figure value={clock(v.ms)}>time</Figure></>}{v.ms - v.moving > 5000 && <Figure value={clock(v.moving)}>moving</Figure>}{far && <><Figure value={average.value}>{ride.sport === 'run' ? average.unit : `${average.said.replace(/^\S+ /, '')}`}</Figure><Figure value={height(it.climb)}>{ride.where === 'page' ? 'climbed, about' : 'climbed'}</Figure></>}</Figures></Card>
    <Went fixes={it.fixes} label={`Where your ${one} went`} />
    {went(lost.metres) && <Stack gap={2}><Label>{lostSaid(lost)}</Label><Choice label="Where the signal was lost" value={join ? 'join' : 'leave'} onChange={(x) => { void straight(x === 'join'); }} options={[{ value: 'leave', label: 'Leave them out' }, { value: 'join', label: 'Join them with straight lines' }]} />{join && <Text size={2} tone="mut">The distance is partly estimated, and its notes will say so.</Text>}</Stack>}
    {laps.length > 0 && <div><Label>Laps</Label><Rows>{laps.map((l, i) => <Row key={i} title={`Lap ${i + 1}`} detail={went(l.metres) ? farName(l.metres, ride.sport) : 'no distance'} end={<Text size={3} num as="span">{clock(l.ms)}</Text>} />)}</Rows></div>}
    {asking && <Sheet of="" title={`Throw this ${one} away?`} onClose={() => ask(false)} footer={<><Refused of={away.error} /><Button onClick={() => ask(false)}>Keep it</Button><Button kind="bad" disabled={busy} onClick={() => { void throwAway(); }}>{away.busy ? 'Throwing it away' : 'Throw it away'}</Button></>}><SheetIs a="q" /><Text>{`${!far ? '' : `${farName(it.metres, ride.sport)}, `}${cap(clockSaid(v.ms))}. It’s only on this device, so it can’t be got back.`}</Text></Sheet>}</RidePage>;
}
/** The rest of what can be said of it, for the iPhone app's own page, which has only how it felt and Save. `now`: as it is by the time it's drawn, since a sheet's asked for once. */
export function AfterMore({ now, onClose }: { now: ReadonlySignal<AfterIt | null>; onClose: () => void }) { const a = now.value; useEffect(() => { if (!a) onClose(); }, [!a]); return a && <Its a={a} onClose={onClose} />; }
function Its({ a, onClose }: { a: AfterIt; onClose: () => void }) {
  const [asking, ask] = useState(false), { ride, one, gear, planned, lost, laps, busy, away, doing } = a;
  if (asking) return <Sheet of="" title={`Throw this ${one} away?`} onClose={() => ask(false)} footer={<><Refused of={away.error} /><Button onClick={() => ask(false)}>Keep it</Button><Button kind="bad" disabled={busy} onClick={() => { void a.throwAway(); }}>{away.busy ? 'Throwing it away' : 'Throw it away'}</Button></>}><SheetIs a="q" /><Text>{`${!a.far ? '' : `${farName(a.it.metres, ride.sport)}, `}${cap(clockSaid(a.v.ms))}. It’s only on this device, so it can’t be got back.`}</Text></Sheet>;
  return <Sheet of="" title={`Your ${one}`} onClose={onClose}><SheetIs a="f" /><Stack><Refused of={doing.error} /><Field label="Name" value={a.name} onInput={a.setName} maxLength={200} />
    {gear.length > 0 && <Select label={ride.sport === 'ride' ? 'Bike' : 'Shoes'} value={a.bike} onChange={a.setBike} options={[...gear.map((g) => ({ value: g.id, label: g.name })), { value: NO, label: 'None of these' }]} />}<Field label="Notes" value={a.notes} onInput={a.setNotes} rows={3} maxLength={4000} />
    {planned && <div><Label>{`Does this match ${planned.workout.name}?`}</Label><Choice label={`Does this match ${planned.workout.name}?`} value={a.match ? 'yes' : 'no'} onChange={(x: 'yes' | 'no') => a.setMatch(x === 'yes')} options={[{ value: 'yes', label: 'Yes' }, { value: 'no', label: 'No' }]} /></div>}
    {went(lost.metres) && <Stack gap={2}><Label>{lostSaid(lost)}</Label><Choice label="Where the signal was lost" value={a.join ? 'join' : 'leave'} onChange={(x) => { void a.straight(x === 'join'); }} options={[{ value: 'leave', label: 'Leave them out' }, { value: 'join', label: 'Join them with straight lines' }]} />{a.join && <Text size={2} tone="mut">The distance is partly estimated, and its notes will say so.</Text>}</Stack>}
    {laps.length > 0 && <div><Label>Laps</Label><Rows>{laps.map((l, i) => <Row key={i} title={`Lap ${i + 1}`} detail={went(l.metres) ? farName(l.metres, ride.sport) : 'no distance'} end={<Text size={3} num as="span">{clock(l.ms)}</Text>} />)}</Rows></div>}
    <Button kind="plain" disabled={busy} onClick={() => ask(true)}>Throw it away</Button></Stack></Sheet>;
}
