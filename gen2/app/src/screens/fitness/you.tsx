// You, at /fitness/you: how much you've done this week, this month and this year, what you did last, and your numbers.
import type { ComponentType } from 'preact';
import { useState } from 'preact/hooks';
import { Beside, Button, Card, Choice, Empty, Figure, Figures, Label, Line, Row, Rows, Stack, Text, WhoHead } from '@inflite/ui';
import { me, useRoute } from '../../data.ts'; import { useTitle, type ScreenProps } from '../../router.ts';
import { faceOf } from '../../parts/faces.ts'; import { useNow } from '../../parts/now.ts';
import { DoneRow } from './bits.tsx'; import { Part } from './going.tsx'; import { numbers } from './numbers-kept.ts'; import { nameOf, sinceSaid as numberSince, standing, valueSaid } from './numbers-said.ts'; import { useFitness } from './reads.ts'; import { Top } from './top.tsx'; import { SPANS, noneSaid, rowSaid, sinceSaid, spanName, totalsOf, type Span } from './you-said.ts';

const You: ComponentType<ScreenProps> = () => {
  useTitle('You'); const who = me.value, { today } = useNow(), f = useFitness(), t = useRoute('fitness.totals', {}), row = rowSaid(t.data, today), none = f.data?.count === 0;
  return <Stack><Top on="you" />{who && <WhoHead id={who.account} name={who.name} src={faceOf(who.account)}>{f.data && <Text size={2} tone="mut">{sinceSaid(f.data.count, f.data.first, today)}</Text>}{row && <Text size={2} strong>{row}</Text>}</WhoHead>}
    <Beside side={<Numbers today={today} />}>{none ? <Empty title="What you do adds up here" action={<Line><Button kind="go" href="/fitness/sources">{me.value?.role === 'guest' ? 'Add files' : 'Connect a watch or an app'}</Button><Button href="/fitness/record">Record one now</Button></Line>}>Your distance, climbing and time, by week, month and year.</Empty> : <><Totals of={t} today={today} /><Newest /></>}</Beside></Stack>;
};
export default You;

function Totals({ of, today }: { of: ReturnType<typeof useRoute<'fitness.totals'>>; today: string }) {
  const [which, set] = useState<Span>('week');
  return <section><Label>What you’ve done</Label><Stack gap={3}><Choice label="How long" value={which} onChange={set} options={SPANS} />
    <Card><Part of={of} what="Your totals" lines={3}>{(t) => { const all = totalsOf(t, which), name = spanName(which, t.on, today); return <Stack gap={3}><Text strong live>{name}</Text>{all.length ? <Figures>{all.map((x, i) => <Figure key={x.label} value={x.value} main={!i}>{x.label}</Figure>)}</Figures> : <Text tone="mut">{noneSaid(t.sport)}</Text>}</Stack>; }}</Part></Card></Stack></section>;
}
function Newest() {
  const of = useRoute('fitness.activities', { query: { limit: 5 } });
  return <section><Label end={<Button kind="plain" href="/fitness/activities">All of them</Button>}>Activities</Label><Part of={of} what="Your activities" lines={5}>{(d) => d.activities.length ? <Rows>{d.activities.map((a) => <DoneRow key={a.id} a={a} />)}</Rows> : <Text tone="mut">None yet.</Text>}</Part></section>;
}
function Numbers({ today }: { today: string }) {
  const of = useRoute('fitness.numbers', {}), waits = numbers.all.value;
  return <section><Label end={<Button kind="plain" href="/fitness/numbers">See all</Button>}>Your numbers</Label><Part of={of} what="Your numbers" lines={4}>{(d) => { const { known } = standing(d.entries, waits, today); return <Rows>{known.length ? known.map((k) => <Row key={k.what} wrap title={nameOf(k.what)} detail={numberSince(k, today)} end={<Text as="span" strong num>{valueSaid(k.what, k.value)}</Text>} href="/fitness/numbers" />) : <Row wrap title="Add what you know" detail="Your weight, FTP or heart rate, so effort’s measured against you" href="/fitness/numbers" />}</Rows>; }}</Part></section>;
}
