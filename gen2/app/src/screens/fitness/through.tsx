// One activity from its start to its end: its line on a map, what was measured, and any stretch of it, all joined, so that a place in one is the
// same place in the others. The activity's page and its efforts are both drawn with these. The sums are ./stretch.ts's.
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { Button, Choice, Label, Line, Out, ReadChart, RouteLine, Row, Rows, Stack, Text, Traces, Waiting } from '@inflite/ui';
import { EffortKey, MapOpens, MapWhole } from '@inflite/ui/more/effort.tsx'; import type { MapPoint } from '@inflite/ui/map/map.tsx';
import type { FitActivity } from '@inflite/contract'; import { decode } from '@inflite/fit/route/line.ts';
import { addressOf, failed, online, type CallFailed } from '../../data.ts'; import { traces } from '../../parts/fit/read.ts'; import { MapView } from '../../parts/map/map.tsx'; import { useNow } from '../../parts/now.ts'; import { distance, height } from '../../parts/words.ts';
import { hrefTo, whenSaid } from './done.ts'; import { drawn } from './route.ts';
import { besideKinds, besideOf, bestOf, clock, coloursOf, gradesOf, lanesOf, lasting, piecesOf, placesOf, sameRoad, secondsOf, shownOf, stretchOf, stretchSaid, wayOf, wentSaid, whereAt, type Beside, type Colour, type Stretch, type Way } from './stretch.ts';

type Got = NonNullable<Awaited<ReturnType<typeof traces>>>; type One = Pick<FitActivity, 'id' | 'sport' | 'indoor' | 'recorded' | 'sources'>;
export interface Through { a: FitActivity; /** null: there's no recording. Undefined: not yet */ got: Got | null | undefined; error: CallFailed | null; again(): void; lanes: ReturnType<typeof lanesOf>; way: Way | null; /** a place in the lanes */ at: number | null; to(at: number | null): void; stretch: Stretch | null; /** `show`: it was picked elsewhere on the page, so it's brought into sight */ pick(s: Stretch | null, show?: boolean): void; near: { current: HTMLDivElement | null } }
/** Its samples, from this device or from InFlite, and where whoever's looking has got to in them. `place`: who's asking. The app's own page of it has this one open under it, and neither's to call off the other's. */
export function useThrough(a: FitActivity, place = 'this'): Through {
  const [got, set] = useState<Got | null | undefined>(undefined), [error, fail] = useState<CallFailed | null>(null), [n, count] = useState(0), [at, to] = useState<number | null>(null), [stretch, mark] = useState<Stretch | null>(null), near = useRef<HTMLDivElement>(null), of = `${a.id} ${a.sport} ${a.recorded} ${a.sources.filter((s) => s.used).map((s) => s.ref).join(' ')}`;
  useEffect(() => { let on = true; fail(null); traces(a, { in: place }).then((t) => { if (on && t !== undefined) set(t); }, (e: unknown) => { if (on) fail(failed(e)); }); return () => { on = false; }; }, [of, n]); useEffect(() => { to(null); mark(null); }, [a.id]);
  const lost = error?.code === 'offline' && got === undefined, up = online.value; useEffect(() => { if (lost && up) count((x) => x + 1); }, [up]);
  const lanes = useMemo(() => got ? lanesOf(got.each, a.sport) : null, [got, a.sport]), way = useMemo(() => got ? wayOf(got.s) : null, [got]);
  const pick = (s: Stretch | null, show = false) => { mark(s); if (s && lanes) to(placesOf(lanes, s)[0]); if (show) requestAnimationFrame(() => near.current?.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })); };
  return { a, got, error, again: () => count(n + 1), lanes, way, at, to, stretch, pick, near };
}

