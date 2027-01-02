// You, for the app to draw: what the web's own page changes (../screens/settings/you.tsx), each on a sheet of its own.
import { useState } from 'preact/hooks';
import { Button, Field, Row, Rows, Sheet, Text, say as pass } from '@inflite/ui';
import { home } from '../chat/home.ts';
import { failed, me, useRoute } from '../data.ts';
import { Trouble, useDoing } from '../parts/doing.tsx';
import { Change, emailSaid, sentBefore } from '../parts/email.tsx';
import { faceOf } from '../parts/faces.ts';
import { useNow } from '../parts/now.ts';
import { Choosing, Leaving, YourPhoto } from '../parts/photo.tsx';
import { PlacePick } from '../parts/pick.tsx';
import { NeedsConnection } from '../parts/state.tsx';
import { changeYou } from '../parts/you.tsx';
import { zoneName, zones } from '../screens/settings/you.tsx';
import type { MakerProps } from './made.ts';
import { settledAs, useOver } from './settled.tsx';
import { chooseHere, picOf, sheet, usePaper } from './wires.tsx';
import { youPaper } from './you-paper.ts';

type Kids = { shut: () => void };
function Name({ shut }: Kids) {
  const was = me.value?.name ?? '', [name, set] = useState(was), doing = useDoing(), to = name.trim(), ready = !!to && to !== was, save = async () => { if (ready && (await doing.run(() => changeYou({ name: to }))).ok) { shut(); pass('Your name is changed'); } };
  return <Sheet of="" title="Your name" onClose={shut} footer={<Button kind="go" disabled={!ready || !!doing.busy} onClick={() => { void save(); }}>{doing.busy ? 'Saving' : 'Save'}</Button>}><Field label="Your name" value={name} onInput={set} autoFocus autoComplete="name" maxLength={80} hint="What people you share with see." error={doing.error?.field === 'name' ? doing.error.message : undefined} onEnter={() => { void save(); }} /><Trouble of={doing.error} but={['name']} /><NeedsConnection /></Sheet>;
}
function Home({ shut }: Kids) {
  const who = me.value!, doing = useDoing(), was = who.home, put = (to: typeof was, said: string, undo?: () => void) => void doing.run(() => changeYou({ home: to ?? null })).then((r) => { if (r.ok) { shut(); pass(said, ...(undo ? [undo] as const : [])); } });
  const forget = () => put(null, 'Home is forgotten', () => { changeYou({ home: was! }).then(() => pass(`Home is ${was!.label}`), (e) => pass(failed(e).message)); });
  return <Sheet of="" title="Home" onClose={shut} footer={was && <Button disabled={!!doing.busy} onClick={forget}>Forget it</Button>}><Text size={2} tone="mut">{was ? `It’s ${was.label} now. Only you can see it.` : 'For the weather in your day, and when to set off. Only you can see it.'}</Text><PlacePick label={was ? 'Somewhere else' : 'Find it'} onPick={(p) => put({ label: p.label, lat: p.lat, lon: p.lon }, `Home is ${p.label}`)} /><Trouble of={doing.error} /></Sheet>;
}
function Zone({ shut }: Kids) {
  const was = me.value!.zone, [q, set] = useState(''), doing = useDoing(), all = zones(), words = q.trim().toLowerCase(), found = (words ? all.filter((z) => zoneName(z).toLowerCase().includes(words)) : [was]).slice(0, 8), put = (zone: string) => void doing.run(() => changeYou({ zone })).then((r) => { if (r.ok) { shut(); pass('Your time zone is changed'); } });
  return <Sheet of="" title="Time zone" onClose={shut}><Field label="Find a place" type="search" value={q} onInput={set} autoFocus placeholder="London" /><Rows>{found.map((z) => <Row key={z} title={zoneName(z)} detail={z === was ? 'Yours now' : undefined} {...(z === was ? {} : { onOpen: () => put(z) })} />)}</Rows>{!!words && !found.length && <Text size={2} tone="mut">There’s no time zone called that. Try a big city near you.</Text>}<Trouble of={doing.error} /><NeedsConnection /></Sheet>;
}
function Photo({ from, shut }: Kids & { from: File }) { const [now, other] = useState(from); return <Choosing from={now} onOther={other} onClose={shut} />; }
function Page({ at, say }: MakerProps) {
  const who = me.value!, { now, today } = useNow(), src = faceOf(who.account), pic = picOf(src), moves = useRoute('moves.list', who.has.gen1 && who.role !== 'guest' ? {} : null, { fresh: 60e3 }).data?.moves, both = !!moves?.some((m) => m.id === 'photo' && m.state === 'moved');
  usePaper(say, youPaper({ ...useOver(at), account: who.account, name: who.name, email: emailSaid(who), home: who.home?.label ?? null, zone: who.zone, zoneName: zoneName(who.zone), created: who.created, role: who.role, ...(pic ? { pic } : {}), chats: home.value === 'here' || both, now, today }), {
    photo: () => { if (!chooseHere((f) => { if (f[0]) sheet((shut) => <Photo from={f[0]!} shut={shut} />); })) sheet((shut) => <Sheet of="" title="Your photo" onClose={shut}><YourPhoto /></Sheet>); },
    unphoto: () => sheet((shut) => <Leaving both={both} onClose={shut} onGone={shut} />), name: () => sheet((shut) => <Name shut={shut} />), home: () => sheet((shut) => <Home shut={shut} />), zone: () => sheet((shut) => <Zone shut={shut} />),
    email: async () => { const sent = await sentBefore(); sheet((shut) => <Change from={sent} onClose={shut} />); } });
  return null;
}
export default settledAs(Page);
