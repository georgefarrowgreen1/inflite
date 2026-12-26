// What the recorder asks InFlite for: what there is to follow, and what it was ridden on. All of it is this device's own copy when there's
// no connection, and none of it is needed to record.
import type { Gear, Session } from '@inflite/contract';
import { wayOf, type RouteWay } from '@inflite/fit/route/route.ts';
import { useRoute, type Read } from '../../data.ts';
import { mondayOf } from '../days.ts'; import type { Kept } from '../fit/workout.ts'; import { useNow } from '../now.ts'; import { addDays } from '../words.ts';
import type { RideSport } from './machine.ts';

const LONG = { fresh: 6 * 36e5 };
/** Their plan for two weeks from a Monday. The question's the same all week, so what was kept yesterday answers it today with no connection; and each week is in two answers, so on a Monday last week's does. */
const usePlan = (monday: string | null) => useRoute('plan.get', monday ? { query: { from: monday, to: addDays(monday, 14) } } : null, { fresh: 36e5 });
/** Their numbers, and what's planned for the next seven days. */
export function useToday(): { ftp?: number; run?: number; day: string; sessions: Session[] } {
  const { today: day } = useNow(), week = usePlan(mondayOf(day)), before = usePlan(week.data || week.waiting ? null : addDays(mondayOf(day), -7)), plan = (week.data ?? before.data)?.sessions;
  const it = useRoute('fitness.get', {}, { fresh: 60e3 }).data, n = it?.numbers; return { ftp: n?.ftp?.value, run: n?.run?.value, day, sessions: (plan ?? [it?.today.session, it?.next]).filter((s): s is Session => !!s && s.state === 'planned' && s.day >= day && s.day < addDays(day, 7)) };
}
export const useSession = (id: string | undefined): Read<{ session: Session }> => useRoute('session.get', id ? { params: { id } } : null, LONG);
export const useWorkouts = (sport: RideSport, on: boolean): Read<{ workouts: Kept[] }> => useRoute('workouts.list', on && sport !== 'walk' ? { query: { sport } } : null, LONG);
export const useRoutes = (on: boolean) => useRoute('library.get', on ? { query: { kind: 'route' } } : null, { fresh: 60e3 });
/** One route, as it's ridden. `gone`: it isn't one, or isn't theirs to see. */
export function useWay(id: string | undefined): { way: RouteWay | null; gone: boolean; waiting: boolean } { const it = useRoute('items.get', id ? { params: { id } } : null, LONG), way = it.data ? wayOf(it.data.item) : null; return { way, gone: !!it.data && !way || it.error?.code === 'not_found', waiting: it.waiting }; }
/** What they could have been on: bikes for a ride, shoes for the rest, the usual one first. */
export function useGear(sport: string): Gear[] { const all = useRoute('gear.list', {}, LONG).data?.gear ?? [], usual = (g: Gear) => g.usual.some((s) => s === sport); return all.filter((g) => !g.retired && (g.kind === 'bike') === (sport === 'ride')).sort((a, b) => Number(usual(b)) - Number(usual(a))); }