/* ---- where it went ---- */
const NAMES: Record<Colour, string> = { power: 'Power', heart: 'Heart rate', speed: 'Speed', height: 'Height' }, nameOf = (c: Colour, sport: FitActivity['sport']) => c === 'speed' && (sport === 'run' || sport === 'walk' || sport === 'swim') ? 'Pace' : NAMES[c];
/** Its shape at once, then the map with it on, in colours when its samples have come. Nothing for one that went nowhere. */
export function Where({ of }: { of: Through }) {
  const { a, got, way, lanes, at } = of, line = useMemo(() => way?.line ?? (a.line ? decode(a.line) : []), [way, a.line]), [by, colour] = useState<Colour | null>(null), [whole, open] = useState(false), shown = useRef(false), n = { ftp: a.sums.by?.ftp ?? a.sums.ftp, heart: a.sums.by?.heart ?? a.sums.lthr };
  const can = useMemo(() => got && way ? coloursOf(got.each, a.sport, n) : [], [got, way, n.ftp, n.heart]), now = by && can.includes(by) ? by : can[0] ?? null, made = useMemo(() => { const grades = now && got && way && gradesOf(got.each, now, a.sport, n); if (!grades) return null; const pieces = piecesOf(way, got.each, now, grades); return { pieces, key: shownOf(grades, pieces) }; }, [now, got, way]);
  // (one that's been drawn stays when the connection goes)
  if (online.value) shown.current = true;
  const lines = useMemo(() => [{ id: 'way', line, ...(made ? { pieces: made.pieces } : {}) }], [line, made]), points = useMemo((): MapPoint[] => line.length < 2 ? [] : [{ id: 'start', at: line[0]!, kind: 'start', label: 'The start' }, { id: 'end', at: line.at(-1)!, kind: 'end', label: 'The end' }], [line]), box = useMemo(() => drawn(line), [line]);
  if (a.indoor || line.length < 2) return null; const far = a.distance ?? a.sums.dist, up = a.climb ?? a.sums.ascent, label = ['Where it went', far && distance(far), up && `${height(up)} up`].filter(Boolean).join(', '), spot = way && lanes && at !== null ? whereAt(way, Math.min(lanes.secs - 1, at * lanes.step)) : undefined;
  const shape = box && <RouteLine {...box} label={label} />, map = { label, lines, points, view: { is: 'fit' as const }, cursor: spot, instead: shape };
  const key = made && <Stack gap={2}>{can.length > 1 && <Choice label="What the colours show" value={now!} onChange={colour} options={can.map((c) => ({ value: c, label: nameOf(c, a.sport) }))} />}<EffortKey label={`What the colours mean: ${nameOf(now!, a.sport).toLowerCase()}`} items={made.key.map((g) => ({ level: g.level, name: g.name }))} /></Stack>;
  return <Stack gap={3}>{shown.current ? <MapOpens><MapView {...map} use="still" size="card" onOpen={() => open(true)} /></MapOpens> : <>{shape}<Text size={2} tone="mut">The map needs a connection.</Text></>}{key}
    {whole && <MapWhole title={a.title} onClose={() => open(false)} of={{ label, lines, points, ...(made ? { key: made.key.map((g) => ({ level: Number(g.level), name: g.name })) } : {}), ...(way && lanes ? { stop: (i: number) => { const n = Math.min(lanes.clock.length - 1, Math.floor((way.secs[i] ?? 0) / lanes.step)), [first, ...rest] = lanes.lanes.flatMap((l) => { const v = l.values[n]; return typeof v === 'number' ? [`${l.format(v)} ${l.unit}`.trim()] : []; }); return first || lanes.clock[n] ? { title: first ?? lanes.clock[n]!, ...([...(first ? [lanes.clock[n]!] : []), ...rest].length ? { text: [...(first ? [lanes.clock[n]!] : []), ...rest].join(', ') } : {}) } : null; } } : {}) }} map={<MapView {...map} use="open" size="fill" wanted onHover={(_, i) => { if (i !== null && way && lanes) of.to(Math.min(lanes.clock.length - 1, Math.floor(way.secs[i]! / lanes.step))); }} />}>{key}{lanes && at !== null && <Text num live>{[lanes.clock[at], ...lanes.lanes.map((l) => { const v = l.values[at]; return typeof v === 'number' ? `${l.format(v)} ${l.unit}`.trim() : ''; })].filter(Boolean).join(', ')}</Text>}</MapWhole>}</Stack>;
}

/* ---- what was measured ---- */
export function Measured({ of, compare }: { of: Through; /** there are others to compare a stretch with */ compare?: boolean }) {
  const { a, got, error, lanes, stretch } = of, went = got && stretch ? stretchOf(got.each, stretch) : null; if (!got && !a.recorded) return null;
  return <div ref={of.near}><Label>Through it</Label>{error && !got ? <Lost of={of} /> : got === undefined ? <Waiting lines={3} label="Opening the detail" /> : !lanes ? <Text size={2} tone="mut">There’s nothing in its recording to draw.</Text> : <Stack gap={3}>
    <Traces label="Through it" clock={lanes.clock} lanes={lanes.lanes} at={of.at ?? undefined} onAt={of.to} stretch={stretch && placesOf(lanes, stretch)} onStretch={(s) => of.pick(s && secondsOf(lanes, s))} table={{ head: 'Time' }} />
    {stretch && went && <Text strong num live>{stretchSaid(stretch, went, a.sport)}</Text>}{stretch && went && compare && a.same.length > 0 && <Compare key={`${stretch.from} ${stretch.to}`} of={of} stretch={stretch} />}
    {got?.old && <Text size={2} tone="mut">This is how it was when you last opened it. It’ll be brought up to date when there’s a connection.</Text>}</Stack>}</div>;
}
function Lost({ of: { a, error, again } }: { of: Through }) {
  if (error!.code === 'offline') return <Text tone="mut" live>The detail needs a connection the first time.</Text>;
  return <Stack gap={2}><Text live>{error!.code === 'cannot' ? 'This file couldn’t be read. The figures are what came with it.' : error!.message}</Text><Line gap={2}>{error!.code !== 'cannot' && <Button onClick={again}>Try again</Button>}<Out href={addressOf('fitness.file', { params: { id: a.id }, query: { as: 'original' } })} save="">Download it</Out></Line></Stack>;
}

