// A file on its own page: what's in it, putting another in its place, what it was before, and sending it on. The rest of the page
// is ../item.tsx's, as for anything else; this gives it a file's own part of each.
import type { ComponentChildren } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { Banner, Button, FileButton, FileLink, Label, Line, Menu, Out, Preview, Row, Rows, Sheet, Stack, Text, Waiting, Written, say, type MenuItem } from '@inflite/ui';
import type { Item } from '@inflite/contract';
import { addressOf, call, failed, items, load, me, online, refresh, useRoute } from '../../data.ts';
import { Trouble, useDoing } from '../../parts/doing.tsx';
import { fileAt } from '../../parts/drive.ts';
import { useInDrive } from '../../parts/in-drive.ts';
import { addedSaid, showsAs, webOf, type Fact } from '../../parts/facts.ts';
import { isOpen } from '../../parts/item.tsx';
import { CopySheet } from '../../parts/folders.tsx';
import { bytesOf, canKeep, hereOf, keep, srcOf, takeOff, type Here } from '../../parts/kept-files.ts';
import { hrefOf } from '../../parts/kinds.ts';
import { nowHere, useNow } from '../../parts/now.ts';
import { Uploads, type Putting } from '../../parts/pick.tsx';
import { usePinned } from '../../parts/pins.ts';
import { writable } from '../../parts/rights.ts';
import { NeedsConnection, Ready } from '../../parts/state.tsx';
import { putUp, uploads } from '../../parts/uploads.ts';
import { useSpaces } from '../../parts/where.tsx';
import { cap, sizeName } from '../../parts/words.ts';
import { go } from '../../router.ts';
import { LONGEST, isWords, madeSaid, noMail, placedSaid, nameIn, sentAs, shortOf, wordsOf, type AFile, type Versions } from './plain.ts';

type Open = '' | 'replace' | 'versions' | 'copy' | 'pictures' | 'share';
export const isGuest = () => me.value?.role === 'guest';
/** Keeps a copy of what's at an address, from a menu, where there's no link to press. */
export function saveAs(href: string, name: string): void { const a = document.createElement('a'); a.href = href; a.download = name; a.click(); }
/** Once core has changed something that wasn't an item's own change, everything here that shows it asks again. */
const fresh = async () => { await items.fetch(); await refresh((n) => n.startsWith('file.') || n === 'items.get' || n === 'library.get'); };
/** Where it's shown from. A browser goes on showing the picture it had at an address, so it's told when that's another. `card`: for a small one among others, which isn't opening it. */
export const shownAt = (item: AFile, how?: { card?: boolean }): string | undefined => { const src = srcOf(item, how); return src?.startsWith('/') ? `${src}?v=${encodeURIComponent(item.data.file ?? '')}` : src; };
/** Whether it can be read just now: there's a connection, or it's on this device. */
export const inReach = (item: AFile) => !!item.data.file && (online.value || hereOf(item.id)?.state === 'here');

