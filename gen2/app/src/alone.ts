// Whether this is all of InFlite, or one app of it by itself at an address of its own. tools/build.mjs builds the app once for each, and what the
// other has no use for is left out of its files. A line like `INFLITE_ALONE ? … : …` is settled then, so it has to be written just so where something is
// imported on one side of it. Anywhere else reads these.
import { staysAlone, type Alone } from '@inflite/contract/alone.ts';
declare global { /** put in by tools/build.mjs: '' for all of InFlite */ const INFLITE_ALONE: Alone | '' }

export const ALONE: Alone | '' = typeof INFLITE_ALONE === 'undefined' ? '' : INFLITE_ALONE;
/** What this is called: in the browser's tab, and to whoever's using it. */
export const NAME = ALONE ? 'Weather' : 'InFlite';
/** Where the rest of InFlite is, for an app by itself. The front door writes it in the page. */
export const HOME = ALONE ? document.querySelector<HTMLMetaElement>('meta[name="inflite-alone"]')?.dataset.home ?? '' : '';
/** Where an address is, when it isn't here: InFlite's, or null for one that's this app's own. */
export const elsewhere = (path: string): string | null => ALONE && !staysAlone(ALONE, path) ? HOME : null;
