// Rides that are on this device and aren't in Fitness yet: what's said when one's saved, and the ones Astra's own pages list.
// Astra can be here with Fitness still, or again, in the older InFlite. Then they wait, and nothing's said to be on its way.
import { useEffect } from 'preact/hooks'; import { signal } from '@preact/signals';
import { answer, load, online } from '../../data.ts';
import type { Saving } from '../../parts/rides.ts';

export const ONLY_HERE = 'Only on this device until Fitness is here again';
/** Of one that's been saved and hasn't gone. (What this device last heard will do, with no connection) */
export async function waitsSaid(): Promise<string> {
  const there = await answer('fitness.get', {}).then((r) => r.data.home !== 'here', () => false);
  return there ? 'Saved. It’s only on this device until Fitness is here again.' : online.peek() ? 'Saved on this device. It’s on its way to Fitness.' : 'Saved on this device. It’ll go to Fitness when you’re connected.';
}
/** (the queue's own list, once it's been fetched, which it is only where there's ever been one) */
const queue = signal<{ value: Saving[] } | null>(null);
/** `again`: something here may have been handed over since. */
export function useWaiting(again: unknown): Saving[] {
  useEffect(() => { if (queue.peek()) return; void (async () => { const { hasDb } = await load.quietly(() => import('../../parts/ride/db.ts')); if (await hasDb('inflite2-ride')) queue.value = (await load.quietly(() => import('../../parts/rides.ts'))).saving; })().catch(() => {}); }, [again]);
  return queue.value?.value.filter((s) => s.astra) ?? [];
}
