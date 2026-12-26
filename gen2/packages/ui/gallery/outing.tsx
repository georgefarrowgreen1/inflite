// The parts in ../src/more/outing.tsx, in every state.
import { Avatar, Button, Label, RoundButton, Stack, Text } from '../src/index.ts'; import { Alongside, OutingCard, SaidList, type OutingProps } from '../src/more/outing.tsx';
import type { Views } from './all.ts';

const LOOP = 'M94 59L78 47L55 22L11 -1L15 24L60 40L94 59', of = (x: Partial<OutingProps> = {}): OutingProps => ({ lead: <Avatar id="tom" name="Tom" />, who: 'Tom', when: 'Sunday, in Sunday club', title: 'Hill repeats', words: 'Never again.', shape: LOOP, figures: [['21 km', 'distance'], ['62 min', 'time'], ['640 m', 'climbing']], foot: 'You and Ada said well done', actions: <><Button glyph="check" pressed>Well done 2</Button><Button glyph="chat">Comment 1</Button></>, ...x });
const LONG = 'Once round the whole of the island and back over the tops, with a very long stop for lunch at a café that turned out to be shut';
export const views: Views = {
  one: () => <Stack><Label>Lately</Label><OutingCard {...of()} /></Stack>,
  plain: () => <Stack><Label>Lately</Label><OutingCard {...of({ who: 'Ada', words: undefined, shape: undefined, foot: undefined, title: 'Strength', figures: [['45 min', 'time']], actions: <><Button>Well done</Button><Button glyph="chat">Comment</Button></> })} /><OutingCard {...of({ who: 'You', shape: undefined, actions: <Button glyph="chat">Comments 12</Button> })} /></Stack>,
  long: () => <Stack><Label>Lately</Label><OutingCard {...of({ who: 'Alexandria Featherstonehaugh-Cholmondeley', title: LONG, words: `${LONG}.\n\nSee you all next week!`, figures: [['1,204 miles', 'distance'], ['102 h 40 min', 'time'], ['62,000 ft', 'climbing']] })} /></Stack>,
  said: () => <SaidList label="Comments" all={[{ id: 'a', lead: <Avatar id="ada" name="Ada" size="small" />, who: 'Ada', when: 'Sunday', text: 'You said that last week.' }, { id: 'b', lead: <Avatar id="maya" name="Maya" hue="navy" size="small" />, who: 'You', when: 'Waiting for a connection', text: `${LONG}.\nSame time next week?`, end: <RoundButton glyph="bin" kind="plain" label="Take away" /> }]} />,
  two: () => <Alongside side={<><Label>This month</Label><Text>What’s always there.</Text></>}><OutingCard {...of()} /><OutingCard {...of({ shape: undefined })} /></Alongside>,
};
