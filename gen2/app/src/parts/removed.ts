// What removing anything says, wherever it's done, so that no screen has words of its own for it. Pure.
/** “Milk” is removed. It’s in the Bin for 30 days. Said with the way back: did(removedSaid(`“${title}”`), items.remove(id)). `what` is its name, or what it
 *  was when that isn't said ("The sealed note", "3 things"), and `n` how many went. One time of a repeat has no place in the Bin, so that isn't for
 *  here. Nor is anything that's gone for good: say so before it's done, and what's lost. */
export const removedSaid = (what: string, n = 1): string => n === 1 ? `${what} is removed. It’s in the Bin for 30 days.` : `${what} are removed. They’re in the Bin for 30 days.`;
