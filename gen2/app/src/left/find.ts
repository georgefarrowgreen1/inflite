// Finds what the first generation left on this device, once, and goes on with it. For nearly everyone there's nothing, and that's the end of it.
import { load } from '../load.ts';
import { found, looks } from './names.ts';

export { early, found, looks, still, type Left } from './names.ts';
let going: Promise<void> | undefined;
/** Looks once, and goes on with whatever there is. main.tsx calls it when there's nothing better to do; the way in calls it sooner, so that its words don't change. */
export const begin = (): Promise<void> => going ??= looks().catch(() => null).then((x) => {
  // (the address InFlite 2 had first says so when notifications were on there)
  found.value = x; if (x || location.hash === '#notify=1') void load.quietly(() => import('./go.ts')).then((m) => m.begin(x), () => { going = undefined; });
});
