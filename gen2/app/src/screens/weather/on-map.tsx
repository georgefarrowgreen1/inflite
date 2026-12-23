// What the buttons on the rain map open: what a warning says, and who made the map.
import { Button, Facts, Label, Level, Line, Row, Rows, Sheet, Stack, Text } from '@inflite/ui';
import type { Warning } from '../../parts/rain-map.ts';
import { LEVELS, spanOf, type Fcast } from '../../parts/sky.ts';

/** `f`: the forecast the map's for, which has the whole of a warning when it's for the same place. */
export function WarningsHere({ all, f, now, onClose }: { all: Warning[]; f: Fcast; now: number; onClose: () => void }) {
  const one = all.length === 1; return <Sheet title={one ? all[0]!.title : 'Warnings here'} onClose={onClose}><Stack gap={6}>{all.map((w) => { const full = f.warnings.find((x) => x.id ? x.id === w.id : x.title === w.title && x.from === w.from); return <Stack key={w.id}>{!one && <Text as="h3" size={4} strong>{w.title}</Text>}
    <Line gap={2}><Level of={w.level}>{LEVELS[w.level].name}</Level><Text as="span" strong>{spanOf(w, f.zone, now)}</Text></Line><Text>{LEVELS[w.level].means}</Text>{full?.text && <Text>{full.text}</Text>}{full?.advice && <Text>{full.advice}</Text>}
    {(full?.area ?? w.issuer) && <Facts items={[...(full?.area ? [['Where', full.area] as [string, string]] : []), ...(w.issuer ? [['From', w.issuer] as [string, string]] : [])]} />}{w.url && <Line><Button href={w.url} label={one ? undefined : `Open it at ${w.issuer ?? 'where it came from'}: ${w.title}`}>{w.issuer ? `Open it at ${w.issuer}` : 'Open it where it came from'}</Button></Line>}</Stack>; })}</Stack></Sheet>;
}
const MADE: [string, [name: string, what: string, at: string][]][] = [
  ['The rain and the forecast', [['RainViewer', 'Rain radar', 'https://www.rainviewer.com/'], ['Open-Meteo', 'Forecasts. CC BY 4.0', 'https://open-meteo.com/']]],
  ['Official warnings', [['MeteoAlarm, EUMETNET', 'Europe’s weather services. CC BY 4.0', 'https://meteoalarm.org/'], ['National Weather Service', 'The United States', 'https://www.weather.gov/'], ['Environment Agency', 'Floods in England. Open Government Licence', 'https://environment.data.gov.uk/flood-monitoring/doc/reference']]],
  ['The map', [['© OpenStreetMap contributors', 'What’s on it. ODbL', 'https://www.openstreetmap.org/copyright'], ['OpenFreeMap', 'Serves it', 'https://openfreemap.org/'], ['© OpenMapTiles', 'Its layers. CC BY 4.0', 'https://www.openmaptiles.org/'], ['Natural Earth', 'The shape of the land. Public domain', 'https://www.naturalearthdata.com/'], ['MapLibre', 'Draws it. BSD-3-Clause', 'https://maplibre.org/'], ['Leaflet', 'Draws it in older browsers. BSD-2-Clause', 'https://leafletjs.com/']]],
];
export const WhoMadeIt = ({ onClose }: { onClose: () => void }) => <Sheet title="Where the map comes from" onClose={onClose}><Stack gap={5}>{MADE.map(([part, all]) => <div key={part}><Label>{part}</Label><Rows>{all.map(([name, what, at]) => <Row key={name} wrap title={name} detail={what} href={at} />)}</Rows></div>)}</Stack></Sheet>;
