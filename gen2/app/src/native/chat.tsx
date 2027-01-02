// One chat, with a person or a group, for the app to draw. An app with the rebuilt pages has it whatever state it's in, with all that can be sent from it (./chat-deep.tsx). For one from before, only what's open on this device, and only while it's as it should be: anything else is the web's own
// page (../screens/chat/open.tsx), and so is whatever has a `?` after its address. Only `?write`, which Reply on a notification has, is this page as well, with the cursor in its box.
// In an app that draws every page (`whole()`) it's always this page: what's wrong is said in place of the box, with what to do about it, and a `?` is done here (in an app before 14, as this is. With the rebuilt pages it's chat-deep.tsx that does): `at` is a message to go to,
// `see` everything about one (chat-more.tsx), `say` words for the box, `find` looks through it. One it doesn't know is nothing.
import { useEffect, useRef, useState } from 'preact/hooks';
import { say as pass } from '@inflite/ui';
import { chats, draft as keep, drop, forward, here as looks, hide, keywarn, lookAgain, mark, mine, read, readBy, redraft, retry, say as send, standing, takeBack, useTalk, usePhoto, type Card, type Chat as Of, type Line, type Talk } from '../chat/index.ts';
import { oneEmoji } from '../chat/body.ts';
import { home } from '../chat/home.ts';
import { load, online, seen } from '../data.ts';
import { unblock, useBlocked } from '../parts/chats-here.tsx';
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
import { at as where, go, plain } from '../router.ts';
import { quietly, wholeOf } from './bits.ts';
import type { Wanted } from './chat-more.tsx';
import { canOf, chatPaper, insteadOf, plainOne } from './chat-paper.ts';
import { ChatDeep, useDeep, type Deeper, type Own } from './chat-deep.tsx';
import { ask } from '../native.ts';
import { deep14, glassy, marked, whole } from './here.ts';
import { isShut } from './locks.ts';
import type { Does, Maker, MakerProps } from './made.ts';
import { sendPic } from './run.tsx';
import { SayIt } from './say-it.tsx';
import { small } from './small.ts';
import type { Part } from './paper.ts';
import { Till, sheet } from './till.tsx';
import { Not, picOf, tried, usePaper, useStrip, useShellSaid } from './wires.tsx';

