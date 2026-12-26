// What removing anything says, wherever it's done, so that no screen has words of its own for it. Pure.
/** “Milk” is in the Bin for 30 days. (With no “it”, as it may be somebody) Said with the way back: did(removedSaid(`“${title}”`), items.remove(id)). `what` is its name, or what it
 *  was when that isn't said ("The sealed note", "3 things"), and `n` how many went. One time of a repeat has no place in the Bin, so that isn't for
 *  here. Nor is anything that's gone for good: say so before it's done, and what's lost. */
export const removedSaid = (what: string, n = 1): string => `${what} ${n === 1 ? 'is' : 'are'} in the Bin for 30 days.`;
/** And what's said before it, where it's asked first. */
export const goesSaid = (of: { title: string; space: string }): string => `“${of.title}” goes in the Bin for 30 days${of.space === 'me' ? '' : ', for everyone who shares it'}. You can put it back until then.`;
