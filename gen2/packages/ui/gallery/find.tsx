// The part in ../src/more/find.tsx, in every state.
import { useState } from 'preact/hooks';
import { Avatar, FindSheet, Frame, Text, Tile, Title, type FindGroup, type GlyphName } from '../src/index.ts';
import type { Views } from './all.ts';

const line = (title: string, glyph: GlyphName, end?: string, detail?: string) => ({ key: title, title, end, detail, lead: <Tile glyph={glyph} /> }), nothing = () => {};
const some: FindGroup[] = [{ label: 'Do', lines: [line('Add an event', 'day'), line('Add a to-do', 'check'), line('Write a mail', 'mail')] }, { label: 'Go to', lines: [line('Day', 'day'), line('People', 'people'), line('Library', 'library'), line('Weather', 'weather')] }];
const found: FindGroup[] = [{ label: 'Found', lines: [{ key: 'm', title: 'Maya Okafor', detail: 'maya@example.com', end: 'Person', lead: <Avatar id="acc_m" name="Maya Okafor" /> }, line('The one with the guarantee, the plumber’s number and everything that was said about the boiler last winter', 'note', 'Note', 'It’s in the blue folder, with the receipt for the valve that was changed in November and the name of whoever changed it')] }];
function Find({ groups, value: first = '', waiting }: { groups: FindGroup[]; value?: string; waiting?: boolean }) { const [q, set] = useState(first); return <Frame place="day"><Title title="Monday" detail="21 December" /><FindSheet title="Find or do anything" label="Find or do anything" placeholder="A name, a place, or something to do" value={q} onInput={set} groups={groups} onPick={nothing} onClose={nothing} waiting={waiting}>{!groups.length && <Text tone="mut">Nothing here has those words in it.</Text>}</FindSheet></Frame>; }
export const views: Views = { screenBefore: () => <Find groups={some} />, screenFound: () => <Find groups={found} value="ma" />, screenWaiting: () => <Find groups={some.slice(0, 1)} value="boil" waiting />, screenNothing: () => <Find groups={[]} value="zzz" /> };
