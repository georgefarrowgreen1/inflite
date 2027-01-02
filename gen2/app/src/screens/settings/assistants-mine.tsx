// Using InFlite from an assistant someone already has: adding one, what to say to it once it's here, and those they've let in.
import { useEffect, useRef, useState } from 'preact/hooks';
import { Button, CameGood, Card, CopyBox, Label, AppMark, Onward, Out, Row, Rows, SayTo, Sheet, Stack, Steps, Text, Thing } from '@inflite/ui';
import { me, refresh, seen, useRoute } from '../../data.ts';
import { GEMINI, TRY, addressOf, toClaude } from '../../parts/add-to.ts';
import { AssistantRows } from '../../parts/assistant-rows.tsx';
import type { Way } from '../../parts/getting-in.ts';
import { LiveOnly } from '../../parts/not-kept.tsx';
import { useShared } from '../../parts/reach.tsx';
import { came, cameSaid, newest, unchecked } from '../../parts/reach-said.ts';

export function Assistants() {
  const all = useRoute('access.list', {}), spaces = useShared(), apps = all.data?.access.filter((w) => w.kind === 'app') ?? [], had = useRef<string[] | null>(null), [opened] = useState(Date.now), [adding, add] = useState<string | null>(null), [more, another] = useState(false), looked = useRef(true), on = seen.value;
  if (all.data && !had.current) had.current = apps.filter((w) => !came(w, opened)).map((w) => w.id);
  // (it's added somewhere else, in the assistant itself, so whether it was is asked when they're back)
  useEffect(() => { if (on && !looked.current) void refresh((n) => n === 'access.list'); looked.current = on; }, [on]);
  // (one that's been stopped since isn't said to be ready)
  const fresh = newest(apps.filter((w) => !w.paused && !w.barred), had.current ?? []), adds = !fresh || more;
  return <Stack>
    {fresh && <><Came of={fresh} spaces={spaces.spaces} /><div><Label>Try saying to it</Label><Rows>{TRY.map((words) => <SayTo key={words} words={words} />)}</Rows></div></>}
    <LiveOnly of={all} what="Your assistants" lines={1}>{() => apps.length ? <div><Label>Connected</Label><AssistantRows all={apps} spaces={spaces} /></div> : null}</LiveOnly>
    {adds ? <><div><Label>Add one</Label><Rows><Row wrap lead={<AppMark name="Claude" known />} title="Claude" detail="Opens ready to press Add" end={<Out kind="go" href={toClaude(location.origin)} label="Add to Claude">Add</Out>} />
      <Row wrap lead={<AppMark name="ChatGPT" known />} title="ChatGPT" detail="Copy an address into it" onOpen={() => add('ChatGPT')} end={<Onward />} />
      <Row wrap lead={<AppMark name="Gemini" known />} title="Gemini" detail="Copy an address into it" onOpen={() => add('Gemini')} end={<Onward />} /><Row wrap lead={<AppMark name="Other" />} title="Another assistant" detail="Any that speaks MCP" onOpen={() => add('Another assistant')} end={<Onward />} /></Rows></div>
      <Card title="What happens"><Steps>{['Claude opens. Press Add, then Connect.', 'InFlite asks what it may see and change.', 'You’re back in Claude, and it’s ready.']}</Steps></Card>
      <Text size={2} tone="mut">Claude’s free plan allows one connector like this. On a work plan, whoever runs it adds it.</Text></> : <Button wide onClick={() => another(true)}>Add another</Button>}
    <Rows><Thing glyph="clock" wrap title="How I like things" detail="Every assistant you let in goes by it" href="/settings/likes" end={<Onward />} /></Rows>
    {me.value?.role === 'owner' && <div><Label>For everyone here</Label><Rows><Thing glyph="gear" wrap title="Which assistants are allowed" detail="As you run this InFlite" href="/settings/assistants/everyone" end={<Onward />} /></Rows></div>}
    {adding && <AddressFor name={adding} onClose={() => add(null)} />}</Stack>;
}
/** InFlite's address, for one that has to be given it. */
export const AddressFor = ({ name, onClose }: { name: string; onClose: () => void }) => <Sheet of="" title={name} onClose={onClose}><Text>{name === 'Gemini' ? GEMINI : `In ${name === 'ChatGPT' ? name : 'the assistant'}, add a connector or an MCP server with this address. It opens InFlite, which asks what it may do.`}</Text><CopyBox label="InFlite’s address" value={addressOf(location.origin)} hint={name === 'Gemini' ? undefined : 'Some assistants need a paid plan for this.'} /></Sheet>;
function Came({ of: w, spaces }: { of: Way; spaces: Parameters<typeof cameSaid>[1] }) { const not = unchecked(w); return <CameGood name={w.name} known={w.known} title={`${w.name} is connected`}>{`${not ? `${not} ` : ''}${cameSaid(w, spaces)}`}</CameGood>; }
