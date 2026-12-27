// The parts in ../src/more/week.tsx, in every state.
import { useState } from 'preact/hooks';
import { Banner, Button, Frame, MonthGrid, RoundButton, Text, Title, WeekGrid, WeekPage, WeekTurn, You, type GridDay, type MonthCell, type MonthProps, type Slot, type WeekBar, type WeekProps } from '../src/index.ts';
import type { Views } from './all.ts';

const NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'], HOURS: [number, number] = [6, 22], LONG = 'The one with the plumber, about the boiler and everything that was said last winter';
const days: GridDay[] = NAMES.map((n, i) => ({ date: `2026-12-${21 + i}`, name: n.slice(0, 3), number: 21 + i, said: `${n} ${21 + i} December${i === 1 ? ', today' : ''}`, href: `#${21 + i}`, ...(i === 1 ? { today: true } : i < 1 ? { past: true } : i === 4 ? { bare: '2 to-dos' } : {}) }));
const clock = (q: number) => `${String(6 + Math.floor(q / 4)).padStart(2, '0')}:${String(q % 4 * 15).padStart(2, '0')}`;
const slot = (day: number, from: number, to: number, title: string, x: Partial<Slot> = {}): Slot => ({ id: `${day} ${from} ${title}`, title, href: `#${encodeURIComponent(title)}`, time: clock(from), day, from, to, at: 0, of: 1, said: `${days[day]!.said}, ${clock(from)} to ${clock(to)}, ${title}${x.detail ? `, ${x.detail}` : ''}`, hue: 'event', ...x });
const slots: Slot[] = [
  slot(0, 14, 16, 'Dentist', { past: true, detail: 'Alder Dental' }), slot(0, 28, 34, LONG, { past: true }), slot(1, 12, 14, 'Pill', { more: [1, 0], of: 2, till: 15, past: true }), slot(1, 13, 15, 'Bus', { at: 1, of: 2, past: true }), slot(1, 26, 32, 'Swim', { hue: 'training', glyph: 'fitness', on: true, detail: '2 km' }), slot(1, 46, 52, 'Dinner', { detail: 'At Ada’s' }),
  slot(2, 12, 16, 'Stand-up', { more: [1, 0], of: 2, till: 20 }), slot(2, 14, 20, 'Site visit', { at: 1, of: 2, detail: 'The yard' }), slot(2, 48, 50, 'Call Nan', { glyph: 'check' }),
  slot(3, 14, 24, 'Long ride', { more: [5, 0], of: 3, till: 28, hue: 'training', glyph: 'fitness', detail: '48 km', maybe: true }), slot(3, 15, 22, 'Delivery', { at: 1, of: 3 }), slot(3, 16, 20, 'Call', { at: 2, of: 3, more: [0, 2] }), slot(3, 17, 20, 'Fourth', { at: 3, of: 3 }), slot(3, 18, 22, 'Fifth', { at: 4, of: 3 }), slot(3, 20, 28, 'Lunch with everybody', { at: 2, of: 3 }),
  slot(5, 10, 13, 'Train to Bath', { hue: 'away', glyph: 'trip', detail: 'Platform 3' }), slot(5, 40, 46, 'Sealed event', { glyph: 'lock' }),
];
const bar = (from: number, to: number, title: string, row: number | undefined, x: Partial<WeekBar> = {}): WeekBar => ({ id: title, title, href: `#${title}`, from, to, row, said: `${title}, all day`, hue: 'event', ...x });
const allDay = [bar(0, 3, 'Tom’s away', 0, { before: true, past: true }), bar(5, 7, 'Weekend in Bath', 0, { hue: 'away', glyph: 'trip', after: true }), bar(1, 2, 'Bin day', 1)];
const base: WeekProps = { label: '21 to 27 December', days, hours: HOURS, allDay, slots, now: { day: 1, row: 28.3 } }, nothing = () => {};

function Page({ title, name, children, note }: { title: string; name: string; children: preact.ComponentChildren; note?: string }) {
  const parts = ['Day', 'Week', 'Month'].map((label) => ({ label, href: `#${label}`, on: label === title }));
  return <Frame place="day" wide><WeekPage head={<><Title title={title} sections={parts} end={<><RoundButton glyph="plus" label="Add" onClick={nothing} /><You id="acc_m" name="Maya" /></>} /><WeekTurn title={name} end={<Button href="#today">Today</Button>}><RoundButton glyph="back" label="The one before" href="#before" /><RoundButton glyph="next" label="The one after" href="#after" /></WeekTurn></>}>
    {note && <Banner action={<Button onClick={nothing}>Add something</Button>}>{note}</Banner>}{children}</WeekPage></Frame>;
}
const Week = (p: Partial<WeekProps> & { note?: string }) => <Page title="Week" name={base.label} note={p.note}><WeekGrid {...base} {...p} /></Page>;
function Pressed() { const [at, set] = useState(''); return <Page title="Week" name={base.label}><Text live>{at || 'Press an empty time'}</Text><WeekGrid {...base} onPick={(day, q) => set(`${days[day]!.said}, ${clock(q)}`)} /></Page>; }
const crowded = [0, 1, 2, 3, 4, 5].map((i) => bar(i % 3, 3 + i % 4, `All day ${i + 1}`, i < 2 ? i : undefined));

const cells: MonthCell[][] = Array.from({ length: 5 }, (_, w) => Array.from({ length: 7 }, (_, d) => {
  const n = w * 7 + d, at = new Date(Date.UTC(2026, 10, 30 + n)), number = at.getUTCDate(), out = at.getUTCMonth() !== 11, one = (title: string, time?: string, x: object = {}) => ({ id: `${n} ${title}`, title, href: `#${title}`, time, ...x });
  const things = n % 7 === 5 ? [one('Long ride', '09:30', { glyph: 'fitness', maybe: true }), one('Dinner at Ada’s', '19:00')] : n === 22 ? [one('Tom’s away'), one(LONG, '10:00'), one('Swim', '12:30', { glyph: 'fitness' }), one('Dentist', '16:00'), one('Dinner', '19:00')] : n % 5 === 1 ? [one('Yoga', '18:00', { past: n < 22 })] : n === 23 || n === 21 ? [one('Tom’s away')] : [];
  return { date: at.toISOString().slice(0, 10), number, said: `${NAMES[d]} ${number} ${out ? (n ? 'January' : 'November') : 'December'}, ${things.length} things`, href: `#${number}`, things, ...(out ? { out } : {}), ...(n === 22 ? { today: true } : {}), ...(n === 26 ? { on: true } : {}) };
}));
const Month = (p: Partial<MonthProps> & { note?: string }) => <Page title="Month" name="December" note={p.note}><MonthGrid label="December" heads={NAMES} weeks={cells} {...p} /></Page>;
const bare = cells.map((w) => w.map((d) => ({ ...d, things: [] })));

export const views: Views = {
  screen: () => <Week />, screenPressed: Pressed, screenWaiting: () => <Week waiting="Not here yet" slots={[]} allDay={[]} />, screenNothing: () => <Week slots={[]} allDay={[]} note="Nothing on this week" />,
  screenAllDay: () => <Week now={undefined} allDay={crowded} days={days.map((d, i) => i < 5 ? { ...d, more: i % 3 + 1 } : d)} />, screenAnyHour: () => <Week hours={[0, 24]} now={undefined} />,
  screenMonth: () => <Month />, screenMonthWaiting: () => <Month weeks={bare} waiting="Not here yet" />, screenMonthNothing: () => <Month weeks={bare} note="Nothing on this month" />,
};
