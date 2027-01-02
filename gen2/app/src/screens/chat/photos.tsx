// Photos, films and files in a message: as they're sent, opened large, seen once, and over the box before they go.
// Nothing here is kept: a photo is opened as it comes near, by its message's own key, and what's seen once is let go of as it's shut.
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { signal } from '@preact/signals';
import { Banner, Button, Field, Preview, Sheet, Stack, Strip, TalkCard, TalkPhotos, Text, Viewer, say, type MenuItem, type StripItem, type ViewItem } from '@inflite/ui';
import { isFilm } from '../../chat/body.ts';
import { allOf, chats, drawnOnce, fileOf, mine, openOnce, usePhoto, type Had, type Line, type Put } from '../../chat/index.ts';
import { failed, online } from '../../data.ts';
import { dropUrl, urlFor } from '../../parts/blobs.ts';
import { sortOf } from '../../parts/facts.ts';
import { useNow } from '../../parts/now.ts';
import { LOOKS } from '../../parts/talk.ts';
import { count, dayName, dayAt, sizeName, timeAt } from '../../parts/words.ts';

/** As InFlite takes them: so many in a message, and each no larger than this. */
const MOST = { files: 10, bytes: 25 * 1024 * 1024 }, /** a film this small is had without being asked for, to show how it begins */ SMALL = 4e6;
const away = (kind: Had['kind']) => `This ${kind === 'video' ? 'film' : 'photo'} hasn’t been opened here. It’ll come when you’re back online.`, GONE = 'InFlite hasn’t got this any more.', ONCE = 'It goes when they close it. Nothing can stop someone taking a picture of their screen.';
/** (this browser can't read it) */
export const UNREAD = 'That picture can’t be opened here. Send it as a file, or save it as a JPEG.', UNREAD_ONCE = 'That picture can’t be opened here, so it can’t go to be seen once. Sent as a file, it’s theirs to keep.';
const nameOf = (kind: Had['kind']) => ({ photo: 'Photo', video: 'Video', voice: 'Recording', file: 'File' })[kind];

/** Whether it's near enough to what's being looked at to be worth opening. It's let go of a while after it's gone by. */
export function useNear() {
  const ref = useRef<HTMLDivElement>(null), [near, set] = useState(false);
  useEffect(() => { let off: ReturnType<typeof setTimeout> | undefined; const o = new IntersectionObserver((all) => { clearTimeout(off); if (all.at(-1)!.isIntersecting) set(true); else off = setTimeout(() => set(false), 20e3); }, { rootMargin: '100%', scrollMargin: '100%' } as IntersectionObserverInit); o.observe(ref.current!); return () => { clearTimeout(off); o.disconnect(); }; }, []);
  return [ref, near] as const;
}
type Src = string | null | undefined;
/** Follows one file's address for as long as it's drawn. There's one for each, so that a message with ten doesn't open all of them to show four. */
function Look({ line, file, on }: { line: string; file: string; on: (file: string, src: Src) => void }) { const src = usePhoto(line, file); useLayoutEffect(() => { on(file, src); }, [file, src]); useEffect(() => () => on(file, undefined), [file]); return null; }
const useSrcs = () => { const [srcs, set] = useState<Record<string, Src>>({}), on = useRef((file: string, src: Src) => set((was) => was[file] === src && file in was ? was : { ...was, [file]: src })).current; return [srcs, on] as const; };
const sparing = () => !!(navigator as { connection?: { saveData?: boolean } }).connection?.saveData;

