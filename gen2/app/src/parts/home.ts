// Where Fitness and Astra live for someone while they move across, and what an address from one side is on the other. Pure.
import type { FailCode } from '@inflite/client';

/** What fitness.get and astra.home both say. */
export interface Lives { home: 'older' | 'moving' | 'here' }
/** A failure that says nothing about it. Any other is InFlite saying there's nothing here for them yet. */
const PASSING = new Set<FailCode>(['offline', 'busy', 'slow_down', 'broken', 'signed_out', 'source_down', 'source_signed_out']);
/** What a page outside Fitness asks fitness.get with. Opening Fitness makes it live here for good for someone new, and a map or a row in Settings isn't that. */
export const LOOK = { query: { look: '1' } } as const;
/** Null while it isn't known. Until everything's across, the older one is used as it was. */
export const homeOf = (of: { data?: Lives; error: { code: FailCode } | null }): 'here' | 'older' | null => of.data ? of.data.home === 'here' ? 'here' : 'older' : of.error && !PASSING.has(of.error.code) ? 'older' : null;

type Params = Record<string, string>;
/** One of ours, rather than something the first generation named. */
const ours = (id: string | undefined): id is string => !!id && /^itm_/.test(id);
/** What each of the new screens is in the older Fitness, for someone who's still there. `rest`: a page of its own frame, by its name for it.
 *  `to`: somewhere else in InFlite. Neither: the week. What opens beside a list is always a `to`: two of that frame at once would be two of it running. */
export function olderAt({ is, rest, id }: Params): { rest?: string; to?: string } {
  if (rest) return { rest };
  switch (is) {
    case 'plan': return { rest: 'plan' }; case 'make-plan': case 'workouts': return { rest: 'training' }; case 'workout': case 'write-workout': return { to: '/fitness/workouts' };
    case 'session': return { to: ours(id) ? `/item/${id}` : '/fitness/plan' }; case 'activity': case 'review': return { to: ours(id) ? `/item/${id}` : `/fitness/act/${encodeURIComponent(id ?? '')}` };
    case 'activities': return { rest: 'activities' }; case 'progress': return { rest: 'progress' }; case 'part': case 'year': return { to: '/fitness/progress' }; case 'friends': case 'space': return { rest: 'feed' }; case 'numbers': return { rest: 'settings' }; case 'sources': return { to: '/settings/connections' };
    case 'routes': case 'ride': return { rest: 'routes' }; case 'you': return { rest: 'you' }; case 'route': return ours(id) ? { to: `/item/${id}` } : { rest: `routes/${id}` }; case 'route-new': return { to: '/fitness?plan=yes' };
    // (it has none of these: races, bikes and shoes)
    default: return is ? { to: '/fitness' } : {};
  }
}
const NOW: Record<string, string> = { today: '/fitness', you: '/fitness/you', lab: '/fitness/progress', training: '/fitness/plan', offer: '/fitness/plan', feed: '/fitness/friends', social: '/fitness/friends', settings: '/fitness/numbers', act: '/fitness/activities', plan: '/fitness/plan', activities: '/fitness/activities', progress: '/fitness/progress', routes: '/fitness/routes' };
/** Where one of the older addresses leads for someone whose Fitness is here. Null: it's still the right one. Undefined: there's nothing at it. */
export function newAt({ is, rest }: Params, query: Params): string | null | undefined {
  // (it writes most of its own pages as you/<page>)
  if (rest) { const [key = '', arg = ''] = rest.split('/'); return key === 'day' ? `/fitness/plan${/^\d{4}-\d\d-\d\d$/.test(arg) ? `?from=${arg}` : ''}` : key === 'you' && Object.hasOwn(NOW, arg) ? NOW[arg] : Object.hasOwn(NOW, key) ? NOW[key] : undefined; }
  if (is) return null; if (query.plan) return '/fitness/routes/new'; if (query.show === 'progress' || query.show === 'routes') return `/fitness/${query.show}`; return query.from ? `/fitness/plan?from=${encodeURIComponent(query.from)}` : null;
}
