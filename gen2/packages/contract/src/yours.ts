// What a yes on a card is enough for. InFlite can't tell who pressed it and has only the app's word, so it's what would be harmless if the app had pressed it
// itself: adding, and changing what `mine` would let it change unasked. It takes nothing away and reaches nobody else. The rest is approved on InFlite's own page.
import { z } from 'zod';
import { data, type Item } from './items.ts';
import { mine } from './mine.ts';
import type { Plan as PlanShape } from './routes.ts';
type Plan = z.infer<typeof PlanShape>; type Step = Plan['steps'][number];

const MOST = 20, CHANGES = 5;
/** What may be said of a session that's only planned. What was measured of one, the route it's tied to and its page elsewhere are for one that's been done or that came from somewhere. */
const { sport, minutes, distance, climb, effort, notes, indoor } = data.activity.shape, Planned = z.strictObject({ sport, planned: z.literal(true), done: z.literal(false).optional(), minutes, distance, climb, effort, notes, indoor });
const alone = (s: Step, was: Map<string, Item>) => mine({ steps: [s] } as Plan, was, { mail: false });
/** Their own session, planned and not done. In everything but what it is, it's held to what an event would be. */
const session = (s: Step) => s.item?.type === 'activity' && Planned.safeParse(s.item.data).success && alone({ ...s, item: { ...s.item, type: 'event', data: {} } } as Step, new Map());

/** Whether a yes on a card will do for this plan. `was`: each target as it is now, read as the person. `mail`: whether the app can read Mail. `known`: it's one InFlite has checked. `acts`: what the person chose for it. `waits`: it's on a job, whose every change waits. */
export function yours(p: Plan, was: Map<string, Item>, o: { mail: boolean; known: boolean; acts: 'ask' | 'chat' | 'own'; waits: boolean }): boolean {
  if (o?.mail !== false || o.known !== true || o.waits !== false || (o.acts !== 'chat' && o.acts !== 'own')) return false;
  const steps: (Step | null | undefined)[] | undefined = p?.steps; if (!Array.isArray(steps) || !steps.length || steps.length > MOST) return false;
  const made = steps.filter((s) => s?.do === 'create'), rest = steps.filter((s) => s?.do === 'change'), targets = rest.map((s) => s!.target);
  if (made.length + rest.length !== steps.length || rest.length > CHANGES || new Set(targets).size !== targets.length) return false;
  return rest.every((s) => alone(s!, was)) && made.every((s) => alone(s!, was) || session(s!));
}
