// What every screen stands on: the parts in base.tsx and patterns.tsx, and those in parts.tsx. A view whose name begins "screen" draws its own Frame, so it
// has the page to itself.
import { useState } from 'preact/hooks';
import { Avatar, Button, Card, Changed, Checklist, DayFold, Detail, Facts, Figure, Figures, FileButton, Fold, Frame, Glyph, Grid, Label, Line, Menu, Moment, Now, Person, Progress, RoundButton, Row, RowEnd, Rows, Say, Select, Stack, Text, Thing, Tile, Title, You, glyphNames, type MenuItem, type Step } from '../src/index.ts';
import type { Views } from './all.ts';

const nothing = () => {}, PHOTO = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80"><rect width="80" height="80" fill="#8fb8c9"/><circle cx="58" cy="22" r="9" fill="#fff"/><path d="M0 62l24-26 18 16 14-12 24 20v20H0z" fill="#2c6a57"/></svg>')}`, GONE = 'data:image/png;base64,not-a-picture';
const LONG = 'The one with the guarantee, the plumber’s number and everything that was said about the boiler last winter', you = <You id="acc_m" name="Maya" />;
const PARTS: MenuItem[] = [['Everything', ''], ['Notes', 'notes'], ['Files', 'files'], ['Photos', 'photos'], ['Routes', 'routes'], ['Trips', 'trips']].map(([label, k], n) => ({ label: label!, href: `#${k}`, on: !n })), MORE: MenuItem[] = [{ label: 'Change', glyph: 'edit', onPick: nothing }, { label: 'Share', glyph: 'share', onPick: nothing }, { label: 'Remove', glyph: 'bin', onPick: nothing }];
const HUES = ['navy', 'red', 'blue', 'teal', 'violet', 'amber', 'slate', 'green'] as const;
const menu = (what: string) => <Menu label={`More for ${what}`} items={[{ label: 'Archive', onPick: nothing }, { label: 'Bring back later', onPick: nothing }]} />, later = (what: string) => <><RoundButton glyph="archive" label={`Archive ${what}`} onClick={nothing} />{menu(what)}</>;

const Things = ({ on }: { on?: string }) => <Rows><Thing glyph="note" title="Packing list" detail="8 of 14 done" end="Today" href="#packing" on={on === 'packing'} /><Thing glyph="file" title="Boiler guarantee" detail="PDF, 240 KB" end="March" sealed href="#boiler" on={on === 'boiler'} /><Thing glyph="image" src={PHOTO} title="Above the lake" detail="Photo" href="#lake" />
  <Thing glyph="image" src={GONE} title="One whose picture won’t load" detail="Photo" href="#gone" /><Thing glyph="route" title={LONG} detail="48 km, 610 m of climbing" end="Route" href="#loop" /><Thing glyph="trip" wrap title={LONG} detail="All of its name, for a list where that’s the point" onOpen={nothing} /></Rows>;
const People = () => <Rows><Person id="acc_m" name="Maya Okafor" src={PHOTO} detail="Shall I bring dessert?" end="now" href="#m" unread={2} /><Person id="acc_t" name="Tom Reyes" src={GONE} detail="His photo won’t load" href="#t" /><Person group id="spc_r" name="Ride club" detail="Sunday at 8 or 9?" href="#r" /></Rows>;
const facts = <Facts items={[['Where', 'Alder Dental'], ['How long', '30 minutes'], ['Who', 'Maya and Ada'], ['Reminder', 'An hour before'], ['Notes', 'Bring the blue folder, and ask about the back tooth on the left while you’re there.', 'long']]} />;
const letters = <Rows>{[['Tom Reyes', 'Saturday’s ride: the long way round, if it’s dry'], ['Alder Dental', 'See you at 09:30'], ['Ada Lind', 'The photos from the lake']].map(([who, what], n) => <Row key={who} lead={<Avatar id={who!} name={who!} />} title={who!} detail={what} on={n === 1} href={`#${n}`} later={later(what!)} end={<RowEnd time={n ? 'Mon' : '09:12'} dateTime="2026-12-21T09:12:00Z">{menu(what!)}</RowEnd>} />)}</Rows>;

