// Astra's front page, at /astra: the one thing to do now, over its picture, then who's riding, what's coming and how far they've got.
// What's on this device comes from ./here.ts, so all but the riders and the events are here with no connection.
import type { ComponentChildren } from 'preact'; import { useEffect, useRef, useState } from 'preact/hooks'; import { signal } from '@preact/signals';
import type { AstraEvent } from '@inflite/contract'; import { journeyStages } from '@inflite/astra/rules/book.js';
import { Avatar, Banner, Beside, Button, Card, Door, Field, Figure, Figures, Grid, Label, Line, Menu, RouteLine, Row, Rows, Sheet, Stack, Steps, Text, Tile, Title, Waiting, canDraw, say } from '@inflite/ui';
import { call, confirmThen, load, me, newId, online, refresh, useRoute, type Read } from '../../data.ts'; import { go, roomy, type ScreenProps } from '../../router.ts';
import { inApp } from '../../parts/in-app.ts'; import { Me } from '../../parts/me.tsx'; import { Tip } from '../../parts/tip.tsx'; import { useNow } from '../../parts/now.ts'; import { Trouble, useDoing } from '../../parts/doing.tsx'; import { cap, count, dayAt, dayShort, distance, height, lengthName, timeAt } from '../../parts/words.ts';
import { GarageAsks } from './asks.tsx'; import { COURSES, courseOf } from './courses.ts'; import { stageOf, whenShort } from './event-words.ts'; import { files } from './files.ts'; import { filesHere, saveAsItIs, seenMoved, throwAway, useHere } from './here.ts'; import { ONLY_HERE, useWaiting, waitsSaid } from './waits.ts';

type Here = NonNullable<ReturnType<typeof useHere>>;
/** A road of someone's own, or one that's no longer Astra's, has no name here but the one it was kept with. */
export const nameOf = (route: string | null, kept?: string) => (route && courseOf(route)?.name) || kept || 'A route in Astra';
/** A race on laps of its own is on those, whatever road it says. */
export const whereOf = (e: AstraEvent) => courseOf(e.course, e.kind)?.name ?? nameOf(e.course);
export const rideOn = (o: Record<string, string | number | undefined>) => `/astra/ride?${new URLSearchParams(Object.entries(o).flatMap(([k, v]) => v === undefined ? [] : [[k, String(v)]]))}`;

/* ---- what this device can do ---- */
/** In the iPhone app it's the app that does it. */
const native = inApp() ? await load.quietly(() => import('../../native.ts')).catch(() => null) : null;
export const canPair = () => 'bluetooth' in navigator || !!native?.hello.value?.can.trainer;
/** An iPad says it's a Mac. */
const onApple = () => /iPhone|iPod/.test(navigator.userAgent) ? 'phone' : /iPad/.test(navigator.userAgent) || /Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1 ? 'iPad' : /Macintosh/.test(navigator.userAgent) ? 'Mac' : null;
function Unpaired() {
  // (on a phone or an iPad nothing's said: riding there with a trainer isn't what it's for, and using it as the second screen is in the list below)
  const on = onApple(); if (on === 'phone' || on === 'iPad') return null;
  return <Banner action={on ? <Button href="/astra/mac">Astra for Mac</Button> : undefined}>{on ? 'This browser can’t talk to trainers. Use Chrome, or Astra for Mac.' : 'This browser can’t talk to trainers. Use Chrome or Edge.'}</Banner>;
}

