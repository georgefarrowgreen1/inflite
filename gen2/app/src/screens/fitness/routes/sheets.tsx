// What can be done with a route, each in a sheet: planning a ride with it, turning it round, changing it, and what it's called.
import { useState } from 'preact/hooks';
import { Button, Field, Sheet, Stack, Text, say } from '@inflite/ui';
import { minutesOf } from '@inflite/fit/route/climb.ts'; import type { RouteWay } from '@inflite/fit/route/route.ts';
import { did, failed, items, online } from '../../../data.ts'; import { useNow } from '../../../parts/now.ts'; import { NeedsConnection } from '../../../parts/state.tsx'; import { addDays, dayAt, dayShort, distance, instantOn, lengthName, timeAt } from '../../../parts/words.ts'; import { go } from '../../../router.ts';
import { badStart } from '../week.ts';
import { rideWith, turned, type RouteItem } from './keeping.ts'; import { usePace } from './shown.tsx';
import { SheetIs } from '../../../parts/sheet-is.tsx';

type Of = { item: RouteItem; onClose: () => void };
export const plannerOf = (id: string, back = false) => `/fitness/routes/new?change=${encodeURIComponent(id)}${back ? '&way=back' : ''}`;

/** A day and a time for a ride that goes this way. `starts`: one that's been chosen already, by its weather. */
export function PlanRide({ item, way, starts, onClose }: Of & { way: RouteWay; starts?: string }) {
  const { zone, now, today } = useNow(), pace = usePace(), [name, call] = useState(item.title), [day, setDay] = useState(starts ? dayAt(zone, starts) : addDays(today, 1)), [time, setTime] = useState(starts ? timeAt(zone, starts) : '09:00'), [tried, tries] = useState(false), [error, fail] = useState(''), bad = !/^\d{4}-\d\d-\d\d$/.test(day) ? 'Choose a day.' : badStart(day, time, zone, now), minutes = minutesOf(way.distance, way.climb, way.by, pace);
  const plan = () => { if (bad) { tries(true); return; } try { const x = rideWith(item, way, instantOn(zone, day, time), name, pace), on = dayShort(day, today); did(`“${x.title}” is planned for ${on} at ${time}`, items.make(x)); onClose(); } catch (e) { fail(failed(e).message); } };
  return <Sheet title="Plan a ride with it" onClose={onClose} footer={<Button kind="go" onClick={plan}>Plan it</Button>}><SheetIs a="w" /><Stack>
    <Field label="Call it" value={name} onInput={call} maxLength={200} /><Field label="Day" type="date" value={day} onInput={setDay} error={tried && bad === 'Choose a day.' ? bad : undefined} /><Field label="Start" type="time" value={time} onInput={setTime} error={tried && bad && bad !== 'Choose a day.' ? bad : undefined} />
    <Text size={2} tone="mut">{`${distance(way.distance)}, ${pace?.road || pace?.offroad ? 'which is about' : 'roughly'} ${lengthName(minutes)}${pace?.road || pace?.offroad ? ' at your usual pace' : ''}${bad ? '' : `, so back by ${timeAt(zone, Date.parse(instantOn(zone, day, time)) + minutes * 6e4)}`}.`}</Text>{error && <Text tone="bad" live>{error}</Text>}</Stack></Sheet>;
}
/** Ridden from its end to its start: as it is, turned round, or found again through the same places. */
export function OtherWay({ item, way, onClose }: Of & { way: RouteWay }) {
  const turn = () => { try { did(`“${item.title}” goes the other way round now`, items.change(item.id, { data: turned(item)! })); } catch (e) { say(failed(e).message); } onClose(); };
  return <Sheet title="Ride it the other way" onClose={onClose} footer={<><Button disabled={!online.value} onClick={() => { onClose(); go(plannerOf(item.id, true)); }}>Find it again</Button><Button kind="go" onClick={turn}>Turn it round</Button></>}><SheetIs a="c" /><Stack>
    <Text>Some roads may be one-way. Check it before you go.</Text><Text>{way.turns ? 'Its turns are for the way it goes now, so it will be a line to follow with no turns.' : 'It keeps the same line, from its end to its start.'}</Text>
    <Text>{`Find it again plans it afresh ${way.through?.length ? 'through the same places' : 'along the same way'} in the other order, on roads that can be ridden that way.`}</Text><NeedsConnection>Finding it again needs a connection.</NeedsConnection></Stack></Sheet>;
}
/** Said before one with no places of its own is planned again. */
export const ChangeIt = ({ item, onClose }: Of) => <Sheet title="Change this route?" onClose={onClose} footer={<><Button onClick={onClose}>Leave it</Button><Button kind="go" onClick={() => { onClose(); go(plannerOf(item.id)); }}>Change it</Button></>}><SheetIs a="q" /><Text>{`${item.data.made === 'ridden' ? 'This came from a ride you’ve done.' : item.data.made === 'file' ? 'This came from a file.' : 'The places it was planned through weren’t kept.'} Changing it plans it again, so it may take other roads.`}</Text></Sheet>;
export function Rename({ item, onClose }: Of) {
  const [name, set] = useState(item.title), [error, fail] = useState(''), save = () => { const title = name.trim(); if (!title) { fail('Give it a name.'); return; } try { if (title !== item.title) did(`It’s called “${title}” now`, items.change(item.id, { title })); onClose(); } catch (e) { fail(failed(e).message); } };
  return <Sheet title="Rename the route" onClose={onClose} footer={<Button kind="go" onClick={save}>Save</Button>}><SheetIs a="f" /><Field label="What’s it called?" value={name} onInput={(v) => { set(v); fail(''); }} error={error || undefined} maxLength={200} autoFocus onEnter={save} /></Sheet>;
}
