// The parts in ../src/more/effort.tsx, in every state.
import { useState } from 'preact/hooks';
import { Button, Field, Label, Line, Row, Rows, Stack, Text } from '../src/index.ts'; import { EffortKey, LapList, ListBeside, RowEdit, type LapLine } from '../src/more/effort.tsx';
import type { Views } from './all.ts';

const lap = (n: number, x: Partial<LapLine> = {}): LapLine => ({ n, time: `5:0${n % 10}`, far: '2.4 km', main: `${200 + n * 7 % 60} W`, heart: String(140 + n % 20), share: .4 + n * 7 % 60 / 100, ...x });
const heads = { time: 'Time', far: 'Distance', main: 'Power', heart: 'Heart' };
const Laps = ({ n }: { n: number }) => { const [on, set] = useState<number | null>(2); return <LapList laps={Array.from({ length: n }, (_, i) => lap(i + 1))} heads={heads} on={on} onPick={(k) => set(on === k ? null : k)} />; };
export const views: Views = {
  key: () => <Stack><EffortKey label="What the colours are" items={['Recovery', 'Endurance', 'Tempo', 'Threshold', 'VO₂ max', 'Anaerobic', 'Sprint'].map((name, i) => ({ level: (i + 1) as 1, name }))} /><EffortKey label="What the colours are" items={[{ level: 1, name: 'Slower than 6:10 a km' }, { level: 3, name: '5:20 to 5:45' }, { level: 7, name: '4:30 a km or faster' }]} /></Stack>,
  laps: () => <Stack><Label>Two</Label><Laps n={2} /><Label>A pool: only time and distance</Label><LapList laps={[1, 2, 3].map((n) => lap(n, { main: '', heart: '', share: 0 }))} heads={{ ...heads, main: '', heart: '' }} onPick={() => {}} /></Stack>,
  edit: () => <Rows><Row title="Morning ride" detail="5 December, 27 km" end={<Button kind="plain" expanded>Change</Button>} /><RowEdit><Field label="Name" value="Morning ride" onInput={() => {}} /><Line gap={2}><Button>Done</Button><Button kind="plain">Take it off the list</Button></Line></RowEdit><Row title="Evening run" detail="6 December, 11 km" /></Rows>,
  beside: () => <ListBeside top={<Field label="Find one by its name" value="" onInput={() => {}} />} side={<div><Label>The last four weeks</Label><Text>14 h 20 min</Text></div>}><Rows>{['Ditchling loop', 'Along the river', 'Coast road'].map((t) => <Row key={t} title={t} end="Load 44" />)}</Rows></ListBeside>,
  'laps-many': () => <Laps n={100} />,
};
