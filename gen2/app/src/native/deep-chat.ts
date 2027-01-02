// A chat, in every state it can be in, for an app with the rebuilt pages (./chat-deep.tsx, ./chat.tsx): opened at one message, read far back, looked through, several of it picked, over, blocked, or with a key that's changed. The same words as the web's own page (../screens/chat/open.tsx). Pure.
import { chatDays } from '@inflite/client';
import type { Chat, Found, Line, WhoIsHere } from '../chat/index.ts';
import { count, monthName } from '../parts/words.ts';
import { atSaid, canEdit, first, isOut, lineSaid } from '../screens/chat/words.ts';
import { DONE, noRows, pickedSaid, rowsPart, stuckPart, ticked } from './deep-list.ts';
import type { Page } from './page-bits.ts';
import type { Act, Face, Part } from './paper.ts';
import type { LongRow, Tray } from './parts-deep.ts';

/* ---- so much of it at once ---- */
/** How many messages are said at once, and how much writing there may be in them: a page can't be larger than the app takes (256 KB), and each has more to it than its words. */
export const ATONCE = { most: 240, step: 60, bytes: 90_000 } as const;
const bytesOf = (t: string | undefined) => !t ? 0 : t.length * (/[^\x00-\x7f]/.test(t) ? 2 : 1);
const sizeOf = (l: Line) => { const c = l.body?.card; return bytesOf(l.body?.t) + bytesOf(l.body?.re?.t) + (c && 'notes' in c ? bytesOf(c.notes) : 0); };
/** The first of as many as there's room for that end just before `to`. */
const fromOf = (lines: readonly Line[], to: number, most: number): number => { let from = to, bytes = 0; while (from > 0 && to - from < most) { bytes += sizeOf(lines[from - 1]!); if (to - from > 0 && bytes > ATONCE.bytes) break; from--; } return from; };
/** As far on as they can end with that one still among them: fewer come at once where they're long. */
const endWith = (lines: readonly Line[], i: number, to: number, most: number): number => { let end = Math.min(lines.length, to); while (end > i + 1 && fromOf(lines, end, most) > i) end--; return end; };
/** Which of them are said: up to `end` (the newest, without it), and as many before it as there's room for. */
export function windowOf(lines: readonly Line[], o: { most: number; /** the last of them, by its id */ end?: string }): { from: number; to: number } {
  const at = o.end ? lines.findIndex((l) => l.id === o.end) : -1, to = at < 0 ? lines.length : at + 1; return { from: fromOf(lines, to, o.most), to };
}
/** Where they're at in a long chat: how many of it, where that ends, and the one that stays put while the rest changes round it. */
export interface Reach { most: number; end?: string; stay?: string }
/** One screenful further back. Once there's as much as can be said, what's newest is let go of for it, and what they're reading stays where it is. */
export function further(lines: readonly Line[], r: Reach): Reach {
  const now = windowOf(lines, r), top = lines[now.from]?.id, most = Math.min(ATONCE.most, r.most + ATONCE.step), next = windowOf(lines, { ...r, most }); if (next.from < now.from) return { ...r, most, stay: undefined };
  if (!now.from) return { ...r, most };
  // (it's full: it ends so much sooner. Half of them at least are kept the first time, so there's something under what they're reading, and then as few as it takes to have any more)
  let to = now.to; do to = Math.max(now.from + Math.ceil((to - now.from) / 2), to - ATONCE.step); while (to > now.from + 1 && fromOf(lines, to, most) >= now.from); return { most, end: lines[to - 1]!.id, ...(top ? { stay: top } : {}) };
}
/** And back towards the newest. */
export function nearer(lines: readonly Line[], r: Reach): Reach {
  const now = windowOf(lines, r), last = lines[now.to - 1]?.id, to = last ? endWith(lines, now.to - 1, now.to + ATONCE.step, r.most) : lines.length; return { most: r.most, ...(to < lines.length ? { end: lines[to - 1]!.id } : {}), ...(last ? { stay: last } : {}) };
}

