// Fetches the page that brings everything over (bring-all.tsx) for whoever has something to bring or on its way, and for nobody else.
import { useEffect, useState } from 'preact/hooks';
import { failed, load, online, type CallFailed } from '../data.ts';

export type Bringing = typeof import('./bring-all.tsx');
export const bringing = (): Promise<Bringing> => load.quietly(() => import('./bring-all.tsx'));
/** `on`: it's wanted. `bad`: it couldn't be had, and `again` is another go; it has one by itself when there's a connection again. */
export function useBringing(on: boolean): { it: Bringing | null; bad: CallFailed | null; again(): void } {
  const [it, got] = useState<Bringing | null>(null), [bad, fail] = useState<CallFailed | null>(null), [tries, again] = useState(0), wants = on && !it;
  useEffect(() => { if (!wants) return; let here = true; fail(null); bringing().then((m) => { if (here) got(m); }, (e) => { if (here) fail(failed(e)); }); return () => { here = false; }; }, [wants, tries, online.value]);
  return { it, bad, again: () => again((n) => n + 1) };
}
