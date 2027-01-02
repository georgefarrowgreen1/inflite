// What a chat can do besides words in its box, over the app's own page for it (./chat.tsx): all there is to do with one message, what else can be sent, what's waiting to go, and looking
// through it. Each is a sheet of the web's, made of the same pieces as the web's own page (../screens/chat), which the app shows as one of its own. Fetched once one of them is wanted.
import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { Banner, Button, Check, Field, Line as Side, Linkify, Option, Options, Row, Rows, Sheet, Stack, TalkCard, Text, say as pass } from '@inflite/ui';
import { askFiles } from '@inflite/ui/more/ask-files.ts';
import { changeLater, drop, edit, forward, hide, later, draft as keep, mark, mine, redraft, retry, say as send, search, takeBack, useTalk, type Card, type Chat, type Draft, type Found, type Later, type Line, type More, type Put } from '../chat/index.ts';
import { failed, useItem } from '../data.ts';
import { Trouble, useDoing } from '../parts/doing.tsx';
import { detailOf, glyphOf, hrefOf } from '../parts/kinds.ts';
import { nowHere, useNow } from '../parts/now.ts';
import { useSettled } from '../parts/pick.tsx';
import { canRecord } from '../parts/record.ts';
import { LOOKS, REACTIONS } from '../parts/talk.ts';
import { count } from '../parts/words.ts';
import { MakeCard, Shared } from '../screens/chat/cards.tsx';
import { PickWhen, Waits } from '../screens/chat/later.tsx';
import { FromLibrary } from '../screens/chat/library.tsx';
import { Details, copy, told } from '../screens/chat/message.tsx';
import { Files, Going, Large, UNREAD, UNREAD_ONCE, putsOf, save } from '../screens/chat/photos.tsx';
import { ChatPick } from '../screens/chat/pick.tsx';
import { Block, Report } from '../screens/chat/report.tsx';
import { Safety } from '../screens/chat/safety.tsx';
import { Sure } from '../screens/chat/sure.tsx';
import { Played, Recording } from '../screens/chat/voice.tsx';
import { Everyone } from '../screens/chat/who.tsx';
import { LETTERS, atSaid, bareLink, canEdit, copied, first, insteadSaid, isOut, itemIn, lineSaid, moved } from '../screens/chat/words.ts';
import { ChatsAway } from '../parts/chats.tsx';

/** Which of them: a message, by its id, changing what it says, or picking several from it; what else to send, with what's in the app's box and what it answers; what's to be sent later; looking through it; or what's wrong here, and who. */
export type Wanted = { is: 'one' | 'edit' | 'several'; line: string } | { is: 'send'; re?: string } | { is: 'later' | 'find' | 'who' | 'away' } | { is: 'safety' | 'block' | 'report'; account: string };
export interface MoreProps { chat: Chat; want: Wanted; /** goes to a message in the thread */ onAt: (line: string) => void; onClose: () => void }
/** (the most there are in one, as the web's box has it) */
const MOST = 10;

/** Chats can't be reached at all: why, and what puts it right. */
export const Away = ({ onClose }: { onClose: () => void }) => <Sheet title="Your chats" onClose={onClose}><ChatsAway whole /></Sheet>;
export function ChatMore({ chat, want, onAt, onClose }: MoreProps) {
  const [now, set] = useState(want), talk = useTalk(chat.id, now.is === 'one' || now.is === 'edit' || now.is === 'several' ? now.line : undefined);
  switch (now.is) {
    case 'one': { const l = talk.lines.find((x) => x.id === now.line || x.was === now.line); return l ? <One of={l} chat={chat} shut={!!chat.over || talk.who.state === 'wrong' || chat.people.some((p) => p.keyChanged)} onAnswer={() => set({ is: 'send', re: l.id })} onAt={onAt} onClose={onClose} /> : talk.chat === undefined || talk.older?.waiting ? <Sheet title="This message" onClose={onClose}><Text live>Opening it</Text></Sheet> : <Sheet title="This message" onClose={onClose}><Text>That message isn’t here any more.</Text></Sheet>; }
    case 'edit': { const l = talk.lines.find((x) => x.id === now.line || x.was === now.line); return l ? <Words title="Edit it" t={l.body?.t ?? ''} at={l.body?.at} yes="Save" onYes={(to) => edit(l.id, to)} onClose={onClose} /> : <Sheet title="Edit it" onClose={onClose}><Text live>{talk.chat === undefined || talk.older?.waiting ? 'Opening it' : 'That message isn’t here any more.'}</Text></Sheet>; }
    case 'several': return <Several chat={chat} lines={talk.lines} older={talk.older} newer={talk.newer} from={now.line} onClose={onClose} />;
    case 'send': return <Say chat={chat} re={now.re} draft={talk.draft} lines={talk.lines} onOne={(line) => set({ is: 'one', line })} onClose={onClose} />;
    case 'later': return <AllLater all={talk.later} onClose={onClose} />; case 'find': return <Find chat={chat} onAt={onAt} onClose={onClose} />; case 'who': return <Everyone chat={chat} who={talk.who} onClose={onClose} />;
    case 'away': return <Away onClose={onClose} />; case 'safety': return <Safety account={now.account} onClose={onClose} />; case 'block': return <Block account={now.account} name={chat.name} onClose={onClose} />; case 'report': return <Report account={now.account} chat={chat.id} onClose={onClose} />;
  }
}