/** How many messages at first, and how many more each time; and of how many photos the app's given a picture. */
const FEW = 60, PICS = 20, /** (each is opened and made small on this page) */ MOST_PICS = 120, /** and of how many of the newest invitations their own day is looked at */ ASKS = 8;
const Chat: Maker = (p) => deep14() ? <ChatDeep {...p} talking={Talking} /> : <Before {...p} />;
const Before: Maker = (p) => whole() ? <Always {...p} /> : <Plain {...p} />;
const Plain: Maker = (p) => {
  const asked = Object.keys(p.query).some((k) => k !== 'write'), all = home.value === 'here' ? chats.value : null, c = all?.find((x) => x.id === p.id), here = home.value === null || home.value === 'here' && !all && (standing.value === 'opening' || standing.value === 'ready'), ok = c && c.kind === (p.at.startsWith('/people/group/') ? 'group' : 'friend') && !asked;
  return ok ? <Talking key={c.id} {...p} chat={c} /> : <Not say={p.say} wait={here && !asked} />;
};
/** What's wrong with reaching them at all, as ../parts/chats.tsx says it, and what puts it right: its own button, in a sheet. */
const opens = (way: string): { id: string; label: string } | undefined => way === 'open' ? { id: 'away', label: 'Open them' } : way === 'setup' ? { id: 'away', label: 'Make my key' } : way === 'password' ? { id: 'away', label: 'Bring them' } : way === 'again' ? { id: 'away', label: 'Try again' } : undefined;
/** Whatever state it's in. (While chats are in the older InFlite there's nothing here to say, and that page is read.) */
const Always: Maker = (p) => {
  const all = home.value === 'here' ? chats.value : null, kind = p.at.startsWith('/people/group/') ? 'group' : 'friend', c = all?.find((x) => x.id === p.id && x.kind === kind), stands = standingSaid(standing.value, online.value, false);
  if (c) return <Talking key={c.id} {...p} chat={c} />; if (home.value !== 'here') return <Not say={p.say} wait={home.value === null} />; if (all) return <Gone key={p.id} {...p} group={kind === 'group'} />;
  return <Shut {...p} stands={stands} />;
};
const UP = { up: { href: '/people', label: 'People' } };
function Shut({ say, stands }: MakerProps & { stands: ReturnType<typeof standingSaid> }) {
  const act = stands && opens(stands.way); usePaper(say, { title: 'Chat', look: 'plain', ...UP, ...(stands ? { parts: [{ id: 'away', k: 'none', title: stands.title, text: stands.text, glyph: 'lock', ...(act ? { acts: [act] } : {}) }] } : { waiting: true, parts: [] }) }, { away: () => more(undefined, { is: 'away' }) }); return null;
}
/** No chat by that address: it's an older one's, which the page under this puts right (../screens/chat.tsx), or there isn't one any more. */
function Gone({ id, say, group }: MakerProps & { group: boolean }) {
  const { chat } = useTalk(id!); usePaper(say, chat !== null ? { title: 'Chat', look: 'plain', ...UP, waiting: true, parts: [] } : { title: 'Chat', look: 'plain', ...UP, parts: [{ id: 'gone', k: 'none', title: group ? 'You’re not in this group' : 'You can’t chat with them now', text: group ? 'You left it, or it isn’t there any more.' : 'They’ve left InFlite, or one of you ended the chat. You can ask them again from People.', glyph: 'chat', acts: [{ id: 'people', label: 'Go to People', href: '/people' }] }] }); return null;
}
/** Whatever else there is to do here, in a sheet over it, fetched as it's wanted. `then`: it's been shut. (Chats may have locked while it was coming, or they've gone somewhere else: then it's for nobody, and what a chat's made of would be over a page that isn't locked.) */
function more(chat: Of | undefined, want: Wanted, onAt: (line: string) => void = () => {}, then: () => void = () => {}): void {
  const from = plain(where.peek().path); void tried(() => load(() => import('./chat-more.tsx'))).then((x) => { if (!x.ok || isShut('chats') || plain(where.peek().path) !== from) return then(); const { Away, ChatMore } = x.got; sheet((shut) => { const off = () => { shut(); then(); }; return <Till shut={off}>{chat ? <ChatMore chat={chat} want={want} onAt={onAt} onClose={off} /> : <Away onClose={off} />}</Till>; }); });
}
/** Gives the app one photo, once it's been opened here; and as large as can be sent once they've pressed it, to be looked at. (Not while Chats are locked: then the app's told nothing of them, and has it once they're open.) */
function Pic({ line, file, id, large, on }: { line: string; file: string; id: string; large: boolean; on: (id: string) => void }) { const src = usePhoto(line, file), shut = isShut('chats'); useEffect(() => { if (src && !shut) { sendPic(id, src); on(id); } }, [src, shut]); useEffect(() => { if (src && large && !shut) void larger(id, src).catch(() => {}); }, [src, large, shut]); return null; }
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