/* ---- beside others ---- */
interface Beat { id: string; title: string; when: string; time: number; said: string; /** it went the same way; otherwise it's its best of the same length */ road: boolean }
/** The same stretch of the others like it. One that went the same way is looked at where it was on that road, and any other at its best for as long. */
function Compare({ of: { a, got, way }, stretch }: { of: Through; stretch: Stretch }) {
  const [is, set] = useState<'no' | 'busy' | 'done'>('no'), [all, have] = useState<Beat[]>([]), [why, say] = useState(''), { today } = useNow(), on = useRef(true), secs = stretch.to - stretch.from, mine = stretchOf(got!.each, stretch); useEffect(() => () => { on.current = false; }, []);
  const look = async () => {
    set('busy'); say(''); const out: Beat[] = []; let missed = 0, lost = 0;
    for (const x of a.same.slice(0, 5)) try {
      const t = await traces({ id: x.id, sport: a.sport, indoor: a.indoor, recorded: true }, { in: 'compare' }); if (!on.current) return; if (!t) continue; const w = way && x.route ? wayOf(t.s) : null, road = w && sameRoad(way!, stretch, w), s = road ?? bestOf(t.each, { secs }), went = s && stretchOf(t.each, s); if (went) out.push({ id: x.id, title: x.title, when: whenSaid(x.day, today), time: went.secs, said: wentSaid(went, a.sport), road: !!road });
    } catch (e) { if (failed(e).code === 'offline') missed++; else lost++; }
    if (!on.current) return; have(out.sort((p, q) => Number(q.road) - Number(p.road))); set('done'); say(missed ? out.length ? 'The rest need a connection the first time.' : 'Comparing needs a connection the first time.' : lost ? out.length ? 'The rest couldn’t be read just now.' : 'The others couldn’t be read just now.' : out.length ? '' : 'None of the others has a stretch like it.');
  };
  if (is !== 'done') return <div><Button disabled={is === 'busy'} onClick={() => { void look(); }}>{is === 'busy' ? 'Looking at the others' : 'Compare this stretch'}</Button></div>;
  const roads = all.filter((x) => x.road), bests = all.filter((x) => !x.road), row = (x: Beat) => { const by = Math.round(x.time - secs); return <Row key={x.id} wrap title={x.when} detail={[x.title, x.road && lasting(x.time), x.said].filter(Boolean).join(', ')} end={!x.road ? undefined : !by ? 'The same time' : `${clock(Math.abs(by))} ${by > 0 ? 'slower' : 'faster'}`} href={hrefTo(x.id)} />; };
  return <Stack gap={3}>{roads.length > 0 && <div><Label>The same road before</Label><Rows><Row wrap title="This time" detail={[lasting(secs), mine && wentSaid(mine, a.sport)].filter(Boolean).join(', ')} />{roads.map(row)}</Rows></div>}{bests.length > 0 && <div><Label>{`Their best ${lasting(secs)}`}</Label><Rows>{bests.map(row)}</Rows></div>}{why && <Text size={2} tone="mut" live>{why}</Text>}</Stack>;
}
/** This one and another, drawn together by how far along they were. */
export function Together({ of: { a, got }, other }: { of: Through; other: FitActivity['same'][number] }) {
  const [theirs, set] = useState<Got | null | undefined>(undefined), [error, fail] = useState<CallFailed | null>(null), [by, choose] = useState<Beside | null>(null), { today } = useNow();
  useEffect(() => { let on = true; set(undefined); fail(null); traces({ id: other.id, sport: a.sport, indoor: a.indoor, recorded: true } satisfies Omit<One, 'sources'>, { in: 'together' }).then((t) => { if (on && t !== undefined) set(t); }, (e: unknown) => { if (on) fail(failed(e)); }); return () => { on = false; }; }, [other.id]);
  const kinds = useMemo(() => got && theirs ? besideKinds(got.each, theirs.each) : [], [got, theirs]), now = by && kinds.includes(by) ? by : kinds[0], both = useMemo(() => got && theirs && now ? besideOf(got.each, theirs.each, now, a.sport) : null, [got, theirs, now]);
  if (error) return <Text size={2} tone="mut" live>{error.code === 'offline' ? 'Putting them together needs a connection the first time.' : error.message}</Text>; if (theirs === undefined) return <Waiting lines={2} label="Opening the other one" />; if (!both) return <Text size={2} tone="mut" live>They have nothing in common to draw: one of them doesn’t say how far it had gone.</Text>;
  return <Stack gap={3}>{kinds.length > 1 && <Choice label="What to compare" value={now!} onChange={choose} options={kinds.map((k) => ({ value: k, label: nameOf(k, a.sport) }))} />}<ReadChart label={`${both.name}, this one and ${other.title}`} points={both.points} summary={both.summary} format={both.format} names={['This one', whenSaid(other.day, today)]} table={{ head: ['How far in', both.name] }} /></Stack>;
}