/** What a file adds to the page of one thing. */
export interface Filed { /** its main buttons */ main: ComponentChildren[]; more: MenuItem[]; body: ComponentChildren; facts: Fact[] }
/** `fixed`: it can only be looked at. `onShare`: shows who can see it, for one that's too large for a message. */
export function WithFile({ item, folder, fixed, onShare, children }: { item: AFile; folder?: Item | null; fixed: boolean; onShare: () => void; children: (of: Filed) => ComponentChildren }) {
  const [open, set] = useState<Open>(''), shut = () => set(''), { zone, now } = useNow(), pin = usePinned(item.id, `“${item.title}”`), drive = useInDrive().get(item.id), here = hereOf(item.id), /** asked for, or in a folder that is */ held = !!here && (here.asked || here.folder), going = uploads.value.filter((u) => u.replaces === item.id), kept = !!item.data.file, can = inReach(item), on = online.value, guest = isGuest(), how = showsAs(item.data.mime), src = kept ? srcOf(item) : undefined;
  // (only for whoever may, and has a space to share it in)
  const { spaces } = useSpaces(), who = !fixed && writable(spaces).length ? onShare : undefined;
  // (the viewer isn't fetched for something that isn't a picture; and by the time one's been seen, it's here)
  const picture = how === 'picture' && can; useEffect(() => { if (picture && !Pictures) void load.later(() => import('./pictures.tsx')).then(has, () => {}); }, [picture]);
  const look = async () => { try { if (!Pictures) has(await load(() => import('./pictures.tsx'))); set('pictures'); } catch (e) { say(failed(e).message); } };
  const page = !kept && webOf(item.data.outside), save = src && <Out key="save" href={src} save={item.title}>Download</Out>;
  // (one that's kept somewhere else is only opened there)
  const main = page ? [<FileLink key="page" href={page} glyph="link">Open it where it’s kept</FileLink>] : !can || !src ? [] : how === 'picture' ? [<Button key="look" kind="go" onClick={() => { void look(); }}>Open it</Button>, save] : how ? [<FileLink key="open" href={src}>Open it</FileLink>, save] : [<FileLink key="save" href={src} save={item.title}>Download</FileLink>];
  const more: MenuItem[] = !kept ? [] : [
    ...(on && !fixed && !guest && !going.length ? [{ label: 'Replace it', glyph: 'repeat' as const, onPick: () => set('replace') }] : []), { label: 'Earlier versions', glyph: 'clock', onPick: () => set('versions') },
    ...(on && !guest ? [{ label: item.space !== 'me' && item.owner !== me.value?.account ? 'Keep your own copy' : 'Make a copy', glyph: 'plus' as const, onPick: () => set('copy') }] : []), ...sendable(item, { can, onShare: who, share: () => set('share') }),
    ...(canKeep.value || held ? [held ? { label: 'Take off this device', glyph: 'close' as const, onPick: () => { void takeOff(item); } } : { label: 'Keep on this device', glyph: 'down' as const, onPick: () => { void keep(item); } }] : []), ...(on ? [pin.item] : [])];
  return <>{children({ main, more, facts: factsIn(item, folder, held ? here!.state : null, { zone, now }, drive),
    body: kept && <><Coming all={going} /><Inside key={item.data.file} item={item} here={held ? here!.state : null} onOpen={() => { void look(); }} /></> })}
    {open === 'replace' && <ReplaceSheet item={item} onClose={shut} />}{open === 'versions' && <VersionsSheet item={item} fixed={fixed} onClose={shut} />}{open === 'copy' && <CopySheet item={item} onClose={shut} />}{open === 'share' && <ShareOut item={item} onClose={shut} />}{open === 'pictures' && Pictures && <Pictures item={item} onShare={who} onClose={shut} />}</>;
}
let Pictures: typeof import('./pictures.tsx')['Pictures'] | null = null; const has = (m: { Pictures: NonNullable<typeof Pictures> }) => { Pictures = m.Pictures; };

/** Where a file is, and since when. (Its line has what it is, and when it runs out.) `here`: how it's doing on this device, when it's wanted there. (Something in
 *  another space than its folder isn't in it, for whoever sees either) */
function factsIn(item: AFile, folder: Item | null | undefined, here: Here['state'] | null, a: { zone: string; now: number }, drive?: string): Fact[] {
  const page = item.data.file && webOf(item.data.outside);
  return [...(folder?.space === item.space ? [{ name: 'In', ways: [{ label: folder.title || 'Untitled', href: hrefOf(folder) }] }] : []), ...(drive ? [{ name: 'Kept in', ways: [{ label: 'Google Drive', href: fileAt(drive), out: true }] }] : []), ...(page ? [{ name: 'Also kept', ways: [{ label: 'Where it came from', href: page, out: true }] }] : []), { name: 'Added', text: cap(addedSaid(item.created, a).replace('Added ', '')) }, ...(here ? [here === 'full' ? { name: 'On this device', ways: [{ label: 'There isn’t room for it yet', href: '/settings/storage' }] } : { name: 'On this device', text: here === 'here' ? 'Opens with no connection' : 'On its way' }] : [])];
}

