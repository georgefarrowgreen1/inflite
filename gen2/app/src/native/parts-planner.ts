// (can.native 7) What the app's pages for planning a route are made of. The same in ios/Native/Sums/PlannerBits.swift, and held together by the made-up pages in ios/Fixtures/papers.
import type { Act, Chart, Fig, Row } from './paper.ts';

/** The planner, whole: the map that's the page, the field at its top, and the panel at its foot that has the route's own hills for an edge. What's pressed on the map comes back by
 *  the part's `id`, as any chart's does; `find` is what's typed, `find:enter` Return; `far` how long a loop, in `far.unit`. */
export interface Planner {
  /** the line called `way` is the route, and any that's `behind` one there might be instead */ map: { label: string } & Omit<Chart, 'foot' | 'acts' | 'chip' | 'cursor' | 'size'>;
  find: { hint: string; value: string; /** why there's nothing, or what's being done */ says?: string; /** none of them until it's being typed in */ items: Row[]; /** a new one puts the keyboard up */ wants?: number };
  /** metres up, evenly along `line`, and what's said of so many places along it. `at`: somewhere to show on it, 0 to 1, again at each new `n` */ hills?: { line: string; heights: number[]; says: string; spots: { far: string; high: string; on?: string }[]; at?: { to: number; n: number } };
  /** how far, how much up, about how long: not here until there's a route */ figs: Fig[]; /** they're of the one that was there before */ stale?: true;
  /** what the panel says before there are any */ lead?: { title: string; text?: string };
  /** in kilometres, or miles: `says` has # where the number goes */ far?: { label: string; value: number; from: number; to: number; unit: string; says: string; hint?: string };
  /** what it goes through, in place of how far: pressed, the panel's pulled up */ through?: { title: string; detail?: string };
  /** at its foot, the main one last */ acts: Act[];
  /** over the hills, one at a time: something picked, something said, or that it's being worked out */ card?: { title: string; detail?: string; bad?: true; acts: Act[] }; note?: { text: string; bad?: true; acts?: Act[] }; busy?: { text: string; stop?: Act };
  /** small, beside the map */ tools?: Act[]; /** what's behind pulling it up, said to who can't see that */ more: string;
}
export type PlannerParts = { id: string } & (
  | { k: 'planner' } & Planner
);
export const PLANNER_KINDS: readonly PlannerParts['k'][] = ['planner'];
