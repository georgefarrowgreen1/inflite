// Your own photo: choosing one, cutting it to a round, and taking it away.
import { useEffect, useRef, useState } from 'preact/hooks';
import { Avatar, Button, Crop, FileButton, Grow, Line, Sheet, Stack, Text, say } from '@inflite/ui';
import { CallFailed, call, me, online, refresh, useRoute } from '../data.ts';
import { cut, type Kept } from './crop.ts';
import { Trouble, useDoing } from './doing.tsx';
import { faceOf } from './faces.ts';
import { useInHand } from './in-hand.ts';
import { NeedsConnection } from './state.tsx';

const PICTURES = 'image/*';
/** The new one is on this device before it's shown, so that there's no moment with nothing in the round. */
const fetched = async (src: string | undefined) => { if (!src) return; const i = new Image(); i.src = src; await Promise.race([i.decode().catch(() => {}), new Promise((ok) => { setTimeout(ok, 3000); })]); };
const again = () => refresh((n) => n === 'photo.list');

export function YourPhoto() {
  const who = me.value, [from, choose] = useState<File | null>(null), [leaving, leave] = useState(false), first = useRef<HTMLDivElement>(null), went = useRef(false), away = !online.value;
  const moves = useRoute('moves.list', who?.has.gen1 && who.role !== 'guest' ? {} : null, { fresh: 60e3 }), both = !!moves.data?.moves.some((m) => m.id === 'photo' && m.state === 'moved');
  // (both buttons that were pressed have gone with the photo)
  useEffect(() => { if (leaving || !went.current) return; went.current = false; first.current?.querySelector('button')?.focus(); }, [leaving]); if (!who) return null; const src = faceOf(who.account);
  return <><Line gap={4}><Avatar id={who.account} name={who.name} src={src} hue="navy" size="large" /><Grow><Stack gap={2}>
    <div ref={first}><Line gap={2}><FileButton glyph="image" accept={PICTURES} disabled={away} onPick={(f) => choose(f[0]!)}>{src ? 'Change your photo' : 'Add a photo'}</FileButton>{src && <Button disabled={away} onClick={() => leave(true)}>Take it away</Button>}</Line></div>
    <Text size={2} tone="mut">{`People you share a space with see it.${both ? ' So do your friends in the older Chat.' : ''}`}</Text><NeedsConnection>Changing your photo needs a connection.</NeedsConnection></Stack></Grow></Line>
    {/* (one that was closed while it was being saved ends later, and the one that's open by then isn't it) */}{from && <Choosing from={from} onOther={choose} onClose={() => choose((now) => now === from ? null : now)} />}
    {leaving && <Leaving both={both} onClose={() => leave(false)} onGone={() => { went.current = true; leave(false); }} />}</>;
}

/** `both`: their friends in the older Chat see it too. */
export function Leaving({ both, onClose, onGone }: { both: boolean; onClose: () => void; onGone: () => void }) {
  const doing = useDoing(), gone = async () => { if (!(await doing.run(async () => { await call('photo.remove'); await again(); })).ok) return; onGone(); say('Your photo is taken away'); };
  return <Sheet of="" title="Take your photo away?" onClose={onClose} footer={<><Button onClick={onClose}>Keep it</Button><Button kind="bad" disabled={!!doing.busy || !online.value} onClick={() => { void gone(); }}>Take it away</Button></>}>
    <Text>{`The first letter of your name takes its place, for everyone who sees it${both ? ', in the older Chat too' : ''}. It isn’t kept, so to have it back you’d choose the picture again.`}</Text><Trouble of={doing.error} /></Sheet>;
}

/** The part of a picture that goes beside your name. It's cut here, and only that goes to InFlite. */
export function Choosing({ from, onOther, onClose }: { from: File; onOther: (f: File) => void; onClose: () => void }) {
  const [src, show] = useState(''), [kept, keep] = useState<Kept | null>(null), doing = useDoing(), busy = !!doing.busy; useInHand(true);
  useEffect(() => { const url = URL.createObjectURL(from); keep(null); doing.clear(); show(url); return () => URL.revokeObjectURL(url); }, [from]);
  const save = async () => {
    const r = await doing.run(async () => {
      const body = await cut(from, kept!); if (!body) throw new CallFailed('cannot', 'That picture couldn’t be read here. Try a JPEG or a PNG.');
      await call('photo.put', { body }); await again(); await fetched(faceOf(me.peek()?.account));
    }); if (r.ok) { onClose(); say('Your photo’s changed'); }
  };
  return <Sheet of="" title="Your photo" onClose={onClose} footer={<><FileButton glyph={null} accept={PICTURES} disabled={busy} onPick={(f) => onOther(f[0]!)}>Choose another</FileButton><Button kind="go" disabled={!kept || busy || !online.value} onClick={() => { void save(); }}>{busy ? 'Saving' : 'Save'}</Button></>}>
    {src && <Crop src={src} label="Your photo" onChange={keep} />}<Trouble of={doing.error} /><NeedsConnection>Changing your photo needs a connection.</NeedsConnection></Sheet>;
}
