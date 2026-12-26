// Conversations in words: what Chat's client gives (../chat.ts), how a message, a pigeon and a missing chat are said, and
// chats and mail put into one list of people. Pure: each is told the zone and the time.
import type { AnswerOf } from '@inflite/contract';
import { chatWaits } from './icon-count.ts';
import { HOUR, addDays, ago, cap, count, dayAt, dayName, dayShort, instantOn, listOf, monthName, timeAt } from './words.ts';

/** What stands for each of these wherever it's offered, so that it's known by it. (A lock only ever says that something's sealed.) */
export const LOOKS = { block: 'stop', report: 'flag', check: 'key', save: 'fell' } as const;

/* ---- what the client gives ---- */
export type Standing = 'opening' | 'ready' | 'offline' | 'locked' | 'unset' | 'other' | 'none' | 'away';
export interface TalkRow { id: string; kind: 'friend' | 'group'; name: string; avatar: string | null; unread: number; flying: number; pinned: boolean; at: number; keyChanged: boolean; /** '' when it's still in the air, or can't be read here; missing when it hasn't been asked for */ line?: string;
  // (these only from Chat here, ../chat/index.ts, where someone's id is their account's)
  /** everyone in it but you */ people?: { account: string; name: string; keyChanged: boolean }[]; /** whoever runs the group */ runs?: string; /** first names */ typing?: string[]; /** something's been written and not sent, and that in one line once it's known */ draft?: boolean; writing?: string; /** marked unread by hand */ again?: boolean;
  quiet?: number | 'always'; only?: 'named' | 'none'; /** it can be read, and not written in */ over?: 'ended' | 'left'; /** `wrong`: InFlite's list of who's in it isn't the group's own */ who?: 'right' | 'looking' | 'wrong' }
export interface Friend { id: string; handle: string; name: string; avatar: string | null; online: boolean; lastSeen: number | null; place?: string; keyChanged: boolean; verified: boolean; blocked: boolean; /** once chats live here */ account?: string }
export interface Group { id: string; name: string; members: { id: string; name: string }[]; muted: boolean }
export interface Request { id: string; handle: string; name: string; at: number; dir: 'in' | 'out'; /** once chats live here */ account?: string; avatar?: string | null }
export interface Mine { id: string; name: string; handle: string; avatar: string | null; pigeons: boolean }
export interface Air { id: string; chatId: string; kind: string; from: string; to: string; landsAt: number }
export interface Outgoing { id: string; chatId: string; state: 'queued' | 'sending' | 'failed' }
export interface KeyWarn { mine: boolean; friends: string[] }
export interface SearchHit { token: string; chatId: string; title: string; sub: string; at: number; /** the message, and where in `sub` it matched: only from Chat here */ msg?: string; marks?: [from: number, to: number][] }
export interface Msg {
  id: string; from: string; at: number; kind: 'text' | 'photo' | 'voice' | 'file' | 'viewonce' | 'card' | 'ask' | 'plan' | 'answer' | 'when' | 'system'; text?: string;
  flight?: { flying: boolean; sentAt: number | null; landsAt: number | null; lost: boolean; waiting: boolean; way: string | null; pigeon: string | null };
  replyTo?: string; reactions: Record<string, number>; mine?: string; read: boolean; delivered: boolean; recalled: boolean; temporary?: boolean; expires?: number; opened?: number; card?: { say?: string }; media?: { ref: string; kind: 'photo' | 'voice' | 'file'; name?: string; secs?: number };
}
export interface ChatView { id: string; kind: 'friend' | 'group'; msgs: Msg[]; older: boolean; draft?: string }
export const REACTIONS: [emoji: string, name: string][] = [['❤️', 'Love'], ['👍', 'Yes'], ['😂', 'Funny'], ['😮', 'Surprised'], ['😢', 'Sad'], ['🙏', 'Thanks']];
type Clock = { zone: string; now: number };

