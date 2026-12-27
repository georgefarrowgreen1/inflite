// What was done with no connection, by the name it's kept under, and what sends it. It goes wherever InFlite is opened, not only where it was done, so the
// shell looks for each, and so does signing out. One that's loaded sends by itself whenever there's a connection, and hears `onFlush`.
import { kept, load } from '../data.ts';

const WAITS: [name: string, from: () => Promise<unknown>][] = [
  ['mail.post', () => load.later(() => import('./post.ts'))], ['draft:fit-numbers', () => load.later(() => import('../screens/fitness/numbers-kept.ts'))],
  ['draft:pacing', () => load.later(() => import('../screens/fitness/pacing-kept.ts'))], ['draft:outings', () => load.later(() => import('./fit/said.ts'))],
  ['money.plan', () => load.later(() => import('../screens/money/plan-kept.ts'))],
];
/** Loads what sends whatever's waiting here, and nothing else. */
export const loadWaits = () => Promise.all(WAITS.map(async ([name, from]) => { const l = await kept.get<object>(name); if (l && Object.keys(l).length) await from(); }).map((p) => p.catch(() => {})));