/* ---- what's in it ---- */
const NOT_HERE = 'This one can’t be shown here. Download it to open it.';
/** Why it can't be opened just now, with no connection. */
export const awaySaid = (here: Here['state'] | null) => `The file itself needs a connection. ${here === 'full' ? 'There isn’t room to keep it on this device yet.' : here ? 'It’ll open here once it’s on this device.' : canKeep.value ? 'Choose “Keep on this device”, and once you’re online again it’ll open here without one.' : 'What InFlite knows about it is here.'}`;
function Inside({ item, here, onOpen }: { item: AFile; here: Here['state'] | null; onOpen: () => void }) {
  if (!inReach(item)) return <Text tone="mut">{awaySaid(here)}</Text>;
  const src = shownAt(item), how = showsAs(item.data.mime); if (!src) return <Waiting lines={3} label="Opening the file" />;
  if (isWords(item.data.mime, item.title)) return (item.data.size ?? 0) > LONGEST ? how ? null : <Text tone="mut">It’s too long to read here. Download it to open it.</Text> : <Words item={item} />;
  // (pages are read in a tab of their own, which its main button opens: a browser's viewer, with its own tools, never goes inside this)
  if (how === 'pages') return null;
  return how ? <Preview kind={how} src={src} label={item.title} fail={NOT_HERE} onOpen={how === 'picture' ? onOpen : undefined} /> : <Text tone="mut">There’s no preview of this kind of file. Download it to open it.</Text>;
}
/** Plain words, as they were written. Never as a page: what's in a file isn't InFlite's, and is only ever text here. */
function Words({ item }: { item: AFile }) {
  const [text, set] = useState<string | null | undefined>(undefined), [error, fail] = useState(''), [all, whole] = useState(false), [turn, again] = useState(0);
  useEffect(() => { const stop = new AbortController(); fail(''); void bytesOf(item, stop.signal).then((f) => f.arrayBuffer()).then((b) => { if (!stop.signal.aborted) set(wordsOf(new Uint8Array(b))); }, (e: unknown) => { if (!stop.signal.aborted) fail(failed(e).message); }); return () => stop.abort(); }, [turn]);
  const back = useRef(online.value); useEffect(() => { if (online.value && !back.current && error) again((n) => n + 1); back.current = online.value; }, [online.value]);
  if (error) return <Banner action={<Button onClick={() => again((n) => n + 1)}>Try again</Button>}>{error}</Banner>; if (text === undefined) return <Waiting lines={3} label="Opening the file" />; if (text === null) return <Text tone="mut">{NOT_HERE}</Text>; if (!text.trim()) return <Text tone="mut">There’s nothing written in it.</Text>;
  const short = shortOf(text); return <Stack gap={2}><Written>{all ? text : short}</Written>{short !== text && <Line><Button kind="plain" expanded={all} onClick={() => whole(!all)}>{all ? 'Show less of it' : 'Show the rest'}</Button></Line>}</Stack>;
}

/* ---- another in its place ---- */
/** The new one on its way up; or why it isn't, which leaves this one as it was. */
const Coming = ({ all }: { all: Putting[] }) => !all.length ? null : <div><Label>{all.some((u) => !u.error) ? 'Taking its place' : 'The new one didn’t go up, so this one stays'}</Label><Uploads all={all} /></div>;
function ReplaceSheet({ item, onClose }: { item: AFile; onClose: () => void }) {
  const shared = item.space !== 'me';
  return <Sheet of="" title={`Replace “${item.title}”`} onClose={onClose} footer={<FileButton kind="go" disabled={!online.value} onPick={([f]) => { if (f) { onClose(); void replace(item, f); } }}>Choose the new one</FileButton>}>
    <Stack gap={3}><div data-shape="d"><Text>{`It keeps this one’s name and its place${shared ? ', and everyone who sees this one sees it instead' : ''}.`}</Text></div><Text tone="mut">The one that’s here now waits under Earlier versions, so you can put it back.</Text><NeedsConnection>Replacing a file needs a connection.</NeedsConnection></Stack></Sheet>;
}
const versionsOf = (id: string): Promise<Versions | null> => call('file.versions', { params: { id } }).catch(() => null);
/** Puts it up and says how that went, wherever they are by then. */
async function replace(item: AFile, file: File): Promise<void> {
  // (how it stood is asked while the new one's written down, never first: nothing's lost, or left unsaid, for an answer that's slow to come)
  const { id, title } = item, asked = versionsOf(id), [now] = await putUp([file], { replaces: id }, true); if (!now) return;
  if (now.id !== id) { say(`“${title}” was removed meanwhile, so the new one is a file of its own.`, () => go(hrefOf(now)), 'Open it'); return; }
  await fresh(); const was = await asked, all = await versionsOf(id), a = nowHere(), last = all?.versions[0], said = placedSaid(was, all, me.peek()?.name ?? '', a); say(isOpen(`/file/${id}`) ? said : `“${now.title}”: ${said.charAt(0).toLowerCase()}${said.slice(1)}`, last && (() => { void putBack(id, last.id, 'The old one is back. The new one’s under Earlier versions.').catch((e: unknown) => say(failed(e).message)); }));
}
async function putBack(id: string, version: string, said: string): Promise<void> { const { journal } = await call('file.back', { params: { id, version } }); await fresh(); say(said, () => { void items.undo(journal).then(fresh); }); }

