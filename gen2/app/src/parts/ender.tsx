// Ending one thing that can get in: what it is, what it may do, and what ending it means, before it's done.
import { useEffect, useRef, useState } from 'preact/hooks';
import { Button, Facts, Label, Row, Rows, Sheet, Stack, Text, say } from '@inflite/ui';
import { call, confirmThen, load, me, refresh, useRoute } from '../data.ts';
import { appNotes, scopeWords } from '@inflite/client/scopes.ts';
import { latelySaid, movedSaid } from './coming-back.ts';
import { Trouble, useDoing } from './doing.tsx';
import { go as open } from '../router.ts';
import { ENDS, kindOfWay, lostBy, usedSaid, type Way } from './getting-in.ts';
import type { Lost } from './half.ts';
import { useNow } from './now.ts';
import { actSaid, named, takeOff, usersOf, type Going, type Users } from './passkey-off.ts';
import { TickRow } from './pick.tsx';
import { ago, dateName, dayAt } from './words.ts';

export function Ender({ of: w, older, onClose, onEnded = onClose }: { of: Way; /** they come and go from the older InFlite too */ older?: boolean; onClose: () => void; /** it's gone, for a page that was about it */ onEnded?: () => void }) {
  const kind = kindOfWay(w), { act, means } = ENDS[kind], doing = useDoing(), { now, zone, today } = useNow(), session = () => load(() => import('../session.ts')), [left, setLeft] = useState<Lost | null>(null), did = latelySaid(w.lately), moved = movedSaid(w, location.host);
  const pass = kind === 'passkey' || kind === 'old-passkey', all = useRoute('access.list', pass ? {} : null).data?.access ?? [], [going, go] = useState<Going>({ used: true, rest: false }), users = usersOf(all, w.id), wrong = useRef<HTMLDivElement>(null);
  // (it's under a list that may be long)
  useEffect(() => { if (doing.error) wrong.current?.scrollIntoView({ block: 'nearest' }); }, [doing.error]);
  const end = async () => {
    let gone = '';
    // (this device is signed out as it would be from Settings, so that nothing's left on it)
    const r = await doing.run(async () => { if (w.here && kind === 'device') { setLeft(await (await session()).leave(!!left)); return; } if (pass) { const out = await takeOff(w.id, going, all, { remove: () => confirmThen(() => call('access.end', { params: { id: w.id } })), end: (id) => call('access.end', { params: { id } }), list: async () => (await call('access.list')).access }); gone = `The passkey is removed${out.length ? `, and ${named(out)} ${out.length === 1 ? 'is' : 'are'} signed out` : ''}`; } else await confirmThen(() => w.off ? call('access.older', { body: { open: true } }) : call('access.end', { params: { id: w.id } })); void refresh((n, s) => n === 'access.list' || n === 'me.get' || n === 'recover.asks' || s === 'live'); });
    if (r.ok && me.peek() && !(w.here && kind === 'device')) { onEnded(); say(gone || (kind === 'device' ? `${w.name} is signed out` : kind === 'trusted' ? `${w.name} can’t help you back in any more` : kind === 'older' ? w.off ? 'It’s open again' : 'It’s shut' : `${w.name} is ended`)); }
  };
  return <Sheet of="" title={w.name} onClose={onClose} footer={<><Button onClick={onClose}>Keep it</Button><Button kind="bad" disabled={!!doing.busy} onClick={() => { void end(); }}>{w.here && kind === 'device' ? doing.busy ? 'Signing out' : left ? 'Sign out anyway' : 'Sign out here' : w.off ? 'Open it again' : pass ? actSaid(act, users, going) : act}</Button></>}>
    <Facts items={[...(w.detail && w.detail !== 'Passkey' ? [['What it is', w.detail] as [string, string]] : []), ...(w.scopes ? [['It may', <Text key="s" size={2}>{w.scopes.map((s) => w.kind === 'app' && s === 'notes:read' ? appNotes : scopeWords[s]).join('. ')}.</Text>] as [string, preact.ComponentChildren]] : []), ['Added', dateName(dayAt(zone, w.created), today)], ...(w.used ? [['Last used', w.here ? 'Now' : ago(w.used, now, zone)] as [string, string]] : []), ...(did ? [['Lately', <Text key="l" size={2}>{did}.</Text>] as [string, preact.ComponentChildren]] : [])]} />{moved && <Text size={2}>{moved}</Text>}
    <Text tone="mut">{left ? lostBy(left) : w.here && kind === 'device' ? 'You’re using this one. What it keeps of yours is wiped.' : w.off ? 'Anyone who can sign in to the older InFlite as you could get in here again.' : means(w.name, older)}</Text>{w.kind === 'app' && w.reach && <Stack gap={2}><Text>What it’s done goes too, so you couldn’t undo it from here any more.</Text><Button kind="plain" onClick={() => { onClose(); open(`/settings/access/${encodeURIComponent(w.id)}`); }}>See what it’s done first</Button></Stack>}{pass && all.length > 0 && <SignedIn of={users} going={going} onChange={go} />}{kind === 'connection' && <Text size={2} tone="mut">To pause it, or keep what it brought, open it in Connections.</Text>}<div ref={wrong}><Trouble of={doing.error} /></div></Sheet>;
}
/** Who's signed in with a passkey that's to go. This device is never signed out by it, and that's said. */
function SignedIn({ of: { used, rest, here }, going, onChange }: { of: Users; going: Going; onChange: (g: Going) => void }) {
  const { now, zone } = useNow(); if (!used.length && !rest.length) return here ? <Text tone="mut">This device stays signed in.</Text> : null;
  return <><div><Label>{used.length ? 'Signed in with it' : 'Signed in on other devices'}</Label><Stack gap={3}>{used.length > 0 && <Rows>{used.map((w) => <Row key={w.id} wrap title={w.name} detail={[w.detail, usedSaid(w, now, zone)].filter(Boolean).join('. ')} />)}</Rows>}
    <Text size={2} tone="mut">{`${used.length ? `${used.length === 1 ? 'It stays' : 'They stay'} signed in unless you sign ${used.length === 1 ? 'it' : 'them'} out too. Signed out, a device wipes what it keeps of yours the next time it’s opened.` : 'InFlite doesn’t know of another device that uses it. Any that are signed in stay signed in.'}${here ? ' This device uses it as well, and stays signed in.' : ''}`}</Text>
    <Rows>{used.length > 0 && <TickRow label={`Sign out ${named(used)}`} on={going.used} onChange={(used) => onChange({ ...going, used })} />}
      {rest.length > 0 && <TickRow label={`Sign out ${used.length ? named(rest) + ' as well' : named(rest)}`} detail={`${rest.length === 1 ? 'It' : 'They'} got in another way, such as with a phone, or ${rest.length === 1 ? 'has' : 'have'} used another passkey since`} on={going.rest} onChange={(rest) => onChange({ ...going, rest })} />}</Rows></Stack></div></>;
}
