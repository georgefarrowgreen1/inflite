// One chat, with a person or a group, for the app to draw. An app with the rebuilt pages has it whatever state it's in, with all that can be sent from it (./chat-deep.tsx). For one from before, only what's open on this device, and only while it's as it should be: anything else is the web's own
// page (../screens/chat/open.tsx), and so is whatever has a `?` after its address: a message to go to, words to put in the box, or `?whole` for the page itself. Only `?write`, which Reply
// on a notification has, is this page as well, with the cursor in its box.
import { useEffect, useRef, useState } from 'preact/hooks';
import { say as pass } from '@inflite/ui';
import { chats, draft as keep, drop, forward, here as looks, hide, keywarn, mark, mine, read, readBy, redraft, retry, say as send, standing, takeBack, useTalk, usePhoto, type Card, type Chat as Of, type Line } from '../chat/index.ts';
import { oneEmoji } from '../chat/body.ts';
import { home } from '../chat/home.ts';
import { online, seen } from '../data.ts';
import { useBlocked } from '../parts/chats-here.tsx';
import { useNow } from '../parts/now.ts';
import { chatHref, standingSaid } from '../parts/talk.ts';
import { count } from '../parts/words.ts';
import { answerTo, keepTime, useLooks } from '../screens/chat/cards.tsx';
import { Details } from '../screens/chat/message.tsx';
import { save } from '../screens/chat/photos.tsx';
import { ChatPick } from '../screens/chat/pick.tsx';
import { Report } from '../screens/chat/report.tsx';
import { useHue } from '../screens/chat/who.tsx';
import { LETTERS, isOut, keepable, newOf } from '../screens/chat/words.ts';
import { go } from '../router.ts';
import { quietly, wholeOf } from './bits.ts';
import { canOf, chatPaper, plainOne } from './chat-paper.ts';
import { ChatDeep, useDeep, type Deeper, type Own } from './chat-deep.tsx';
import { ask } from '../native.ts';
import { deep14, glassy, marked, whole } from './here.ts';
import { isShut } from './locks.ts';
import type { Does, Maker, MakerProps } from './made.ts';
import { sendPic } from './run.tsx';
import { SayIt } from './say-it.tsx';
import { small } from './small.ts';
import { sheet } from './till.tsx';
import { Not, picOf, tried, useStrip, useShellSaid } from './wires.tsx';

/** How many messages at first, and how many more each time; and of how many photos the app's given a picture. */
const FEW = 60, PICS = 20, /** (each is opened and made small on this page) */ MOST_PICS = 120, /** and of how many of the newest invitations their own day is looked at */ ASKS = 8;
const Chat: Maker = (p) => deep14() ? <ChatDeep {...p} talking={Talking} /> : <Before {...p} />;
const Before: Maker = (p) => {
  const asked = Object.keys(p.query).some((k) => k !== 'write'), all = home.value === 'here' ? chats.value : null, c = all?.find((x) => x.id === p.id), here = home.value === null || home.value === 'here' && !all && (standing.value === 'opening' || standing.value === 'ready'), ok = c && c.kind === (p.at.startsWith('/people/group/') ? 'group' : 'friend') && !asked;
  return ok ? <Talking key={c.id} {...p} chat={c} /> : <Not say={p.say} wait={here && !asked} />;
};
/** Gives the app one photo, once it's been opened here; and as large as can be sent once they've pressed it, to be looked at. */
function Pic({ line, file, id, large, on }: { line: string; file: string; id: string; large: boolean; on: (id: string) => void }) { const src = usePhoto(line, file); useEffect(() => { if (src) { sendPic(id, src); on(id); } }, [src]); useEffect(() => { if (src && large) void larger(id, src).catch(() => {}); }, [src, large]); return null; }
/** (as many letters as the app takes for a picture) */
const LONGEST = 200_000;
async function larger(key: string, src: string): Promise<void> { for (const most of [1500, 1150, 850]) { const jpeg = await small(src, most); if (jpeg.length > LONGEST) continue; await ask('native.pic', { key, jpeg }); return; } }
type Then = { has: boolean; say: string };
/** How their own day looks when an invitation is for, as the web's card for it says. */
function Day({ of: l, on }: { of: Line; on: (id: string, then: Then) => void }) { const c = l.body?.card, at = c?.is === 'times' ? c.options.find((o) => o.id === c.settled) : undefined, then = useLooks(c?.is === 'event' ? c : c && at && c.is === 'times' ? { ...at, title: c.title } : null); useEffect(() => { on(l.id, then); }, [then.has, then.say]); return null; }
const asks = (l: Line): Card | undefined => { const c = l.not ? undefined : l.body?.card; return c?.is === 'event' || c?.is === 'times' && c.settled ? c : undefined; };
/** (as the web's own page: what's only a moment isn't worth anything) */
function useLate(is: boolean, ms: number): boolean { const [on, set] = useState(false); useEffect(() => { if (!is) return set(false); const t = setTimeout(() => set(true), ms); return () => clearTimeout(t); }, [is]); return is && on; }
/** The chats that are being read further up than their newest, while they're open: the app says so (ios/Native/Pages/ChatPage.swift), and may say it a moment before this page is back at one. */
const away = new Set<string>();

