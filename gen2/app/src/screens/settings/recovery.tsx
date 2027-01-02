// The ways back in: passkeys, a recovery key, people you trust, and letting someone who chose you back in.
import { useEffect, useState } from 'preact/hooks';
import { Button, Card, Label, Loud, Row, Rows, Sheet, Stack, Text, say } from '@inflite/ui';
import { me, refresh, useRoute } from '../../data.ts';
import { useCame } from '../../parts/came-back.ts';
import { askedHere } from '../../parts/coming-back.ts';
import { EarlierKey } from '../../parts/earlier-key.tsx';
import { Ender } from '../../parts/ender.tsx';
import { Trouble, useDoing } from '../../parts/doing.tsx';
import { kindOfWay, usedSaid, type Way } from '../../parts/getting-in.ts';
import { HelpAsked, LettingIn, fromSaid } from '../../parts/help-asked.tsx';
import { OldMessages, useUnlock } from '../../parts/locked.tsx';
import { useNow } from '../../parts/now.ts';
import { LiveOnly } from '../../parts/not-kept.tsx';
import { NeedsConnection } from '../../parts/state.tsx';
import { UNWRITTEN, setUnwritten, useUnwritten } from '../../parts/unwritten.ts';
import { ChooseTrusted, MakeRecovery, useWhich } from '../../parts/ways-back.tsx';
import * as session from '../../session.ts';

