// Keeping files in someone's own Google Drive: the two places side by side, signing in to it and coming back, moving what's
// here, and letting it go. What's said, and where it stands, is ../../parts/drive.ts's.
import { useEffect, useState } from 'preact/hooks';
import { Banner, Button, Card, Label, Line, Meter, Row, Rows, Sheet, Stack, Text, Thing, Well, Wells, say } from '@inflite/ui';
import type { AnswerOf } from '@inflite/contract';
import { call, confirmThen, load, online, refresh } from '../../data.ts';
import { DRIVE, backSaid, folderAt, moveSaid, staysSaid, whyNot, type Drive as Its, type Stands } from '../../parts/drive.ts';
import { Trouble, useDoing } from '../../parts/doing.tsx';
import { inApp } from '../../parts/in-app.ts';
import { NeedsConnection } from '../../parts/state.tsx';
import { count, sizeName } from '../../parts/words.ts';

type Room = AnswerOf<'files.room'>;
export const again = () => refresh((n) => n === 'files.room' || n === 'connections.list' || n === 'drive.look');
/** Both of them. Where there's nothing to offer it's only InFlite's, by itself. */
export function Places({ r, is }: { r: Room; is: Stands }) {
  const d = r.drive, here = { used: sizeName(r.used), of: `of ${sizeName(r.limit)}`, share: r.limit > 0 ? r.used / r.limit : 0 }, on = is === 'on' || is === 'out' || is === 'down' || is === 'paused';
  if (is === 'none' || is === 'keys') return <Well name="InFlite" {...here} on wide />;
  return <Wells><Well name="InFlite" {...here} on={!on} />{!d || is === 'off' || is === 'left' ? <Well name="Google Drive" warm off used={d?.count ? sizeName(d.size) : undefined} of={d?.count ? `${count(d.count, 'file')} there` : 'Not connected'} share={0} />
    : d.used === undefined ? <Well name="Google Drive" warm on={on} used={sizeName(d.size)} of="of your files" share={d.count ? .12 : 0} />
      : <Well name="Google Drive" warm on={on} used={sizeName(d.used)} of={d.limit === undefined ? 'used' : `of ${sizeName(d.limit)}`} share={d.limit ? d.used / d.limit : .3} />}</Wells>;
}

/** Off to Google, and no further than its button until they're there. `gone`: this page is on its way out. */
export function useGoogle() {
  const doing = useDoing(), [gone, go] = useState(false);
  // (Back from Google shows this page just as it was left, with its button still saying it's opening)
  useEffect(() => { const back = (e: PageTransitionEvent) => { if (e.persisted) { go(false); void again(); } }; addEventListener('pageshow', back); return () => removeEventListener('pageshow', back); }, []);
  // (and if Google's page never comes, the button does)
  useEffect(() => { if (!gone) return; const t = setTimeout(() => go(false), 20e3); return () => clearTimeout(t); }, [gone]);
  const start = async () => {
    const r = await doing.run(async () => {
      const { url } = await confirmThen(() => call('connections.start', { params: { id: DRIVE }, body: {} }));
      if (url && inApp()) await (await load(() => import('../../native.ts'))).signInTo(url, DRIVE); return url;
    }); if (!r.ok) return;
    if (r.got && !inApp()) { go(true); location.assign(r.got); } else void again();
  };
  return { start, busy: gone || !!doing.busy, error: doing.error, clear: doing.clear };
}
const Off = ({ of, children }: { of: ReturnType<typeof useGoogle>; children: string }) => <Button kind="sun" wide disabled={of.busy || !online.value} onClick={() => { void of.start(); }}>{of.busy ? 'Opening Google' : children}</Button>;

