// Everything that can reach this account, in one list: devices, apps, tokens, connections and keys. End one, or all but this.
import { useState } from 'preact/hooks';
import { Button, Detail, Label, Row, Rows, Sheet, Stack, Text, say } from '@inflite/ui';
import { call, confirmThen, refresh, useRoute } from '../data.ts';
import { useTitle, type ScreenProps } from '../router.ts';
import { Trouble, useDoing } from '../parts/doing.tsx';
import { Ender } from '../parts/ender.tsx';
import { groupsOf, usedSaid, type Way } from '../parts/getting-in.ts';
import { HelpAsked } from '../parts/help-asked.tsx';
import { useNow } from '../parts/now.ts';
import { whenSaid } from '../parts/said.ts';
import { LiveOnly } from '../parts/not-kept.tsx';
import { NeedsConnection } from '../parts/state.tsx';
import { cap, count } from '../parts/words.ts';

const again = () => refresh((n, s) => n === 'access.list' || n === 'me.get' || s === 'live');
export default function Access(_: ScreenProps) {
  useTitle('What can get in'); const all = useRoute('access.list', {}), { now, zone } = useNow(), [open, set] = useState<Way | null>(null), [not, notMe] = useState(false), [few, less] = useState(true), doing = useDoing();
  const others = async () => { const r = await doing.run(() => confirmThen(() => call('signout.others'))); if (r.ok) { await again(); say(`${count(r.got.ended, 'device')} signed out`); } };
  return <Detail title="What can get in" lead={<Text tone="mut" as="span">Everything that can reach your account. If you don’t know what something is, end it.</Text>}>
    <HelpAsked /><LiveOnly of={all} what="This list" lines={5}>{({ access, recent }) => <Stack>
      {groupsOf(access).map((g) => <div key={g.label}><Label end={g.label === 'Devices' && g.ways.length > 1 && <Button kind="plain" disabled={!!doing.busy} onClick={() => { void others(); }}>Sign out the others</Button>}>{g.label}</Label><Rows>{g.ways.map((w) => <Row key={w.id} wrap title={w.name} detail={[w.detail !== 'Passkey' && w.detail, usedSaid(w, now, zone)].filter(Boolean).join('. ')} onOpen={() => set(w)} />)}</Rows></div>)}
      <Trouble of={doing.error} /><NeedsConnection>Ending something needs a connection.</NeedsConnection>
      <div><Label>Something you don’t recognise?</Label><Stack gap={3}><Text tone="mut" size={2}>End everything but this device in one go, then make a new recovery key.</Text><Button kind="bad" wide onClick={() => notMe(true)}>This wasn’t me</Button></Stack></div>
      {recent.length > 0 && <div><Label>Lately</Label><Rows>{(few ? recent.slice(0, 6) : recent).map((e, i) => <Row key={`${e.at}${i}`} wrap title={e.say} detail={cap(`${whenSaid(e.at, zone, now)}${e.where ? `, near ${e.where}` : ''}`)} />)}</Rows>{few && recent.length > 6 && <Button kind="plain" onClick={() => less(false)}>{`Show all ${recent.length}`}</Button>}</div>}</Stack>}</LiveOnly>
    {open && <Ender of={open} onClose={() => set(null)} />}{not && <NotMe onClose={() => notMe(false)} />}</Detail>;
}
/** With a passkey, everything else goes. Without one, what was here before they signed in stays: this device might not be theirs. */
function NotMe({ onClose }: { onClose: () => void }) {
  const doing = useDoing(), [ended, set] = useState<number | null>(null), stuck = doing.error?.field === 'passkey';
  const go = (sure: boolean) => void doing.run(async () => { if (sure) await (await import('../session.ts')).confirm(); const r = await call('access.notme'); set(r.ended); await again(); });
  if (ended !== null) return <Sheet title="Only this device can get in" onClose={onClose} footer={<Button kind="go" href="/settings/recovery">Choose a way back in</Button>}><Text live>{`${ended ? `${count(ended, 'thing')} ended.` : 'Nothing else was signed in.'} If you had a recovery key or people you trust, they may have gone too, so choose a way back in now.`}</Text><Text tone="mut">Your calendars and mailboxes are still connected. If someone else knows those passwords, change them where they’re kept.</Text></Sheet>;
  return <Sheet title="This wasn’t me" onClose={onClose} footer={<><Button onClick={onClose}>Leave it</Button><Button kind="bad" disabled={!!doing.busy} onClick={() => go(true)}>{doing.busy ? 'Ending everything' : 'End everything else'}</Button></>}>
    <Text>Every other device is signed out. Every app, token, webhook and waiting invitation stops. Every passkey but the one you’re about to use is removed, and so are your recovery key and the people you trust.</Text><Text tone="mut">Nothing in your days, notes or mail is deleted. This can’t be undone.</Text><Trouble of={doing.error} />{stuck && <Button wide onClick={() => go(false)}>Do it without a passkey</Button>}{stuck && <Text size={2} tone="mut">Keys from before you signed in here are kept, so that nobody holding your device can lock you out.</Text>}</Sheet>;
}
