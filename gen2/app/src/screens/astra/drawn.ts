// What Astra's drawing goes by on this phone, and how it's gone. The iPhone app says how warm the phone is while Astra's open, and Astra's own size is kept
// for Speed's Copy, in Settings. It's only ever in memory, and there's nothing of theirs in it: no ride, no place. Small, as Settings takes it too (host.ts is Astra).
export interface Heat { level: number; low: boolean }
export interface Size { /** on the screen */ canvas: readonly [number, number]; /** and how much of that is drawn, both in pixels */ world: readonly [number, number] }

let now: Heat | null = null, warmest = 0, saved = false; const sizes = new Map<string, readonly [number, number]>();
/** As the app last said, for as long as Astra's open. */
export const heatNow = (): Heat | null => now;
/** Hears the app, until what's given back is called. Anything it says that isn't this, or isn't right, is let go by. */
export function hearHeat(from: EventTarget = window): () => void {
  const heard = (e: Event) => {
    const d = (e as CustomEvent<Partial<{ t: string; level: unknown; low: unknown }> | null>).detail; if (d?.t !== 'heat' || typeof d.low !== 'boolean' || typeof d.level !== 'number' || ![0, 1, 2, 3].includes(d.level)) return;
    now = { level: d.level, low: d.low }; warmest = Math.max(warmest, d.level); saved ||= d.low;
  };
  from.addEventListener('inflite:native', heard); return () => { from.removeEventListener('inflite:native', heard); now = null; };
}
/** The last size it was drawn at, for each it was shown at: upright, sideways and on a TV, and no more than a few. */
export function drew({ canvas, world }: Size): void { const at = canvas.join(' x '); sizes.delete(at); sizes.set(at, [...world]); if (sizes.size > 6) sizes.delete(sizes.keys().next().value!); }
/** A line for each of them. Undefined if Astra hasn't been open. */
export function drawnSays(): string | undefined {
  if (!sizes.size) return undefined;
  return [...[...sizes].map(([canvas, world]) => `Astra: canvas ${canvas}, world ${world.join(' x ')}`), `Astra’s heat: ${warmest} at most${saved ? ', saving power' : ''}`].join('\n');
}
/** For tests: nothing's been drawn. */
export const forgetDrawn = (): void => { now = null; warmest = 0; saved = false; sizes.clear(); };
