// Replacing the account key: what it does and can't undo, the new recovery key, and then the notes being sealed again.
import { useEffect, useState } from 'preact/hooks';
import { Button, Card, Label, Row, Rows, Stack, Text, say } from '@inflite/ui';
import { items, me, online, refresh, useRoute } from '../../data.ts';
import { useUnlock } from '../../parts/locked.tsx';
import { Trouble, useDoing } from '../../parts/doing.tsx';
import { kindOfWay } from '../../parts/getting-in.ts';
import { TickRow } from '../../parts/pick.tsx';
import { NeedsConnection } from '../../parts/state.tsx';
import { WriteDown } from '../../parts/ways-back.tsx';
import { count, listOf } from '../../parts/words.ts';
import { opened } from '../../parts/sealed.ts';
import * as session from '../../session.ts';

/** Where it's got to, and making one. Nothing has changed until what's made is saved. The iPhone app's own page does it too (../../native/key-page.tsx). */
export function useNewKey() {
  const key = session.keyState.value, who = me.value, [made, set] = useState<Awaited<ReturnType<typeof session.newKey>> | null>(null), [others, may] = useState(!!who?.has.renew), [was, done] = useState<string[] | null>(null), doing = useDoing(), lock = useUnlock(() => say('It’s open here')), { data } = useRoute('access.list', {}, { keep: false });
  useEffect(() => { void session.lookForKey().then((k) => { if (k === 'open') void session.renewAll(); }).catch(() => {}); }, []);
  const trusted = data?.access.filter((w) => kindOfWay(w) === 'trusted').map((w) => w.name) ?? [];
  const make = () => void doing.run(async () => { await session.openKey(); set(await session.newKey(others)); });
  return { key, who, made, others, may, was, doing, lock, make, leave: () => set(null), saved: () => { done(trusted); set(null); } };
}
/** The new recovery key, shown once, and the button that puts it in the old one's place. */
export function Made({ of: made, onSaved, onLeave }: { of: Awaited<ReturnType<typeof session.newKey>>; onSaved: () => void; onLeave: () => void }) {
  const doing = useDoing(), save = () => void doing.run(async () => { await made.save(); onSaved(); void refresh((n) => n === 'access.list' || n === 'me.get' || n === 'keys.get'); });
  return <Stack><Text>This is your new recovery key. The one you have stops working when you press the button, and nothing has changed until then.</Text><WriteDown code={made.code} busy={!!doing.busy} done={doing.busy ? 'Replacing your key' : 'Replace my key'} onDone={save} /><Trouble of={doing.error} /><Button wide disabled={!!doing.busy} onClick={onLeave}>Leave it as it is</Button></Stack>;
}
export function NewKey() {
  const { key, made, others, may, was, doing, lock, make, leave, saved } = useNewKey();
  if (was) return <Stack><Text live strong>Your account key is replaced.</Text><Sealing done />
    <div><Label>What to do next</Label><Stack gap={3}><Text>{was.length ? `${listOf(was)} can’t help you back in with your new key. Choose them again.` : 'Choose someone you trust, so that you have another way back in.'}</Text><Button kind="go" wide href="/settings/recovery">{was.length ? 'Choose them again' : 'Ways back in'}</Button></Stack></div>
    <Text tone="mut">Your other devices ask for your passkey before they open anything sealed. If a passkey was made only for one of them, use your new recovery key there, once.</Text></Stack>;
  if (made) return <Made of={made} onSaved={saved} onLeave={leave} />;
  if (key === 'none') return <Text>You don’t have an account key yet, so there’s nothing to replace. You make it in Ways back in.</Text>;
  return <Stack><Sealing />
    <div><Label>What it does</Label><Stack gap={3}><Text>Everything sealed from now on takes the new key, and the notes you have are sealed again with it. Your messages stay as they are.</Text><Text>Every way back in stops and is made new: this passkey, and a new recovery key you’ll be shown. You choose the people you trust again. Your other devices stay signed in, and ask for your passkey once.</Text></Stack></div>
    <div><Label>What it can’t undo</Label><Stack gap={3}><Text>Anything they’ve already copied stays open to them. That goes for old messages too: the key for those doesn’t change.</Text><Text>If someone may still be signed in as you, end that first, in What can get in, with “This wasn’t me”.</Text></Stack></div>
    <Rows><TickRow label="Someone else may have had my key" detail="Anyone who chose you to help them back in is told, so that they can replace theirs" on={others} onChange={may} /></Rows>
    <NeedsConnection>Replacing your key needs a connection.</NeedsConnection><Trouble of={doing.error} />{lock.trouble}{lock.sheet}
    {key === 'locked' ? <Card title="Your key isn’t open on this device" actions={<Button kind="go" disabled={lock.busy} onClick={lock.open}>{lock.busy ? 'Opening' : 'Open it'}</Button>}>Only a device that has it open can replace it.</Card> : <Button kind="go" wide disabled={!!doing.busy || !online.value} onClick={make}>{doing.busy ? 'Getting ready' : 'Go on'}</Button>}</Stack>;
}
/** How the notes are getting on, and any that were changed with the old key since. It goes on wherever the key's open, so nobody has to wait here. */
function Sealing({ done }: { done?: boolean }) {
  const r = session.renewing.value, late = session.late.value, words = opened.value;
  return <>{r ? <Stack gap={3}><Text live>{r.stopped ? `${count(r.left, 'note')} still to seal again. It goes on when there’s a connection.` : `Sealing your notes again. ${count(r.left, 'note')} to go. You can leave this page.`}</Text>{r.stopped && <Button onClick={() => { void session.renewAll(); }}>Go on now</Button>}</Stack> : done && <Text tone="mut">Your sealed notes take the new key.</Text>}
    {late.length > 0 && <Card title="Changed with your old key" actions={<Button onClick={() => { void session.seenLate(); }}>I’ve looked</Button>}><Stack gap={3}><Text size={2}>{`${late.length === 1 ? 'This note was' : 'These notes were'} changed with the key you replaced, after the rest had been sealed again. It may have been a device of yours that was away. Look at ${late.length === 1 ? 'it' : 'them'} to be sure.`}</Text><Rows>{late.map((id) => <Row key={id} title={words.get(id)?.title || items.now(id)?.title || 'Sealed note'} href={`/note/${id}`} />)}</Rows></Stack></Card>}</>;
}
