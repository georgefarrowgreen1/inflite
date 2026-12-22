// A saved route: the one way to make one, and the one way to read one. The planner, Astra, trips, the recorder and what's brought from the
// older InFlite all come here. A point is [lat, lon], as everywhere in InFlite 2; 1.0's sums want `LonLat`, the other way round.

export type Line = [lat: number, lon: number][];
export type By = 'road' | 'quiet' | 'gravel' | 'mtb';
/** From how many metres along, and what it's on from there. */
export type Ground = [from: number, on: 'paved' | 'gravel' | 'rough' | 'unknown'][];
/** Stretches on main roads, in metres along. */
export type Busy = [from: number, to: number][];
export type Way = 'left' | 'right' | 'slight-left' | 'slight-right' | 'sharp-left' | 'sharp-right' | 'back' | 'roundabout';
/** Metres along, and which way. A roundabout's exit is never given: the router's count of them can be short, and nothing says when. */
export type Turns = [at: number, way: Way][];
export interface Through { lat: number; lon: number; label?: string; /** metres along */ at?: number }
export interface Stop { lat: number; lon: number; kind: 'cafe' | 'pub' | 'shop' | 'water' | 'toilet' | 'bike' | 'station' | 'other'; label?: string; at: number }
interface Extras { by?: By; through?: Through[]; ground?: Ground; busy?: Busy; turns?: Turns; stops?: Stop[]; made?: 'planned' | 'file' | 'ridden' | 'older' }
/** `heights` are metres above the sea, one for each point of the line. When there are none, say how far and how much climbing: a shared outing's has only those. */
export interface RouteParts extends Extras { title: string; line: Line; heights?: number[]; distance?: number; climb?: number }
/** What's sent to InFlite to keep it (the contract's `NewItem`). */
export interface NewRoute { type: 'document'; title: string; data: Extras & { kind: 'route'; line: string; heights?: number[]; distance: number; climb: number } }
/** A route to ride, draw or measure. `heights` are evenly along it; null when it has none. */
export interface RouteWay extends Extras { title: string; line: Line; heights: number[] | null; distance: number; climb: number }

/** Joins and thins what's too long to be kept until it fits. Throws an Error in words when the line isn't one that can be ridden. */
export function routeOf(_parts: RouteParts): NewRoute { throw new Error('not yet'); }
/** Null when it isn't a route, it's sealed, or it has no line that can be read. */
export function wayOf(_item: { type: string; title: string; data: object }): RouteWay | null { throw new Error('not yet'); }
