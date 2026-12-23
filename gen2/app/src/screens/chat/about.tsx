// What's said about a chat, at its address with /about after it: its photos, files and links, how loud it is, whether it fades, who's in it, and the
// ways out of it. Back from here is the chat (`inside` in ../../router.ts).
import { chatDays } from '@inflite/client';
import type { ComponentChildren, ComponentType } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { Avatar, Banner, Button, Choice, Detail, Empty, Field, FileButton, Grid, Label, Line, Linkify, RoundButton, Row, Rows, Select, Sheet, Stack, TalkPhotos, Text, Thing, Waiting, say, type MenuItem } from '@inflite/ui';
import { allOf, fade, forward, lookingBack, picture, rename, setChat, standing, useTalk, usePhoto, type Chat, type WhoIsHere } from '../../chat/index.ts';
import { failed, online, type CallFailed } from '../../data.ts';
import { AddToGroup, askThem } from '../../parts/chats.tsx';
import { unblock, useBlocked } from '../../parts/chats-here.tsx';
import { Trouble, useDoing, useLatest } from '../../parts/doing.tsx';
import { nowHere, useNow } from '../../parts/now.ts';
import { Gone, NeedsConnection } from '../../parts/state.tsx';
import { LOOKS, chatHref, quietFor, standingSaid, type Quieten } from '../../parts/talk.ts';
import { dateName, dayAt, dayShort, monthName, sizeName, timeAt } from '../../parts/words.ts';
import { go, useTitle, type ScreenProps } from '../../router.ts';
import { Large, save } from './photos.tsx';
import { ChatPick } from './pick.tsx';
import { Block, Report } from './report.tsx';
import { Safety } from './safety.tsx';
import { Leaving } from './sure.tsx';
import { Member, NotMatching, People, aboutThem, firstName, useHue } from './who.tsx';
import { known, whoSaid } from './words.ts';

const About: ComponentType<ScreenProps> = ({ params }) => {
  const { chat, who, lines } = useTalk(params.id!); useTitle(chat && `About ${chat.name}`); if (chat) return <Whole key={chat.id} chat={chat} who={who} said={lines.map((l) => l.not === 'back' ? '' : `${l.id}${l.edited ?? ''}${l.going ? '~' : ''}`).join()} />;
  const why = chat === null ? null : standingSaid(standing.value, online.value); return chat === null ? <Gone what="This chat" href="/people" back="Go to People" /> : why && standing.value !== 'offline' ? <Empty title={why.title} action={<Button href="/people">Go to People</Button>}>{why.text}</Empty> : <Waiting lines={5} label="Opening this chat" />;
};
export default About;