/* ---- where the box would be ---- */
/** What's wrong, in place of the box, with what can be done about it. Undefined: they may write. */
export interface Notice { text: string; bad?: true; acts?: Act[] }
export function noticeOf(chat: Chat, who: WhoIsHere, o: { /** nothing's been said */ bare: boolean; blocked: ReadonlySet<string>; late: boolean; online: boolean; busy: boolean; /** it's been looked at again, and is the same */ same?: boolean }): Notice | undefined {
  const group = chat.kind === 'group', called = first(chat.name), them = chat.people[0], off = o.busy || !o.online ? { off: true as const } : {};
  if (chat.over) return { text: `${chat.over === 'left' ? 'You’re not in this group any more.' : group ? 'This group has ended.' : `You and ${called} can’t chat now.`}${o.bare ? '' : chat.over === 'left' ? ' What was said while you were is still here.' : ' What’s been said is still here.'}` };
  if (!group && them && o.blocked.has(them.account)) return { text: `You’ve blocked ${called}. They aren’t told.`, acts: [{ id: 'unblock', label: 'Unblock', ...off }] };
  // (one at a time: the next comes once this one's been checked)
  const changed = chat.people.filter((p) => p.keyChanged), one = changed[0]; if (one) return { text: `${group ? one.name : called}’s key has changed, as it does on a new device. Check it’s them before you send anything.`, bad: true, acts: [{ id: `check:${one.account}`, label: 'Check it’s them' }] };
  if (who.state === 'wrong' || who.unknown.length || who.state === 'looking' && o.late) return who.state === 'looking' && !who.unknown.length ? { text: o.online ? 'Checking who’s here' : 'Who’s here will be checked when you’re back online.' }
    : { text: [`InFlite’s list of who’s here doesn’t match the group’s own. Nothing will be sent until it does.`, ...who.unknown.map((p) => `${p.name} is on InFlite’s list, but nobody here added them.`), !o.online ? 'This will be looked at again when you’re back online.' : o.same && 'It still doesn’t match.'].filter(Boolean).join(' '), bad: true, acts: [{ id: 'who:see', label: 'See who’s here' }, ...(o.online ? [{ id: 'who:again', label: 'Look again', ...(o.busy ? { off: true } : {}) }] : []), ...who.unknown.map((p): Act => ({ id: `who:report:${p.account}`, label: who.unknown.length > 1 ? `Report ${p.name}` : 'Report' }))] };
  return undefined;
}
/** Nothing's been said yet, or not for a while. */
export const bareSaid = (chat: Chat, by: string | undefined, shut: boolean): { title: string; text?: string } => !chat.fresh ? { title: `Nothing’s been said in the last ${chatDays} days`, text: `Messages go ${chatDays} days after they’re sent.` } : { title: 'Nothing’s been said yet', ...(shut ? {} : { text: chat.kind === 'group' && by ? `${first(by)} added you. You can read what’s said from now on.` : `What you write is sealed on this device. Only ${chat.kind === 'group' ? 'the people in this group' : `you and ${first(chat.name)}`} can read it.` }) };
const UP = { href: '/people', label: 'People' };
/** There's no such chat, or not any more. */
export const noChat = (group: boolean): Page => ({ title: group ? 'You’re not in this group' : 'You can’t chat with them now', look: 'plain', up: UP, parts: [{ id: 'gone', k: 'none', glyph: 'chat', title: group ? 'You left it, or it isn’t there any more' : 'They’ve left InFlite, or one of you ended the chat', ...(group ? {} : { text: 'You can ask them again from People.' }), acts: [{ id: 'people', label: 'Go to People', href: '/people' }] }] });
/** None of them can be had: why, and the way on from there. */
export const awayChat = (x: { title: string; text: string; act?: { label: string; off?: boolean } }, notes: Part[]): Page => ({ title: 'Chat', look: 'plain', up: UP, parts: [...notes, { id: 'away', k: 'none', glyph: 'lock', title: x.title, text: x.text, ...(x.act ? { acts: [{ id: 'away', label: x.act.label, kind: 'go' as const, ...(x.act.off ? { off: true } : {}) }] } : {}) }] });

