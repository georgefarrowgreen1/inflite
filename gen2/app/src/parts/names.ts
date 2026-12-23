// What people in someone's spaces are called.
import { me, useRoute } from '../data.ts'; import { tellApart } from './apart.ts'; import { useSpaces } from './where.tsx'; import { sameName } from './words.ts';
export { tellApart, withName } from './apart.ts';

const GONE = 'Someone who’s left';
/** Who's in a space, by as much of their name as tells them from the others; "You" for yourself. `full` is their whole name, unless somebody else has just the same one. */
export function useNames(): { of: (account: string) => string; full: (account: string) => string; members: (space: string) => string[] } {
  const { spaces } = useSpaces(), mine = me.value?.account ?? '', all = spaces.flatMap((s) => s.members), known = new Map(all.map((m) => [m.account, m.name] as const)), alone = (a: string, name: string) => ![...known].some(([b, n]) => b !== a && sameName(n) === sameName(name));
  // (what they're called in People is only asked for when their own names won't do)
  const { data } = useRoute('people.list', [...known].some(([a, n]) => a !== mine && !alone(a, n)) ? {} : null, { fresh: 60e3 }), names = tellApart(all, data?.people, me.value?.zone);
  return { of: (a) => a === mine ? 'You' : names.get(a) ?? GONE, full: (a) => { const name = known.get(a); return a === mine ? 'You' : !name ? GONE : alone(a, name) && !/\S@\S/.test(name) ? name : names.get(a) ?? GONE; }, members: (space) => spaces.find((s) => s.id === space)?.members.map((m) => m.account) ?? [] };
}
