// The parts in ../src/more/map.tsx and the map in ../src/map/, in every state. What draws the land comes from outside, so whoever shows these gives it as
// globalThis.mapEngine. Without it each is what's shown when there can't be a map.
import { useState } from 'preact/hooks';
import { Button, Card, Choice, Field, Label, MapAsk, MapPanel, MapPlace, RoundButton, RouteLine, Row, Rows, Stack, Text, Title } from '../src/index.ts';
import { LandMap, type At, type Engine, type MapLine, type MapPoint, type MapProps, type Tone } from '../src/map/map.tsx';
import type { Views } from './all.ts';

declare global { var mapEngine: (() => Promise<Engine>) | undefined; var mapSaid: string[] }
const engine = () => globalThis.mapEngine?.() ?? Promise.reject(new Error('Nothing here draws maps.')), say = (...x: unknown[]) => { (globalThis.mapSaid ??= []).push(x.map((y) => typeof y === 'string' ? y : JSON.stringify(y)).join(' ')); };
/** A loop of about 24 km over a made-up moor. */
export const MID: At = [54.4, -.9], round = (east: number, north: number, n = 160, wob = .18): At[] => Array.from({ length: n + 1 }, (_, i) => { const t = i / n * 2 * Math.PI, r = 1 + wob * Math.sin(3 * t) + .06 * Math.sin(7 * t); return [MID[0] + north * r * Math.sin(t), MID[1] + east * r * Math.cos(t)]; });
const loop = round(.06, .028), wider = round(.075, .022, 140, .1), nearer = round(.045, .034, 120, .26), at = (i: number) => loop[i]!;
const instead = <RouteLine d="M40 160C80 60 200 40 300 90S520 40 560 130 400 260 280 220 60 240 40 160" w={600} h={280} from={[40, 160]} label="A loop of 24 km" />;
const pieces = (tones: Tone[]) => tones.map((tone, i) => ({ from: Math.round(i * 160 / tones.length), to: Math.round((i + 1) * 160 / tones.length), tone }));
const way: MapLine[] = [{ id: 'way', line: loop }], three: MapLine[] = [{ id: 'wider', line: wider, tone: 'other', hold: true }, { id: 'nearer', line: nearer, tone: 'other', hold: true }, { id: 'way', line: loop, hold: true }];
const stops: MapPoint[] = [{ id: 's', at: at(80), kind: 'start', label: 'Start: Home', moves: true }, { id: '1', at: at(115), kind: 'number', n: 1, label: '1: Fenwick', moves: true }, { id: '2', at: at(0), kind: 'number', n: 2, label: '2: Harlow Green', moves: true }];
const Map = (p: Partial<MapProps> & { pressed?: boolean }) => <LandMap label="A loop of 24 km from home" lines={way} view={{ is: 'fit' }} use="open" size="card" instead={instead} engine={engine} {...p} />;

