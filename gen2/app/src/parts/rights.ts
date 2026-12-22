// Who can see something and who may change it, worked out before anyone's shown a button that would be refused. Pure.
import type { Item } from '@inflite/contract';
import type { Space } from './kinds.ts';
import { count, listOf } from './words.ts';

type Placed = Pick<Item, 'space'> & { readonly?: boolean; sealed?: boolean };
const of = (id: string, spaces: Space[]) => spaces.find((s) => s.id === id);
export const mine = (space: string, spaces: Space[] = []) => space === 'me' || of(space, spaces)?.kind === 'private';
/** Whether this person may change what's in a space. A space not heard of yet is taken as one they can only look at. */
export const mayEditIn = (space: string, spaces: Space[]) => space === 'me' || ['owner', 'edit'].includes(of(space, spaces)?.role ?? '');
/** Null when they may change it, or why they can't, as a sentence. */
export function whyNot(x: Placed, spaces: Space[]): string | null {
  if (!mayEditIn(x.space, spaces)) return `You can look at what’s in ${of(x.space, spaces)?.name ?? 'this space'}, but not change it.`;
  return x.readonly ? 'This comes from somewhere that doesn’t take changes. Change it there.' : null;
}
/** The spaces someone can put something in: their own first. */
export const writable = (spaces: Space[]) => spaces.filter((s) => s.kind !== 'private' && mayEditIn(s.id, spaces));
/** "Only you", "You, Tom and Ada", "You and 6 others in Ride club" */
export function whoSees(space: string, spaces: Space[], me: string): string {
  if (mine(space, spaces)) return 'Only you'; const s = of(space, spaces); if (!s) return 'People in a shared space';
  const others = s.members.filter((m) => m.account !== me).map((m) => m.name.split(' ')[0]!); return !others.length ? `Only you so far, in ${s.name}` : others.length > 3 ? `You and ${count(others.length, 'other')} in ${s.name}` : listOf(['You', ...others]);
}
/** How something's kept, in a sentence that says who can read it. */
export function keptAs(x: Placed, spaces: Space[], me: string): string {
  if (x.sealed) return 'Sealed. Only your devices can open it, and InFlite can’t.'; if (mine(x.space, spaces)) return 'Private. Only you can see it.';
  const who = whoSees(x.space, spaces, me); return `Shared. ${who} can see it.`;
}