type Open = '' | 'check' | 'add' | 'name' | 'picture' | 'leave' | 'end' | 'block' | 'report' | { member: string } | { report: string };
/** How many of a long list are shown before they're asked for. */
const SOME = 8;
/** `said`: changes when anything's said, changed or taken back, so that what's listed here does too. */
function Whole({ chat, who, said }: { chat: Chat; who: WhoIsHere; said: string }) {
  const [open, set] = useState<Open>(''), [all, more] = useState(false), clock = useNow(), hue = useHue(), shut = () => set(''), group = chat.kind === 'group', them = group ? undefined : chat.people[0], first = firstName(chat.name), blocked = useBlocked(), stopped = !!them && blocked.has(them.account), on = !chat.over && !stopped, does = useDoing(), href = chatHref(chat.id, group), here = useRef(true), others = known(chat, who).length; useEffect(() => () => { here.current = false; }, []);
  // (unless they've gone somewhere else while it was being done)
  const left = () => { if (here.current) go('/people', { replace: true }); };
  const items: MenuItem[] = group ? on ? [{ label: 'Change its name', glyph: 'edit', onPick: () => set('name') }, { label: 'Change its picture', glyph: 'image', onPick: () => set('picture') }, { label: 'Leave', glyph: 'back', onPick: () => set('leave') }] : []
    : [...(on ? [{ label: 'End this chat', glyph: 'close' as const, onPick: () => set('end') }] : []), ...(them ? [...(stopped ? [] : [{ label: 'Block', glyph: LOOKS.block, onPick: () => set('block') }]), { label: 'Report', glyph: LOOKS.report, onPick: () => set('report') }] : [])];
  return <Detail title={<Line gap={3}><Avatar size="large" id={them ? hue(them.account) : chat.id} name={chat.name} src={chat.avatar ?? undefined} group={group} /><span>{chat.name}</span></Line>} lead={group ? whoSaid(chat, who) : them && on ? aboutThem(them, clock) || undefined : undefined} more={items}
    main={them && <Button glyph={LOOKS.check} onClick={() => set('check')}>Check it’s them</Button>}>
    {them?.keyChanged ? <Banner tone="bad">{`${first}’s key has changed. Check it’s them before you go on.`}</Banner> : them?.checked && <Text size={2} tone="mut">{`You’ve checked that it’s ${first}.`}</Text>}
    {them && on && !them.came && <Text size={2}>{`${first} hasn’t opened the new InFlite yet. What you send will be there when they do.`}</Text>}
    {stopped ? <><Banner action={<Button disabled={!!does.busy || !online.value} onClick={() => { void does.run(() => unblock(them!.account, chat.name)); }}>Unblock</Button>}>{`You’ve blocked ${first}. They aren’t told.`}</Banner><Trouble of={does.error} /></> : chat.over === 'left' ? <Banner>{`You aren’t in this group any more. You can read what you had until it’s ${chatDays} days old.`}</Banner> : chat.over && <Banner action={them && <Button disabled={!online.value} onClick={() => { void askThem(them.account, first); }}>Ask to chat again</Button>}>{`This chat has ended. You can read what was said until it’s ${chatDays} days old.`}</Banner>}
    {group && on && who.state !== 'right' && <NotMatching chat={chat} who={who} onReport={(a) => set({ report: a })} />}
    {group && on && <div><Label end={<Button onClick={() => set('add')}>Add people</Button>}>Who’s here</Label><Stack gap={2}><People chat={chat} who={who} most={all ? undefined : SOME} onPick={(member) => set({ member })} />{!all && others > SOME && <Button wide onClick={() => more(true)}>{`Show all ${others + 1}`}</Button>}</Stack></div>}
    <Had chat={chat} on={on} href={href} said={said} />
    {on && <><Quieter chat={chat} /><Fades chat={chat} /></>}
    {open === 'check' && them && <Safety account={them.account} onClose={shut} />}{open === 'add' && <AddToGroup id={chat.id} had={chat.people.map((p) => p.account)} onClose={shut} />}{open === 'name' && <Rename chat={chat} onClose={shut} />}{open === 'picture' && <Picture chat={chat} onClose={shut} />}
    {open === 'block' && them && <Block account={them.account} name={chat.name} onClose={shut} />}{open === 'report' && them && <Report account={them.account} chat={chat.id} onClose={shut} />}{typeof open === 'object' && 'report' in open && <Report account={open.report} chat={chat.id} why="pretending" onClose={shut} />}{typeof open === 'object' && 'member' in open && <Member chat={chat} who={who} account={open.member} onClose={shut} />}
    {(open === 'end' || open === 'leave') && <Leaving chat={chat} onDone={left} onClose={shut} />}</Detail>;
}

