// The colours in Astra’s garage, as the engine paints them (kits and complexions, in packages/astra/engine/alpine-rider.js), by the name each has there. app/test/native-garage.test.ts holds the two together.
export const INKS: Readonly<Record<string, string>> = { Ember: '#ff410f', Lagoon: '#10b7b2', Iris: '#8552eb', Gold: '#f4bd22', Sky: '#1f80ff', Rose: '#f42e5d', Carbon: '#202534', Lime: '#d6f524', Frost: '#e3ecfd', Glacier: '#0891da', Warm: '#c58662', Umber: '#6a3d2d', Peach: '#d4a086', Bronze: '#9b5f44', Deep: '#4b2a23', Amber: '#b37b54' };
/** "rgb(255, 65, 15)" as "#ff410f": one of their own, off the dot beside it. */
export const inkIn = (said: string): string | undefined => { const n = said.match(/[\d.]+/g)?.slice(0, 3).map(Number); return n?.length === 3 && n.every((x) => x >= 0 && x <= 255) ? `#${n.map((x) => Math.round(x).toString(16).padStart(2, '0')).join('')}` : undefined; };
/** What was a list of names, as the colours they are. One that's painted over is `custom`, and there's nothing to choose of it but another. Null: there's one here that isn't known, so it stays a list. */
export function paintsOf(of: { label: string; on: string; items: { id: string; label: string }[] }, dot: string): { label: string; on: string; items: { id: string; label: string; ink: string }[] } | null {
  const items = of.items.filter((x) => x.label !== 'Custom').map((x) => ({ ...x, ink: INKS[x.label] ?? '' })), own = of.items.some((x) => x.label === 'Custom') ? inkIn(dot) : undefined; if (!items.length || items.some((x) => !x.ink)) return null;
  return { label: of.label, on: own ? 'custom' : of.on, items: own ? [...items, { id: 'custom', label: 'Custom', ink: own }] : items };
}
