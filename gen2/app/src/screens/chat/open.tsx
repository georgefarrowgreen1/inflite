// A conversation, open: who it's with, what's been said, and the box to answer in. What's said about it is about.tsx, at /about after its address.
// `query.at` is a message to go to, and `query.say` puts words in the box without ever sending them, and `query.write` puts the cursor there: Reply on a notification. `query.find` begins looking through it.
// `query.do`, with `at`, begins changing that message (`edit`) or picking several from it (`pick`), for the iPhone app's own page of a chat (../../native/chat.tsx), which shows again once it's done and not before: gone somewhere else in the chat, there's only `do`. Nothing else in `do` is ever done: anybody can send somebody a link.
import { chatDays } from '@inflite/client';
import type { ComponentChildren } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { Avatar, Banner, Button, ChatHead, ChatPane, DayMark, Empty, JumpDown, Line as Side, Menu, NewLine, RoundButton, Sheet, TalkGroup, TalkThread, TalkTyping, Text, Waiting, say, type MenuItem, type TalkHold } from '@inflite/ui';
import { chats, forward, here, hide, mine, read, readBy, takeBack, useTalk, type Chat, type Line, type Report as Told } from '../../chat/index.ts';
import { online, seen, useRoute } from '../../data.ts';
import { isShut } from '../../native/locks.ts';
import { AddToGroup, ChatsAway } from '../../parts/chats.tsx';
import { unblock, useBlocked } from '../../parts/chats-here.tsx';
import { Trouble, useDoing } from '../../parts/doing.tsx';
import { useNow } from '../../parts/now.ts';
import { underApp } from '../../parts/under-app.ts';
import { LOOKS, chatHref, markOf } from '../../parts/talk.ts';
import { listOf, timeAt } from '../../parts/words.ts';
import { back, go, useTitle, type ScreenProps } from '../../router.ts';
import { Compose, boxHere, type Changing } from './compose.tsx';
import { Details, Message, copy, type Want } from './message.tsx';
import { Large, Once } from './photos.tsx';
import { ChatPick } from './pick.tsx';
import { Block, Report } from './report.tsx';
import { Safety } from './safety.tsx';
import { SearchChat } from './search.tsx';
import { Sure } from './sure.tsx';
import { Everyone, NotMatching, Top, WhoRead, useHue } from './who.tsx';
import { answerSaid, canEdit, copied, first, happenedSaid, isOut, newOf, pieces, standsSaid } from './words.ts';

/** What's open over it. */
type Doing = { is: 'back' | 'hide' | 'details' | 'why' | 'read'; of: Line } | { is: 'hideAll' | 'forward'; ids: string[] } | { is: 'large'; line: string; file: string } | { is: 'once'; of: Line; file: string } | { is: 'safety' | 'block'; account: string } | { is: 'report'; account: string; why?: Told['why']; line?: Line } | { is: 'everyone' | 'add' } | null;
/** They went from one chat to the next by key, so the next one's box has the cursor. */
let onwards = false;

export default function Open({ params, query }: ScreenProps) { const c = chats.value?.find((x) => x.id === params.id); return c ? <Talking key={c.id} chat={c} query={query} /> : null; }

