// The parts in ../src/more/reach.tsx, in every state.
import { useState } from 'preact/hooks';
import { AppMark, Asker, Button, CameGood, CannotSee, Checked, Halted, Heed, Label, Line, Onward, ReachLine, ReachPick, ReachTick, Row, Rows, SayTo, Stack, StandsAt, Text, Welcome } from '../src/index.ts';
import type { Views } from './all.ts';

const nothing = () => {}, lines = <Rows><ReachLine glyph="eye" label="It can see" value="Day and tasks, notes, people and training" onOpen={nothing} /><ReachLine glyph="people" label="Whose" value="Only yours" onOpen={nothing} /><ReachLine glyph="edit" label="Changes" value="Asks you first" onOpen={nothing} /><ReachLine glyph="clock" label="It lasts" value="Until you end it" /></Rows>;
const ask = (name: string, known: boolean) => () => <Welcome title={`Let ${name} in?`} hello={<Asker name={name} title={`Let ${name} in?`} />} lead="It’ll use your InFlite as you, Maya." actions={<><Button kind="go" wide>Let it in</Button><Button wide>Don’t</Button></>}>{known ? <Checked>Checked: this is from claude.ai.</Checked> : <Heed>InFlite can’t check who made this.</Heed>}{lines}<CannotSee off="It can’t see Mail, Money or anything shared.">You can change any of this later.</CannotSee></Welcome>;
function Chosen() {
  const [on, set] = useState(true), [is, pick] = useState('ask');
  return <Stack gap={5}><div><Label>Ticks</Label><Rows><ReachTick glyph="sun" label="Day and tasks" on={on} onChange={set} /><ReachTick label="Home" detail="Tom’s and Ada’s things are in here too" on={!on} onChange={(x) => set(!x)} /><ReachTick glyph="mail" label="Mail" on={false} disabled onChange={nothing} /></Rows></div>
    <div><Label>One of a few</Label><ReachPick label="Changes" value={is} onChange={pick} options={[{ id: 'ask', label: 'Ask me first', detail: 'Every change waits for your yes' }, { id: 'own', label: 'Do my own at once', detail: 'Each has an Undo. Anything shared still waits for you' }]} /></div><ReachPick label="With one that can’t be" value="ask" onChange={nothing} options={[{ id: 'ask', label: 'Ask me first' }, { id: 'own', label: 'Do my own at once', disabled: true }]} /></Stack>;
}
export const views: Views = {
  halted: () => <Stack gap={5}><Halted glyph="pause" title="It opened 60 emails in an hour"><Text>That’s far more than most questions need, so InFlite stopped it.</Text><Button kind="go" wide>Let it go on</Button><Button kind="bad" wide>End its access</Button></Halted><Halted glyph="lock" title="Assistants are turned off, which is a title of more than one line"><Text>If they’re turned back on, it carries on as it was.</Text></Halted></Stack>,
  'screen, known': ask('Claude', true), 'screen, unknown': ask('The Extraordinarily Long-Named Day Helper', false), chosen: Chosen,
  rows: () => <Stack gap={5}><Rows>{['Claude', 'ChatGPT', 'Old helper'].map((name, i) => <Row key={name} wrap lead={<AppMark name={name} />} title={name} detail="Yours and Home. Used just now" href="#" end={<Onward><StandsAt tone={i === 2 ? 'bad' : undefined}>{['At once', 'Asks first', 'Stopped'][i]}</StandsAt></Onward>} />)}</Rows><Line><StandsAt tone="good">Sees it</StandsAt><StandsAt>Hidden</StandsAt></Line><CameGood name="Claude" title="Claude is connected">It can see your day, and asks before it changes anything.</CameGood><Rows><SayTo words="Put brake pads on my list for Friday" /></Rows><Text>After it.</Text></Stack>,
};
