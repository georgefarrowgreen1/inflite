// What's on People, in the app's own page for it (people.tsx), from what the web's page has: ../screens/people.tsx says the same. Pure.
import { glyphOf, hrefOf } from '../parts/kinds.ts';
import { cap, dateName, dayAt, daysFrom } from '../parts/words.ts';
import { chatHref, isNew, waitingSaid, type Conversation, type Listed, type Request, type Way } from '../parts/talk.ts';
import { list, more, quietly, upTo, wholeOf } from './bits.ts';
import { LOCKED, lockedSaid, type Area } from './locks.ts';
import type { Act, Paper, Part, Row } from './paper.ts';
import type { KeptFound } from './parts-kept.ts';

export type Shared = { id: string; type: 'person' | 'event' | 'task' | 'place' | 'document' | 'message' | 'activity' | 'money' | 'trip'; kind?: string; title: string; detail?: string; end?: string; sealed?: boolean };
export interface PeopleIn {
  /** what of it's locked on this iPhone (./locks.ts): only that it is, and the way in */ shut?: readonly Area[];
  at: string; talks: Conversation[]; /** how many lines of each there's room for */ most: number; all: number; /** letters from people that haven't been read */ letters: number;
  /** undefined: not known yet */ everyone: Listed[] | undefined; shared: Shared[]; near: Listed[]; /** chats live here, so what's done to one from its line can be */ here: boolean; mails: boolean; /** there's a Chat for them at all */ chats: boolean;
  requests: Request[]; /** nothing's to be asked or answered just now */ away: boolean; standing: { title: string; text: string; way: Way } | null; /** what's to be said before anything */ notes: Part[]; /** people couldn't be read, and there's nothing from before */ lost?: { title: string; text: string };
  /** the way on from there is taken on this page, by an app with the rebuilt pages. `off`: it's on its way */ opens?: { off: boolean };
  /** the app that was built from the ground up: whoever they're closest to are in a pool, as big as they're close */ whole?: boolean;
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
/** As many as there's room for in the pool. */
export const POOL = 12;
export interface Near { id: string; name: string; group: boolean; /** 0 to 1 */ near: number; talk?: Conversation }
/** Who they're closest to just now, by what's on this page already: how lately they've talked, that a chat's nearer than a mail, who they've put at the top, and what's planned with them or coming up for them. Closest first. Never anybody who's only an address, or whom they've blocked. */
export function closest(talks: Conversation[], everyone: Listed[], now: number): Near[] {
  const known = new Map(everyone.map((p) => [p.id, p])), soon = (p: Listed | undefined) => p && under(p.detail) ? .3 : 0, out: Near[] = [];
  for (const t of talks) {
    const p = known.get(t.key); if (t.name.includes('@') || t.blocked || t.via === 'mail' && !p || p?.kind === 'business' || t.group && t.via === 'mail') continue; const days = t.at ? Math.max(0, now - t.at) / 864e5 : 365;
    out.push({ id: t.key, name: t.name, group: t.group, near: (t.via === 'chat' ? 1 : .6) * Math.exp(-days / 12) + (t.pinned ? .35 : 0) + (isNew(t) ? .15 : 0) + soon(p) - (t.group ? .1 : 0), talk: t });
  }
  const had = new Set(out.map((x) => x.id)); for (const p of everyone) if (!had.has(p.id) && p.kind !== 'business' && soon(p)) out.push({ id: p.id, name: p.name, group: false, near: .15 });
  const all = out.sort((a, b) => b.near - a.near || a.name.localeCompare(b.name)).slice(0, POOL), most = all[0]?.near ?? 0;
  // (beside whoever's closest, and by their place as well, so that a dozen who all wrote today aren't all one size)
  return all.map((x, i) => ({ ...x, near: Math.round(100 * Math.min(1, Math.max(0, .55 * (most > 0 ? Math.max(0, x.near) / most : 0) + .45 * (1 - i / Math.max(all.length - 1, 7))))) / 100 }));
}
/** As many as are ever put on one page: more than this and it would be too long to send (./paper.ts). The rest are found by name. */
export const PAGEFUL = 900;
function people(o: PeopleIn, everyone: Listed[]): Part[] {
  const talked = new Map(o.talks.filter((t) => !t.group).map((t) => [t.key, t])), sorted = byLetter(everyone), room = Math.min(o.all, PAGEFUL), out: Part[] = []; let left = room;
  for (const { letter, people } of sorted) { const some = people.slice(0, left); if (!some.length) break; left -= some.length; out.push({ id: `letter:${letter}`, k: 'list', title: letter, letter: true, rows: some.map((p) => oneRow(p, o.photo(p.account), lastSaid(talked.get(p.id), o.clock) ?? under(p.detail))) }); }
  const last = out.at(-1); if (last?.k === 'list' && everyone.length > room) last.end = room < PAGEFUL ? { id: 'all:more', label: 'Show more' } : { id: 'all:find', label: 'Find someone else', glyph: 'search', href: `${o.at}?find=` };
  return out;
}
/** How to begin with somebody, and what else is always here. */
const menuOf = (o: Pick<PeopleIn, 'chats' | 'mails'>): Act[] => [...(o.chats ? [{ id: 'chat', label: 'Chat', glyph: 'chat' }, { id: 'group', label: 'Group', glyph: 'people' }] : []), ...(o.mails ? [{ id: 'mail', label: 'Mail', glyph: 'mail', href: '/mail/new' }] : []), { id: 'person', label: 'Someone new', glyph: 'plus' }];
const findOf = (at: string): Act => ({ id: 'find', label: 'Find someone or something said', glyph: 'search', href: `${at}?find=` }), BIN: Row = { id: 'bin', title: 'Bin', glyph: 'bin', href: '/bin?kind=person' };
export function peoplePaper(o: PeopleIn): Omit<Paper, 'at'> {
  const { talks, everyone } = o, says = waitingSaid(talks, o.letters), asks = askedRows(o.requests, o.here, o.away, o.asker), s = o.standing, wide = s && s.way !== 'none' && s.way !== 'again', shut = o.shut ?? [];
  const start: Act[] = [...(o.chats ? [{ id: 'group', label: 'A group', glyph: 'people' }] : []), ...(o.mails ? [{ id: 'mail', label: 'A mail', glyph: 'mail', href: '/mail/new' }] : []), { id: 'person', label: 'Someone new', glyph: 'plus' }];
  // (somebody who's only an address so far is in the list and not among the faces. What's new is over what's been read, whichever's pinned: the faces have those)
  const pool = o.whole ? closest(talks, everyone ?? [], o.clock?.now ?? Date.now()) : [], faces = o.whole ? [] : o.glassy ? talks.filter((t) => !t.name.includes('@')).slice(0, 4) : [], lines = o.glassy ? talks.toSorted((a, b) => Number(isNew(b)) - Number(isNew(a)) || b.at - a.at) : talks, menu = menuOf(o);
  return { title: 'People', ...(says ? { says } : {}), look: o.whole ? 'plain' : 'strip',
    parts: [...o.notes, ...list('locked', shut.map((a) => ({ id: `locked:${a}`, title: LOCKED[a], glyph: 'lock', acts: [{ id: `lock:${a}`, label: 'Open' }] }))), ...(s ? list('standing', [{ id: 'standing', title: s.title, detail: s.text, glyph: 'chat', tone: 'late', ...(s.way === 'again' ? { acts: [{ id: 'chats:again', label: 'Try again' }] } : wide ? { acts: [{ id: 'chats:open', label: s.way === 'open' ? 'Open them' : s.way === 'setup' ? 'Make my key' : 'Bring them', ...(o.opens ? o.opens.off ? { off: true as const } : {} : o.whole ? {} : { href: wholeOf(o.at) }) }] } : {}) }]) : []),
      ...list('asked', asks), ...(asks.length && o.away ? quietly('asked:away', 'Answering needs a connection.') : []),
      ...(pool.length ? [{ id: 'faces', k: 'faces', items: pool.map(({ id, name, group, near, talk: t }) => { const pic = t ? o.face(t) : o.photo(everyone?.find((p) => p.id === id)?.account), fresh = t && isNew(t), href = t?.chat || t?.group ? t.href : `/people/${encodeURIComponent(id)}`;
        return { id: `face:${id}`, name: group ? name : first(name), ...faceIs(id, name, pic), ...(t && o.there?.(t) ? { on: true } : {}), href: t?.chat && t.via === 'mail' ? chatHref(t.chat.id, t.chat.kind === 'group') : href, near, ...(fresh ? { count: Math.max(1, t.unread), says: `${t.unread ? `${t.unread} new` : 'Marked as unread'}${t.detail ? `. ${t.detail}` : ''}` } : {}) }; }) } satisfies Part] : []),
      ...(faces.length ? [{ id: 'faces', k: 'faces', items: faces.map((t) => { const pic = o.face(t); return { id: `face:${t.key}`, name: t.group ? t.name : first(t.name), ...faceIs(t.key, t.name, pic), ...(o.there?.(t) ? { on: true } : {}), href: t.href }; }) } satisfies Part] : []),
      ...list('talks', lines.slice(0, o.most).map((t) => talkRow(t, o.here, o.face(t))), { ...(o.glassy ? { title: o.whole ? 'Lately' : 'Recent' } : {}), ...more('talks:more', talks.length > o.most) }), ...quietly('nobody', !talks.length && !shut.length && !!everyone?.length && `Nobody’s written lately. ${o.mails ? 'Chats and mail' : 'Chats'} will be here, newest first.`),
      ...list('shared', o.shared.slice(0, 8).map((x): Row => { const name = x.title || 'Untitled', end = x.end ?? (x.sealed ? 'Sealed' : undefined); return { id: `shared:${x.id}`, title: name, ...(under(x.detail) ? { detail: under(x.detail)! } : {}), ...(end ? { end } : {}), ...(x.type === 'person' ? faceIs(x.id, name, o.photo(everyone?.find((p) => p.id === x.id)?.account)) : { glyph: glyphOf(x) }), href: hrefOf(x) }; }), { title: 'Shared with you' }),
      ...list('near', o.near.map((p) => ({ ...oneRow(p, o.photo(p.account)), id: `near:${p.id}` })), { title: 'Birthdays soon' }),
      ...(o.glassy ? people(o, everyone ?? []) : everyone?.length ? list('everyone', everyone.slice(0, o.all).map((p) => oneRow(p, o.photo(p.account))), { title: 'Everyone', ...more('all:more', everyone.length > o.all) }) : []),
      ...(o.lost ? list('lost', [{ id: 'lost', title: o.lost.title, detail: o.lost.text, glyph: 'people', tone: 'late', acts: [{ id: 'people:again', label: 'Try again' }] }]) : []),
      ...(o.glassy ? [] : [{ id: 'start', k: 'acts', acts: start } satisfies Part]), ...list('rest', [BIN])],
    acts: [findOf(o.at), ...(o.glassy ? [{ id: 'new', label: 'New', glyph: 'plus', acts: menu }] : o.chats ? [{ id: 'chat', label: 'New chat', glyph: 'plus' }] : [])] };
}

/** Looking for someone, or for something that was said, for an app with the rebuilt pages (people-find.tsx). `q`: as it's typed. `s`: what's been looked for by it, and `on` whether that's enough to go on. */
export interface FindIn extends Pick<PeopleIn, 'at' | 'here' | 'away' | 'notes' | 'face' | 'photo'> { q: string; s: string; on: boolean; busy: boolean; /** chats and groups by their name */ groups: Conversation[]; people: Listed[]; chats: KeptFound[]; mail: KeptFound[]; /** what wasn't looked in, as it's locked on this iPhone */ shut: readonly Area[]; /** how far back older messages have come, while they still are */ back: string; /** why mail couldn't be looked through */ wrong: string }
export function findPaper(o: FindIn): Omit<Paper, 'at'> {
  const who: KeptFound[] = [...o.groups.map((t): KeptFound => ({ id: `talk:${t.key}`, title: t.name, ...(t.detail ? { detail: t.draft ? `Draft: ${t.detail}` : t.detail } : {}), ...(t.end ? { end: t.end } : {}), ...faceIs(t.key, t.name, o.face(t)), href: t.href })), ...o.people.slice(0, 12).map((p): KeptFound => { const said = under(p.detail); return { id: `one:${p.id}`, title: p.name, ...(said ? { detail: said } : {}), ...faceIs(p.id, p.name, o.photo(p.account)), href: `/people/${encodeURIComponent(p.id)}` }; })];
  const some = (id: string, title: string, rows: KeptFound[]): Part[] => rows.length ? [{ id, k: 'found', title, rows }] : [], any = who.length + o.chats.length + o.mail.length > 0, chats = o.shut.includes('chats');
  return { title: 'Find someone', look: 'plain', up: { href: o.at, label: 'People' }, parts: [{ id: 'find', k: 'find', label: 'Find someone, or something they said', value: o.q, holds: 'A name, or a few words', most: 200, ...(o.q ? {} : { first: true as const }) }, ...o.notes,
    ...some('people', 'People', who), ...some('chats', 'In your chats', o.chats), ...some('mail', 'In your mail', o.mail),
    ...(!o.on || any ? [] : o.busy ? [{ id: 'looking', k: 'going', label: 'Looking' } satisfies Part] : [{ id: 'none', k: 'none', glyph: 'search', title: `Nothing matches “${o.s.length > 60 ? `${upTo(o.s, 60)}…` : o.s}”`, text: 'Try one word, or the start of a name.' } satisfies Part]),
    ...quietly('about', !o.on && !chats && (o.here ? 'Chats are looked through on this device.' : 'Chats are looked through on this device, so only what’s been opened here can be found.')), ...quietly('back', o.here && !chats && o.back), ...quietly('wrong', !!o.wrong && `Your mail couldn’t be looked through. ${o.wrong}`),
    ...quietly('shut', !!o.shut.length && `${lockedSaid(o.shut)}, so ${o.shut.length > 1 || chats ? 'they aren’t' : 'it isn’t'} searched.`)] };
}

/** All that the kept page is made from. `face`, `there` and the like aren't here: a face is by somebody's own account, and nothing's said of when they were last heard from. */
export type Kept = Pick<PeopleIn, 'at' | 'chats' | 'mails' | 'all' | 'photo'> & { everyone: Listed[]; /** who they're closest to, by id, and how close: 0 to 1 */ near: { id: string; near: number }[] };
/** A day, as core says one of a birthday. Anything else under a name may be a plan's own words. */
const SOON = /^Birthday (?:on )?(today|tomorrow|(?:Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day|\d{1,2} (?:January|February|March|April|May|June|July|August|September|October|November|December)(?: \d{4})?)$/;
/** People as the app may keep it to open on (keep.ts): names, faces, whose birthday it nearly is, and how to begin with somebody. It's made from what's named here and nothing else, never by taking parts out of
 *  the page above: what somebody said, asked for or shared, where they are and what's planned with them aren't for it. Somebody known only by an address or a number hasn't a name to keep. */
export function keptPeople(o: Kept): Omit<Paper, 'at'> {
  const named = o.everyone.filter((p) => !!under(p.name)), by = new Map(named.map((p) => [p.id, p])), face = (p: Listed) => faceIs(p.id, p.name, o.photo(p.account)), href = (p: Listed) => `/people/${encodeURIComponent(p.id)}`;
  const row = (p: Listed, id = `one:${p.id}`, detail?: string): Row => ({ id, title: p.name, ...(detail ? { detail } : {}), ...face(p), href: href(p) }), pool = o.near.flatMap((x) => { const p = by.get(x.id); return p ? [{ id: `face:${p.id}`, name: first(p.name), ...face(p), href: href(p), near: x.near }] : []; });
  const soon = named.flatMap((p) => { const day = SOON.exec(p.detail ?? '')?.[1]; return day ? [row(p, `near:${p.id}`, cap(day))] : []; }), letters: Part[] = []; let left = Math.min(o.all, PAGEFUL);
  for (const { letter, people } of byLetter(named)) { const some = people.slice(0, left); if (!some.length) break; left -= some.length; letters.push({ id: `letter:${letter}`, k: 'list', title: letter, letter: true, rows: some.map((p) => row(p)) }); }
  return { title: 'People', look: 'plain', parts: [...(pool.length ? [{ id: 'faces', k: 'faces', items: pool } satisfies Part] : []), ...list('near', soon, { title: 'Birthdays soon' }), ...letters, ...list('rest', [BIN])], acts: [findOf(o.at), { id: 'new', label: 'New', glyph: 'plus', acts: menuOf(o) }] };
}
