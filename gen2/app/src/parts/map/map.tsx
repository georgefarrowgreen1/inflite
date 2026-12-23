// A map on a screen. Nothing of it is fetched until it's near enough to be seen and the person wants maps: they're asked first unless they've
// said otherwise in Settings, since fetching one tells OpenFreeMap roughly where they're looking. Then it's @inflite/ui/map/map.tsx, with ./engine.ts.
//   <MapView label="Loop from Whitby" lines={[{ id: 'way', line }]} view={{ is: 'fit' }} use="still" onOpen={…} size="card" instead={<RouteLine … />} />
import { useEffect, useState } from 'preact/hooks';
import { MapAsk, MapLost, MapPlace } from '@inflite/ui';
import type { LandMap, MapProps } from '@inflite/ui/map/map.tsx';
import { useRoute } from '../../data.ts';
import { engine } from './engine.ts';

let part: typeof LandMap | undefined; const fetched = async () => part ??= (await import('@inflite/ui/map/map.tsx')).LandMap;
/** `wanted`: coming here was asking for a map (planning a route, following one), so nobody's asked again. */
export function MapView({ wanted, ...p }: MapProps & { wanted?: boolean }) {
  const [yes, say] = useState(false), mine = useRoute('fitness.get', wanted || yes ? null : {}, { fresh: 36e5 }), maps = wanted || yes ? 'now' : mine.data?.settings.maps ?? (mine.waiting ? undefined : 'ask');
  const [near, set] = useState(false), [Part, have] = useState<typeof LandMap | undefined>(() => part), [lost, lose] = useState(false), [tried, again] = useState(false), go = maps === 'now' && near && !Part && !lost;
  useEffect(() => { if (!go) return; let gone = false; fetched().then((P) => { if (!gone) have(() => P); }, () => { if (!gone) lose(true); }); return () => { gone = true; }; }, [go]);
  useEffect(() => { if (!lost) return; const back = () => lose(false); addEventListener('online', back); return () => removeEventListener('online', back); }, [lost]);
  if (maps === 'ask') return <MapAsk onShow={() => { set(true); say(true); }}>{p.instead}</MapAsk>;
  // (whatever comes in place of 'Show the map' has the keys, as that had. Some browsers don't ask again for a part that didn't come: 2.1's load() is for that)
  if (lost) return p.size === 'row' ? <>{p.instead}</> : <MapLost take={yes || tried} onAgain={() => { again(true); lose(false); }}>{p.instead}</MapLost>; if (!Part || !near || maps !== 'now') return <MapPlace size={p.size} onNear={maps === 'now' && !near ? () => set(true) : undefined} opening={near && maps === 'now'} take={yes || tried ? p.label : undefined} />;
  return <Part {...p} engine={engine} pressed={yes || tried} />;
}
