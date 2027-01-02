// Where it comes from, in Fitness, for the app to draw. It asks for what the web's own page does (../screens/fitness/sources.tsx), and what's done to one of them is on its own page, in Settings.
import type { FitSettings } from '@inflite/contract';
import { me, online, useRoute } from '../data.ts';
import { useLatest } from '../parts/doing.tsx';
import { offeredTo } from '../parts/getting-in.ts';
import { useNow } from '../parts/now.ts';
import { AddFiles } from '../screens/fitness/add.tsx';
import { choose, useTold } from '../screens/fitness/source-reads.ts';
import { NIGHTS, placesOf } from '../screens/fitness/sources-said.ts';
import { older } from './bits.ts';
import type { MakerProps } from './made.ts';
import { AGAIN, lost } from './page-bits.ts';
import { FIRST, settledAs, useOver } from './settled.tsx';
import { sourcesPaper } from './sources-paper.ts';
import { sheet, usePaper } from './wires.tsx';

function Page({ at, say }: MakerProps) {
  const r = useRoute('connections.list', {}, { fresh: 60e3 }), fit = useRoute('fitness.get', {}).data, told = useTold(true), clock = useNow(), nights = useLatest((to: FitSettings['nights']) => choose({ nights: to })), over = useOver(at, nights.error);
  usePaper(say, r.data ? sourcesPaper({ ...over, notes: [...over.notes, ...older(r, online.value, clock)], from: placesOf(offeredTo(r.data.connections, me.value?.role)), told, now: clock.now, zone: clock.zone, fit: fit && { count: fit.count, waiting: fit.waiting, nights: nights.shown ?? fit.settings.nights } }) : r.error && !r.waiting ? lost('Where it comes from', r.error, online.value, { up: { href: '/fitness', label: 'Fitness' } }) : undefined,
    { ...FIRST, [AGAIN]: () => r.refresh(), files: () => sheet((shut) => <AddFiles onClose={shut} />), nights: (to) => { const one = NIGHTS.find((x) => x.value === to); if (one) nights.put(one.value); } });
  return null;
}
export default settledAs(Page);
