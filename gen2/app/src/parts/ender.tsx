// Ending one thing that can get in: what it is, what it may do, and what ending it means, before it's done.
import { Button, Facts, Sheet, Text, say } from '@inflite/ui';
import { call, confirmThen, me, refresh, scopeWords } from '../data.ts';
import { Trouble, useDoing } from './doing.tsx';
import { ENDS, kindOfWay, type Way } from './getting-in.ts';
import { useNow } from './now.ts';
import { ago, dateName, dayAt } from './words.ts';

export function Ender({ of: w, onClose }: { of: Way; onClose: () => void }) {
  const kind = kindOfWay(w), { act, means } = ENDS[kind], doing = useDoing(), { now, zone, today } = useNow(), session = () => import('../session.ts');
  const end = async () => {
    // (this device is signed out as it would be from Settings, so that nothing's left on it)
    const r = await doing.run(async () => { if (w.here && kind === 'device') { await (await session()).signOut(true); return; } await confirmThen(() => call('access.end', { params: { id: w.id } })); void refresh((n, s) => n === 'access.list' || n === 'me.get' || n === 'recover.asks' || s === 'live'); });
    if (r.ok && me.peek()) { onClose(); say(kind === 'device' ? `${w.name} is signed out` : kind === 'trusted' ? `${w.name} can’t help you back in any more` : `${w.name} is ended`); }
  };
  return <Sheet title={w.name} onClose={onClose} footer={<><Button onClick={onClose}>Keep it</Button><Button kind="bad" disabled={!!doing.busy} onClick={() => { void end(); }}>{w.here && kind === 'device' ? 'Sign out here' : act}</Button></>}>
    <Facts items={[...(w.detail && w.detail !== 'Passkey' ? [['What it is', w.detail] as [string, string]] : []), ...(w.scopes ? [['It may', <Text key="s" size={2}>{w.scopes.map((s) => scopeWords[s]).join('. ')}.</Text>] as [string, preact.ComponentChildren]] : []), ['Added', dateName(dayAt(zone, w.created), today)], ...(w.used ? [['Last used', w.here ? 'Now' : ago(w.used, now, zone)] as [string, string]] : [])]} />
    <Text tone="mut">{w.here && kind === 'device' ? 'You’re using this one. What it keeps of yours is wiped.' : means(w.name)}</Text>{kind === 'connection' && <Text size={2} tone="mut">To pause it, or keep what it brought, open it in Connections.</Text>}<Trouble of={doing.error} /></Sheet>;
}
