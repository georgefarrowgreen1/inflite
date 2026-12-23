// The made-up planned routes, in types.
import type { State } from './index.mjs';
type Who = 'maya' | 'tom' | 'ada' | (string & {});
/** As the older Fitness keeps it. A point is [lon, lat, height], and `ascent` and heights are null when nothing's known of them. */
export interface PlannedRoute { id: string; name: string; surface: 'road' | 'gravel' | 'mtb'; roadPreference: 'main' | 'quiet'; avoidUnpaved: boolean; start: [number, number]; coords: [number, number, number | null][]; metres: number; ascent: number | null; snap: number; provider: string; generatedAt: number; targetMetres?: number; source?: 'map-pins'; pins?: [number, number][]; pinIndices?: number[]; returnToStart?: boolean }
export interface Planned { route: PlannedRoute; day: string; time: string; tz: string; version: string }
export function plans(now: number): Record<'loop' | 'places' | 'flat' | 'gone' | 'gap' | 'moved' | 'another', Planned>;
export function routes(request: Request, state: State, who: Who): Response | null; export function planned(state: State): void; export function replanned(state: State): void; export function plannedFor(state: State, who: Who): string;
