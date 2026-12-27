// The parts in ../src/more/invest.tsx, in every state.
import { useState } from 'preact/hooks';
import { Move, Ordered, Reads, Row, Rows, Stepped, Valued } from '../src/index.ts';
import type { Views } from './all.ts';

const ALL = [['a', 'Harbour & Vale', '£1,096.80', 1.2], ['b', 'Tideline Group', '£168', -.8], ['c', 'An investment trust with a name that goes on for longer than there’s room for', '£24', 0], ['d', 'Hush plc', 'No price yet', null]] as const;
const line = ([id, name, value, by]: typeof ALL[number]) => <Row key={id} title={name} detail="120 shares. ISA" href={`#${id}`} end={<Valued value={value} quiet={by === null}>{by !== null && <Move by={by} said={by ? `${Math.abs(by)}%` : undefined} />}</Valued>} />;
export const views: Views = {
  'worth and how it moved': () => <Stepped><Rows>{ALL.map(line)}</Rows></Stepped>,
  'things to read': () => <Reads all={[{ title: 'Harbour & Vale to build two more slipways', detail: 'The Ledger, today. Opens ledger.example', href: 'https://ledger.example/a' }, { title: 'A headline that’s long enough to go on to a second line on a phone, and perhaps on to a third', detail: 'Weekly, yesterday. Opens weekly.example', href: 'https://weekly.example/b' }]} />,
  'your own order': () => { const [all, set] = useState([...ALL]); return <Ordered all={all.map((x) => ({ id: x[0], name: x[1], row: line(x), fixed: x[0] === 'd' }))} onMove={(id, to) => set((was) => { const next = [...was]; next.splice(to, 0, ...next.splice(next.findIndex((x) => x[0] === id), 1)); return next; })} />; },
};
