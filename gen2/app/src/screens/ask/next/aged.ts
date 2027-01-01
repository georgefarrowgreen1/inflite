// “Will Ada be 39 by the wedding”: how old somebody is on a day that's a thing's own, or that they've said. It's one sum over their birthday and that day, and it's the same one for InFlite's own page (./own-ask.ts) as for whether anybody else's answer is so (./truth.ts). Pure.
import { addDays } from '../../../parts/words.ts';
import { evened, figuresIn } from '../mind/figures.ts';
import { firstName, type Listed } from '../records.ts';
import type { Asking } from './claims.ts';
import type { World } from './held-world.ts';
import { timesOf } from './truth.ts'; import type { Named } from './way-find.ts';

/** What's asked of their age: who, how old, and whether it's to be that by then, or just then (“when we go”). */
export interface AgeAsked { who: Listed; n: number; by?: 'by' | 'before' }
const IS = /\b(?:be|is|turn|turns|turning|turned|been|hit|hits|reach|reached)\s+(?:(?:already|still|a|the age of|age|aged)\s+)*$/i;
const YES = /^\W*(?:(?:so|and|but|ok|okay|well|oh)\W+)*(?:will|is|are|does|do|has|have)\b/i;
/** How old it says that somebody is, or will be, in words of its own: “she'll still be 38”. */
export function ageIn(s: string): number | undefined { const e = ` ${evened(s)} `, all = figuresIn(s).figs.filter((f) => f.is === 'num' && !f.unit && Number.isInteger(f.n) && f.n > 0 && f.n < 130 && (IS.test(e.slice(0, Math.max(f.i, e.indexOf(f.put, f.i)))) || /[’']s\s+(?:(?:still|already|only|just)\s+)*$/i.test(e.slice(0, Math.max(f.i, e.indexOf(f.put, f.i)))))); return all.length === 1 ? all[0]!.n : undefined; }
export function agedIn(x: Asking): AgeAsked | null {
  const { f, kinds, said } = x; /* (“will Ada be 39 when we go”: that “when” is of the day, and it's yes or no all the same) */ if (kinds.length && kinds.join() !== 'yes' && !(kinds.join() === 'when' && YES.test(said)) || f.people.length !== 1 || f.things.length > 1 || /\b(?:was|were|did)\b/i.test(said)) return null; const n = ageIn(f.said.replace(new RegExp(`(?<!\\p{L})(?:${f.people[0]!.name}|${firstName(f.people[0]!.name)})(?![\\p{L}’'])`, 'giu'), ' ').replace(/\s+/g, ' ')); if (n === undefined || !f.things.length && !f.w.day) return null;
  const by = /\b(before|by|in time for)\b/i.exec(f.bare)?.[1]?.toLowerCase(); return { who: f.people[0]!, n, ...(by ? { by: by === 'before' ? 'before' as const : 'by' as const } : {}) };
}
/** What that comes to: the day, how old they are on it, and whether it's so. Null: it isn't asked, or the day or the year that they were born isn't known. */
export function agedBy(x: Asking, w: World): (AgeAsked & { day: string; age: number; yes: boolean; /** it's on for some days, and they've their birthday in the middle of it: so they're one and then the other */ ages?: number[] }) | null {
  const a = agedIn(x); if (!a) return null; const it = x.f.things[0], [first, last] = it ? daysOf(w, it) : [x.f.w.day, x.f.w.to]; if (!first) return null;
  /* (in the middle of it, it's what's left of it that's still to come. And “by the end of it”, or back from it, is its last day, where “by” it is its first) */ const over = !!last && last > first, day = it && over && OVER.test(x.f.bare) ? last : over && it && first <= w.c.today && last > w.c.today ? addDays(w.c.today, 1) : first, age = ageAt(w, a.who.name, a.by === 'before' ? addDays(day, -1) : day); if (day <= w.c.today || age === undefined) return null;
  /* (“in September” is any day of it, and so is “while we're away”) */ const to = over && last > day ? last : day, then = ageAt(w, a.who.name, to)!; if (to !== day && then !== age && !a.by && a.n === then) return { ...a, day: to, age: then, yes: true, ...(it ? { by: 'by' as const } : {}), ages: [age, then] };
  return { ...a, day, age, yes: a.by ? age >= a.n : age === a.n, ...(it && to !== day && then !== age ? { ages: [age, then] } : {}) };
}
/** It's of when it's over, and not of when it begins. */
const OVER = /\bend of\b|\b(?:back|home) from\b|\bafter\b/i;
/** The first day of something and the last, the next time that it's on. */
function daysOf(w: World, it: Named): [string | undefined, string?] { const all = timesOf(w, it), one = all.find((s) => s.b > w.now); if (!one) return [it.day]; const its = one.whole ? all.filter((s) => s.whole && s.id === one.id).map((s) => s.day) : [one.day]; return [its[0], its.at(-1)]; }
/** How old somebody is on a day. */
export function ageAt(w: World, name: string, day: string): number | undefined { const b = w.born.find((x) => x.name === name)?.on; return b && /^\d{4}-/.test(b) ? Number(day.slice(0, 4)) - Number(b.slice(0, 4)) - (day.slice(5) < b.slice(5) ? 1 : 0) : undefined; }
