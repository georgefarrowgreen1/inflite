// What InFlite offers by itself, once a day at most (screens/ask/mind/first.ts): a line on Today, never something that comes up over a page. It opens as a page Ask made, and can be put away from either.
// It's looked for some seconds after Today's settled, so that nobody waits for it, and nothing of it is fetched before.
import { signal } from '@preact/signals'; import { useEffect, useState } from 'preact/hooks';
import { load, me, state } from '../data.ts'; import { nowHere } from '../parts/now.ts';
import { mind11 } from './here.ts'; import type { Does } from './made.ts'; import type { Part } from './paper.ts';

/** Those they've put away or gone past, which aren't said again. */
export const away = signal<readonly string[]>([]);
export const putAway = (id: string): void => { if (!away.peek().includes(id)) away.value = [...away.peek(), id]; };
state.subscribe((s) => { if (s === 'out' && away.peek().length) away.value = []; });

const SETTLED = 4000;
interface Mind { mind: typeof import('../screens/ask/mind/mind.ts'); first: typeof import('../screens/ask/mind/first.ts'); paper: typeof import('./mind-paper.ts') }
let had: Mind | null = null;
async function look(): Promise<Mind | null> {
  const { mindHere } = await load.quietly(() => import('../screens/ask/engine.ts')); if (!await mindHere()) return null;
  const [mind, first, paper, { reads }] = await Promise.all([load.quietly(() => import('../screens/ask/mind/mind.ts')), load.quietly(() => import('../screens/ask/mind/first.ts')), load.quietly(() => import('./mind-paper.ts')), load.quietly(() => import('../screens/ask/reads.ts'))]);
  // (never while something they've asked is being thought about: there's one of it, and they come first)
  if (!first.firstOff.peek() && !mind.minded.peek().some((m) => m.state === 'look' || m.state === 'busy')) void first.offerFirst(reads()).catch(() => null); return had = { mind, first, paper };
}
/** `on`: Today's what shows. */
export function useOffered(on: boolean): { parts: Part[]; does: Does } {
  const [got, set] = useState(had), may = on && mind11(), { today, zone } = nowHere(); useEffect(() => { if (!may) return; let still = true; const t = setTimeout(() => { void look().then((x) => { if (still && x) set(x); }).catch(() => {}); }, SETTLED); return () => { still = false; clearTimeout(t); }; }, [may, today]);
  // (it's one person's: whoever's here now is only ever offered their own)
  const who = me.value?.account, m = got && mind11() && !got.first.firstOff.value ? got.paper.offeredOf(got.mind.minded.value.filter((x) => !x.account || x.account === who), away.value, today, zone) : undefined; if (!got || !m) return { parts: [], does: {} };
  return { parts: [got.paper.offerPart(m)], does: { 'offer:no': () => { putAway(m.id); return got.mind.drop(m.id); } } };
}
