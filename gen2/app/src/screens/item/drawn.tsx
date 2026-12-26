// The pictures on the page of one thing: a session minute by minute, the route it goes and its hills, or where it is on the map. It's a file of its own,
// brought by `load`, so that opening something doesn't wait for a chart or a map. Each is nothing at all when what it's drawn from isn't known.
import { useMemo, useState } from 'preact/hooks';
import { Label, ReadChart, RouteLine, Waiting } from '@inflite/ui';
import type { ItemOf } from '@inflite/contract'; import { wayOf } from '@inflite/fit/route/route.ts';
import { online, useRoute } from '../../data.ts';
import { useRouteLine, useSessionOf } from '../../parts/day-pictures.tsx'; import { mondayOf } from '../../parts/days.ts'; import { usedOf } from '../../parts/fit/workout.ts'; import { homeOf } from '../../parts/home.ts'; import { useLooked } from '../../parts/looked.ts'; import { MapView } from '../../parts/map/map.tsx'; import { height } from '../../parts/words.ts';
import { lineOf } from '../fitness/asked.ts'; import { Large } from '../fitness/bits.tsx'; import { WayMap, useAlong } from '../fitness/routes/shown.tsx'; import { markOf } from '../fitness/week.ts';

/** About as tall as a session's shape, with its clock and what its colours are. */
export const ShapeRoom = () => <Waiting lines={3} label="Drawing the session" />;
/** The whole of a session, in their own watts or pace. (The same answers as useSessionOf's, asked for once: this is only whether they may still come) */
export function SessionShape({ id, day }: { id: string; day: string }) {
  const s = useSessionOf(id, day), look = useLooked(true, 36e5), week = useRoute('fitness.week', homeOf(look) === 'here' ? { query: { from: mondayOf(day) } } : null, { fresh: 600e3 });
  return s ? <Large of={s} n={usedOf(look.data?.numbers)} /> : look.waiting || week.waiting ? <ShapeRoom /> : null;
}
/** Where a route goes, and how high it is along it: a finger along the one moves a spot on the other. */
export function RouteDrawn({ id }: { id: string }) {
  const found = useRouteLine(id), way = useMemo(() => found && wayOf(found.item), [found]), of = useAlong(way); if (!of) return null; const { land, at, to } = of;
  return <><WayMap of={of} fixed />{land && <div><Label>Up and down</Label><ReadChart kind="ground" label="Height along the way" points={land.points} pieces={land.pieces} marks={land.marks} least={60} format={height} summary={land.summary} at={at === null ? undefined : land.indexAt(at)} onAt={(i) => to(land.metresAt(i))} /></div>}</>;
}
/** The outline of something done, when it's been in a list on this device. (An outline's box is a hundred across, all of it filled, and a route's is six hundred, with room round it) */
export function WentDrawn({ id, title }: { id: string; title: string }) { const m = markOf(lineOf(id)?.shape), to = (n: number) => n * 5.5 + 25; return m && <RouteLine d={m.d.replace(/-?[\d.]+/g, (n) => String(to(Number(n))))} w={600} h={600} from={[to(m.from[0]), to(m.from[1])]} label={`Where ${title} went`} />; }
/** A place they've kept. With no connection there may be no map of it, and then where it is in words is enough. */
export function PlaceDrawn({ place: p }: { place: ItemOf<'place'> }) {
  const [reached] = useState(() => online.peek()); return reached ? <MapView label={`Where ${p.title} is`} points={[{ id: p.id, at: [p.data.lat, p.data.lon], kind: 'place', label: p.title }]} view={{ is: 'at', at: [p.data.lat, p.data.lon], zoom: 15 }} use="still" size="card" instead={null} /> : null;
}
