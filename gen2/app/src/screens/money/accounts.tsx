// Accounts: what's in each and how long ago that was so, and writing one down.
import type { ComponentChildren } from 'preact';
import { Choice, Empty, Field, Label, Row, Rows, Stack, Text } from '@inflite/ui';
import { sourceOf } from '../../parts/kinds.ts'; import { useNow } from '../../parts/now.ts'; import { useSpaces } from '../../parts/where.tsx';
import { AmountOnDay, FormFrame, useForm } from './form.tsx'; import type { Open } from './sheets.tsx';
import { ageSaid, isCash, signed, sumsSaid, totals, under, type Answer, type Cash } from './sums.ts';

export function Accounts({ m, open, statement }: { m: Answer; open: (o: Open) => void; statement: ComponentChildren }) {
  const { now, zone } = useNow(), { spaces } = useSpaces(), all = m.kept.filter(isCash).filter((i) => i.data.kind === 'account'), sums = totals(all.map((i) => ({ currency: i.data.currency, amount: i.data.amount })));
  return <div><Label>Accounts</Label>{!all.length ? <Rows><Row wrap title="No accounts yet" detail={`Write down a balance${statement ? ', or read a statement that has one' : ''}.`} onOpen={() => open({ is: 'add', form: 'account' })} /></Rows> : <Stack gap={2}><Rows>{all.map((i) => <Row key={i.id} wrap title={i.title} detail={under(ageSaid(i.allDay ? `${i.allDay}T12:00:00.000Z` : i.updated, now, zone), sourceOf(i, spaces))} onOpen={() => open({ is: 'item', id: i.id })} end={<Text as="span" size={2} num strong>{signed(i.data.amount, i.data.currency)}</Text>} />)}</Rows>{all.length > 1 && <Text size={2} tone="mut">{`Together, ${sumsSaid(sums, '£0', true)}.`}</Text>}</Stack>}</div>;
}
export function AccountForm({ item, onClose }: { item?: Cash; onClose: () => void }) {
  const f = useForm({ form: 'account', item, onClose }), { d, set, wrong } = f;
  return <FormFrame of={f}><Field label="Name" value={d.name} onInput={(v) => set({ name: v })} error={wrong.name} maxLength={200} autoFocus={!item} />
    <Choice label="Whether it’s yours or owed" value={d.other ? 'owed' : 'have'} onChange={(v) => set({ other: v === 'owed' })} options={[{ value: 'have', label: 'You have it' }, { value: 'owed', label: 'You owe it' }]} /><AmountOnDay of={f} amount="How much is in it" day="On what day" /></FormFrame>;
}
