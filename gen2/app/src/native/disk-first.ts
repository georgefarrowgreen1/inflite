// Whether what this device has has been looked for yet, before one of the app's pages says that it isn't here. Fitness's seven ask it (./fitness.tsx), and Library's (./shelf.tsx).
import { useEffect, useRef, useState } from 'preact/hooks';
import { disk } from '../data.ts';

/** How long what this device has is looked for, at the most, before they're shown what's been found. */
const LOOK = 1000;
/** Whether this device has been looked through for all of these, each by what it's kept by (`keyOf`), some of which are only known once others are found. Each is found by itself, a moment after the page is made, and the app may have the
 *  page there already as it kept it: shown as they came in, its seven would go grey and fill in again, one at a time. So nothing's said of it until it has. It's only the disk that's waited for: what isn't on it is said to be on its way. */
export function useLooked(on: boolean, all: (string | undefined)[]): boolean {
  const seen = useRef(new Set<string>()), [, look] = useState(0), [over, end] = useState(false), left = all.flatMap((k) => k && !seen.current.has(k) ? [k] : []).join('\n'), yes = !on || over || !left;
  useEffect(() => { if (yes) return; let live = true; const its = left.split('\n'); /* (what asked for these did so before this, so it's had them by then. The timer's for what they're put in to be drawn) */ void Promise.all(its.map((k) => disk.get('answers', k).catch(() => {}))).then(() => { setTimeout(() => { if (!live) return; for (const k of its) seen.current.add(k); look((n) => n + 1); }); }); return () => { live = false; }; }, [left, yes]);
  useEffect(() => { if (on && yes) end(true); }, [on, yes]); useEffect(() => { const t = setTimeout(() => end(true), LOOK); return () => clearTimeout(t); }, []); return yes;
}
