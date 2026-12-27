// Whose weather, warnings and map these are: a press away, so that the page has only the weather on it.
import { useState } from 'preact/hooks';
import { AboutButton, Label, Row, Rows, Sheet, Stack, Text } from '@inflite/ui';
import type { Fcast } from '../../parts/sky.ts';
import { ago } from '../../parts/words.ts';

const MADE: [string, [name: string, what: string, at: string][]][] = [
  ['The rain and the forecast', [['RainViewer', 'Rain radar', 'https://www.rainviewer.com/'], ['Open-Meteo', 'Forecasts. CC BY 4.0', 'https://open-meteo.com/']]],
  ['Official warnings', [['MeteoAlarm, EUMETNET', 'Europe’s weather services. CC BY 4.0', 'https://meteoalarm.org/'], ['National Weather Service', 'The United States', 'https://www.weather.gov/'], ['Environment Agency', 'Floods in England. Open Government Licence', 'https://environment.data.gov.uk/flood-monitoring/doc/reference']]],
  ['The map', [['© OpenStreetMap contributors', 'What’s on it. ODbL', 'https://www.openstreetmap.org/copyright'], ['OpenFreeMap', 'Serves it', 'https://openfreemap.org/'], ['© OpenMapTiles', 'Its layers. CC BY 4.0', 'https://www.openmaptiles.org/'], ['Natural Earth', 'The shape of the land. Public domain', 'https://www.naturalearthdata.com/'], ['MapLibre', 'Draws it. BSD-3-Clause', 'https://maplibre.org/'], ['Leaflet', 'Draws it in older browsers. BSD-2-Clause', 'https://leafletjs.com/']]],
];
const Made = ({ of }: { of: typeof MADE }) => <>{of.map(([part, all]) => <div key={part}><Label>{part}</Label><Rows>{all.map(([name, what, at]) => <Row key={name} wrap title={name} detail={what} href={at} />)}</Rows></div>)}</>;
export const WhoMadeIt = ({ onClose }: { onClose: () => void }) => <Sheet title="Where the map comes from" onClose={onClose}><Stack gap={5}><Made of={MADE} /></Stack></Sheet>;
const inside = (s: string) => s.replace(/^(Just|Yesterday)/, (c) => c.toLowerCase()).replace(/^(\d\d:\d\d)$/, 'at $1');
/** At the foot of a forecast. What it opens says as well how old that is, and that there are no warnings where they've been looked for and there are none. */
export function WhoseWeather({ f, now }: { f: Fcast; now: number }) {
  const [open, set] = useState(false); return <><AboutButton label="Where the weather comes from" onClick={() => set(true)} />
    {open && <Sheet title="Where the weather comes from" onClose={() => set(false)}><Stack gap={5}><Text>{`${f.credit}. Worked out ${inside(ago(f.updated, now, f.zone))}.${f.covered && f.checked && !f.warnings.length ? ' No official warnings are in force here.' : ''}`}</Text><Made of={MADE.slice(0, 2)} /></Stack></Sheet>}</>;
}
