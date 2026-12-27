// The weather for one place: what matters now, the next hours to read exactly, the days, warnings, and how sure any of it is.
// Open to someone who isn't signed in. An address says where: /weather is home, ?place= a saved one, ?lat=&lon=&label= a spot,
// and ?item= the event or trip it's wanted for. /weather/day/2026-12-26 is one day of it, beside the rest, and ?warning= opens a
// warning over it, from a notice.
// Each part is a file in weather/.
import type { ScreenProps } from '../router.ts';
import { OneDay } from './weather/day.tsx';
import { TheMap } from './weather/map.tsx';
import { Whole } from './weather/whole.tsx';

// (a warning's only a sheet over the page, so opening or shutting one doesn't draw it all again)
const where = ({ warning: _, ...q }: Record<string, string>) => JSON.stringify(q);
export default function Weather(p: ScreenProps) { return p.params.day ? <OneDay {...p} /> : p.params.map ? <TheMap {...p} /> : <Whole key={where(p.query)} {...p} />; }
