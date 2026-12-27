// Where they've been and where they're going, beside the figures: a map if they want maps, and the line by itself if they don't, or there's
// no connection to fetch one with. While a route's followed it's Following's, which also says when to turn.
import type { Signal } from '@preact/signals';
import { useRef } from 'preact/hooks';
import { bearing, simpler, type Line } from '@inflite/fit/route/line.ts';
import { Empty, RouteLine } from '@inflite/ui';
import { drawn } from '../../screens/fitness/route.ts';
import { Following, type Fix } from '../../screens/fitness/routes/following.tsx';
import { MapView } from '../map/map.tsx';
import { recorder } from './here.ts';
import { useWay } from './reads.ts';

/** (hours of it are thousands of places, a second apart: it's thinned to what can be seen, and again only once there's a good bit more. What's come since is as it was) */
const at = (f: Fix): [number, number] => [f.lat, f.lon];
function useLine(id: string, all: readonly Fix[]): Line { const had = useRef<{ id: string; n: number; line: Line }>({ id: '', n: 0, line: [] }), n = all.length; if (had.current.id !== id || n < had.current.n || n - had.current.n > n / 50) { const line = all.map(at); had.current = { id, n, line: n > 200 ? simpler(line, 3) : line }; } return n > had.current.n ? [...had.current.line, ...all.slice(had.current.n).map(at)] : had.current.line; }
const heading = (all: readonly Fix[]): number | undefined => { const z = all.at(-1), a = all.at(-4); return z && a && (z.speed ?? 0) > 1 ? bearing([a.lat, a.lon], [z.lat, z.lon]) : undefined; };
export function Road({ id, route, on }: { id: string; route?: string; /** it's moving with them */ on: boolean }) {
  const all = recorder.fixes.value, been = useLine(id, all), { way } = useWay(Following ? undefined : route), z = all.at(-1); if (route && Following) return <Following route={route} fixes={recorder.fixes as Signal<Fix[]>} />;
  const d = drawn(way ? way.line : been), instead = d ? <RouteLine {...d} label={way ? `The way of ${way.title}` : 'Where you’ve been'} /> : <Empty title="Finding you">Your line starts once InFlite knows where you are.</Empty>; if (!z && !way) return instead;
  return <MapView label={way ? `Where you are on ${way.title}` : 'Where you are, and where you’ve been'} size="fill" use="open" wanted={!!route} lines={[...(way ? [{ id: 'way', line: way.line, tone: 'way' as const }] : []), { id: 'been', line: been, tone: way ? 'effort4' as const : 'way' as const }]} view={z ? { is: 'follow', turn: on } : { is: 'fit' }} me={z && { at: [z.lat, z.lon], near: z.near, course: heading(all) }} instead={instead} />;
}
/** A finished one, whole. */
export function Went({ fixes, label }: { fixes: readonly Fix[]; label: string }) { const line = useLine(label, fixes), d = drawn(line); return !d ? null : <MapView label={label} size="card" use="still" lines={[{ id: 'been', line }]} view={{ is: 'fit' }} instead={<RouteLine {...d} label={label} />} />; }