/* ---- in a message ---- */
/** Everything in it but recordings: photos and films together, what's to be seen once, and files. `onOpen` hears which. */
export function Files({ of, onOpen }: { of: Line; onOpen(file: string): void }) {
  const [ref, near] = useNear(), [srcs, on] = useSrcs(), pics = of.files.filter((f) => !f.once && (f.kind === 'photo' || f.kind === 'video')), once = of.files.filter((f) => f.once), rest = of.files.filter((f) => !f.once && f.kind === 'file');
  // (a film's only had when it's opened, unless it's small: until then its small picture stands for it, and it isn't said to be on its way. One InFlite hasn't got is asked for all the same: this device may have it, and if it hasn't that's said)
  const asked = (f: Had) => f.kind === 'photo' || !!f.gone || f.size <= SMALL && !sparing(), src = (f: Had): Src => asked(f) ? srcs[f.id] : ''; if (!pics.length && !once.length && !rest.length) return null;
  return <div ref={ref}><Stack gap={2}>{near && pics.slice(0, 4).filter(asked).map((f) => <Look key={f.id} line={of.id} file={f.id} on={on} />)}
    <TalkPhotos items={pics.map((f) => ({ id: f.id, src: src(f), alt: f.alt, w: f.w, h: f.h, tiny: f.tiny, film: f.kind === 'video', secs: f.secs, said: f.gone ? GONE : online.value ? undefined : away(f.kind) }))} onOpen={onOpen} />
    {once.map((f) => <ToSeeOnce key={f.id} of={of} file={f} onOpen={() => onOpen(f.id)} />)}{rest.map((f) => <AFile key={f.id} line={of.id} file={f} />)}</Stack></div>;
}
function ToSeeOnce({ of, file: f, onOpen }: { of: Line; file: Had; onOpen: () => void }) {
  const what = nameOf(f.kind), shows = f.kind === 'photo' || f.kind === 'video', left = !f.seen && !f.gone;
  // (whoever sent it is told it's been seen, whatever's chosen about read receipts: somebody who's turned theirs off is told so before they open it)
  // (one that's gone and was never seen has waited a fortnight, which is as long as InFlite keeps it. One said in the older Chat never came: asking for it there would have been opening it)
  const detail = f.seen ? undefined : f.gone && of.was ? 'It stayed in the older Chat' : f.gone ? of.mine ? 'Nobody opened it in time, so it’s gone' : 'It wasn’t opened in time, so it’s gone' : of.mine ? 'It goes when they close it' : !shows ? 'It can’t be opened here' : !online.value ? 'It needs a connection to open' : `It goes when you close it${mine.value?.receipts === false ? ', and they’ll see you’ve opened it' : ''}`;
  return <TalkCard glyph={f.kind === 'video' ? 'video' : 'image'} title={f.seen ? `${what}, seen` : `${what}, to see once`} detail={detail} actions={left && !of.mine && shows && <Button disabled={!online.value} onClick={onOpen}>See it</Button>} />;
}
/** (it's only had when it's asked for: it may be large, and nothing of it is shown) */
function AFile({ line, file: f }: { line: string; file: Had }) {
  // (it can still be pressed while it works, and does nothing: one that can't be would let go of the cursor)
  const [busy, set] = useState(false), name = f.name ?? 'File', here = useRef(true); useEffect(() => () => { here.current = false; }, []);
  return <TalkCard glyph="file" title={name} detail={f.gone ? GONE : [sortOf(f.mime, name), f.size ? sizeName(f.size) : ''].filter(Boolean).join(', ')} actions={<Button label={`Save ${name}`} onClick={() => { if (busy) return; set(true); void save(line, f.id).then(() => { if (here.current) set(false); }); }}>{busy ? 'Getting it' : 'Save'}</Button>} />;
}
/** Puts a file from a message with the person's own, as a browser does. It says for itself what went wrong, and gives false. */
export async function save(line: string, file: string): Promise<boolean> {
  try { const f = await fileOf(line, file), url = URL.createObjectURL(f), a = document.createElement('a'); a.href = url; a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 60e3); return true; }
  catch (e) { const f = failed(e); say(f.code === 'offline' ? 'That hasn’t been opened on this device, so it needs a connection.' : f.message); return false; }
}

