// Ending one thing that can get in: what it is, what it may do, and what ending it means, before it's done.
import { useState } from 'preact/hooks';
import { Button, Facts, Sheet, Text, say } from '@inflite/ui';
import { call, confirmThen, load, me, refresh } from '../data.ts';
import { scopeWords } from '@inflite/client/scopes.ts';
import { latelySaid, movedSaid } from './coming-back.ts';
import { Trouble, useDoing } from './doing.tsx';
import { ENDS, kindOfWay, lostBy, type Way } from './getting-in.ts';
import type { Lost } from './half.ts';
import { useNow } from './now.ts';
import { ago, dateName, dayAt } from './words.ts';

export function Ender({ of: w, older, onClose }: { of: Way; /** they come and go from the older InFlite too */ older?: boolean; onClose: () => void }) {
  const kind = kindOfWay(w), { act, means } = ENDS[kind], doing = useDoing(), { now, zone, today } = useNow(), session = () => load(() => import('../session.ts')), [left, setLeft] = useState<Lost | null>(null), did = latelySaid(w.lately), moved = movedSaid(w, location.host);
  const end = async () => {
    // (this device is signed out as it would be from Settings, so that nothing's left on it)
    const r = await doing.run(async () => { if (w.here && kind === 'device') { setLeft(await (await session()).leave(!!left)); return; } await confirmThen(() => w.off ? call('access.older', { body: { open: true } }) : call('access.end', { params: { id: w.id } })); void refresh((n, s) => n === 'access.list' || n === 'me.get' || n === 'recover.asks' || s === 'live'); });
    if (r.ok && me.peek() && !(w.here && kind === 'device')) { onClose(); say(kind === 'device' ? `${w.name} is signed out` : kind === 'trusted' ? `${w.name} can’t help you back in any more` : kind === 'older' ? w.off ? 'It’s open again' : 'It’s shut' : `${w.name} is ended`); }
  };
  return <Sheet title={w.name} onClose={onClose} footer={<><Button onClick={onClose}>Keep it</Button><Button kind="bad" disabled={!!doing.busy} onClick={() => { void end(); }}>{w.here && kind === 'device' ? doing.busy ? 'Signing out' : left ? 'Sign out anyway' : 'Sign out here' : w.off ? 'Open it again' : act}</Button></>}>
    <Facts items={[...(w.detail && w.detail !== 'Passkey' ? [['What it is', w.detail] as [string, string]] : []), ...(w.scopes ? [['It may', <Text key="s" size={2}>{w.scopes.map((s) => scopeWords[s]).join('. ')}.</Text>] as [string, preact.ComponentChildren]] : []), ['Added', dateName(dayAt(zone, w.created), today)], ...(w.used ? [['Last used', w.here ? 'Now' : ago(w.used, now, zone)] as [string, string]] : []), ...(did ? [['Lately', <Text key="l" size={2}>{did}.</Text>] as [string, preact.ComponentChildren]] : [])]} />{moved && <Text size={2}>{moved}</Text>}
    <Text tone="mut">{left ? lostBy(left) : w.here && kind === 'device' ? 'You’re using this one. What it keeps of yours is wiped.' : w.off ? 'Anyone who can sign in to the older InFlite as you could get in here again.' : means(w.name, older)}</Text>{kind === 'connection' && <Text size={2} tone="mut">To pause it, or keep what it brought, open it in Connections.</Text>}<Trouble of={doing.error} /></Sheet>;
}