/** What it means, before Google's own page. `why`: it was tried, and this is what came of it. */
export function Ask({ why, onClose }: { why?: string; onClose: () => void }) {
  const google = useGoogle();
  return <Sheet of="" title="Keep files in Google Drive" onClose={onClose} footer={<Off of={google}>{why ? 'Try again' : 'Continue to Google'}</Off>}><div data-shape="d"><Stack gap={3}>
    {why && !google.busy && !google.error && <Banner tone="bad">{why}</Banner>}<Trouble of={google.error} />
    <Rows><Thing wrap glyph="folder" title="In a folder called InFlite" detail="It’s made in your Drive, and it’s yours" /><Thing wrap glyph="lock" title="InFlite can’t see the rest" detail="Only what it puts there" /><Thing wrap glyph="people" title="Sharing still works" detail="People in your spaces open them as now" /></Rows>
    <Text size={2} tone="mut">You sign in on Google’s own page. InFlite never sees your password.</Text><NeedsConnection>You need to be online to connect it.</NeedsConnection></Stack></div></Sheet>;
}
/** They're back, and it's theirs. */
function Yes({ r, d, onClose }: { r: Room; d: Its; onClose: () => void }) {
  const doing = useDoing(), some = d.here.count > 0, { ask, tight, go } = moveSaid(r, d);
  const move = async () => { if ((await doing.run(() => call('drive.set', { body: { do: 'all' } }))).ok) { onClose(); await again(); } };
  return <Sheet of="" title="Your Drive’s connected" onClose={onClose} footer={some ? <Button kind="sun" wide disabled={!!doing.busy || !online.value} onClick={() => { void move(); }}>{go}</Button> : <Button kind="sun" wide onClick={onClose}>Done</Button>}><div data-shape="d"><Stack gap={3}>
    <Well wide warm on name={d.who} used={d.used !== undefined && d.limit !== undefined ? sizeName(Math.max(0, d.limit - d.used)) : undefined} of={d.used !== undefined && d.limit !== undefined ? 'free' : 'Ready for your files'} share={d.used !== undefined && d.limit ? d.used / d.limit : .3} />
    <Text>New files go to your Drive from now on.</Text>{some && <><Text>{ask}</Text>{tight && <Text size={2} tone="mut">{tight}</Text>}<Trouble of={doing.error} /><NeedsConnection /><Button wide disabled={!!doing.busy} onClick={onClose}>{d.here.count === 1 ? 'Leave it here' : 'Leave them here'}</Button></>}</Stack></div></Sheet>;
}
export function End({ r, d, is, onClose }: { r: Room; d: Its; is: Stands; onClose: () => void }) {
  const doing = useDoing(), off = !!doing.busy || !online.value, { fits, say: room } = backSaid(r, d);
  const back = async () => { if ((await doing.run(() => call('drive.set', { body: { do: 'back' } }), 'back')).ok) { onClose(); await again(); } };
  const end = async () => { if ((await doing.run(() => confirmThen(() => call('connections.end', { params: { id: DRIVE }, query: { keep: '1' } as never })), 'end')).ok) { onClose(); say('Google Drive is disconnected'); await again(); } };
  return <Sheet of="" title="Disconnect Google Drive?" onClose={onClose} footer={<Button onClick={onClose}>Stay connected</Button>}><div data-shape="d"><Stack gap={3}><Text>Nothing in your Drive is deleted.</Text>
    {!d.count ? <Button kind="bad" wide disabled={off} onClick={() => { void end(); }}>Disconnect</Button> : <>
      {is !== 'out' && <><Button wide disabled={off || !fits} onClick={() => { void back(); }}>Bring them back here first</Button><Text size={2} tone="mut">{room}</Text></>}
      <Button kind="bad" wide disabled={off} onClick={() => { void end(); }}>{doing.busy === 'end' ? 'Disconnecting' : 'Leave them in Drive'}</Button><Text size={2} tone="mut">They stop opening in InFlite until you connect it again.</Text></>}
    <Trouble of={doing.error} /><NeedsConnection /></Stack></div></Sheet>;
}

