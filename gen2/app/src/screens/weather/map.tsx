// The rain map, for the place its address says.
import { useEffect } from 'preact/hooks';
import { Detail, Empty, RainMap, Waiting } from '@inflite/ui';
import { online, useRoute } from '../../data.ts';
import { useTitle, type ScreenProps } from '../../router.ts';
import { useNow } from '../../parts/now.ts';
import { asOf, warmth } from '../../parts/sky.ts';
import { Failed } from '../../parts/state.tsx';
import { mark, rainMap } from '../../parts/rain-map.ts';
import { asking, useKept, useSpot } from './places.tsx';
import { units } from './units.tsx';

export function TheMap({ query }: ScreenProps) {
  const kept = useKept(), { spot } = useSpot(query, kept.all), of = useRoute('weather.get', asking(spot, units.value)), { now } = useNow(), f = of.data && asOf(of.data, now), warm = f && warmth(f.now.temp, units.value); useTitle(f && `Rain map around ${f.place}`);
  // (as the page beside it has it: when a newer forecast comes, and when the hour turns)
  useEffect(() => { if (f) mark(f, units.value); }, [warm]);
  if (!online.value) return <Detail title="Rain map"><Empty title="You’re offline">The map needs a connection.</Empty></Detail>; if (!f) return of.error && !of.waiting ? <Failed error={of.error} what="The map" onRetry={() => { void of.refresh(); }} /> : <Waiting lines={3} label="Opening the map" />;
  // (what's falling now is the radar's to say, and the page this came from says so when the forecast thinks otherwise)
  return <Detail title="Rain map" lead={`Around ${f.place}.`} from="Radar from RainViewer, and Open-Meteo’s forecast after that."><RainMap key={`${f.lat},${f.lon}`} start={(card, light) => rainMap(card, f, units.value, light)} /></Detail>;
}