/* ---- the door ---- */
/** An event someone's in, from half an hour before it until it's over: the nearest, as one that began this morning may not have been ridden to its end. */
export const soonOf = (all: AstraEvent[] | undefined, now: number) => { const off = (e: AstraEvent) => Math.abs(Date.parse(e.starts) - now); return all?.filter((e) => e.entered !== null && (stageOf(e, now) === 'soon' || stageOf(e, now) === 'on')).sort((a, b) => off(a) - off(b))[0]; };
/** The routes they've taken, or said Not now to, by the ids they were sent with. */
export const passed = signal<string[]>([]);
/** Whichever of these is true first. Something of theirs that's half done comes before anything new. */
function Way_({ here, events }: { here: Here; events: AstraEvent[] | undefined }) {
  const { now, zone, today } = useNow(), sent = useRoute('astra.next', {}, { keep: false, every: 60e3 }), fit = useRoute('fitness.get', {}, { fresh: 60e3 }), doing = useDoing(), take = useRef<{ id: string; key: string } | null>(null), [asking, ask] = useState(false), [late, soon] = useState(false);
  // (what's on its way is waited for, but not for long: a button shouldn't change just as it's pressed)
  useEffect(() => { const t = setTimeout(() => soon(true), 900); return () => clearTimeout(t); }, []);
  const src = files?.coast, off = !!doing.busy, trouble = <Trouble of={doing.error} />, { paused, last } = here, draws = canDraw();
  if (paused) return <Stack gap={3}><Door src={src} title="You’ve a ride waiting" detail={`${[paused.name || nameOf(paused.route), lengthName(paused.secs / 60), distance(paused.metres)].join(', ')}${paused.others ? `. ${cap(count(paused.others, 'older one'))} ${paused.others === 1 ? 'waits' : 'wait'} after it.` : ''}`}
    actions={<>{draws && <Button kind="go" href="/astra/ride">Carry on</Button>}<Button kind={draws ? undefined : 'go'} disabled={off} onClick={() => void doing.run(saveAsItIs, 'save').then(async (r) => { if (r.ok) say(await waitsSaid()); })}>{doing.busy === 'save' ? 'Saving it' : 'Save it as it is'}</Button><Button kind="plain" disabled={off} onClick={() => ask(true)}>Throw it away</Button></>} />{!asking && trouble}
    {asking && <Sheet title="Throw it away?" onClose={() => ask(false)} footer={<><Button onClick={() => ask(false)}>Keep</Button><Button kind="bad" disabled={off} onClick={() => void doing.run(throwAway, 'throw').then((r) => { if (r.ok) ask(false); })}>{doing.busy === 'throw' ? 'Throwing it away' : 'Throw away'}</Button></>}><Text>This ride is only on this device. Throw it away?</Text>{trouble}</Sheet>}</Stack>;
  if (!draws) return <Door src={src} title="This device can’t draw Astra" detail="Its graphics are too old, or turned off in the browser. Everything else here still works." actions={<Button kind="go" href="/astra/phone">Use it as your second screen</Button>} />;
  if (here.fresh) return <First />;
  if (!late && online.value && [sent, fit].some((r) => r.waiting)) return <Door src={src} title="Astra" />;
  const next = online.value ? sent.data?.next : null, e = online.value ? soonOf(events, now) : undefined, s = fit.data?.today.day === today ? fit.data.today.session : null;
  // (asked for with the same key each time, so one whose answer was lost is still theirs)
  const ride = async (id: string) => { if (take.current?.id !== id) take.current = { id, key: newId('key') }; const r = await doing.run(() => call('astra.next.take', { params: { id }, key: take.current!.key })); if (!r.ok) return void sent.refresh(); passed.value = [...passed.peek(), id]; go(rideOn({ route: r.got.route, dir: r.got.dir })); };
  if (next && !passed.value.includes(next.id) && Date.parse(next.until) > now) return <Stack gap={3}><Door src={src} title="From your phone" detail={nameOf(next.route)} actions={<><Button kind="go" disabled={off} onClick={() => void ride(next.id)}>Ride it</Button><Button disabled={off} onClick={() => { passed.value = [...passed.peek(), next.id]; }}>Not now</Button></>} />{trouble}</Stack>;
  if (e) { const at = Date.parse(e.starts), day = dayShort(dayAt(zone, at), today); return <Door src={src} title={`${e.title} ${at > now ? 'starts' : 'started'} at ${timeAt(zone, at)}${day === 'today' ? '' : ` ${day}`}`} detail={`${count(e.riders, 'rider')}, ${whereOf(e)}`} actions={<><Button kind="go" href={rideOn({ event: e.id })}>{at > now ? 'Get ready' : 'Ride it'}</Button>{at <= now && <Button href="/astra/ride">Just ride</Button>}</>} />; }
  // (one to do indoors ends in -in, as core has it)
  if (s?.sport === 'ride' && s.state === 'planned' && /-in$/.test(s.workout.id)) return <Door src={src} title={`Today: ${s.workout.name}`} detail={lengthName(s.is.minutes)} actions={<><Button kind="go" href={rideOn({ session: s.id })}>Ride it</Button><Button href="/astra/ride">Just ride</Button></>} />;
  return <><Door src={src} title="Ready to ride" detail={last ? nameOf(last.route, last.name) : undefined} actions={last ? <><Button kind="go" href="/astra/ride?quick=yes">Ride</Button><Button href="/astra/ride">Choose a route</Button></> : <Button kind="go" href="/astra/ride">Ride</Button>} />{trouble}</>;
}