/* ---- one message ---- */
const lands = (at: number, { zone, now }: Clock) => { const day = dayAt(zone, at), today = dayAt(zone, now); return `${day === today ? '' : `${/^\d/.test(dayShort(day, today)) ? 'on ' : ''}${dayShort(day, today)} `}at ${timeAt(zone, at)}`; };
const PIGEONS: Record<string, string> = { swift: 'swift ', turbo: 'turbo ', rocket: 'rocket ', dumb: 'dumb ', mystery: 'mystery ', lunar: 'lunar ', lunarx: 'Lunar Express ', laser: 'laser ', orbital: 'orbital ' };
/** "swift pigeon": the kinds there are in the first generation, by the names they have there. */
export const pigeonName = (kind: string | null | undefined) => `${PIGEONS[kind ?? ''] ?? ''}pigeon`;
/** The words of a message, or what there is in place of them. `quiet`: it isn't what they wrote. */
export function saidIn(m: Msg, who: string, c: Clock): { text: string; quiet: boolean } {
  const f = m.flight, quiet = (text: string) => ({ text, quiet: true });
  if (m.recalled) return quiet(m.from === 'me' ? 'You took this back' : 'Taken back'); if (f?.lost) return quiet(m.from === 'me' ? 'This pigeon got lost on the way' : `A pigeon from ${who} got lost on the way`);
  if (f?.flying && m.from !== 'me') return quiet(f.landsAt ? `A ${pigeonName(f.pigeon)} is on its way. It lands ${lands(f.landsAt, c)}` : `A ${pigeonName(f.pigeon)} is on its way`);
  if (m.text) return { text: m.text, quiet: false }; if (m.kind === 'system') return quiet('This can’t be opened on this device'); if (m.media || m.kind === 'viewonce') return quiet('');
  return m.card?.say ? { text: m.card.say, quiet: false } : quiet('This hasn’t been opened on this device yet');
}
/** Under a message: when, and how far it's got. */
export function footOf(m: Msg, c: Clock, o: { out?: Outgoing; group?: boolean } = {}): string {
  const at = timeAt(c.zone, m.at), f = m.flight; if (m.from !== 'me') return m.expires && m.expires > c.now ? `${at}, goes ${lands(m.expires, c)}` : at;
  if (o.out?.state === 'failed') return 'Not sent'; if (o.out?.state === 'sending') return 'Sending'; if (o.out || (f?.waiting && !f.landsAt)) return 'Waiting to send'; if (m.recalled || f?.lost) return at;
  if (f?.waiting && f.landsAt) return `Goes ${lands(f.landsAt, c)}`; if (f?.flying) return f.landsAt ? `By ${pigeonName(f.pigeon)}, lands ${lands(f.landsAt, c)}` : `By ${pigeonName(f.pigeon)}`;
  return `${at}${m.kind === 'viewonce' && m.opened ? ', opened' : m.read && !o.group ? ', read' : ''}`;
}
/** Only a pigeon that's still flying, or one that hasn't set off, can be taken back: what's instant is there already. */
export const canTakeBack = (m: Msg, out?: Outgoing) => m.from === 'me' && !m.recalled && !out && !!m.flight && (m.flight.flying || (m.flight.waiting && !!m.flight.landsAt));
export interface DayOf { day: string; msgs: Msg[] }
/** Messages under the day they were sent, oldest first. */
export function byDay(msgs: Msg[], zone: string): DayOf[] {
  const out: DayOf[] = []; for (const m of msgs) { const day = dayAt(zone, m.at || Date.now()), last = out.at(-1); if (last?.day === day) last.msgs.push(m); else out.push({ day, msgs: [m] }); } return out;
}
export const markOf = (day: string, { zone, now }: Clock) => dayName(day, dayAt(zone, now));
/** What stands for a message where it's quoted. */
export const quoteOf = (m: Msg | undefined) => !m ? 'An earlier message' : m.recalled ? 'Taken back' : m.text ? m.text.replace(/\s+/g, ' ').slice(0, 120) : m.media?.kind === 'voice' ? 'A recording' : m.media?.kind === 'file' ? m.media.name ?? 'A file' : m.media || m.kind === 'viewonce' ? 'A photo' : m.card?.say ?? 'A message';
/** Names for who's in a group: "You, Maya and Tom" */
export const membersSaid = (g: Group, me?: string) => { const all = g.members.filter((m) => m.id !== me).map((m) => m.name.split(' ')[0]!); return all.length > 4 ? `You and ${count(all.length, 'other')}` : listOf(['You', ...all]); };
/** Whether someone's about, as far as they've let it be known. */
export function aboutNow(f: Friend, c: Clock): string { if (f.online) return 'Here now'; if (!f.lastSeen) return ''; const s = ago(f.lastSeen, c.now, c.zone); return `Last here ${/^\d\d:/.test(s) ? `at ${s}` : /^\d+ \w+$/.test(s) ? `on ${s}` : s.charAt(0).toLowerCase() + s.slice(1)}`; }
/** Sixty digits in twelves of five, as they're read out. */
export const digitsIn = (s: string) => s.match(/.{1,5}/g) ?? [];

