// What's on People, in the app's own page for it (people.tsx), from what the web's page has: ../screens/people.tsx says the same. Pure.
import { glyphOf, hrefOf } from '../parts/kinds.ts';
import { dateName, dayAt, daysFrom } from '../parts/words.ts';
import { isNew, waitingSaid, type Conversation, type Listed, type Request, type Way } from '../parts/talk.ts';
import { list, more, quietly, wholeOf } from './bits.ts';
import type { Act, Paper, Part, Row } from './paper.ts';

export type Shared = { id: string; type: 'person' | 'event' | 'task' | 'place' | 'document' | 'message' | 'activity' | 'money' | 'trip'; kind?: string; title: string; detail?: string; end?: string; sealed?: boolean };
export interface PeopleIn {
  at: string; talks: Conversation[]; /** how many lines of each there's room for */ most: number; all: number; /** letters from people that haven't been read */ letters: number;
  /** undefined: not known yet */ everyone: Listed[] | undefined; shared: Shared[]; near: Listed[]; /** chats live here, so what's done to one from its line can be */ here: boolean; mails: boolean; /** there's a Chat for them at all */ chats: boolean;
  requests: Request[]; /** nothing's to be asked or answered just now */ away: boolean; standing: { title: string; text: string; way: Way } | null; /** what's to be said before anything */ notes: Part[]; /** people couldn't be read, and there's nothing from before */ lost?: { title: string; text: string };
  /** the app has the glass look, with faces to press and a way straight to a letter. `clock`: for when they last talked. `there`: they're known to be on now */ glassy?: boolean; clock?: { now: number; zone: string }; there?: (t: Conversation) => boolean;
  /** a picture the app has, for a line, or for someone's account */ face: (t: Conversation) => string | undefined; photo: (account: string | undefined) => string | undefined; asker: (r: Request) => string | undefined;
}
const faceIs = (id: string, name: string, pic?: string) => ({ face: { id, name, ...(pic ? { pic } : {}) } }), first = (name: string) => name.trim().split(/\s+/)[0] || 'They';
/** A line says how it came: a time for a chat, "Mail" for mail. How many are new takes the time's place, never the word's. Pinning and marking are what the web does in one press; the rest is on the chat's own page. */
export function talkRow(t: Conversation, here: boolean, pic?: string): Row {
  const chat = here ? t.chat : undefined, said = t.draft ? `Draft: ${t.detail}` : t.detail, end = t.via === 'chat' && t.unread ? `${t.unread} new` : t.end;
  return { id: `talk:${t.key}`, title: t.name, ...(said ? { detail: said } : {}), ...(end ? { end } : {}), ...faceIs(t.key, t.name, pic), ...(isNew(t) ? { tone: 'unread' as const } : {}), href: t.href,
    ...(chat ? { right: chat.unread || chat.again ? { id: `read:${chat.id}`, label: 'Mark as read', glyph: 'check' } : { id: `unread:${chat.id}`, label: 'Mark as unread', glyph: 'record' }, left: chat.pinned ? { id: `unpin:${chat.id}`, label: 'Unpin', glyph: 'fell' } : { id: `pin:${chat.id}`, label: 'Pin', glyph: 'up' } } : {}) };
}
/** What's under a name: a birthday, or what's planned with them. Never an address, a number or a handle, which are on their own page. */
export const under = (detail: string | undefined): string | undefined => !detail || /@|^\+?[\d\s().\-/]{5,}$/.test(detail.trim()) ? undefined : detail;
const oneRow = (p: Listed, pic?: string, said = under(p.detail)): Row => ({ id: `one:${p.id}`, title: p.name, ...(said ? { detail: said } : {}), ...faceIs(p.id, p.name, pic), href: `/people/${encodeURIComponent(p.id)}` });
/** Those who want to chat, and those who've been asked. */
export function askedRows(all: Request[], here: boolean, off: boolean, pic: (r: Request) => string | undefined): Row[] {
  const name = (r: Request) => r.name || r.handle || 'Someone', out = off ? { off } : {};
  return [...all.filter((r) => r.dir === 'in').map((r): Row => ({ id: `ask:${r.id}`, title: `${name(r)} wants to chat`, ...(r.handle ? { detail: `@${r.handle} in Chat` } : {}), ...faceIs(r.account ?? r.id, name(r), pic(r)), acts: [{ id: `yes:${r.id}`, label: `Chat with ${first(name(r))}`, ...out }, { id: `no:${r.id}`, label: 'No', kind: 'plain', sure: { title: `Say no to ${name(r)}?`, detail: `${first(name(r))} won’t be told.`, label: 'Say no' }, ...out }] })),
    ...(here ? all.filter((r) => r.dir === 'out').map((r): Row => ({ id: `ask:${r.id}`, title: `You’ve asked ${name(r)}`, detail: 'You can chat once they say yes.', ...faceIs(r.account ?? r.id, name(r), pic(r)), acts: [{ id: `unask:${r.id}`, label: 'Take it back', ...out }] })) : [])];
}
const AZ = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'], order = new Intl.Collator('en-GB', { sensitivity: 'base', numeric: true });
/** The letter somebody's under: É is with E and Ø with O, a name in other letters is under its own first, and whatever isn't a letter is under #. */
export function letterOf(name: string): string {
  const c = [...name.trim()][0] ?? ''; if (!/\p{L}/u.test(c)) return '#'; if (!/\p{Script=Latin}/u.test(c)) return c.toLocaleUpperCase('en-GB');
  return AZ.findLast((l) => order.compare(l, c) <= 0) ?? 'A';
}
/** All of them by letter, in the order a phone book has them, with those under # last. */
export function byLetter(all: Listed[]): { letter: string; people: Listed[] }[] {
  const out = new Map<string, Listed[]>(); for (const p of all.toSorted((a, b) => order.compare(a.name.trim(), b.name.trim()))) { const l = letterOf(p.name), had = out.get(l); if (had) had.push(p); else out.set(l, [p]); }
  return [...out].map(([letter, people]) => ({ letter, people })).sort((a, b) => Number(a.letter === '#') - Number(b.letter === '#'));
}
/** When they last talked, by the day: "Last talked yesterday", "Last mail on 18 December". */
export function lastSaid(t: Conversation | undefined, c: PeopleIn['clock']): string | undefined {
  if (!t?.at || !c) return; const day = dayAt(c.zone, t.at), today = dayAt(c.zone, c.now), n = daysFrom(day, today); return n < 0 ? undefined : `${t.via === 'mail' ? 'Last mail' : 'Last talked'} ${n === 0 ? 'today' : n === 1 ? 'yesterday' : `on ${dateName(day, today)}`}`;
}
/** As many as are ever put on one page: more than this and it would be too long to send (./paper.ts). The rest are found by name. */
export const PAGEFUL = 900;
function people(o: PeopleIn, everyone: Listed[]): Part[] {
  const talked = new Map(o.talks.filter((t) => !t.group).map((t) => [t.key, t])), sorted = byLetter(everyone), room = Math.min(o.all, PAGEFUL), out: Part[] = []; let left = room;
  for (const { letter, people } of sorted) { const some = people.slice(0, left); if (!some.length) break; left -= some.length; out.push({ id: `letter:${letter}`, k: 'list', title: letter, letter: true, rows: some.map((p) => oneRow(p, o.photo(p.account), lastSaid(talked.get(p.id), o.clock) ?? under(p.detail))) }); }
  const last = out.at(-1); if (last?.k === 'list' && everyone.length > room) last.end = room < PAGEFUL ? { id: 'all:more', label: 'Show more' } : { id: 'all:find', label: 'Find someone else', glyph: 'search', href: `${o.at}?find=` };
  return out;
}
export function peoplePaper(o: PeopleIn): Omit<Paper, 'at'> {
  const { talks, everyone } = o, says = waitingSaid(talks, o.letters), asks = askedRows(o.requests, o.here, o.away, o.asker), s = o.standing, wide = s && s.way !== 'none' && s.way !== 'again';
  const start: Act[] = [...(o.chats ? [{ id: 'group', label: 'A group', glyph: 'people' }] : []), ...(o.mails ? [{ id: 'mail', label: 'A mail', glyph: 'mail', href: '/mail/new' }] : []), { id: 'person', label: 'Someone new', glyph: 'plus' }];
  // (somebody who's only an address so far is in the list and not among the faces. What's new is over what's been read, whichever's pinned: the faces have those)
  const faces = o.glassy ? talks.filter((t) => !t.name.includes('@')).slice(0, 4) : [], lines = o.glassy ? talks.toSorted((a, b) => Number(isNew(b)) - Number(isNew(a)) || b.at - a.at) : talks, menu: Act[] = [...(o.chats ? [{ id: 'chat', label: 'Chat', glyph: 'chat' }, { id: 'group', label: 'Group', glyph: 'people' }] : []), ...(o.mails ? [{ id: 'mail', label: 'Mail', glyph: 'mail', href: '/mail/new' }] : []), { id: 'person', label: 'Someone new', glyph: 'plus' }];
  return { title: 'People', ...(says ? { says } : {}), look: 'strip',
    parts: [...o.notes, ...(s ? list('standing', [{ id: 'standing', title: s.title, detail: s.text, glyph: 'chat', tone: 'late', ...(s.way === 'again' ? { acts: [{ id: 'chats:again', label: 'Try again' }] } : wide ? { acts: [{ id: 'chats:open', label: s.way === 'open' ? 'Open them' : s.way === 'setup' ? 'Make my key' : 'Bring them', href: wholeOf(o.at) }] } : {}) }]) : []),
      ...list('asked', asks), ...(asks.length && o.away ? quietly('asked:away', 'Answering needs a connection.') : []),
      ...(faces.length ? [{ id: 'faces', k: 'faces', items: faces.map((t) => { const pic = o.face(t); return { id: `face:${t.key}`, name: t.group ? t.name : first(t.name), ...faceIs(t.key, t.name, pic), ...(o.there?.(t) ? { on: true } : {}), href: t.href }; }) } satisfies Part] : []),
      ...list('talks', lines.slice(0, o.most).map((t) => talkRow(t, o.here, o.face(t))), { ...(o.glassy ? { title: 'Recent' } : {}), ...more('talks:more', talks.length > o.most) }), ...quietly('nobody', !talks.length && !!everyone?.length && `Nobody’s written lately. ${o.mails ? 'Chats and mail' : 'Chats'} will be here, newest first.`),
      ...list('shared', o.shared.slice(0, 8).map((x): Row => { const name = x.title || 'Untitled', end = x.end ?? (x.sealed ? 'Sealed' : undefined); return { id: `shared:${x.id}`, title: name, ...(under(x.detail) ? { detail: under(x.detail)! } : {}), ...(end ? { end } : {}), ...(x.type === 'person' ? faceIs(x.id, name, o.photo(everyone?.find((p) => p.id === x.id)?.account)) : { glyph: glyphOf(x) }), href: hrefOf(x) }; }), { title: 'Shared with you' }),
      ...list('near', o.near.map((p) => ({ ...oneRow(p, o.photo(p.account)), id: `near:${p.id}` })), { title: 'Birthdays soon' }),
      ...(o.glassy ? people(o, everyone ?? []) : everyone?.length ? list('everyone', everyone.slice(0, o.all).map((p) => oneRow(p, o.photo(p.account))), { title: 'Everyone', ...more('all:more', everyone.length > o.all) }) : []),
      ...(o.lost ? list('lost', [{ id: 'lost', title: o.lost.title, detail: o.lost.text, glyph: 'people', tone: 'late', acts: [{ id: 'people:again', label: 'Try again' }] }]) : []),
      ...(o.glassy ? [] : [{ id: 'start', k: 'acts', acts: start } satisfies Part]), ...list('rest', [{ id: 'bin', title: 'Bin', glyph: 'bin', href: '/bin?kind=person' }])],
    acts: [{ id: 'find', label: 'Find someone or something said', glyph: 'search', href: `${o.at}?find=` }, ...(o.glassy ? [{ id: 'new', label: 'New', glyph: 'plus', acts: menu }] : o.chats ? [{ id: 'chat', label: 'New chat', glyph: 'plus' }] : [])] };
}
