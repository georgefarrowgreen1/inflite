// The top of every one of Fitness's own screens that fills the middle: its six parts, in a row at any width, Record, and all that's kept in its menu. In one place,
// so that it's the same wherever someone is. An open item (`pane`) has a Detail instead.
import type { ComponentChildren, ComponentType } from 'preact';
import { useState } from 'preact/hooks';
import { RoundButton, Title, useAlong, type MenuItem } from '@inflite/ui';
import { load, me } from '../../data.ts'; import { at } from '../../router.ts';
import { Me } from '../../parts/me.tsx';
import { useAstra, useFitnessHome } from './reads.ts';

export const PARTS = { today: ['Today', '/fitness'], season: ['Season', '/fitness/season'], progress: ['Progress', '/fitness/progress'], ride: ['Ride', '/fitness/ride'], friends: ['Friends', '/fitness/friends'], you: ['You', '/fitness/you'] } as const;
export type Part = keyof typeof PARTS;
const MORE: [label: string, href: string, mine?: 'owner'][] = [['Activities', '/fitness/activities'], ['Routes', '/fitness/routes'], ['Workouts', '/fitness/workouts'], ['Races', '/fitness/races', 'owner'], ['Bikes and shoes', '/fitness/gear'], ['Your numbers', '/fitness/numbers'], ['Where it comes from', '/fitness/sources'], ['Fitness settings', '/settings/fitness'], ['Bin', '/bin?kind=activity']];
/** What the pages from before have instead, for someone whose training is still in the older InFlite. */
const olderParts = (on: '' | 'progress' | 'routes' | 'all' | 'astra'): MenuItem[] => [{ label: 'This week', href: '/fitness', on: on === '' }, { label: 'Progress', href: '/fitness?show=progress', on: on === 'progress' }, { label: 'Routes', href: '/fitness?show=routes', on: on === 'routes' }, { label: 'All of Fitness', href: '/fitness/today', on: on === 'all' }, { label: 'Astra', href: '/astra', on: on === 'astra' }, { label: 'Bin', glyph: 'bin', href: '/bin?kind=activity', aside: true }];
/** The same, as they are for whoever's looking. (Astra among them is the older one's: once theirs is here it's a place of its own, and this would only lead out of Fitness. Until that's known for certain, it stays) */
export const useOlderParts = (on: Parameters<typeof olderParts>[0]): MenuItem[] => { const all = olderParts(on); return useAstra() === 'here' ? all.filter((x) => x.href !== '/astra') : all; };
const Before = ({ own, detail, end, known }: { own?: string; detail?: ComponentChildren; end?: ComponentChildren; known: boolean }) => { const parts = useOlderParts(own === 'Routes' ? 'routes' : ''); return <Title title="Fitness" detail={detail} part={own} sections={known ? parts : undefined} end={<>{end}<Me /></>} />; };
/** `on`: which of the six this is; none of them for the likes of Races, which the menu then has as the one that's open. `end` goes before Record. */
export function Top({ on, detail, end }: { on?: Part; detail?: ComponentChildren; end?: ComponentChildren }) {
  // (Routes is everyone's, so this may be somebody who has none of the rest here. Until that's known, neither menu is shown)
  const { is: home } = useFitnessHome(), [Add, set] = useState<ComponentType<{ onClose: () => void }> | null>(null), here = at.value.path.split('?')[0]!, own = !on && MORE.find(([, href]) => here === href || here.startsWith(`${href}/`)); useAlong(home === 'here' ? on : undefined);
  const sections: MenuItem[] = [...(Object.keys(PARTS) as Part[]).map((p): MenuItem => ({ label: PARTS[p][0], href: PARTS[p][1], on: p === on })), { label: 'Add a file', glyph: 'plus', onPick: () => { void load(() => import('./add.tsx')).then((m) => { if (m.AddFiles) set(() => m.AddFiles); }, () => {}); } },
    ...MORE.filter(([, , mine]) => !mine || me.value?.role === mine).map(([label, href]): MenuItem => ({ label, href, aside: true, on: own ? own[0] === label : false }))];
  if (home !== 'here') return <Before own={own ? own[0] : undefined} detail={detail} end={end} known={!!home} />;
  return <><Title title="Fitness" detail={detail} part={own ? own[0] : undefined} row sections={sections} end={<>{end}<RoundButton glyph="record" label="Record" href="/fitness/record" /><Me /></>} />{Add && <Add onClose={() => set(null)} />}</>;
}
