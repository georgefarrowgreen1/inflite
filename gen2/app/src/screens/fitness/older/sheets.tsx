// Fitness's sheets: one session or activity whole, moving a session, and planning or looking at a route.
import { useEffect, useRef, useState } from 'preact/hooks';
import { Button, Chart, Choice, Facts, Field, Figure, Figures, Label, Progress, ReadChart, RouteLine, Select, Sheet, Stack, Text, say } from '@inflite/ui';
import type { AnswerOf, Item } from '@inflite/contract';
import { call, did, failed, items, me, online, refresh, useItem, useRoute, type CallFailed } from '../../../data.ts';
import { putBack } from '../../../parts/acts.tsx'; import { useNow } from '../../../parts/now.ts'; import { PlacePick, type Found } from '../../../parts/pick.tsx'; import { removedSaid } from '../../../parts/removed.ts'; import { Gone, NeedsConnection } from '../../../parts/state.tsx'; import { Kept, LookOnly, useWhyNot } from '../../../parts/where.tsx'; import { Because } from '../../../parts/why.tsx';
import { addDays, cap, dayAt, dayShort, distance, height, instantOn, lengthName, longWay, whenName } from '../../../parts/words.ts';
import { badStart, besideOf, betterTime, daysFor, firstSlot, load, MEASURES, outThen, paceOf, sportName, takenIn, toFive, type Session } from '../week.ts';
import { minutesOf } from '@inflite/fit/route/climb.ts'; import { decode, evenly, type Line } from '@inflite/fit/route/line.ts'; import { routeOf } from '@inflite/fit/route/route.ts';
import { drawn, lineSaid, longest, metresFrom } from '../route.ts';

export type Open = { is: 'activity' | 'move' | 'route'; id: string } | { is: 'plan'; for?: string };
type Planned = AnswerOf<'routes.plan'>;

