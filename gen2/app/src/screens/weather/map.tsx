// The rain map, for the place its address says: the rain, the other places someone keeps, and official warnings with where they cover.
import { useEffect, useRef, useState } from 'preact/hooks';
import { Detail, Empty, RainMap, Text, Waiting, WarningChip } from '@inflite/ui';
import { online, useRoute } from '../../data.ts';
import { go, useTitle, type ScreenProps } from '../../router.ts';
import { useNow } from '../../parts/now.ts';
import { asOf, found as foundAt, spotHref, type Fcast } from '../../parts/sky.ts';
import { Failed } from '../../parts/state.tsx';
import { allFound, heard, hereSays, hereSoFar, LATELY, rainMap, stillOn, tell, whole, type Found, type OnMap } from '../../parts/rain-map.ts';
import { WhoMadeIt } from './credits.tsx';
import { WarningsHere } from './on-map.tsx';
import { asking, useKept, useSpot } from './places.tsx';
import { uncheckedSaid } from './telling.ts';
import { units } from './units.tsx';

const to2 = (n: number) => Math.round(n * 100) / 100;
export function TheMap({ query }: ScreenProps) {
  const u = units.value, kept = useKept(), { spot } = useSpot(query, kept.all), of = useRoute('weather.get', asking(spot, u)), { now } = useNow(), last = useRef<Fcast | undefined>(undefined);
  // (going to another place, the map stays where it is until it has that place's forecast, and then glides over)
  if (of.data) last.current = of.data; else if (of.error && !of.waiting) last.current = undefined; const f = last.current && asOf(last.current, now); useTitle(f && `Rain map around ${f.place}`);
  // (warnings are for the middle of the map, wherever it's been moved to)
  const [middle, moved] = useState<{ lat: number; lon: number } | null>(null), [open, show] = useState<'warnings' | 'made' | null>(null), at = middle ?? f, ask = at && { lat: to2(at.lat), lon: to2(at.lon) }, w = useRoute('weather.warnings', ask ? { query: ask } : null, { every: 5 * 60e3, keep: false, hold: true });
  // (until this middle's own answer comes, the last one's says whether InFlite reads warnings about here, and nothing of what's in force. One that can't be had again is good for half an hour)
  const own = w.at ? w.data : undefined, lost = !!w.error && (!own || now - w.at > LATELY), found = useRef<Found>(new Map()).current, about = own ?? (w.error ? undefined : w.data); if (ask && own && !w.stale) heard(found, ask, w.at, own);
  const here = own && whole(own) ? stillOn(own.warnings, now) : ask ? hereSoFar(found, ask, now) : [], on: OnMap | undefined = f && { f, u, warnings: allFound(found, now), others: kept.all.map((p) => ({ label: p.label, lat: p.lat, lon: p.lon, now: p.now, open: () => go(spotHref(p.home ? {} : p.id ? { place: p.id } : { ...foundAt({ lat: p.lat, lon: p.lon }), label: p.label }, 'map')) })) };
  // (as the page beside it has it: when a newer forecast comes, and when the hour turns)
  ((globalThis as any).zz ??= []).push(`${Math.round(performance.now())} drew on=${!!on} kept=${kept.all.length} ${kept.all.map((p) => p.label).join('|')}`); useEffect(() => { if (on) tell(on); }); useEffect(() => () => tell(null), []); useEffect(() => { if (open === 'warnings' && !here.length) show(null); }, [open, here.length]);
  if (!online.value) return <Detail title="Rain map"><Empty title="You’re offline">The map needs a connection.</Empty></Detail>; if (!f || !on) return of.error && !of.waiting ? <Failed error={of.error} what="The map" onRetry={() => { void of.refresh(); }} /> : <Waiting lines={3} label="Opening the map" />;
  // (what's falling now is the radar's to say, and the page this came from says so when the forecast thinks otherwise. The map's drawn for one set of units)
  return <Detail title="Rain map">
    <RainMap key={`${u.temp}${u.speed}${u.distance}`} start={(card, light) => rainMap(card, on, light, { moved, credits: () => show('made') })} over={here[0] && <WarningChip of={here[0].level} onClick={() => show('warnings')}>{hereSays(here, f.zone, now)}</WarningChip>} />
    {about && !about.covered ? <Text size={2} tone="mut">InFlite doesn’t read official warnings for this part of the map.</Text> : (lost || own?.checked === false) && <Text size={2} tone="mut">{uncheckedSaid(lost ? undefined : own?.unread, here.length > 0)}</Text>}
    {open === 'warnings' && here.length > 0 && <WarningsHere all={here} f={f} now={now} onClose={() => show(null)} />}{open === 'made' && <WhoMadeIt onClose={() => show(null)} />}</Detail>;
}