/* ---- one message ---- */
type Doing = { is: 'large'; file: string } | { is: 'forward' | 'edit' | 'back' | 'hide' | 'details' | 'report' } | null;
/** All of it, and everything there is to do with it. */
function One({ of: l, chat, shut, onAnswer, onAt, onClose }: { of: Line; chat: Chat; shut: boolean; onAnswer: () => void; onAt: (line: string) => void; onClose: () => void }) {
  const clock = useNow(), [doing, set] = useState<Doing>(null), off = () => set(null), group = chat.kind === 'group', called = first(chat.name), b = l.body, t = b?.t, out = isOut(l), g = l.going, once = l.files.filter((f) => f.once), plain = { ...l, files: l.files.filter((f) => !f.once && f.kind !== 'voice') }, voice = l.files.filter((f) => f.kind === 'voice' && !f.once), keeps = l.files.filter((f) => !f.once && !f.gone), link = t && !b?.at && !b?.re ? bareLink(t, location.origin) : null, item = itemIn(link?.path), its = l.marks.find((m) => m.mine)?.mark.r;
  const row = (title: string, glyph: Parameters<typeof Option>[0]['glyph'], onOpen: () => void) => <Option key={title} title={title} glyph={glyph} onOpen={onOpen} />;
  return <><Sheet title={l.mine ? 'Your message' : `${first(l.name)}’s message`} onClose={onClose}><Stack>
    <Text size={2} tone="mut">{[out ? '' : atSaid(l.at, clock), b?.fwd && 'Forwarded', l.edited && !l.not && 'Edited'].filter(Boolean).join('. ')}</Text>
    {b?.re && <Options><Option title={`Answering: ${b.re.t}`} glyph="reply" onOpen={() => { const to = b.re!.id; onClose(); onAt(to); }} /></Options>}
    {l.not ? <Text>{`${insteadSaid(l)}.${l.not === 'locked' ? ` It was locked for a key this device hasn’t got, as what was said before your account key was made is. ${l.mine ? '' : `If it matters, ask ${first(l.name)} to send it again.`}` : ''}`.trim()}</Text> : item ? <Thing id={item} href={link!.path!} /> : t ? <Text><Linkify text={t} /></Text> : null}
    {!l.not && <>{plain.files.length > 0 && <Files of={plain} onOpen={(file) => { if (!plain.files.find((f) => f.id === file)?.gone) set({ is: 'large', file }); }} />}{voice.map((f) => <Played key={f.id} of={l} file={f} />)}{b?.card && <Shared of={l} chat={chat} />}
      {/* (opening one is the once, and the app would be keeping a picture of it: it waits where it is, and isn't used up) */}
      {once.map((f) => <TalkCard key={f.id} glyph={f.kind === 'video' ? 'video' : 'image'} title={`${f.kind === 'video' ? 'Video' : 'Photo'}${f.seen ? ', seen' : ', to see once'}`} detail={f.seen ? undefined : f.gone ? 'It’s gone' : l.mine ? 'It goes when they close it' : 'This app can’t show it yet. It hasn’t been used up: open InFlite in a web browser to see it.'} />)}</>}
    {g?.state === 'stopped' && <Banner tone="bad" action={<Side gap={1}><Button onClick={() => { void told(retry(l.id)); }}>Try again</Button><Button onClick={() => { void told(drop(l.id)); onClose(); }}>{out ? 'Delete' : 'Leave it as it was'}</Button></Side>}>{g.why === 'key' ? 'Waiting: check it’s them' : g.why === 'who' ? 'Waiting: check who’s here' : g.said ?? 'InFlite couldn’t take it.'}</Banner>}
    {l.can.mark && !shut && <Side gap={1}>{REACTIONS.map(([r, name]) => <Button key={r} kind={its === r ? 'on' : undefined} label={`${r} ${name}`} onClick={() => { void told(mark(l.id, { r: its === r ? undefined : r })); }}>{r}</Button>)}</Side>}
    <Options>{l.can.mark && !shut && !out ? row('Answer', 'reply', onAnswer) : null}{t ? row('Copy', 'file', () => copy(t)) : null}{l.can.forward && !out ? row('Forward', 'forward', () => set({ is: 'forward' })) : null}{canEdit(l) && !shut && !out ? row('Edit', 'edit', () => set({ is: 'edit' })) : null}
      {keeps.length ? row(keeps.length > 1 ? `Save all ${keeps.length}` : 'Save', LOOKS.save, () => { void (async () => { for (const f of keeps) if (!await save(l.id, f.id)) return; })(); }) : null}{!l.not && !out ? row('Details', 'clock', () => set({ is: 'details' })) : null}{!l.mine && l.not !== 'back' ? row('Report', LOOKS.report, () => set({ is: 'report' })) : null}
      {l.can.back && !out ? row('Take back', 'undo', () => set({ is: 'back' })) : null}{out ? row('Don’t send it', 'bin', () => { void told(drop(l.id), 'It won’t be sent'); onClose(); }) : row('Delete for me', 'bin', () => set({ is: 'hide' }))}</Options></Stack></Sheet>
    {doing?.is === 'large' && <Large chat={chat.id} line={l.id} file={doing.file} onForward={() => set({ is: 'forward' })} onClose={off} />}{doing?.is === 'forward' && <ChatPick title="Forward" onSend={async (to, words) => { await forward([l.id], to, words || undefined); }} onClose={off} />}{doing?.is === 'details' && <Details of={l} chat={chat} onClose={off} />}{doing?.is === 'report' && <Report account={l.by} chat={chat.id} line={l} onClose={off} />}
    {doing?.is === 'edit' && <Words title="Edit it" t={t ?? ''} at={b?.at} yes="Save" onYes={(to) => edit(l.id, to)} onClose={off} />}
    {doing?.is === 'back' && <Sure here title="Take this back?" yes="Take it back" keep="Keep it" onYes={() => takeBack(l.id)} onDone={onClose} onClose={off}>It goes from everyone’s chat. They may have seen it already.</Sure>}
    {doing?.is === 'hide' && <Sure here title="Delete this for you?" yes="Delete it" keep="Keep it" onYes={() => hide([l.id])} onDone={onClose} onClose={off}>{`It goes from your devices, and can’t be brought back. ${group ? 'Everyone else' : called} still has it.`}</Sure>}</>;
}
/** Several at once, as the web's page has them in its own thread: the newest first, from the one that was held. */
/** More of what's been said, either way. */
const Further = ({ of, label }: { of: More | undefined; label: string }) => of ? <Button disabled={of.waiting} onClick={() => of.get()}>{of.error ? 'The rest can’t be reached just now. Try again' : label}</Button> : null;
function Several({ chat, lines, older, newer, from, onClose }: { older: More | undefined; newer: More | undefined; chat: Chat; lines: Line[]; from: string; onClose: () => void }) {
  const clock = useNow(), [on, set] = useState<ReadonlySet<string>>(new Set([from])), [doing, go] = useState<'forward' | 'hide' | null>(null), off = () => go(null), all = lines.filter((l) => !l.happened && !isOut(l)), many = all.filter((l) => on.has(l.id)), n = many.length, words = copied(many, clock), one = n === 1;
  const turn = (id: string) => (yes: boolean) => set((was) => { const next = new Set(was); if (yes) next.add(id); else next.delete(id); return next; });
  return <><Sheet title={`${n} chosen`} onClose={onClose} footer={<><Button disabled={!n} onClick={() => go('hide')}>Delete for me</Button><Button disabled={!words} onClick={() => { copy(words); onClose(); }}>Copy</Button><Button disabled={!n || many.some((l) => !l.can.forward)} onClick={() => go('forward')}>Forward</Button></>}>
      <Stack><Further of={newer} label="Later messages" /><Rows>{[...all].reverse().map((l) => { const says = lineSaid(l, mine.value?.account); return <Row key={l.id} lead={<Check label={says} on={on.has(l.id)} onChange={turn(l.id)} />} title={says} detail={`${l.mine ? 'You' : l.name}, ${atSaid(l.at, clock)}`} onOpen={() => turn(l.id)(!on.has(l.id))} />; })}</Rows><Further of={older} label="Earlier messages" /></Stack></Sheet>
    {doing === 'forward' && <ChatPick title={one ? 'Forward' : `Forward ${n} messages`} onSend={async (to, more) => { await forward(many.map((l) => l.id), to, more || undefined); onClose(); }} onClose={off} />}
    {doing === 'hide' && <Sure here title={one ? 'Delete this for you?' : `Delete these ${n} for you?`} yes={one ? 'Delete it' : 'Delete them'} keep={one ? 'Keep it' : 'Keep them'} onYes={() => hide(many.map((l) => l.id))} onDone={onClose} onClose={off}>{`${one ? 'It goes' : 'They go'} from your devices, and can’t be brought back. ${chat.kind === 'group' ? 'Everyone else' : first(chat.name)} still has ${one ? 'it' : 'them'}.`}</Sure>}</>;
}
/** Something in InFlite, as that thing when they can open it. */
function Thing({ id, href }: { id: string; href: string }) { const { item, waiting } = useItem(id), { zone, now } = useNow(); return item ? <TalkCard glyph={glyphOf(item)} title={item.title || 'Untitled'} detail={detailOf(item, zone, now)} href={hrefOf(item)} /> : <TalkCard glyph="link" title="Something in InFlite" detail={waiting ? 'Opening it' : 'You can’t open it, or it isn’t there any more'} href={href} />; }
/** What it says, to be changed. `at`: who's named in it, and where, which goes along as the words round them change, as in the web's own box. */
type To = Pick<Draft, 't' | 'at'>;
function Words({ title, t, at, yes, onYes, onClose }: { title: string; t: string; at?: Draft['at']; yes: string; onYes: (to: To) => Promise<unknown>; onClose: () => void }) {
  const [now, set] = useState({ v: t, at: at ?? [] }), { v } = now, does = useDoing(), over = v.length - LETTERS, go = async () => { if (!v.trim() || over > 0) return; if (v === t || (await does.run(() => onYes({ t: v, ...(now.at.length ? { at: now.at } : {}) }))).ok) onClose(); };
  return <Sheet title={title} onClose={onClose} footer={<Button kind="go" disabled={!v.trim() || over > 0 || !!does.busy} onClick={() => { void go(); }}>{yes}</Button>}><Stack><Field label="What it says" rows={4} value={v} onInput={(to) => set((was) => ({ v: to, at: moved(was.at, was.v, to) }))} error={over > 0 ? `That’s ${count(over, 'letter')} too long.` : undefined} /><Trouble of={does.error} /></Stack></Sheet>;
}

