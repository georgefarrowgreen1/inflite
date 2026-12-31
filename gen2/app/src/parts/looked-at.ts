// What's only kept here because they've looked at it, and is still in InFlite: the samples of rides, and maps of where they ride. All of it goes as a
// sign-in ends, however it does (data.ts). What hasn't been sent isn't among it: that waits for them.
import { load } from '../load.ts';
import { forgetTraces } from './fit/kept.ts';

export async function forgetLookedAt(): Promise<void> {
  void forgetTraces(); if ('caches' in globalThis && await caches.has('inflite-maps')) await (await load.quietly(() => import('./map/kept.ts'))).forgetMaps();
}