function Talking({ chat, query }: { chat: Chat; query: Record<string, string> }) {
  const id = chat.id, group = chat.kind === 'group', path = chatHref(id, group), clock = useNow(), me = mine.value?.account, at = query.at;
  // (the box follows the newest of it whatever's being looked at, and going back there is at once)
  const base = useTalk(id), talk = useTalk(id, at), { lines, who } = talk, { data } = useRoute('people.list', {}, { fresh: 60e3 }), them = chat.people[0], changed = chat.over ? [] : chat.people.filter((p) => p.keyChanged);
  const hue = useHue(), person = group || !them ? undefined : data?.people.find((p) => p.account === them.account), called = first(chat.name);
  const [foot, setFoot] = useState({ at: false, far: false }), hold = useRef<TalkHold | null>(null), [re, setRe] = useState(chat.draft ? base.draft.re : undefined), [changing, change] = useState<Changing>(), [doing, set] = useState<Doing>(null), [picked, pick] = useState<string[] | null>(null), [searching, search] = useState(!!query.find);
  useTitle(chat.name);

  // (what `do` began goes on wherever they go in the chat meanwhile, so it's still in the address. And where this was come to from the chat itself that's one step back: put in this one's place there'd be two of it, and Back would seem to do nothing)
  const wants = query.do === 'edit' || query.do === 'pick' ? query.do : undefined, busy = !!changing || !!picked, leave = () => { if ((history.state as { from?: string } | null)?.from === path) back(); else go(path, { replace: true }); }, away = () => { if (wants && busy) go(`${path}?do=${wants}`, { replace: true }); else leave(); };

  /* ---- what's drawn: once its words are open, or it'd be drawn twice ---- */
  const view = at ?? '', [late, setLate] = useState<string>(), [slow, setSlow] = useState(false), drawn = useRef<string | undefined>(undefined), newLine = useRef<string | null | undefined>(null),
    // (what's new is all here before it's settled where that begins, as it's counted from the end: sooner, it'd be put at something older, or all be read at the foot without being seen. One message that's gone to needn't wait for it)
    unsure = newLine.current === null && !slow && !!base.chat && !!base.coming && chat.unread > 0, soon = drawn.current !== view && late !== view && lines.some((l) => l.not === 'opening'), opening = talk.chat === undefined || soon || unsure && !at || !!at && !lines.length; if (!opening) drawn.current = view;
  useEffect(() => { const t = setTimeout(() => setLate(view), 500); return () => clearTimeout(t); }, [view]); useEffect(() => { const t = setTimeout(() => setSlow(true), 2000); return () => clearTimeout(t); }, []);
  const shown = (l: Line) => !!at && (l.id === at || l.was === at), aim = lines.find(shown)?.id, lost = !!at && talk.chat !== undefined && !talk.older?.waiting && !aim;
  // (it's a moment between being found and being here)
  useEffect(() => { if (!lost) return; const t = setTimeout(() => { say(talk.older?.error ? 'That message can’t be reached just now.' : 'That message isn’t here any more.'); away(); }, 700); return () => clearTimeout(t); }, [lost, at]);
  // (it's found once, from the end of the chat, and kept while they're here. `newFrom` may still be where it was the last time, for a moment)
  const upto = useRef(0); if (newLine.current === null && base.chat && !unsure) { newLine.current = chat.unread && !base.coming ? newOf(base.lines, chat.unread) ?? base.newFrom : undefined; const n = base.lines.find((l) => l.id === newLine.current); upto.current = n ? n.at - 1 : base.lines.findLast((l) => !isOut(l))?.at ?? 0; }
  const newFrom = newLine.current ?? undefined;
  const newest = useRef(false), toNewest = () => { if (!at) return hold.current?.foot(); newest.current = true; away(); };
  useLayoutEffect(() => { if (!at && newest.current && !opening) { newest.current = false; hold.current?.foot(); } });

  /* ---- being here, and having read it ---- */
  /* (behind its cover it isn't being looked at, and nothing that comes has been read) */ const looking = seen.value && !isShut('chats'), hid = underApp.value, last = lines.findLast((l) => !isOut(l));
  useEffect(() => { if (!looking || chat.over) return; here(id, true); const t = setInterval(() => here(id, true), 45e3); return () => { clearInterval(t); here(id, false); }; }, [id, looking, !chat.over]);
  // (under the app's own page it's that one they're reading: ../../native/chat.tsx)
  useEffect(() => { if (!last || opening || !looking || hid || !foot.at || talk.newer) return; upto.current = last.at; if (chat.unread || chat.again) void read(id, last.at).catch(() => {}); }, [last?.at, opening, looking, hid, foot.at, !talk.newer, chat.unread, chat.again]);
  const fresh = newLine.current === null ? chat.unread : base.lines.filter((l) => !l.mine && !l.happened && !l.not && l.at > upto.current).length;

  /* ---- what can be done ---- */
  const blocked = useBlocked(), gone = !group && !!them && blocked.has(them.account), lift = useDoing(), cannot = !!chat.over || gone || changed.length > 0 || who.state === 'wrong', write = () => { requestAnimationFrame(() => requestAnimationFrame(() => boxHere()?.focus())); };
  const doIt = (what: Want, of: Line) => { switch (what) {
    case 'answer': change(undefined); search(false); setRe(of.id); /* (this is the page that knows of it, so it's still where they are) */ if (wants) { begun.current = 'over'; go(`${path}?${at ? `at=${encodeURIComponent(at)}` : 'whole'}`, { replace: true }); } return write(); case 'edit': search(false); return change({ id: of.id, t: of.body?.t ?? '', at: of.body?.at }); case 'forward': return set({ is: 'forward', ids: [of.id] }); case 'pick': change(undefined); return pick([of.id]);
    case 'report': return set({ is: 'report', account: of.by, line: of }); default: return set({ is: what, of }); } };
  // (once, when the message is here and only if it's offered; and when that's over the chat's own address is where they are, which is the app's page again)
  const begun = useRef<'' | 'on' | 'over'>(''), its = wants && at && !opening && !begun.current ? lines.find((l) => shown(l) && l.not !== 'opening') : undefined;
  useEffect(() => {
    if (!wants) { if (begun.current === 'on') { change(undefined); pick(null); } begun.current = ''; return; } if (begun.current) return; /* (opened again where there's only `do`, there's nothing to begin) */ if (!at) return leave();
    if (!its) return; begun.current = 'on'; if (wants === 'pick' ? !isOut(its) : canEdit(its) && !isOut(its) && !cannot) doIt(wants, its);
  }, [wants, at, its?.id]);
  const was = useRef(false); useEffect(() => { const over = was.current && !busy; was.current = busy; if (over && begun.current === 'on' && wants) leave(); }, [busy]);
  const to = (line: string) => { if (!hold.current?.to(line)) go(`${path}?at=${encodeURIComponent(line)}${wants && busy ? `&do=${wants}` : ''}`, { replace: true }); };
  // (the same ones each time, so that a message is only drawn again when it's changed)
  const now = useRef({ doIt, to, unsearch: () => {}, pick: (x: string, on: boolean) => pick((all) => on ? [...all ?? [], x] : (all ?? []).filter((y) => y !== x)) }); now.current.doIt = doIt; now.current.to = to;
  const on = useRef({ onDo: (w: Want, l: Line) => now.current.doIt(w, l), onTo: (l: string) => now.current.to(l), onPick: (l: string, yes: boolean) => now.current.pick(l, yes),
    onFile: (l: Line, file: string) => { const f = l.files.find((y) => y.id === file); if (!f || f.gone || f.once && (l.mine || f.seen)) return; set(f.once ? { is: 'once', of: l, file } : { is: 'large', line: l.id, file }); } }).current;
  useLayoutEffect(() => {
    if (onwards) { onwards = false; boxHere()?.focus({ preventScroll: true }); }
    const key = (e: KeyboardEvent) => {
      const el = e.target as Element, inside = el === document.body || !!el.closest('#pane'), typing = el.matches('input, textarea, select, [contenteditable]'); if (e.defaultPrevented || e.isComposing || !inside || document.querySelector('dialog[open], [popover]:popover-open')) return;
      if (e.altKey && !e.ctrlKey && !e.metaKey && /^Arrow(Up|Down)$/.test(e.key)) { const all = chats.peek() ?? [], next = all[all.findIndex((c) => c.id === id) + (e.key === 'ArrowDown' ? 1 : -1)]; e.preventDefault(); if (next) { onwards = el.matches('textarea'); go(chatHref(next.id, next.kind === 'group')); } }
      else if (e.key === '/' && !typing && !e.ctrlKey && !e.metaKey && !e.altKey || e.key.toLowerCase() === 'f' && (e.ctrlKey || e.metaKey) && !e.shiftKey && el.closest('[role=log]')) { e.preventDefault(); search(true); }
      else if (e.key === 'Escape' && !typing) { if (picking.current) { e.preventDefault(); pick(null); } else if (finding.current) { e.preventDefault(); now.current.unsearch(); } }
    }; document.addEventListener('keydown', key, true); return () => document.removeEventListener('keydown', key, true);
  }, []);
  const canWrite = !opening || unsure; useEffect(() => { if (query.write && canWrite) write(); }, [query.write, canWrite]);
  // (there's nobody to give the cursor to when the box would bring the keyboard up: it goes back to what opened it)
  const unsearch = () => { search(false); requestAnimationFrame(() => { if (!document.activeElement || document.activeElement === document.body) document.querySelector<HTMLElement>('#pane .i-chat-head [aria-label="Search this chat"]')?.focus(); }); };
  const picking = useRef(false), finding = useRef(false); picking.current = !!picked; finding.current = searching; now.current.unsearch = unsearch;

  /* ---- the top ---- */
  const about = `${path}/about`, items: MenuItem[] = [
    { label: 'Details', glyph: 'list', href: about }, ...(person ? [{ label: `${called}’s page`, glyph: 'people' as const, href: `/people/${encodeURIComponent(person.id)}` }] : []),
    ...(group ? [{ label: 'Who’s here', glyph: 'people' as const, onPick: () => set({ is: 'everyone' }) }, ...(chat.over ? [] : [{ label: 'Add people', glyph: 'plus' as const, onPick: () => set({ is: 'add' }) }])] : them ? [{ label: 'Check it’s them', glyph: LOOKS.check, onPick: () => set({ is: 'safety', account: them.account }) }] : []),
    { label: 'Pick several', glyph: 'check', onPick: () => { change(undefined); pick([]); } }, ...(!group && them ? [{ label: 'Report', glyph: LOOKS.report, onPick: () => set({ is: 'report', account: them.account }) }, ...(gone ? [] : [{ label: `Block ${called}`, glyph: LOOKS.block, onPick: () => set({ is: 'block', account: them.account }) }])] : [])];
  const head = <ChatHead id={group ? id : them ? hue(them.account) : id} name={chat.name} src={chat.avatar ?? undefined} group={group} href={group ? about : person && `/people/${encodeURIComponent(person.id)}`} detail={<Top chat={chat} typing={talk.typing} who={who} />}
    end={<><RoundButton glyph="search" kind="plain" label="Search this chat" onClick={() => searching ? unsearch() : search(true)} /><Menu label="More for this chat" items={items} /></>} />;

  /* ---- the thread ---- */
  const newestMine = talk.newer ? undefined : lines.findLast((l) => l.mine && !l.happened && l.not !== 'back')?.id, nameOf = (account: string) => account === me ? 'You' : chat.people.find((p) => p.account === account)?.name ?? lines.find((l) => l.by === account)?.name ?? 'Someone who’s left';
  const bare = !talk.older && !lines.some((l) => !l.happened), all: ComponentChildren[] = bare && chat.fresh?.by && group ? [] : pieces(lines, clock.zone, newFrom).map((p) => {
    if (p.is === 'day') return <DayMark key={p.key}>{markOf(p.day, clock)}</DayMark>; if (p.is === 'new') return <NewLine key="new" />; if (p.is === 'note') return <DayMark key={p.key}>{happenedSaid(p.of, me)}</DayMark>;
    const a = p.lines[0]!, z = p.lines.at(-1)!, own = p.lines.find((l) => l.id === newestMine), stands = own && standsSaid(own, group, readBy(own.id), clock);
    return <TalkGroup key={p.key} mine={a.mine} who={a.mine ? undefined : group ? a.name : first(a.name)} avatar={group && !a.mine ? <Avatar id={hue(a.by)} name={a.name} src={a.avatar ?? undefined} size="small" /> : undefined} time={isOut(z) ? undefined : timeAt(clock.zone, p.at)} foot={stands || undefined} onFoot={group && own?.got ? () => set({ is: 'read', of: own }) : undefined}>
      {p.lines.map((l) => <Message key={l.id} of={l} chat={chat} answers={l.body?.re && nameOf(l.body.re.by)} shut={cannot} pick={picked ? { on: picked.includes(l.id), onChange: on.onPick } : undefined} onDo={on.onDo} onTo={on.onTo} onFile={on.onFile} />)}</TalkGroup>; });

  /* ---- the box, and what may be in its place ---- */
  const waits = useLate(who.state === 'looking', 1500), many = lines.filter((l) => picked?.includes(l.id)), words = copied(many, clock);
  const instead = picked ? <Side spread><Text strong live>{`${many.length} chosen`}</Text><Side><Button glyph="forward" disabled={!many.length || many.some((l) => !l.can.forward)} onClick={() => set({ is: 'forward', ids: many.map((l) => l.id) })}>Forward</Button><Button glyph="file" disabled={!words} onClick={() => { copy(words); pick(null); }}>Copy</Button><Button glyph="bin" disabled={!many.length} onClick={() => set({ is: 'hideAll', ids: many.map((l) => l.id) })}>Delete for me</Button><Button onClick={() => pick(null)}>Done</Button></Side></Side>
    : searching ? <SearchChat chat={id} onAt={(l) => { if (l) to(l); }} onClose={unsearch} />
    : chat.over ? <Text tone="mut">{`${chat.over === 'left' ? 'You’re not in this group any more.' : group ? 'This group has ended.' : `You and ${called} can’t chat now.`}${bare ? '' : chat.over === 'left' ? ' What was said while you were is still here.' : ' What’s been said is still here.'}`}</Text>
    : gone ? <><Banner action={<Button disabled={!!lift.busy || !online.value} onClick={() => { void lift.run(() => unblock(them!.account, chat.name)); }}>Unblock</Button>}>{`You’ve blocked ${called}. They aren’t told.`}</Banner><Trouble of={lift.error} /></>
    : changed.length ? <>{changed.map((p) => <Banner key={p.account} tone="bad" action={<Button onClick={() => set({ is: 'safety', account: p.account })}>Check it’s them</Button>}>{`${group ? p.name : called}’s key has changed, as it does on a new device. Check it’s them before you send anything.`}</Banner>)}</>
    : who.state === 'wrong' || waits ? <NotMatching chat={chat} who={who} onReport={(account) => set({ is: 'report', account, why: 'pretending' })} /> : undefined;

  const shut = () => set(null), over = () => { if (!doing) return null; switch (doing.is) {
    case 'back': return <Sure here title="Take this back?" yes="Take it back" keep="Keep it" onYes={() => takeBack(doing.of.id)} onClose={shut}>It goes from everyone’s chat. They may have seen it already.</Sure>;
    case 'hide': return <Sure here title="Delete this for you?" yes="Delete it" keep="Keep it" onYes={() => hide([doing.of.id])} onClose={shut}>{`It goes from your devices, and can’t be brought back. ${group ? 'Everyone else' : called} still has it.`}</Sure>;
    case 'hideAll': return <Sure here title={`Delete ${doing.ids.length === 1 ? 'this' : `these ${doing.ids.length}`} for you?`} yes={doing.ids.length === 1 ? 'Delete it' : 'Delete them'} keep={doing.ids.length === 1 ? 'Keep it' : 'Keep them'} onYes={async () => { await hide(doing.ids); pick(null); }} onClose={shut}>{`${doing.ids.length === 1 ? 'It goes' : 'They go'} from your devices, and can’t be brought back. ${group ? 'Everyone else' : called} still has ${doing.ids.length === 1 ? 'it' : 'them'}.`}</Sure>;
    case 'details': return <Details of={lines.find((l) => l.id === doing.of.id) ?? doing.of} chat={chat} onClose={shut} />;
    case 'why': return <Sheet title="Why can’t it be opened?" onClose={shut}><Text>{`It was locked for a key this device hasn’t got. That happens to what was said before your account key was made, or before you put a new one in its place. Nothing’s wrong with the chat, and what’s said from now on opens here. ${doing.of.mine ? '' : `If it matters, ask ${first(doing.of.name)} to send it again.`}`.trim()}</Text></Sheet>;
    case 'read': return <WhoRead of={doing.of} onClose={shut} />; case 'safety': return <Safety account={doing.account} onClose={shut} />; case 'block': return <Block account={doing.account} name={chat.name} onClose={shut} />; case 'report': return <Report account={doing.account} chat={id} why={doing.why} line={doing.line} onClose={shut} />;
    case 'everyone': return <Everyone chat={chat} who={who} onClose={shut} />; case 'add': return <AddToGroup id={id} had={chat.people.map((p) => p.account)} onClose={shut} />;
    case 'large': return <Large chat={id} line={doing.line} file={doing.file} onForward={(l) => set({ is: 'forward', ids: [l] })} onClose={shut} />; case 'once': return <Once of={doing.of} file={doing.file} onClose={shut} />;
    case 'forward': return <ChatPick title={doing.ids.length > 1 ? `Forward ${doing.ids.length} messages` : 'Forward'} onSend={async (to, words) => { await forward(doing.ids, to, words || undefined); pick(null); }} onClose={shut} />;
  } };
  return <><ChatPane head={head} bar={<>{foot.far && !opening && <JumpDown count={fresh} onGo={toNewest} />}<ChatsAway />
    <Compose chat={chat} draft={base.draft} waiting={base.later} answering={re === undefined ? undefined : { id: re, ...answerSaid(re, [...lines, ...base.lines], group, me) }} changing={changing} fill={query.say} onFilled={() => go(at ? `${path}?at=${encodeURIComponent(at)}` : path, { replace: true })} instead={instead}
      onAnswering={setRe} onDone={() => change(undefined)} onEditLast={() => { const l = base.lines.findLast((x) => x.mine && !x.happened && !isOut(x)); if (l?.body?.t && canEdit(l) && !cannot) doIt('edit', l); }} onChangeLater={(l) => change({ id: l.id, t: l.body?.t ?? '', at: l.body?.at, due: l.due })} /></>}>
    {opening ? <Waiting lines={4} label="Opening your chat" /> : <>
      {bare && <Empty title={chat.fresh ? 'Nothing’s been said yet' : `Nothing’s been said in the last ${chatDays} days`}>{!chat.fresh ? `Messages go ${chatDays} days after they’re sent.` : /* (there's no box to write in, and the bar says why) */ chat.over || gone ? undefined : group && chat.fresh.by ? `${first(nameOf(chat.fresh.by))} added you. You can read what’s said from now on.` : `What you write is sealed on this device. Only ${group ? 'the people in this group' : `you and ${called}`} can read it.`}</Empty>}
      <TalkThread key={view} label={`Messages with ${chat.name}`} count={lines.length} first={lines[0]?.id ?? ''} at={aim} place={at ? undefined : id} hold={hold} onFoot={(is, far) => setFoot({ at: is, far })} onOlder={talk.older?.get} older={talk.older && { waiting: talk.older.waiting, said: talk.older.error ? 'The rest can’t be reached just now.' : undefined }} onNewer={talk.newer?.get} newer={talk.newer && { waiting: talk.newer.waiting, said: talk.newer.error ? 'The rest can’t be reached just now.' : undefined }}>
        {all}{talk.typing.length > 0 && !chat.over && !talk.newer && <TalkTyping key="typing" who={listOf(talk.typing)} many={talk.typing.length > 1} />}</TalkThread></>}</ChatPane>{over()}</>;
}
/** True once something's been so for a while: what's only a moment isn't worth taking the box away for. */
function useLate(is: boolean, ms: number): boolean { const [on, set] = useState(false); useEffect(() => { if (!is) return set(false); const t = setTimeout(() => set(true), ms); return () => clearTimeout(t); }, [is]); return is && on; }