/* ---- why there are no chats to show ---- */
export type Way = 'open' | 'setup' | 'password' | 'again' | 'none';
/** `here`: chats live here, and what's on this device is open: it can all be read, and what's sent waits. */
export function standingSaid(s: Standing, online: boolean, here = false): { title: string; text: string; way: Way } | null {
  if (here && online && (s === 'offline' || s === 'away')) return { title: 'Chats can’t be reached just now', text: 'What you send will wait here.', way: 'again' };
  switch (s) {
    case 'opening': case 'ready': return null;
    case 'offline': return online ? { title: 'Chats can’t be reached', text: 'You can read what’s on this device. Anything you send will wait here.', way: 'again' } : { title: 'You’re offline', text: 'You can read what’s on this device. Anything you send will wait here.', way: 'none' };
    case 'locked': return { title: 'Your chats are sealed', text: 'Confirm it’s you once on this device, and they’ll open by themselves after that.', way: 'open' };
    case 'unset': return { title: 'Chats need your account key', text: 'It keeps them readable by you and nobody else. Making one takes a moment.', way: 'setup' };
    case 'other': return { title: 'Bring your old messages', text: 'They’re locked with the password you had for InFlite before. Enter it once and they’ll open here from now on.', way: 'password' };
    case 'none': return { title: 'Chats can’t be reached', text: 'This account isn’t connected to them. Everything else about people still works.', way: 'again' };
    case 'away': return { title: 'Chats can’t be reached', text: 'They aren’t answering just now. Everything else about people still works.', way: 'again' };
  }
}

