// The way back from each thing that's done, and on again. Pure, and knows nothing of routes.

/** `key`: what the last step was one of, when more of the same is still that step: each letter of a number, each stop of a slider. */
export interface Past<T> { before: T[]; now: T; after: T[]; key?: string }
const MOST = 60;
export const start = <T>(now: T): Past<T> => ({ before: [], now, after: [] });
export const step = <T>(p: Past<T>, now: T, key?: string): Past<T> => key && key === p.key && p.before.length ? { ...p, now, after: [] } : { before: [...p.before, p.now].slice(-MOST), now, after: [], ...(key ? { key } : {}) };
/** What came of it, which isn't a step by itself: an answer goes with what it was asked for, there and back. */
export const amend = <T>(p: Past<T>, f: (now: T) => T): Past<T> => ({ ...p, now: f(p.now) });
export const back = <T>(p: Past<T>): Past<T> => p.before.length ? { before: p.before.slice(0, -1), now: p.before.at(-1)!, after: [p.now, ...p.after] } : p;
export const on = <T>(p: Past<T>): Past<T> => p.after.length ? { before: [...p.before, p.now], now: p.after[0]!, after: p.after.slice(1) } : p;
/** Whatever's next is a step of its own. */
export const again = <T>({ key: _, ...p }: Past<T>): Past<T> => p;
