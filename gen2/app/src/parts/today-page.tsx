// Today: the one thing that matters now, over the lake as it is out there; then what's next, what there is to do, and the days to come. Only for today, and only a
// person's own. Any other day, and a space's calendar, is a timeline (./days.tsx). What goes where, and what's said, is worked out in ./today.ts.
import type { ComponentChildren } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { Avatar, Button, ComingDays, DayFold, Days, FaceTile, Hero, HeroWait, Line, Out, RainTile, Text, Tile, TodayCols, TodayList, TodayRows, TodayTiles, useNarrow, type ComingDay, type TodayRow } from '@inflite/ui';
import { load, me, useRoute } from '../data.ts';
import { at } from '../router.ts';
import { files } from '../screens/astra/files.ts';
import { Acts, act } from './acts.tsx';
import { ahead, behind, over, type View } from './days.ts';
import { draws } from './day-pictures.ts';
import { Stretch, drawnBy, useDays, useShown, useTicks } from './days.tsx';
import { faceOf } from './faces.ts';
import { useFolds } from './folds.ts';
import { Session, isOpen, usePictures } from './item.tsx';
import { hrefOf, type Action, type Moment } from './kinds.ts';
import { lakeOf } from './lake.ts';
import { useNow } from './now.ts';
import { OnItsWay } from './on-its-way.tsx';
import { putAway } from './setup.tsx';
import { NONE, asks, hidden, orderOf } from './shows.ts';
import { useHome } from './rooms.tsx';
import { glyphFor } from './sky.ts';
import { MissingSources, Ready } from './state.tsx';
import { useSteady } from './steady.ts';
import { LIGHT, barsOf, by, comingSaid, comingUp, finishedAt, glyphOf, hourNow, isLate, joinAt, kindIn, laterThan, lightOf, nowOf, partsOf, rainSaid, saysOf, type Do, type Now } from './today.ts';
import { addDays, dayAt, degrees, instantOn, timeAt, weekdayName } from './words.ts';

/** How many to-dos show before the rest are asked for. */
const FEW = 4, MORE = 6;
/** Where a map with the way there is: Apple's own on its devices. It's only gone to when it's pressed. */
const wayTo = (where: string) => /iPhone|iPad|Macintosh/.test(navigator.userAgent) ? `https://maps.apple.com/?daddr=${encodeURIComponent(where)}` : `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(where)}`;