/* ---- everyone once, with chats and mail in one list ---- */
export type MailRow = AnswerOf<'mail.list'>['threads'][number];
export type Listed = AnswerOf<'people.list'>['people'][number];
/** Nothing's known against who a letter says it's from. (The older Mail doesn't say what was found, so nothing from there is.) */
export const proved = (t: Pick<MailRow, 'id' | 'labels'>) => !t.id.startsWith('g1_') && !t.labels.includes('Unverified');
/** A letter in one line, anywhere but in Mail: what it's about, and before that whether InFlite couldn't prove who it's from. */
export const letterSaid = (t: Pick<MailRow, 'subject' | 'preview' | 'labels'>, none = '') => `${t.labels.includes('Unverified') ? 'Unverified: ' : ''}${t.subject || t.preview || none}`;
export interface Conversation {
  /** the person, the group or the address it's with */ key: string; id: string; name: string; group: boolean; avatar?: string | null; /** the newest of what's between you */ via: 'chat' | 'mail'; detail: string; end: string; unread: number; at: number; href: string; pinned: boolean; /** when that's a mail: which */ letter?: MailRow;
  /** the chat there is, whichever's newest: for what can be done with it */ chat?: TalkRow; /** you've blocked them */ blocked?: boolean; /** `detail` is what's been written and not sent */ draft?: true;
}
const mailTo = (id: string) => `/people/mail/${encodeURIComponent(id)}`;
/** `msg`: the message to be at. */
export const chatHref = (id: string, group = false, msg?: string) => `/people/${group ? 'group' : 'chat'}/${encodeURIComponent(id)}${msg ? `?at=${encodeURIComponent(msg)}` : ''}`;
/** "Tom is typing", "Tom and Ada are typing" */
export const typingSaid = (who: string[]) => !who.length ? '' : who.length === 1 ? `${who[0]} is typing` : who.length < 4 ? `${listOf(who)} are typing` : `${count(who.length, 'person', 'people')} are typing`;
/** What a chat's line says: what matters most now, and otherwise the newest thing said. */
export function lineSaid(r: TalkRow, blocked = false): string { return nowSaid(r, blocked) || (r.flying && !r.line ? 'A pigeon is on its way' : r.line || (r.at ? 'A sealed message' : 'Say hello')); }
/** What comes before anything that's been said, or written and not sent. */
function nowSaid(r: TalkRow, blocked: boolean): string {
  if (blocked) return 'You’ve blocked them'; if (r.typing?.length && !r.over) return typingSaid(r.typing); if (r.who === 'wrong' && !r.over) return 'Nothing’s being sent: check who’s here';
  if (r.keyChanged && !r.over) { const who = r.kind === 'group' ? (r.people ?? []).filter((p) => p.keyChanged).map((p) => p.name.split(' ')[0]!) : []; return who.length ? `${who.length > 1 ? `${listOf(who)} have` : `${who[0]} has`} a new key: check it’s them` : 'Their key has changed'; }
  return '';
}
/** Whose chat with one person it is: by account once chats live here, where someone who's still only in the older InFlite is old_<their id there>. */
export const isWith = (r: { id: string; people?: { account: string }[]; account?: string }, p: { account?: string; gen1?: string }): boolean => { const a = r.account ?? r.people?.[0]?.account; return a ? a === p.account || !!p.gen1 && a === `old_${p.gen1}` : !!p.gen1 && r.id === p.gen1; };
/** One line for each person: the newest thing between you, or the oldest unread if there's one, with all that's unread counted.
 *  `emails` says whose an address is, and `blocked` holds the accounts of those you have. A chat's words are never put with a mail's: a line is one or the other, and says which. */