/** What they're asked before a first ride. A number InFlite knows is there already, and only what's changed is kept. */
function First() {
  const { today } = useNow(), fit = useRoute('fitness.get', {}, { fresh: 60e3 }), known = fit.data?.numbers, doing = useDoing(), [typed, type] = useState<{ weight?: string; height?: string }>({}), [bad, wrong] = useState<{ weight?: string; height?: string }>({}), [tried, tryIt] = useState(false), pairs = canPair();
  const shown = { weight: typed.weight ?? String(known?.weight?.value ?? ''), height: typed.height ?? String(known?.height?.value ?? '') };
  const ride = async (to: string) => {
    if (tried) return go(to); const n = { weight: Number(shown.weight.replace(',', '.')), height: Number(shown.height.replace(',', '.')) }, off = { weight: shown.weight.trim() && !(n.weight >= 25 && n.weight <= 250) ? 'This is in kilos, from 25 to 250.' : undefined, height: shown.height.trim() && !(n.height >= 100 && n.height <= 235) ? 'This is in centimetres, from 100 to 235.' : undefined };
    wrong(off); if (off.weight || off.height) return; const all = (['weight', 'height'] as const).filter((k) => shown[k].trim() && n[k] !== known?.[k]?.value);
    if (!all.length) return go(to);
    const r = await doing.run(async () => { for (const what of all) await confirmThen(() => call('fitness.number.set', { params: { what, day: today }, body: { value: n[what] } })); void refresh((x) => x === 'fitness.get' || x === 'fitness.numbers'); }); if (r.ok) go(to); else tryIt(true);
  };
  const field = (k: 'weight' | 'height', label: string) => <Field label={label} inputMode="decimal" autoComplete="off" value={shown[k]} error={bad[k]} onInput={(v) => { type({ ...typed, [k]: v }); wrong({ ...bad, [k]: undefined }); tryIt(false); }} />;
  return <Stack gap={5}><Door src={files?.coast} title="Ride somewhere else today" detail="Astra is a world to ride through on your indoor trainer. It feels the hills, runs your workouts, and saves each ride to Fitness." />
    <Stack gap={4}><Steps>{['Your trainer. Turn it on, and have it near.', 'Your weight and height. They set how fast you climb. Only you see them.', 'Ride.']}</Steps><Grid min="small">{field('weight', 'Weight, kg')}{field('height', 'Height, cm')}</Grid><Trouble of={doing.error} />
      <Line gap={3}>{pairs && <Button kind="go" disabled={!!doing.busy} onClick={() => void ride('/astra/ride')}>{doing.busy ? 'Keeping them' : tried ? 'Ride without them' : 'Ride'}</Button>}<Button kind={pairs ? undefined : 'go'} disabled={!!doing.busy} onClick={() => void ride('/astra/ride?look=yes')}>Look round first</Button></Line>
      <Text size={2} tone="mut">{pairs ? 'No trainer? Look round first. It rides by itself, and saves nothing.' : 'It rides by itself, and saves nothing.'}</Text></Stack></Stack>;
}

/* ---- the rest of it ---- */
/** A part that didn't come. The others are here all the same. */
const Missed = ({ of, what }: { of: Read<unknown>; what: string }) => <Row wrap title={`Couldn’t get ${what}`} end={<Button onClick={() => { void of.refresh(); }}>Try again</Button>} />;
const Part = ({ title, end, children }: { title: string; end?: ComponentChildren; children: ComponentChildren }) => <section aria-label={title}><Label end={end}>{title}</Label>{children}</section>;

