// What an answer shows: a day as its light goes, or where a ride went, on its map.
import { useMemo } from 'preact/hooks';
import { AskRibbon, RouteLine } from '@inflite/ui';
import { decode } from '@inflite/fit/route/line.ts';
import { useRoute } from '../../data.ts';
import { MapView } from '../../parts/map/map.tsx';
import { drawn } from '../fitness/route.ts';
import type { Show } from './ribbon.ts';

/** The lake in a day's lights: tools/build.mjs puts its address here, and it's asked for once there's a day to draw. */
declare const LAKE_STRIP: string | undefined; const LAKE = typeof LAKE_STRIP === 'string' ? LAKE_STRIP : undefined;
export const Shown = ({ of, say }: { of: Show; /** all of the answer, in words */ say: string }) => of.is === 'way' ? <Way id={of.id} title={of.title} /> : <AskRibbon src={LAKE} label={say} from={of.from} to={of.to} days={of.days} foot={of.foot} />;
/** Nothing at all until its line is here, or for one that has none: what's said of it stands by itself. */
function Way({ id, title }: { id: string; title: string }) {
  const got = useRoute('fitness.activity', { params: { id } }), at = got.data?.line, line = useMemo(() => at ? decode(at) : [], [at]), box = line.length > 1 ? drawn(line) : null, label = `Where ${title} went`;
  return box ? <MapView label={label} lines={[{ id: 'way', line }]} view={{ is: 'fit' }} use="still" size="card" instead={<RouteLine {...box} label={label} />} /> : null;
}
