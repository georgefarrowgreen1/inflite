// Where a trip goes, in a sheet: each route as its own line, and each place by name with a way to it. The web's page has them on a map (../screens/trip.tsx), which is drawn in 3D and so can't be handed to the app.
import type { Item } from '@inflite/contract';
import { RouteLine, Row, Rows, Sheet, Stack, Text } from '@inflite/ui';
import { decode } from '@inflite/fit/route/line.ts';
import { hrefOf } from '../parts/kinds.ts';
import type { Trip } from '../parts/trip.ts';
import { drawn, lineSaid } from '../screens/fitness/route.ts';

export default function TripMap({ trip, linked, onClose }: { trip: Trip; linked: Item[]; onClose: () => void }) {
  const places = linked.flatMap((x) => x.type === 'place' && !x.sealed ? [x] : []), routes = linked.flatMap((x) => { if (x.type !== 'document' || x.sealed || x.data.kind !== 'route' || !x.data.line) return []; const line = decode(x.data.line), pic = drawn(line); return pic ? [{ x, line, pic }] : []; });
  return <Sheet title={`Where “${trip.title}” goes`} onClose={onClose}><Stack gap={5}>{places.length > 0 && <Rows>{places.map((x) => <Row key={x.id} title={x.title} detail={x.data.address} href={hrefOf(x)} />)}</Rows>}
    {routes.map(({ x, line, pic }) => { const said = lineSaid(line, x.data.distance ?? 0, x.data.climb ?? 0); return <Stack key={x.id} gap={2}><RouteLine {...pic} label={said} /><Rows><Row title={x.title} detail={said} href={hrefOf(x)} /></Rows></Stack>; })}{!places.length && !routes.length && <Text>There’s nothing with a place on it yet.</Text>}</Stack></Sheet>;
}
