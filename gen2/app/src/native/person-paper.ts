// What's on somebody's own page, in the app's page for it (person.tsx): what the web's says (../screens/person.tsx), in the same words. Pure.
import type { AnswerOf, Brief } from '@inflite/contract';
import { glyphOf, hrefOf, kindName, kindOf, type Entry } from '../parts/kinds.ts';
import { entrySaid } from '../parts/said.ts';
import { dialled, letterSaid, type MailRow } from '../parts/talk.ts';
import { ago, birthdayName, count, listOf } from '../parts/words.ts';
import { list, quietly } from './bits.ts';
import type { Act, Paper, Part, Row } from './paper.ts';

type Got = AnswerOf<'people.get'>;
export interface PersonIn {
  id: string; name: string; /** their picture, once the app has it */ pic?: string; business: boolean; clock: { now: number; zone: string }; /** under their name: a birthday, that they're blocked, where they are */ lead?: string;
  phones: string[]; emails: string[]; address?: string; birthday?: string; turns?: number; notes?: string;
  /** what the first button does: opens their chat, asks for one, is waiting to be answered, answers them, or lets them back */ chat: { is: 'open'; href: string } | { is: 'ask' | 'asked' | 'answer' | 'blocked' } | null; /** that can be taken back here */ takes: boolean; /** nothing's to be sent just now */ away: boolean; mails: boolean;
  /** the chat there is, whether or not it can be opened now */ said?: { href: string; detail: string; end?: string; unread: number }; letters: MailRow[];
  plans: Brief[]; shared: Brief[]; before: Brief[]; /** the spaces they're both in */ both: { id: string; name: string; household: boolean; people: number; called: string }[]; elsewhere: { name: string; ways: string[] }[];
  /** where they've said they are, and how they're known in Chat */ place?: string; inChat?: string; /** they may be somebody that's here already */ like?: { name: string; goesBy: string; shares: string[] }; made: boolean;
  /** what a rule or somebody else did, for a week */ because?: { text: string; undo: boolean }; history: Entry[]; /** their chat can't be opened, and People says why */ shut: boolean; /** why it can't be changed here */ fixed: string | null; blocks: boolean; reports: boolean; /** how removing them is asked about */ gen1: boolean;
  /** what's to be said before anything */ over: Part[]; /** a picture the app has of somebody in a list */ face: (id: string) => string | undefined;
}
const row = (x: Brief, pic?: (id: string) => string | undefined): Row => { const kind = kindOf(x), title = x.title || 'Untitled', end = x.end ?? (x.sealed ? 'Sealed' : kind === 'document' ? undefined : kindName(x)), p = pic?.(x.id); return { id: `item:${x.id}`, title, ...(x.detail ? { detail: x.detail } : {}), ...(end ? { end } : {}), ...(kind === 'person' || kind === 'business' ? { face: { id: x.id, name: title, ...(p ? { pic: p } : {}) } } : { glyph: glyphOf(x) }), href: hrefOf(x) }; };
/** The four that are at the top: only those there's a way to do. */
export function four(o: PersonIn): Act[] {
  const c = o.chat, off = o.away ? { off: true } : {};
  return [...(!c || c.is === 'asked' ? [] : [c.is === 'open' ? { id: 'chat', label: 'Chat', glyph: 'chat', href: c.href } : c.is === 'blocked' ? { id: 'unblock', label: 'Unblock', glyph: 'undo', ...off } : { id: 'ask', label: c.is === 'answer' ? 'Chat' : 'Ask to chat', glyph: 'chat', ...off }]),
    ...(o.phones[0] ? [{ id: 'call:0', label: 'Call', glyph: 'phone' }] : []), ...(o.mails && o.emails[0] ? [{ id: 'mail', label: 'Mail', glyph: 'mail', href: mailTo(o.emails[0]) }] : []), { id: 'plan', label: 'Plan', glyph: 'calendar' }];
}
const mailTo = (address: string) => `/mail/new?to=${encodeURIComponent(address)}`;
/** What can be done with them, in the corner: what the web's own menu has. What can't be changed here says why when it's pressed. */
export const menu = (o: PersonIn): Act[] => [o.made ? { id: 'keep', label: 'Keep their details', glyph: 'edit' } : { id: 'edit', label: 'Change their details', glyph: 'edit' }, { id: 'join', label: 'They’re also someone else here', glyph: 'link' }, ...(o.blocks ? [{ id: 'block', label: 'Block them', glyph: 'stop' }] : []), ...(o.reports ? [{ id: 'report', label: 'Report this person', glyph: 'flag' }] : []),
  ...(o.made ? [] : [{ id: 'remove', label: 'Remove them', glyph: 'bin', ...(o.fixed ? {} : { kind: 'danger' as const, sure: { title: `Remove ${o.name}?`, detail: `Their details go in the Bin for 30 days. ${o.gen1 ? 'Your chat stays, and so do plans they’re in.' : 'Plans they’re in stay.'}`, label: 'Remove' } }) }])];
