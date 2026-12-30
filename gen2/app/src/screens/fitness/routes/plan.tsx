// Planning a route, at /fitness/routes/new. `query`: for, a ride; change, a route, and way=back for it the other way round; to, a place's id; km and by. Never coordinates.
// What it's in the middle of is ./draft.ts and ./undo.ts; the places are ./places.tsx. This asks, draws what comes back, and keeps it.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { Item } from '@inflite/contract'; import { NotARoute } from '@inflite/fit/route/check.ts'; import { minutesOf } from '@inflite/fit/route/climb.ts'; import { wayOf, type By, type RouteWay, type Stop } from '@inflite/fit/route/route.ts';
import { Banner, Button, Choice, Empty, Field, Figure, Figures, Fold, Hidden, Label, Line, MapPanel, Menu, Progress, RoundButton, RouteLine, Row, Rows, Stack, Switch, Text, Title, Waiting, say, type MenuItem } from '@inflite/ui'; import type { MapLine, MapPoint, MapProps } from '@inflite/ui/map/map.tsx';
import { call, did, failed, items, kept, me, online, useItem, useRoute, type CallFailed } from '../../../data.ts'; import { go, type ScreenProps } from '../../../router.ts';
import { inApp } from '../../../parts/in-app.ts'; import { MapView } from '../../../parts/map/map.tsx'; import { Me } from '../../../parts/me.tsx'; import { useNow } from '../../../parts/now.ts'; import { useKnown, whereIAm, type Found as Picked } from '../../../parts/pick.tsx'; import { Gone } from '../../../parts/state.tsx'; import { useWhyNot } from '../../../parts/where.tsx';
import { count, dayAt, dayShort, distance, height, lengthName } from '../../../parts/words.ts'; import { drawn, lineSaid, piecesOf, spotOn } from '../route.ts';
import { add, asked, atPlace, begin, bodyOf, called, dottedOf, drawnFrom, first, foundBy, fromRoute, insert, keyOf, labelOf, lineOf, matches, indexBy, may, move, moveTo, movedOn, near, newRoute, nextOf, out, patchOf, rowsOf, sameSpot, turned, wayIn, wrongAt, type Draft, type Found, type Left, type Refused, type Way } from './draft.ts';
import { HowFar, Places } from './places.tsx'; import { drives, holdMap, mapIs, planning } from './planning.ts'; import { WayClimbs, WayLand, useAlong } from './shown.tsx'; import { Stops, stopPoints } from './stops.tsx'; import * as undo from './undo.ts'; import { RideWeather } from './weather.tsx';

type Route = Extract<Item, { type: 'document' }>; type Ride = Extract<Item, { type: 'activity' }>;
const DRAFT = 'route.draft', HINT = 'route.hint', BRITAIN = { is: 'at' as const, at: [54.6, -3.2] as [number, number], zoom: 5 };
const ROADS: Record<By, [name: string, said: string]> = { road: ['Main roads', 'The most direct, on tarmac'], quiet: ['Quiet lanes', 'Smaller roads, further from traffic'], gravel: ['Gravel', 'Tracks and byways, some tarmac between'], mtb: ['Trails', 'For a mountain bike'] };
/** How far they get in an hour, for how long a loop to begin with. */
const HOURLY: Partial<Record<Ride['data']['sport'], number>> = { ride: 24_000, run: 10_000, walk: 5000 };
const addressOf = (l: Pick<Left, 'for' | 'change'>) => `/fitness/routes/new${l.change ? `?change=${encodeURIComponent(l.change)}` : l.for ? `?for=${encodeURIComponent(l.for)}` : ''}`;

