// The route of a session or a ride: which one it has, whether it may be given another, and giving it one. Used by the web's page of it (used.tsx), and by the app's own (../../../native/session-page.tsx), so that they go by the same.
import { say } from '@inflite/ui';
import type { Item } from '@inflite/contract';
import { did, failed, items, useItem } from '../../../data.ts'; import { useWhyNot } from '../../../parts/where.tsx';
import { isRoute, type RouteItem } from './keeping.ts';

export type Ridden = Extract<Item, { type: 'activity' }>;
/** `route`: the one it has, where that's here. `may`: it's still to come, and theirs to change. Null for one that's indoors, or isn't on the ground, or has been done without a route. */
export function useRouteOf(by: string): { ride: Ridden; route: RouteItem | null; may: boolean } | null {
  const { item } = useItem(by), ride = item?.type === 'activity' ? item : null, { item: has } = useItem(ride?.data.route ?? null), fixed = useWhyNot(ride); if (!ride || ride.data.indoor || !['ride', 'run', 'walk'].includes(ride.data.sport)) return null;
  const route = isRoute(has) && !has.sealed ? has : null, may = !!ride.data.planned && !ride.data.done && !fixed; return ride.data.route && has === undefined || !route && !may ? null : { ride, route, may };
}
/** Gives it this one, in place of any it had. */
export function giveRoute(ride: Ridden, r: RouteItem): void { try { did(`“${ride.title}” goes round “${r.title}” now`, items.change(ride.id, { data: { route: r.id }, links: [...new Set([...ride.links.filter((x) => x !== ride.data.route), r.id])] })); } catch (e) { say(failed(e).message); } }
