// Races to come and done, at /fitness/races.
import type { ComponentType } from 'preact';
import { useState } from 'preact/hooks';
import { Beside, Button, Card, Empty, Label, Row, Rows, Stack, Text, Tile, Waiting } from '@inflite/ui';
import type { Race } from '@inflite/contract';
import { online, useItem } from '../../data.ts'; import { useNow } from '../../parts/now.ts'; import { Failed, NeedsConnection, Older } from '../../parts/state.tsx'; import { distance } from '../../parts/words.ts';
import { at, go, useTitle, type ScreenProps } from '../../router.ts';
import { KINDS } from './plan-draft.ts'; import { daysSaid, sorted, timeSaid, whenSaid } from './race.ts'; import { mine, useRaces, useWaiting } from './race-reads.ts'; import { RaceSheet } from './race-sheets.tsx'; import { isRoute } from './routes/keeping.ts'; import { Top } from './top.tsx';

export const hrefOf = (r: Pick<Race, 'id'>) => `/fitness/races/${encodeURIComponent(r.id)}`;
export const kindName = (kind: Race['kind']) => KINDS.find((k) => k.value === kind)?.label ?? 'Something else';
/** For everyone but whoever runs InFlite, until they say otherwise. */
export const NotYet = () => <Empty title="Races aren’t open yet" action={<Button href="/fitness/plan">Go to your plan</Button>}>The race your plan is for is in your diary, and your plan builds for it.</Empty>;
/** "Time trial, 16 km" */
function Sort({ of }: { of: Race }) { const { item } = useItem(of.route ?? null); return <>{[kindName(of.kind), isRoute(item) && !!item.data.distance && distance(item.data.distance)].filter(Boolean).join(', ')}</>; }

const Races: ComponentType<ScreenProps> | null = () => {
  useTitle('Races'); useWaiting(); const r = useRaces(), { today, zone } = useNow(), [adding, add] = useState(false), d = r.data; if (!mine()) return <Stack><Top /><NotYet /></Stack>;
  const here = at.value.path.split('?')[0], all = d && sorted(d.races, today), one = (x: Race) => <Row key={x.id} wrap lead={<Tile glyph="flag" />} title={x.name} detail={<>{`${whenSaid(x, zone, today)}. `}<Sort of={x} /></>} end={x.result ? timeSaid(x.result.seconds) : x.day >= today ? daysSaid(x.day, today) : 'No time yet'} href={hrefOf(x)} on={here === hrefOf(x)} />;
  const next = all?.next, button = <Button kind="plain" glyph="plus" disabled={!online.value} onClick={() => add(true)}>Add a race</Button>;
  return <Stack gap={4}><Top />{d && <Older of={r} />}
    {!all ? r.error && !r.waiting ? <Failed error={r.error} what="Your races" onRetry={() => { void r.refresh(); }} /> : <Waiting lines={5} label="Loading your races" />
      : !d.races.length ? <Empty title="No races yet" action={<Button kind="go" disabled={!online.value} onClick={() => add(true)}>Add a race</Button>}>Give it a day and your plan builds for it. Give it a course and InFlite works out how to pace it.</Empty>
      : <Beside side={all.done.length > 0 && <section><Label>Done</Label><Rows>{all.done.map(one)}</Rows></section>}><Stack gap={4}>
          <section><Label end={button}>Next</Label>{next ? <Card title={<Text as="span" size={5} strong>{next.name}</Text>} href={hrefOf(next)} on={here === hrefOf(next)}><Stack gap={2}><Text strong size={4}>{daysSaid(next.day, today)}</Text><Text>{whenSaid(next, zone, today)}</Text><Text tone="mut"><Sort of={next} /></Text></Stack></Card> : <Text tone="mut">Nothing to come yet.</Text>}</section>
          {all.ahead.length > 0 && <section><Label>After that</Label><Rows>{all.ahead.map(one)}</Rows></section>}</Stack></Beside>}
    <NeedsConnection>Adding a race needs a connection.</NeedsConnection>{adding && <RaceSheet onClose={() => add(false)} onDone={(x) => { add(false); go(hrefOf(x)); }} />}</Stack>;
};
export default Races;
