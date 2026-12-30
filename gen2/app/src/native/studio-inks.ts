// The colours in Astra’s garage, for the app to show as they are. The engine has each with its name (packages/astra/engine/alpine.js), so there's no list of them here.

/** "rgb(255, 65, 15)" as the app has a colour, in six figures. */
export const inkIn = (said: string | undefined): string | undefined => { const n = said?.match(/[\d.]+/g)?.slice(0, 3).map(Number); return n?.length === 3 && n.every((x) => x >= 0 && x <= 255) ? `#${n.map((x) => Math.round(x).toString(16).padStart(2, '0')).join('')}` : undefined; };
export interface Paints { label: string; on: string; items: { id: string; label: string; ink: string }[] }
/** What was a list of names, as the colours they are. `inks`: the engine's, by the number each has there. One that's painted over is `custom`, as the dot beside it shows, and there's nothing to choose of it but another. Null: one of them has no colour, so it stays a list. */
export function paintsOf(of: { label: string; on: string; items: { id: string; label: string }[] }, inks: Record<string, string | undefined>, dot: string): Paints | null {
  const items = of.items.filter((x) => x.label !== 'Custom').map((x) => ({ ...x, ink: inkIn(inks[x.id]) ?? '' })), own = of.items.some((x) => x.label === 'Custom') ? inkIn(dot) : undefined; if (!items.length || items.some((x) => !x.ink)) return null;
  return { label: of.label, on: own ? 'custom' : of.on, items: own ? [...items, { id: 'custom', label: 'Custom', ink: own }] : items };
}