const MOST = 5, again = () => refresh((n) => n === 'access.list' || n === 'me.get' || n === 'recover.asks');
type Open = 'recovery' | 'trusted' | 'chats' | null;
export function Recovery() {
  const all = useRoute('access.list', {}), { now, zone } = useNow(), [open, set] = useState<Open>(null), [ending, end] = useState<Way | null>(null), doing = useDoing(), key = session.keyState.value, who = me.value, which = useWhich(), came = useCame(), unwritten = useUnwritten(), [helping, help] = useState(false), lock = useUnlock(async (chat) => { await again(); if (chat === 'locked') set('chats'); else say('Your notes and messages are open here'); });
  useEffect(() => { void session.lookForKey().catch(() => {}); }, []);
  const [older, isOlder] = useState(false); useEffect(() => { let on = true; if (key === 'open') void session.isOlderKey().then((is) => { if (on) isOlder(is); }, () => {}); return () => { on = false; }; }, [key, who?.epoch]);
  const add = (replaces?: string) => void doing.run(async () => { const { opens } = await session.addPasskey(replaces); await again(); say(replaces ? 'Your passkey is replaced' : opens ? 'Your passkey is added' : 'Your passkey is added. It can sign you in, but it can’t open sealed notes by itself.'); }, replaces ?? 'add');
  const shut = () => set(null), rows = (ways: Way[]) => <Rows>{ways.map((w) => <Row key={w.id} wrap title={w.name} detail={`${which(w)}${w.detail && w.detail !== 'Passkey' ? `${w.detail}. ` : ''}${usedSaid(w, now, zone)}`} end={<>{kindOfWay(w) === 'old-passkey' && <Button disabled={!!doing.busy} label={`Replace ${w.name}`} onClick={() => add(w.id)}>Replace</Button>}<Button label={`Remove: ${w.name}`} onClick={() => end(w)}>Remove</Button></>} />)}</Rows>;
  // (someone who came back in with nothing that opens it can start with a new one, and may have to wait a day for that)
  const wait = askedHere(came, all.data?.held), soon = !!wait && Date.parse(wait.from) > now;
  return <Stack><EarlierKey quiet={helping} />{key === 'locked' && <Card title="Your sealed notes and messages are locked here" actions={<><Button kind={who?.has.earlier || helping ? undefined : 'go'} disabled={lock.busy} onClick={lock.open}>{lock.busy ? 'Opening' : 'Open them'}</Button>{came && !soon && <Button href="/welcome/back">{wait ? 'Start with a new key' : 'I can’t open them'}</Button>}</>}>{soon ? `You’ve asked to start with a new key. You can ${fromSaid(wait.from, zone, now)}, unless you find something that opens the one you had.` : wait ? 'You asked to start with a new key, and now you can.' : 'This device hasn’t opened your account key yet.'}</Card>}
    {key === 'none' && <Card title="Your account key isn’t made yet" actions={<Button kind={helping ? undefined : 'go'} disabled={lock.busy} onClick={lock.open}>{lock.busy ? 'Making it' : 'Make my key'}</Button>}>It locks your notes and messages, so that only your devices can read them. You need it before you can choose a way back in.</Card>}
    {unwritten && key === 'open' && <Card title={UNWRITTEN} actions={<><Button kind={who?.has.earlier || helping ? undefined : 'go'} onClick={() => set('recovery')}>Make another</Button><Button onClick={() => { void setUnwritten(); }}>I have it</Button></>}>It was shown on this device once, and can’t be shown again. If you don’t have it, make another to take its place.</Card>}
    <Trouble of={doing.error} />{lock.trouble}{lock.sheet}<NeedsConnection>Changing these needs a connection.</NeedsConnection><HelpAsked quiet={!!who?.has.earlier || key === 'locked' || key === 'none'} onHelping={help} />
    <LiveOnly of={all} what="Your keys">{({ access, held }) => { const of = (...k: string[]) => access.filter((w) => k.includes(kindOfWay(w))), recovery = of('recovery'), trusted = of('trusted'); return <><LettingIn of={held} />
      <div><Label end={<Button kind="plain" glyph="plus" disabled={!!doing.busy} onClick={() => add()}>Add one here</Button>}>Passkeys</Label>{of('passkey', 'old-passkey').length ? rows(of('passkey', 'old-passkey')) : <Text tone="mut" size={2}>You don’t have one yet.</Text>}</div>
      <div><Label end={<Button kind="plain" glyph={recovery.length ? 'repeat' : 'plus'} disabled={key !== 'open'} onClick={() => set('recovery')}>{recovery.length ? 'Make a new one' : 'Make one'}</Button>}>Recovery key</Label>{recovery.length ? rows(recovery) : <Text tone="mut" size={2}>A line of letters and numbers to keep on paper. You don’t have one yet.</Text>}</div>
      <div><Label end={trusted.length < MOST && <Button kind="plain" glyph="plus" disabled={key !== 'open'} onClick={() => set('trusted')}>Choose someone</Button>}>People you trust</Label>{trusted.length ? rows(trusted) : <Text tone="mut" size={2}>Someone who can let you back in after you’ve read them two words. You haven’t chosen anyone yet.</Text>}</div>
      {open === 'trusted' && <Sheet of="" title="Someone you trust" onClose={shut}><ChooseTrusted not={[]} onBack={shut} onDone={(name) => { shut(); say(`${name} can help you back in`); }} /></Sheet>}</>; }}</LiveOnly>
    {!!who?.epoch && <div><Label>{older && !who.has.renew ? 'A fresh key' : 'If someone else may have your key'}</Label><Rows><Row wrap title={older && !who.has.renew ? 'Make a fresh account key' : 'Replace your account key'} detail={who.has.renew ? 'Someone else may have had it. Replace it to be sure.' : older ? 'Yours is from before InFlite’s quantum-safe lock. A fresh one has it from the start.' : 'For a lost device, or a recovery key someone’s seen'} href="/settings/key" /></Rows></div>}
    {who && (who.has.oldKey || who.has.gen1) && who.has.password && key === 'open' && <div><Label>Old messages</Label><Rows><Row wrap title="Bring them from the older InFlite" detail="If they aren’t here already, your old password opens them." end={<Button onClick={() => set('chats')}>Bring</Button>} /></Rows></div>}
    {key === 'open' && <YourKey />}
    {open === 'recovery' && <Sheet of="" title="A recovery key" onClose={shut}><MakeRecovery onBack={shut} onDone={() => { shut(); say('Your recovery key is ready'); }} /></Sheet>}
    {open === 'chats' && <OldMessages onClose={shut} />}
    {ending && <Ender of={ending} onClose={() => end(null)} />}</Stack>;
}
/** What someone compares before choosing this person: worked out on this device, from the key itself. */
function YourKey() {
  const [words, set] = useState(''), epoch = me.value?.epoch; useEffect(() => { let on = true; void session.myWords().then((w) => { if (on) set(w); }, () => {}); return () => { on = false; }; }, [epoch]);
  return words ? <div><Label>Your key</Label><Stack gap={3}><Text size={2} tone="mut">When someone chooses you to help them back in, they see six words. They should be these.</Text><Loud label="Six words for your key">{words}</Loud></Stack></div> : null;
}