/** `head` is its title and whatever's said first, `foot` what's left to set up, `onAdd` what adding something opens, `onChoose` what changes what shows. */
export function TodayPage({ head, foot, onAdd, onChoose, onReading }: { head: ComponentChildren; foot?: ComponentChildren; onAdd: () => void; onChoose: () => void; onReading?: (day: string | null) => void }) {
  const { today, now } = useNow(), [back, setBack] = useState(0), [week, next] = ahead(today, 0), r = useDays(week!), n = useDays(next!), show = useShown(), folds = useFolds(today), was = behind(today, back);
  return <Days beforeLabel="Show the days before" onBefore={() => setBack(back + 1)} onReading={onReading} before={was.length ? was.map((s) => <Stretch key={`${s.from}-${s.last}`} of={s} focus={today} calm />) : undefined}>{head}
    {!r.data && r.waiting || r.data && !folds.ready ? <HeroWait label="Opening your day" /> : <Ready of={r} what="Your day">{(d) => { const days = show([...d.days, ...n.data?.days ?? []]), of = days.find((x) => x.date === today); return <><MissingSources all={d.missing} />{of && <Page of={of} days={days} now={now} known={!!n.data || !n.waiting} foot={foot} onAdd={onAdd} onChoose={onChoose} />}</>; }}</Ready>}</Days>;
}
function Page({ of: d, days, now, known, foot, onAdd, onChoose }: { of: View & { hid?: number }; days: (View & { hid?: number })[]; now: number; known: boolean; foot?: ComponentChildren; onAdd: () => void; onChoose: () => void }) {
  // (it follows the clock, but nothing goes from under a finger)
  const { today } = useNow(), clock = useSteady(now), zone = d.zone, c = me.value?.day ?? NONE, folds = useFolds(today), narrow = useNarrow(), { isOn, does } = useTicks(), p = partsOf(d.moments, clock, today), astra = useHome('astra.home').is === 'here';
  const some = days.some((x) => x.moments.some((m) => m.with?.length || m.type === 'person')), people = useRoute('people.list', some ? {} : null, { fresh: 60e3 }).data?.people, accountOf = (id: string) => people?.find((x) => x.id === id)?.account;
  /** Where somebody's written to: a chat, for a friend, or their own page. */
  const [writing, set] = useState<typeof import('./write-to.ts') | null>(null), write = (id: string) => writing?.writeTo(id, accountOf(id)) ?? `/people/${id}`; useEffect(() => { if (some && !writing) void load.quietly(() => import('./write-to.ts')).then(set, () => {}); }, [some]);
  const tomorrow = days.find((x) => x.date === addDays(today, 1)), nothing = !days.some((x) => x.moments.length || x.hid), is = nowOf(p, { now: clock, today, zone, weather: d.weather, tomorrow, unsure: !tomorrow, astra, reach: write, new_: nothing && known, connects: putAway() });
  const evening = clock >= Date.parse(instantOn(zone, today, '18:00')), done = is.is === 'over' && (evening || !p.todo.length);
  // (what the picture says isn't said again under it)
  const told = is.m && is.is !== 'free' ? is.m.id : undefined, coming = p.next.filter((m) => m.id !== told), anytime = p.none.filter((m) => m.id !== told), first = coming.find((m) => !asks(m))?.id;
  const buttons = (m: Moment): Action[] => m.actions.filter((a) => a.kind !== 'done' && a.kind !== 'pay' && !(a.kind === 'move' && is.go?.does === 'move' && is.m?.id === m.id) && (m.id === first || a.kind === 'vote' || a.kind === 'approve' || a.kind === 'dismiss'));
  const row = (m: Moment, o: { plain?: boolean } = {}): TodayRow => {
    const href = hrefOf(m), a = o.plain ? undefined : m.actions.find((x) => x.kind === 'done' || x.kind === 'pay'), late = isLate(m, clock, today), acts = o.plain ? m.actions.filter((x) => x.kind === 'undo') : buttons(m), account = m.with?.[0] && accountOf(m.with[0].id);
    return { id: m.id, ...saysOf(m), ...(late && m.slot === 'timed' ? { detail: `Was for ${timeAt(zone, m.at!)}` } : {}), late, href, on: isOpen(href), past: o.plain || over(m, clock), end: m.sealed ? 'Sealed' : m.session ? undefined : m.from, ...(m.slot === 'timed' && m.at && !late ? { time: timeAt(zone, m.at), dateTime: m.at } : {}),
      ...(a ? { tick: { on: isOn(m, a), onChange: () => { void does(m, a); } } } : { lead: m.with?.[0] ? <Avatar id={m.with[0].id} name={m.with[0].name} src={faceOf(account)} /> : m.type === 'person' ? <Avatar id={m.item ?? m.id} name={m.title} src={faceOf(accountOf(m.item ?? ''))} /> : o.plain && m.type === 'activity' ? <Went of={m} /> : <Tile glyph={glyphOf(m)} /> }), ...(!o.plain && draws(m) && !over(m, clock) ? { picture: <Session of={m} day={today} /> } : {}), actions: acts.length ? <Acts actions={acts} title={m.title} /> : undefined };
  };
  // what's over, which is folded away: over what's next, or by itself at the foot once it's all there is
  const opened = !!at.value.pane, inEarly = opened && p.was.some((m) => isOpen(hrefOf(m))), early = folds.is('early') ?? inEarly, fold = (id: string, on: boolean) => folds.set(id, on), path = at.value.path; useLayoutEffect(() => { if (inEarly) fold('early', true); }, [inEarly, path]);
  const before = p.was.map((m) => row(m, { plain: true })), earlier = p.was.length > 0 && <Button kind="plain" expanded={early} onClick={() => fold('early', !early)}>{early ? 'Hide earlier' : `${p.was.length} earlier`}</Button>;
  // what there is to do
  const most = narrow ? FEW : MORE, few = p.todo.length <= most + 1 ? p.todo.length : most, hides = opened && p.todo.slice(few).some((m) => isOpen(hrefOf(m))), every = !!folds.is('to-do') || hides, left = p.todo.filter((m) => !isOn(m)).length; useLayoutEffect(() => { if (hides) fold('to-do', true); }, [hides, path]);
  const todo = p.todo.length > 0 && <TodayList key="to-do" title={left ? `${left} to do` : 'All done'} items={p.todo.slice(0, every ? p.todo.length : few).map((m) => row(m))} end={few < p.todo.length && <Button kind="plain" expanded={every} onClick={() => fold('to-do', !every)}>{every ? 'Show fewer' : 'See all'}</Button>} />;
  // the hours ahead, and what's on today at no time of it, in their order
  const w = d.weather, hours = w?.hours.filter((h) => Date.parse(h.at) + 36e5 > clock).slice(0, 12) ?? [], kinds = orderOf(c).filter((k) => k === 'weather' ? hours.length > 2 : anytime.some((m) => kindIn(m) === k)), of = (k: string) => anytime.filter((m) => kindIn(m) === k), tiled = (k: string) => k === 'weather' || k === 'birthdays', off = hidden(c);
  const tiles = kinds.some(tiled) && <TodayTiles key="tiles">{kinds.filter(tiled).flatMap((k) => k === 'weather' ? [<RainTile key={k} href="/weather" title={rainSaid(w!.say)} detail={w!.old ? `As forecast at ${timeAt(zone, w!.old)}` : w!.say.split(/(?<=\.)\s/)[1]} bars={barsOf(hours)} hours={hours.filter((_, i) => i % 3 === 0).map((h) => ({ time: h.time.slice(0, 2), glyph: glyphFor(h.sky), temp: degrees(h.temp) }))} label={`${w!.place}, hour by hour. ${w!.say}`} />]
    : of(k).map((m) => <FaceTile key={m.id} title={m.title} detail={m.detail} href={hrefOf(m)} face={<Avatar id={m.item ?? m.id} name={m.title} src={faceOf(accountOf(m.item ?? ''))} />} action={m.item && <Button kind="plain" href={write(m.item)}>Send a message</Button>} />))}</TodayTiles>;
  const others = kinds.filter((k) => !tiled(k)).flatMap(of), whole = others.length > 0 && <TodayList key="whole" title={others.every((m) => m.session) ? 'Any time' : 'All day'} items={others.map((m) => row(m))} />, choose = off && <Line key="off"><Text size={2} tone="mut">{off}</Text><Button kind="plain" onClick={onChoose}>Choose what shows</Button></Line>, also = [kinds[0] && !tiled(kinds[0]) ? [whole, tiles] : [tiles, whole], choose].flat();
  // the days to come
  const ahead3: ComingDay[] = comingUp(days, today).map((x) => ({ day: x.date, short: weekdayName(x.date).slice(0, 3), n: Number(x.date.slice(8)), name: x.date === addDays(today, 1) ? 'Tomorrow' : weekdayName(x.date), detail: comingSaid(x) || (x.hid ? 'Nothing else' : 'Nothing planned'), href: `/day/${x.date}`, picture: drawnBy(x), ...(x.weather?.day ? { sky: glyphFor(x.weather.day.sky), high: degrees(x.weather.day.high) } : {}) }));
  const to_come = ahead3.length > 0 && !nothing && <ComingDays key="coming" title="Coming up" items={ahead3} end={<Button kind="plain" href="/week">Week</Button>} />;
  const list = coming.length > 0 || (p.was.length > 0 && !done) ? <TodayList key="next" title={p.next.length ? 'Next' : 'Today'} end={earlier} early={before} open={early} onOpen={() => fold('early', true)} items={coming.map((m) => row(m))} /> : null;
  const hour = hourNow(w, clock), light = lightOf(w, clock, zone, today, !(c.off as string[]).includes('weather')), rides = is.is === 'ride' && is.m?.session?.sport === 'ride' && files?.coast;
  const hero = <Hero src={rides || lakeOf(light)} alt={rides ? 'A rider on a coast road' : LIGHT[light]} at={rides ? 'ride' : light === 'night' ? 'night' : undefined} rain={!rides && light === 'rain'} chip={hour && { glyph: glyphFor(hour.sky), text: degrees(hour.temp), label: `Weather, ${degrees(hour.temp)}`, href: '/weather' }}
    title={is.title} href={is.m && is.is !== 'free' ? hrefOf(is.m) : undefined} detail={is.says} gone={is.gone} picture={is.m && is.is !== 'free' && draws(is.m) ? <Session of={is.m} day={today} /> : undefined}><Does of={is} clock={clock} today={today} write={write} onAdd={onAdd} /></Hero>;
  return <TodayCols over={done} hero={is.is === 'new' ? <OnItsWay of="diary" part="gen1-calendar">{hero}</OnItsWay> : hero} side={done ? [todo, also, p.was.length > 0 && <DayFold key="early" label={`${p.was.length} earlier today`} open={early} onToggle={(on) => fold('early', on)}><TodayRows items={before} /></DayFold>, foot] : [list, todo]} rest={done ? [to_come] : [also, to_come, foot]} />;
}

