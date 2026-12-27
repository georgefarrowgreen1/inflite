// Where your training comes from, at /fitness/sources: each service and how it is, years of it coming in, files, and whose sleep is used. What's
// done to one of them is on its own page, in Settings.
import type { ComponentType } from 'preact';
import { useState } from 'preact/hooks';
import type { Fitness, FitSettings } from '@inflite/contract';
import { Banner, Beside, Button, Card, Empty, Label, Progress, Row, Rows, Select, Stack, Text, Waiting } from '@inflite/ui';
import { load, me, online, useRoute } from '../../data.ts'; import { useTitle, type ScreenProps } from '../../router.ts';
import { offeredTo } from '../../parts/getting-in.ts'; import { Trouble, useLatest } from '../../parts/doing.tsx'; import { useNow } from '../../parts/now.ts'; import { Failed, NeedsConnection, Older } from '../../parts/state.tsx';
import { choose, useTold } from './source-reads.ts'; import { NIGHTS, historyOf, placeSaid, placesOf, wrongSaid, type Connection, type Told } from './sources-said.ts'; import { Top } from './top.tsx';

type Adds = ComponentType<{ onClose: () => void }>;
const Sources: ComponentType<ScreenProps> = () => {
  useTitle('Where it comes from'); const of = useRoute('connections.list', {}, { fresh: 60e3 }), fit = useRoute('fitness.get', {}).data, told = useTold(true), { now, zone } = useNow(), [Add, set] = useState<Adds | null>(null), all = of.data && placesOf(offeredTo(of.data.connections, me.value?.role));
  const add = () => { void load(() => import('./add.tsx')).then((m) => { if (m.AddFiles) set(() => m.AddFiles as Adds); }, () => {}); };
  return <Stack gap={4}><Top />{!all ? of.error && !of.waiting ? <Failed error={of.error} what="Where it comes from" onRetry={() => { void of.refresh(); }} /> : <Waiting lines={5} label="Loading where it comes from" />
    : <><Older of={of} />{!all.on.length ? <None of={all.off} soon={all.soon} add={add} count={fit?.count ?? 0} /> : <>
      {all.on.map((c) => { const w = wrongSaid(c); return w && <Banner key={c.id} tone="bad" action={<Button href={`/settings/connections/${c.id}`}>{w.todo}</Button>}>{w.say}</Banner>; })}{fit && <History on={all.on} fit={fit} />}
      <Beside side={<><Files add={add} />{fit && <Sleep fit={fit} />}</>}>
        <Places label="Connected" of={all.on} say={(c) => placeSaid(c, told?.find((t: Told) => t.source === c.id), now, zone)} /><Places label="You could add" of={all.off} say={(c) => c.gives} /><Places label="Waiting on someone else" of={all.soon} say={(c) => c.note ?? c.gives} /></Beside></>}</>}
    {Add && <Add onClose={() => set(null)} />}</Stack>;
};
export default Sources;

const Places = ({ label, of, say }: { label: string; of: Connection[]; say: (c: Connection) => string }) => of.length > 0 && <div><Label>{label}</Label><Rows>{of.map((c) => <Row key={c.id} wrap title={c.name} detail={say(c)} href={c.state === 'soon' ? undefined : `/settings/connections/${c.id}`} />)}</Rows></div>;
const Files = ({ add }: { add: () => void }) => <div><Label>Files</Label><Rows><Row wrap title="Add files" detail="FIT, GPX or TCX, from a watch, a bike computer or another app" onOpen={add} /></Rows></div>;
/** Nothing's connected. What's in it already came from files, or was recorded here. */
function None({ of, soon, add, count: n }: { of: Connection[]; soon: Connection[]; add: () => void; count: number }) {
  return <><Empty title="Bring your training in" action={<Stack gap={2}>{of.map((c, i) => <Button key={c.id} wide kind={i ? undefined : 'go'} href={`/settings/connections/${c.id}`}>{`Connect ${c.name}`}</Button>)}<Button wide kind={of.length ? undefined : 'go'} onClick={add}>Add files</Button></Stack>}>{of[0]?.id === 'garmin' ? 'Garmin has your recordings and your sleep, so it’s a good one to start with. What you’ve done before comes too, and nothing’s changed there.' : of.length ? 'What you’ve done before comes too, and nothing’s changed there.' : 'From a watch, a bike computer or another app, as FIT, GPX or TCX files.'}</Empty>
    {n > 0 && <Text size={2} tone="mut">What’s here already came from files, or was recorded here.</Text>}<Places label="Waiting on someone else" of={soon} say={(c) => c.note ?? c.gives} /></>;
}
function History({ on, fit }: { on: Connection[]; fit: Fitness }) {
  const h = historyOf(on, fit); return h && <Card title="InFlite is reading your history"><Stack gap={3}><Text>It carries on when this is closed.</Text><Progress label={h.label} value={h.value} said={h.said} /></Stack></Card>;
}
function Sleep({ fit }: { fit: Fitness }) {
  const it = useLatest((nights: FitSettings['nights']) => choose({ nights })), value = it.shown ?? fit.settings.nights;
  return <div><Label>Sleep</Label><Stack gap={2}>{online.value ? <Select label="Sleep comes from" value={value} onChange={it.put} options={NIGHTS} /> : <><Text>{`Sleep comes from: ${NIGHTS.find((x) => x.value === value)!.label.replace(/^W/, 'w')}`}</Text><NeedsConnection>Changing it needs a connection.</NeedsConnection></>}<Trouble of={it.error} /></Stack></div>;
}
