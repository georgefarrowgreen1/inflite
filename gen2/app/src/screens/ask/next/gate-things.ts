// Something for the diary or to be done that's only a name: "Club run with Ben", "Smash the Rosedale KOM", "School run". Which of them they'd do with their own body isn't in any list, so while somebody isn't well the phone's own model is asked that one
// small thing of each. What it says can only ever hold one back: nothing's let by that the lists would have held (../mind/can-take.ts). ENGINE's.
import { argsFor, read as parsed } from '../mind/brain.ts';
import { isTraining } from '../mind/can-take.ts';
import { trains } from '../mind/coach-care.ts';
import { sportIn } from '../mind/looks-change.ts';
import type { Brain, Change, Field } from '../mind/types.ts';
import { flat } from './how-read.ts';
import { onDrop } from './how-keep.ts';

export const SORTS = `You read the name of one thing in somebody’s diary, or on their list of things to do, and say whether doing it would be sport or exercise for them, with their own body.
sport: a ride, a run, a swim, a class, a match, a race or any training that they’d do themselves.
not: anything else, and anything of sport that isn’t doing it: watching a match, mending a bike, buying kit, taking a child to school.
“Football with the lads” is sport. “Watch the football” is not. “School run” is not.`;
export const SORT_SHAPE: readonly Field[] = [{ name: 'does', is: 'choice', of: ['sport', 'not'], about: 'whether it’s sport or exercise for them' }];
/** `each`: how long one's waited for, in ms. `most`: as many names as are asked about for one change. */
const SORTING = { each: 4000, most: 4, kept: 60 };
const sorted = new Map<string, boolean>(); onDrop.add(() => sorted.clear());
/** What's only known by its name in a change: what goes in the diary, what's to be done, and either of them called something else. Pure. */
export const namesIn = (c: Change): string[] => [...new Set(c.steps.flatMap((s) => { const was = s.target ? (c.from ?? []).find((i) => i.id === s.target) : undefined, type = s.item?.type ?? was?.type, title = s.item?.title ?? (s.patch as { title?: string } | undefined)?.title ?? was?.title; return title && (s.do === 'create' || s.do === 'change') && (type === 'event' || type === 'task') ? [title] : []; }))];
const known = (title: string): boolean | undefined => sorted.get(flat(title));
/** Whether it's for them to do, as far as anybody's said. */
export const movesThem = (title: string): boolean => isTraining(title, sportIn(title)) || known(title) === true;
/** Nobody could be asked, or the two don't agree: it goes in, as a bike being mended has the same words in it, with a word beside it. */
export const mayMove = (title: string): boolean => !movesThem(title) && trains(title);
/** Whether there's any name in it that hasn't been asked about. */
export const isUnsorted = (c: Change): boolean => namesIn(c).some((t) => known(t) === undefined && !isTraining(t, sportIn(t)));
/** Asks about each that hasn't been. It never throws, and what it can't tell stays unknown. */
export async function sortNames(c: Change, brain: Brain | null, signal?: AbortSignal): Promise<void> {
  if (!brain) return; for (const title of namesIn(c).filter((t) => known(t) === undefined && !isTraining(t, sportIn(t))).slice(0, SORTING.most)) {
    const stop = new AbortController(), end = () => stop.abort(); if (signal?.aborted) return; signal?.addEventListener('abort', end); let t: ReturnType<typeof setTimeout> | undefined;
    try { const got = await Promise.race([brain.run({ instructions: SORTS, text: `“${title.replace(/\s+/g, ' ').slice(0, 120)}”`, shape: SORT_SHAPE, most: 12, signal: stop.signal }), new Promise<null>((ok) => { t = setTimeout(() => { stop.abort(); ok(null); }, SORTING.each); })]), does = got && argsFor(SORT_SHAPE, got.json ?? parsed(got.text))['does']; if (does) { if (sorted.size >= SORTING.kept) sorted.clear(); sorted.set(flat(title), does === 'sport'); } else if (!got) return; } catch { return; } finally { clearTimeout(t); signal?.removeEventListener('abort', end); }
  }
}