export function conversations(rows: TalkRow[], threads: MailRow[], people: Listed[], emails: Map<string, string>, c: Clock, blocked: ReadonlySet<string> = new Set()): Conversation[] {
  const out = new Map<string, Conversation>(), of = new Map(people.flatMap((p) => [...(p.gen1 ? [[p.gen1, p], [`old_${p.gen1}`, p]] as const : []), ...(p.account ? [[p.account, p]] as const : [])])), named = new Map(people.map((p) => [p.id, p]));
  for (const r of rows) {
    const with1 = r.people?.[0]?.account, p = r.kind === 'friend' ? of.get(with1 ?? r.id) : undefined, key = p && !out.has(p.id) ? p.id : r.id, at = r.at, gone = r.kind === 'friend' && !!with1 && blocked.has(with1), writing = r.draft && !r.over && !nowSaid(r, gone) ? r.writing : '';
    out.set(key, { key, id: r.id, name: p?.name ?? r.name, group: r.kind === 'group', avatar: r.avatar, via: 'chat', detail: writing || lineSaid(r, gone), ...(writing ? { draft: true } : {}), end: at ? ago(at, c.now, c.zone) : '', unread: r.unread, at, href: chatHref(r.id, r.kind === 'group'), pinned: r.pinned, chat: r, ...(gone ? { blocked: true } : {}) });
  }
  for (const t of threads) {
    const p = named.get(emails.get(t.address.toLowerCase()) ?? ''), key = p?.id ?? t.address.toLowerCase(), at = Date.parse(t.at), had = out.get(key), n = t.unread ? 1 : 0;
    const now: Conversation = { key, id: t.address || t.id, name: p?.name ?? (t.from || t.address || 'Someone'), group: p?.kind === 'business', via: 'mail', detail: letterSaid(t), end: 'Mail', unread: n, at, href: mailTo(t.id), pinned: false, letter: t };
    if (!had) { out.set(key, now); continue; }
    // (a new mail isn't hidden behind a chat that's been read, nor the other way round)
    const first = had.unread && !n ? had : n && !had.unread ? now : at > had.at ? now : had; out.set(key, { ...first, name: had.name, avatar: had.avatar, unread: had.unread + n, at: Math.max(at, had.at), pinned: had.pinned, group: had.group, chat: had.chat, ...(had.blocked ? { blocked: true } : {}) });
  }
  return [...out.values()].sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.at - a.at || a.name.localeCompare(b.name));
}
/** Whether there's something new on a line, or it's been marked as if there were. */
export const isNew = (x: Conversation) => x.unread > 0 || !!x.chat?.again;
/** A whole line, for someone who can't see it: "Tom Reyes, chat, 2 new, On my way, 14:05" */
export const wholeLine = (x: Conversation): string => [x.name, x.via === 'mail' ? 'mail' : x.group ? 'group' : 'chat', x.pinned && 'pinned', x.chat?.quiet && 'quiet', x.unread ? `${x.unread} new` : isNew(x) && 'marked as unread', x.draft ? `draft: ${x.detail}` : x.detail, x.via === 'chat' && x.end].filter(Boolean).join(', ');
/** What's under the title, and on InFlite's icon: ./icon-count.ts. `letters`: how many from people haven't been read, as Mail says it, since only the newest of them are lines here. */
export const waitingSaid = (all: Conversation[], letters = all.filter((x) => x.letter?.unread).length) => { const n = all.filter((x) => x.chat && chatWaits(x.chat)).length + letters; return n ? `${n} waiting for you` : ''; };

/** The chats a name finds, by what they're called here or in Chat, but for those with someone who's been found already. */
export const chatsNamed = (all: Conversation[], word: string, found: { id: string }[]) => all.filter((x) => x.chat && [x.name, x.chat.name].some((n) => n.toLowerCase().includes(word)) && !found.some((p) => p.id === x.key));

/* ---- what can be done with a chat from the list ---- */
export type ChatDo = 'pin' | 'unpin' | 'unread' | 'read' | 'quieten' | 'leave' | 'end' | 'unblock';
export const CHAT_DOES: Record<ChatDo, string> = { pin: 'Pin', unpin: 'Unpin', unread: 'Mark as unread', read: 'Mark as read', quieten: 'Quieten…', leave: 'Leave it', end: 'End this chat', unblock: 'Unblock' };
/** What there is to do with one, in order. One that's over can still be put at the top, or marked. */
export function doesFor(x: Conversation): ChatDo[] {
  const r = x.chat; if (!r) return []; const does: ChatDo[] = [r.pinned ? 'unpin' : 'pin', r.unread || r.again ? 'read' : 'unread']; if (x.blocked) return [...does, 'unblock'];
  return r.over ? does : [...does, 'quieten', r.kind === 'group' ? 'leave' : 'end'];
}
export type Quieten = 'hour' | 'tomorrow' | 'always' | 'named' | 'off';
/** How long a chat can be quiet for, and what setChat() takes for each (../chat/index.ts). `off` only for one that's quiet now. Tomorrow is at eight, by their own clocks. What a group was only heard of for stays as it was, for when the quiet's over. */
export function quietFor(r: Pick<TalkRow, 'kind' | 'quiet' | 'only'>, { zone, now }: Clock): { is: Quieten; label: string; to: { quiet?: number | 'always' | null; only?: 'named' | null }; on?: boolean }[] {
  // (one that's never heard of isn't left so for afterwards: it'd be no less quiet for having an end)
  const after = r.only === 'none' ? { only: null } : {};
  return [{ is: 'hour', label: 'For an hour', to: { quiet: now + HOUR, ...after } }, { is: 'tomorrow', label: 'Until tomorrow', to: { quiet: Date.parse(instantOn(zone, addDays(dayAt(zone, now), 1), '08:00')), ...after } }, { is: 'always', label: 'Always', to: { quiet: 'always', only: null }, on: r.quiet === 'always' },
    ...(r.kind === 'group' ? [{ is: 'named' as const, label: 'Only when I’m mentioned', to: { quiet: null, only: 'named' as const }, on: !r.quiet && r.only === 'named' }] : []), ...(r.quiet || r.only ? [{ is: 'off' as const, label: 'Not quiet any more', to: { quiet: null, only: null } }] : [])];
}
/** "Quiet until 14:05": how it is now. '' when it isn't. */
export function quietSaid(r: Pick<TalkRow, 'quiet' | 'only'>, c: Clock): string { return r.quiet === 'always' ? 'It’s quiet now.' : r.quiet ? `It’s quiet until ${lands(r.quiet, c).replace(/^at /, '').replace(' at ', ', ')}.` : r.only === 'named' ? 'You only hear of it when you’re mentioned.' : r.only ? 'You don’t hear of it.' : ''; }
/** While older messages are still coming. `day`: from then on, everything's been found. */
export const lookingBackSaid = (day: string | null) => day ? `Looking back to ${monthName(day)} ${day.slice(0, 4)}. Older ones are still coming.` : '';
/** Words, and which of them matched: for drawing each differently. */
export function inBits(text: string, marks: [number, number][] = []): { t: string; on: boolean }[] {
  const out: { t: string; on: boolean }[] = []; let at = 0; for (const [a, z] of marks) { if (a < at || z <= a) continue; if (a > at) out.push({ t: text.slice(at, a), on: false }); out.push({ t: text.slice(a, z), on: true }); at = z; } if (at < text.length) out.push({ t: text.slice(at), on: false }); return out;
}