/* ---- looking through it, and picking several ---- */
type Clock = { zone: string; now: number };
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1), cut = (s: string, most = 240) => s.length > most ? `${s.slice(0, most - 1).trimEnd()}…` : s;
/** The most that's found at once (chat/search.ts). */
const MOST = 100;
export interface FindIn { chat: Chat; path: string; q: string; /** what's been found for it, newest first. Undefined while it's being looked for */ found?: Found[]; wrong?: string; back?: string | null; clock: Clock; of: (f: Found) => { who: string; at: number; face?: Face } | undefined }
export function findPaper(o: FindIn): Page {
  const q = o.q.trim(), gone = o.chat.over === 'left', all = gone || q.length < 2 ? [] : o.found ?? [];
  const said = gone ? 'You’ve left this group, so it can’t be looked through.' : o.wrong ? o.wrong : !q ? 'Chats are looked through on this device.' : q.length < 2 ? 'Type a little more.' : !o.found ? 'Looking' : !all.length ? '' : all.length === MOST ? `The newest ${MOST}` : count(all.length, 'message');
  const rows = all.map((f): LongRow => { const by = o.of(f); return { id: `found:${f.msg}`, title: cut(f.sub), ...(by ? { detail: `${by.who}, ${atSaid(by.at, o.clock)}` } : {}), ...(by?.face ? { face: by.face } : { glyph: 'chat' }), href: `${o.path}?at=${encodeURIComponent(f.msg)}` }; });
  return { title: `Find in ${first(o.chat.name)}`, look: 'plain', up: { href: o.path, label: first(o.chat.name) }, parts: [rowsPart('found', { ...(said ? { says: o.back && q && !gone ? `${said}. Looking back to ${monthName(o.back)} ${o.back.slice(0, 4)}, and older ones are still coming` : said } : {}), ...(gone ? {} : { find: { id: 'find', label: 'Find in this chat', value: o.q } }), groups: rows.length ? [{ id: 'found', rows }] : [], ...(rows.length ? {} : { none: q.length > 1 && o.found && !gone ? { title: 'Nothing here says that', text: 'Try another word.' } : { title: gone ? 'Nothing to look through' : 'Find what was said' } }) })] };
}
/** Several of them at once: the newest first, each with a tick. */
/** Which there are to pick from: the newest, as far back as they've asked and the one that was held, or those round it where it's further back than that. `full`: no more of them can be had at once. */
export function pickFrom(lines: readonly Line[], most: number, at?: string): { from: number; to: number; full: boolean } {
  const all = ATONCE.most * 2, i = at ? lines.findIndex((l) => l.id === at) : -1, wants = Math.min(all, Math.max(most, i < 0 ? 0 : lines.length - i + 1)), near = windowOf(lines, { most: wants }), to = i >= 0 && i < near.from ? endWith(lines, i, i + 1 + ATONCE.step / 2, Math.min(all, most)) : lines.length, from = to < lines.length ? fromOf(lines, to, Math.min(all, most)) : near.from;
  return { from, to, full: from > 0 && (to - from >= all || to - from < Math.min(all, most)) };
}
export function pickPaper(o: { chat: Chat; path: string; lines: Line[]; me?: string; chosen: ReadonlySet<string>; clock: Clock; next: boolean; /** these are all there can be at once */ full?: boolean; stuck?: string }): Page {
  const all = o.lines.filter((l) => !l.happened && !isOut(l)), many = all.filter((l) => o.chosen.has(l.id)), none = !many.length, acts: Act[] = [{ id: 'chosen:on', label: 'Send on', ...(none || many.some((l) => !l.can.forward) ? { off: true } : {}) }, { id: 'chosen:copy', label: 'Copy', ...(many.some((l) => l.body?.t) ? {} : { off: true }) }, { id: 'chosen:hide', label: 'Delete for me', kind: 'danger', ...(none ? { off: true } : { sure: hideSaid(o.chat, many.length) }) }];
  const rows = [...all].reverse().map((l): LongRow => ticked({ id: `line:${l.id}`, title: cut(lineSaid(l, o.me) || 'A message'), detail: `${l.mine ? 'You' : first(l.name)}, ${atSaid(l.at, o.clock)}` }, o.chosen.has(l.id)));
  return { title: 'Pick several', look: 'plain', up: { href: o.path, label: first(o.chat.name) }, acts: [DONE], parts: [...(rows.length ? stuckPart(o.stuck ?? '') : []), rowsPart('lines', { ...(o.full ? { says: `Only these ${rows.length.toLocaleString('en-GB')} at once` } : {}), groups: rows.length ? [{ id: 'lines', rows }] : [], ...(o.next && !o.stuck ? { next: 'more' } : {}), ...(rows.length ? {} : noRows({ title: 'Nothing to pick' }, o.next, o.stuck ?? '')), chosen: { says: pickedSaid(many.length), acts } })] };
}
/** What's asked first, as they go from this person's devices only. */
export const hideSaid = (chat: Chat, n: number): NonNullable<Act['sure']> => ({ title: n === 1 ? 'Delete this for you?' : `Delete these ${n} for you?`, detail: `${n === 1 ? 'It goes' : 'They go'} from your devices, and can’t be brought back. ${chat.kind === 'group' ? 'Everyone else' : first(chat.name)} still has ${n === 1 ? 'it' : 'them'}.`, label: n === 1 ? 'Delete it' : 'Delete them' });

