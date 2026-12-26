// Who can see something and who may change it, worked out before anyone's shown a button that would be refused. Pure.
import type { Item, NewItem } from '@inflite/contract';
import { whyFixed } from '@inflite/contract/whence.ts';
import { tellApart, withName } from './apart.ts';
import type { Space } from './kinds.ts';
import { count, listOf } from './words.ts';

export type Placed = Pick<Item, 'space'> & Partial<Pick<Item, 'readonly' | 'sealed' | 'source' | 'ref' | 'type'>>;
/** Whether it came by way of this person, and not somebody they share a space with: only they're told what it's called where it came from. */
export const ofTheirs = (x: Placed) => x.space === 'me' || x.ref !== undefined;
const of = (id: string, spaces: Space[]) => spaces.find((s) => s.id === id);
/** What each person in a space is called there: by their first name, if that's theirs alone. */
const named = (s: Space) => { const all = tellApart(s.members); return (account: string) => all.get(account) ?? 'Someone'; };
export const mine = (space: string, spaces: Space[] = []) => space === 'me' || of(space, spaces)?.kind === 'private';
/** Whether this person may change what's in a space. A space not heard of yet is taken as one they can only look at. */
export const mayEditIn = (space: string, spaces: Space[]) => space === 'me' || ['owner', 'edit'].includes(of(space, spaces)?.role ?? '');
/** Null when they may change it, or why they can't, as a sentence. */
export function whyNot(x: Placed, spaces: Space[]): string | null {
  if (!mayEditIn(x.space, spaces)) return `You can look at what’s in ${of(x.space, spaces)?.name ?? 'this space'}, but not change it.`;
  return x.readonly ? whyFixed({ source: x.source ?? '', type: x.type, mine: ofTheirs(x) }) : null;
}
/** What a bill from somebody's mail says can't be changed here, but that it's paid is theirs to say, as Day and Money offer it (services/core/src/views/day.ts, `payable`). */
export const paysHere = (x: Item, spaces: Space[]) => x.type === 'money' && x.data.kind === 'bill' && !x.data.repeat && mayEditIn(x.space, spaces);
/** Null when something can go to `to`, or why it can't, as a sentence. It stays with whoever added it, so it goes only where they are:
 *  their own things, or a space they're in too. (Whoever runs a space has what was added by someone who's left.) */
export function staysWith(x: Pick<Item, 'space' | 'owner'>, to: string, spaces: Space[], me: string): string | null {
  const from = of(x.space, spaces); if (x.space === to || mine(x.space, spaces) || !from) return null;
  const who = from.members.find((m) => m.account === x.owner) ?? from.members.find((m) => m.role === 'owner'), there = of(to, spaces); if (!who || (mine(to, spaces) ? who.account === me : there?.members.some((m) => m.account === who.account))) return null;
  const name = named(from)(who.account); return who.account === me ? `You added this, and you’re not in ${there?.name ?? 'that space'}.` : mine(to, spaces) ? `${withName(name, 'added this')}, so only they can take it out of ${from.name}.` : `${withName(name, 'added this')} and isn’t in ${there?.name ?? 'that space'}, so it stays in ${from.name}.`;
}
const TIES = new Set(['list', 'from', 'folder', 'series', 'poll', 'same', 'split', 'owed', 'packing']);
/** The same thing again, for somewhere else: what it says, without what ties it to where it was. Null for what can't be made here, as a file can't. */
export function copyOf(i: Item, space: string): NewItem | null {
  if (i.sealed || i.type === 'message' || (i.type === 'document' && (i.data.kind === 'file' || i.data.kind === 'folder'))) return null;
  if (i.type === 'event' && !i.starts && !i.allDay) return null; const data = Object.fromEntries(Object.entries(i.data).filter(([k]) => !TIES.has(k))); if (i.type === 'trip') data.parts = (i.data.parts ?? []).map(({ ticket: _, ...p }) => p);
  return { type: i.type, title: i.title, space, ...(i.starts ? { starts: i.starts } : {}), ...(i.ends ? { ends: i.ends } : {}), ...(i.allDay ? { allDay: i.allDay } : {}), ...(i.allDayUntil ? { allDayUntil: i.allDayUntil } : {}), data } as NewItem;
}
/** The spaces someone can put something in: their own first. */
export const writable = (spaces: Space[]) => spaces.filter((s) => s.kind !== 'private' && mayEditIn(s.id, spaces));
/** "Only you", "You, Tom and Ada", "You and 6 others in Ride club" */
export function whoSees(space: string, spaces: Space[], me: string): string {
  if (mine(space, spaces)) return 'Only you'; const s = of(space, spaces); if (!s) return 'People in a shared space';
  const name = named(s), others = s.members.filter((m) => m.account !== me).map((m) => name(m.account)); return !others.length ? `Only you so far, in ${s.name}` : others.length > 3 ? `You and ${count(others.length, 'other')} in ${s.name}` : listOf(['You', ...others]);
}
/** "Household. You and Tom" */
export function whoIsIn(s: Space, me: string): string { const name = named(s), others = s.members.filter((m) => m.account !== me).map((m) => name(m.account)); return `${s.kind === 'household' ? 'Household' : 'Group'}. ${!others.length ? 'Only you so far' : others.length > 4 ? `You and ${count(others.length, 'other')}` : listOf(['You', ...others])}`; }
/** How something's kept, in a sentence that says who can read it. */
export function keptAs(x: Placed, spaces: Space[], me: string): string {
  if (x.sealed) return 'Sealed. Only your devices can open it, and InFlite can’t.'; if (mine(x.space, spaces)) return 'Private. Only you can see it.';
  const who = whoSees(x.space, spaces, me); return `Shared. ${withName(who, 'can see it')}.`;
}
