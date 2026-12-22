// Investments: what each is worth, what they come to, and how old those prices are.
import { Figure, Figures, Label, Row, Rows, Stack, Text } from '@inflite/ui';
import { useNow } from '../../parts/now.ts'; import { count, money } from '../../parts/words.ts';
import type { Open } from './sheets.tsx'; import { ageSaid, gainSaid, heldTotals, holdingsOf, sumsSaid, under, unitsSaid, type Answer } from './sums.ts';

export function Investments({ m, open }: { m: Answer; open: (o: Open) => void }) {
  const { now, zone } = useNow(), all = holdingsOf(m), { sums, unpriced } = heldTotals(all), live = all.some((h) => h.live), inv = m.investments;
  return <div><Label>Investments</Label>{!all.length ? <Rows><Row wrap title="No investments yet" detail="Write down what you hold, what it cost and what it’s worth." onOpen={() => open({ is: 'add', form: 'holding' })} /></Rows> : <Stack gap={3}><Figures><Figure value={sumsSaid(sums, 'No prices just now')}>{live && inv?.change ? `${inv.change > 0 ? 'Up' : 'Down'} ${money(inv.change, inv.currency)} since the last close` : all.length === 1 ? 'in one investment' : `in ${count(all.length, 'investment')}`}</Figure></Figures>
    <Rows>{all.map((h) => <Row key={h.key} wrap title={h.name} detail={under(ageSaid(h.at, now, zone, h.live ? 'Priced' : 'As of'), gainSaid(h) ?? unitsSaid(h.units))} onOpen={() => open(h.item ? { is: 'item', id: h.item.id } : { is: 'held', key: h.key })} end={<Text as="span" size={2} num strong={h.value !== null}>{h.value === null ? 'No price' : money(h.value, h.currency)}</Text>} />)}</Rows>
    <Text size={2} tone="mut">{`${inv?.credit ?? ''}${unpriced ? ` ${unpriced === 1 ? 'One has' : `${unpriced} have`} no price just now, so ${unpriced === 1 ? 'it isn’t' : 'they aren’t'} in the total.` : ''}`.trim()}</Text></Stack>}</div>;
}
