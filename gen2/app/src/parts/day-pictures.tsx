// What a line of a day is drawn with, fetched and drawn: a session's shape, from its week in Fitness, and the outline of the route it's on, from this device's own copy. Only ever brought
// by `load` from a list of days (./item.tsx), so that nothing of it is in the first load; a page that opens beside one may import what's here.
import { useMemo } from 'preact/hooks';
import { PictureRoom, RouteLine, Shape, Tile } from '@inflite/ui';
import type { Fitness, ItemOf, Session } from '@inflite/contract';
import { lengthOf, type Line } from '@inflite/fit/route/line.ts';
import { useItem, useRoute } from '../data.ts';
import { lineSaid, markOf } from '../screens/fitness/route.ts';
import { expects, lineOf, routeOf, sessionIn, shapeSaid } from './day-pictures.ts'; import { mondayOf } from './days.ts'; import { drawnOf, levelsFor, sizeOf, usedOf } from './fit/workout.ts'; import { homeOf } from './home.ts'; import { glyphOf, type Moment } from './kinds.ts'; import { useLooked } from './looked.ts';

const MINUTES = 60e3;
/** The session behind something in the diary, with what's known of them, and whether it may still come. Its week is asked for once, however many of it are on the page. (It only looks:
 *  someone who's never opened Fitness doesn't have it opened for them by a day) */
function useSession(id: string | null | undefined, day: string | null | undefined): { session: Session | null; fit?: Fitness; waiting: boolean } {
  const on = !!id && !!day, look = useLooked(on, 60 * MINUTES), here = homeOf(look) === 'here', week = useRoute('fitness.week', on && here ? { query: { from: mondayOf(day) } } : null, { fresh: 10 * MINUTES }), session = useMemo(() => id ? sessionIn(week.data, id) : null, [week.data, id]);
  return { session, fit: look.data, waiting: !session && (look.waiting || week.waiting) };
}
/** The session behind something in the diary, with its steps, once it's known; null when there's none. `day` is YYYY-MM-DD. */
export const useSessionOf = (id: string | null | undefined, day: string | null | undefined): Session | null => useSession(id, day).session;
/** The line of a route in this device's store, decoded, or null. */
export function useRouteLine(route: string | null | undefined): { line: Line; item: ItemOf<'document'> } | null { const { item } = useItem(route ?? null); return useMemo(() => lineOf(item), [item]); }

/** Its outline, as large as a tile. */
function Outline({ of: { line, item } }: { of: { line: Line; item: ItemOf<'document'> } }) {
  const d = useMemo(() => markOf(line), [line]); return d && <RouteLine {...d} size="mark" label={lineSaid(line, item.data.distance ?? lengthOf(line), item.data.climb ?? null)} />;
}
/** A planned session: how it goes, and where. Nothing at all when neither's known, and its room while it may still come. `small`: the one or the other, at the end of a row. */
export function Training({ of: m, day, small }: { of: Pick<Moment, 'item' | 'title'>; day: string; small?: boolean }) {
  const { session: s, fit, waiting } = useSession(m.item, day), { item } = useItem(m.item ?? null), way = useRouteLine(routeOf(item)), n = usedOf(fit?.numbers), steps = useMemo(() => s ? drawnOf(s.workout, n) : [], [s, fit]);
  const shape = s && steps.length > 0 ? <Shape small label={shapeSaid(s.workout.name, sizeOf(s.is, s.sport), steps, levelsFor(s.sport))} levels={levelsFor(s.sport)} steps={steps} /> : waiting && expects(m) ? <PictureRoom small={small} /> : null;
  return shape || way ? <>{shape}{way && !(small && shape) && <Outline of={way} />}</> : null;
}
/** What stands before something done: the outline of the route it was on, when this device has it, and its sort when it hasn't. */
export function Went({ of: m }: { of: Moment }) { const { item } = useItem(m.item ?? null), way = useRouteLine(routeOf(item)), d = useMemo(() => way && markOf(way.line), [way]); return d ? <RouteLine {...d} size="mark" /> : <Tile glyph={glyphOf(m)} />; }
