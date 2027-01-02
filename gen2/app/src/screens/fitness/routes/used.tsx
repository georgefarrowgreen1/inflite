// The route of a session or a ride, where that's shown: a map of it and the way to it, or how to give it one.
import type { ComponentType } from 'preact';
import { useMemo, useState } from 'preact/hooks';
import { Button, Label, Line, Sheet, Stack, Text } from '@inflite/ui';
import { wayOf } from '@inflite/fit/route/route.ts';
import { routeSaid } from '../route.ts';
import type { RouteItem } from './keeping.ts'; import { RouteRows, useKept } from './rows.tsx'; import { WayMap, useAlong } from './shown.tsx'; import { giveRoute, useRouteOf } from './used-by.ts';
import { SheetIs } from '../../../parts/sheet-is.tsx';

/** `by`: the session's or the ride's own id. Nothing for one that's indoors, or isn't on the ground, or has been done without a route. */
export const Used: ComponentType<{ by: string }> | null = ({ by }) => {
  const of = useRouteOf(by), [choosing, choose] = useState(false); if (!of) return null; const { ride, route, may } = of, use = (r: RouteItem) => { choose(false); giveRoute(ride, r); };
  const ways = may && <Line gap={2}><Button glyph="route" href={`/fitness/routes/new?for=${encodeURIComponent(by)}`}>{route ? 'Plan another' : 'Plan a route for it'}</Button><Button kind="plain" onClick={() => choose(true)}>{route ? 'Use a different one' : 'Use one you have'}</Button></Line>;
  return <div><Label end={route && <Button kind="plain" href={`/fitness/routes/${encodeURIComponent(route.id)}`}>Open it</Button>}>{route ? route.title : 'A route for it'}</Label><Stack gap={3}>{route ? <Shown item={route} /> : <Text size={2} tone="mut">{ride.data.route ? 'The route it had isn’t here any more.' : 'See where you’ll go, the hills and the wind before you set off.'}</Text>}{ways}</Stack>{choosing && <PickRoute now={route?.id} onPick={use} onClose={() => choose(false)} />}</div>;
};
function Shown({ item }: { item: RouteItem }) { const way = useMemo(() => wayOf(item), [item]); return way ? <><Only way={way} /><Text size={2} tone="mut">{routeSaid(way)}</Text></> : <Text size={2} tone="mut">{routeSaid(item.data) || 'Nothing’s known of where it goes.'}</Text>; }
const Only = ({ way }: { way: NonNullable<ReturnType<typeof wayOf>> }) => <WayMap of={useAlong(way)} />;
/** One of those they've kept. */
export function PickRoute({ now, onPick, onClose }: { now?: string; onPick: (r: RouteItem) => void; onClose: () => void }) {
  const kept = useKept(); return <Sheet title="Which route?" onClose={onClose}><SheetIs a="i" /><RouteRows of={kept.all?.filter((i) => i.id !== now) ?? null} ready={kept.ready} onPick={onPick} none={<Text tone="mut">{now ? 'You haven’t kept any others yet.' : 'You haven’t kept any routes yet.'}</Text>} /></Sheet>;
}