const setup: Step[] = [{ id: 'a', title: 'Add a passkey', detail: 'So no one else can get in', href: '#a' }, { id: 'b', title: 'Your calendar', detail: '214 events so far', state: 'now' }, { id: 'c', title: 'Your photos', state: 'waiting' }, { id: 'd', title: 'Your old mail', detail: 'It wants its password again', state: 'stuck', onOpen: nothing, end: <Button onClick={nothing}>Look</Button> }, { id: 'e', title: 'Your contacts', state: 'done' }];
function Lists() {
  const [did, set] = useState<Record<string, boolean>>({ milk: true }), of = (id: string, title: string, more: Partial<Step> = {}): Step => ({ id, title, tick: { on: !!did[id], onChange: (on) => set({ ...did, [id]: on }) }, ...more });
  return <Stack><Checklist title="Finish setting up" detail="In any order, whenever you like." items={setup} action={<Button kind="plain" onClick={nothing}>Not now</Button>} />
    <Checklist title="To do" items={[of('nan', 'Call Nan', { detail: 'Before six' }), of('milk', 'Milk'), of('bill', 'Water bill, £42.10', { href: '#bill', detail: 'Due tomorrow', end: 'Money' }), of('long', LONG)]} left={8} action={<Button kind="plain" onClick={nothing}>5 more</Button>} />
    <Checklist title="One thing" items={[{ id: 'x', title: 'Book a table for two', href: '#x' }]} /></Stack>;
}
function DayFolds() {
  const [open, set] = useState<string[]>(['earlier']), at = (id: string) => ({ open: open.includes(id), onToggle: (on: boolean) => set(on ? [...open, id] : open.filter((x) => x !== id)) }), line = (title: string) => <Moment past time="09:30" title={title} href="#dentist" />;
  return <Stack gap={0}><DayFold label="Rain from 17:00 to 23:00. High 12°. Nan’s birthday" {...at('also')}>{line('Nan’s birthday')}</DayFold><DayFold label="2 earlier today" {...at('earlier')}>{line('Dentist')}{line(LONG)}</DayFold><Now>Now, 13:05</Now>
    <DayFold title="Tomorrow" label="09:00 Long ride, 13:00 Lunch and 5 more" {...at('tomorrow')}>{line('Long ride')}</DayFold><DayFold title="Wednesday 23 December" label={LONG} {...at('wed')}>{line('Long ride')}</DayFold></Stack>;
}
function Folds() { const [open, set] = useState<string>('History'); return <Stack>{['History', 'More options'].map((x) => <Fold key={x} label={x} open={open === x} onToggle={(on) => set(on ? x : '')}><Rows><Row wrap title="Moved from Sunday" detail="A rule of yours, yesterday at 06:30" /></Rows></Fold>)}</Stack>; }
const KINDS = ['Cafés', 'Water', 'Toilets', 'Stations', 'Bike shops', 'Viewpoints'];
function Pressed() { const [on, set] = useState<string[]>(['Cafés', 'Water']), all = KINDS.map((k) => <Button key={k} pressed={on.includes(k)} onClick={() => set(on.includes(k) ? on.filter((x) => x !== k) : [...on, k])}>{k}</Button>); return <Stack><div><Label>Show on the way</Label><Line>{all}</Line></div><Card title="And on a card"><Line>{all}</Line></Card></Stack>; }
function Words() {
  const [a, setA] = useState(''), [said, say] = useState(''), send = () => { say(`Sent: ${a}`); setA(''); };
  return <Stack><Say label="Message" placeholder="Say something" value={a} onInput={setA} onSend={send} start={<RoundButton glyph="attach" label="Add something" kind="plain" onClick={nothing} />} end={<RoundButton glyph="emoji" label="Emoji" kind="plain" onClick={nothing} />} onDrop={(e) => say(`Dropped: ${[...e.dataTransfer?.files ?? []].map((f) => f.name).join(', ')}`)} onPaste={(e) => { const n = e.clipboardData?.files.length; if (n) { e.preventDefault(); say(`Pasted: ${n}`); } }} />
    <Say label="A reply" placeholder="Enter makes a line here" value={a} onInput={setA} onSend={send} onKeyDown={(e) => e.key === 'Enter'} sendEnd={<Line gap={1}><RoundButton glyph="down" label="Send later" onClick={nothing} /><Button type="submit">Send</Button></Line>} /><Say label="With a photo" value="" onInput={nothing} onSend={() => say('Sent: a photo')} ready quiet /><Say label="While it goes" value="On its way" onInput={nothing} onSend={nothing} busy quiet /><Text live>{said}</Text></Stack>;
}
function Choosing() { const [v, set] = useState('home'); return <Stack><Select label="Space" value={v} onChange={set} options={[{ value: 'me', label: 'Only you' }, { value: 'home', label: 'Home' }, { value: 'long', label: LONG }]} hint="Who can see it" /><Select label="How often" value="" onChange={nothing} options={[{ value: '', label: 'Choose' }]} error="Say how often" /></Stack>; }

const pane = <Detail title="Dentist" lead="Monday 21 December, 09:30 to 10:00" main={<><Button kind="go">Directions</Button><Button>Call them</Button></>} more={MORE} from="From your Home calendar. Private to you."><Changed onUndo={nothing}>Moved from Sunday. A rule of yours did this yesterday at 06:30.</Changed>{facts}<div><Label>Linked</Label><Things /></div></Detail>;
const list = <Stack><Title title="Library" detail="Everything you keep" sections={[...PARTS, { label: 'Choose several', onPick: nothing }]} end={<><RoundButton glyph="plus" label="Add" kind="plain" onClick={nothing} />{you}</>} /><Things on="boiler" /><div><Label>Letters</Label>{letters}</div><div><Label>Earlier</Label><Things /></div></Stack>;
const spaces = [{ label: 'Home', href: '#home' }, { label: 'Ride club', href: '#club' }], pinned = [{ label: 'Weather', href: '#weather' }, { label: 'Fitness', href: '#fitness' }];
const Week = ({ fill }: { fill?: boolean }) => <div data-fill={fill || undefined}><Title title="Week" detail={fill ? 'All the room there is' : 'As wide as an app goes'} end={you} /><Card title="Monday to Sunday">What’s here is as wide as it can be.</Card></div>;

