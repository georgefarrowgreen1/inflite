// What an app has done, a visit at a time, and putting back all that one visit changed. Pure but for what it's given to do.
import { dayAt } from './words.ts';

const QUIET = 15 * 60e3;
/** The newest first, and in each the newest first. A new one after fifteen quiet minutes, or on a new day where they are. */
export function visits<T extends { at: string }>(did: T[], zone = 'UTC'): T[][] {
  const out: T[][] = []; for (const x of [...did].sort((a, b) => Date.parse(b.at) - Date.parse(a.at))) { const last = out.at(-1), next = last?.at(-1); if (next && Date.parse(next.at) - Date.parse(x.at) <= QUIET && dayAt(zone, next.at) === dayAt(zone, x.at)) last!.push(x); else out.push([x]); } return out;
}
/** Puts back each change in a visit, the last first. One that can't be, or not all of it, is named, and the rest still are. */
export async function undoVisit(visit: { titles: string[]; undo?: string }[], undo: (id: string) => Promise<{ state: string }>): Promise<{ done: number; not: string[] }> {
  let done = 0; const not: string[] = []; const had = new Set<string>(); for (const x of visit) if (x.undo && !had.has(x.undo)) { had.add(x.undo); let state = ''; try { ({ state } = await undo(x.undo)); } catch { /* it's named below */ } if (state === 'undone') done++; else not.push(x.titles[0] ?? 'A change'); } return { done, not };
}
