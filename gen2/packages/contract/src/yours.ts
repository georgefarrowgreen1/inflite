// What a yes on a card is enough for. InFlite can't tell who pressed it and has only the app's word, so it's what would be harmless if the app had pressed it
// itself: adding, and changing what `mine` would let it change unasked. It takes nothing away and reaches nobody else. The rest is approved on InFlite's own page.
import { z } from 'zod';
import { data, type Item } from './items.ts';
import { mine } from './mine.ts';
import type { Plan as PlanShape } from './routes.ts';
type Plan = z.infer<typeof PlanShape>; type Step = Plan['steps'][number];

type Acts = 'ask' | 'chat' | 'own';
/** How many things already there a yes on a card may change, by what they chose for the assistant. One that asks in the chat may add with that yes and no more; one that does their own at once could have made these changes unasked. */
const MOST = 20, CHANGES: ReadonlyMap<unknown, number> = new Map([['chat', 0], ['own', 5]]);
/** Whether steps do only what such a yes may do at all: add things, and change as many as that. Core holds a card's yes to it as well. */
export const cardMay = (steps: readonly (Pick<Step, 'do'> | null | undefined)[], acts: Acts | undefined): boolean => CHANGES.has(acts) && steps.every((s) => s?.do === 'create' || s?.do === 'change') && steps.filter((s) => s?.do === 'change').length <= CHANGES.get(acts)!;
/** What may be said of a session that's only planned. What was measured of one, the route it's tied to and its page elsewhere are for one that's been done or that came from somewhere. */
const { sport, minutes, distance, climb, effort, notes, indoor } = data.activity.shape, Planned = z.strictObject({ sport, planned: z.literal(true), done: z.literal(false).optional(), minutes, distance, climb, effort, notes, indoor });
const alone = (s: Step, was: Map<string, Item>) => mine({ steps: [s] } as Plan, was, { mail: false });
/** Their own session, planned and not done. In everything but what it is, it's held to what an event would be. */
const session = (s: Step) => s.item?.type === 'activity' && Planned.safeParse(s.item.data).success && alone({ ...s, item: { ...s.item, type: 'event', data: {} } } as Step, new Map());

/** Whether a yes on a card will do for this plan. `was`: each target as it is now, read as the person. `mail`: whether the app can read Mail. `known`: it's one InFlite has checked. `acts`: what the person chose for it. `waits`: it's on a job, whose every change waits. `trains`: a training plan of theirs may be running, which is made round whatever they add: a session would take the place of some of it. `whole`: its steps' lines say all of what it would do, so nothing's kept that hasn't been shown. */
export function yours(p: Plan, was: Map<string, Item>, o: { mail: boolean; known: boolean; acts: Acts; waits: boolean; trains: boolean; whole: boolean }): boolean {
  if (o?.mail !== false || o.known !== true || o.waits !== false || o.whole !== true) return false;
  const steps: (Step | null | undefined)[] | undefined = p?.steps; if (!Array.isArray(steps) || !steps.length || steps.length > MOST) return false;
  const made = steps.filter((s) => s?.do === 'create'), rest = steps.filter((s) => s?.do === 'change'), targets = rest.map((s) => s!.target);
  if (!cardMay(steps, o.acts) || new Set(targets).size !== targets.length) return false;
  return rest.every((s) => alone(s!, was)) && made.every((s) => alone(s!, was) || (o.trains === false && session(s!)));
}
