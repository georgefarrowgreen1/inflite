// How much training there's been and how hard, beside Progress, at /fitness/progress/training: half a year of weeks, the mix of them, weeks in a row,
// and how much of the plan was done.
import { useState } from 'preact/hooks';
import { Button, Card, Choice, Detail, Empty, Label, Meter, Mix, ReadChart, Stack, Text } from '@inflite/ui';
import { useRoute } from '../../data.ts'; import { useTitle } from '../../router.ts';
import { useNow } from '../../parts/now.ts'; import { Ready } from '../../parts/state.tsx'; import { addDays } from '../../parts/words.ts';
import { Part, useDated, useGoing } from './going.tsx';
import { HARD, LEVEL, mixOf, mixSaid, planDone, planSaid, rowSaid, trainedSaid, weekPoints, type Got, type Hard } from './says.ts';

const WEEKS = 26, PLAN = 84, hours = (n: number) => `${+n.toFixed(1)} h`, share = (n: number) => `${Math.round(n * 100)}%`;
export default function Training() {
  useTitle('Training'); const of = useGoing('all', '12m'), { today } = useNow();
  return <Detail title="Training"><Stack><Ready of={of} what="Your training" lines={6} empty={(g) => !g.weeks.slice(-WEEKS).some((w) => w.count)} none={<Empty title="Nothing in the last half a year">Once you’ve recorded something, how much you do and how hard are here.</Empty>}>{(g) => <Weeks got={g} today={today} />}</Ready><Kept today={today} /></Stack></Detail>;
}
function Weeks({ got, today }: { got: Got; today: string }) {
  const [which, set] = useState<Hard>('all'), weeks = got.weeks.slice(-WEEKS), row = useRoute('fitness.records', { query: { sport: 'ride', since: 'all' } }), mix = mixOf(weeks), usual = trainedSaid(weeks, today), said = usual ? `${usual}.` : 'This is your first week.', points = weekPoints(weeks, which, today);
  return <><Text size={5} strong>{said}</Text>
    {mix && <Choice label="How hard" value={which} onChange={set} options={HARD} />}
    <Card><ReadChart key={which} kind="bar" label={which === 'all' ? 'Hours each week' : `Hours each week, ${HARD.find((h) => h.value === which)!.label.toLowerCase()}`} points={points} summary={said} format={hours} levels={{ 2: 'Easy', 3: 'Middle', 5: 'Hard' }} first={points.length - 1} table={{ head: ['Week', 'Time'] }} /></Card>
    {row.data && <Text>{rowSaid(row.data.weeks, got.weeks)}</Text>}
    <div><Label>How hard it’s been</Label><Card><Stack gap={3}>{mix ? <><Text>{mixSaid(mix)}</Text><Mix label="How your time was shared" rows={[{ name: 'Easy', share: mix.easy, said: share(mix.easy), level: LEVEL.easy }, { name: 'Middle', share: mix.middle, said: share(mix.middle), level: LEVEL.middle }, { name: 'Hard', share: mix.hard, said: share(mix.hard), level: LEVEL.hard }]} /><Text size={2} tone="mut">Easy is when you can still talk. Hard is about as much as you could hold for an hour, and above.</Text></> : <Text>Wear a heart-rate strap or ride with power, and how hard your training was is here.</Text>}</Stack></Card></div></>;
}
/** The last twelve weeks of what was planned, against what came of it. */
function Kept({ today }: { today: string }) {
  const of = useDated('plan.get', 'plan back', { query: { from: addDays(today, 1 - PLAN), to: addDays(today, 1) } });
  return <div><Label>Your plan</Label><Part of={of} what="Your plan">{({ sessions }) => { const d = planDone(sessions, today); return <Card><Stack gap={3}>{d ? <><Text>{planSaid(d)}</Text><Meter label="Done in 12 weeks" said={share((d.done + d.less) / d.of)} parts={d.less ? [{ share: d.done / d.of, name: 'As planned' }, { share: d.less / d.of, name: 'Shorter or easier' }] : [{ share: d.done / d.of, name: 'As planned' }]} /></> : sessions.length ? <Text>Your plan has only just begun. How much of it you do is here from tomorrow.</Text> : <><Text>With a plan, how much of it you’ve done is here.</Text><Button wide href="/fitness/plan/new">Make a plan</Button></>}</Stack></Card>; }}</Part></div>;
}