/* ---- large ---- */
/** One of them over everything, with the rest of the chat's either side, oldest first. */
export function Large({ chat, line, file, onForward, onClose }: { chat: string; line: string; file: string; onForward(line: string): void; onClose(): void }) {
  const [all, set] = useState<{ line: string; at?: number; file: Pick<Had, 'id' | 'kind' | 'alt' | 'w' | 'h'> }[]>([{ line, file: { id: file, kind: 'photo' } }]), [at, go] = useState(file), [srcs, on] = useSrcs(), [again, more] = useState<Record<string, number>>({}), [known, know] = useState(false), { zone, today } = useNow();
  // (what's still on its way isn't among them yet, and is seen by itself. Nothing's drawn until it's known what it is: a film drawn as a picture is one that can't be opened, from then on)
  useEffect(() => { let here = true; void allOf(chat, 'photos').then(async (found) => { const of = found.flatMap((x) => x.file ? [{ line: x.line, at: x.at, file: x.file }] : []); if (!here) return; if (of.some((x) => x.file.id === file)) { set(inOrder(of)); return know(true); }
    // (nor is it known then what it is until it's looked at)
    const kind = (await fileOf(line, file)).type.startsWith('video/') ? 'video' : 'photo'; if (here) { set([{ line, file: { id: file, kind } }]); know(true); } }).catch(() => { if (here) know(true); }); return () => { here = false; }; }, [chat, file]);
  const n = Math.max(0, all.findIndex((x) => x.file.id === at)), one = all[n]!, row = chats.value?.find((c) => c.id === chat), src = srcs[at];
  const items = all.map((x): ViewItem => ({ id: x.file.id, src: known ? srcs[x.file.id] ?? undefined : undefined, kind: x.file.kind === 'video' ? 'film' : 'picture', name: x.file.alt || nameOf(x.file.kind), detail: x.at === undefined ? undefined : `${dayName(dayAt(zone, x.at), today)}, ${timeAt(zone, x.at)}`, state: srcs[x.file.id] !== null ? 'coming' : online.value ? 'lost' : 'away', ...(x.file.w && x.file.h ? { shape: x.file.w / x.file.h } : {}) }));
  // (what fades can't go on to anybody else, nor can anything from a chat that's over)
  const actions: MenuItem[] = [{ label: 'Save', glyph: LOOKS.save, onPick: () => { void save(one.line, at); } }, ...(row && !row.fade && !row.over ? [{ label: 'Forward', glyph: 'forward' as const, onPick: () => onForward(one.line) }] : [])];
  return <>{[n, n + 1, n - 1].flatMap((i) => all[i] && (i === n || all[i].file.kind === 'photo') ? [<Look key={`${all[i].file.id} ${again[all[i].file.id] ?? 0}`} line={all[i].line} file={all[i].file.id} on={on} />] : [])}
    <Viewer items={items} at={n} onAt={(i) => { if (all[i]) go(all[i].file.id); }} onClose={onClose} actions={src === null ? actions.slice(1) : actions} onNear={(i) => { const id = all[i]?.file.id; if (id && srcs[id] === null) more((was) => ({ ...was, [id]: (was[id] ?? 0) + 1 })); }} /></>;
}
/** They come newest first, a message's own in the order they were sent. */
const inOrder = <T extends { line: string }>(all: T[]): T[] => { const by = new Map<string, T[]>(); for (const x of all) by.set(x.line, [...by.get(x.line) ?? [], x]); return [...by.values()].reverse().flat(); };

/* ---- once ---- */
/** Opening this is the once. It's shut when they shut it, and when InFlite's put away: nothing's left of it then, here or anywhere. */
export function Once({ of, file, onClose }: { of: Line; file: string; onClose(): void }) {
  const [src, set] = useState<string>(), shut = useRef(onClose), kind = of.files.find((f) => f.id === file)?.kind ?? 'photo'; shut.current = onClose;
  useEffect(() => {
    let here = true, url = ''; const away = () => { if (document.visibilityState === 'hidden') shut.current(); }, gone = () => shut.current();
    openOnce(of.id, file).then((b) => { if (here) set(url = urlFor(b)); }, (e: unknown) => { if (!here) return; shut.current(); say(failed(e).message); });
    document.addEventListener('visibilitychange', away); addEventListener('pagehide', gone); return () => { here = false; dropUrl(url); document.removeEventListener('visibilitychange', away); removeEventListener('pagehide', gone); };
  }, [file]);
  return <Viewer once items={[{ id: file, src, kind: kind === 'video' ? 'film' : 'picture', name: `${nameOf(kind)}, to see once`, detail: 'It goes when you close it' }]} at={0} onAt={() => {}} onClose={onClose} onDrawn={() => { void drawnOnce(file).catch(() => {}); }} />;
}

