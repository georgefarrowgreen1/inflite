// How much training there's been and how hard, for the app to draw from 14 on. It asks for what the web's own page does (../screens/fitness/training.tsx), and an app from before is left to that one, as it was.
import { online, useRoute } from '../data.ts';
import { useNow } from '../parts/now.ts';
import { useDated, useGoing } from '../screens/fitness/going.tsx';
import { older } from './bits.ts';
import { planAsked, trainingPaper } from './deep-training.ts';
import { deep14 } from './here.ts';
import type { Maker, MakerProps } from './made.ts';
import { AGAIN, lost } from './page-bits.ts';
import { Not, usePaper, useShellSaid } from './wires.tsx';

const Training: Maker = (p) => deep14() ? <Whole {...p} /> : <Not say={p.say} wait={false} />;
export default Training;
function Whole({ at, say }: MakerProps) {
  const clock = useNow(), { today } = clock, got = useGoing('all', '12m'), row = useRoute('fitness.records', { query: { sport: 'ride', since: 'all' } }), plan = useDated('plan.get', 'plan back', { query: planAsked(today) }), shell = useShellSaid(at);
  // (the plan comes under the rest when it does, and holds nothing up)
  usePaper(say, got.data ? trainingPaper({ got: got.data, row: row.data?.weeks ?? null, ...(plan.data ? { plan: plan.data.sessions } : plan.error && !plan.waiting ? { plan: 'lost' as const } : {}), today, notes: [...shell, ...older(got, online.value, clock)] }) : got.error && !got.waiting ? lost('Your training', got.error, online.value, { up: { href: '/fitness/progress', label: 'Progress' } }) : undefined, {
    [AGAIN]: () => { void got.refresh(); void plan.refresh(); void row.refresh(); },
  }); return null;
}
