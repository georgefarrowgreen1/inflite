// Before a start: what it is, what's to be followed, how well they're found, and what's listening. Start works from the first moment,
// whatever hasn't come yet, since nobody stands in the cold for a list to load.
import { useState } from 'preact/hooks';
import type { Session } from '@inflite/contract';
import { Banner, Button, Card, Choice, Empty, Field, Label, Line, RidePage, RoundButton, Row, Rows, Shape, Sheet, Stack, Switch, Text, Thing } from '@inflite/ui';
import { online } from '../../data.ts'; import { back } from '../../router.ts';
import { deviceName } from '../browser.ts'; import { useDoing } from '../doing.tsx'; import { drawnOf, levelsFor, sizeOf } from '../fit/workout.ts'; import { inApp } from '../in-app.ts'; import { Ready } from '../state.tsx'; import { dayName, distance, height, lengthName } from '../words.ts';
import { habit, habits, speak, speaks } from './habits.ts'; import { recorder } from './here.ts';
import { OpenSettings, Refused, thisPhone } from './notes.tsx';
import { usePlanned, type Plan } from './planned.ts';
import { useRoutes, useWorkouts } from './reads.ts';
import { SPORTS, oneOf, signalSaid } from './say.ts';
import { Sensing } from './sensing.tsx';
import { SheetIs } from '../sheet-is.tsx';

export function Before({ query }: { query: Record<string, string> }) {
  const { today, sport, be, plan, follow, asked, its, workout, session, gone, size, steps, suggested, route, go, way, noWay, waiting, indoor, inside, can, start: begin } = usePlanned(query, false, recorder.inside()), [picking, pick] = useState<'plan' | 'route' | null>(null), doing = useDoing();
  const place = recorder.place.value, found = place.is === 'ready' || place.is === 'weak', start = () => { void doing.run(begin); };
  const shape = workout && steps && steps.length > 1 && <Shape label={`${workout.name}: ${size}`} steps={drawnOf(workout, today)} levels={levelsFor(workout.sport)} />;
  return <RidePage title="Record" back={<RoundButton glyph="close" label="Close" onClick={back} />}
    foot={<><Refused of={doing.error} /><Button kind="go" disabled={!!doing.busy} onClick={start}>{doing.busy ? 'Starting' : 'Start'}</Button></>}
    side={<><Sensing app={inApp() && !can?.old} /><div><Label>While you’re out</Label><Rows><Row wrap title="Indoors" detail="Time and your sensors, with no distance" end={<Switch label="Indoors" on={indoor} onChange={inside} />} />{(speaks || inApp()) && <Row wrap title="Say it aloud" detail={ALOUD} end={<Aloud />} />}</Rows></div></>}>
    <Choice label="What it is" value={sport} onChange={be} options={SPORTS.map(({ value, label }) => ({ value, label }))} />
    {!indoor && (place.is === 'blocked' ? <Banner tone="bad" action={inApp() ? <OpenSettings /> : undefined}>{`Location is off for InFlite, so there’d be no distance. ${inApp() ? 'Allow it in Settings, under InFlite.' : 'Allow it for this page in your browser’s settings.'} Time and sensors are recorded without it.`}</Banner>
      : place.is === 'cannot' ? <Banner>This device can’t say where it is, so there’s no distance. Time and sensors are recorded without it.</Banner> : <Rows><Thing wrap glyph="locate" title={signalSaid(place)} detail={found ? 'You can start' : 'You can start now. Distance starts when InFlite finds you.'} /></Rows>)}
    {!inApp() && !habits.value.knows && <Banner action={<Button onClick={() => habit({ knows: true })}>Don’t say this again</Button>}>{`Keep this screen on. In a browser, recording waits while the ${thisPhone()} is locked or you use another app.${/iPhone/.test(deviceName()) ? ' The InFlite app for iPhone records in your pocket.' : ''}`}</Banner>}
    {can?.old && <Banner>{can.old}</Banner>}{can?.room === 'forgets' ? <Banner>This window forgets everything when it’s closed. Save your {oneOf(sport)} before you close it.</Banner> : can?.room === 'full' && <Banner>{`This ${thisPhone()} is nearly full. Make some room before a long one.`}</Banner>}
    <div><Label>Follow</Label><Rows>
      {sport !== 'walk' && <Thing wrap glyph="fitness" title={workout?.name ?? (session ? asked.error ? 'Your session' : 'Finding your session' : 'No session')} detail={workout ? `${its ? its.day === today.day ? 'Today’s session' : 'From your plan' : 'A workout'}, ${size}` : session && asked.error ? 'What to do in it needs a connection' : gone ? 'That one’s gone' : suggested ? `Today’s is ${suggested.workout.name}` : 'Just go'} end={<Button label={workout || session || gone ? 'Change the session' : 'Choose a session'} onClick={() => pick('plan')}>{workout || session || gone ? 'Change' : 'Choose'}</Button>} />}
      {!indoor && <Thing wrap glyph="route" title={way?.title ?? (route && !noWay ? waiting ? 'Finding your route' : 'Your route' : 'No route')} detail={way ? [distance(way.distance), way.climb !== null && `${height(way.climb)} up`].filter(Boolean).join(', ') : route && !noWay && !waiting ? 'It needs a connection the first time' : noWay ? 'That one’s gone' : 'Go where you like'} end={<Button label={route ? 'Change the route' : 'Choose a route'} onClick={() => pick('route')}>{route ? 'Change' : 'Choose'}</Button>} />}</Rows></div>
    {shape && <Card>{shape}</Card>}
    {picking === 'plan' && <PickPlan sport={sport as 'ride' | 'run'} sessions={today.sessions.filter((s) => s.sport === sport)} day={today.day} now={plan} onClose={() => pick(null)} onPick={(p) => { follow(p); pick(null); }} />}{picking === 'route' && <PickRoute now={route} onClose={() => pick(null)} onPick={(id) => { go(id); pick(null); }} />}</RidePage>;
}
/** What it says. */
export const ALOUD = 'How far you’ve come, each step, when you leave the route, and when the signal’s lost';
/** The same switch before and during. It says something as it's turned on, so that they know how loud it is. */
export const isAloud = (): boolean => habits.value.aloud;
export const putAloud = (aloud: boolean): void => { habit({ aloud }); if (aloud) speak('InFlite will say it like this.'); };
export const Aloud = () => <Switch label="Say it aloud" on={habits.value.aloud} onChange={putAloud} />;

