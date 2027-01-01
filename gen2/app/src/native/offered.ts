// What InFlite offers by itself, once a day at most (screens/ask/mind/first.ts): a line on Today, never something that comes up over a page. It opens as a page Ask made, and can be put away from either.
// Or, before any of that, it asks how they are now, three days after they said they weren't well (screens/ask/next/how-open.ts), which needs no model and is asked once. Today says nothing of why.
// It's looked for some seconds after Today's settled, so that nobody waits for it, and nothing of it is fetched before.
import { signal } from '@preact/signals'; import { useEffect, useState } from 'preact/hooks';
import { load, me, state } from '../data.ts'; import { nowHere } from '../parts/now.ts'; import { HOW } from '../screens/ask/next/on.ts';
import { mind11 } from './here.ts'; import type { Does } from './made.ts'; import type { Part } from './paper.ts';

/** The question that's asked by itself, by its page. */
let asks: string | undefined;
/** Those they've put away or gone past, which aren't said again. */
export const away = signal<readonly string[]>([]);
export const putAway = (id: string): void => { if (!away.peek().includes(id)) away.value = [...away.peek(), id]; };
state.subscribe((s) => { if (s !== 'out') return; asks = undefined; if (away.peek().length) away.value = []; });

const SETTLED = 4000;
interface Mind { mind: typeof import('../screens/ask/mind/mind.ts'); first: typeof import('../screens/ask/mind/first.ts'); paper: typeof import('./mind-paper.ts'); /** how they are, where that's what's asked */ how?: { open: typeof import('../screens/ask/next/how-open.ts'); keep: typeof import('../screens/ask/next/how-keep.ts') } }
let had: Mind | null = null;
const parts = async (): Promise<Mind> => { const [mind, first, paper] = await Promise.all([load.quietly(() => import('../screens/ask/mind/mind.ts')), load.quietly(() => import('../screens/ask/mind/first.ts')), load.quietly(() => import('./mind-paper.ts'))]); return { mind, first, paper }; };
/** Whether that's the one that asks how they are: it's a page of Ask's mind, whether or not there's a model to be had just now (./ask.tsx). */
export const asksHow = (id: string | undefined): boolean => !!id && id === asks;
async function look(): Promise<Mind | null> {
  // (it comes first, and is all that's said that day)
  if (HOW.on) try { const [open, keep] = await Promise.all([load.quietly(() => import('../screens/ask/next/how-open.ts')), load.quietly(() => import('../screens/ask/next/how-keep.ts'))]); if (asks = await open.askOnOpening()) return had = { ...await parts(), how: { open, keep } }; } catch { /* it's asked another day */ }
  const { mindHere } = await load.quietly(() => import('../screens/ask/engine.ts')); if (!await mindHere()) return null; const [its, { reads }] = await Promise.all([parts(), load.quietly(() => import('../screens/ask/reads.ts'))]), { mind, first } = its;
  // (never while something they've asked is being thought about: there's one of it, and they come first)
  if (!first.firstOff.peek() && !mind.minded.peek().some((m) => m.state === 'look' || m.state === 'busy')) void first.offerFirst(reads()).catch(() => null); return had = its;
}
/** `on`: Today's what shows. */
export function useOffered(on: boolean): { parts: Part[]; does: Does } {
  const [got, set] = useState(had), may = on && mind11(), { today, zone } = nowHere(); useEffect(() => { if (!may) return; let still = true; const t = setTimeout(() => { void look().then((x) => { if (still && x) set(x); }).catch(() => {}); }, SETTLED); return () => { still = false; clearTimeout(t); }; }, [may, today]);
  // (it's one person's: whoever's here now is only ever offered their own. And they may have said how they are since)
  const who = me.value?.account, m = got && mind11() && !got.first.firstOff.value ? got.paper.offeredOf(got.mind.minded.value.filter((x) => (!x.account || x.account === who) && (!x.how?.asks || HOW.on && !!got.how?.keep.held.value?.is)), away.value, today, zone) : undefined;
  // (once it's been seen it's been asked, whether or not it's answered)
  const asked = may && m?.how?.asks ? m.id : undefined; useEffect(() => { if (asked) void got?.how?.open.wasAsked().catch(() => {}); }, [asked]); if (!got || !m) return { parts: [], does: {} };
  return { parts: [got.paper.offerPart(m)], does: { 'offer:no': () => { putAway(m.id); return got.mind.drop(m.id); } } };
}