export default function PlanRoute({ query }: ScreenProps) {
  const [left, set] = useState<Left | null | undefined>(undefined), change = useItem(query.change ?? null), ride = useItem(query.for ?? null), place = useItem(query.to ?? null), fixed = useWhyNot(change.item), rideFixed = useWhyNot(ride.item), { zone, today } = useNow();
  // (which of them they said, and for which address: the screen stays when only that changes)
  const [begun, start] = useState<{ at: string; from: Left | null } | null>(null), at = addressOf(query);
  // (what's left is looked for again at another address: the screen stays, and what was being done at the last one has only just been left)
  useEffect(() => { if (begun?.at === at) return; let on = true; set(undefined); start(null); void (inApp() ? holdMap().catch(() => {}) : Promise.resolve()).then(() => kept.get(DRAFT)).then((x) => { if (on) set(drawnFrom(x)); }, () => { if (on) set(null); }); return () => { on = false; }; }, [at]); useEffect(() => () => { if (inApp()) mapIs(false); }, []);
  const r = ride.item?.type === 'activity' && !rideFixed ? ride.item : null, c = change.item?.type === 'document' ? change.item : null, was = useMemo(() => c && wayOf(c), [c]), to = place.item?.type === 'place' ? place.item : null, title = r && !c ? `A route for “${r.title}”` : to && !c ? `A route to “${to.title}”` : 'Plan a route', head = (end?: MenuItem[]) => <Title title={title} back={{ label: 'Routes', href: '/fitness/routes' }} end={<>{end && <Menu label="More for this plan" items={end} />}<Me /></>} />;
  if (left === undefined || [change, ride, place].some((x) => x.item === undefined)) return <>{head()}<Waiting label="Opening the planner" /></>;
  // (a change that was left isn't lost with the route it was to: it's kept as a new one)
  if (query.change && !was && (left ?? begun?.from)?.change !== query.change) return <>{head()}<Else /><Gone what="This route" href="/fitness/routes" back="Your routes" /></>;
  const from = left && begun?.at !== at ? 'ask' : begun?.from ?? null;
  if (from === 'ask' && left) return <>{head()}<Else /><Empty title={`You were planning a route ${dayShort(dayAt(zone, left.at), today)}`} action={<Line><Button kind="go" onClick={() => { start({ at: addressOf(left), from: left }); if (addressOf(left) !== at) go(addressOf(left), { replace: true }); }}>Carry on</Button><Button onClick={() => { start({ at, from: null }); set(null); void kept.set(DRAFT, undefined); }}>Start again</Button></Line>}>{`${saidOf(left)}. It’s still as you left it.`}</Empty></>;
  return <Planner key={at} title={title} head={head} from={from as Left | null} query={query} change={was && !fixed ? c : null} copy={fixed && was ? { was, why: fixed } : null} ride={r} place={to && { label: to.title, lat: to.data.lat, lon: to.data.lon }} />;
}
/** Something else is here first, which the app reads off this page. */
function Else() { useLayoutEffect(() => { planning.value = 'else'; return () => { planning.value = null; }; }, []); return null; }
const FULL = 'That’s as many places as a route can have.', saidOf = ({ draft: d, found: f }: Left) => d.title || called(d, f?.ways[f.pick]?.distance ?? d.metres ?? 0).replace(/, 0 \w+$/, '');

interface Now { draft: Draft; found: Found | null }
/** One with a number in `retry` is the planner's: it's busy, and it's worth asking again by itself. Anything else is theirs to try. */
const waking = (e: CallFailed) => e.code === 'source_down' && (e.retry ?? 99) <= 10;
const pause = (ms: number, s: AbortSignal) => new Promise<void>((ok) => { const t = setTimeout(done, ms); function done() { clearTimeout(t); s.removeEventListener('abort', done); ok(); } s.addEventListener('abort', done); });