/** Those whose birthday is near enough for core to have said so. */
export const birthdays = (people: Listed[]) => people.filter((p) => /^Birthday\b/.test(p.detail ?? '')).map((p) => ({ ...p, detail: cap(p.detail!.replace(/^Birthday (?:on )?/, '')) }));
/** The people a request, a friend or a member could be joined to, or the other way round: everyone but themselves, nearest name first. */
export function joinable(people: Listed[], id: string, name: string, kind: Listed['kind'], q = ''): Listed[] {
  const s = q.trim().toLowerCase(), first = name.split(' ')[0]!.toLowerCase(), near = (p: Listed) => p.name.toLowerCase().split(' ').some((w) => w === first || (w.length > 2 && first.startsWith(w)) || (first.length > 2 && w.startsWith(first)));
  return people.filter((p) => p.id !== id && p.kind === kind && (s ? p.name.toLowerCase().includes(s) : true)).sort((a, b) => Number(near(b)) - Number(near(a)));
}
/** A telephone number as a link takes it. */
export const dialled = (s: string) => s.trim().replace(/^(\+.*?)\(0\)/, '$1').replace(/(?!^\+)\D/g, '');
/** What came of asking someone to chat. The client answers in the first generation's words, whatever happened. */
export function askedSaid(said: string, name = 'They'): string {
  if (/^That.s you/.test(said)) return 'That’s your own name.'; if (/joined your flock|already in your flock/.test(said)) return `You and ${name === 'They' ? 'they' : name} can chat now.`; if (/^No one has/.test(said)) return 'Nobody goes by that name in Chat. Check how it’s spelt.';
  if (/still waiting/.test(said)) return `You’ve asked already. ${name === 'They' ? 'They haven’t' : `${name} hasn’t`} answered yet.`; if (/^You blocked/.test(said)) return `You’ve blocked ${name === 'They' ? 'them' : name}. Unblock them first.`; if (/lot of requests/.test(said)) return `${name === 'They' ? 'They have' : `${name} has`} a lot of requests waiting. Try again another day.`;
  return /^Request sent/.test(said) ? `Asked. You can chat once ${name === 'They' ? 'they say' : `${name} says`} yes.` : said;
}
