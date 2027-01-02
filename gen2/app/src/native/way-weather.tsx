// The weather along a route in the app's own look (from 14): the web's own asks for it and does whatever's done (../screens/fitness/routes/weather.tsx), and what one time to leave would be like is a part of the app's own (near-way.ts).
import { useLayoutEffect, useMemo } from 'preact/hooks';
import { Sheet } from '@inflite/ui';
import type { RouteWay } from '@inflite/fit/route/route.ts';
import { RideWeather, type Starts } from '../screens/fitness/routes/weather.tsx';
import { instantOn, units } from '../parts/words.ts';
import { first, keepOwn } from './near-over.ts';
import { wayPart } from './near-way.ts';

const NAME = 'way';
function Drawn({ x, heights }: { x: Starts; heights?: number[] }) {
  const { riding, range, at, own, mine, busy, go, look } = x, day = riding.along.day, zone = riding.along.zone, u = units.value;
  const part = useMemo(() => wayPart({ riding, range, at, mine, busy, goes: !!go, instant: (t) => Date.parse(instantOn(zone, day, t)), u, ...(own ? { own } : {}), ...(heights ? { heights } : {}) }), [riding, range.first, range.last, at, own, mine, busy, !go, u, heights]);
  useLayoutEffect(() => keepOwn(NAME, { set: first({ id: 'way', k: 'nearWay', ...part }), does: { 'way:go': (time) => { if (time && part.starts.some((s) => s.time === time)) go?.(time); }, 'way:at': (time) => { if (time && part.starts.some((s) => s.time === time)) look(time); } } }));
  // (the number has it read again when any of it's changed)
  return <span data-near={NAME} data-n={`${day} ${at} ${part.starts.length} ${busy} ${riding.along.updated ?? ''} ${riding.busy.length}`} hidden />;
}
export function WayWeather({ way, minutes, ride, onPlan }: { way: RouteWay; minutes: number; ride?: string; onPlan?: (starts: string) => void }) {
  return <div data-shape="f"><RideWeather way={way} minutes={minutes} {...(ride ? { ride } : {})} {...(onPlan ? { onPlan } : {})} draw={(x) => <Drawn x={x} {...(way.heights ? { heights: way.heights } : {})} />} /></div>;
}
/** It over the page of a route. */
export function WaySheet({ name, onClose, ...way }: Parameters<typeof WayWeather>[0] & { name: string; onClose: () => void }) { return <Sheet of="" title={name} onClose={onClose}><WayWeather {...way} /></Sheet>; }
