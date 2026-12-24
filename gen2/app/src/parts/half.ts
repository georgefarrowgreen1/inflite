// What's half written on this device: nothing sends it, and only whoever began it can finish it or let it go. Which names those are is HALF, in
// packages/client/src/store.ts; what each is called, and where it's finished, is here. Pure.
import { cap, count, listOf } from './words.ts';

type Who = 'you' | 'they';
interface Kind { is: RegExp; one: string; does: string; at: (rest: string) => string }
const KINDS: Kind[] = [
  { is: /^route\.draft$/, one: 'route', does: 'planning', at: () => '/fitness/routes/new' },
  { is: /^draft:plan$/, one: 'plan', does: 'making', at: () => '/fitness/plan/new' },
  // (`new`, `file`, or `change:` or `copy:` and which: screens/fitness/workout-draft.ts)
  { is: /^draft:workout:(.*)$/, one: 'workout', does: 'writing', at: (s) => { const [how, id] = [s.split(':')[0], encodeURIComponent(s.slice(s.indexOf(':') + 1))]; return `/fitness/workouts/new${how === 'change' ? `?change=${id}` : how === 'copy' ? `?from=${id}` : how === 'file' ? '?file=1' : ''}`; } },
  { is: /^draft:([a-z]{3}_.*)$/, one: 'note', does: 'writing', at: (id) => `/note/${id}` },
], OTHER: Kind = { is: /^/, one: 'thing', does: 'writing', at: () => '/' };
const kindOf = (name: string) => KINDS.find((k) => k.is.test(name)) ?? OTHER;
/** Where it's finished. */
export const placeOf = (name: string): string => { const k = kindOf(name); return k.at(k.is.exec(name)?.[1] ?? ''); };
/** "a route you were planning and 2 workouts you were writing": in the order they're given, those of a kind together. */
export function halfSaid(names: string[], who: Who = 'you'): string {
  const of = new Map<Kind, number>(); for (const n of names) { const k = kindOf(n); of.set(k, (of.get(k) ?? 0) + 1); }
  return listOf([...of].map(([k, n]) => `${n === 1 ? `a ${k.one}` : count(n, k.one)} ${who} were ${k.does}`));
}
/** "A route you were planning isn’t finished" */
export const unfinished = (names: string[], who?: Who): string => `${cap(halfSaid(names, who))} ${names.length === 1 ? 'isn’t' : 'aren’t'} finished`;

/** What signing out here would lose: how much is still to be sent, and the names of what's half written. */
export interface Lost { n: number; half: string[] }
export const lostOf = (all: number, half: string[]): Lost => ({ n: Math.max(0, all - half.length), half });
export const anyLost = (l: Lost): boolean => l.n > 0 || l.half.length > 0;
