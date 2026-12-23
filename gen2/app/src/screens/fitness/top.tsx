// The top of every one of Fitness's own screens that fills the middle: its six parts, Record, and all that's kept in its menu. In one place,
// so that it's the same wherever someone is. An open item (`pane`) has a Detail instead.
import type { ComponentChildren, ComponentType } from 'preact';
import { useState } from 'preact/hooks';
import { RoundButton, Title, type MenuItem } from '@inflite/ui';
import { load, me } from '../../data.ts'; import { at } from '../../router.ts';
import { Me } from '../../parts/me.tsx';

export const PARTS = { overview: ['Overview', '/fitness'], plan: ['Plan', '/fitness/plan'], activities: ['Activities', '/fitness/activities'], progress: ['Progress', '/fitness/progress'], routes: ['Routes', '/fitness/routes'], friends: ['Friends', '/fitness/friends'] } as const;
export type Part = keyof typeof PARTS;
const MORE: [label: string, href: string, mine?: 'owner'][] = [['Workouts', '/fitness/workouts'], ['Races', '/fitness/races', 'owner'], ['Bikes and shoes', '/fitness/gear'], ['Your numbers', '/fitness/numbers'], ['Where it comes from', '/fitness/sources'], ['Fitness settings', '/settings/fitness'], ['Bin', '/bin?kind=activity']];
/** `on`: which of the six this is; none of them for the likes of Races, which the menu then has as the one that's open. `end` goes before Record. */
export function Top({ on, detail, end }: { on?: Part; detail?: ComponentChildren; end?: ComponentChildren }) {
  const [Add, set] = useState<ComponentType<{ onClose: () => void }> | null>(null), here = at.value.path.split('?')[0]!, own = !on && MORE.find(([, href]) => here === href || here.startsWith(`${href}/`));
  const sections: MenuItem[] = [...(Object.keys(PARTS) as Part[]).map((p): MenuItem => ({ label: PARTS[p][0], href: PARTS[p][1], on: p === on })), { label: 'Add a file', glyph: 'plus', onPick: () => { void load(() => import('./add.tsx')).then((m) => { if (m.AddFiles) set(() => m.AddFiles); }, () => {}); } },
    ...MORE.filter(([, , mine]) => !mine || me.value?.role === mine).map(([label, href]): MenuItem => ({ label, href, aside: true, on: own ? own[0] === label : false }))];
  return <><Title title="Fitness" detail={detail} part={on && on !== 'overview' ? PARTS[on][0] : own ? own[0] : undefined} sections={sections} end={<>{end}<RoundButton glyph="record" label="Record" href="/fitness/record" /><Me /></>} />{Add && <Add onClose={() => set(null)} />}</>;
}
