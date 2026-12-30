// One chat, with a person or a group, for the app to draw. Only what's open on this device, and only while it's as it should be: anything else is the web's own
// page (../screens/chat/open.tsx), and so is whatever has a `?` after its address: a message to go to, words to put in the box, or `?whole` for the page itself.
import { useEffect, useRef, useState } from 'preact/hooks';
import { say as pass } from '@inflite/ui';
import { chats, draft as keep, drop, keywarn, mine, read, readBy, retry, say as send, standing, useTalk, usePhoto, type Card, type Chat as Of, type Line } from '../chat/index.ts';
import { home } from '../chat/home.ts';
import { online, seen } from '../data.ts';
import { useBlocked } from '../parts/chats-here.tsx';
import { useNow } from '../parts/now.ts';
import { standingSaid } from '../parts/talk.ts';
import { count } from '../parts/words.ts';
import { answerTo, keepTime, useLooks } from '../screens/chat/cards.tsx';
import { useHue } from '../screens/chat/who.tsx';
import { LETTERS, isOut, newOf } from '../screens/chat/words.ts';
import { go } from '../router.ts';
import { quietly, wholeOf } from './bits.ts';
import { chatPaper, plainOne } from './chat-paper.ts';
import { ask } from '../native.ts';
import { glassy, whole } from './here.ts';
import type { Does, Maker, MakerProps } from './made.ts';
import { sendPic } from './run.tsx';
import { small } from './small.ts';
import { Not, picOf, tried, useStrip, useShellSaid } from './wires.tsx';

/** How many messages at first, and how many more each time; and of how many photos the app's given a picture. */
const FEW = 60, PICS = 20, /** and of how many of the newest invitations their own day is looked at */ ASKS = 8;
const Chat: Maker = (p) => {
  const all = home.value === 'here' ? chats.value : null, c = all?.find((x) => x.id === p.id), here = home.value === null || home.value === 'here' && !all && (standing.value === 'opening' || standing.value === 'ready'), ok = c && c.kind === (p.at.startsWith('/people/group/') ? 'group' : 'friend') && !Object.keys(p.query).length;
  return ok ? <Talking key={c.id} {...p} chat={c} /> : <Not say={p.say} wait={here && !Object.keys(p.query).length} />;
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

function Talking({ at, say, shows, chat }: MakerProps & { chat: Of }) {
  const id = chat.id, clock = useNow(), talk = useTalk(id), hue = useHue(), blocked = useBlocked(), shell = useShellSaid(at), [most, show] = useState(FEW), [had, have] = useState<ReadonlySet<string>>(new Set()), [back, put] = useState<string>(), [large, see] = useState<string>(), [days, know] = useState<Record<string, Then>>({}), new4 = whole(), late = useLate(talk.who.state === 'looking', 1500), looking = seen.value;
  // (drawn once its words are open, or it'd be drawn twice)
  const drawn = useRef(false), slow = useLate(!drawn.current, 500), opening = talk.chat === undefined || !drawn.current && !slow && talk.lines.some((l) => l.not === 'opening'); if (!opening) drawn.current = true;
  const from = useRef<string | undefined>(undefined); if (talk.chat && !from.current) from.current = (chat.unread ? newOf(talk.lines, chat.unread) : undefined) ?? talk.newFrom;
  const stands = standingSaid(standing.value, online.value, true), shut = !!stands && stands.way !== 'again' && stands.way !== 'none', ok = !shut && plainOne(chat, talk, blocked, { mine: keywarn.value.mine, late });
  // (as the web's own page has it: while it's what they're looking at, open at its foot, as the app opens it)
  const last = talk.lines.findLast((l) => !isOut(l)); useEffect(() => { if (last && shows && looking && ok && !opening && !talk.newer && (chat.unread || chat.again)) void read(id, last.at).catch(() => {}); }, [last?.at, shows, looking, ok, opening, !talk.newer, chat.unread, chat.again]);
  const pics = opening || !ok ? [] : talk.lines.slice(-most).flatMap((l) => l.not ? [] : l.files.filter((f) => f.kind === 'photo' && !f.once && !f.gone).slice(0, 1).map((f) => ({ line: l.id, file: f.id, id: `chat:${f.id}` }))).slice(-PICS);
  // (one person's face is as it is on People)
  const one = chat.kind === 'friend' ? chat.people[0] : undefined, itsPic = picOf(chat.avatar ?? one?.avatar ?? undefined), top = { id: one ? hue(one.account) : id, ...(itsPic ? { pic: itsPic } : {}) };
  const does: Does = {
    earlier: () => { if (talk.lines.length < most + FEW) talk.older?.get(); show(most + FEW); },
    async say(t = '') {
      if (!t.trim()) return; /* (the app's box empties as soon as it's sent, so it has to be given it anew, even if it's just what it was given before) */ const over = t.length - LETTERS, again = () => { setTimeout(() => put(t), 50); }; put(''); if (over > 0) { again(); return pass(`That’s ${count(over, 'letter')} too long. Send it in two.`); }
      const was = talk.draft.t; if (!(await tried(() => send(id, { t }))).ok) return again(); put(undefined);
      // (what was being written on another device, or on the web's page, was in the app's box: it's been sent, or it was taken out)
      if (was && !t.trim().startsWith(was.trim())) void keep(id, { t: '' }).catch(() => {});
    },
    // (what's been typed goes with them, and is given back if it couldn't be kept. An app from before says nothing of it)
    async whole(t) { if (t !== undefined && t !== talk.draft.t && !(await tried(() => keep(id, { ...talk.draft, t }))).ok) { put(''); setTimeout(() => put(t), 50); return; } put(undefined); go(wholeOf(at)); },
  };
  for (const l of talk.lines) if (l.going?.state === 'stopped') { does[`retry:${l.id}`] = () => tried(() => retry(l.id)); does[`drop:${l.id}`] = () => tried(() => drop(l.id)); }
  const cards = opening || !ok || !new4 ? [] : talk.lines.slice(-most).filter(asks).slice(-ASKS);
  if (new4) for (const l of talk.lines.slice(-most)) { const c = asks(l); if (c?.is === 'event') { for (const w of ['yes', 'maybe', 'no'] as const) does[`${w}:${l.id}`] = () => answerTo(l, c, w); /* (what's said twice is taken back) */ const its = l.marks.find((m) => m.mine)?.mark.say; if (its) does[`back:${l.id}`] = () => answerTo(l, c, its); } else if (c?.is === 'times') does[`keep:${l.id}`] = () => keepTime(c); }
  for (const x of pics) does[`see:${x.line}`] = () => see(x.id);
  useStrip(say, 'shore', opening ? undefined : !ok ? null : chatPaper({ chat, talk, clock, me: mine.value?.account, home: location.origin, most, newFrom: from.current, readBy, photo: (_, file) => had.has(`chat:${file}`) ? `chat:${file}` : undefined, face: (l) => { const pic = picOf(l.avatar ?? undefined); return { id: hue(l.by), ...(pic ? { pic } : {}) }; },
    ...(back === undefined ? {} : { text: back }), glass: glassy(), whole: new4, day: (line) => days[line], top, notes: [...shell, ...quietly('standing', stands && online.value && `${stands.title}. ${stands.text}`)] }), does);
  return <>{cards.map((l) => <Day key={l.id} of={l} on={(i, then) => know((was) => ({ ...was, [i]: then }))} />)}{pics.map((x) => <Pic key={x.id} {...x} large={large === x.id} on={(i) => have((was) => was.has(i) ? was : new Set([...was, i]))} />)}</>;
}
export default Chat;
