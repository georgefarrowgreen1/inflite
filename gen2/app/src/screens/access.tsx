// Everything that can reach this account, in one list: devices, apps, tokens, connections and keys. End one, or all but this.
import { useEffect, useState } from 'preact/hooks';
import type { AnswerOf } from '@inflite/contract';
import { Button, Detail, Label, Row, Rows, Sheet, Stack, Text, say } from '@inflite/ui';
import { call, confirmThen, load, me, refresh, useRoute } from '../data.ts';
import { useTitle, type ScreenProps } from '../router.ts';
import { Trouble, useDoing } from '../parts/doing.tsx';
import { AssistantRows } from '../parts/assistant-rows.tsx';
import { Ender } from '../parts/ender.tsx';
import { groupsOf, usedSaid, waysOf, type Way } from '../parts/getting-in.ts';
import { HelpAsked, LettingIn } from '../parts/help-asked.tsx';
import { useNow } from '../parts/now.ts';
import { whenSaid } from '../parts/said.ts';
import { TAKEN_OFF } from '../parts/locked.tsx';
import { LiveOnly } from '../parts/not-kept.tsx';
import { useShared } from '../parts/reach.tsx';
import { NeedsConnection } from '../parts/state.tsx';
import { useWhich } from '../parts/ways-back.tsx';
import { cap, count } from '../parts/words.ts';