function VersionsSheet({ item, fixed, onClose }: { item: AFile; fixed: boolean; onClose: () => void }) {
  const r = useRoute('file.versions', { params: { id: item.id } }), a = useNow(), doing = useDoing(), shared = item.space !== 'me', on = online.value;
  const about = (v: Versions['now']) => [sizeName(v.size), shared && v.who && nameIn(r.data, v.who), v.name !== item.title && v.name].filter(Boolean).join(', '), at = (version: string) => addressOf('file.version', { params: { id: item.id, version } });
  const does = (v: Versions['now']): MenuItem[] => [...(showsAs(v.mime) ? [{ label: 'Open it', glyph: 'link' as const, onPick: () => { open(at(v.id), '_blank', 'noopener'); } }] : []), { label: 'Download', glyph: 'fell', onPick: () => saveAs(at(v.id), v.name) }, ...(fixed ? [] : [{ label: 'Put this one back', glyph: 'undo' as const, onPick: () => { void doing.run(() => putBack(item.id, v.id, 'That version’s back. The other’s kept here too.'), v.id); } }])];
  return <Sheet of="" shape="c" title="Earlier versions" onClose={onClose}><Stack gap={3}><Trouble of={doing.error} /><Ready of={r} what="Its earlier versions" lines={3}>{({ now, versions }) => <>
    <Rows><Row wrap title="The one in use" detail={`${madeSaid(now.made, a)}. ${about(now)}`} />{versions.map((v) => <Row key={v.id} wrap title={madeSaid(v.made, a)} detail={doing.busy === v.id ? 'Putting it back' : about(v)} end={on && !doing.busy ? <Menu label={`More for the one from ${madeSaid(v.made, a)}`} items={does(v)} /> : undefined} />)}</Rows>
    {versions.length ? <Text size={2} tone="mut">{on ? 'Up to 20 are kept.' : 'Opening one, or putting it back, needs a connection.'}</Text> : <Text tone="mut">There’s only this one. When you replace a file, the old one waits here.</Text>}</>}</Ready></Stack></Sheet>;
}

/* ---- sending it on ---- */
/** The ways it can go to somebody, for its menu and for the viewer's. A message takes what's on InFlite, so that needs a connection; what the device shares is the file itself. */
export function sendable(item: AFile, { can, onShare, share }: { can: boolean; onShare?: () => void; share: () => void }): MenuItem[] {
  const mail = () => { const no = noMail(item.data.size ?? 0); if (!no) go(`/mail/new?file=${item.id}`); else say(no, item.data.size ? onShare : undefined, 'Who can see it'); };
  return !can ? [] : [...(online.value && !isGuest() ? [{ label: 'Send it by mail', glyph: 'mail' as const, onPick: mail }] : []), ...(shares(item) ? [{ label: 'Share', glyph: 'share' as const, onPick: share }] : [])];
}
const can = new Map<string, boolean>(), HEAVY = 200e6;
/** Whether this device has somewhere to share such a file to. Asked once for each kind, with an empty one. */
function shares({ title, data }: AFile): boolean {
  if ((data.size ?? 0) > HEAVY || typeof navigator.canShare !== 'function') return false; const name = sentAs(title, data.mime), key = `${data.mime} ${name.slice(name.lastIndexOf('.'))}`;
  if (!can.has(key)) { let yes = false; try { yes = navigator.canShare({ files: [new File([], name, { type: data.mime })] }); } catch { /* it can't */ } can.set(key, yes); } return can.get(key)!;
}
/** Hands the file to the device's own ways of sharing. It has to come first, and a device only believes a press that's just been made, so one that took a while is asked for again. */
export function ShareOut({ item, onClose }: { item: AFile; onClose: () => void }) {
  const [file, got] = useState<File | null>(null), [error, fail] = useState(''), [slow, wait] = useState(false), stop = useMemo(() => new AbortController(), []);
  const give = async (f: File, first = false) => { try { await navigator.share({ files: [f] }); onClose(); } catch (e) { const name = (e as Error).name; if (name === 'AbortError') onClose(); else if (first && name === 'NotAllowedError') got(f); else fail('It couldn’t be shared from here. Download it, and share it from there.'); } };
  useEffect(() => { const t = setTimeout(() => wait(true), 600); void bytesOf(item, stop.signal).then((f) => { clearTimeout(t); if (!stop.signal.aborted) return give(new File([f], sentAs(item.title, item.data.mime), { type: f.type }), true); }, (e: unknown) => { if (!stop.signal.aborted) fail(failed(e).message); }); return () => { clearTimeout(t); stop.abort(); }; }, []);
  if (!file && !error && !slow) return null;
  return <Sheet of="" title={`Share “${item.title}”`} onClose={onClose} footer={file ? <Button kind="go" glyph="share" onClick={() => { void give(file); }}>Share it</Button> : undefined}>{error ? <Banner tone="bad">{error}</Banner> : file ? <Text>It’s ready.</Text> : <Waiting lines={1} label="Getting it ready" />}</Sheet>;
}