/** Everything under the two of them. `came`: what's come of signing in, once. */
export function Drive({ r, is, came, onSeen }: { r: Room; is: Stands; came: Record<string, string> | null; onSeen: () => void }) {
  const d = r.drive, [open, set] = useState<'' | 'ask' | 'end' | 'move'>(''), doing = useDoing(), google = useGoogle(), shut = () => { set(''); onSeen(); }, moving = d?.moving, off = !!doing.busy || !online.value;
  const why = came?.not ? whyNot(came.why, d) : null, yes = !!came?.on && !!d && d.state === 'on';
  // (they said no at Google, which is theirs to say: nothing opens over it)
  useEffect(() => { if (came?.not && !why) { say('Google Drive wasn’t connected'); onSeen(); } }, [came]);
  // (it's told of each as it goes. This is for when a word of it's lost)
  useEffect(() => { if (!moving) return; const t = setInterval(() => { void refresh((n) => n === 'files.room'); }, 10e3); return () => clearInterval(t); }, [!!moving]);
  const stop = async () => { if ((await doing.run(() => call('drive.set', { body: { do: 'stop' } }))).ok) await again(); };
  const sheets = <>{(open === 'ask' || why) && <Ask why={why ?? undefined} onClose={shut} />}{yes && !why && <Yes r={r} d={d} onClose={shut} />}{open === 'move' && !yes && d && <Move r={r} d={d} onClose={shut} />}{open === 'end' && d && <End r={r} d={d} is={is} onClose={shut} />}</>;
  if (is === 'none') return null;
  if (is === 'keys') return <Text size={2} tone="mut">Files can be kept in Google Drive too, once InFlite has its two keys from Google.</Text>;
  if (is === 'off' || is === 'left') return <><Text tone={is === 'left' ? undefined : 'mut'}>{is === 'left' ? `${count(d!.count, 'file')} of yours ${d!.count === 1 ? 'is' : 'are'} in ${d!.who}’s Drive. ${d!.count === 1 ? 'It opens' : 'They open'} here again once it’s connected.` : 'Keep your files in your own Google Drive, and still open them here.'}</Text>
    <Button kind="sun" wide onClick={() => set('ask')}>{is === 'left' ? 'Connect it again' : 'Connect Google Drive'}</Button>{sheets}</>;
  const n = d!.here.count;
  return <>
    {is === 'out' && <><Banner tone="bad">{d!.count ? `Google has signed InFlite out. ${d!.count === 1 ? 'Your file there doesn’t' : `Your ${d!.count.toLocaleString('en-GB')} files there don’t`} open until you sign in again, and new ones wait here.` : 'Google has signed InFlite out. New files wait here until you sign in again.'}</Banner><Trouble of={google.error} /><Off of={google}>Sign in again</Off></>}
    {is === 'down' && <Banner>Google Drive isn’t answering. InFlite keeps trying, and new files wait here.</Banner>}
    {is === 'paused' && <Banner action={<Button disabled={off} onClick={() => { void doing.run(() => call('connections.set', { params: { id: DRIVE }, body: { paused: false } })).then((x) => { if (x.ok) void again(); }); }}>Start it again</Button>}>It’s paused, so new files wait here.</Banner>}
    {is === 'on' && d!.full && <Banner>Your Drive is full, so what doesn’t fit waits here. It goes once there’s room.</Banner>}
    {moving && is !== 'out' && <Card><Stack gap={3}><Meter label={d!.state === 'back' ? 'Coming back from your Drive' : 'Moving to your Drive'} said={`${moving.done.toLocaleString('en-GB')} of ${moving.of.toLocaleString('en-GB')}`} parts={[{ share: moving.of ? moving.done / moving.of : 0, name: 'Done' }]} />
      <Text size={2} tone="mut">{d!.state === 'back' ? 'You can close InFlite. Once they’re all here, your Drive’s disconnected. The copies there stay.' : 'You can close InFlite. Each one is checked there before it leaves here.'}</Text><Line><Button kind="plain" disabled={off} onClick={() => { void stop(); }}>{d!.state === 'back' ? 'Keep it connected' : 'Stop moving'}</Button></Line></Stack></Card>}
    <Trouble of={doing.error} />
    <Rows>{is !== 'back' && <Row wrap title="New files go to" detail={d!.who} end="Google Drive" />}{d!.folder && <Row wrap title="Your InFlite folder" detail="Opens in Google Drive" onOpen={() => { window.open(folderAt(d!.folder!), '_blank', 'noopener'); }} />}{is === 'on' && !moving && n > 0 && !d!.full && <Row wrap title={n === 1 ? 'Move the one that’s here' : `Move the ${n.toLocaleString('en-GB')} that are here`} detail={sizeName(d!.here.size)} onOpen={() => set('move')} />}</Rows>
    {is === 'on' && !moving && !n && <div><Label>Kept in InFlite</Label><Text size={2} tone="mut">{staysSaid(r, d!)}</Text></div>}
    {d!.state !== 'back' && <Button wide disabled={off} onClick={() => set('end')}>Disconnect</Button>}{sheets}</>;
}
export function Move({ r, d, onClose }: { r: Room; d: Its; onClose: () => void }) {
  const doing = useDoing(), { ask, tight, go } = moveSaid(r, d), move = async () => { if ((await doing.run(() => call('drive.set', { body: { do: 'all' } }))).ok) { onClose(); await again(); } };
  return <Sheet of="" title="Move them to your Drive?" onClose={onClose} footer={<Button kind="sun" wide disabled={!!doing.busy || !online.value} onClick={() => { void move(); }}>{go}</Button>}><div data-shape="d"><Stack gap={3}><Text>{ask.replace(/^.*?\? /, '')}</Text>{tight && <Text size={2} tone="mut">{tight}</Text>}<Text size={2} tone="mut">Each one is checked there before it leaves here.</Text><Trouble of={doing.error} /><NeedsConnection /></Stack></div></Sheet>;
}
