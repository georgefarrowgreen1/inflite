// A route: its places, the wind along it, and when to set off. Their shapes are here for what will use them; none of them draws anything yet.
import type { ComponentChildren } from 'preact';

/** One place a route goes through. `wrong`: why it can't be reached. */
export interface RoutePlace { id: string; name: string; detail?: string; wrong?: string }
/** The places in order, numbered, the start first. Each moves by its grip or from its menu, by one step, and can be taken out. `add`: what's at the end,
 *  to choose another. `back`: riding back to the start. */
export const RoutePlaces = (_: { places: RoutePlace[]; onMove: (from: number, to: number) => void; onOut: (id: string) => void; onOpen?: (id: string) => void; add?: ComponentChildren; back?: { on: boolean; onChange: (on: boolean) => void }; disabled?: boolean }) => null;
/** Part of a route, by how the wind is for someone riding it. `turn`: which way it blows, in degrees clockwise from straight behind them. */
export interface WindPart { /** metres along */ from: number; to: number; is: 'against' | 'across' | 'behind'; turn: number; /** km/h */ speed: number }
/** Under the height chart and as wide: an arrow and a word for each part. `summary` says all of it. */
export const WindStrip = (_: { parts: WindPart[]; summary: string }) => null;
/** When to set off, in quarter hours. Times are 'HH:MM', and it says its own. `mark`: one worth finding again: 'The ride's time'. */
export const StartSlider = (_: { label: string; value: string; first: string; last: string; onChange: (at: string) => void; mark?: { at: string; label: string }; disabled?: boolean }) => null;
