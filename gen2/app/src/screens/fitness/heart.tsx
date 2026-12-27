// A heart through the day, beside Progress, at /fitness/progress/heart: how it is against what's usual for them, what that does to today, and the day itself.
import { useState } from 'preact/hooks';
import { Button, Card, Detail, Empty, Figure, Figures, Label, Line, ReadChart, Row, Rows, Sheet, Stack, Text, say } from '@inflite/ui';
import { call, online, refresh, useRoute } from '../../data.ts'; import { useTitle } from '../../router.ts';
import { useNow } from '../../parts/now.ts'; import { Ready } from '../../parts/state.tsx'; import { Trouble, useDoing } from '../../parts/doing.tsx'; import { addDays, dateName } from '../../parts/words.ts';
import { useDated } from './going.tsx'; import { beatPoints, daySaid, heartRows, heartSaid, todaySaid, type Heart as Of } from './heart-said.ts';

export default function Heart() {
  useTitle('Heart'); const { today } = useNow(), [day, go] = useState(today), of = useDated('fitness.heart', `heart ${day}`, { params: { day } }), [sure, ask] = useState(false);
  return <Detail title="Heart"><Stack gap={5}><Ready of={of} what="Your heart" lines={6} empty={(d) => !d.first && !heartRows(d).length} none={<Empty title="Nothing from your heart yet" action={<Button kind="go" href="/settings/connections/apple-health">Set it up</Button>}>Your iPhone can send what your watch reads, all through the day. InFlite learns what’s usual for you, and eases a hard session when your heart says you need it.</Empty>}>{(d) => <Shown d={d} day={day} today={today} go={go} />}</Ready>
    {of.data?.first && <Line><Button kind="plain" disabled={!online.value} onClick={() => ask(true)}>Take these readings away</Button></Line>}
    {sure && <Forget onClose={() => ask(false)} />}</Stack></Detail>;
}
function Shown({ d, day, today, go }: { d: Of; day: string; today: string; go: (day: string) => void }) {
  const fit = useRoute('fitness.get', {}), rows = heartRows(d), said = heartSaid(rows, day === today), points = beatPoints(d), next = day === today && fit.data ? todaySaid(fit.data) : null, last = points.findLastIndex((p) => p.value !== null);
  return <><Stack gap={3}>{said && <Text size={5} strong live>{said}</Text>}
    {rows.length > 0 && <Rows>{rows.map((r) => <Row key={r.name} wrap title={r.name} detail={r.detail} end={<Text as="span" size={4} strong num>{r.value}</Text>} />)}</Rows>}</Stack>
    {next && <div><Label>Today</Label><Rows><Row wrap title={next.title} detail={next.detail} href={next.href} /></Rows></div>}
    <div><Label end={<Line gap={2}><Button kind="plain" disabled={!d.first || day <= d.first} onClick={() => go(addDays(day, -1))}>Earlier</Button><Button kind="plain" disabled={day >= today} onClick={() => go(addDays(day, 1))}>Later</Button></Line>}>{dateName(day, today)}</Label><Card>{last < 0 ? <Text>{day === today ? 'Nothing yet today. It’s here once your iPhone has sent it.' : 'No readings that day.'}</Text> : <Stack gap={3}><Text>{daySaid(d)}</Text>
      <ReadChart key={`${day} ${last}`} label="Your heart rate through the day" points={points} summary={daySaid(d)} format={(n) => String(Math.round(n))} least={30} first={last} table={{ head: ['Time', 'Heart rate'] }} />{d.hrv.length > 0 && <Figures><Figure value={`${Math.round(d.hrv.at(-1)![1])} ms`}>{`variability at ${String(Math.floor(d.hrv.at(-1)![0] / 60)).padStart(2, '0')}:${String(d.hrv.at(-1)![0] % 60).padStart(2, '0')}`}</Figure></Figures>}</Stack>}</Card></div>
    <Text size={2} tone="mut">It takes two signs that agree before a session is eased, and nothing here ever makes one harder. This is a guide to training, not to your health.</Text></>;
}
function Forget({ onClose }: { onClose: () => void }) {
  const d = useDoing(), go = async () => { const r = await d.run(() => call('fitness.heart.forget', {})); if (!r.ok) return; void refresh((n) => n === 'fitness.heart'); say('Your heart readings are gone'); onClose(); };
  return <Sheet title="Take your heart readings away?" onClose={onClose} footer={<><Button onClick={onClose}>Keep them</Button><Button kind="bad" disabled={!!d.busy} onClick={() => { void go(); }}>{d.busy ? 'Taking them away' : 'Take them away'}</Button></>}><Stack><Text>Everything your iPhone has sent of your heart through the day goes for good. Your nights stay, and new readings still come in until you disconnect Apple Health.</Text><Trouble of={d.error} /></Stack></Sheet>;
}