export type TalkingProps = MakerProps & { chat: Of; deeper?: Deeper };
function Talking({ at, query, say, shows, chat, deeper }: TalkingProps) {
  const id = chat.id, clock = useNow(), newest = useTalk(id), line = deeper && query.at || undefined, spot = useTalk(id, line), talk = line ? { ...spot, draft: newest.draft, later: newest.later } : newest, hue = useHue(), blocked = useBlocked(), shell = useShellSaid(at), [most, show] = useState(FEW), [had, have] = useState<ReadonlySet<string>>(new Set()), [back, put] = useState<string>(), [large, see] = useState<string>(), [days, know] = useState<Record<string, Then>>({}), new4 = whole(), holds = marked(), late = useLate(talk.who.state === 'looking', 1500), looking = seen.value && !isShut('chats');
  // (drawn once its words are open, or it'd be drawn twice)
  const drawn = useRef(false), slow = useLate(!drawn.current, 500), opening = talk.chat === undefined || !!line && !talk.lines.length || !drawn.current && !slow && (talk.lines.some((l) => l.not === 'opening') || !!talk.coming && chat.unread > 0); if (!opening) drawn.current = true;
  const from = useRef<string | undefined>(undefined); if (talk.chat && !from.current && !talk.coming) from.current = (chat.unread ? newOf(talk.lines, chat.unread) : undefined) ?? talk.newFrom;
  const stands = standingSaid(standing.value, online.value, true), shut = !!stands && stands.way !== 'again' && stands.way !== 'none', ok = deeper ? true : !shut && plainOne(chat, talk, blocked, { mine: keywarn.value.mine, late, re: holds });
  // (all of an app with the rebuilt pages: where in the chat they are, what's in place of the box, and what goes with the words. `keeps` and the rest are this page's own)
  const own = useRef<Own>({ text: () => '', keeps: async () => {}, re: () => undefined }).current, d = useDeep(deeper, { chat, talk, query, at, blocked, late, opening, shows, me: mine.value?.account, own });
  // (as the web's own page has it: while it's what they're looking at, at its foot, where the app opens it. An app from before never says it isn't there, and one that does has a moment to)
  const [foot, stand] = useState(!away.has(id)); useEffect(() => () => { away.delete(id); }, []);
  const last = talk.lines.findLast((l) => !isOut(l)), upto = last && shows && looking && foot && ok && !opening && !talk.newer && !d?.later && (chat.unread || chat.again) ? last.at : undefined; useEffect(() => { if (upto === undefined) return; const t = setTimeout(() => { void read(id, upto).catch(() => {}); }, 250); return () => clearTimeout(t); }, [upto, chat.unread, chat.again]);
  // (the cursor's been put in the box: coming back here later doesn't bring the keyboard up again)
  const writes = !!query.write && shows; useEffect(() => { if (!writes || opening || !ok) return; const t = setTimeout(() => go(at, { replace: true }), 2500); return () => clearTimeout(t); }, [writes, opening, ok]);
  // (what's written in the app's box is kept as it's written, as the web's is, and isn't given back to it as news: it'd be put over what's been typed since)
  const sending = useRef(false), typed = useRef<{ now?: string; since?: string; had: Set<string> }>({ had: new Set() }).current, given = useRef(''); if (talk.draft.t === typed.now) typed.had = new Set([talk.draft.t]); else if (!typed.had.has(talk.draft.t)) given.current = talk.draft.t;
  // (it may have been written in the web's own box since this page was last here)
  useEffect(() => { redraft(id); }, []);
  // (and so is what it answers, which is known here at once: as the kept draft has it, unless they've just begun to answer something, or stopped. Until that's been kept, and read again, it's this that's so)
  const [chose, answer] = useState<string | null>(), re = chose === undefined ? talk.draft.re : chose ?? undefined, reNow = useRef(re), keeping = useRef(0); reNow.current = re; const answers = (to: string | undefined) => { reNow.current = to; answer(to ?? null); };
  useEffect(() => { if (chose !== undefined && !keeping.current && !sending.current && (chose ?? undefined) === talk.draft.re) answer(undefined); }, [chose, talk.draft]);
  const keeps = async (t: string) => { typed.had.add(t).add(talk.draft.t); typed.now = t; keeping.current++; try { const { re: _, ...rest } = talk.draft, to = reNow.current; await keep(id, { ...rest, ...d?.with(t), t, ...(to ? { re: to } : {}) }); } finally { keeping.current--; } redraft(id); };
  own.text = () => typed.now ?? talk.draft.t; own.keeps = keeps; own.re = () => reNow.current;
  const shown = d ? talk.lines.slice(d.paper.shown.from, d.paper.shown.to) : talk.lines.slice(-most);
  const pics = opening || !ok ? [] : shown.flatMap((l) => l.not ? [] : l.files.filter((f) => f.kind === 'photo' && !f.once && !f.gone).slice(0, 1).map((f) => ({ line: l.id, file: f.id, id: `chat:${f.id}` }))).slice(-Math.min(MOST_PICS, PICS * Math.ceil(most / FEW)));
  // (one person's face is as it is on People)
  const one = chat.kind === 'friend' ? chat.people[0] : undefined, itsPic = picOf(chat.avatar ?? one?.avatar ?? undefined), top = { id: one ? hue(one.account) : id, ...(itsPic ? { pic: itsPic } : {}) };
  const does: Does = {
    ...d?.does,
    earlier: () => { if (d) return d.earlier(); if (talk.lines.length < most + FEW) talk.older?.get(); show(most + FEW); },
    async say(t = '') {
      const more = d?.take(t); if (!t.trim() && !more?.files?.length) { more?.back(); return; } /* (the app's box empties as soon as it's sent, so it has to be given it anew, even if it's just what it was given before) */ const over = t.length - LETTERS, again = (it = t) => { setTimeout(() => put(it), 50); }; put(''); if (over > 0) { again(); more?.back(); return pass(`That’s ${count(over, 'letter')} too long. Send it in two.`); }
      const was = typed.now ?? talk.draft.t, to = reNow.current; sending.current = true; /* (what it answers goes with it, and comes back with the words if it couldn't: theirs, and not that of whatever they've begun to answer meanwhile) */ if (to) answers(undefined); const went = await tried(() => send(id, { t, ...(to ? { re: to } : {}), ...(more?.files?.length ? { files: more.files } : {}), ...(more?.at?.length ? { at: more.at } : {}) })); sending.current = false; const next = typed.since; typed.since = undefined;
      if (!went.ok) { more?.back(); /* (but once they've typed more, those words are in the app's box, and what it says they answer is so) */ const all = next ? `${t}\n${next}` : t; if (!next || !reNow.current) answers(to); void keeps(all).catch(() => {}); return again(all); } typed.had.add(was).add(t).add(talk.draft.t); typed.now = given.current = ''; put(undefined);
      // (what was being written on another device, or on the web's page, was in the app's box: it's been sent, or it was taken out)
      if (more?.files?.length || was && !t.trim().startsWith(was.trim())) await keep(id, { t: '' }).catch(() => {});
      if (next || reNow.current) void keeps(next ?? '').catch(() => {}); else redraft(id);
    },
    // (an app from before doesn't say it. What's typed while the last is on its way is kept once that's gone)
    'say:typed'(t = '') { d?.typed(t); if (sending.current) { typed.since = t; return; } if (t === typed.now) return; void keeps(t).catch(() => {}); if (t) looks(id, true, true); },
    foot(v) { if (v === 'off') away.add(id); else away.delete(id); stand(v !== 'off'); },
    // (what's been typed goes with them, and is given back if it couldn't be kept. An app from before says nothing of it)
    async whole(t) { if (t !== undefined && t !== talk.draft.t && !(await tried(() => keeps(t))).ok) { put(''); setTimeout(() => put(t), 50); return; } put(undefined); go(wholeOf(at)); },
  };
  for (const l of talk.lines) if (l.going?.state === 'stopped') { does[`retry:${l.id}`] = () => tried(() => retry(l.id)); does[`drop:${l.id}`] = () => tried(() => drop(l.id)); }
  const cards = opening || !ok || !new4 ? [] : shown.filter(asks).slice(-ASKS);
  if (new4) for (const l of shown) { const c = asks(l); if (c?.is === 'event') { for (const w of ['yes', 'maybe', 'no'] as const) does[`${w}:${l.id}`] = () => answerTo(l, c, w); /* (what's said twice is taken back) */ const its = l.marks.find((m) => m.mine)?.mark.say; if (its) does[`back:${l.id}`] = () => answerTo(l, c, its); } else if (c?.is === 'times') does[`keep:${l.id}`] = () => keepTime(c); }
  // (only what was offered: canOf. What can't be undone the app's asked about already)
  const over = (l: Line, made: Parameters<typeof sheet>[0]) => () => { if (l.body) sheet(made); }, /* (come back to with `write` still on it, it'd bring the keyboard up again) */ page = (l: Line, what: 'edit' | 'pick') => () => { if (query.write) go(at, { replace: true }); go(`${chatHref(id, chat.kind === 'group', l.id)}&do=${what}`); };
  /** What's being answered is kept with the words as they are now; but not while some are on their way, as those would be put back. */
  const replies = (to: string | undefined) => { answers(to); if (!sending.current) void keeps(typed.now ?? talk.draft.t).catch(() => {}); };
  if (holds) {
    does['answer:off'] = () => replies(undefined);
    for (const l of shown) { const all: Does = {
      mark: (r = '') => r && !oneEmoji(r) ? undefined : tried(() => mark(l.id, { r: r || undefined })), answer: () => replies(l.id), on: over(l, (shut) => <ChatPick title="Send on" onSend={(to, words) => forward([l.id], to, words || undefined)} onClose={shut} />), plan: over(l, (shut) => <SayIt said={{ text: l.body!.t!, at: l.at }} over={{}} also={[]} onClose={shut} />),
      save: async () => { for (const f of keepable(l)) if (!await save(l.id, f.id)) return; }, take: () => tried(() => takeBack(l.id)), hide: async () => { if ((await tried(() => hide([l.id]))).ok && reNow.current === l.id) replies(undefined); }, drop: async () => { if ((await tried(() => drop(l.id))).ok) pass('It won’t be sent'); }, edit: d ? () => d.change(l) : page(l, 'edit'), pick: page(l, 'pick'),
      details: over(l, (shut) => <Details of={l} chat={chat} onClose={shut} />), report: () => sheet((shut) => <Report account={l.by} chat={id} line={l} onClose={shut} />) }; for (const what of canOf(l, !!d?.notice)) if (all[what]) does[`${what}:${l.id}`] = all[what]; }
  }
  for (const x of pics) does[`see:${x.line}`] = () => see(x.id);
  useStrip(say, 'shore', opening ? undefined : !ok ? null : { ...(writes ? { focus: 'say' } : {}), ...chatPaper({ chat, talk, clock, me: mine.value?.account, home: location.origin, most, newFrom: from.current, readBy, photo: (_, file) => had.has(`chat:${file}`) ? `chat:${file}` : undefined, face: (l) => { const pic = picOf(l.avatar ?? undefined); return { id: hue(l.by), ...(pic ? { pic } : {}) }; },
    ...(d ? { deep: d.paper } : {}), text: back ?? given.current, ...(holds ? { marked: true, ...(re ? { re } : {}) } : {}), glass: glassy(), whole: new4, day: (line) => days[line], top, notes: [...shell, ...(deeper ? deeper.notes : quietly('standing', stands && online.value && `${stands.title}. ${stands.text}`))] }) }, does);
  return <>{d?.draws}{cards.map((l) => <Day key={l.id} of={l} on={(i, then) => know((was) => ({ ...was, [i]: then }))} />)}{pics.map((x) => <Pic key={x.id} {...x} large={large === x.id} on={(i) => have((was) => was.has(i) ? was : new Set([...was, i]))} />)}</>;
}
export default Chat;
