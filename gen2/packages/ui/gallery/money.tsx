// The parts in ../src/more/money.tsx, in every state.
import { useState } from 'preact/hooks';
import { AmountField, Avatar, Button, Choice, Label, Line, Row, Rows, Select, Sheet, Stack, Stepper, Text, type Amount } from '../src/index.ts';
import type { Views } from './all.ts';

type Given = Partial<Parameters<typeof AmountField>[0]>;
/** A field that keeps what it's given, and says what that is, as the screen would have it. */
function One({ start = null, ...rest }: Given & { start?: Amount }) { const [v, set] = useState<Amount>(start); return <><AmountField label="How much was it?" currency="GBP" {...rest} value={v} onChange={set} /><Text size={1} tone="mut">Kept as {String(v)}</Text></>; }
const Steps = ({ start = 1, ...rest }: Partial<Parameters<typeof Stepper>[0]> & { start?: number }) => { const [v, set] = useState(start); return <Stepper label="Growth a year" step={1} {...rest} value={v} onChange={set} />; };
const pounds = (n: number) => (n / 100).toLocaleString('en-GB', { style: 'currency', currency: 'GBP' }), PEOPLE = [['maya', 'Maya'], ['tom', 'Tom'], ['ada', 'Ada']] as const;

export const views: Views = {
  'amount': () => <One />,
  'amount written': () => <One start={340000} />,
  'amount with a hint': () => <Stack><One hint="Fees go in too." /><One start={120000} label="What did all of it cost?" hint="Fees go in too." /></Stack>,
  'amount wrong': () => <Stack><One error="How much was it?" /><One start={0} error="It has to be more than nothing." hint="Fees go in too." /></Stack>,
  'amount unclear': () => { const [v, set] = useState<Amount>(null), [title, name] = useState('Add a payment'), add = () => name('Added'); return <Sheet title={title} onClose={() => {}} footer={<Button kind="go" disabled={typeof v !== 'number'} onClick={add}>Add</Button>}><AmountField label="How much was it?" currency="GBP" value={v} onChange={set} onEnter={add} /></Sheet>; },
  'amount in the way of nothing kept': () => { const [v, set] = useState<number | null>(null); return <Stack><AmountField label="How much was it?" currency="GBP" value={v} onChange={(x) => set(x === 'unclear' ? null : x)} /><Button onClick={() => set(4210)}>Use £42.10</Button><Button onClick={() => set(null)}>Clear it</Button></Stack>; },
  'amount in another currency': () => { const [c, set] = useState('GBP'); return <Stack><One currency={c} /><Select label="Currency" value={c} onChange={set} options={['GBP', 'EUR', 'USD', 'JPY'].map((x) => ({ value: x, label: x }))} /></Stack>; },
  'price': () => { const [v, set] = useState<Amount>(null); return <Stack><AmountField label="Price each" currency="GBP" price value={v} onChange={set} /><Line><Button onClick={() => set(9.14)}>Use £9.14</Button><Button onClick={() => set(.524)}>Use 52.4p</Button></Line><Text size={1} tone="mut">Kept as {String(v)}</Text></Stack>; },
  'amount long': () => <One start={99_999_999_999_999} label="What everything you have ever put away is worth today, all of it together" hint="Every account, every investment and anything else you’ve written down in Money." />,
  'amount off': () => <One start={4210} disabled />,
  'steps': () => <Stack><Rows><Row title="Growth a year" detail="Yours have grown 3.1% a year" wrap end={<Steps start={3.1} step={.5} min={-5} max={10} unit="%" />} /><Row title="For how long" wrap end={<Steps label="For how long" start={20} min={1} max={60} unit={['year', 'years']} />} /></Rows><Label>On its own</Label><Steps label="Copies" start={2} min={0} max={9} /></Stack>,
  'steps at an end': () => <Rows><Row title="At the least" end={<Steps label="At the least" min={1} max={9} unit={['part', 'parts']} />} /><Row title="At the most" end={<Steps label="At the most" start={1000} min={1} max={1000} unit={['part', 'parts']} />} /></Rows>,
  'steps with no end': () => <Rows><Row title="Above or below" end={<Steps label="Above or below" start={-2.5} step={.5} />} /></Rows>,
  // A bill split two ways, as Money has it: what's typed is taken off the rest, and what's left is shown grey.
  'split': () => {
    const [how, set] = useState('parts'), [parts, setParts] = useState([2, 1, 1]), [sums, setSums] = useState<Amount[]>([4000, null, null]), total = 12000, all = parts.reduce((a, b) => a + b, 0);
    const said = sums.filter((x) => typeof x === 'number').reduce((a, b) => a + b, 0), blank = sums.filter((x) => x === null).length, rest = total - said, left = blank ? Math.max(0, rest) / blank : 0, off = sums.includes('unclear') ? 'One of these can’t be read' : rest < 0 ? `${pounds(-rest)} too much` : rest && !blank ? `${pounds(rest)} still to place` : 'It comes to £120.00';
    return <Stack><Choice label="How it’s split" value={how} onChange={set} options={[{ value: 'parts', label: 'By parts' }, { value: 'amount', label: 'By amount' }]} />
      {how === 'parts' ? <Rows>{PEOPLE.map(([id, name], i) => <Row key={id} wrap lead={<Avatar id={id} name={name} />} title={name} detail={pounds(all ? total * parts[i]! / all : 0)} end={<Stepper label={`${name}’s parts`} value={parts[i]!} onChange={(n) => setParts(parts.with(i, n))} step={1} min={0} max={1000} unit={['part', 'parts']} />} />)}</Rows>
        : <><Stack gap={2}>{PEOPLE.map(([id, name], i) => <AmountField key={id} label={name} currency="GBP" value={sums[i]!} onChange={(v) => setSums((x) => x.with(i, v))} placeholder={`${pounds(left)}, what’s left`} />)}</Stack><Text live size={2}>{off}</Text></>}</Stack>;
  },
};
