// A route to look at: the map, its figures, and the lie of the land under it, joined, so that a finger along one moves a spot along the
// other. The route's own page and what's brought in from a file are both drawn with these.
import { useEffect, useMemo, useState } from 'preact/hooks';
import { Button, Figure, Figures, Label, ReadChart, Row, Rows, RouteLine, Stack, Text } from '@inflite/ui';
import type { MapPoint, MapProps } from '@inflite/ui/map/map.tsx';
import { minutesOf, type Pace } from '@inflite/fit/route/climb.ts'; import type { RouteWay } from '@inflite/fit/route/route.ts';
import { useRoute } from '../../../data.ts'; import { MapView } from '../../../parts/map/map.tsx'; import { distance, height, lengthName } from '../../../parts/words.ts';
import { climbName, climbSaid, drawn, groundSaid, landOf, lineSaid, madeSaid, metresAlong, piecesOf, pointsOf, roadsSaid, spotOn, type Land } from '../route.ts';

/** Their own usual speeds, for how long one's likely to take. Nothing until it's known, or with too few rides to say. */
export const usePace = (): Pace | undefined => useRoute('fitness.get', {}, { fresh: 36e5 }).data?.pace;
export interface Along { way: RouteWay; along: number[]; land: Land | null; /** how far along whoever's looking has got, in metres; null until they touch either */ at: number | null; to(metres: number | null): void }
/** What the map and the chart share. Null while there's no way yet, as in the planner. */
export function useAlong(way: RouteWay): Along; export function useAlong(way: RouteWay | null): Along | null;
export function useAlong(way: RouteWay | null): Along | null { const along = useMemo(() => way && metresAlong(way), [way]), land = useMemo(() => way && landOf(way), [way]), [at, to] = useState<number | null>(null); useEffect(() => to(null), [way?.line]); return way && along && { way, along, land, at, to }; }

/** The map, which is a picture until it's opened. `points`: more to show on it than its own places. */
export function WayMap({ of: { way, along, at, to }, points, kept, fixed, credit }: { of: Along; points?: MapPoint[]; kept?: MapProps['kept']; /** only ever a picture, as in a sheet */ fixed?: boolean; /** says who found the way, where WayCredit isn't under it */ credit?: boolean }) {
  const [open, set] = useState(false), lines = useMemo(() => [{ id: 'way', line: way.line, pieces: piecesOf(way, along) }], [way, along]), own = useMemo(() => pointsOf(way), [way]), box = useMemo(() => drawn(way.line), [way.line]), said = lineSaid(way.line, way.distance, way.climb);
  return <MapView label={said} lines={lines} points={points?.length ? [...own, ...points] : own} view={{ is: 'fit' }} use={open ? 'open' : 'still'} onOpen={fixed ? undefined : () => set(true)} size="card" cursor={at === null ? undefined : spotOn(way, at, along)} onHover={(_, i) => { if (i !== null) to(along[i] ?? null); }} kept={kept} credit={credit && credited(way) ? 'Routes by BRouter' : undefined} instead={box && <RouteLine {...box} label={said} />} />;
}
const credited = (way: RouteWay) => way.made === 'planned' || way.made === 'older';
/** How far, how high, and about how long. */
export function WayFigures({ way }: { way: RouteWay }) { const pace = usePace(); return <Figures><Figure value={distance(way.distance)} main>distance</Figure><Figure value={way.climb === null ? 'Not known' : height(way.climb)}>climbing</Figure><Figure value={lengthName(minutesOf(way.distance, way.climb, way.by, pace))}>{pace?.road || pace?.offroad ? 'at your usual pace' : 'roughly'}</Figure></Figures>; }
/** Up and down, what it's on, and where it's on main roads. */
export function WayLand({ of: { way, land, at, to } }: { of: Along }) {
  const said = [groundSaid(way), roadsSaid(way), madeSaid(way.made)].filter(Boolean).join(' ');
  return <Stack gap={3}>{land ? <div><Label>Up and down</Label><ReadChart kind="ground" label="Height along the way" points={land.points} pieces={land.pieces} marks={land.marks} least={60} format={height} summary={land.summary} at={at === null ? undefined : land.indexAt(at)} onAt={(i) => to(land.metresAt(i))} table={{ head: ['How far in', 'Height and ground'] }} /></div> : <Text size={2} tone="mut">How high it goes isn’t known, so there’s no picture of its hills.</Text>}
    {said && <Text size={2}>{said}</Text>}</Stack>;
}
/** Its climbs in order. Pressing one goes to where it begins, on the chart and the map. */
export const WayClimbs = ({ of: { land, to } }: { of: Along }) => !land?.climbs.length ? null : <Rows>{land.climbs.map((c, i) => <Row key={c.from} wrap title={`Climb ${i + 1}, ${climbName(c)}`} detail={climbSaid(c)} onOpen={() => to(c.from)} />)}</Rows>;
/** Whose roads they are, and who found the way. */
export const WayCredit = ({ way }: { way: RouteWay }) => credited(way) ? <Text size={1} tone="mut">© OpenStreetMap contributors. Routes by BRouter.</Text> : null;
/** For one that only says how long it is. */
export const NoLine = ({ metres, said }: { metres?: number; /** what is known */ said: string }) => <Stack gap={3}>{said && <Text strong>{said}</Text>}<Text>Only how long it is was kept, not where it goes, so there’s no line to draw.</Text>{!!metres && metres >= 1000 && metres <= 300_000 && <div><Button glyph="route" href={`/fitness/routes/new?km=${Math.round(metres / 1000)}`}>Plan one as long</Button></div>}</Stack>;
