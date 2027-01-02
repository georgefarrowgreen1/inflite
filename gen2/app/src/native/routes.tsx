// The routes they've kept, for the app to draw. They're all on this device, so finding one and putting them in order asks nobody (../screens/fitness/routes/rows.tsx).
import { useState } from 'preact/hooks';
import { me, online } from '../data.ts';
import { keptMaps } from '../parts/map/here.ts';
import { useSpaces } from '../parts/where.tsx';
import { BringRoute } from '../screens/fitness/routes/bring.tsx';
import { inOrder, type Sort } from '../screens/fitness/routes/keeping.ts';
import { useKept } from '../screens/fitness/routes/rows.tsx';
import { asksMore, deep14, glassy, useScene, whole } from './here.ts';
import type { Maker } from './made.ts';
import { routesPaper } from './routes-paper.ts';
import { sheet, usePaper, useShellSaid } from './wires.tsx';

const PAGE = 50;
const Routes: Maker = ({ at, query, say }) => {
  const { all, ready } = useKept(), { nameOf } = useSpaces(), shell = useShellSaid(at), isNew = whole(), [q, find] = useState(''), [by, sort] = useState<Sort>(query.by === 'nearest' || query.by === 'length' ? query.by : 'newest'), [most, show] = useState(PAGE), home = me.value?.home, mine = !!me.value && (deep14() || !asksMore(query, ['by']));
  const paper = !mine ? null : !all || !all.length && !ready ? undefined : routesPaper({ all: inOrder(all, q, by, home ? [home.lat, home.lon] : null), has: all.length, q, by, most, ...(home ? { home: home.label } : {}), here: keptMaps.value, nameOf: (s) => nameOf(s) ?? '', online: online.value, notes: shell, glass: glassy(), whole: isNew }), scene = useScene('high');
  usePaper(say, paper && scene && !isNew ? { ...paper, scene } : paper, { find: (v = '') => { find(v); show(PAGE); }, all: () => find(''), by: (v) => { sort(v === 'nearest' || v === 'length' ? v : 'newest'); show(PAGE); }, more: () => show(most + PAGE), bring: () => sheet((shut) => <BringRoute files={[]} onClose={shut} />) }); return null;
};
export default Routes;
