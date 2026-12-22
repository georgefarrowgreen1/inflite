// A bill's earlier payments, on its own sheet: what it's cost before, and those that look like it to say yes to.
import type { Cash } from './sums.ts';

/** Nothing until core can say which they were (`money.past`), so a bill's sheet is as it was. */
export function Past(_: { item: Cash }) { return null; }
