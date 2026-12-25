// The parts in ../src/more/today.tsx, in every state. (The gallery has no pictures of its own, so the lake is drawn here in two colours.)
import { useState } from 'preact/hooks';
import { Avatar, Button, ComingDays, Frame, FaceTile, Hero, HeroWait, RainTile, RoundButton, Tile, Title, TodayCols, TodayList, TodayRows, TodayTiles, You, type ComingDay, type TodayRow } from '../src/index.ts';
import type { Views } from './all.ts';

const nothing = () => {}, LONG = 'The one with the plumber, about the boiler and everything that was said last winter', lake = (sky: string, land: string) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1400 1120"><path fill="${sky}" d="M0 0h1400v1120H0z"/><path fill="${land}" d="M0 700 300 380l240 260 260-330 600 420v390H0z"/></svg>`)}`, DAY = lake('#9fc4e8', '#2f5a4a'), NIGHT = lake('#1b2450', '#0c1230');
const row = (id: string, x: Partial<TodayRow> = {}): TodayRow => ({ id, title: id, href: `#${encodeURIComponent(id)}`, ...x });
const next = [row('Tom’s pigeon lands', { detail: '212 miles, with a tailwind', time: '14:20', lead: <Tile glyph="bird" /> }), row('Endurance ride', { detail: '75 min, expect rain', time: '17:30', lead: <Tile glyph="bike" />, actions: <Button onClick={nothing}>Move to 14:45</Button> }), row('Dinner at Tom’s', { detail: 'Leave at 18:35', time: '19:00', end: 'Home calendar', lead: <Avatar id="tom" name="Tom" />, on: true }), row(LONG, { detail: LONG, time: '21:00', end: 'Ride club calendar', lead: <Tile glyph="pin" /> })];
const early = [row('Dentist', { time: '09:00', past: true, lead: <Tile glyph="pin" /> }), row('Stand-up', { time: '10:00', past: true, lead: <Tile glyph="clock" /> })];
const tick = (on = false) => ({ on, onChange: nothing }), todo = [row('Gas and electric, £96.20', { detail: 'Was due yesterday', late: true, tick: tick() }), row('Renew the passport', { detail: 'Done just now', tick: tick(true) }), row(LONG, { tick: tick() }), row('Vote: Sunday ride', { detail: 'Sunday at 08:00 or 09:00', end: 'Ride club calendar', lead: <Tile glyph="clock" /> })];
const days: ComingDay[] = [{ day: 'a', short: 'Sat', n: 26, name: 'Tomorrow', detail: 'Dentist 09:15, Yoga 18:00', href: '#a', sky: 'rain', skySaid: 'Rain', high: '12°' }, { day: 'b', short: 'Sun', n: 27, name: 'Sunday', detail: LONG, href: '#b', sky: 'part', skySaid: 'Some cloud', high: '-3°' }, { day: 'c', short: 'Mon', n: 28, name: 'Monday', detail: 'Nothing planned', href: '#c' }];
const bars = Array.from({ length: 12 }, (_, i) => ({ time: String(8 + i).padStart(2, '0'), rain: i > 2 && i < 8, tall: i > 2 && i < 8 ? (i - 2) / 5 : 0 })), hours = ['08', '11', '14', '17'].map((time, i) => ({ time, glyph: (['sun', 'part', 'cloud', 'moon'] as const)[i]!, temp: `${12 + i}°` }));
const on = <Hero src={DAY} alt="A lake" chip={{ glyph: 'part', text: '12°', label: 'Weather, 12°', href: '#w' }} title="Write the report" href="#r" detail="25 minutes left, then Parents’ evening at 16:30." gone={.6}><Button kind="go" onClick={nothing}>Done</Button><Button onClick={nothing}>10 more minutes</Button></Hero>;
const week = <Button kind="plain" href="#week">Week</Button>, tiles = <TodayTiles><RainTile title="Rain from 11:00" detail="High 12°." bars={bars} hours={hours} label="Rain from 11:00 to 16:00" href="#w" /><FaceTile title="Priya Shah’s birthday" detail="40 today" href="#p" face={<Avatar id="priya" name="Priya Shah" />} action={<Button kind="plain" href="#m">Send a message</Button>} /></TodayTiles>;
const Page = ({ children, wide }: { children: preact.ComponentChildren; wide?: boolean }) => <Frame place="day" wide={wide}><Title title="Friday" detail="25 December" sections={['Day', 'Week', 'Month'].map((label, i) => ({ label, href: `#${label}`, on: !i }))} end={<><RoundButton glyph="plus" label="Add" onClick={nothing} /><You id="acc_m" name="Maya" /></>} />{children}</Frame>;
function Whole() {
  const [open, set] = useState(false); return <Page wide><TodayCols hero={on} side={<><TodayList title="Next" items={next} early={early} open={open} onOpen={() => set(true)} end={<Button kind="plain" expanded={open} onClick={() => set(!open)}>{open ? 'Hide earlier' : '2 earlier'}</Button>} /><TodayList title="4 to do" items={todo} /></>} rest={<>{tiles}<ComingDays title="Coming up" items={days} end={week} /></>} /></Page>;
}

export const views: Views = {
  screen: Whole,
  screenOver: () => <Page wide><TodayCols over hero={<Hero src={NIGHT} alt="A lake at night" at="night" title="That’s everything today" detail="Tomorrow starts at 09:15 with Dentist."><Button href="#t">See tomorrow</Button></Hero>} side={<TodayRows items={early} />} rest={<ComingDays title="Coming up" items={days} end={week} />} /></Page>,
  screenWaiting: () => <Page wide><HeroWait label="Opening your day" /></Page>,
  heroRain: () => <Hero src={NIGHT} alt="A lake in the rain" rain chip={{ glyph: 'rain', text: '9°', label: 'Weather, 9°', href: '#w' }} title="Dinner at Tom’s" detail="Leave by 18:35. It’s raining, so take a coat."><Button kind="go" onClick={nothing}>Directions</Button><Button onClick={nothing}>Message Tom</Button></Hero>,
  heroBare: () => <Hero alt="" title={LONG} detail={LONG} />,
  tileDry: () => <TodayTiles><RainTile title="Dry all day" detail="High 17°." bars={[]} hours={hours} label="Dry all day" href="#w" /></TodayTiles>,
};