const again = () => refresh((n, s) => n === 'access.list' || n === 'me.get' || s === 'live');
export default function Access(_: ScreenProps) {
  useTitle('What can get in'); const all = useRoute('access.list', {}), { now, zone } = useNow(), [open, set] = useState<Way | null>(null), [not, notMe] = useState(false), [few, less] = useState(true), doing = useDoing(), which = useWhich(), spaces = useShared();
  const others = async () => { const r = await doing.run(() => confirmThen(() => call('signout.others'))); if (r.ok) { await again(); say(`${count(r.got.ended, 'device')} signed out`); } };
  return <Detail title="What can get in" lead="Everything that can reach your account. If you don’t know what something is, end it.">
    <HelpAsked /><LiveOnly of={all} what="This list" lines={5}>{({ access, recent, held }) => <Stack><LettingIn of={held} />
      {groupsOf(waysOf(access, me.value?.has.older)).map((g) => <div key={g.label}><Label end={g.label === 'Devices' && g.ways.length > 1 && <Button kind="plain" disabled={!!doing.busy} onClick={() => { void others(); }}>Sign out the others</Button>}>{g.label}</Label>{g.label === 'Assistants' ? <AssistantRows all={g.ways} spaces={spaces} /> : <Rows>{g.ways.map((w) => <Row key={w.id} wrap title={w.name} detail={[which(w).replace(/\. $/, ''), w.detail !== 'Passkey' && w.detail, w.id !== 'gen1' && usedSaid(w, now, zone)].filter(Boolean).join('. ')} onOpen={() => set(w)} />)}</Rows>}</div>)}
      <Trouble of={doing.error} /><NeedsConnection>Ending something needs a connection.</NeedsConnection>
      <div><Label>Something you don’t recognise?</Label><Stack gap={3}><Text tone="mut" size={2}>End everything but this device in one go, then replace your account key.</Text><Button kind="bad" wide onClick={() => notMe(true)}>This wasn’t me</Button></Stack></div>
      {recent.length > 0 && <div><Label>Lately</Label><Rows>{(few ? recent.slice(0, 6) : recent).map((e, i) => <Row key={`${e.at}${i}`} wrap title={e.say} detail={cap(`${whenSaid(e.at, zone, now)}${e.where ? `, near ${e.where}` : ''}`)} />)}</Rows>{few && recent.length > 6 && <Button kind="plain" onClick={() => less(false)}>{`Show all ${recent.length}`}</Button>}</div>}</Stack>}</LiveOnly>
    {open && <Ender of={open} older={all.data?.access.some((w) => w.id === 'gen1')} onClose={() => set(null)} />}{not && <NotMe onClose={() => notMe(false)} />}</Detail>;
}
/** With a passkey, everything else goes. Without one no key does: this device might not be theirs. */
export function NotMe({ onClose }: { onClose: () => void }) {
  const doing = useDoing(), [r, set] = useState<AnswerOf<'access.notme'> | null>(null), [locked, shut] = useState(false), [elsewhere, seeElsewhere] = useState(false), stuck = doing.error?.field === 'passkey';
  const go = (sure: boolean) => void doing.run(async () => { const session = await load(() => import('../session.ts')); if (sure) await session.confirm(); const did = await call('access.notme'); shut((!!did.trusted || !!did.recovery || !!did.passkey) && await session.lookForKey().catch(() => 'locked') === 'locked'); set(did); await again(); }), kept = r?.keys === 'kept';
  // (said first, while whatever opens the account key can still get in)
  useEffect(() => { void (async () => { const s = await load.quietly(() => import('../session.ts')); if (await s.lookForKey() !== 'locked') return; const other = await s.otherWays(); seeElsewhere(other.passkey === 'on' && !other.recovery && !other.trusted); })().catch(() => {}); }, []);
  if (r) return <Sheet of="" title={kept ? 'Everything else is signed out' : r.older === 'open' || r.trusted ? 'Nearly everything has ended' : 'Only this device can get in'} onClose={onClose} footer={kept ? <Button kind="go" disabled={!!doing.busy} onClick={() => go(true)}>Confirm with your passkey</Button> : locked && !r.recovery ? <Button kind="go" onClick={onClose}>Done</Button> : <Button kind="go" href="/settings/key">Replace your account key</Button>}>
    <Text live>{`${r.ended ? `${count(r.ended, 'thing')} ended.` : 'Nothing else was signed in.'} ${kept ? 'Passkeys, your recovery key and the people you trust are as they were. Confirm with your passkey to remove those as well.' : r.trusted ? `Your other passkeys and ways back in have gone too, apart from ${r.trusted}.` : r.recovery ? 'Your other passkeys and the people you trust have gone too.' : 'Your other passkeys, your recovery key and the people you trust have gone too.'}`}</Text>
    {r.recovery && <Text>{`Keep your written recovery key. It can’t let anyone in now, but ${locked ? 'it’s the only thing you have that opens' : 'it still opens'} your notes until you replace your account key.`}</Text>}
    {r.trusted && <Text>{r.recovery ? `${r.trusted} can still help you back in, in case you’ve lost it. Replacing your account key ends that, so do it now if you didn’t choose them.` : locked ? `${r.trusted} can still help you back in, because this device can’t open your account key and nothing else you have can. Ask them soon: on a phone, open InFlite, choose “I can’t get in”, then “Someone you trust”. Then replace your account key there.` : `${r.trusted} can still help you back in, because nothing else you have opens your account key. If you don’t trust them any more, make a recovery key first, and then remove them.`}</Text>}
    {locked && r.passkey && <Text>{`This device can’t open your sealed notes and messages. ${TAKEN_OFF}`}</Text>}
    {!kept && (!locked || r.recovery) && <Text>{`Someone who was in may have kept your account key. Replace it now, and you’ll get a new recovery key with it.${locked ? ' You’ll be asked for the one you have first.' : ''}`}</Text>}
    {r.older === 'open' && <Text>{kept ? 'The older InFlite can still let someone in here. If someone knows that password, change it there.' : 'Whoever can sign in to the older InFlite as you can still get in here. Change that password now, then add a passkey here and shut the older InFlite in the list.'}</Text>}{r.older === 'shut' && <Text>Signing in to the older InFlite doesn’t let anyone in here any more. You can open that again in the list.</Text>}
    <Text tone="mut">If someone changed the email address on your account, put yours back from the letter we sent to it: open the link in it within seven days.</Text><Text tone="mut">Your calendars and mailboxes were disconnected too. What they brought is still here, and you can connect them again. If someone else knows those passwords, change them first.</Text><Trouble of={doing.error} /></Sheet>;
  return <Sheet of="" title="This wasn’t me" onClose={onClose} footer={<><Button onClick={onClose}>Leave it</Button><Button kind="bad" disabled={!!doing.busy} onClick={() => go(true)}>{doing.busy ? 'Ending everything' : 'End everything else'}</Button></>}>
    <Text>Every other device is signed out. Every app, connection, token, webhook and waiting invitation stops. Every passkey but the one you’re about to use is removed, and so are your recovery key and the people you trust.</Text>{elsewhere && <Text strong>Your sealed notes and messages aren’t open on this device, and you have no recovery key. If you still have a device that opens them, do this there instead.</Text>}<Text tone="mut">Nothing in your days, notes or mail is deleted, but you’ll need to connect your calendars and mailboxes again. This can’t be undone.</Text><Trouble of={doing.error} />{stuck && <Button wide onClick={() => go(false)}>Do it without a passkey</Button>}{stuck && <Text size={2} tone="mut">Without one, no passkey or way back in is removed, so that nobody holding your device can lock you out.</Text>}</Sheet>;
}