/** `deeper`: an app with the rebuilt pages, and what its own page is told (./chat-deep.tsx). Without it, one that draws every page has the rest of it in sheets over it (`sheets`: ./chat-more.tsx). The two are never both here. */
export type TalkingProps = MakerProps & { chat: Of; deeper?: Deeper };
function Talking({ at, query, say, shows, chat, deeper }: TalkingProps) {
  // (a message further back is the address's own with the rebuilt pages, `line`, and is read on from there. Before them it's `spot`, and what's shown ends at it)
  const id = chat.id, clock = useNow(), new4 = whole(), sheets = new4 && !deeper, line = deeper && query.at || undefined, [spot, aim] = useState<string>(), base = useTalk(id), there = useTalk(id, line ?? spot), i = spot ? there.lines.findIndex((l) => l.id === spot || l.was === spot) : -1, talk: Talk = line || spot ? { ...there, draft: base.draft, later: base.later, who: base.who, lines: i < 0 ? there.lines : there.lines.slice(0, i + 1) } : base;
  const hue = useHue(), blocked = useBlocked(), shell = useShellSaid(at), [most, show] = useState(FEW), [had, have] = useState<ReadonlySet<string>>(new Set()), [back, put] = useState<string>(), [large, see] = useState<string>(), [days, know] = useState<Record<string, Then>>({}), holds = marked(), late = useLate(base.who.state === 'looking', 1500), looking = seen.value && !isShut('chats');
  // (drawn once its words are open, or it'd be drawn twice)
  const drawn = useRef(false), slow = useLate(!drawn.current, 500), opening = talk.chat === undefined || !!line && !talk.lines.length || !drawn.current && !slow && (talk.lines.some((l) => l.not === 'opening') || !!talk.coming && chat.unread > 0); if (!opening) drawn.current = true;
  const from = useRef<string | undefined>(undefined); if (talk.chat && !from.current && !talk.coming) from.current = (chat.unread ? newOf(talk.lines, chat.unread) : undefined) ?? talk.newFrom;
  const stands = standingSaid(standing.value, online.value, true), shut = !!stands && stands.way !== 'again' && stands.way !== 'none', every = sheets ? insteadOf(chat, base, blocked, { late, online: online.value }) : undefined, ok = deeper ? true : new4 ? !!talk.chat : !shut && plainOne(chat, talk, blocked, { mine: keywarn.value.mine, late, re: holds });
  // (all of an app with the rebuilt pages: where in the chat they are, what's in place of the box, and what goes with the words. `keeps` and the rest are this page's own)
  const own = useRef<Own>({ text: () => '', keeps: async () => {}, re: () => undefined }).current, d = useDeep(deeper, { chat, talk, query, at, blocked, late, opening, shows, me: mine.value?.account, own });
  // (as the web's own page has it: while it's what they're looking at, at its foot, where the app opens it. An app from before never says it isn't there, and one that does has a moment to)
  const [foot, stand] = useState(!away.has(id)); useEffect(() => () => { away.delete(id); }, []);
  // (the newest few are seen from the foot, which is where the app opens it. One further up is what it ends at, with a way back to the newest, as nothing in the app can go to one in the middle)
  const goesTo = sheets ? query.at : undefined, lost = !!spot && i < 0 && there.chat !== undefined && !there.older?.waiting; useEffect(() => { if (!lost) return; pass('That message isn’t here any more.'); aim(undefined); }, [lost]);
  useEffect(() => { if (!goesTo || base.chat === undefined || !shows) return; const n = base.lines.findIndex((l) => l.id === goesTo || l.was === goesTo); aim(n >= 0 && n >= base.lines.length - 6 ? undefined : goesTo); go(at, { replace: true }); }, [goesTo, base.chat === undefined, shows]);
  const last = talk.lines.findLast((l) => !isOut(l)), upto = last && shows && looking && foot && !spot && ok && !opening && !talk.newer && !d?.later && (chat.unread || chat.again) ? last.at : undefined; useEffect(() => { if (upto === undefined) return; const t = setTimeout(() => { void read(id, upto).catch(() => {}); }, 250); return () => clearTimeout(t); }, [upto, chat.unread, chat.again]);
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
  // (before the rebuilt pages, whose own is in chat-deep.tsx: what's been put in the draft away from the app's box, in a sheet or on the page under this one, is what the box has next)
  const anew = () => { typed.had.clear(); typed.now = undefined; redraft(id); }, opened = async (want: Wanted, t?: string) => { if (t !== undefined && t !== talk.draft.t && !(await tried(() => keeps(t))).ok) { put(''); setTimeout(() => put(t), 50); return; } put(undefined); if (t) given.current = t; anew(); more(chat, want, aim, anew); };
  const sees = sheets && shows ? query.see : undefined, finds = sheets && shows && !!query.find, brought = sheets && shows ? query.say : undefined, ready = base.chat !== undefined; useEffect(() => { if (!ready || !sees && !finds) return; go(at, { replace: true }); void opened(sees ? { is: 'one', line: sees } : { is: 'find' }); }, [sees, finds, ready]);
  // (the page under this one puts them in its own box, after whatever's there, and keeps that. Only if it hasn't are they put there here, so they're never there twice)
  const latest = useRef(base); latest.current = base; useEffect(() => { const words = brought?.trim(); if (!words || !ready) return; anew(); const t = setTimeout(() => { const { t: had } = latest.current.draft; if (!had.includes(words)) void keep(id, { ...latest.current.draft, t: had.trim() ? `${had}\n${words}` : words }).then(anew, () => {}); else anew(); go(at, { replace: true }); }, 1500), soon = setTimeout(anew, 1200); return () => { clearTimeout(t); clearTimeout(soon); }; }, [brought, ready]);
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
      const was = typed.now ?? talk.draft.t, to = reNow.current; sending.current = true; /* (what it answers goes with it, and comes back with the words if it couldn't: theirs, and not that of whatever they've begun to answer meanwhile) */ if (to) answers(undefined); const { re: _, ...kept } = talk.draft, withs = sheets && !!(kept.files?.length || kept.card), went = await tried(() => send(id, { ...(withs ? kept : {}), t, ...(to ? { re: to } : {}), ...(more?.files?.length ? { files: more.files } : {}), ...(more?.at?.length ? { at: more.at } : {}) })); sending.current = false; const next = typed.since; typed.since = undefined;
      if (!went.ok) { more?.back(); /* (but once they've typed more, those words are in the app's box, and what it says they answer is so) */ const all = next ? `${t}\n${next}` : t; if (!next || !reNow.current) answers(to); void keeps(all).catch(() => {}); return again(all); } typed.had.add(was).add(t).add(talk.draft.t); typed.now = given.current = ''; put(undefined);
      // (what was being written on another device, or on the web's page, was in the app's box: it's been sent, or it was taken out)
      if (withs) { const re = reNow.current; typed.now = next; await keep(id, { t: next ?? '', ...(re ? { re } : {}) }).catch(() => {}); redraft(id); return; }
      if (more?.files?.length || was && !t.trim().startsWith(was.trim())) await keep(id, { t: '' }).catch(() => {});
      if (next || reNow.current) void keeps(next ?? '').catch(() => {}); else redraft(id);
    },
    // (an app from before doesn't say it. What's typed while the last is on its way is kept once that's gone)
    'say:typed'(t = '') { d?.typed(t); if (sending.current) { typed.since = t; return; } if (t === typed.now) return; void keeps(t).catch(() => {}); if (t) looks(id, true, true); },
    foot(v) { if (v === 'off') away.add(id); else away.delete(id); stand(v !== 'off'); },
    // (what's been typed goes with them, and is given back if it couldn't be kept. An app from before says nothing of it)
    async whole(t) { if (sheets) return opened({ is: 'send' }, t); if (t !== undefined && t !== talk.draft.t && !(await tried(() => keeps(t))).ok) { put(''); setTimeout(() => put(t), 50); return; } put(undefined); go(wholeOf(at)); },
    ...(!sheets ? {} : { newest: () => aim(undefined), later: () => void opened({ is: 'later' }), away: () => more(undefined, { is: 'away' }), here: () => more(chat, { is: 'who' }), again: () => tried(async () => { await lookAgain(id); if (latest.current.who.state === 'wrong') pass('It still doesn’t match.'); }),
      unblock: () => tried(async () => { const them = chat.people[0]; if (them) await unblock(them.account, chat.name); }) } satisfies Does),
  };
  if (sheets) for (const p of [...chat.people, ...base.who.unknown]) { does[`safety:${p.account}`] = () => more(chat, { is: 'safety', account: p.account }); does[`report:${p.account}`] = () => more(chat, { is: 'report', account: p.account }); }
  for (const l of talk.lines) if (l.going?.state === 'stopped') { does[`retry:${l.id}`] = () => tried(() => retry(l.id)); does[`drop:${l.id}`] = () => tried(() => drop(l.id)); }
  const cards = opening || !ok || !new4 ? [] : shown.filter(asks).slice(-ASKS);
  if (new4) for (const l of shown) { const c = asks(l); if (c?.is === 'event') { for (const w of ['yes', 'maybe', 'no'] as const) does[`${w}:${l.id}`] = () => answerTo(l, c, w); /* (what's said twice is taken back) */ const its = l.marks.find((m) => m.mine)?.mark.say; if (its) does[`back:${l.id}`] = () => answerTo(l, c, its); } else if (c?.is === 'times') does[`keep:${l.id}`] = () => keepTime(c); }
  // (only what was offered: canOf. What can't be undone the app's asked about already)
  const over = (l: Line, made: Parameters<typeof sheet>[0]) => () => { if (l.body) sheet(made); }, /* (come back to with `write` still on it, it'd bring the keyboard up again) */ page = (l: Line, what: 'edit' | 'pick') => () => { /* (a sheet over this one, in an app that draws every page) */ if (sheets) return more(chat, { is: what === 'pick' ? 'several' : 'edit', line: l.id }, aim); if (query.write) go(at, { replace: true }); go(`${chatHref(id, chat.kind === 'group', l.id)}&do=${what}`); };
  /** What's being answered is kept with the words as they are now; but not while some are on their way, as those would be put back. */
  const replies = (to: string | undefined) => { answers(to); if (!sending.current) void keeps(typed.now ?? talk.draft.t).catch(() => {}); };
  if (holds) {
    does['answer:off'] = () => replies(undefined);
    for (const l of shown) { const all: Does = {
      mark: (r = '') => r && !oneEmoji(r) ? undefined : tried(() => mark(l.id, { r: r || undefined })), answer: () => replies(l.id), on: over(l, (shut) => <ChatPick title="Send on" onSend={(to, words) => forward([l.id], to, words || undefined)} onClose={shut} />), plan: over(l, (shut) => <SayIt said={{ text: l.body!.t!, at: l.at }} over={{}} also={[]} onClose={shut} />),
      save: async () => { for (const f of keepable(l)) if (!await save(l.id, f.id)) return; }, take: () => tried(() => takeBack(l.id)), hide: async () => { if ((await tried(() => hide([l.id]))).ok && reNow.current === l.id) replies(undefined); }, drop: async () => { if ((await tried(() => drop(l.id))).ok) pass('It won’t be sent'); }, edit: d ? () => d.change(l) : page(l, 'edit'), pick: page(l, 'pick'),
      details: over(l, (shut) => <Details of={l} chat={chat} onClose={shut} />), report: () => sheet((shut) => <Report account={l.by} chat={id} line={l} onClose={shut} />) }; for (const what of canOf(l, !!(d?.notice ?? every))) if (all[what]) does[`${what}:${l.id}`] = all[what]; }
  }
  for (const x of pics) does[`see:${x.line}`] = () => see(x.id);
  // (chats can't be reached at all: with a button, where something can be done about it)
  const way = sheets && stands ? opens(stands.way) : undefined, outOf: Part[] = way && stands && online.value ? [{ id: 'standing', k: 'note', text: `${stands.title}. ${stands.text}`, acts: [way] }] : quietly('standing', stands && online.value && `${stands.title}. ${stands.text}`);
  useStrip(say, 'shore', opening ? undefined : !ok ? null : { ...(writes ? { focus: 'say' } : {}), ...chatPaper({ chat, talk, newest: base.lines, clock, me: mine.value?.account, home: location.origin, most, newFrom: from.current, ...(every ? { instead: every } : {}), ...(spot ? { back: true } : {}), readBy, photo: (_, file) => had.has(`chat:${file}`) ? `chat:${file}` : undefined, face: (l) => { const pic = picOf(l.avatar ?? undefined); return { id: hue(l.by), ...(pic ? { pic } : {}) }; },
    ...(d ? { deep: d.paper } : {}), text: back ?? given.current, ...(holds ? { marked: true, ...(re ? { re } : {}) } : {}), glass: glassy(), whole: new4, day: (line) => days[line], top, notes: [...shell, ...(deeper ? deeper.notes : outOf)] }) }, does);
  return <>{d?.draws}{cards.map((l) => <Day key={l.id} of={l} on={(i, then) => know((was) => ({ ...was, [i]: then }))} />)}{pics.map((x) => <Pic key={x.id} {...x} large={large === x.id} on={(i) => have((was) => was.has(i) ? was : new Set([...was, i]))} />)}</>;
}
export default Chat;
