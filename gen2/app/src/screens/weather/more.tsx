// Everything there is to know about today that isn't in the forecast's own sentence.
import { Glyph, Label, Row, Rows, Text } from '@inflite/ui';
import type { Fcast } from '../../parts/sky.ts';
import { detailOf } from './detail.ts';
import { units } from './units.tsx';

/** Everything else there is to know about now, each with what it means. */
export function More({ f, today }: { f: Fcast; today: string }) {
  const { all, unread } = detailOf(f, today, units.value);
  return <div><Label>Today in detail</Label><Rows>{all.map((x) => <Row key={x.title} wrap lead={<Glyph name={x.glyph} />} title={x.title} detail={x.detail} />)}</Rows>{unread && <Text size={2} tone="mut">{unread}</Text>}</div>;
}
