// What can be done from anywhere, and what's typed read against it: what Ctrl+K opens (./palette.tsx) before anything's looked for. Pure.
import type { GlyphName } from '@inflite/ui';
import type { AddKind } from './draft.ts';
import { finder } from './find.ts';

export interface Offer { key: string; group: 'Do' | 'Go to' | 'Settings'; title: string; glyph: GlyphName; /** other words for it */ also?: string; /** it's there before anything's typed */ first?: true; href?: string; add?: AddKind }
export interface Can { mail: boolean; guest: boolean; owner: boolean; /** what's pinned, in their order */ apps: string[]; spaces: { id: string; name: string }[] }

const ADD: [AddKind, string, GlyphName, string, true?][] = [['event', 'an event', 'day', 'appointment calendar meeting', true], ['todo', 'a to-do', 'check', 'todo task reminder remind', true], ['note', 'a note', 'note', 'write', true], ['list', 'a list', 'list', 'checklist shopping'], ['bill', 'a bill', 'money', 'pay', true], ['person', 'a person', 'people', 'someone contact business'], ['place', 'a place', 'pin', 'somewhere address'], ['trip', 'a trip', 'trip', 'holiday travel plan']];
export const APPS: Record<string, [string, GlyphName, string]> = { weather: ['Weather', 'weather', 'forecast rain'], fitness: ['Fitness', 'fitness', 'training rides runs'], money: ['Money', 'money', 'bills subscriptions investments'], mail: ['Mail', 'mail', 'letters email inbox'], astra: ['Astra', 'astra', 'ride cycling'] };
/** By their names in Settings. (`guest`: theirs too.) Those that come and go, as what's left in the older InFlite does, are only there. */
const SETTINGS: [string, string, GlyphName, string, ('guest' | 'mail' | 'owner')?][] = [
  ['you', 'You', 'people', 'account name photo home time zone units email', 'guest'], ['look', 'Look', 'sun', 'theme dark light appearance pinned icon logo', 'guest'], ['notifications', 'Notifications', 'bell', 'alerts morning summary', 'guest'], ['rules', 'Rules', 'repeat', 'automation', 'guest'], ['likes', 'How I like things', 'clock', 'preferences keep clear before room assistants remember', 'guest'], ['changes', 'Changes', 'undo', 'history', 'guest'],
  ['spaces', 'Spaces', 'people', 'sharing shared', 'guest'], ['invitations', 'Invitations', 'plus', 'invite someone join'], ['mail', 'Mail', 'mail', 'address signature letters email', 'mail'], ['connections', 'Connections', 'link', 'calendars connect sync'], ['assistants', 'Assistants', 'chat', 'claude chatgpt ai mcp connector connect', 'guest'], ['jobs', 'Jobs', 'repeat', 'assistants regular scheduled plan my week'], ['assistants/everyone', 'Which assistants are allowed', 'chat', 'claude chatgpt ai mcp off pause everyone', 'owner'], ['tools', 'Tools', 'gear', 'tokens webhooks api'],
  ['access', 'What can get in', 'key', 'devices apps keys passkeys security', 'guest'], ['recovery', 'Ways back in', 'lock', 'recovery key trusted', 'guest'], ['fitness', 'Fitness', 'fitness', 'zones'], ['people', 'People', 'people', 'members guests', 'owner'], ['running', 'How InFlite is running', 'status', 'health', 'owner'],
  ['storage', 'Storage', 'file', 'room space kept offline maps', 'guest'], ['export', 'Take a copy', 'file', 'export download', 'guest'], ['shortcuts', 'Keyboard', 'list', 'shortcuts keys', 'guest'],
];
/** Everything this person can do or go to, and nothing they can't. */
export function offers({ mail, guest, owner, apps, spaces }: Can): Offer[] {
  const to = (title: string, href: string, glyph: GlyphName, also = '', first?: true): Offer => ({ key: `to ${href}`, group: 'Go to', title, glyph, also: `${also} go open`, href, ...(first && { first }) });
  const every = [...new Set([...apps, ...Object.keys(APPS)])].filter((id) => APPS[id] && (id !== 'mail' || mail));
  return [
    ...ADD.map(([add, a, glyph, also, first]): Offer => ({ key: `add ${add}`, group: 'Do', title: `Add ${a}`, glyph, also: `${also} new make create`, add, ...(first && { first }) })),
    ...(mail ? [{ key: 'write', group: 'Do', title: 'Write a mail', glyph: 'mail', also: 'letter email message new send', first: true, href: '/mail/new' } as const] : []),
    // (not `/`, which is whichever of the three was used last)
    to('Today', '/day', 'day', 'day home', true), to('Week', '/week', 'day', 'calendar'), to('Month', '/month', 'day', 'calendar'), to('People', '/people', 'people', 'chats messages contacts', true), to('Library', '/library', 'library', 'everything', true), to('Ask', '/ask', 'chat', 'hive question', true),
    ...every.map((id) => to(APPS[id]![0], `/${id}`, APPS[id]![1], APPS[id]![2], apps.includes(id) || undefined)), ...spaces.map((s) => to(s.name, `/space/${encodeURIComponent(s.id)}`, 'people', 'space shared', true)),
    to('Notes', '/library?kind=note', 'note'), to('Lists', '/library?kind=list', 'list'), to('Files', '/library?kind=file', 'file', 'photos documents'), to('Trips', '/library?kind=trip', 'trip'), to('Routes', '/library?kind=route', 'route'), to('Rain map', '/weather/map', 'rain', 'weather radar'),
    to('Bin', '/bin', 'bin', 'removed deleted'), to('Settings', '/settings', 'gear', 'preferences', true),
    ...SETTINGS.filter(([, , , , who]) => who === 'guest' || (who === 'mail' ? mail : who === 'owner' ? owner : !guest)).map(([page, title, glyph, also]): Offer => ({ key: `set ${page}`, group: 'Settings', title, glyph, also: `${also} settings`, href: `/settings/${page}` })),
  ];
}
/** Those whose name, or another word for them, has what was typed. By its name comes first. */
export function matching(q: string, all: Offer[]): Offer[] {
  const has = finder(q), low = q.trim().toLowerCase(), by = (o: Offer) => o.title.toLowerCase().startsWith(low) ? 0 : has(o.title) ? 1 : 2; return all.filter((o) => has(`${o.title} ${o.also ?? ''}`)).toSorted((a, b) => by(a) - by(b));
}
const KINDS: Record<string, AddKind> = { event: 'event', 'to-do': 'todo', todo: 'todo', 'to do': 'todo', task: 'todo', note: 'note', list: 'list', bill: 'bill', person: 'person', place: 'place', trip: 'trip' };
/** “Add a to-do buy milk”, or “note: the code for the gate”: what to add, with its name. Null for anything else, and for one with no name, which `matching` has. */
export function adding(q: string): { kind: AddKind; title: string } | null {
  const m = /^\s*(?:(?:add|new|make|create)\s+(?:an?\s+|the\s+)?(event|to-do|to ?do|task|note|list|bill|person|place|trip)(?:\s*:|\s)|(event|to-do|to ?do|task|note|list|bill|person|place|trip)\s*:)\s*(\S.*)$/i.exec(q); return m ? { kind: KINDS[(m[1] ?? m[2])!.toLowerCase()]!, title: m[3]!.trim() } : null;
}
/** Whether it's more a question, or something to be done, than a name: then asking comes first. */
export const asking = (q: string) => /\?\s*$/.test(q) || /^\s*(?:ask|what|when|who|where|how|why|which|is|am|are|will|do|does|did|can|could|plan|remind|move|cancel|show)(?:['’]s)?\s+\S/i.test(q);
/** What Ask is asked: “ask” itself is only who. */
export const askOf = (q: string) => q.trim().replace(/^ask\s+(?=\S)/i, '');
export const nameOf = (kind: AddKind) => ADD.find(([k]) => k === kind)![1];
export const glyphOfAdd = (kind: AddKind) => ADD.find(([k]) => k === kind)![2];
