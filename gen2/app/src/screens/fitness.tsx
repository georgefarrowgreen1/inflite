// Fitness's door. Its screens are in ./fitness/, each fetched when it's first opened. While someone's training is still in the
// older InFlite they have the pages they had before, in ./fitness/older/; once it's here, no address opens those.
import { useRef } from 'preact/hooks';
import type { VNode } from 'preact';
import type { ScreenProps } from '../router.ts';
import { newAt, olderAt } from '../parts/home.ts'; import { Opening, Sent, useRoom, type Fetch } from '../parts/rooms.tsx'; import { Failed } from '../parts/state.tsx';
import { useFitnessHome } from './fitness/reads.ts'; import NotFound from './not-found.tsx';

const OLDER: Fetch = () => import('./fitness/older/fitness.tsx'), FRONT: Fetch = () => import('./fitness/overview.tsx');
/** By what the address says it `is` (router.ts). */
const ROOMS: Record<string, Fetch> = {
  plan: () => import('./fitness/plan.tsx'), 'make-plan': () => import('./fitness/make-plan.tsx'), session: () => import('./fitness/session.tsx'), activities: () => import('./fitness/activities.tsx'), activity: () => import('./fitness/activity.tsx'), review: () => import('./fitness/review.tsx'),
  progress: () => import('./fitness/progress.tsx'), year: () => import('./fitness/year.tsx'), races: () => import('./fitness/races.tsx'), race: () => import('./fitness/race.tsx'), numbers: () => import('./fitness/numbers.tsx'), sources: () => import('./fitness/sources.tsx'), 'write-workout': () => import('./fitness/write-workout.tsx'),
}, workouts: Fetch = () => import('./fitness/workouts.tsx'), gear: Fetch = () => import('./fitness/gear.tsx'), friends: Fetch = () => import('./fitness/friends.tsx');
Object.assign(ROOMS, { workouts, workout: workouts, gear, 'one-gear': gear, friends, space: friends });
const PARTS: Record<string, Fetch> = { power: () => import('./fitness/power.tsx'), training: () => import('./fitness/training.tsx'), engine: () => import('./fitness/engine.tsx') };
/** Routes were never in the older Fitness alone, so they're the same for everyone. */
const ROUTES: Record<string, Fetch> = { routes: () => import('./fitness/routes/list.tsx'), 'route-new': () => import('./fitness/routes/plan.tsx'), route: () => import('./fitness/routes/route.tsx') };
const roomOf = ({ is, part }: Record<string, string>): Fetch | null => { const from = is === 'part' ? PARTS : ROOMS, name = (is === 'part' ? part : is) ?? ''; return Object.hasOwn(from, name) ? from[name]! : null; };

export default function Fitness(p: ScreenProps) {
  const { is } = p.params, home = useFitnessHome(), route = useRoom(is && Object.hasOwn(ROUTES, is) ? ROUTES[is]! : null), front = useRoom(home.is === 'here' ? FRONT : null);
  // (until its front page has been made there's nowhere new to go)
  const here = home.is === 'here' && front.room !== null, sent = here ? newAt(p.params, p.query) : null, room = useRoom(here && is ? roomOf(p.params) : null), older = useRoom(here ? null : OLDER), was = useRef<VNode | null>(null);
  const shown = ((): VNode | 'wait' => {
    const wait = (r: typeof room) => r.lost ? <Opening pane={p.pane} room={r} /> : 'wait';
    if (route.room) return <route.room {...p} />; if (is && Object.hasOwn(ROUTES, is) && route.room === undefined) return wait(route);
    // (the older week is read from InFlite, and says for itself what's wrong)
    if (!home.is && (!home.error || is || p.params.rest)) return home.error ? <Opening pane={p.pane}><Failed error={home.error} what="Fitness" onRetry={home.again} /></Opening> : 'wait';
    if (!here) { const to = olderAt(p.params); return to.to ? <Sent to={to.to} pane={p.pane} /> : older.room ? <older.room {...p} params={to.rest ? { rest: to.rest } : {}} /> : wait(older); }
    if (front.room === undefined) return wait(front); if (sent !== null) return sent ? <Sent to={sent} pane={p.pane} /> : <NotFound />;
    if (!is) return front.room ? <front.room {...p} /> : <NotFound />; return room.room ? <room.room {...p} /> : room.room === null || !roomOf(p.params) ? <NotFound /> : wait(room);
  })();
  // (the older pages are a whole page in a frame: going from one to another doesn't take it down and open it again)
  if (shown !== 'wait') was.current = !here && older.room && shown.type === older.room ? shown : null;
  return shown !== 'wait' ? shown : was.current ?? <Opening pane={p.pane} />;
}
