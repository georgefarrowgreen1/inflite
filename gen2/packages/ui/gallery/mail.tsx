// A letter's row and its head, and later what a letter asks of whoever's reading it and a signature as it will go.
import type { ComponentChildren } from 'preact'; import { useState } from 'preact/hooks';
import { Asks, Avatar, Button, Label, Letter, LetterFrom, LetterHead, LetterLines, Mark, AddressField, RoundButton, Row, RowEnd, Rows, Signed, Stack, Swipe, Text } from '../src/index.ts';
import type { Views } from './all.ts';

const zara = <LetterHead id="zara" name="Zara Lane" address="hello@lane.example" to="To you" time="09:12" dateTime="2026-12-21T09:12:00Z" />, long = 'proofs-for-the-spring-catalogue-second-round@a-very-long-name-for-a-printing-company.example';
const Signing = ({ words }: { words: string }) => { const [on, set] = useState(true); return on ? <Signed action={<Button kind="plain" onClick={() => set(false)}>Leave it off</Button>}>{words}</Signed> : <Button kind="plain" onClick={() => set(true)}>Put your signature back</Button>; };
const nothing = () => {}, FACE = 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8"%3E%3Cpath fill="%23b98a64" d="M0 0h8v8H0z"/%3E%3Ccircle cx="4" cy="3" r="1.6" fill="%23f3dcc6"/%3E%3Cpath fill="%23f3dcc6" d="M1 8a3 3 0 0 1 6 0z"/%3E%3C/svg%3E', LONG = 'What we said about the garden wall, the gate, the hedge and everything else that’s waiting for a dry weekend';
const ALL = [{ id: 'tom', from: 'Tom Reyes', subject: 'Wheel, and Saturday', preview: 'I’ve got the spare. Shall I bring the stand too?', time: '10:05', unread: true, files: false }, { id: 'ada', from: 'Ada Lind', subject: LONG, preview: 'It can wait until the spring', time: 'Yesterday', unread: false, files: true }, { id: 'hall', from: 'Exampleton Village Hall', subject: 'Your booking', preview: 'The key’s with the caretaker', time: '12 December', unread: false, files: false }];
/** By a mouse, a key or a finger, all three of a row's ways to be dealt with. */
function Letters() {
  const [gone, set] = useState<string[]>([]), [said, say] = useState(''), away = (id: string) => { set([...gone, id]); say(`Archived: ${id}`); };
  return <Stack><Rows>{ALL.filter((r) => !gone.includes(r.id)).map((r) => { const menu = <RoundButton glyph="more" label={`More for: ${r.subject}`} kind="plain" popup="dialog" onClick={() => say(`Menu: ${r.id}`)} />; return <Swipe key={r.id} right={{ glyph: 'archive', label: 'Archive', onDo: () => away(r.id) }} left={r.id === 'hall' ? undefined : { glyph: 'clock', label: 'Later', onDo: () => say(`Later: ${r.id}`) }}>
    <Row lead={<Avatar id={r.id} name={r.from} src={r.id === 'tom' ? FACE : undefined} />} href={`#${r.id}`} title={<LetterFrom unread={r.unread}>{r.from}</LetterFrom>} detail={<LetterLines subject={r.subject} preview={r.preview}>{r.files ? <Mark glyph="attach">2 files</Mark> : undefined}</LetterLines>}
      later={<><RoundButton glyph="archive" label={`Archive: ${r.subject}`} kind="plain" onClick={() => away(r.id)} />{menu}</>} end={<RowEnd time={r.time} dateTime="2026-12-21T10:05:00Z">{menu}</RowEnd>} /></Swipe>; })}</Rows><Text live>{said}</Text>{gone.length > 0 && <Button onClick={() => set([])}>Put them back</Button>}</Stack>;
}
const Heads = () => <Stack gap={5}><Label>A letter’s head</Label><LetterHead id="tom" name="Tom Reyes" src={FACE} address="tom@reyes.example" to="To you and Ada" time="10:05" dateTime="2026-12-21T10:05:00Z" /><LetterHead id="ada" name="Ada Lind" src="/gone.png" address="ada@lind.example" to="To you" time="Yesterday" dateTime="2026-12-20T10:05:00Z" onToggle={nothing} open={false} /><LetterHead id="me" you name="You" face="Maya" time="10:20" dateTime="2026-12-21T10:20:00Z" /><LetterHead id="hall" group name="Exampleton Village Hall" address="bookings@hall.exampleton.example" time="12 December" dateTime="2026-12-12T10:05:00Z" /></Stack>;
/** One letter, under what it's in, as every letter is. */
const Asking = ({ children }: { children: ComponentChildren }) => <Stack><Label>The garden wall</Label><Letter>{zara}{children}</Letter></Stack>;

const Naming = ({ value: had, after = '@inflite.ai', ...rest }: { value: string; after?: string; hint?: string; error?: string }) => { const [value, set] = useState(had); return <AddressField label="Your address" after={after} value={value} onInput={set} {...rest} />; };

export const views: Views = {
  letters: Letters, heads: Heads,
  'asks pictures': () => <Asking><Asks actions={<><Button>Show pictures</Button><Button kind="plain">Always from Zara</Button></>}>Pictures are off. Loading them can tell the sender you’ve opened it.</Asks></Asking>,
  'asks pictures, not sure who': () => <Asking><Asks actions={<Button>Show pictures</Button>}>Pictures are off. Loading them can tell the sender you’ve opened it.</Asks></Asking>,
  'asks unsubscribe': () => <Asking><Asks actions={<Button>Unsubscribe</Button>}>You haven’t opened their last 9.</Asks></Asking>,
  'asks doubt': () => <Asking><Asks warn>InFlite couldn’t prove this came from help@bank.example. Don’t open its links or pay anything until you’ve checked with them another way.</Asks></Asking>,
  'asks long': () => <Asking><Asks actions={<><Button>Show pictures</Button><Button kind="plain">Always from {long}</Button></>}>InFlite can’t be sure this is from {long}.</Asks></Asking>,
  'signed': () => <Stack><Signing words={'Ada Marsh\nMarsh and Lane'} /></Stack>,
  'name': () => <Naming value="maya.okafor" hint="maya.okafor@inflite.ai is free." />, 'name taken': () => <Naming value="maya" error="That one’s taken. Try another." />, 'name long': () => <Naming value="a-name-of-thirty-letters-long-x" after={`@${long.replace(/[^a-z]/gi, '').toLowerCase()}.example`} />,
  'signed one line': () => <Signed>Ada</Signed>,
  'signed long': () => <Signing words={`Ada Marsh, who looks after the catalogue and everything that goes with it\n${long}\n\nhttps://marsh.example/a/very/long/address/that/has/nowhere/to/break`} />,
};