/** Planning: everything a finger, a mouse or a key can do to it. */
function Plan({ size = 'card', bare }: { size?: MapProps['size']; bare?: boolean }) {
  const [points, set] = useState(stops), [picked, pick] = useState(''), [lines, draw] = useState(three), n = points.length;
  return <Map size={size} chip={bare ? undefined : '24 km, 310 m up'} lines={lines} points={points.map((x) => ({ ...x, picked: x.id === picked }))} onTap={(to) => { say('tap', to); set([...points, { id: String(n), at: to, kind: 'number', n, label: `${n}: on the map`, moves: true }]); }} onPoint={(id) => { say('point', id); pick(id === picked ? '' : id); }}
    onMove={(id, to) => { say('move', id, to); if (id !== '2') set(points.map((x) => x.id === id ? { ...x, at: to } : x)); }} onLine={(id) => { say('line', id); draw(lines.map((l) => ({ ...l, tone: l.id === id ? 'way' as const : 'other' as const })).sort((a, b) => Number(a.id === id) - Number(b.id === id))); }} onHold={(l, i, to, done) => { if (done) { say('hold', l, i, to); set([...points, { id: String(n), at: to, kind: 'number', n, label: `${n}: on the way`, moves: true }]); } else say('holding', l, i); }}
    credit="Routes by BRouter" actions={<RoundButton glyph="undo" label="Undo" onClick={() => set(stops)} />} />;
}
function Panel({ first = 'half' }: { first?: 'least' | 'half' | 'all' }) {
  const [h, set] = useState(first), [sort, choose] = useState('loop');
  return <MapPanel label="The route" height={h} onHeight={(x) => { say('height', x); set(x); }} map={<Plan size="fill" />}><Title title="A new route" /><Choice label="What sort" value={sort} onChange={choose} options={[{ value: 'loop', label: 'A loop' }, { value: 'to', label: 'To a place' }]} />
    <Card><Stack><Field label="Start from" value="Home" onInput={() => {}} /><Field label="How far" value="24 km" onInput={() => {}} /></Stack></Card><div><Label>Three ways round</Label><Rows><Row title="North by Long Wood" detail="24 km, 310 m, mostly lanes" onOpen={() => {}} /><Row title="Round the common" detail="26 km, 240 m" onOpen={() => {}} /><Row title="The Fenwick hills" detail="22 km, 480 m, 2 km of gravel" onOpen={() => {}} /></Rows></div><Button kind="go" wide>Keep it</Button></MapPanel>;
}
function Follow() {
  const [i, go] = useState(40), [up, turn] = useState(true), a = at(i), b = at(i + 1), course = (Math.atan2((b[1] - a[1]) * Math.cos(a[0] * Math.PI / 180), b[0] - a[0]) * 180 / Math.PI + 360) % 360;
  return <Stack><Map size="card" view={{ is: 'follow', zoom: 14, turn: up }} me={{ at: a, near: 60, course }} lines={[{ id: 'done', line: loop.slice(0, i + 1), tone: 'done' }, { id: 'way', line: loop.slice(i) }]} foot={<Text strong>Left in 300 m</Text>} label="Following the loop" /><Button onClick={() => go(i + 3)}>Ride on</Button><Button pressed={up} onClick={() => turn(!up)}>Way up</Button></Stack>;
}
function Joined() { const [i, set] = useState(20); return <Stack><Map cursor={at(i)} lines={[{ id: 'ride', line: loop, tone: 'ridden', pieces: pieces(['effort1', 'effort2', 'effort3', 'effort4', 'effort5', 'effort6', 'effort7', 'effort3']) }]} onHover={(l, k) => { say('hover', l, k); if (k !== null) set(k); }} dots={[30, 60, 90].map((k, n) => ({ id: `lap ${n + 1}`, at: at(k), tone: 'way' as const }))} onPoint={(id) => say('point', id)} /><Text>{`Point ${i} of 160`}</Text></Stack>; }
function Opened() { const [open, set] = useState(false); return <Map use={open ? 'open' : 'still'} onOpen={() => set(true)} chip="24 km" points={stops} />; }
/** As much as there can be on one, all of it long. */
const Crowded = () => <Map points={stops} me={{ at: at(20), near: 40 }} chip="24.6 km, 310 m up and 310 m down, mostly on lanes" foot={<Stack gap={1}><Text strong>Left in 300 m, on to Harlow Green Old Road</Text><Text size={2} tone="mut">Then 2.4 km up through Long Wood, with the wind behind you</Text></Stack>} actions={<RoundButton glyph="undo" label="Undo" onClick={() => {}} />} credit="Routes by BRouter" />;
/** A ride that ends where it began, or just across the road from it. */
const Home = ({ use }: { use: 'still' | 'open' }) => <Map use={use} label={`Home again, ${use}`} points={[{ id: 's', at: at(80), kind: 'start', label: 'Start' }, { id: 'e', at: [at(80)[0] + .0006, at(80)[1]], kind: 'end', label: 'Finish' }]} />;
function Asked() { const [yes, set] = useState(false); return yes ? <Map pressed /> : <MapAsk onShow={() => set(true)}>{instead}</MapAsk>; }
function Changing() { const [n, set] = useState(0); return <Stack><Map lines={n ? [{ id: 'way', line: n === 1 ? loop : wider }] : []} view={{ is: 'fit', key: String(Math.max(1, n)) }} label="What’s been found" /><Button onClick={() => set(n + 1)}>Find another</Button></Stack>; }