/* ---- what goes with a message ---- */
export interface Going { id: string; kind: 'photo' | 'video' | 'voice' | 'file'; name?: string; alt?: string; once?: boolean; secs?: number; /** the app's been given its picture */ pic?: boolean; /** it can't be read here */ bad?: boolean }
const KIND = { photo: ['Photo', 'image'], video: ['Video', 'video'], voice: ['Recording', 'mic'], file: ['File', 'file'] } as const, clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
export const ONCE = 'It goes when they close it. Nothing can stop someone taking a picture of their screen.';
/** What's over the box: what's to go with it, and everything else that can be sent from here. `most`: as many as a message takes. */
export function trayPart(all: Going[], o: { most: number; open: boolean; records: boolean; /** there's something to send, so it can go later */ some: boolean; wrong?: string }): Part {
  const full = all.length >= o.most ? { off: true as const } : {}, tools: Act[] = [{ id: 'send:pictures', label: 'Pictures', glyph: 'image', ...(all.some((p) => p.kind === 'photo' || p.kind === 'video') ? { on: true as const } : {}), ...full }, { id: 'send:camera', label: 'Camera', glyph: 'camera', ...full }, { id: 'send:once', label: 'Seen once', glyph: 'eye', ...full }, { id: 'send:file', label: 'File', glyph: 'file', ...full }, { id: 'send:place', label: 'Place', glyph: 'locate' }, ...(o.records ? [{ id: 'send:voice', label: 'Voice', glyph: 'mic' }] : []), { id: 'send:library', label: 'Library', glyph: 'library', ...full }, { id: 'send:event', label: 'Event', glyph: 'day' }, { id: 'send:times', label: 'Find a time', glyph: 'calendar' }, { id: 'send:note', label: 'Note', glyph: 'note' }, { id: 'send:later', label: 'Send later', glyph: 'clock', ...(o.some ? {} : { off: true }) }];
  const items = all.map((p): Tray['items'][number] => { const [word, glyph] = KIND[p.kind], looks = p.kind === 'photo' || p.kind === 'video', note = p.once ? 'Once' : p.secs ? clock(p.secs) : '';
    // (only a photo by itself is offered to be seen once. One that is already stays so whatever's put beside it, until they say)
    return { id: p.id, name: p.kind === 'file' ? p.name ?? word : p.alt ? `${word}: ${p.alt}` : word, glyph, ...(p.pic ? { pic: `put:${p.id}` } : {}), ...(note ? { note } : {}), ...(p.bad ? { bad: true as const } : {}), acts: [...(p.bad ? [{ id: `send:asfile:${p.id}`, label: 'Send it as a file', glyph: 'file' }] : []), ...(looks && !p.bad ? [{ id: `send:say:${p.id}`, label: p.alt ? 'Change what it’s of' : 'Describe it', glyph: 'edit' }] : []), ...(p.kind === 'photo' && !p.bad && (p.once || all.length === 1) ? [{ id: `send:keep:${p.id}`, label: p.once ? 'Let it be kept' : 'Let it be seen once', glyph: 'eye' }] : [])] }; });
  return { id: 'send', k: 'tray', items, tools, ...(o.wrong ? { says: o.wrong } : all.some((p) => p.once) ? { says: ONCE } : {}), ...(o.open ? { open: true as const } : {}) };
}
/** Put in another's place, and the rest keep their order. */
export function carried<T extends { id: string }>(all: T[], told: string): T[] { const cut = told.lastIndexOf(':'), id = told.slice(0, cut), at = Number(told.slice(cut + 1)), one = all.find((x) => x.id === id); if (!one || !Number.isInteger(at) || at < 0) return all; const rest = all.filter((x) => x.id !== id); return [...rest.slice(0, at), one, ...rest.slice(at)]; }
/** What one that the app doesn't draw opens, when it's pressed. */
export type Opens = { is: 'large' | 'once' | 'save'; file: string } | { is: 'why' | 'all' } | null;
export function opensOf(l: Line): Opens {
  if (l.not) return l.not === 'locked' ? { is: 'why' } : null; const looks = l.files.filter((f) => !f.once && (f.kind === 'photo' || f.kind === 'video')), once = l.files.filter((f) => f.once), rest = l.files.filter((f) => !f.once && f.kind !== 'photo' && f.kind !== 'video'), card = l.body?.card;
  if (looks.length && !once.length && !rest.length && !card) return looks[0]!.gone ? { is: 'all' } : { is: 'large', file: looks[0]!.id }; const f = once[0]; if (once.length === 1 && f && !looks.length && !rest.length && !card) return l.mine || f.seen || f.gone ? { is: 'all' } : { is: 'once', file: f.id };
  return l.files.length || card ? { is: 'all' } : null;
}
export { canEdit };
/** Round one message: it, with some of what's after it, and as much before as there's room for. */
export function around(lines: readonly Line[], id: string): Reach { const i = lines.findIndex((l) => l.id === id || l.was === id), to = i < 0 ? lines.length : endWith(lines, i, i + 1 + ATONCE.step / 2, ATONCE.step); return to >= lines.length ? { most: ATONCE.step } : { most: ATONCE.step, end: lines[to - 1]!.id }; }
/** One after the other, on a line of its own, unless it's there already: what a link puts in the box never takes the place of what's being written. */
export const joined = (was: string, more: string): string => !was.trim() ? more : `\n${was.trim()}\n`.includes(`\n${more.trim()}\n`) ? was : `${was}\n${more}`;
