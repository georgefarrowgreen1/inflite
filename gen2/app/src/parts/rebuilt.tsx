// "InFlite has been rebuilt": the way in, for someone whose device still has what the first generation left on it.
import type { ComponentChildren, ComponentType } from 'preact';

/** In place of the sign-in page's own words, when `found` (left/find.ts) says there's something. `actions` are the ways in, and `children` what went wrong
 *  with one, both as that page has them. */
export type RebuiltPage = ComponentType<{ actions: ComponentChildren; children?: ComponentChildren }>;
const Rebuilt: RebuiltPage | null = null;
export default Rebuilt;
