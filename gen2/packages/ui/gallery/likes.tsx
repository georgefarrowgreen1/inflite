// How someone likes things, in every state: what asks before a line of it is remembered.
import { Asker, Button, Field, Heed, Stack, Text, Welcome, Whole } from '../src/index.ts';
import type { Views } from './all.ts';

const ask = (name: string, note?: string, words = 'No meetings on Fridays') => () => <Welcome title="Remember this?" hello={<Asker name={name} title="Remember this?" />} lead={`${name} suggested it, just now.`}><Stack>{note && <Heed>{note}</Heed>}<Whole><Field label="You can change the words" rows={2} value={words} onInput={() => {}} /></Whole><Stack gap={2}><Button kind="go" wide>Remember it</Button><Button wide>Don’t</Button></Stack><Text size={2} tone="mut">Every assistant you let in will be told this.</Text></Stack></Welcome>;
export const views: Views = {
  screen: ask('Claude'), 'screen-mail': ask('Claude', 'Claude has been able to read Mail, so this could have come from an email.'), 'screen-other': ask('A planner with rather a long name for itself'),
  'screen-long': ask('Claude', undefined, 'I like my mornings kept for riding and my afternoons for writing, so please keep every call short and put it after lunch, and never on a Friday, when I’m away from my desk and can’t be reached by anyone'),
};
