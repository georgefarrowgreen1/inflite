// What's on People, in the app's own page for it (people.tsx), from what the web's page has: ../screens/people.tsx says the same. Pure.
import { glyphOf, hrefOf } from '../parts/kinds.ts';
import { isNew, waitingSaid, type Conversation, type Listed, type Request, type Way } from '../parts/talk.ts';
import { list, more, quietly, wholeOf } from './bits.ts';
import type { Act, Paper, Part, Row } from './paper.ts';

export type Shared = { id: string; type: 'person' | 'event' | 'task' | 'place' | 'document' | 'message' | 'activity' | 'money' | 'trip'; kind?: string; title: string; detail?: string; end?: string; sealed?: boolean };
export interface PeopleIn {
  at: string; talks: Conversation[]; /** how many lines of each there's room for */ most: number; all: number; /** letters from people that haven't been read */ letters: number;
  /** undefined: not known yet */ everyone: Listed[] | undefined; shared: Shared[]; near: Listed[]; /** chats live here, so what's done to one from its line can be */ here: boolean; mails: boolean; /** there's a Chat for them at all */ chats: boolean;
  requests: Request[]; /** nothing's to be asked or answered just now */ away: boolean; standing: { title: string; text: string; way: Way } | null; /** what's to be said before anything */ notes: Part[]; /** people couldn't be read, and there's nothing from before */ lost?: { title: string; text: string };
  /** a picture the app has, for a line, or for someone's account */ face: (t: Conversation) => string | undefined; photo: (account: string | undefined) => string | undefined; asker: (r: Request) => string | undefined;
}
const faceIs = (id: string, name: string, pic?: string) => ({ face: { id, name, ...(pic ? { pic } : {}) } }), first = (name: string) => name.trim().split(/\s+/)[0] || 'They';
/** A line says how it came: a time for a chat, "Mail" for mail. How many are new takes the time's place, never the word's. Pinning and marking are what the web does in one press; the rest is on the chat's own page. */
export function talkRow(t: Conversation, here: boolean, pic?: string): Row {
  const chat = here ? t.chat : undefined, said = t.draft ? `Draft: ${t.detail}` : t.detail, end = t.via === 'chat' && t.unread ? `${t.unread} new` : t.end;
  return { id: `talk:${t.key}`, title: t.name, ...(said ? { detail: said } : {}), ...(end ? { end } : {}), ...faceIs(t.key, t.name, pic), ...(isNew(t) ? { tone: 'unread' as const } : {}), href: t.href,
    ...(chat ? { right: chat.unread || chat.again ? { id: `read:${chat.id}`, label: 'Mark as read', glyph: 'check' } : { id: `unread:${chat.id}`, label: 'Mark as unread', glyph: 'record' }, left: chat.pinned ? { id: `unpin:${chat.id}`, label: 'Unpin', glyph: 'fell' } : { id: `pin:${chat.id}`, label: 'Pin', glyph: 'up' } } : {}) };
}
const oneRow = (p: Listed, pic?: string): Row => ({ id: `one:${p.id}`, title: p.name, ...(p.detail ? { detail: p.detail } : {}), ...faceIs(p.id, p.name, pic), href: `/people/${encodeURIComponent(p.id)}` });
/** Those who want to chat, and those who've been asked. */
export function askedRows(all: Request[], here: boolean, off: boolean, pic: (r: Request) => string | undefined): Row[] {
  const name = (r: Request) => r.name || r.handle || 'Someone', out = off ? { off } : {};
  return [...all.filter((r) => r.dir === 'in').map((r): Row => ({ id: `ask:${r.id}`, title: `${name(r)} wants to chat`, ...(r.handle ? { detail: `@${r.handle} in Chat` } : {}), ...faceIs(r.account ?? r.id, name(r), pic(r)), acts: [{ id: `yes:${r.id}`, label: `Chat with ${first(name(r))}`, ...out }, { id: `no:${r.id}`, label: 'No', kind: 'plain', sure: { title: `Say no to ${name(r)}?`, detail: `${first(name(r))} won’t be told.`, label: 'Say no' }, ...out }] })),
    ...(here ? all.filter((r) => r.dir === 'out').map((r): Row => ({ id: `ask:${r.id}`, title: `You’ve asked ${name(r)}`, detail: 'You can chat once they say yes.', ...faceIs(r.account ?? r.id, name(r), pic(r)), acts: [{ id: `unask:${r.id}`, label: 'Take it back', ...out }] })) : [])];
}
export function peoplePaper(o: PeopleIn): Omit<Paper, 'at'> {
  const { talks, everyone } = o, says = waitingSaid(talks, o.letters), asks = askedRows(o.requests, o.here, o.away, o.asker), s = o.standing, wide = s && s.way !== 'none' && s.way !== 'again';
  const start: Act[] = [...(o.chats ? [{ id: 'group', label: 'A group', glyph: 'people' }] : []), ...(o.mails ? [{ id: 'mail', label: 'A mail', glyph: 'mail', href: '/mail/new' }] : []), { id: 'person', label: 'Someone new', glyph: 'plus' }];
  return { title: 'People', ...(says ? { says } : {}), look: 'strip',
    parts: [...o.notes, ...(s ? list('standing', [{ id: 'standing', title: s.title, detail: s.text, glyph: 'chat', tone: 'late', ...(s.way === 'again' ? { acts: [{ id: 'chats:again', label: 'Try again' }] } : wide ? { acts: [{ id: 'chats:open', label: s.way === 'open' ? 'Open them' : s.way === 'setup' ? 'Make my key' : 'Bring them', href: wholeOf(o.at) }] } : {}) }]) : []),
      ...list('asked', asks), ...(asks.length && o.away ? quietly('asked:away', 'Answering needs a connection.') : []),
      ...list('talks', talks.slice(0, o.most).map((t) => talkRow(t, o.here, o.face(t))), more('talks:more', talks.length > o.most)), ...quietly('nobody', !talks.length && !!everyone?.length && `Nobody’s written lately. ${o.mails ? 'Chats and mail' : 'Chats'} will be here, newest first.`),
      ...list('shared', o.shared.slice(0, 8).map((x): Row => { const name = x.title || 'Untitled', end = x.end ?? (x.sealed ? 'Sealed' : undefined); return { id: `shared:${x.id}`, title: name, ...(x.detail ? { detail: x.detail } : {}), ...(end ? { end } : {}), ...(x.type === 'person' ? faceIs(x.id, name, o.photo(everyone?.find((p) => p.id === x.id)?.account)) : { glyph: glyphOf(x) }), href: hrefOf(x) }; }), { title: 'Shared with you' }),
      ...list('near', o.near.map((p) => ({ ...oneRow(p, o.photo(p.account)), id: `near:${p.id}` })), { title: 'Birthdays soon' }),
      ...(everyone?.length ? list('everyone', everyone.slice(0, o.all).map((p) => oneRow(p, o.photo(p.account))), { title: 'Everyone', ...more('all:more', everyone.length > o.all) }) : []),
      ...(o.lost ? list('lost', [{ id: 'lost', title: o.lost.title, detail: o.lost.text, glyph: 'people', tone: 'late', acts: [{ id: 'people:again', label: 'Try again' }] }]) : []),
      { id: 'start', k: 'acts', acts: start }, ...list('rest', [{ id: 'bin', title: 'Bin', glyph: 'bin', href: '/bin?kind=person' }])],
    acts: [{ id: 'find', label: 'Find someone or something said', glyph: 'search', href: `${o.at}?find=` }, ...(o.chats ? [{ id: 'chat', label: 'New chat', glyph: 'plus' }] : [])] };
}
