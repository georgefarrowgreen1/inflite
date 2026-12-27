// The parts in ../src/more/training.tsx and the week in ../src/more/fitness.tsx, in every state.
import { useEffect, useState } from 'preact/hooks';
import { Button, Card, Carry, DayBars, HeatDays, Label, MonthLoad, RouteLine, Row, Rows, Scale, SessionCard, Shape, Stack, StepEditor, StepList, Text, WeekDay, WeekDays, WeekStrip, minutesSaid, minutesShort, say, type EditPart, type Effort, type LoadDay, type StripDay } from '../src/index.ts';
import type { Views } from './all.ts';

const NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'], SHORT = NAMES.map((n) => n.slice(0, 3)), nothing = () => {};
const cell = (i: number, planned = 0, done = 0, over: Partial<StripDay> = {}): StripDay => ({ name: SHORT[i]!, date: `2026-12-${21 + i}`, href: `#${21 + i}`, planned, done, said: `${NAMES[i]} ${21 + i} December, ${done ? `${minutesSaid(done)} done` : planned ? `${minutesSaid(planned)} planned` : 'rest'}`, ...over });
/** A month of invented training: harder for three weeks, easier for one, and none of it done after the 22nd. */
const weeks = [['Base', '4 h 50'], ['Build', '5 h 55'], ['Build', '6 h 30'], ['Build', '7 h 10'], ['Easier week', '3 h 40'], ['Race week', '3 h 5']].map(([phase, total], w) => ({ phase: phase!, total: total!, days: SHORT.map((_, d): LoadDay => {
  const n = w * 7 + d - 1, number = n < 1 ? 30 + n : n > 31 ? n - 31 : n, out = n < 1 || n > 31, load = [0, 74, 0, 48 + w * 9, 0, 110 + w * 14, 38][d]!, race = w === 5 && d === 6, ahead = n > 22;
  return { date: `${w}-${d}`, number, href: `#${w}-${d}`, out, today: n === 22, on: n === 19, ahead, load: race ? 180 : load, glyph: load || race ? 'fitness' : undefined, mark: race, word: race ? 'Spring sportive' : load ? minutesShort(Math.round(load * .8 / 5) * 5) : undefined, said: `${NAMES[d]} ${number}, ${race ? 'Spring sportive, race day' : load ? `load ${load}${ahead ? ', planned' : ''}` : 'rest'}` };
}) }));
const heat = (n: number) => Array.from({ length: n }, (_, w) => Array.from({ length: w === n - 1 ? 2 : 7 }, (_, d) => { const l = [0, 2, 0, 4, 1, 6, 0][d]! * (w % 4 === 3 ? .5 : 1) + (w * 5 + d) % 3 - 1, level = (l < .5 ? 0 : Math.min(7, Math.round(l))) as 0 | Effort; return { level, said: `${NAMES[d]}, week ${w + 1}: ${level ? `load ${level * 25}` : 'nothing recorded'}` }; }));
const TICKS = Array.from({ length: 26 }, (_, i) => ['Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][Math.floor(i / 4.4)]!).map((t, i, all) => t === all[i - 1] ? '' : t);

const LOOP = 'M210 330C150 300 120 230 170 180S280 150 320 100S450 50 520 90S640 170 610 240S520 300 450 290S300 380 210 330';
const some: EditPart[] = [{ id: 'a', kind: 'warmup', secs: 600, from: .5, to: .75 }, { id: 'r', repeat: 3, steps: [{ id: 'b', kind: 'work', secs: 600, from: 1 }, { id: 'c', kind: 'rest', from: .5 }] }, { id: 'd', kind: 'steady', metres: 5000, from: .7, name: 'Tempo by the river, all the way to the old bridge' }, { id: 'e', kind: 'free', from: .6 }, { id: 'f', kind: 'cooldown', secs: 600, from: .55 }];

function Week() {
  const [at, set] = useState('2026-12-22'), put = (day: string) => { const was = at; set(day); say(`Threshold is on ${NAMES[Number(day.slice(8)) - 21]} now`, () => set(was)); };
  return <WeekDays onMove={(_, day) => put(day)}>{NAMES.map((name, i) => { const day = `2026-12-${21 + i}`; return <WeekDay key={day} name={i === 1 ? 'Today' : name} date={`${21 + i} December`} day={day} on={i === 1}>{at === day ? <Carry id="t" day={day} label="Threshold"><Card title="Threshold, 3 by 10" href="#t">18:00, 1 h 5 min, load 74</Card></Carry> : <Text size={2} tone="mut">Rest</Text>}</WeekDay>; })}</WeekDays>;
}
const small = <Shape small label="The shape of it" steps={[{ minutes: 15, from: .5, to: .75, level: 2 }, { minutes: 10, from: .98, to: .98, level: 4 }, { minutes: 5, from: .5, to: .5, level: 1 }, { minutes: 10, from: .98, to: .98, level: 4 }, { minutes: 10, from: .55, to: .4, level: 1 }]} />;
function Bars({ from, short }: { from: number[]; short?: boolean }) { const [all, set] = useState(from); return <DayBars label="When can you train?" step={15} most={360} days={all.map((minutes, i) => ({ name: short ? SHORT[i]! : NAMES[i]!.slice(0, 3), minutes }))} onChange={(i, n) => set(all.with(i, n))} />; }
function Write({ from, wrong }: { from: EditPart[]; wrong?: Record<string, string> }) { const [all, set] = useState(from); return <StepEditor steps={all} onChange={set} wrong={wrong} />; }
function Felt({ from }: { from: number | null }) { const [n, set] = useState(from); return <Scale label="How did it feel?" value={n} onChange={set} ends={['Easy', 'Everything']} />; }

/** (what's kept comes a moment after the screen is drawn) */
function Late() { const [weeks, set] = useState<ReturnType<typeof heat>>([]); useEffect(() => set(heat(3)), []); return <HeatDays label="Every day, once it’s come" weeks={weeks} />; }

export const views: Views = {
  'week-strip': () => <Stack><Label>This week</Label><WeekStrip days={[cell(0, 75, 78), cell(1, 65), cell(2), cell(3, 60), cell(4), cell(5, 150), cell(6, 45)]} today="2026-12-22" /><Label>More than planned, less, not done, and not planned</Label><Card><WeekStrip days={[cell(0, 60, 95), cell(1, 90, 40), cell(2, 60), cell(3, 0, 50), cell(4), cell(5, 120), cell(6, 0, 0, { word: 'Race', mark: true })]} today="2026-12-25" /></Card><Label>A week that’s been</Label><WeekStrip days={[cell(0, 60, 62), cell(1, 65), cell(2), cell(3, 60, 45), cell(4), cell(5, 150), cell(6, 45)]} today="2026-12-30" /><Label>Nothing yet</Label><WeekStrip days={SHORT.map((_, i) => cell(i))} today="2026-12-22" /></Stack>,
  month: () => <Stack><Label>December</Label><Card><MonthLoad label="December 2026" heads={NAMES} weeks={weeks} /></Card></Stack>,
  heat: () => <Stack><Label>Every day</Label><Card><HeatDays label="Every day for 26 weeks" weeks={heat(26)} ticks={TICKS} /></Card><Label>A year</Label><Card><HeatDays label="Every day for 52 weeks" weeks={heat(52)} /></Card><Label>Three weeks in</Label><Card><HeatDays label="Every day for three weeks" weeks={heat(3)} /></Card><Label>Drawn before it came</Label><Card><Late /></Card></Stack>,
  'day-bars': () => <Stack><Label>When can you train?</Label><Bars from={[0, 75, 0, 60, 30, 180, 360]} /><Label>In a card, nothing yet</Label><Card><Bars from={[0, 0, 0, 0, 0, 0, 0]} /></Card></Stack>,
  steps: () => <Stack><Label>Step by step</Label><StepList steps={[{ said: 'Warm up', detail: '10 min, rising from zone 1 to zone 2', level: 1, end: '119 to 178 W' }, { said: '10 min hard, 5 min easy', detail: '45 min in all', times: 3, steps: [{ said: '10 min hard', detail: 'Zone 4, Threshold. A few words at a time.', level: 4, end: '238 W' }, { said: '5 min easy', detail: 'Zone 1, Recovery', level: 1, end: '119 W' }] }, { said: 'Cool down', detail: '10 min, zone 1', level: 1, end: '130 W' }]} /><Label>One, with no number for it</Label><StepList steps={[{ said: 'Swim 400 m however you like' }]} /></Stack>,
  write: () => <Stack><Label>Write one</Label><Write from={some} wrong={{ c: 'Give this step a length.' }} /></Stack>,
  'write-none': () => <Stack><Label>Write one</Label><Write from={[]} /></Stack>,
  scale: () => <Stack><Card><Felt from={null} /></Card><Card><Felt from={7} /></Card></Stack>,
  week: () => <Stack><Label>This week</Label><Week /></Stack>,
  session: () => <Stack><Label>Today, open, done, and by itself</Label><SessionCard title="Threshold, 3 by 10" href="#t" detail="17:30, 1 h 5 min, load 74" note="Your hard days are Tuesday and Saturday, and you’ve had an easy one since." shape={small} more={[{ label: 'Move', onPick: nothing }]} actions={<Button kind="go">Start</Button>} /><SessionCard on title="A long steady ride along the river, out past the old bridge and home by the mill" href="#l" detail="2 h 30 min, load 110" shape={small} more={[{ label: 'Move', onPick: nothing }]} /><SessionCard past title="Easy spin" href="#e" detail="17:32, 1 h 4 min, load 42" note="Matches what was planned" shape={small} /><SessionCard title="Core" href="#c" /></Stack>,
  line: () => <Stack><Label>Lately</Label><Rows><Row lead={<RouteLine size="mark" d={LOOP} w={700} h={430} from={[210, 330]} />} title="Hills with Tom" detail="Saturday, 48 km" end="Load 96" href="#a" on /><Row lead={<RouteLine size="mark" d="M24 200L200 40L560 180" w={600} h={220} from={[24, 200]} to={[560, 180]} />} title="To the coast" detail="Sunday, 72 km" end="Load 130" href="#b" /></Rows><RouteLine d={LOOP} w={700} h={430} from={[210, 330]} label="A loop of 48 km with 610 m of climbing, out to the east" /><Button onClick={nothing}>Compare them</Button></Stack>,
};
