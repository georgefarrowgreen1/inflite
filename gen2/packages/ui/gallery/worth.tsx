// The parts in ../src/more/worth.tsx, in every state.
import { Adds, Button, Card, DueRows, Earns, Glance, Glances, InOut, Row, Rows, Stack, Worth, WorthMark, WorthWait, type DueRow, type RidgeDay, type ViewLight } from '../src/index.ts';
import type { Views } from './all.ts';

const pounds = (n: number) => `£${n.toLocaleString('en-GB')}`, YEAR = [610, 624, 618, 640, 671, 655, 602, 588, 631, 668, 690, 684, 712, 730].map((v, i): RidgeDay => ({ day: `${i + 1} December`, said: pounds(v * 10), value: v * 10 })), nothing = () => {};
const land = { name: 'Investments', value: '£7,300', href: '#held', by: 1, said: 'Up £46 today, 0.6%' }, water = { name: 'Accounts', value: '£4,900', href: '#accounts', detail: 'As of yesterday' };
const View = ({ light = 'day', ridge = YEAR }: { light?: ViewLight; ridge?: RidgeDay[] }) => <Worth name="Altogether" value="£12,200" light={light} deep={.4} ridge={ridge} label="What your investments have been worth, over a year" land={land} water={water} />;
const due = (x: Partial<DueRow> & { key: string; title: string }): DueRow => ({ month: 'Dec', n: 21, day: '21 December', detail: 'Monday', amount: '£42.10', onOpen: nothing, act: <Button>Pay</Button>, ...x });
export const views: Views = {
  'at first light': () => <View light="dawn" />, 'by day': () => <View />, 'at dusk': () => <View light="dusk" />, 'at night': () => <View light="night" />,
  'worth the same all year': () => <View ridge={YEAR.map((d) => ({ ...d, value: 6000, said: '£6,000' }))} />,
  'only accounts': () => <Worth name="Altogether" value="£4,900" light="dusk" deep={1} water={{ name: 'Savings', href: '#accounts', detail: 'As of yesterday' }} />,
  'only investments, with nothing to draw': () => <Worth name="Altogether" value="£7,300" light="night" deep={0} land={land}><p>Not in this: a fund with no price just now</p></Worth>,
  'a figure that’s longer than there’s room for': () => <Worth name="Altogether" value="£1,284,913,207.45 and €48,210,554.10" light="day" deep={.5} ridge={YEAR} label="What it’s been worth" land={{ ...land, value: '£1,240,613,207.45' }} water={{ ...water, value: '£44,300,000 and €48,210,554.10' }} />,
  'on its way': () => <WorthWait label="Getting your money" />,
  marks: () => <Rows>{([['water', undefined], ['land', YEAR.map((d) => d.value)], ['land', undefined], ['owed', undefined]] as const).map(([of, line], i) => <Row key={i} lead={<WorthMark of={of} line={line as number[] | undefined} glyph={of === 'land' ? 'up' : 'money'} />} title={of} />)}</Rows>,
  'coming up': () => <DueRows label="Coming up" rows={[due({ key: 'a', title: 'Water', late: true, detail: '2 days late' }), due({ key: 'b', title: 'Film Club', detail: 'Taken Monday', often: 'a month', act: undefined }), due({ key: 'c', title: 'A bill with a name that’s a good deal longer than there’s room for on a phone', amount: '£1,240,000' }), due({ key: 'd', title: 'No day on it', month: undefined, n: undefined, day: undefined, detail: 'No day on it' }), due({ key: 'e', title: 'Refund', amount: '+£18', more: true, act: undefined })]} foot={<Button kind="plain">All 9</Button>} />,
  glances: () => <Glances><Glance value="£57.48" name="a month in subscriptions" href="#s" /><Glance value="£11,500 left" name="to put in ISAs this tax year" href="#i" used={.42} /><Glance value="About £157 a month" name="in dividends by 2046, at this rate" href="#a" line={[10, 14, 19, 26, 35, 47, 62]} /></Glances>,
  'what it earns': () => <Stack><Earns value="About £610 a year" name="coming in by itself" parts={[{ of: 'water', name: 'Interest', value: '£198', share: .32, href: '#w' }, { of: 'land', name: 'Dividends', value: '£412', share: .68, href: '#l' }]} /><Earns value="About £198 a year" name="in interest" parts={[{ of: 'water', name: 'Interest', value: '£198', share: 1, href: '#w' }]} /></Stack>,
  'in and out': () => <Card><InOut title="December" said="£1,025 more in than out" href="#p" parts={[{ name: 'In', value: '£2,658', share: 1, of: 'in' }, { name: 'Out', value: '£1,633', share: .61, of: 'out' }]} /></Card>,
  'what isn’t here yet': () => <Adds all={[{ glyph: 'file', name: 'Statement', label: 'Read a statement', onOpen: nothing }, { glyph: 'day', name: 'Bill', label: 'Add a bill', onOpen: nothing }, { glyph: 'repeat', name: 'Subscription', label: 'Add a subscription', onOpen: nothing }]} />,
};
