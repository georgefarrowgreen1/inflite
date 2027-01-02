// What the older Fitness left on this device, offered on the front page once their training's here: changes it never sent, and a ride that was
// paused and never saved. (One of Astra's is Astra's to go on with, so that's only said to be there.) What can be done with each is ./left-here.ts.
import { Banner, Button, Line, Sheet, Stack, Text } from '@inflite/ui';
import { Trouble } from '../../parts/doing.tsx'; import { dayAt } from '../../parts/words.ts';
import { useLeft } from './left-here.ts'; import { changesSaid, rideSaid, throwSaid } from './left-words.ts';
import { SheetIs } from '../../parts/sheet-is.tsx';

export function Left() {
  const { c, ride, kept, busy, doing, sure, ask, wrong, use, leave, save, away, notNow, today, zone } = useLeft();
  if (!c && !kept && !wrong) return null; const its = ride && { day: dayAt(zone, ride.start), metres: ride.metres };
  return <Stack gap={3}>{c && <Banner action={<Line gap={2}><Button disabled={busy} onClick={use}>{doing.busy === 'use' ? 'Bringing them here' : 'Use them'}</Button><Button kind="plain" disabled={busy} onClick={leave}>Leave them</Button></Line>}>{changesSaid({ parts: c.parts, day: dayAt(zone, c.at) }, today)}</Banner>}
    {ride && <Banner action={<Line gap={2}><Button disabled={busy} onClick={save}>{doing.busy === 'save' ? 'Saving it' : 'Save it'}</Button><Button kind="plain" disabled={busy} onClick={notNow}>Not now</Button><Button kind="plain" disabled={busy} onClick={() => ask(true)}>Throw it away</Button></Line>}>{rideSaid(its!, today)}</Banner>}
    {kept?.for === 'astra' && <Banner action={<Line gap={2}><Button href="/astra">Open Astra</Button><Button kind="plain" onClick={notNow}>Not now</Button></Line>}>A ride in Astra is paused on this device.</Banner>}
    {!(sure && ride) && <Trouble of={wrong} />}
    {sure && ride && <Sheet title="Throw this ride away?" onClose={() => ask(false)} footer={<><Trouble of={wrong} /><Button onClick={() => ask(false)}>Keep it</Button><Button kind="bad" disabled={busy} onClick={away}>{doing.busy === 'away' ? 'Throwing it away' : 'Throw it away'}</Button></>}><SheetIs a="q" /><Text>{throwSaid(its!, today)}</Text></Sheet>}</Stack>;
}
