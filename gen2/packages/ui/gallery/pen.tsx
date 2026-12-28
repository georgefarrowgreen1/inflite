// A letter being written, whole, and each thing that can be in one.
import { useRef, useState } from 'preact/hooks';
import { Banner, Button, Editor, NameField, Pen, PenBar, PenFile, PenLines, PenNote, PenSign, PenUnder, PlanAsk, PlanCard, Progress, RoundButton, Slip, Stack, Tokens, styleTools, type Marks, type Token, type Writer , Text } from '../src/index.ts';
import type { Views } from './all.ts';

const no = () => {}, ADA: Token = { key: 'ada', name: 'Ada Lind', title: 'ada@lind.example' }, LONG = 'averylongnamewithnowheretobreakatallinit@a-very-long-name-for-a-printing-company.example';
const HI = '<p>Hi Ada,</p><p>Fancy a ride on Saturday at half nine? We could do the lanes out to the mill and stop for cake.</p>';
function Writing({ to = [ADA], subject = 'Saturday', html = HI, all, inline, state = 'Saved' }: { to?: Token[]; subject?: string; html?: string; all?: boolean; inline?: boolean; state?: string }) {
  const writer = useRef<Writer | null>(null), [marks, setMarks] = useState<Marks | null>(null), [who, setWho] = useState(to), [title, setTitle] = useState(subject), [on, setOn] = useState(true), [style, setStyle] = useState(false), [open, setOpen] = useState(false), [plan, setPlan] = useState(!!all), [slip, setSlip] = useState(!all && !!html);
  return <Pen title="New message" inline={inline} onClose={no} onSend={no} ready={who.length > 0} dock={<>{slip && <Slip glyph="bike" title="Ride, Saturday at 09:30" detail="You’re free, and it’s dry until 14:00" action="Add" onDo={() => { setPlan(true); setSlip(false); }} onNo={() => setSlip(false)} />}<PenBar state={plan ? 'In your day' : state} marks={style ? styleTools(marks, writer, no) : undefined} all={[{ label: 'Text style', letter: 'style', on: style, onPick: () => setStyle(!style) }, { label: 'Add files', glyph: 'attach', items: [{ label: 'From this device', glyph: 'file' }, { label: 'From your Library', glyph: 'library' }] }, { label: 'Add a time', glyph: 'calendar' }, { label: 'More', glyph: 'more', items: [{ label: 'Tell me if nobody answers', glyph: 'bell' }, { label: 'Delete', glyph: 'bin' }] }]} /></>}>
    <PenLines><Tokens label="To" tokens={who} value="" onInput={no} onAdd={no} onRemove={(k) => setWho(who.filter((w) => w.key !== k))} options={[]} onPick={no} end={<RoundButton glyph="down" label="Cc, Bcc and From" kind="plain" expanded={false} />} /></PenLines>
    <NameField label="Subject" placeholder="Subject" value={title} onInput={setTitle} />
    <Editor label="Message" placeholder="Write your message" html={html} writer={writer} onMarks={setMarks} onLink={no} onInput={no} />
    {plan && <div><PlanCard day="Saturday 9 January" title="Ride at 09:30" place="The Old Mill, Marsh Lane" onOut={() => setPlan(false)} /><PlanAsk label="Ask Ada if they’re coming" on={on} onChange={setOn} /></div>}
    {all && <Stack gap={2}><PenFile name="Mill loop.gpx" out="Take out Mill loop.gpx" onOut={no}>180 KB</PenFile><PenFile name="A film of the whole way there and back again, all of it.mov" out="Stop adding it" onOut={no}><Progress label="40% of 12 MB" value={.4} /></PenFile></Stack>}
    <PenSign>{'Maya Okafor\n07700 900 123'}</PenSign>
    {all && <><PenUnder label="With Ada’s email underneath" open={open} onToggle={setOpen}><span>Are you still up for Saturday?</span><Button kind="plain">Leave it out</Button></PenUnder><PenNote>You’ll be told on Friday if nobody answers.</PenNote></>}</Pen>;
}
export const views: Views = {
  'empty': () => <Writing to={[]} subject="" html="" state="" />, 'writing': () => <Writing />, 'everything': () => <Writing all />, 'inline': () => <><Text size={5} strong as="h2">Saturday</Text><Writing inline all /></>,
  'many': () => <Writing to={[ADA, { key: 'l', name: LONG }, { key: 'b', name: 'tom at reyes', bad: true }]} subject="What we said about the garden wall, the gate and the hedge" />,
  'cards': () => <Stack><PlanCard day="Saturday 9 January" title="Ride at 09:30" place="The Old Mill, Marsh Lane" /><PlanCard title="Coffee" times={['Monday 11 January at 10:30', 'Wednesday 13 January at 10:30', 'Friday 15 January at 11:00']} onOut={no} /><PlanCard day="30 January to 2 February" title="A long weekend in a place with an unreasonably long name by the sea" onOut={no}><Button kind="plain">Change it</Button></PlanCard></Stack>,
  'offers': () => <Stack><Slip glyph="calendar" title="Coffee, next week" detail="Offer Ada times you’re free" action="Offer" onDo={no} onNo={no} /><Slip glyph="check" title="Send the photos of the whole weekend to Ada" detail="Tomorrow, as a to-do for you" action="Add" onDo={no} onNo={no} /><Slip glyph="calendar" title="Lunch, Friday" action="Set a time" onDo={no} onNo={no} /><Banner tone="bad">That time’s been.</Banner></Stack>,
};
