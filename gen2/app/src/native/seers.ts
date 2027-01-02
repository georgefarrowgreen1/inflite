// Who's in each space they can keep something in, for “Who can see this?” as the iPhone app draws it: a face for each, and their names (reads.ts). Only what this device has been told already; it's asked for once, and the sheet's read again when it comes.
import { answer, me } from '../data.ts';
import { faceOf } from '../parts/faces.ts';
import type { Space } from '../parts/kinds.ts';
import { seenBy } from './deep-space.ts';
import type { Face } from './paper.ts';

let had: { who: string; spaces: Space[]; at: number } | undefined, asks = false;
/** `pic`: has the app given a picture, and is what it's called there. */
export function seers(space: string, pic: (src: string) => string): { faces: Face[]; names: string } | undefined {
  const who = me.peek()?.account; if (!who) return undefined; if (had?.who !== who) had = undefined;
  if (!asks && (!had || Date.now() - had.at > 60e3)) { asks = true; void answer('spaces.list', {}).then(({ data }) => { had = { who, spaces: data.spaces, at: Date.now() }; document.dispatchEvent(new Event('change')); }, () => { if (had) had.at = Date.now(); }).finally(() => { asks = false; }); }
  const s = had?.spaces.find((x) => x.id === space); return s && seenBy(s, who, (account) => { const src = faceOf(account); return src && pic(src); });
}