export function PickPlan({ sport, sessions, day, now, onPick, onClose }: { sport: 'ride' | 'run'; sessions: Session[]; day: string; now: Plan; onPick: (p: Plan) => void; onClose: () => void }) {
  const all = useWorkouts(sport, true), [q, set] = useState('');
  return <Sheet of="" title="Follow a session" onClose={onClose}><SheetIs a="c" /><Stack><Rows><Row title="No session" detail="Just go" on={!now.session && !now.workout} onOpen={() => onPick({})} />{sessions.map((s) => <Row key={s.id} title={s.workout.name} detail={`${dayName(s.day, day)}, ${sizeOf(s.is, sport)}`} on={now.session === s.id} onOpen={() => onPick({ session: s.id })} />)}</Rows>
    <Ready of={all} what="Workouts" empty={(d) => !d.workouts.length} none={<Empty title="No workouts">Yours, and InFlite’s own, are here once there are some.</Empty>}>{({ workouts }) => { const words = q.trim().toLowerCase(), found = workouts.filter((w) => w.name.toLowerCase().includes(words)); return <Stack gap={2}><Label>Workouts</Label>{workouts.length > 7 && <Field label="Find one" hideLabel placeholder="Find one" type="search" value={q} onInput={set} />}{found.length ? <Rows>{found.map((w) => <Row key={w.id} title={w.name} detail={sizeOf(w.is, sport)} on={now.workout?.id === w.id} onOpen={() => onPick({ workout: w })} />)}</Rows> : <Text tone="mut">{`Nothing’s called “${q.trim()}”.`}</Text>}</Stack>; }}</Ready></Stack></Sheet>;
}
export function PickRoute({ now, onPick, onClose }: { now?: string; onPick: (id: string | undefined) => void; onClose: () => void }) {
  const all = useRoutes(true); return <Sheet of="" title="Follow a route" onClose={onClose}><SheetIs a="c" /><Stack><Rows><Row title="No route" detail="Go where you like" on={!now} onOpen={() => onPick(undefined)} /></Rows>
    <Ready of={all} what="Routes" empty={(d) => !d.items.length} none={<Empty title="No routes kept yet" action={<Button href="/fitness/routes/new">Plan a route</Button>}>Plan one, or bring one in, and follow it from here.</Empty>}>{({ items }) => <Stack gap={2}><Label>Your routes</Label><Rows>{items.map((r) => <Row key={r.id} title={r.title} detail={r.detail ?? 'A route'} on={now === r.id} onOpen={() => onPick(r.id)} />)}</Rows>{!online.value && <Text size={2} tone="mut">One you haven’t opened yet needs a connection the first time.</Text>}</Stack>}</Ready></Stack></Sheet>;
}
