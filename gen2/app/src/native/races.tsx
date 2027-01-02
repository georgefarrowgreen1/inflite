// Races, for the app to draw. It asks for what the web's own page does (../screens/fitness/races.tsx), and where the next one goes.
import { useEffect, useState } from 'preact/hooks'; import type { Race } from '@inflite/contract';
import { me, online, useItem } from '../data.ts'; import { useNow } from '../parts/now.ts'; import { go } from '../router.ts';
import { sorted } from '../screens/fitness/race.ts'; import { mine, useCourse, usePacing, useRaces, useWaiting } from '../screens/fitness/race-reads.ts'; import { RaceSheet } from '../screens/fitness/race-sheets.tsx'; import { isRoute } from '../screens/fitness/routes/keeping.ts';
import { older } from './bits.ts'; import { asksMore } from './here.ts'; import type { Maker, MakerProps } from './made.ts'; import { AGAIN, lost } from './page-bits.ts'; import { hrefOf } from './race-paper.ts'; import { notYet, racesPaper } from './races-paper.ts'; import { Not, sheet, usePaper, useShellSaid } from './wires.tsx';

const Page: Maker = (p) => !me.value || asksMore(p.query) ? <Not say={p.say} wait={false} /> : <All {...p} />;
export default Page;
/** (what a race goes by when there's none) */
const NONE: Race = { id: '', revision: 0, item: null, name: '', kind: 'other', day: '' };
/** How far one route is, told to the page: each has to be looked for by itself. */
function Far({ route, on }: { route: string; on: (route: string, metres: number | undefined) => void }) { const { item } = useItem(route), far = isRoute(item) ? item.data.distance : undefined; useEffect(() => { on(route, far); }, [far]); return null; }
function All({ at, say }: MakerProps) {
  useWaiting(); const r = useRaces(), clock = useNow(), { today, zone } = clock, shell = useShellSaid(at), all = r.data?.races, next = (all && sorted(all, today).next) ?? NONE, { paced } = usePacing(next), { way } = useCourse(next, paced), [far, put] = useState<Record<string, number | undefined>>({}), routes = [...new Set((all ?? []).flatMap((x) => x.route ? [x.route] : []))];
  usePaper(say, !mine() ? notYet() : all ? racesPaper({ races: all, today, zone, way, paced, far: (x) => x.route ? far[x.route] : undefined, off: !online.value, notes: [...shell, ...older(r, online.value, clock)] }) : r.error && !r.waiting ? lost('Your races', r.error, online.value, { up: { href: '/fitness', label: 'Fitness' } }) : undefined,
    { [AGAIN]: () => r.refresh(), add: () => sheet((shut) => <RaceSheet onClose={shut} onDone={(x) => { shut(); go(hrefOf(x)); }} />) });
  return <>{routes.map((x) => <Far key={x} route={x} on={(id, m) => put((was) => was[id] === m ? was : { ...was, [id]: m })} />)}</>;
}
