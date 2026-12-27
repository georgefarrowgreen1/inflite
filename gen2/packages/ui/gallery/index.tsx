// Every component in the design system, on the approved mock-ups' own content, and every view of every part (all.ts) at its own address: #view/pictures.
// `node tools/gallery.mjs` builds and photographs it.
import { render } from 'preact';
import { useState } from 'preact/hooks';
import { Apps, Avatar, Banner, Button, Card, Check, Choice, Detail, Empty, Facts, Field, Figure, Figures, Frame, Glyph, Grid, Label, Line, Message, Moment, Now, Orb, Person, Plan, ReadChart, Receipt, Row, Rows, RoundButton, Say, Select, Sheet, Stack, Switch, Text, Thread, Title, WeatherStrip, Welcome, Why, You, glyphNames, say, type Place, type PlanLine } from '../src/index.ts';
import { Show, views } from './show.tsx';

const hours = [['12', 11], ['14', 12], ['16', 11], ['18', 9, 1], ['20', 8, 1], ['22', 8, 1]].map((h) => ({ time: String(h[0]), temp: Number(h[1]), rain: !!h[2] }));
const me = <You id="acc_g" name="G" />;
function Day({ done }: { done: boolean }) {
  const [moved, set] = useState(true);
  const ride = <Moment key="r" time={moved ? '12:30' : '17:30'} title="Endurance ride, 75 min" detail={moved ? 'Moved from 17:30. Rain from 17:00.' : 'Back at 17:30. Expect rain.'} source="Fitness" actions={<Button onClick={() => set(!moved)}>{moved ? 'Undo' : 'Move to 12:30'}</Button>} />;
  const nan = <Moment key="n" time="15:30" title="Call Nan" detail="With Maya" />;
  return <><Title title="Monday" detail="21 December" end={me} /><WeatherStrip hours={hours} /><Moment time="09:30" title="Dentist" detail="Maya can’t make it, so you’re taking Ada" source="Home calendar" />{moved ? [ride, nan] : [nan, ride]}<Moment time="To do" title="Water bill, £42.10" detail="Due tomorrow" source="From Mail" /><Moment time="19:00" title="Dinner at Maya’s" detail="Leave at 18:35" />
    {done && <><Label>Saturday, just planned</Label><Moment time="09:00" title="Long ride, 3 hours" detail="Dry until 14:00" source="Ask" /><Moment time="19:00" title="Dinner for two" detail="Reminder to book on Tuesday" source="Ask" /></>}</>;
}
const People = () => <><Title title="People" detail="3 waiting for you" end={me} /><Rows><Person id="m1" name="Maya Okafor" detail="Shall I bring dessert?" end="now" onOpen={() => {}} /><Person id="t" name="Tom Reyes" detail="The long way round, if it’s dry" end="14:20" onOpen={() => {}} /><Person group id="rc" name="Ride club" detail="Vote: Sunday at 8 or 9?" unread={4} onOpen={() => {}} /><Person group id="ad" name="Alder Dental" detail="See you at 09:30" end="Mail" onOpen={() => {}} /></Rows><Label>Shared with you</Label><Rows><Person id="l" name="Lisbon trip" detail="Maya added two tickets" end="5 items" /><Person id="s" name="Shopping" detail="Milk, lamp oil, stamps" end="3 left" /></Rows></>;
const Library = () => <><Title title="Library" detail="Everything you keep" end={me} /><Apps /><Label>Recent</Label><Rows><Person id="l" name="Lisbon trip" detail="Shared with Maya" end="Trip" /><Person id="p" name="Packing list" detail="8 of 14 done" end="Note" /><Person id="b" name="Boiler warranty" detail="Expires in March" end="File" /><Person id="n" name="North Downs loop" detail="48 km, 610 m climbing" end="Route" /></Rows></>;
function Ask({ done, set }: { done: boolean; set: (d: boolean) => void }) {
  const [lines, setLines] = useState<PlanLine[]>([{ id: 'a', when: '09:00', text: 'Long ride, 3 hours. Dry until 14:00.', on: true }, { id: 'b', when: 'Tuesday', text: 'Remind you to book a table for two.', on: true }, { id: 'c', when: 'Draft', text: 'to Maya: “Dinner at seven on Saturday?”', on: true }]), [say2, setSay] = useState(''), [change, setChange] = useState(false);
  return <><Title title="Ask" detail="Hive, on this phone" end={me} /><Orb size="large" /><Thread label="Ask"><Message mine>Plan Saturday around a long ride and dinner at seven</Message></Thread>
    {done ? <Receipt title="Done. Three things changed." onUndo={() => set(false)} undoLabel="Undo all" action={<Button kind="go" href="#day">See Day</Button>}>The ride and the reminder are in Day. Maya’s message is a draft until you send it.</Receipt>
      : <Plan lines={lines} onToggle={change ? (id, on) => setLines(lines.map((l) => l.id === id ? { ...l, on } : l)) : undefined} onApprove={() => set(true)} onChange={() => setChange(!change)} />}
    <Say dock label="Ask Hive" placeholder="Ask, find or plan" value={say2} onInput={setSay} onSend={() => setSay('')} /></>;
}
function Parts() {
  const [t, setT] = useState(''), [on, setOn] = useState(true), [c, setC] = useState('week'), [sheet, setSheet] = useState(false);
  return <Stack><Title title="Fitness" detail="Rhythm, week 6" end={me} sections={[{ label: 'Plan', on: true, href: '#parts' }, { label: 'Rides', href: '#parts' }, { label: 'Routes', href: '#parts' }]} />
    <Line><Button kind="go" onClick={() => setSheet(true)}>Main action</Button><Button glyph="undo">Undo</Button><Button kind="bad" glyph="bin">Delete</Button><Button kind="plain">Plain</Button><RoundButton glyph="plus" label="Add" /></Line>
    <Choice label="Range" value={c} onChange={setC} options={[{ value: 'day', label: 'Day' }, { value: 'week', label: 'Week' }, { value: 'month', label: 'Month' }]} />
    <Field label="Title" value={t} onInput={setT} placeholder="Dinner" hint="People in this space will see it" /><Field label="Ends" type="time" value="18:00" onInput={() => {}} error="That’s before it starts" /><Select label="Space" value="me" onChange={() => {}} options={[{ value: 'me', label: 'Only you' }, { value: 'spc', label: 'Home' }]} />
    <Rows><Row title="Morning summary" detail="At 07:15" end={<Switch label="Morning summary" on={on} onChange={setOn} />} /><Row title="Milk" lead={<Check label="Milk" on={on} onChange={setOn} />} /></Rows>
    <Figures><Figure value="62 km">This week</Figure><Figure value="3:10">Hours</Figure><Figure value="£412">In bills</Figure></Figures>
    <Card title="Temperature"><ReadChart label="Hour" summary="It rises to 12 degrees at two, then falls to 8." format={(n) => `${Math.round(n)}°`} points={[9, 11, 12, 11, 9, 8].map((value, i) => ({ at: `${10 + 2 * i}:00`, tick: i % 2 ? undefined : String(10 + 2 * i), value, said: `${value} degrees` }))} /></Card>
    <Card title="Riding"><ReadChart kind="bar" label="Week" zero summary="Between two and six hours a week." format={(n) => `${Math.round(n)} h`} points={[3, 4, 5, 2, 6].map((value, i) => ({ at: `Week ${i + 1}`, tick: String(i + 1), value, said: `${value} hours` }))} /></Card>
    <Banner action={<Button>Try again</Button>}>You’re offline. Changes are saved here.</Banner><Banner tone="bad">Strava needs you to sign in again.</Banner><Now>Now, 13:05</Now><Empty title="Nothing planned">A free evening.</Empty>
    <Grid min="small">{glyphNames.map((g) => <Text key={g} size={1} tone="mut"><Glyph name={g} /> {g}</Text>)}</Grid><Line><Avatar id="acc_g" name="Ada L" size="large" /><Avatar id="acc_g" name="Ada L" /><Avatar id="acc_g" name="Ada L" size="small" /></Line>
    <div><Label>Every part, in every state</Label><Rows>{views.map((x) => <Row key={x} title={x} href={`#${x}`} />)}</Rows></div>
    <Sheet title="New event" open={sheet} onClose={() => setSheet(false)} footer={<Button kind="go" onClick={() => { setSheet(false); say('Dinner added', () => {}); }}>Add</Button>}><Field label="Title" value={t} onInput={setT} autoFocus /></Sheet></Stack>;
}
const rideDetail = <Detail title="Long ride" lead="Box Hill loop, 62 km. Back by 12:10, well before the rain." from="From Fitness. Private to you."><Why title="Moved from Sunday" onUndo={() => {}}>Sunday is windy all day. A rule of yours did this at 06:30.</Why><Facts items={[['Linked', 'Dinner at Maya’s, Rhythm week 6, Box Hill route']]} /></Detail>;
function App() {
  const [at, go] = useState(location.hash.slice(1) || 'day'), [done, set] = useState(false); onhashchange = () => go(location.hash.slice(1) || 'day');
  if (at.includes('/')) return <Show key={at} at={at} />;
  if (at === 'join') return <Welcome orb title="Maya invited you to InFlite" lead="You’ll join her household space. You can leave at any time." actions={<><Button kind="go" wide>Join with a passkey</Button><Button wide>I have an account</Button></>} />;
  if (at === 'desk') return <Frame place="day" pinned={[{ label: 'Weather', href: '#' }, { label: 'Fitness', href: '#' }, { label: 'Money', href: '#' }]} spaces={[{ label: 'Home', href: '#' }, { label: 'Ride club', href: '#' }]} pane={rideDetail} paneOpen={innerWidth >= 1080}><Title title="Saturday 26 December" /><Moment on time="09:00" title="Long ride, 3 hours" detail="Dry until 14:00" /><Moment time="15:30" title="Call Nan" detail="With Maya" /><Moment time="19:00" title="Dinner at Maya’s" detail="Leave at 18:35" /></Frame>;
  return <Frame place={at as Place}>{at === 'people' ? <People /> : at === 'library' ? <Library /> : at === 'ask' ? <Ask done={done} set={set} /> : at === 'parts' ? <Parts /> : <Day done={done} />}</Frame>;
}
render(<App />, document.getElementById('app')!);