function Riding({ of }: { of: ReturnType<typeof useRiding> }) {
  // (`cannot`: there's no road to be on together yet, so there's nothing to try again)
  const mine = me.value?.account; if (!of.data) return of.waiting ? <Part title="Riding now"><Waiting lines={1} /></Part> : of.error && of.error.code !== 'cannot' ? <Part title="Riding now"><Rows><Missed of={of} what="who’s riding" /></Rows></Part> : null; const all = of.data.riders.filter((r) => r.account !== mine);
  return <>{of.data.mine && <Banner action={<Button href="/astra/phone">Steer from here</Button>}>You’re riding on another screen.</Banner>}{all.length > 0 && <Part title="Riding now"><Rows>{all.map((r) => <Row key={r.account} wrap lead={<Avatar id={r.account} name={r.name} />} title={r.name} detail={r.place} end={canDraw() && <>{r.watch && <Button href={rideOn({ watch: r.account })} label={`Watch ${r.name}`}>Watch</Button>}<Button href={rideOn({ join: r.account })} label={`Join ${r.name}`}>Join</Button></>} />)}</Rows></Part>}</>;
}
export const useRiding = () => useRoute('astra.riding', {}, { keep: false, every: 30e3 });

/** Good ones to begin with, for someone who hasn't chosen any. */
export const STARTERS = ['riviera', 'coastlands', 'lake'];
function Favourites({ of }: { of: Here['favourites'] }) {
  const mine = of.slice(0, 7), all = mine.length ? mine : STARTERS.map((route) => ({ route, dir: 1, name: '' })), any = `${COURSES.length} of Astra’s, and any road you bring.`;
  return <Part title={mine.length ? 'Favourites' : 'Routes to begin with'}><Grid min="small"><Card title="Every route" href="/astra/ride">{any}</Card>{all.map((f) => {
    const c = courseOf(f.route), name = nameOf(f.route, f.name), back = f.dir === -1; return <Card key={`${f.route}${f.dir}`} title={back ? `${name}, the other way` : name} href={rideOn({ route: f.route, dir: f.dir })}>{c && <><RouteLine {...c.line} label={`The shape of ${name}`} />{`${distance(c.metres)}, ${height(c.climb)} up`}</>}</Card>; })}</Grid></Part>;
}

function Coming({ of }: { of: Read<{ events: AstraEvent[] }> }) {
  const { now, zone } = useNow(), all = of.data?.events.filter((e) => stageOf(e, now) !== 'over').slice(0, 3);
  return <Part title="Coming up" end={<Button kind="plain" href="/astra/events">All events</Button>}><Rows>{!all && of.waiting ? <Waiting lines={2} /> : of.error && !all?.length ? <Missed of={of} what="your events" /> : all?.length ? all.map((e) => <Row key={e.id} wrap lead={<Tile glyph={e.kind === 'group' ? 'people' : 'flag'} />} title={e.title} detail={`${whereOf(e)}, ${count(e.riders, 'rider')}`} end={whenShort(e, now, zone)} href={`/astra/event/${e.id}`} />) : <Row wrap title="Nothing arranged" detail="Ride together, or race, at a time you choose." end={<Button href="/astra/events?new=yes">Arrange a ride</Button>} />}</Rows>{all?.length ? of.error && <Missed of={of} what="your latest events" /> : null}</Part>;
}

export const TOURS = { grand: 'Grand Crossing', skyline: 'High passes' } as const;
function Year({ book }: { book: Here['book'] }) {
  const { today } = useNow(), y = book.years?.[today.slice(0, 4)], on = (Object.keys(TOURS) as (keyof typeof TOURS)[]).flatMap((id) => { const j = book.journeys?.[id], n = j && !j.done ? journeyStages[id].indexOf(j.route ?? '') : -1; return n < 0 ? [] : [{ id, n: n + 1, of: journeyStages[id].length }]; });
  return !y?.rides && !on.length ? null : <Part title="Your year in Astra"><Stack gap={3}>{!!y?.rides && <Figures><Figure value={distance(y.metres)}>distance</Figure><Figure value={height(y.ascent)}>climbed</Figure><Figure value={y.rides.toLocaleString('en-GB')}>{y.rides === 1 ? 'ride' : 'rides'}</Figure></Figures>}
    {on.length > 0 && <Rows>{on.map((t) => <Row key={t.id} wrap lead={<Tile glyph="flag" />} title={`Stage ${t.n} of ${t.of}`} detail={TOURS[t.id]} end={canDraw() && <Button href={rideOn({ tour: t.id })} label={`Carry on the tour, ${TOURS[t.id]}`}>Carry on the tour</Button>} />)}</Rows>}</Stack></Part>;
}