export const views: Views = {
  things: () => <Stack><Things /><div><Label>People and groups</Label><People /></div><Card title="On a card"><Line><Tile glyph="file" /><Tile glyph="image" src={PHOTO} /><Tile glyph="file" size="large" /><Tile glyph="image" src={PHOTO} size="large" /><Avatar id="acc_t" name="Tom Reyes" src={GONE} size="large" /></Line></Card></Stack>,
  colours: () => <Stack><div><Label>People</Label><Card><Line>{HUES.map((h) => <Avatar key={h} id={h} name={h} hue={h} />)}</Line></Card></div><div><Label>Buttons</Label><Line><Button kind="go">Main one</Button><Button glyph="plus">Another</Button><Button kind="bad">Remove</Button><Button kind="plain">Plain</Button><Button disabled>Not yet</Button></Line></div></Stack>,
  glyphs: () => <Grid min="small">{glyphNames.map((g) => <Text key={g} size={1} tone="mut"><Glyph name={g} /> {g}</Text>)}</Grid>,
  parts: () => <Stack><Title title="Library" detail="Everything you keep" sections={PARTS} end={you} /><Things /></Stack>,
  asides: () => <Stack><Title title="Inbox" detail="3 to read" sections={[{ label: 'Inbox', href: '#inbox', on: true }, { label: 'Sent', href: '#sent' }, { label: 'Archive', href: '#archive' }, { label: 'maya@me.example', href: '#at', aside: true }, { label: 'Mark all as read', onPick: nothing }]} end={you} /><div><Label>With a label straight after it</Label><Things /></div></Stack>,
  alone: () => <Stack><Title title="Rules" sections={[{ label: 'New rule', onPick: nothing }]} end={you} /><Things /></Stack>,
  facts: () => <Stack><Card>{facts}</Card><Card><Facts items={[['Address', 'counciltax-and-everything-else@exampleton.example'], ['Phone', <Text>020 7946 0000</Text>], ['Born', '4 March']]} /></Card></Stack>,
  figures: () => <Stack><Card><Figures><Figure main value="£412.60">still to pay this month</Figure><Figure value="£1,038">gone out</Figure><Figure value="£2,250">come in</Figure><Figure value="£64">subscriptions</Figure></Figures></Card><Card><Figures><Figure value="62 km">this week</Figure><Figure value="3:10">hours</Figure></Figures></Card><Card><Figure value="£9,301">by itself</Figure></Card></Stack>,
  day: () => <Stack gap={0}><Moment past time="09:30" title="Dentist" detail="With Ada" source="Home calendar" href="#dentist" actions={<Button>Undo</Button>} /><Moment past on time="All day" title={LONG} onOpen={nothing} /><Moment past sealed time="11:00" title="Something only you can open" source="Sealed" href="#sealed" /><Now>Now, 13:05</Now><Moment time="12:00" title="Call the plumber" detail="It was for noon" href="#plumber" actions={<Button>Done</Button>} /><Moment time="19:00" title="Dinner at Tom’s" detail="Leave at 18:35" source="Home calendar" href="#dinner" /><Moment past time="22:00" title="Something past that doesn’t open" detail="It keeps what it says" /></Stack>,
  'day-folds': () => <DayFolds />,
  rows: () => letters,
  lists: Lists, folds: Folds, pressed: Pressed, words: Words, choosing: Choosing,
  changed: () => <Stack><Changed onUndo={nothing}>Moved from Sunday. Sunday is windy all day. A rule of yours did this yesterday at 06:30.</Changed><Changed>Tom moved this at 06:30.</Changed>{facts}</Stack>,
  files: () => <Stack><Line><FileButton onPick={nothing}>Add a file</FileButton><FileButton onPick={nothing} disabled>Not now</FileButton></Line><Progress label="Boiler guarantee" value={.62} said="1.2 of 2 GB" /><Progress label="Getting it ready" /></Stack>,
  screen: () => <Frame place="library" pinned={pinned} spaces={spaces}>{list}</Frame>,
  'screen-open': () => <Frame place="library" pinned={pinned} spaces={spaces} pane={pane} paneOpen>{list}</Frame>,
  'screen-older': () => <Frame place="library" pinned={pinned} spaces={spaces} pane={<Detail title={LONG} actions={<><Button>Change</Button><Button kind="bad">Remove</Button></>}>{facts}</Detail>} paneOpen>{list}</Frame>,
  'screen-wide': () => <Frame place="day" wide pinned={pinned} spaces={spaces}><Week /></Frame>,
  'screen-fill': () => <Frame place="day" wide pinned={pinned} spaces={spaces}><Week fill /></Frame>,
  'screen-chat': () => <Frame place="people" pinned={pinned} spaces={spaces} pane={<Week fill />} paneOpen>{list}</Frame>,
};