export function personPaper(o: PersonIn): Omit<Paper, 'at'> {
  const first = o.business ? o.name : o.name.split(' ')[0]!, { now, zone } = o.clock, rides = o.before.filter((x) => x.type === 'activity'), rest = o.before.filter((x) => x.type !== 'activity'), born = o.birthday || o.turns !== undefined, ways = [...o.phones, ...o.emails].length > 0 || !!o.address || o.elsewhere.length > 0;
  const about: Row[] = [...(born ? [{ id: 'about:birthday', title: 'Birthday', detail: [o.birthday && birthdayName(o.birthday), o.turns !== undefined && `turning ${o.turns}`].filter(Boolean).join(', '), glyph: 'calendar' }] : []), ...(o.place ? [{ id: 'about:place', title: 'Where they are', detail: o.place, glyph: 'pin' }] : []), ...(o.inChat ? [{ id: 'about:chat', title: 'In Chat', detail: o.inChat, glyph: 'chat' }] : []),
    ...(o.both[0] ? [{ id: 'about:here', title: 'On InFlite', detail: `${o.both[0].called}, in ${listOf(o.both.map((s) => s.name))}`, glyph: 'people' }] : []), ...(o.notes ? [{ id: 'about:notes', title: 'Your notes', detail: o.notes, glyph: 'note' }] : [])];
  const bare = !(o.chat?.is === 'open') && !o.said && !o.letters.length && !o.plans.length && !o.shared.length && !o.both.length && !o.emails.length && !o.phones.length;
  return { title: o.name, ...(o.lead ? { says: o.lead } : {}), look: 'plain', hero: { sort: 'person', face: { id: o.id, name: o.name, ...(o.pic ? { pic: o.pic } : {}) } }, parts: [
    ...o.over, { id: 'do', k: 'acts', acts: four(o) },
    ...(o.chat?.is === 'asked' ? list('asked', [{ id: 'asked', title: 'Asked to chat', detail: 'They haven’t answered yet.', glyph: 'clock', ...(o.takes ? { acts: [{ id: 'unask', label: 'Take it back', ...(o.away ? { off: true } : {}) }] } : {}) }]) : []),
    ...(o.because ? list('because', [{ id: 'because', title: o.because.text, glyph: 'repeat', ...(o.because.undo ? { acts: [{ id: 'because:undo', label: 'Undo' }] } : {}) }]) : []),
    ...(o.like ? list('like', [{ id: 'like', title: 'Is this the same person?', detail: `${o.made ? `You already have a ${o.like.name} in your people.` : `Someone who goes by ${o.like.goesBy} is in ${listOf(o.like.shares)} with you.`} Anyone can choose the name they go by, so say so only if you know it’s them. If not, leave this.`, glyph: 'people', acts: [{ id: 'same', label: 'They’re the same person' }] }]) : []),
    ...list('plans', o.plans.map((x) => row(x, o.face)), { title: 'Coming up' }),
    ...list('said', [...(o.said ? [{ id: 'said:chat', title: 'Chat', ...(o.said.detail ? { detail: o.said.detail } : {}), end: o.said.unread ? `${o.said.unread} new` : o.said.end ?? 'Sealed', glyph: 'chat', ...(o.said.unread ? { tone: 'unread' as const } : {}), href: o.said.href }] : []), ...o.letters.slice(0, 5).map((t): Row => ({ id: `said:${t.id}`, title: letterSaid({ ...t, preview: '' }, 'No subject'), ...(t.preview ? { detail: t.preview } : {}), end: ago(t.at, now, zone), glyph: 'mail', ...(t.unread ? { tone: 'unread' as const } : {}), href: `/people/mail/${encodeURIComponent(t.id)}` }))], { title: 'What you’ve said' }),
    ...list('rides', rides.map((x) => row(x, o.face)), { title: 'Rides together' }),
    ...list('shared', [...o.both.map((s): Row => ({ id: `space:${s.id}`, title: s.name, detail: `${s.household ? 'Household' : 'Group'}, ${count(s.people, 'person', 'people')}`, face: { id: s.id, name: s.name }, href: `/space/${s.id}` })), ...o.shared.map((x) => row(x, o.face))], { title: `Shared with ${first}` }),
    ...list('about', about, { title: `About ${first}` }),
    ...(ways ? list('reach', [...o.phones.map((p, i): Row => ({ id: `phone:${i}`, title: p, end: 'Call', glyph: 'phone', press: `call:${i}` })), ...o.emails.map((e, i): Row => ({ id: `email:${i}`, title: e, glyph: 'mail', ...(o.mails ? { end: 'Mail', href: mailTo(e) } : { press: `write:${i}` }) })), ...(o.address ? [{ id: 'address', title: o.address, end: 'Address', glyph: 'pin' }] : []), ...o.elsewhere.flatMap((s, n) => s.ways.map((x, i): Row => ({ id: `else:${n}:${i}`, title: x, detail: `Written in ${s.name}, not by you`, glyph: 'people' })))], { title: 'How to reach them' }) : []),
    ...list('before', rest.map((x) => row(x, o.face)), { title: 'Before now' }),
    ...quietly('bare', bare && `There’s only ${first}’s name here so far. Add a number, an address or a birthday, and what you do together will gather on this page.`), ...quietly('shut', o.shut && `Your chat with ${first} can’t be opened just now. People says why.`),
    ...list('history', o.history.map((e): Row => ({ id: `past:${e.id}`, title: e.say, detail: `${entrySaid(e, zone, now)}${e.undo === 'cannot' && e.reason ? ` ${e.reason}` : ''}`, ...(e.undo === 'done' ? { end: 'Undone' } : {}), ...(e.undo === 'can' ? { acts: [{ id: `undo:${e.id}`, label: 'Undo' }] } : {}) })), { fold: 'History' })],
    acts: [{ id: 'more', label: 'More', glyph: 'more', acts: menu(o) }], up: { href: '/people', label: 'People' } };
}
/** Where a number or an address goes when it's pressed: to the phone's own. */
export const dials = (o: Pick<PersonIn, 'phones' | 'emails'>): Record<string, string> => ({ ...Object.fromEntries(o.phones.map((p, i) => [`call:${i}`, `tel:${dialled(p)}`])), ...Object.fromEntries(o.emails.map((e, i) => [`write:${i}`, `mailto:${e}`])) });
export type { Got };
