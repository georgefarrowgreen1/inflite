// What goes in a route's page and the planner, on its own over the app as it is: along('weather', { ride }), along('stops'), along('map') and
// along('kept'). `told` is what each was asked to do. It's hands.ts with that more, and never ships.
import './hands.ts';
import { render } from 'preact'; import { useState } from 'preact/hooks';
import { Button, Fold, Frame, Stack, Title } from '@inflite/ui';
import { decode, lengthOf } from '@inflite/fit/route/line.ts'; import type { RouteWay, Stop } from '@inflite/fit/route/route.ts';
import { keptFor, keptMaps, maps } from '../../app/src/parts/map/here.ts'; import { MapView } from '../../app/src/parts/map/map.tsx';
import { KeepMap, KeptMaps, MapHere } from '../../app/src/screens/fitness/routes/keep.tsx'; import { Stops, stopPoints } from '../../app/src/screens/fitness/routes/stops.tsx'; import { RideWeather } from '../../app/src/screens/fitness/routes/weather.tsx';

interface Asked { line: string; id?: string; title?: string; ride?: string; minutes?: number; plan?: boolean; fixed?: boolean; through?: boolean; stops?: Stop[] }
const tell = (x: unknown) => { globalThis.told.push(x); };
const wayFrom = ({ line, title = 'Round the moor', stops }: Asked): RouteWay => { const l = decode(line); return { title, line: l, heights: null, distance: Math.round(lengthOf(l)), climb: 260, ...(stops?.length ? { stops } : {}) }; };
const views = {
  weather: (a: Asked) => <Stack><Title title="Round the moor" /><Fold label="The weather along it" open onToggle={() => {}}><RideWeather way={wayFrom(a)} minutes={a.minutes ?? 100} ride={a.ride} onPlan={a.plan ? tell : undefined} /></Fold></Stack>,
  stops(a: Asked) { const [stops, set] = useState<Stop[]>(a.stops ?? []), way = wayFrom({ ...a, stops }); return <Stack><Title title="Round the moor" /><Fold label="Places to stop" open onToggle={() => {}}><Stops way={way} onStops={a.fixed ? undefined : (all, said) => { set(all); tell({ stops: all, said }); }} onThrough={a.through ? tell : undefined} onFound={(f) => { globalThis.found = stopPoints(f).map((p) => p.label); }} /></Fold></Stack>; },
  map(a: Asked) { const way = wayFrom(a), id = a.id ?? 'r1', [open, set] = useState(false); return <Stack><Title title={way.title} end={<Button onClick={() => set(true)}>Keep the map</Button>} /><MapView wanted label="A loop on the moor" lines={[{ id: 'way', line: way.line }]} view={{ is: 'fit' }} use="open" size="card" kept={keptFor(id)} instead="No map" /><MapHere id={id} title={way.title} line={way.line} />{open && <KeepMap id={id} title={way.title} line={way.line} onClose={() => set(false)} />}</Stack>; },
  kept: () => <Stack><Title title="Storage" /><KeptMaps /></Stack>,
};
function along(view: keyof typeof views, asked: Asked) { globalThis.told = []; globalThis.found = []; const V = views[view]; render(<Frame place="day"><V key={JSON.stringify([view, asked])} {...asked} /></Frame>, document.querySelector('#app')!); }
declare global { var along: (view: 'weather' | 'stops' | 'map' | 'kept', asked: Asked) => void; var told: unknown[]; var found: string[]; var kept: { maps: typeof maps; here: typeof keptMaps } }
globalThis.along = along; globalThis.kept = { maps, here: keptMaps };
