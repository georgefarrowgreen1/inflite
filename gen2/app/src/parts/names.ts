// What people in someone's spaces are called.
import { me } from '../data.ts'; import { useSpaces } from './where.tsx'; import { calledIn } from './words.ts';

const GONE = 'Someone who’s left';
/** Who's in a space, by as much of their name as tells them from the others; "You" for yourself. */
export function useNames(): { of: (account: string) => string; full: (account: string) => string; members: (space: string) => string[] } {
  const { spaces } = useSpaces(), mine = me.value?.account ?? '', all = spaces.flatMap((s) => s.members), known = new Map(all.map((m) => [m.account, m.name] as const));
  return { of: (a) => a === mine ? 'You' : calledIn(all, a) ?? GONE, full: (a) => a === mine ? 'You' : known.get(a) ?? GONE, members: (space) => spaces.find((s) => s.id === space)?.members.map((m) => m.account) ?? [] };
}
