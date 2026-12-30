// Fitness's door. Its screens are in ./fitness/, each fetched when it's first opened. While someone's training is still in the
// older InFlite they have the pages they had before, in ./fitness/older/; once it's here, no address opens those.
import { useEffect, useRef, useState } from 'preact/hooks';
import type { ComponentChildren, VNode } from 'preact';
import { DropArea, say, useNarrow } from '@inflite/ui';
import { failed, load } from '../data.ts'; import { at, type ScreenProps } from '../router.ts';
import { newAt, olderAt } from '../parts/home.ts'; import { Opening, Sent, useRoom, type Fetch } from '../parts/rooms.tsx'; import { Failed } from '../parts/state.tsx';
import { useFitnessHome } from './fitness/reads.ts'; import NotFound from './not-found.tsx';

const OLDER: Fetch = () => load.quietly(() => import('./fitness/older/fitness.tsx')), FRONT: Fetch = () => load.quietly(() => import('./fitness/overview.tsx'));
/** By what the address says it `is` (router.ts). */
const ROOMS: Record<string, Fetch> = {
  season: () => load.quietly(() => import('./fitness/season.tsx')), 'what-if': () => load.quietly(() => import('./fitness/what-if.tsx')), plan: () => load.quietly(() => import('./fitness/plan.tsx')), 'make-plan': () => load.quietly(() => import('./fitness/make-plan.tsx')), session: () => load.quietly(() => import('./fitness/session.tsx')), activities: () => load.quietly(() => import('./fitness/activities.tsx')), activity: () => load.quietly(() => import('./fitness/activity.tsx')), review: () => load.quietly(() => import('./fitness/review.tsx')),
  progress: () => load.quietly(() => import('./fitness/progress.tsx')), year: () => load.quietly(() => import('./fitness/year.tsx')), races: () => load.quietly(() => import('./fitness/races.tsx')), race: () => load.quietly(() => import('./fitness/race.tsx')), numbers: () => load.quietly(() => import('./fitness/numbers.tsx')), sources: () => load.quietly(() => import('./fitness/sources.tsx')), 'write-workout': () => load.quietly(() => import('./fitness/write-workout.tsx')),
}, workouts: Fetch = () => load.quietly(() => import('./fitness/workouts.tsx')), gear: Fetch = () => load.quietly(() => import('./fitness/gear.tsx')), friends: Fetch = () => load.quietly(() => import('./fitness/friends.tsx'));
Object.assign(ROOMS, { ride: () => load.quietly(() => import('./fitness/ride.tsx')), you: () => load.quietly(() => import('./fitness/you.tsx')), workouts, workout: workouts, gear, 'one-gear': gear, friends, space: friends });
const PARTS: Record<string, Fetch> = { power: () => load.quietly(() => import('./fitness/power.tsx')), training: () => load.quietly(() => import('./fitness/training.tsx')), engine: () => load.quietly(() => import('./fitness/engine.tsx')), explore: () => load.quietly(() => import('./fitness/explore.tsx')), heart: () => load.quietly(() => import('./fitness/heart.tsx')) };
/** Routes were never in the older Fitness alone, so they're the same for everyone: all but one that's open in the older pages, which is by the older one's own name for it. */
const ROUTES: Record<string, Fetch> = { routes: () => load.quietly(() => import('./fitness/routes/list.tsx')), 'route-new': () => load.quietly(() => import('./fitness/routes/plan.tsx')), route: () => load.quietly(() => import('./fitness/routes/route.tsx')) };
const roomOf = ({ is, part }: Record<string, string>): Fetch | null => { const from = is === 'part' ? PARTS : ROOMS, name = (is === 'part' ? part : is) ?? ''; return Object.hasOwn(from, name) ? from[name]! : null; };

/** The iPhone app's page about a heart is a step from Fitness, and this is what's under it: the same as Progress's. */
const HEART: Record<string, string> = { is: 'part', part: 'heart' };
export default function Fitness(q: ScreenProps) {
  const p = q.params.rest === 'heart' ? { ...q, params: HEART } : q, { is } = p.params, home = useFitnessHome(), own = !!is && Object.hasOwn(ROUTES, is) && !(is === 'route' && home.is !== 'here' && !!olderAt(p.params).rest), route = useRoom(own ? ROUTES[is]! : null), front = useRoom(home.is === 'here' ? FRONT : null);
  // (until its front page has been made there's nowhere new to go)
  const here = home.is === 'here' && front.room !== null, sent = here ? newAt(p.params, p.query) : null, room = useRoom(here && is ? roomOf(p.params) : null), older = useRoom(here ? null : OLDER), was = useRef<VNode | null>(null);
  const shown = ((): VNode | 'wait' => {
    const wait = (r: typeof room) => r.lost ? <Opening pane={p.pane} room={r} /> : 'wait';
    if (route.room) return <route.room {...p} />; if (own && route.room === undefined) return wait(route);
    // (the older week is read from InFlite, and says for itself what's wrong)
    if (!home.is && (!home.error || is || p.params.rest)) return home.error ? <Opening pane={p.pane}><Failed error={home.error} what="Fitness" onRetry={home.again} /></Opening> : 'wait';
    if (!here) { const to = olderAt(p.params); return to.to ? <Sent to={to.to} pane={p.pane} /> : older.room ? <older.room {...p} params={to.rest ? { rest: to.rest } : {}} /> : wait(older); }
    if (front.room === undefined) return wait(front); if (sent !== null) return sent ? <Sent to={sent} pane={p.pane} /> : <NotFound />;
    if (!is) return front.room ? <front.room {...p} /> : <NotFound />; return room.room ? <room.room {...p} /> : room.room === null || !roomOf(p.params) ? <NotFound /> : wait(room);
  })();
  // (the older pages are a whole page in a frame: going from one to another doesn't take it down and open it again)
  if (shown !== 'wait') was.current = !here && older.room && shown.type === older.room ? shown : null;
  const it = shown !== 'wait' ? shown : was.current ?? <Opening pane={p.pane} />;
  // (Routes takes its own)
  return here && !route.room ? <Dropped pane={p.pane}>{it}</Dropped> : it;
}

type Add = typeof import('./fitness/add.tsx')['AddFiles'];
/** A list and what's open beside it are each one of these, and both hear what's pasted: one of them has it. */
let busy = false;
/** Files let go of on any of Fitness's screens, or pasted there, are added. */
function Dropped({ pane, children }: { pane: boolean; children: ComponentChildren }) {
  const [files, set] = useState<File[] | null>(null), [Add, have] = useState<Add | null>(null), mine = useRef(false), narrow = useNarrow(), done = () => { mine.current = busy = false; set(null); }; useEffect(() => () => { if (mine.current) busy = false; }, []);
  const take = (all: File[]) => {
    // (a sheet that's open is what they're doing, and may take files itself. On a phone a list is under what's open)
    if (busy || document.querySelector('dialog[open]') || narrow && !pane && at.value.pane) return; mine.current = busy = true;
    void load(() => import('./fitness/add.tsx')).then((m) => { if (!m.AddFiles) return done(); have(() => m.AddFiles); set(all); }, (e: unknown) => { done(); say(failed(e).message); });
  };
  return <DropArea says="Drop them to add them" onFiles={take}>{children}{files && Add && <Add files={files} onClose={done} />}</DropArea>;
}