/* ---- one session or activity ---- */
export function ActivitySheet({ id, open, onClose }: { id: string; open: (o: Open) => void; onClose: () => void }) {
  const { item } = useItem(id), { zone, today } = useNow(), fixed = useWhyNot(item), day = item?.starts ? dayAt(zone, item.starts) : today, lately = useRoute('items.list', { query: { type: 'activity', from: `${addDays(day, -120)}T00:00:00.000Z`, to: `${addDays(day, 1)}T00:00:00.000Z`, limit: 100 } });
  if (item === null) return <Sheet title="Not here" onClose={onClose}><Gone what="This activity" href="/fitness" back="Your week" /></Sheet>; if (!item || item.type !== 'activity') return <Sheet title="Opening" onClose={onClose}><Progress label="Finding it" /></Sheet>;
  const d = item.data, pace = paceOf(item), todo = d.planned && !d.done, beside = todo ? null : besideOf(item, (lately.data?.items ?? []).filter((i): i is Session => i.type === 'activity'), zone, today), m = beside && MEASURES.find((x) => x.value === beside.by)!;
  const facts: [string, string][] = [['When', cap(whenName(item, zone, today)) || 'No time yet'], ['Sport', `${sportName(d.sport)}${d.indoor ? ', indoors' : ''}`], ...([pace && [`Average ${pace[0].toLowerCase()}`, pace[1]], d.effort && ['Effort', d.effort], d.load !== undefined && ['Load', load(d.load)], d.power && ['Average power', `${Math.round(d.power)} W`], d.heart && ['Average heart rate', `${Math.round(d.heart)} a minute`]].filter(Boolean) as [string, string][])];
  const whole = item.source === 'gen1-fitness' && item.ref && !todo && !/[:~]/.test(item.ref) ? `/fitness/act/${encodeURIComponent(item.ref)}` : null, tick = () => { try { did(`“${item.title}” is done`, items.change(item.id, { data: { done: true } })); } catch (e) { say(failed(e).message); } onClose(); };
  return <Sheet title={item.title} onClose={onClose} footer={todo && !fixed ? <>{item.source === 'inflite' && day <= today && <Button onClick={tick}>Done</Button>}<Button kind="go" onClick={() => open({ is: 'move', id })}>Move</Button></> : undefined}><Stack>
    {(d.minutes || d.distance) && <Figures>{d.minutes && <Figure value={lengthName(d.minutes)}>time</Figure>}{d.distance && <Figure value={distance(d.distance)}>distance</Figure>}{d.climb ? <Figure value={height(d.climb)}>climbing</Figure> : null}</Figures>}<Because item={item} onUndone={onClose} /><Facts items={facts} />{d.notes && <div><Label>{todo ? 'What it’s for' : 'Notes'}</Label><Text>{d.notes}</Text></div>}
    {beside && m && <div><Label>{beside.summary}</Label><ReadChart kind="bar" short zero first={beside.points.length - 1} label={`${m.label} of each`} points={beside.points} summary={beside.summary} format={m.axis} /></div>}
    {d.route && <RoutePart id={d.route} />}{todo && !fixed && ['ride'].includes(d.sport) && <Button glyph="route" wide onClick={() => open({ is: 'plan', for: id })}>{d.route ? 'Plan another route for it' : 'Plan a route for it'}</Button>}
    {whole && <Button wide glyph="fitness" href={whole}>See all of it, second by second</Button>}{d.outside && /^https:\/\//.test(d.outside) && <Button wide glyph="link" href={d.outside}>{`Open it at ${new URL(d.outside).hostname.replace(/^www\./, '')}`}</Button>}
    <LookOnly item={item} /><Kept item={item} /><Button kind="plain" href={`/item/${encodeURIComponent(item.id)}`}>Its history and what it’s linked to</Button></Stack></Sheet>;
}

/* ---- moving one ---- */
export function MoveSession({ id, onClose }: { id: string; onClose: () => void }) {
  // (from this device's own records: the days it can go to run on past the week on the screen)
  const { item } = useItem(id), { zone } = useNow(), [taken, set] = useState<string[] | null>(null); useEffect(() => { let here = true; void items.all((i) => i.type === 'activity').then((all) => { if (here) set(takenIn(all, id, zone)); }, () => { if (here) set([]); }); return () => { here = false; }; }, [id, zone]);
  return item?.type === 'activity' && taken ? <Mover item={item} taken={taken} onClose={onClose} /> : <Sheet title="Move it" onClose={onClose}>{item === null ? <Gone what="This session" href="/fitness" back="Your week" /> : <Progress label="Finding it" />}</Sheet>;
}
function Mover({ item, taken, onClose }: { item: Session; taken: string[]; onClose: () => void }) {
  const { zone, now, today } = useNow(), days = daysFor(item, today, taken), first = useRef(firstSlot(item, days, zone, now)).current, [day, setDay] = useState(first.day), [typed, setTime] = useState(first.time), time = item.source === 'gen1-fitness' ? toFive(typed) : typed, [tried, setTried] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const minutes = item.data.minutes ?? 60, bad = badStart(day, time, zone, now), starts = bad ? '' : instantOn(zone, day, time), away = me.value?.home, inside = item.data.indoor || item.data.sport === 'strength' || item.data.sport === 'swim', sky = useRoute('weather.get', away && !inside ? { query: { day } } : null, { hold: false }), hours = sky.data?.hours ?? [], then = starts ? outThen(hours, Date.parse(starts), minutes) : null, better = starts ? betterTime(hours, day, time, minutes, zone, now) : null;
  const same = !!item.starts && Date.parse(item.starts) === Date.parse(starts || '0');
  const move = async () => {
    if (busy) return; if (bad) { setTried(true); return; } setBusy(true); setError(''); const name = `“${item.title}” is on ${dayShort(day, today) === 'today' || dayShort(day, today) === 'tomorrow' ? dayShort(day, today) : cap(dayShort(day, today))} at ${time}`.replace('is on today', 'is today').replace('is on tomorrow', 'is tomorrow');
    try {
      if (!online.value) did(name, items.change(item.id, { starts, ends: new Date(Date.parse(starts) + (item.starts && item.ends ? Date.parse(item.ends) - Date.parse(item.starts) : minutes * 6e4)).toISOString() }));
      else { const { journal } = await call('fitness.move', { params: { id: item.id }, body: { starts } }); refresh((_, service) => service === 'core'); say(name, () => { void putBack(journal); }); } onClose();
    } catch (e) { setError(failed(e).message); setBusy(false); }
  };
  return <Sheet title={`Move “${item.title}”`} onClose={onClose} footer={<Button kind="go" disabled={busy || same} onClick={() => { void move(); }}>{busy ? 'Moving it' : same ? 'It’s here now' : 'Move it'}</Button>}><Stack>
    {!days.length ? <Text>Every day in the next week already has a session. Move one of those first.</Text> : <><Select label="Day" value={day} onChange={setDay} options={days} hint={item.source === 'gen1-fitness' ? 'Your plan is made a week at a time, with one session to a day.' : undefined} /><Field label="Start" type="time" value={typed} onInput={setTime} error={tried ? bad ?? undefined : undefined} /></>}
    {!inside && !away && <Text size={2} tone="mut">Say where home is in Settings, and you’ll see the weather for each time here.</Text>}
    {then && <div role="status"><Text strong tone={then.wet ? 'bad' : undefined}>{then.say}</Text><Text size={2} tone="mut">{`${lengthName(minutes)} from ${time}, near ${away!.label}.`}</Text></div>}
    {away && !inside && !then && !sky.waiting && starts && <Text size={2} tone="mut">{sky.error && !sky.data ? 'The forecast can’t be read just now.' : 'The forecast doesn’t reach that far yet.'}</Text>}
    {better && <Button wide glyph="weather" onClick={() => setTime(better.time)}>{`${better.time} looks better: ${better.say.charAt(0).toLowerCase()}${better.say.slice(1)}`}</Button>}
    {error && <Text tone="bad" live>{error}</Text>}</Stack></Sheet>;
}

/* ---- routes ---- */
const CREDIT = '© OpenStreetMap contributors. Routes by BRouter.';
/** The line, its length and climb, and the ground under it. */
export function RouteDrawn({ line, metres, climb, minutes, heights, credit = CREDIT }: { line: Line; metres: number; climb: number; minutes?: number; heights?: number[]; credit?: string }) {
  const box = drawn(line), top = heights?.length ? Math.max(...heights) : 0; return <Stack gap={3}>{box && <RouteLine d={box.d} w={box.w} h={box.h} from={box.from} to={box.to} label={lineSaid(line, metres, climb)} />}
    <Figures><Figure value={distance(metres)}>distance</Figure><Figure value={height(climb)}>climbing</Figure><Figure value={lengthName(minutes ?? minutesOf(metres, climb))}>roughly</Figure></Figures>
    {heights && heights.length > 2 && top - Math.min(...heights) >= 5 && <Chart points={heights} height={72} format={height} labels={['Start', distance(metres / 2), distance(metres)]} summary={`Between ${height(Math.min(...heights))} and ${height(top)} above the sea`} />}
    {box && <Text size={1} tone="mut">{credit}</Text>}</Stack>;
}
function RoutePart({ id }: { id: string }) { const { item } = useItem(id); return item?.type === 'document' && !item.sealed ? <div><Label>{item.title}</Label><Kept1 item={item} /></div> : null; }
function Kept1({ item }: { item: Item }) {
  if (item.type !== 'document') return null; const d = item.data, line = d.line ? decode(d.line) : [];
  return line.length > 1 ? <RouteDrawn line={line} metres={d.distance ?? 0} climb={d.climb ?? 0} heights={d.heights} /> : <Stack gap={3}><Facts items={[['Distance', d.distance === undefined ? 'Not known' : distance(d.distance)], ['Climb', d.climb === undefined ? 'Not known' : height(d.climb)]]} /><Text size={2} tone="mut">Only how long it is was kept, not where it goes, so there’s no line to draw.</Text></Stack>;
}
export function RouteSheet({ id, onClose }: { id: string; onClose: () => void }) {
  const { item } = useItem(id), fixed = useWhyNot(item), [sure, set] = useState(false), remove = () => { try { did(removedSaid(`“${item!.title}”`), items.remove(id)); } catch (e) { say(failed(e).message); } onClose(); };
  if (item === null) return <Sheet title="Not here" onClose={onClose}><Gone what="This route" href="/fitness" back="Your week" /></Sheet>; if (!item) return <Sheet title="Opening" onClose={onClose}><Progress label="Finding it" /></Sheet>;
  return <Sheet title={item.title} onClose={onClose} footer={fixed ? undefined : sure ? <><Button onClick={() => set(false)}>Keep it</Button><Button kind="bad" onClick={remove}>Remove it</Button></> : <Button glyph="bin" onClick={() => set(true)}>Remove</Button>}><Stack>{sure ? <Text>{`“${item.title}” will be taken out of your routes. You can undo it afterwards.`}</Text> : <><Kept1 item={item} /><LookOnly item={item} /><Kept item={item} /><Button kind="plain" href={`/item/${encodeURIComponent(item.id)}`}>Its history and what it’s linked to</Button></>}</Stack></Sheet>;
}

type By = 'road' | 'quiet' | 'gravel';
export function PlanSheet({ session, onClose }: { session?: string; onClose: () => void }) {
  const { item } = useItem(session ?? null), ride = item?.type === 'activity' ? item : null, home = me.value?.home, [from, setFrom] = useState<Found | null>(home ? { label: home.label, lat: home.lat, lon: home.lon } : null), [moving, setMoving] = useState(!home), [shape, setShape] = useState<'loop' | 'there'>('loop'), [to, setTo] = useState<Found | null>(null), [back, setBack] = useState(true), [km, setKm] = useState(''), [by, setBy] = useState<By>('road'), [plan, setPlan] = useState<Planned | null>(null), [name, setName] = useState(''), [busy, setBusy] = useState(false), [error, setError] = useState(''), [tried, setTried] = useState(false), stop = useRef<AbortController | null>(null), result = useRef<HTMLDivElement>(null);
  // (as long as the session it's for, until someone says otherwise)
  const guess = ride ? ride.data.distance ?? (ride.data.minutes ? ride.data.minutes * 400 : 0) : 30_000, typed = km || (guess ? String(Math.max(1, Math.round(guess / longWay().metres))) : ''), long = metresFrom(typed);
  useEffect(() => () => stop.current?.abort(), []); const change = <T,>(set: (v: T) => void) => (v: T) => { set(v); setPlan(null); setError(''); };
  const wrong = { from: from ? undefined : 'Choose where it starts.', to: shape === 'there' && !to ? 'Choose where it goes.' : undefined, km: shape === 'loop' && !long ? `A number from 1 to ${longest()}.` : undefined };
  const go = async () => {
    if (busy) return; if (wrong.from || wrong.to || wrong.km) { setTried(true); if (wrong.from) setMoving(true); return; } setBusy(true); setError(''); setPlan(null); stop.current = new AbortController(); const a = { lat: from!.lat, lon: from!.lon };
    try { const r = await call('routes.plan', { body: { points: shape === 'loop' ? [a] : [a, { lat: to!.lat, lon: to!.lon }, ...(back ? [a] : [])], by, ...(shape === 'loop' ? { loop: long! } : {}) }, signal: stop.current.signal }); setPlan(r); setName(shape === 'loop' ? `Loop from ${from!.label}, ${distance(r.distance)}` : `${from!.label} to ${to!.label}${back ? ' and back' : ''}`); requestAnimationFrame(() => result.current?.scrollIntoView({ block: 'nearest' })); }
    catch (e) { if (!stop.current?.signal.aborted) setError((failed(e) as CallFailed).message); } finally { setBusy(false); }
  };
  const keep = () => {
    if (!plan) return; const title = name.trim() || 'Route';
    try { const c = items.make(routeOf({ title, line: plan.line as Line, heights: plan.heights, distance: plan.distance, climb: plan.climb, by, made: 'planned' }));
      if (ride) { const u = items.change(ride.id, { data: { route: c.id }, links: [...new Set([...ride.links, c.id])] }); say(`“${title}” is kept, for “${ride.title}”`, () => { void items.undo(u).then(() => items.undo(c)); }); } else did(`“${title}” is kept in your routes`, c); onClose(); } catch (e) { setError(failed(e).message); }
  };
  return <Sheet title={ride ? `A route for “${ride.title}”` : 'Plan a route'} onClose={onClose} footer={plan ? <><Button disabled={busy} onClick={() => setPlan(null)}>Change it</Button><Button kind="go" onClick={keep}>{ride ? 'Use it' : 'Keep it'}</Button></> : <Button kind="go" disabled={busy || !online.value} onClick={() => { void go(); }}>{busy ? 'Working it out' : 'Plan it'}</Button>}><Stack>
    {plan ? <div ref={result}><Stack><RouteDrawn line={plan.line as Line} metres={plan.distance} climb={plan.climb} minutes={plan.minutes} heights={evenly(plan.line as Line, plan.heights)} credit={plan.credit} /><Field label="Call it" value={name} onInput={setName} maxLength={200} /></Stack></div> : <>
      {moving ? <PlacePick label="Start from" chosen={from?.label} onPick={(p) => { change(setFrom)(p); setMoving(false); }} error={tried ? wrong.from : undefined} /> : <Text>{`Starting from ${from?.label}. `}<Button kind="plain" onClick={() => setMoving(true)}>Start somewhere else</Button></Text>}
      <Choice label="What sort" value={shape} onChange={change(setShape)} options={[{ value: 'loop', label: 'A loop' }, { value: 'there', label: 'To a place' }]} />
      {shape === 'loop' ? <Field label={`How far, in ${longWay().many}`} value={typed} onInput={change(setKm)} inputMode="decimal" error={tried ? wrong.km : undefined} hint={ride?.data.minutes && !ride.data.distance && !km ? `About what ${lengthName(ride.data.minutes)} comes to.` : undefined} /> : <><PlacePick label="Go to" chosen={to?.label} onPick={change(setTo)} error={tried ? wrong.to : undefined} /><Choice label="One way or both" value={back ? 'both' : 'one'} onChange={(v) => change(setBack)(v === 'both')} options={[{ value: 'both', label: 'There and back' }, { value: 'one', label: 'One way' }]} /></>}
      <Choice label="What roads" value={by} onChange={change(setBy)} options={[{ value: 'road', label: 'Road' }, { value: 'quiet', label: 'Quiet' }, { value: 'gravel', label: 'Gravel' }]} /></>}
    <NeedsConnection>Planning a route needs a connection.</NeedsConnection>{busy && <Progress label="Working out a route. A long one can take a minute." />}{error && <Text tone="bad" live>{error}</Text>}</Stack></Sheet>;
}
