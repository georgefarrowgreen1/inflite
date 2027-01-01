// While a page is being written, only what's finished is on it: whole sentences, and a title once all of it's there. Half a sentence says something else
// from what it'll say when it's done ("2 h 54 min, 89"), and a title that changes as it's read is two. Pure.

/** Where one sentence ends and the next begins: it's only sure once something follows it, as "89." may be going to be "89.4 km". A short name with a stop in it ("St. Bees") isn't an end. */
const ENDS = /[.!?…]+[”’")\]]*(?=\s+[^\s\p{Ll}])|\n/gu, SHORT = /(?:^|[\s(“"])(?:\p{Lu}\p{Ll}{0,2}|\p{L}(?:\.\p{L})+)\.$/u;
/** As much as is whole of something that's still being written. */
export function finished(s: string): string { let at = 0; for (const m of s.matchAll(ENDS)) { const end = m.index + m[0].length; if (!SHORT.test(s.slice(0, end))) at = end; } return s.slice(0, at).trimEnd(); }
/** Whether the JSON that's come so far stops inside the words of something: an odd number of quotes that aren't said to be part of what's written. */
export const inWords = (json: string): boolean => { let on = false; for (let i = 0; i < json.length; i++) { if (json[i] === '\\') i++; else if (json[i] === '"') on = !on; } return on; };
/** The last thing there is of an answer, as far as it may be shown. `v` is what's been read of it. */
export const shownOf = (key: string, v: string, open: boolean): string => !open ? v : key === 'title' || key === 'figure' ? '' : finished(v);
