// The page behind the link in an email that asks somebody to something.
import { useState } from 'preact/hooks';
import { Answers, AskedPage, Button, Field, Text } from '../src/index.ts';
import type { Views } from './all.ts';

const YES = [{ value: 'yes', label: 'I’m coming' }, { value: 'no', label: 'I can’t make it' }], TIMES = [...['Monday 11 January at 10:30', 'Wednesday 13 January at 10:30', 'Friday 15 January at 11:00'].map((label, i) => ({ value: String(i), label })), { value: 'no', label: 'None of these' }];
function Page({ from = 'yes', times, title = 'Ride at 09:30' }: { from?: string; times?: boolean; title?: string }) {
  const [value, set] = useState(from), [note, write] = useState('');
  return <AskedPage who="Maya is asking you" title={title} day={times ? undefined : 'Saturday 9 January'} place="The Old Mill, Marsh Lane" actions={<Button kind={value ? 'go' : undefined} disabled={!value} wide>Tell Maya</Button>}><Answers label="Your answer" value={value} onChange={set} options={times ? TIMES : YES} /><Field label="Add a note to Maya" value={note} onInput={write} rows={2} /></AskedPage>;
}
export const views: Views = {
  'picked': () => <Page />, 'nothing picked': () => <Page from="" />, 'times': () => <Page times title="Coffee" from="1" />, 'long': () => <Page title="A long weekend in a place with an unreasonably long name by the sea" />,
  'told': () => <AskedPage who="You’re coming" title="Ride at 09:30" day="Saturday 9 January" place="The Old Mill, Marsh Lane" actions={<Button wide>Change your answer</Button>}><Text tone="mut">Maya’s been told.</Text></AskedPage>,
  'over': () => <AskedPage title="This is over" actions={<Button href="/about" wide>What’s InFlite?</Button>} />,
};
