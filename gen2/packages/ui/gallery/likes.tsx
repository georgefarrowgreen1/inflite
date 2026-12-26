// The parts in ../src/more/likes.tsx, in every state.
import { Button, Field, LikesNote, Stack, Suggester, Text, Welcome } from '../src/index.ts';
import type { Views } from './all.ts';

const ask = (name: string, note?: string) => () => <Welcome title="Remember this?" hello={<Suggester name={name} title="Remember this?" />} lead={`${name} suggested it, just now.`}><Stack>{note && <LikesNote>{note}</LikesNote>}<Field label="You can change the words" rows={2} value="No meetings on Fridays" onInput={() => {}} /><Stack gap={2}><Button kind="go" wide>Remember it</Button><Button wide>Don’t</Button></Stack><Text size={2} tone="mut">Every assistant you let in will be told this.</Text></Stack></Welcome>;
export const views: Views = {
  claude: ask('Claude'), mail: ask('Claude', 'Claude has been able to read Mail, so this could have come from an email.'), other: ask('A planner with rather a long name for itself'),
};