/* ---- about to go ---- */
const PICTURE = /\.(jpe?g|png|gif|webp|avif|heic|heif|bmp)$/i, FILM = /\.(mp4|m4v|mov|webm)$/i;
/** What was chosen, taken, dropped or pasted, ready for the strip, and words for whatever can't go. `had`: how many are in it already. `as` 'file': just as they are, pictures too. `once`: one photo, and nothing beside it that would be kept. */
export function putsOf(given: File[], { had = 0, as, once }: { had?: number; as?: 'file'; once?: boolean } = {}): { puts: Put[]; said: string } {
  const kindOf = (f: File): Put['kind'] => as ?? (/^image\/(?!svg)/.test(f.type) || !f.type && PICTURE.test(f.name) ? 'photo' : isFilm(f.type) || !f.type && FILM.test(f.name) ? 'video' : 'file');
  const files = once ? given.filter((f) => kindOf(f) === 'photo').slice(0, 1) : given;
  // (a photo's made smaller as it goes, so how large it is now is no matter; one that moves goes as it is)
  const large = files.filter((f) => f.size > MOST.bytes && (kindOf(f) !== 'photo' || f.type === 'image/gif')), empty = files.filter((f) => !f.size), ok = files.filter((f) => !large.includes(f) && !empty.includes(f)), room = Math.max(0, MOST.files - had), it = large[0], said: string[] = once && files.length < given.length ? [files.length ? 'One photo at a time can be seen once, so only the first is here.' : 'Only a photo can be seen once.'] : [];
  if (it) said.push(large.length > 1 ? `${count(large.length, 'file')} are over 25 MB, which is as much as a chat takes. Put them in your Library, and share them in a space you’re both in.` : `${files.length > 1 ? `“${it.name}” is` : 'That’s'} ${sizeName(it.size)}, and a chat takes up to 25 MB. Put it in your Library, and share it in a space you’re both in.`);
  if (empty.length) said.push(empty.length > 1 ? `${count(empty.length, 'file')} have nothing in them.` : `“${empty[0]!.name}” has nothing in it.`);
  if (ok.length > room) said.push(`Up to ${MOST.files} can go in one message, so ${room ? `the last ${ok.length - room === 1 ? 'one was' : `${ok.length - room} were`} left out` : 'there’s no room for more'}.`);
  return { puts: ok.slice(0, room).map((file): Put => { const kind = kindOf(file); return { id: anId(), file, kind, ...(file.name ? { name: file.name } : {}), ...(once ? { once } : {}) }; }), said: said.join(' ') };
}
const anId = () => `put_${crypto.randomUUID()}`;
/** What stands for one in the strip: a small square of it. `bad`: this browser can't read it. */
export interface Small { src?: string; secs?: number; bad?: true }
const ACROSS = 192, smalls = new WeakMap<Blob, Small>(), drawn = signal(0); let making: Promise<unknown> = Promise.resolve();
async function square(of: CanvasImageSource, w: number, h: number): Promise<string> {
  const side = Math.min(w, h), c = new OffscreenCanvas(ACROSS, ACROSS), to = c.getContext('2d')!; to.fillStyle = 'white'; to.fillRect(0, 0, ACROSS, ACROSS); to.drawImage(of, (w - side) / 2, (h - side) / 2, side, side, 0, 0, ACROSS, ACROSS);
  const b = await c.convertToBlob({ type: 'image/jpeg', quality: .8 }); return new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result as string); r.onerror = no; r.readAsDataURL(b); });
}
export async function smallOf(p: Put): Promise<Small> {
  if (p.kind === 'photo') try { const pic = await createImageBitmap(p.file, { imageOrientation: 'from-image' }); try { return { src: await square(pic, pic.width, pic.height) }; } finally { pic.close(); } } catch { return { bad: true }; }
  if (p.kind !== 'video') return {}; const v = document.createElement('video'), url = URL.createObjectURL(p.file);
  // (one this browser can't play goes all the same: whoever it's for may be able to)
  try { v.muted = true; v.playsInline = true; v.preload = 'auto'; await new Promise((ok, no) => { v.onloadeddata = ok; v.onerror = no; setTimeout(no, 4000); v.src = url; }); return { src: v.videoWidth ? await square(v, v.videoWidth, v.videoHeight) : undefined, ...(Number.isFinite(v.duration) ? { secs: v.duration } : {}) }; } catch { return {}; } finally { v.removeAttribute('src'); v.load(); URL.revokeObjectURL(url); }
}
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
/** What's going with the message, over the box: put in order, told what they're of, or taken out. */
export function Going({ all, onChange }: { all: Put[]; onChange(all: Put[]): void }) {
  const [open, show] = useState<string | null>(null), to = useRef(''), now = useRef(all); now.current = all; void drawn.value;
  // (one at a time: ten large photos open at once are more than a phone has room for)
  useEffect(() => { for (const p of all) if (!smalls.has(p.file)) { smalls.set(p.file, {}); making = making.then(() => smallOf(p)).then((s) => { smalls.set(p.file, s); drawn.value++; }); } }, [all]);
  // (one that's changed is another one: its files are made ready by name as they're chosen, and what was sealed before it was to be seen once must never go. The cursor stays on it)
  const change = (id: string, p: Partial<Put>) => { const next = anId(); to.current = next; onChange(now.current.map((x) => x.id === id ? { ...x, ...p, id: next } : x)); };
  useEffect(() => { if (!to.current || open) return; const el = document.querySelector<HTMLElement>(`[data-id="${to.current}"] button`); if (!el) return; to.current = ''; if (!document.activeElement || document.activeElement === document.body) el.focus(); });
  const items = all.map((p): StripItem => { const s = smalls.get(p.file); return { id: p.id, name: p.kind === 'file' ? p.name ?? 'File' : p.alt ? `${nameOf(p.kind)}: ${p.alt}` : nameOf(p.kind), src: p.kind === 'file' ? undefined : s?.src, glyph: p.kind === 'photo' ? 'image' : p.kind === 'video' ? 'video' : p.kind === 'voice' ? 'mic' : 'file', note: p.once ? 'Once' : p.kind === 'video' && s?.secs ? clock(s.secs) : undefined }; });
  // (only a photo by itself is offered to be seen once. One that is already stays so whatever's put beside it, until they say)
  const menu = (id: string): MenuItem[] => { const p = all.find((x) => x.id === id); return !p || p.kind !== 'photo' && p.kind !== 'video' ? [] : [{ label: p.alt ? 'Change what it’s of' : 'Describe it', glyph: 'edit', onPick: () => show(id) }, ...(p.kind === 'photo' && (p.once || all.length === 1) ? [{ label: p.once ? 'Let it be kept' : 'Let it be seen once', glyph: 'eye' as const, onPick: () => change(id, { once: p.once ? undefined : true }) }] : [])]; };
  const bad = all.filter((p) => p.kind === 'photo' && smalls.get(p.file)?.bad), one = open && all.find((p) => p.id === open);
  // (there's always the strip, empty or not: it says what's been taken out)
  return <Stack gap={2}><Strip items={items} menu={menu} onRemove={(id) => onChange(now.current.filter((x) => x.id !== id))} onMove={(id, at) => { const rest = now.current.filter((x) => x.id !== id); onChange([...rest.slice(0, at), now.current.find((x) => x.id === id)!, ...rest.slice(at)]); }} />
    {bad[0] && <Banner tone="bad" action={<Button onClick={() => change(bad[0]!.id, { kind: 'file', once: undefined, alt: undefined })}>Send it as a file</Button>}>{bad[0].once ? UNREAD_ONCE : UNREAD}</Banner>}{all.some((p) => p.once) && <Text size={2} tone="mut" live>{ONCE}</Text>}
    {one && <Describe of={one} src={smalls.get(one.file)?.src} onClose={(alt) => { show(null); if (alt !== (one.alt ?? '')) change(one.id, { alt: alt || undefined }); }} />}</Stack>;
}
/** (however it's shut, what's written is kept) */
export function Describe({ of, src, onClose }: { of: Put; src?: string; onClose: (alt: string) => void }) {
  const [t, set] = useState(of.alt ?? ''), done = () => onClose(t.trim());
  return <Sheet title="Describe it" onClose={done} footer={<Button kind="go" onClick={done}>Done</Button>}><Stack>{src && <Preview kind="picture" src={src} label={nameOf(of.kind)} fail="" />}<Field label="What’s it of?" hint="It’s read out to someone who can’t see it. It’s sealed with the rest." rows={3} maxLength={1000} value={t} onInput={set} autoFocus /></Stack></Sheet>;
}