export const views: Views = {
  plan: () => <Plan />, panel: () => <Panel />, 'panel-least': () => <Panel first="least" />, 'panel-all': () => <Panel first="all" />, follow: Follow, joined: Joined, opened: Opened, crowded: Crowded, home: () => <Stack><Home use="still" /><Home use="open" /></Stack>, asked: Asked, changing: Changing,
  still: () => <Map use="still" points={stops} />, 'still-more': () => <Map use="still" points={stops} chip="24 km, 310 m up" foot={<><Text strong>Sunday, 9:00 from home</Text><Button kind="plain" onClick={() => say('ask')}>Ask Tom along</Button></>} onOpen={() => say('open')} />, row: () => <Stack><Map use="still" size="row" /><Map use="still" size="row" lines={[{ id: 'way', line: wider }]} label="Another" onOpen={() => say('open')} /></Stack>,
  ground: () => <Map lines={[{ id: 'way', line: loop, pieces: [...pieces(['paved', 'gravel', 'paved', 'rough', 'unknown', 'paved']), { from: 60, to: 78, tone: 'busy' }] }, { id: 'to', line: [at(0), [54.39, -.82]], dotted: true }]} />,
  marks: () => <Map lines={[]} points={[{ id: 'a', at: at(80), kind: 'start', label: 'Start' }, { id: 'b', at: at(100), kind: 'end', label: 'Finish' }, { id: 'c', at: at(120), kind: 'number', n: 12, label: '12: Fenwick', picked: true }, { id: 'd', at: at(140), kind: 'stop', glyph: 'drop', label: 'Water' }, { id: 'e', at: at(0), kind: 'place', label: 'The cottage' }, { id: 'f', at: at(20), kind: 'photo', label: 'A photo' }, { id: 'g', at: at(40), kind: 'person', label: 'Tom' }, { id: 'h', at: at(60), kind: 'number', n: 3, label: '3: in the sea', wrong: true }]} onPoint={(id) => say('point', id)} me={{ at: [54.402, -.905], near: 400 }} />,
  many: () => <Map lines={[]} points={loop.slice(0, 90).map((a, i) => ({ id: String(i), at: a, kind: 'number' as const, n: i + 1, label: `Place ${i + 1}` }))} onPoint={(id) => say('point', id)} />,
  empty: () => <Map lines={[]} />, kept: () => <Map kept={{ to: 13 }} />, one: () => <Map lines={[]} points={[stops[0]!]} onPoint={() => {}} />, three: () => <Stack>{['First', 'Second', 'Third'].map((x) => <Map key={x} label={x} />)}</Stack>, place: () => <Stack><MapPlace size="card" /><MapPlace size="row" /></Stack>, none: () => <LandMap label="A loop" lines={way} view={{ is: 'fit' }} use="open" size="card" instead={instead} engine={() => Promise.reject(new Error('No.'))} />,
  away: () => <Stack>{(['still', 'open'] as const).map((use) => <Map key={use} use={use} lines={[]} label={`Two cities, ${use}`} points={[{ id: 'l', at: [51.5, -.12], kind: 'place', label: 'London' }, { id: 'a', at: [-36.85, 174.76], kind: 'place', label: 'Auckland' }]} />)}</Stack>,
  broken: () => <Stack>{(['still', 'open'] as const).map((use) => <LandMap key={use} label={use} lines={way} view={{ is: 'fit' }} use={use} size="card" instead={<Text>{`No map, ${use}`}</Text>} engine={async () => ({ ...await engine(), Map: class { constructor() { throw new Error('No graphics.'); } } as never })} />)}</Stack>,
  'broken-row': () => <LandMap label="A row" lines={way} view={{ is: 'fit' }} use="still" size="row" instead={<Text>No map, a row</Text>} engine={() => Promise.reject(new Error('No.'))} />,
};