/** What stands before something that's been done: the outline of the route it was on, once that's here, and otherwise what sort it is. */
function Went({ of: m }: { of: Moment }) { const P = usePictures(); return P ? <P.Went of={m} /> : <Tile glyph={glyphOf(m)} />; }

/** The buttons on the picture: what does it is the same as anywhere else, with the same way back. */
function Does({ of: is, clock, today, write, onAdd }: { of: Now; clock: number; today: string; write: (id: string) => string; onAdd: () => void }) {
  const [busy, set] = useState(''), from = useRef<HTMLElement | null>(null), m = is.m;
  // (what's pressed may go as it's done, and would take the cursor with it)
  useEffect(() => { if (!from.current || busy) return; const at = document.activeElement; if (!at || at === document.body) from.current.focus({ preventScroll: true }); from.current = null; });
  const act_ = (x: Do): Action | undefined => {
    if (!m?.item) return; const id = m.item, change = (kind: Action['kind'], label: string, body: object): Action => ({ kind, label, route: 'items.change', params: { id }, body: { version: m.yours, ...body } }), at_ = (iso: string) => timeAt(zoneOf, iso), zoneOf = me.value!.zone;
    switch (x.does) {
      case 'finish': return change('done', x.label, { ends: finishedAt(m, clock) }); case 'longer': { const to = by(m.until!, 10); return change('move', `Move the end to ${at_(to)}`, { ends: to }); }
      case 'later': { const to = laterThan(m.at!, clock), day = dayAt(zoneOf, to) === today ? '' : ' tomorrow'; return change('move', `Move to ${at_(to)}${day}`, m.type === 'task' ? { data: { due: to } } : { starts: to, ...(m.until ? { ends: by(to, (Date.parse(m.until) - Date.parse(m.at!)) / 60e3) } : {}) }); }
      case 'tick': return m.actions.find((a) => a.kind === 'done'); case 'move': return m.actions.find((a) => a.kind === 'move'); case 'leave': { const a = m.actions.find((y) => y.kind === 'move'); return a && { kind: 'dismiss', label: x.label, route: 'plans.dismiss', params: a.params }; }
    }
  };
  const to = (x: Do) => { switch (x.does) { case 'ride': return `/astra/ride?session=${m!.item}`; case 'record': return `/fitness/record?session=${m!.item}`; case 'open': return hrefOf(m!); case 'tomorrow': return `/day/${addDays(today, 1)}`; case 'connect': return '/settings/connections'; case 'message': return write(m!.with!.find((p) => x.label.endsWith(p.name))!.id); } };
  const run = async (a: Action, x: Do, el: HTMLElement) => { if (busy) return; from.current = el.closest<HTMLElement>('#main'); set(x.label); await act(a, m!.title); set(''); };
  const draw = (x: Do | undefined, main: boolean) => {
    if (!x) return null; const kind = main && !at.value.pane ? 'go' as const : undefined /* (what's open beside it has the one that stands out) */, a = act_(x), href = to(x);
    if (x.does === 'add') return <Button key={x.label} kind={kind} onClick={onAdd}>{x.label}</Button>; if (x.does === 'way' || x.does === 'join') return <Out key={x.label} kind={kind} href={x.does === 'join' ? joinAt(m!)! : wayTo(m!.where!)}>{x.label}</Out>;
    return href ? <Button key={x.label} kind={kind} href={href}>{x.label}</Button> : a ? <Button key={x.label} kind={kind} onClick={(e) => { void run(a, x, e.currentTarget); }}>{x.label}</Button> : null;
  };
  return is.go || is.or ? <>{draw(is.go, true)}{draw(is.or, false)}</> : null;
}