/* ---- what's been put in it ---- */
type One = Awaited<ReturnType<typeof allOf>>[number];
const idOf = (x: One) => `${x.line} ${x.file?.id ?? x.link}`, siteOf = (href: string) => { try { return new URL(href).hostname.replace(/^www\./, '') || href; } catch { return href; } };
function Had({ chat, on: writes, href, said }: { chat: Chat; /** more can be sent */ on: boolean; href: string; said: string }) {
  const [got, set] = useState<{ photos: One[]; files: One[]; links: One[] } | null>(null), [error, fail] = useState<CallFailed | null>(null), [large, open] = useState<One | null>(null), [sending, send] = useState(''), clock = useNow(), back = lookingBack.value, when = (at: number) => dateName(dayAt(clock.zone, at), clock.today);
  useEffect(() => { let on = true; void Promise.all([allOf(chat.id, 'photos'), allOf(chat.id, 'files'), allOf(chat.id, 'links')]).then(([photos, files, links]) => { if (on) { set({ photos, files, links: links.filter((x, i) => links.findIndex((y) => y.link === x.link) === i) }); fail(null); } }, (e) => { if (on) fail(failed(e)); }); return () => { on = false; }; }, [chat.id, said, back]);
  const find = (x: One) => <RoundButton glyph="chat" kind="plain" label={`See where it was said: ${x.file?.name ?? siteOf(x.link ?? '')}`} href={`${href}?at=${encodeURIComponent(x.line)}`} />, none = got && !got.photos.length && !got.files.length && !got.links.length;
  return <>{!got ? error ? <Trouble of={error} /> : <Waiting lines={2} label="Opening what’s in this chat" /> : <>
    {got.photos.length > 0 && <Some title="Photos" all={got.photos} most={6}>{(all) => <Grid min="small">{all.map((x) => <Photo key={idOf(x)} of={x} when={when(x.at)} onOpen={() => open(x)} />)}</Grid>}</Some>}
    {got.files.length > 0 && <Some title="Files" all={got.files}>{(all) => <Rows>{all.map((x) => <AFile key={idOf(x)} of={x} when={when(x.at)} end={find(x)} />)}</Rows>}</Some>}
    {got.links.length > 0 && <Some title="Links" all={got.links}>{(all) => <Rows>{all.map((x) => <Row key={idOf(x)} wrap title={siteOf(x.link!)} detail={<><Linkify text={x.link!} />{` ${when(x.at)}`}</>} end={find(x)} />)}</Rows>}</Some>}
    {none && <Text size={2} tone="mut">{!writes ? 'No photos, files or links were sent here.' : 'Photos, files and links that are sent here will be listed here too.'}</Text>}</>}
    {back && <Text size={2} tone="mut">{`Looking back to ${monthName(back)} ${back.slice(0, 4)}. Older ones are still coming.`}</Text>}
    {large && <Large chat={chat.id} line={large.line} file={large.file!.id} onForward={(line) => { open(null); send(line); }} onClose={() => open(null)} />}
    {sending && <ChatPick title="Forward" onSend={(to, words) => forward([sending], to, words)} onClose={() => send('')} />}</>;
}
/** The newest few, and the rest when they're asked for. */
function Some({ title, all, most = 4, children }: { title: string; all: One[]; most?: number; children: (all: One[]) => ComponentChildren }) {
  const [n, set] = useState(most); return <div><Label>{title}</Label><Stack gap={2}>{children(all.slice(0, n))}{all.length > n && <Button wide onClick={() => set(n < 24 ? 24 : n + 48)}>{`Show more ${title.toLowerCase()}`}</Button>}</Stack></div>;
}
/** One file, saved when it's pressed, however many others are on their way. */
function AFile({ of: { line, file }, when, end }: { of: One; when: string; end: ComponentChildren }) {
  const f = file!, [busy, set] = useState(false), here = useRef(true); useEffect(() => () => { here.current = false; }, []);
  return <Thing wrap glyph="file" title={f.name ?? 'A file'} detail={busy ? 'Saving it' : `${sizeName(f.size)}, ${when}`} onOpen={() => { if (busy) return; set(true); void save(line, f.id).then(() => { if (here.current) set(false); }); }} end={end} />;
}
/** One photo. A film isn't fetched to be drawn small: it's as it was when it was sent, and comes when it's opened. */
function Photo({ of: { line, file }, when, onOpen }: { of: One; when: string; onOpen(): void }) {
  const f = file!, film = f.kind === 'video', src = usePhoto(film ? '' : line, film ? '' : f.id); return <TalkPhotos items={[{ id: f.id, src: film ? '' : src, alt: f.alt || `${film ? 'Film' : 'Photo'} from ${when}`, tiny: f.tiny, film, secs: f.secs, said: online.value ? undefined : 'This photo hasn’t been opened here. It’ll come when you’re back online.' }]} onOpen={onOpen} />;
}