/* ---- something to send ---- */
/** What goes with their words, or by itself. It's the same draft the box has: what's put in here is there when they come back to it, here or on the web. */
function Say({ chat, re: answers, draft, lines, onOne, onClose }: { chat: Chat; re?: string; draft: Draft; lines: Line[]; onOne: (line: string) => void; onClose: () => void }) {
  const id = chat.id, [t, write] = useState(draft.t), [files, put] = useState<Put[]>(draft.files ?? []), [re, answer] = useState(answers ?? draft.re), [open, show] = useState<'event' | 'times' | 'note' | 'place' | 'library' | 'when' | 'record' | 'which' | null>(null), does = useDoing(), off = () => show(null), group = chat.kind === 'group', busy = !!does.busy;
  // (what was being written comes a moment after the chat does)
  const touched = useRef(false); useEffect(() => { if (touched.current) return; write(draft.t); put(draft.files ?? []); if (!answers) answer(draft.re); }, [draft]);
  const own = <T,>(f: (x: T) => void) => (x: T) => { touched.current = true; f(x); }, type = own(write), setFiles = own(put), setRe = own(answer);
  const now = useRef<Draft>({ t: '' }); now.current = { t, ...(re ? { re } : {}), ...(files.length ? { files } : {}), ...(t === draft.t && draft.at?.length ? { at: draft.at } : {}) }; const gone = useRef(false), save = () => { if (!touched.current || gone.current) return; void keep(id, now.current).then(() => redraft(id), (e: unknown) => pass(failed(e).message)); };
  useEffect(() => { const w = setTimeout(save, 400); return () => clearTimeout(w); }, [t, files, re]); useEffect(() => () => save(), []);
  const over = t.length - LETTERS, some = !!t.trim() || files.length > 0, over_ = over > 0 ? `That’s ${count(over, 'letter')} too long. Send it in two.` : undefined, it = re ? lines.find((l) => l.id === re) : undefined, cards = ([['event', 'An event', 'day'], ['times', 'Find a time', 'clock'], ['note', 'A note', 'note'], ['place', 'A place', 'locate']] as const);
  const go = async (f: (d: Draft) => Promise<unknown>, done?: string) => { if (!some || over > 0) return; if ((await does.run(() => f(now.current))).ok) { gone.current = true; await keep(id, { t: '' }).catch(() => {}); redraft(id); if (done) pass(done); onClose(); } };
  /** What goes as soon as it's made. What's being written stays for another time, and isn't an answer any more. */
  const straight = async (what: { card: Card } | { files: Put[] }) => {
    if ((await does.run(() => send(id, { t: '', ...(re ? { re } : {}), ...what }))).ok) { if (re) { gone.current = true; const rest = { ...now.current }; delete rest.re; await keep(id, rest).catch(() => {}); redraft(id); } onClose(); }
    else if ('files' in what) { off(); setFiles([...files, ...what.files].slice(0, MOST)); } };
  const add = (as?: 'once' | 'file') => () => askFiles((all) => { void (async () => {
    const { puts, said } = putsOf(all, { had: files.length, ...(as === 'file' ? { as } : as === 'once' ? { once: true } : {}) }), good: Put[] = []; if (said) pass(said); for (const p of puts) { if (p.kind === 'photo') try { (await createImageBitmap(p.file)).close(); } catch { pass(p.once ? UNREAD_ONCE : UNREAD); continue; } good.push(p); } if (good.length) { touched.current = true; put((was) => [...was, ...good].slice(0, MOST)); }
  })(); });
  if (open === 'record') return <Sheet title="A recording" onClose={off}><Recording onDone={(p) => { void straight({ files: [p] }); }} onClose={off} /></Sheet>;
  if (open === 'which') return <Sheet title="Which message?" onClose={off}><Options>{lines.filter((l) => !l.happened).slice(-30).reverse().map((l) => <Option key={l.id} title={lineSaid(l, mine.value?.account)} detail={`${l.mine ? 'You' : l.name}${isOut(l) ? '' : `, ${atSaid(l.at, nowHere())}`}`} onOpen={() => onOne(l.id)} />)}</Options></Sheet>;
  return <><Sheet title={re ? 'Answer' : 'Send something'} onClose={onClose} footer={<><Button disabled={!some || busy || over > 0} onClick={() => show('when')}>Send later</Button><Button kind="go" disabled={!some || busy || over > 0} onClick={() => { void go((d) => send(id, d)); }}>{busy ? 'Sending' : 'Send'}</Button></>}><Stack>
    {re && <Banner action={<Button onClick={() => setRe(undefined)}>Don’t answer it</Button>}>{`Answering ${!it ? 'an earlier message' : it.mine ? 'yourself' : first(it.name)}${it ? `: ${lineSaid(it, mine.value?.account)}` : ''}`}</Banner>}
    {files.length > 0 && <><Going all={files} onChange={setFiles} /><Options>{files.map((f) => <Option key={f.id} title={`Take out ${f.name ?? (f.kind === 'photo' ? 'the photo' : f.kind === 'video' ? 'the film' : f.kind === 'voice' ? 'the recording' : 'the file')}`} glyph="close" onOpen={() => setFiles(files.filter((x) => x.id !== f.id))} />)}</Options></>}
    <Field label={files.length ? 'Say something with it' : group ? 'Message' : `Message ${first(chat.name)}`} rows={3} value={t} onInput={type} error={over_} autoFocus={!!answers} /><Trouble of={does.error} />
    <Options>{files.length < MOST ? <Option title="Photos or films" glyph="image" onOpen={add()} /> : null}{!files.length ? <Option title="A photo to be seen once" glyph="eye" onOpen={add('once')} /> : null}{files.length < MOST ? <Option title="A file" glyph="file" onOpen={add('file')} /> : null}{files.length < MOST ? <Option title="From your Library" glyph="library" onOpen={() => show('library')} /> : null}{canRecord() ? <Option title="A recording" glyph="mic" onOpen={() => show('record')} /> : null}{cards.map(([is, title, glyph]) => <Option key={is} title={title} glyph={glyph} onOpen={() => show(is)} />)}
      {!re && lines.some((l) => !l.happened) ? <Option title="Answer, react to or change a message" glyph="reply" onOpen={() => show('which')} /> : null}</Options></Stack></Sheet>
    {open === 'library' && <FromLibrary room={MOST - files.length} onDone={(all) => { off(); setFiles([...files, ...all].slice(0, MOST)); }} onClose={off} />}{open === 'when' && <PickWhen onPick={(due) => { const at = atSaid(due, nowHere()); void go((d) => later(id, d, due), `It’ll go ${/^\d\d:/.test(at) ? 'at ' : ''}${at}`); }} onClose={off} />}{open && open !== 'library' && open !== 'when' && <MakeCard is={open} onDone={(card) => { off(); void straight({ card }); }} onClose={off} />}</>;
}
/** What's waiting to go, each with what can be done with it. */
function AllLater({ all, onClose }: { all: Later[]; onClose: () => void }) {
  const [one, set] = useState<Later | null>(null); return <><Sheet title="To be sent later" onClose={onClose}>{all.length ? <Waits all={all} onChange={set} /> : <Text>Nothing’s waiting to be sent.</Text>}</Sheet>{one && <Words title="Change what it says" t={one.body?.t ?? ''} yes="Save" at={one.body?.at} onYes={(what) => changeLater(one.id, { what })} onClose={() => set(null)} />}</>;
}

