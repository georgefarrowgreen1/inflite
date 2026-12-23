// Gone back to the older InFlite, what was written here that it can't hold: to read, and to keep a copy of. It goes back by itself if they move again.
import { useState } from 'preact/hooks';
import { Button, Label, Line, Row, Rows, Stack, say } from '@inflite/ui';
import { useRoute } from '../../data.ts';
import { keep } from '../../parts/copy.ts';
import { useNow } from '../../parts/now.ts';
import { dayAt } from '../../parts/words.ts';
import { linesOf, sheetOf } from '../money/aside.ts';
import { csv } from '../money/earn.ts';

const NAME = 'Investments written in InFlite.csv';
/** (the whole of it is in the spreadsheet) */
const short = (all: string[]) => all.length > 3 ? [...all.slice(0, 3), `and ${all.length - 3} more`] : all;
export function PutAside() {
  const all = useRoute('moves.aside', { params: { id: 'money' } }, { fresh: 60e3 }).data?.items, { now, zone } = useNow(), [every, setEvery] = useState(false); if (!all?.length) return null; const some = every || all.length <= 6 ? all : all.slice(0, 5);
  return <Stack gap={3}><div><Label>Written here since the move, and not in the older InFlite</Label><Rows>{some.map((x) => <Row key={x.id} wrap title={x.title} detail={short(linesOf(x, dayAt(zone, now))).map((s, i) => <span key={i}>{i > 0 && <br />}{s}</span>)} />)}</Rows>{some.length < all.length && <Button kind="plain" onClick={() => setEvery(true)}>{`Show all ${all.length}`}</Button>}</div>
    <Line><Button glyph="file" onClick={() => { keep(new Blob(['\ufeff', csv(sheetOf(all))], { type: 'text/csv' }), NAME); say(`“${NAME}” is with your downloads`); }}>Save as a spreadsheet</Button></Line></Stack>;
}