/* ---- how it is for you, and for everyone ---- */
type Quiet = Quieten | 'no' | 'until';
function Quieter({ chat }: { chat: Chat }) {
  const c = useNow(), all = quietFor(chat, c).filter((q) => q.is !== 'off'), is: Quiet = all.find((q) => q.on)?.is ?? (typeof chat.quiet === 'number' ? 'until' : chat.only === 'none' ? 'always' : 'no'), until = typeof chat.quiet === 'number' ? chat.quiet : 0, day = dayAt(c.zone, until);
  const put = useLatest((v: Quiet) => setChat(chat.id, quietFor(chat, nowHere()).find((q) => q.is === v)?.to ?? { quiet: null, only: null }));
  return <div><Label>Quieten</Label><Stack gap={2}><Select<Quiet> label="Quieten" hideLabel value={is} onChange={(v) => { if (v !== is && v !== 'until') put.put(v); }} hint={is === 'no' ? undefined : is === 'named' ? 'You’re told when someone mentions you or answers you.' : 'Messages still come. You aren’t told about them.'}
    options={[{ value: 'no', label: 'No' }, ...(is === 'until' ? [{ value: 'until' as const, label: `Until ${day === c.today ? '' : `${dayShort(day, c.today)} at `}${timeAt(c.zone, until)}` }] : []), ...all.map((q) => ({ value: q.is, label: q.label }))]} /><Trouble of={put.error} /></Stack></div>;
}
type Days = '0' | '1' | '7';
function Fades({ chat }: { chat: Chat }) {
  const put = useLatest((v: Days) => fade(chat.id, (Number(v) || null) as 1 | 7 | null)), is = put.shown ?? String(chat.fade ?? 0) as Days;
  return <div><Label>Go sooner, once they’re read</Label><Stack gap={2}><Text size={2} tone="mut">{`Messages here go ${chatDays} days after they’re sent, for everyone. They can go sooner, once they’ve been read.`}</Text><Choice<Days> label="Go sooner, once they’re read" value={is} onChange={(v) => { if (v !== is) put.put(v); }} options={[{ value: '0', label: 'No' }, { value: '1', label: 'After a day' }, { value: '7', label: 'After a week' }]} />
    <Text size={2} tone="mut">{is === '0' ? 'Everyone in it will see if you change this.' : `What’s said from now on goes ${is === '1' ? 'a day' : 'a week'} after it’s read. Everyone in it will see you changed this.`}</Text><NeedsConnection>Changing this needs a connection.</NeedsConnection><Trouble of={put.error} /></Stack></div>;
}

/* ---- what a group's called, and its picture ---- */
function Rename({ chat, onClose }: { chat: Chat; onClose(): void }) {
  const [name, set] = useState(chat.name), [none, need] = useState(false), does = useDoing(), now = name.trim(), save = async () => { if (!now) return need(true); if (now === chat.name) return onClose(); if ((await does.run(() => rename(chat.id, now))).ok) { onClose(); say(`It’s called ${now} now, for everyone in it`); } };
  return <Sheet title="Change its name" onClose={onClose} footer={<><Trouble of={does.error} /><NeedsConnection /><Button kind="go" disabled={!!does.busy || !online.value} onClick={() => { void save(); }}>Save</Button></>}><Field label="What’s it called?" value={name} onInput={(v) => { set(v); need(false); }} maxLength={60} hint="Everyone in it sees the new name." error={none ? 'Give it a name.' : undefined} onEnter={() => { void save(); }} /></Sheet>;
}
function Picture({ chat, onClose }: { chat: Chat; onClose(): void }) {
  const does = useDoing(), put = async (f: File) => { if ((await does.run(() => picture(chat.id, f))).ok) { onClose(); say('Everyone in it has the new picture'); } };
  return <Sheet title="Change its picture" onClose={onClose} footer={<><Trouble of={does.error} /><NeedsConnection /><FileButton kind="go" glyph="image" accept="image/*" disabled={!!does.busy || !online.value} onPick={([f]) => { if (f) void put(f); }}>{does.busy ? 'Sending it' : 'Choose a picture'}</FileButton></>}><Line gap={3}><Avatar size="large" id={chat.id} name={chat.name} src={chat.avatar ?? undefined} group /><Text>The middle of it is used, in a round. Everyone in the group sees it.</Text></Line></Sheet>;
}