function Planner({ title: called1, head, from, query, change, copy, ride, place }: { title: string; head: (end?: MenuItem[]) => preact.ComponentChildren; from: Left | null; query: ScreenProps['query']; change: Route | null; copy: { was: RouteWay; why: string } | null; ride: Ride | null; place: { label: string; lat: number; lon: number } | null }) {
  const known = useKnown(), home = me.value?.home, back = query.way === 'back', guess = useRef<number | null>(null);
  // (the route as it was when they began, which may have been days ago: what they've changed is told from that, and not from what's come from another device since)
  const begun = useRef(from?.held ?? null), held = begun.current ??= change, its = useMemo(() => held && wayOf(held), [held]), was = its ?? copy?.was ?? null;
  const asWas = useMemo(() => was && fromRoute(was), [was]), blank = (): Now => {
    if (asWas) return { draft: back ? turned(asWas.draft, asWas.found.ways[0]!) : asWas.draft, found: asWas.found };
    const by = (['road', 'quiet', 'gravel', 'mtb'] as const).find((x) => x === query.by) ?? 'quiet', km = Number(query.km), d = ride?.data; if (d && !d.distance && d.minutes) guess.current = Math.min(300_000, Math.max(1000, Math.round(d.minutes / 60 * (HOURLY[d.sport] ?? 24_000) / 1000) * 1000));
    const d0 = begin({ by, metres: km >= 1 && km <= 300 ? km * 1000 : d?.distance ? Math.min(300_000, Math.max(1000, d.distance)) : guess.current ?? 30_000, sort: place ? 'to' : 'loop' }), d1 = home && !(place && sameSpot(home, place)) ? add(d0, { label: home.label, lat: home.lat, lon: home.lon }) : d0; return { draft: place && d1.places.length ? add(d1, place) : d1, found: null };
  };
  const [past, set] = useState<undo.Past<Now>>(() => undo.start(from ? { draft: from.draft, found: from.found } : blank()));
  const { draft, found } = past.now, key = keyOf(draft), right = matches(found, draft), chosen = found?.ways[found.pick], now = useRef(past); now.current = past;
  const [busy, setBusy] = useState<{ of: string; loop: boolean; waking?: boolean } | null>(null), [no, refuse] = useState<(Refused & { again?: 'asked' | 'others' }) | null>(null), [halted, setHalted] = useState<string | null>(null), [tried, setTried] = useState(false), stop = useRef<AbortController | null>(null), [told, tell] = useState('');
  const [view, look] = useState<MapProps['view']>(() => found || draft.places.length > 1 ? { is: 'fit', key: '0' } : draft.places[0] ? { is: 'at', at: [draft.places[0].lat, draft.places[0].lon], zoom: 11 } : BRITAIN), fits = useRef(0), fit = () => look({ is: 'fit', key: String(++fits.current) });
  const [picked, pick] = useState<string | null>(null), [note, setNote] = useState(''), [mine, setMine] = useState<MapProps['me']>(undefined), [tall, setTall] = useState<'least' | 'half' | 'all'>('half'), [open, unfold] = useState<string[]>([]), [beside, setBeside] = useState<Stop[]>([]), [hint, setHint] = useState(false), answer = useRef<HTMLDivElement>(null);
  const pace = useRoute('fitness.get', {}, { fresh: 36e5 }).data?.pace, foot = ride && ride.data.sport !== 'ride' ? HOURLY[ride.data.sport] : undefined,
    // (a pace kept from off road is taken as it is, which one on foot must be)
    minutes = (w: Way) => foot ? minutesOf(w.distance, w.climb, 'gravel', { offroad: foot / 1000 }) : minutesOf(w.distance, w.climb, draft.by, pace), own = !foot && !!(draft.by === 'gravel' || draft.by === 'mtb' ? pace?.offroad : pace?.road);
  useEffect(() => { void kept.get(HINT).then((x) => setHint(!x), () => {}); return () => stop.current?.abort(); }, []); const used = () => { if (hint) { setHint(false); void kept.set(HINT, true).catch(() => {}); } };

  /* -- each thing they do is a step, and the answer it had goes with it -- */
  const to = (f: (d: Draft) => Draft, as?: string) => { const d = now.current.now.draft, next = f(d); if (next === d) return; setNote(''); set((p) => undo.step(p, { ...p.now, draft: next }, as)); };
  const steps = (f: typeof undo.back) => { setNote(''); pick(null); set(f); }, others = [...draft.places.filter((p) => p.label && !p.here), ...known].map(({ lat, lon, label }) => ({ lat, lon, label })), named = (lat: number, lon: number) => { const by = near({ lat, lon }, others); return { lat, lon, ...(by ? { near: by } : {}) }; };
  /** The next place, or the start. (With no home to begin from, the place it's to waits for one) */
  const placeNext = (d: Draft, p: Parameters<typeof atPlace>[1]) => { const n = atPlace(d, p); return place && d.sort === 'to' && !d.places.length && !sameSpot(p, place) ? add(n, place) : n; };
  /** One they chose by name, or where they are. */
  const placed = (p: Picked) => {
    if (p.here) { setMine({ at: [p.lat, p.lon], near: p.close ?? 0 }); if ((p.close ?? 0) > 200) { look({ is: 'at', at: [p.lat, p.lon], zoom: 14 - Math.log2(p.close! / 200) }); setNote(`That’s only right to about ${p.close! > 700 && p.close! < 1500 ? 'a kilometre' : distance(p.close!)}. Tap the map to put the ${draft.places.length && draft.sort === 'to' ? 'place' : 'start'} where you are.`); setTall('half'); return; } }
    if (draft.sort === 'to' && !may(draft)) return; to((d) => placeNext(d, p.label ? p : named(p.lat, p.lon))); if (draft.sort === 'loop' || !draft.places.length && !place) look({ is: 'at', at: [p.lat, p.lon], zoom: 11 }); else fit();
  };
  const search = async (how: 'asked' | 'itself' | 'others', d = now.current.now.draft) => {
    const n = how === 'others' ? (found?.again ?? 0) + 1 : 0, body = bodyOf(d, n), of = keyOf(d); if (!body || !of) return; stop.current?.abort(); const c = stop.current = new AbortController(), loop = d.sort === 'loop'; setBusy({ of, loop }); refuse(null); setHalted(null); setNote(''); tell(loop ? 'Trying loops' : 'Finding the way');
    for (let go = 0; ; go++) {
      try {
        const r = await call('routes.find', { body, signal: c.signal }); if (c.signal.aborted) return; const f: Found = { of, ids: d.places.map((p) => p.id), ways: r.ways, pick: 0, again: n, credit: r.credit }, w = r.ways[0]!;
        // (it goes with the step it was asked for. One that's been gone back from meanwhile was called off with it)
        set((p) => keyOf(p.now.draft) === of ? undo.again(undo.amend(p, (x) => ({ ...x, found: f }))) : p); tell(loop ? `${count(r.ways.length, 'loop')} found. ${distance(w.distance)}, ${height(w.climb)} up` : `The way is ${distance(w.distance)}, ${height(w.climb)} up`);
        if (how !== 'itself') { fit(); setTall((h) => h === 'least' ? h : 'half'); if (how === 'asked') requestAnimationFrame(() => requestAnimationFrame(() => answer.current?.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }))); } break;
      } catch (e) {
        if (c.signal.aborted) return; const f = failed(e); if (waking(f) && go < 2) { setBusy({ of, loop, waking: true }); await pause((f.retry ?? 5) * 1000, c.signal); if (c.signal.aborted) return; continue; }
        // (with the connection gone it's only put off. Whatever's about a place or how far is put right by changing that)
        if (f.code === 'offline' && !online.value) break; const x = wrongAt(d, f); refuse({ of, ...x, ...(f.field ? {} : { again: how === 'others' ? how : 'asked' }) }); if (x.place) pick(null); break;
      }
    } if (stop.current === c) { stop.current = null; setBusy(null); }
  };
  const halt = () => { stop.current?.abort(); stop.current = null; setBusy(null); setHalted(key); tell('Stopped'); }, put = no?.of === key || halted === key, next = (nextOf(draft, found, put ? key : null) || drives.value && draft.sort === 'loop' && !!found && !!key && found.of !== key && !put) && online.value;
  // (what's being looked for isn't what's wanted any more)
  useEffect(() => { if (busy && busy.of !== key) { stop.current?.abort(); stop.current = null; setBusy(null); } }, [key]);
  useEffect(() => { if (busy?.of === key || !next) return; const t = setTimeout(() => { void search(draft.sort === 'loop' ? 'asked' : 'itself'); }, 350); return () => clearTimeout(t); }, [key, found, next, busy?.of]);
  const ask = () => { setTried(true); if (!key) { if (draft.places.length && draft.sort === 'loop') setTall('all'); return; } if (online.value) void search('asked'); };
  // (come from Ask, where a loop of so many km was asked for: it's been asked for already)
  useEffect(() => { if (query.find === '1' && !from && !found && key) ask(); }, []);

  /* -- it's left on this device whenever they go, and gone once it's kept -- */
  const done = useRef(false), touched = past.before.length > 0 || !!from || !was && !!found, of = change ? { change: change.id, ...(held ? { held } : {}) } : ride ? { for: ride.id } : {}, leaving = useRef<() => void>(() => {}); leaving.current = () => { if (!done.current && touched) void kept.set(DRAFT, draft.places.length ? { at: Date.now(), draft, found, ...of } satisfies Left : undefined).catch(() => {}); };
  useEffect(() => { const t = setTimeout(() => leaving.current(), 300); return () => clearTimeout(t); }, [draft, found]); useEffect(() => { const f = () => leaving.current(); addEventListener('pagehide', f); return () => { removeEventListener('pagehide', f); f(); }; }, []);

  /* -- keeping it -- */
  const title = draft.title ?? (chosen ? called(draft, chosen.distance) : ''), moved = !asWas || !!found && (found.of !== asWas.found.of || found.ways[found.pick]!.line !== asWas.found.ways[0]!.line), same = !moved && JSON.stringify(draft.stops ?? null) === JSON.stringify(was?.stops ?? null), newer = useMemo(() => !!held && !!change && movedOn(held, change), [held, change]) && !same && !done.current;
  const keep = (another = false): string | undefined => {
    if (!right || !found || !chosen || done.current) return undefined; const name = title.trim() || called(draft, chosen.distance), left: Left = { at: Date.now(), draft, found, ...of };
    // (undone, it's back as it was here, and so are they if they haven't gone anywhere else)
    const again = (id: string) => { void kept.set(DRAFT, left).catch(() => {}).then(() => { if (location.pathname.endsWith(`/${id}`)) go(addressOf(left), { replace: true }); }); };
    try {
      // (from what they began with, so whatever they haven't touched stays as another device left it. Over what's newer, only once they've been told and chosen to)
      if (change && held && was && !another) { const id = change.id, u = same && name === held.title ? null : items.change(id, patchOf(draft, found, name, was, same) as never, newer ? change : held); done.current = true; if (u) did(`“${name}” is changed`, u); void kept.set(DRAFT, undefined).catch(() => {}); go(`/fitness/routes/${id}`, { replace: true }); return id; }
      const c = items.make(newRoute(draft, found, name, was ?? undefined) as never), u = ride && items.change(ride.id, { data: { route: c.id }, links: [...new Set([...ride.links, c.id])] } as never); done.current = true;
      say(ride ? `“${name}” is kept, for “${ride.title}”` : `“${name}” is kept in your routes`, () => { void (u ? items.undo(u) : Promise.resolve(true)).then(() => items.undo(c)).then((yes) => { if (yes) again(c.id); }); }); void kept.set(DRAFT, undefined).catch(() => {}); go(`/fitness/routes/${c.id}`, { replace: true }); return c.id;
    } catch (e) { say(e instanceof NotARoute ? e.message : failed(e).message); return undefined; }
  };

  /* -- the map -- */
  const way = useMemo(() => chosen ? wayIn(chosen, was) : null, [chosen, was]), shows = useAlong(way), pieces = useMemo(() => shows && piecesOf(shows.way, shows.along), [way]), shown = !!chosen && (right || (draft.sort === 'loop') === !!JSON.parse(found!.of).loop), on = shown && shows && shows.at !== null ? spotOn(shows.way, shows.at, shows.along) : undefined;
  const lines: MapLine[] = [...(found && right ? found.ways.flatMap((w, i): MapLine[] => i === found.pick ? [] : [{ id: `way ${i}`, line: lineOf(w), tone: 'other', hold: true }]) : []), ...(way ? [{ id: 'way', line: way.line, hold: true, ...(right ? { tone: 'way' as const, pieces: pieces ?? undefined } : { tone: 'other' as const }) }] : []), ...dottedOf(draft, found).map((line, i): MapLine => ({ id: `new ${i}`, line, tone: 'way', dotted: true }))];
  /* (as it would be kept, for its weather and what's beside it. One that can't be is only not looked into) */
  const kept1 = useMemo(() => { if (!right || !found) return null; try { return wayOf(newRoute(draft, found, title || 'Route', was ?? undefined)); } catch { return null; } }, [found, right, draft.stops]), stops = [...(draft.stops ?? []), ...((drives.value || open.includes('stops')) && kept1 ? beside : [])].filter((s, i, all) => all.findIndex((x) => x.lat === s.lat && x.lon === s.lon) === i);
  const by = (stop: Stop) => { if (!found || !way) return; const next = insert(draft, found, indexBy(way.line, stop), [stop.lat, stop.lon], others, stop.label); if (!next) return setNote(FULL); set((p) => undo.step(p, { draft: next, found })); setTall('half'); }, fold = (id: string) => ({ open: open.includes(id), onToggle: (yes: boolean) => unfold((all) => yes ? [...all, id] : all.filter((x) => x !== id)) });
  const rows = rowsOf(draft, found, no), points = (draft.sort === 'loop' ? draft.places.slice(0, 1) : draft.places).map((p, i): MapPoint => ({ id: p.id, at: [p.lat, p.lon], kind: i ? 'number' : 'start', ...(i ? { n: i } : {}), label: i ? `${i}. ${labelOf(p)}` : `Start: ${labelOf(p)}`, moves: true, picked: picked === p.id, wrong: !!rows[i]?.wrong })), stopped = stopPoints(stops).map((p) => ({ ...p, picked: picked === p.id })), aStop = stopped.find((p) => p.picked), one = draft.places.find((p) => p.id === picked), oneRow = rows.find((x) => x.id === picked);
  const tap = ([lat, lon]: [number, number]) => { used(); if (picked) return pick(null); if (draft.sort === 'to' && !may(draft)) return setNote(FULL); if (draft.places.some((p) => sameSpot(p, { lat, lon }))) return; to((d) => placeNext(d, named(lat, lon))); };
  const choose = (i: number) => { set((p) => undo.amend(p, (x) => x.found ? { ...x, found: { ...x.found, pick: i } } : x)); tell(found?.ways[i]?.name ?? ''); };
  const pulled = (line: string, index: number, [lat, lon]: [number, number], end: boolean) => { if (!end || !found) return; used(); pick(null); const i = line === 'way' ? found.pick : Number(line.slice(4)), f = { ...found, pick: i }, next = insert(draft, f, index, [lat, lon], others); if (!next) return setNote(FULL); set((p) => undo.step(p, { draft: next, found: f })); tell(draft.sort === 'loop' ? 'It goes through places you can move now, and round to the start' : 'A place is added there'); };
  const locate = () => { setNote('Finding where you are'); whereIAm().then((p) => { setNote(''); if (draft.places.length) { setMine({ at: [p.lat, p.lon], near: p.close ?? 0 }); look({ is: 'at', at: [p.lat, p.lon], zoom: 13 }); } else placed(p); }, (e: Error) => setNote(e.message)); };
  const shape = shown && way ? drawn(way.line) : null, lineName = way ? lineSaid(way.line, way.distance, way.climb) : '', instead = shape ? <RouteLine {...shape} label={lineName} /> : <Text>You can still plan by name.</Text>, tip = hint && online.value && (draft.sort === 'to' || shown) ? 'Tap to add places. Drag the line to change the way.' : '';
  const chart: MapProps = { size: 'fill', use: 'open', label: shown ? lineName : 'Where the route goes', lines, points: [...points, ...stopped], view, me: mine, cursor: on, instead, onTap: tap, onPoint: (id) => pick(picked === id ? null : id), onMove: (id, p) => { used(); to((d) => moveTo(d, id, p, others)); }, onHold: pulled, onLine: (id) => { if (id.startsWith('way ')) choose(Number(id.slice(4))); else if (draft.sort === 'to') setNote('Drag the line to change the way.'); } };
  const map = <MapView wanted {...chart} onHover={(id, i) => shows?.to(id === 'way' && i !== null && right && shows.land ? shows.along[i] ?? null : null)}
    chip={note || one || aStop ? undefined : busy ? busy.loop ? 'Trying loops' : 'Finding the way' : right && chosen ? `${distance(chosen.distance)}${chosen.climb === null ? '' : `, ${height(chosen.climb)} up`}` : undefined} credit={foundBy(found?.credit)} actions={<>{!mine && <RoundButton glyph="locate" label="Where I am" onClick={locate} />}<RoundButton glyph="undo" label="Undo" disabled={!past.before.length} onClick={() => steps(undo.back)} /><RoundButton glyph="redo" label="Redo" disabled={!past.after.length} onClick={() => steps(undo.on)} /></>}
    foot={note ? <Text size={2} live>{note}</Text> : one ? <Stack gap={2}><div><Text strong>{labelOf(one)}</Text>{oneRow?.wrong ? <Text size={2} tone="bad">{oneRow.wrong}</Text> : oneRow?.detail && <Text size={2} tone="mut">{oneRow.detail}</Text>}</div><Line gap={2}><Button onClick={() => { pick(null); to((d) => out(d, one.id)); }}>Take it out</Button>{draft.places[0]?.id !== one.id && <Button onClick={() => { pick(null); to((d) => first(d, one.id)); }}>Make this the start</Button>}</Line></Stack> : aStop ? <Text strong>{aStop.label}</Text> : undefined} />;

  /* -- the panel -- */
  const wait = no && no.of === key && !busy ? no : null, wrongOne = draft.places.findIndex((x) => x.id === wait?.place), off = !online.value, status = busy ? <Stack gap={2}><Progress label={busy.waking ? 'The route planner is starting up. This can take half a minute.' : busy.loop ? 'Trying loops. This can take a minute.' : 'Finding the way'} />{(busy.loop || busy.waking) && <Line><Button onClick={halt}>Stop</Button></Line>}</Stack>
    : wait && !wait.far ? <Banner tone="bad" action={wait.again ? <Button disabled={off} onClick={() => { void search(wait.again!); }}>Try again</Button> : undefined}>{`${wrongOne < 0 ? '' : wrongOne ? `Place ${wrongOne}: ` : 'The start: '}${wait.say}`}</Banner> : null;
  const over = () => { halt(); pick(null); setNote(''); set((p) => undo.step(p, blank())); fit(); }, search1 = !busy && !right && !(wait?.again), can = search1 && !next, sorts = draft.by === 'road' || draft.by === 'quiet', up = shows?.land?.climbs.length ?? 0, menu: MenuItem[] = [...(past.before.length ? [{ label: 'Undo', glyph: 'undo' as const, onPick: () => steps(undo.back) }] : []), ...(past.after.length ? [{ label: 'Redo', glyph: 'redo' as const, onPick: () => steps(undo.on) }] : []), ...(change && right ? [{ label: 'Keep as another', glyph: 'plus' as const, onPick: () => keep(true) }] : []), { label: 'Start again', glyph: 'edit', onPick: over }, { label: 'Your routes', glyph: 'route', href: '/fitness/routes' }];
  const about = guess.current !== null && draft.metres === guess.current && ride?.data.minutes ? `About what ${lengthName(ride.data.minutes)} comes to.` : undefined, form = <Stack>
    <Choice label="What sort" value={draft.sort} onChange={(sort) => to((d) => ({ ...d, sort }))} options={[{ value: 'loop', label: 'A loop' }, { value: 'to', label: 'To a place' }]} />
    <Places key={draft.sort} draft={draft} found={found} refused={no} onPick={placed} onMove={(a, b) => to((d) => move(d, a, b))} onOut={(id) => to((d) => out(d, id))} onOpen={(id) => { const p = draft.places.find((x) => x.id === id); if (p) { pick(id); look({ is: 'at', at: [p.lat, p.lon], zoom: 13 }); if (tall === 'all') setTall('half'); } }} onBack={(on) => to((d) => ({ ...d, back: on }))} />
    {draft.sort === 'loop' && <HowFar metres={draft.metres} tried={tried} onChange={(metres) => to((d) => ({ ...d, metres }), 'metres')} error={wait?.far ? wait.say : undefined} about={about} />}
    <div><Label>What roads</Label><Stack gap={2}><Choice label="What roads" value={draft.by} onChange={(by) => to((d) => ({ ...d, by }))} options={(Object.keys(ROADS) as By[]).map((value) => ({ value, label: ROADS[value][0] }))} /><Text size={2} tone="mut">{`${ROADS[draft.by][1]}.`}</Text>{sorts && <Rows><Row title="Avoid unpaved roads" wrap end={<Switch label="Avoid unpaved roads" on={draft.paved} onChange={(paved) => to((d) => ({ ...d, paved }))} />} /></Rows>}</Stack></div></Stack>;
  // (loops are chosen between with the map in sight, so what they were found from folds away under its own words. It's open for as long as it's being changed)
  const loops = shown && draft.sort === 'loop', find = can && <Button kind="go" wide disabled={off || (draft.sort === 'to' ? !key : !draft.places.length)} onClick={ask}>{asked(draft)}</Button>, asIs = [draft.places[0] ? `From ${labelOf(draft.places[0]).replace(/^On/, 'on').replace(/^Where/, 'where')}` : 'From', draft.metres === null ? '' : distance(draft.metres), ROADS[draft.by][0].toLowerCase()].filter(Boolean).join(', ');
  /* -- and all of it for the app's own page -- */
  // (a place that's gone to is looked for at once there: it was chosen for that, and it's one press fewer on a phone)
  const at1 = (d: Draft) => { if (d !== now.current.now.draft) { to(() => d); if (online.value && keyOf(d)) void search('asked', d); } }, theirs = (p: Picked) => p.label ? p : named(p.lat, p.lon);
  useLayoutEffect(() => {
    if (!inApp()) return; planning.value = { title: called1, draft, found, right, shown, busy, no: wait, chart, way, picked, note, tip, before: !!past.before.length, after: !!past.after.length, known, home: !!home, roads: ROADS, minutes, own, name: title, kept: kept1, ...(ride ? { ride: { id: ride.id, sport: ride.data.sport } } : {}), change: !!change, moved, newer, ...(copy ? { why: copy.why } : {}), file: !!was && !was.through && !moved, stops, ...(about ? { about } : {}), does: {
      undo: () => steps(undo.back), redo: () => steps(undo.on), locate, placed, goTo: (p) => { if ((p.close ?? 0) > 200 || !draft.places.length) return placed(p); if (!may(draft)) return setNote(FULL); fit(); at1(placeNext(draft.sort === 'to' ? draft : { ...draft, sort: 'to', places: draft.places.slice(0, 1) }, theirs(p))); }, far: (metres) => { const d = { ...now.current.now.draft, metres }; if (metres === now.current.now.draft.metres && right) return; to(() => d, 'metres'); if (online.value && keyOf(d)) void search('asked', d); },
      draft: to, look, pick, hush: () => { setNote(''); pick(null); }, choose, ask, others: () => { void search('others'); }, again: () => { void search(wait?.again ?? 'asked'); }, halt, over, turn: () => { if (!chosen) return; const d = turned(draft, chosen); pick(null); at1(d); }, stop: by, stopped: (all) => to((d) => ({ ...d, stops: all })), found: setBeside, keep } };
  }); useEffect(() => () => { if (inApp()) planning.value = null; }, []);
  return <>{head(menu)}<MapPanel label="The plan" map={map} height={tall} onHeight={setTall}>
    {shown && chosen && <div ref={answer}><Figures><Figure value={distance(chosen.distance)}>distance</Figure>{chosen.climb !== null && <Figure value={height(chosen.climb)}>climbing</Figure>}<Figure value={lengthName(minutes(chosen))}>{own ? 'at your usual pace' : 'about how long'}</Figure></Figures></div>}
    {off && <Banner>Planning a route needs a connection. Your places are kept here.</Banner>}{copy && <Banner>{`${copy.why} What you plan here is kept as another.`}</Banner>}{was && !was.through && !moved && <Banner>This came from a file. Changing it plans it again, so it may take other roads.</Banner>}{tip && <Text size={2} tone="mut">{tip}</Text>}{shown && status}
    {loops && <div><Label end={<Button kind="plain" disabled={!!busy || off || !right} onClick={() => { void search('others'); }}>Try others</Button>}>{found!.ways.length > 1 ? `${['', '', 'Two', 'Three'][found!.ways.length]} ways round` : 'One way round'}</Label><Rows>{found!.ways.map((w, i) => { const mark = drawn(lineOf(w)); return <Row key={i} lead={mark && <RouteLine {...mark} size="mark" />} title={w.name ?? (found!.ways.length > 1 ? `Way ${i + 1}` : 'This one')} detail={`${distance(w.distance)}${w.climb === null ? '' : `, ${height(w.climb)} up`}`} end={lengthName(minutes(w))} on={i === found!.pick} onOpen={() => choose(i)} />; })}</Rows></div>}
    {loops ? <Fold label={asIs} open={open.includes('form') || !right} onToggle={fold('form').onToggle}>{form}</Fold> : form}{find}{!shown && status}
    {shown && chosen && <Stack>
      {shows && <WayLand of={shows} />}
      <Stack gap={1}>{shows && up > 0 && <Fold label={count(up, 'climb')} {...fold('climbs')}><WayClimbs of={shows} /></Fold>}
        {kept1 && <><Fold label="Weather" {...fold('weather')}><RideWeather way={kept1} minutes={minutes(chosen)} ride={ride?.id} /></Fold>
          <Fold label="Places to stop" {...fold('stops')}><Stops way={kept1} onFound={setBeside} onThrough={by} onStops={(all, said) => { const had = draft.stops; to((d) => ({ ...d, stops: all })); say(said, () => to((d) => ({ ...d, stops: had }))); }} /></Fold></>}</Stack>
      <Field label="Call it" value={title} maxLength={200} onInput={(v) => to((d) => ({ ...d, title: v }), 'title')} />
      {newer && right && <><Banner>This route has been changed since you began. Keep yours as another, and you’ll have both.</Banner><Button kind="go" wide onClick={() => keep(true)}>Keep as another</Button></>}
      <Button kind={right && !newer ? 'go' : undefined} wide disabled={!right} onClick={() => keep()}>{newer ? 'Replace it with yours' : change ? 'Keep the change' : ride ? ride.data.sport === 'ride' ? 'Use it for this ride' : 'Use it for this session' : 'Keep it'}</Button>
    </Stack>}<Hidden live>{told}</Hidden></MapPanel></>;
}