/** Fitness has them all, so these are only the last few from here, after any that Fitness hasn't had yet. */
function Rides({ of }: { of: Here | null }) {
  const { today, zone } = useNow(), waiting = useWaiting(of?.paused), away = (useRoute('fitness.get', {}, { fresh: 60e3 }).data?.home ?? 'here') !== 'here', ids = new Set(waiting.map((s) => s.item)), all = useRoute('fitness.activities', { query: { sport: 'ride', limit: 40 } }, { fresh: 60e3 }).data?.activities.filter((a) => a.from.includes('Astra') && !ids.has(a.id)).slice(0, 3) ?? []; if (!all.length && !waiting.length) return null;
  return <Part title="Your last rides" end={<Button kind="plain" href="/fitness/activities">All in Fitness</Button>}><Rows>{waiting.map((s) => <Row key={s.id} wrap lead={<Tile glyph="bike" />} title={s.name} detail={`${cap(dayShort(dayAt(zone, s.start), today))}, ${lengthName(s.minutes)}. ${away ? ONLY_HERE : s.say ?? (online.value ? 'On its way to Fitness' : 'On this device until you’re connected')}`} />)}{all.map((a) => <Row key={a.id} wrap lead={<Tile glyph="bike" />} title={a.title} detail={[cap(dayShort(a.day, today)), lengthName(a.minutes), ...(a.distance ? [distance(a.distance)] : [])].join(', ')} href={`/fitness/activities/${a.id}`} />)}</Rows></Part>;
}
const Ways = () => <Part title="More of Astra"><Rows><Row lead={<Tile glyph="bike" />} title="Garage" detail="Your bike, your kit and how you sit" href="/astra/garage" /><Row lead={<Tile glyph="clock" />} title="Times" detail="Your best, and your friends’" href="/astra/times" /><Row lead={<Tile glyph="gauge" />} title="Use this as your second screen" detail="Steer, and see your numbers, while you ride on another" href="/astra/phone" /><Row lead={<Tile glyph="astra" />} title="Astra for Mac" detail="Trainers with no Chrome, a fan, and several displays" href="/astra/mac" /></Rows></Part>;

export default function Home(_: ScreenProps) {
  const here = useHere(), home = useRoute('astra.home', {}, { fresh: 60e3 }), riding = useRiding(), [ready, know] = useState<boolean | null>(null), [moved, tell] = useState<string | null>(null), off = !online.value, { now: at } = useNow();
  useEffect(() => { let on = true; void filesHere().then((x) => { if (on) know(x); }, () => {}); return () => { on = false; }; }, [off]);
  // (said once on each device, and it stays for as long as they're looking at this)
  useEffect(() => { if (here?.moved && !moved) { tell(here.moved); void seenMoved().catch(() => {}); } }, [here?.moved]);
  const head = <Title title="Astra" end={<><Menu label="More in Astra" items={[{ label: 'Garage', glyph: 'bike', href: '/astra/garage' }, { label: 'Trainer and sensors', glyph: 'gauge', href: '/astra/ride?area=Devices' }, { label: 'Display and sound', glyph: 'gear', href: '/astra/ride?area=Display' }]} /><Me /></>} />;
  const asks = here?.asks && <GarageAsks />, never = off && ready === false && !here?.paused, door = <Stack gap={3}>{here && !never && canDraw() && !canPair() && <Unpaired />}{!here ? <Door src={files?.coast} title="Astra" /> : never ? <Door src={files?.coast} title="Astra isn’t on this device yet" detail="Open it once with a connection, and it’ll work without one after that." /> : <Way_ here={here} events={home.data?.events} />}{moved && <Text tone="mut" live>{moved}</Text>}{off && !never && <Text tone="mut">Riding on your own. Friends and events need a connection.</Text>}
    <Tip of="astra" quiet={!here || !!here.paused || !!asks || !!moved || off || !canDraw() || !canPair() || !!home.error || !!riding.data?.mine || !!soonOf(home.data?.events, at)}>Riding on a computer? Open Astra on your phone too. It steers for you, and shows your numbers.</Tip></Stack>;
  const now = !off && <Riding of={riding} />, coming = !off && <Coming of={home} />, liked = here && <Favourites of={here.favourites} />, year = here && <Year book={here.book} />;
  return <Stack gap={5}>{head}{asks}{roomy.value ? <Beside side={<Stack gap={6}>{now}{coming}{year}<Rides of={here} /></Stack>}><Stack gap={6}>{door}{liked}<Ways /></Stack></Beside> : <Stack gap={6}>{door}{now}{liked}{coming}{year}<Rides of={here} /><Ways /></Stack>}</Stack>;
}
