// Rides and races in Astra, arranged with others: theirs, those they could join, those that have been, and where each space meets.
import type { ComponentType } from 'preact';
import { useState } from 'preact/hooks';
import { Button, Empty, Label, Line, RouteLine, Row, Rows, Select, Sheet, Stack, Text, Title, say } from '@inflite/ui';
import type { AnswerOf } from '@inflite/contract';
import { call, me, online, refresh, useRoute } from '../../data.ts';
import { at, go, type ScreenProps } from '../../router.ts';
import { Trouble, useDoing } from '../../parts/doing.tsx';
import { isOpen } from '../../parts/item.tsx';
import { Me } from '../../parts/me.tsx';
import { useNow } from '../../parts/now.ts';
import { More, NeedsConnection, Older, Ready } from '../../parts/state.tsx';
import { useSpaces } from '../../parts/where.tsx';
import { cafes, courseOf } from './courses.ts';
import { detailOf, parted, ridersSaid, whenShort, type Listed } from './event-words.ts';
import { MakeEvent } from './make.tsx';
import { SheetIs } from '../../parts/sheet-is.tsx';

export type Base = AnswerOf<'astra.events'>['bases'][number];
const FEW = 10, NEW = '/astra/events?new=yes';
export const eventHref = (id: string) => `/astra/event/${encodeURIComponent(id)}`;

const Events: ComponentType<ScreenProps> = ({ pane, query }) => {
  const next = useRoute('astra.events', {}), past = useRoute('astra.events', { query: { past: '1' } }), { now, zone } = useNow(), { spaces } = useSpaces(), [most, show] = useState(FEW), [base, setBase] = useState<Base | null>(null), guest = me.value?.role === 'guest', making = !!query.new && !guest;
  const { yours, open, been } = parted(next.data?.events ?? [], past.data?.events ?? [], now), none = !yours.length && !open.length && !been.length, nothing = !!next.data && !!past.data && none, bases = next.data?.bases ?? [], spaceOf = (id: string) => spaces.find((s) => s.id === id)?.name;
  // (with one of them open beside the list, the main thing to do is that one's)
  const add = !guest && <Button kind={at.value.pane ? undefined : 'go'} glyph="plus" href={NEW}>New event</Button>;
  const list = (label: string, all: Listed[], over = false) => all.length > 0 && <div><Label>{label}</Label><Rows>{all.map((x) => { const href = eventHref(x.e.id), course = courseOf(x.e.course, x.e.kind); return <Row key={x.e.id} wrap lead={course && <RouteLine {...course.line} size="mark" />} title={x.e.title} detail={`${detailOf(x, spaceOf)} · ${ridersSaid(x.e, over)}`} end={whenShort(x.e, now, zone)} href={href} on={isOpen(href)} />; })}</Rows></div>;
  return <Stack>{!pane && <Title title="Events" back={{ label: 'Back to Astra', href: '/astra' }} end={<Me />} />}{!nothing && next.data && add && <Line>{add}</Line>}
    <Ready of={next} what="Your events" lines={4}>{() => <>
      {nothing ? <Empty title="No events yet" action={add}>{guest ? 'When someone asks you to ride with them, it’ll be here.' : 'Make one for a space or for friends. It goes in the calendar of everyone who joins.'}</Empty> : <>{list('Yours', yours)}{list('Open to you', open)}{!yours.length && !open.length && <Text tone="mut">Nothing’s coming up.</Text>}</>}
      {past.error && past.error.code !== 'offline' && <Older of={past} />}{list('Been', been.slice(0, most), true)}{been.length > most && <More next="more" onMore={() => show(most + 40)} />}
      {bases.length > 0 && <div><Label>Where you meet</Label><Rows>{bases.map((b) => <Row key={b.space} title={b.name} detail={cafes.find((c) => c.road === b.cafe)?.name ?? 'No café yet'} onOpen={b.mine ? () => setBase(b) : undefined} />)}</Rows></div>}</>}</Ready>
    {making && <MakeEvent onClose={() => go('/astra/events', { replace: true })} onMade={(id) => go(eventHref(id), { replace: true })} />}{base && <Meet of={base} onClose={() => setBase(null)} />}</Stack>;
};
export default Events;

/** The café on the coast road where a space's rides gather. */
export function Meet({ of: b, onClose }: { of: Base; onClose: () => void }) {
  const [road, pick] = useState(String(b.cafe ?? '')), doing = useDoing(), cafe = cafes.find((c) => String(c.road) === road);
  const save = async () => { if ((await doing.run(() => call('astra.base', { params: { space: b.space }, body: { cafe: cafe?.road ?? null } }))).ok) { say(cafe ? `${b.name} meets at ${cafe.name}` : `${b.name} has nowhere to meet now`); void refresh((n) => n === 'astra.events'); onClose(); } };
  return <Sheet title={`Where ${b.name} meets`} onClose={onClose} footer={<Button kind="go" disabled={!!doing.busy || !online.value} onClick={() => { void save(); }}>Save</Button>}><SheetIs a="f" /><Stack><Select label="Café" value={road} onChange={pick} hint="Everyone in the space can see it." options={[{ value: '', label: 'Nowhere yet' }, ...cafes.map((c) => ({ value: String(c.road), label: c.name }))]} /><NeedsConnection>Choosing one needs a connection.</NeedsConnection><Trouble of={doing.error} /></Stack></Sheet>;
}
