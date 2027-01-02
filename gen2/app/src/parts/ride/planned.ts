// What a ride's begun with, worked out from what they've picked, what's planned and what this device knows. The page before a start (./before.tsx)
// and the iPhone app's own (../../native/record.tsx) both go by it, so that Start is the same thing in both.
import { useEffect, useState } from 'preact/hooks';
import { keepable } from '@inflite/fit/route/line.ts';
import type { Kept } from '../fit/workout.ts'; import { lengthName } from '../words.ts'; import { indoors } from '../../screens/fitness/starts.ts';
import { habit, habits, unlockVoice } from './habits.ts'; import { recorder } from './here.ts';
import type { RideSport } from './machine.ts';
import { useGear, useRoutes, useSession, useToday, useWay, useWorkouts } from './reads.ts';
import { SPORTS, stepsOf } from './say.ts';

/** What they're following: a session, or a workout that isn't in the plan. */
export interface Plan { session?: string; workout?: Kept }
const isSport = (s: string | undefined): s is RideSport => SPORTS.some((x) => x.value === s);
/** `own`: the app records a ride indoors, so its parts go with what it draws them by. */
export function usePlanned(query: Record<string, string>, own = false) {
  const today = useToday(), [chosen, choose] = useState<RideSport | null>(isSport(query.sport) ? query.sport : null), [plan, follow] = useState<Plan>(query.session ? { session: query.session } : {}), asked = useSession(plan.session), [route, go] = useState<string | undefined>(query.route), [chose, inside] = useState<boolean | null>(query.indoor === '1' || null), [can, tell] = useState<{ room: 'forgets' | 'full' | null; old: string | null } | null>(null);
  const its = plan.session && plan.session === asked.data?.session.id ? asked.data.session : today.sessions.find((s) => s.id === plan.session), known = plan.workout ?? its?.workout, gone = !!plan.session && !its && asked.error?.code === 'not_found', /* (one that's made for indoors is, wherever it was begun from, in an app that records it there) */ indoor = chose ?? (own && !plan.workout && !!its && indoors(its)), sport = chosen ?? (isSport(known?.sport) ? known.sport : habits.value.sport),
    // (steps of a ride are no use to a run, and it may only be known which they are after a run's been chosen)
    workout = known?.sport === sport ? known : undefined, session = gone || known && !workout ? undefined : plan.session, size = workout && lengthName((plan.workout ?? its)!.is.minutes), { way, gone: noWay, waiting } = useWay(route);
  // (asked for before they're wanted, so that they're here for the start that has no connection)
  useWorkouts(sport, true); useRoutes(true); useGear(sport);
  useEffect(() => { let on = true; void recorder.before().then((x) => { if (on) tell(x); }, () => {}); return () => { on = false; }; }, []);
  useEffect(() => { if (indoor) return; recorder.ready(); return () => recorder.unready(); }, [indoor]);
  const be = (to: RideSport) => { choose(to); habit({ sport: to }); if (to === 'walk' || known && known.sport !== to) follow({}); }, steps = workout && stepsOf(workout, today, { inside: own && indoor && sport === 'ride' }), suggested = !workout && !session && !gone ? today.sessions.find((s) => s.sport === sport && s.day === today.day) : undefined;
  const start = ({ easier = false } = {}) => { unlockVoice(); habit({ sport }); return recorder.start({ sport, indoor, ...(easier ? { easier } : {}), aloud: habits.peek().aloud, session, ...(steps ? { steps } : {}), ...(route && !noWay && !indoor ? { route, ...(way ? { line: keepable(way.line) } : {}) } : {}) }); };
  return { today, sport, be, plan, follow, asked, its, workout, session, gone, size, steps, suggested, route, go, way, noWay, waiting, indoor, inside, can, start };
}
