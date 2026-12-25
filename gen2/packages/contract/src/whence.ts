// Where something came from, when it can only be changed there: in the same words on every screen, in what core refuses, and in what Ask says. Pure.
import type { ItemType } from './items.ts';

export interface Whence { source: string; type?: ItemType; /** false: it came by way of somebody else, in a space they share */ mine?: boolean }
const NAMES: Record<string, string> = { google: 'Google', 'google-drive': 'Google Drive', icloud: 'iCloud', outlook: 'Outlook', 'apple-health': 'Apple Health', strava: 'Strava', garmin: 'Garmin', wahoo: 'Wahoo', 'gen1-fitness': 'Fitness in the older InFlite', 'gen1-chat': 'Chat' };
/** (one there can be several of has a `~` and which it is after its name) */
const kind = (source: string) => source.split('~')[0]!;
/** "Google Calendar", "your mail", "a calendar you follow by its link" */
export function placeOf({ source, type, mine = true }: Whence): string {
  const is = kind(source); if (is === 'mail') return mine ? 'your mail' : 'someone else’s mail'; if (is === 'gen1-day') return `${mine ? 'your' : 'someone else’s'} mail, in the older InFlite`;
  if (is === 'calendar-link' || is === 'gen1-calendar') return `a calendar ${mine ? 'you follow' : 'someone else follows'} ${is === 'calendar-link' ? 'by its link' : 'in the older InFlite'}`;
  if (is === 'google') return type === 'event' ? 'Google Calendar' : type === 'person' ? 'Google Contacts' : 'Google'; return NAMES[is] ?? (is.startsWith('gen1-') ? 'the older InFlite' : 'somewhere else');
}
/** Why it can't be changed here, and what to do about it. */
export function whyFixed(x: Whence): string {
  const is = kind(x.source), what = `This comes from ${placeOf(x)}, so what it says can’t be changed here.`;
  // (somebody else's isn't theirs to go and change)
  return x.mine === false || is === 'gen1-day' ? what : is === 'mail' ? `${what} If it isn’t right, say so on the letter.` : `${what} Change it ${is.endsWith('calendar') || is === 'calendar-link' ? 'in that calendar' : 'there'}.`;
}
/** What a connection's called in a sentence. Two of them are named for what they are, which reads as a slip anywhere but in a list. `first`: it begins the sentence. */
export const callIt = (name: string, first = false): string => { const is = name === 'Another mailbox' ? 'this mailbox' : name === 'Calendar link' ? 'this calendar' : name; return first && is !== name ? `T${is.slice(1)}` : is; };
/** And away from its own page, where “this” would be nothing in particular. */
export const callThere = ({ name, account }: { name: string; account?: string }): string => name === 'Another mailbox' ? account ?? 'A mailbox you connected' : name === 'Calendar link' ? 'A calendar you follow' : name;
/** The letter it was found in, by what mail calls it (services/mail/src/found.ts). A date of a repeat is from the letter all of it came in, and a trip from its first booking's. Null: it isn't from one. */
export function letterOf(x: { source: string; ref?: string; type: ItemType; data?: unknown }): string | null {
  if (x.source !== 'mail' || !x.ref) return null; const first = x.type === 'trip' ? (x.data as { parts?: { id: string }[] } | undefined)?.parts?.[0]?.id : undefined;
  return x.type === 'trip' ? first ? `booking:${first}` : null : x.ref.replace(/^return:/, 'parcel:').replace(/~\d{4}-\d\d-\d\d$/, '');
}