/* ---- looking through it ---- */
function Find({ chat, onAt, onClose }: { chat: Chat; onAt: (line: string) => void; onClose: () => void }) {
  const clock = useNow(), [q, set] = useState(''), [got, have] = useState<{ q: string; all: Found[] } | null>(null), [wrong, no] = useState(''), asked = useSettled(q.trim(), 200), gone = chat.over === 'left';
  useEffect(() => { let on = true; no(''); if (asked.length < 2) { have(null); return; } void search(asked.slice(0, 100), chat.id).then((all) => { if (on) have({ q: asked, all }); }, (e: unknown) => { if (on) { have(null); no(failed(e).message); } }); return () => { on = false; }; }, [asked, chat.at]);
  const all: ComponentChildren = got?.all.map((f) => <Row key={f.msg} title={f.sub} detail={atSaid(f.at, clock)} onOpen={() => { onClose(); onAt(f.msg); }} />);
  return <Sheet title="Search this chat" onClose={onClose}><Stack>{gone ? <Text>You’ve left this group, so it can’t be looked through.</Text> : <Field label="What was said" type="search" value={q} onInput={set} maxLength={100} autoFocus />}<Text size={2} tone={wrong ? 'bad' : 'mut'} live>{gone ? '' : wrong || (!q.trim() ? 'Chats are looked through on this device.' : q.trim().length < 2 ? 'Type a little more.' : !got ? 'Looking' : !got.all.length ? 'Nothing here says that.' : count(got.all.length, 'message'))}</Text>{got && got.all.length > 0 && <Rows>{all}</Rows>}</Stack></Sheet>;
}
