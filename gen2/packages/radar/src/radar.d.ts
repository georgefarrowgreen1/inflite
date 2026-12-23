// The rain map's own interface: radar.js is plain JavaScript, and this is what may be asked of it. It isn't built into the app,
// which fetches it by its address when it's opened (tools/build.mjs radarFiles).

export interface Options {
  lat: number; lon: number;
  /** a time (ms) as the place's own clock has it, and the name of its day: "Today" */
  time(at: number): string; day?(at: number): string;
  /** the scale in miles, not kilometres */
  miles?(): boolean;
  /** how a temperature (from Celsius) and a wind (from km/h) are said, and what goes with them */
  temp?(c: number): string; tempUnit?(): string; windNum?(kmh: number): number; windUnit?(): string;
  /** the © on the map has been pressed: show who made it */
  credits?(): void;
  /** false: no rain's expected here soon, so the forecast's rain isn't asked for only to show a dry map */
  rainSoon?(): boolean;
  /** false: no full-screen button, and nothing listening for one */
  full?: boolean;
  /** true: it can always be dragged and pinched, and a tap reads the weather there */
  explore?: boolean;
  /** drawn for the day or the night. Left out, as the device has it */
  light?: boolean;
  /** the line of a route kept elsewhere, for the menu to offer beside a GPX file */
  savedRoute?(signal: AbortSignal): Promise<[lon: number, lat: number][]>;
}
/** "rgb(1,2,3)", or its three numbers. The words on it are made to stand out by the map. */
export type Colour = string | readonly number[];
/** The place it's about, in the bubble over it. `icon`: an svg, or nothing. */
export interface Mark { temp: string; icon: string; name: string; colour?: Colour | null }
/** Another place, with a bubble of its own. `go`: it's been pressed. */
export interface Other { name: string; lat: number; lon: number; temp?: string; colour?: Colour | null; go(): void }
/** An official warning. It's drawn while it's in force at the time on the bar, and dashed for a day and a half before. */
export interface Warned {
  id: string; title: string; colour: 'yellow' | 'amber' | 'orange' | 'red'; onset: string; expires?: string;
  /** with no end given: in force until it's lifted */
  open?: boolean;
  /** each area it covers: lat, lon, lat, lon… */
  rings: number[][];
}
export interface Radar {
  /** To another place. It glides there when it's near, and has the rain there fetched. */
  place(lat: number, lon: number): void;
  /** What's newer, when what it has is five minutes old, and Now moved on with the clock. */
  refresh(): void;
  mark(m: Mark): void; others(all: Other[]): void; warnings(all: Warned[]): void;
  /** Said under the map, in the first generation's own card. */
  note(text: string): void;
  /** Where it is: how near (zoom, and metres to a pixel), and its middle, halfway between its top and bottom in degrees. Null before it's drawn. */
  state(): { zoom: number; min: number; max: number; mpp: number; centre: { lat: number; lon: number } | null } | null;
  /** A picture of it as it is. Null while it's moving, or when it can't be had. */
  still(had?: boolean): Promise<string | null>;
  clearRoute(): void;
  /** Puts it away, with everything it was listening to. */
  destroy(): void;
}
/** Brings the map to life in a card that has its parts in it (packages/ui/src/more/weather-map.tsx is one). */
export function radar(card: HTMLElement, o: Options): Radar;
/** A route to draw, from lines of lon and lat, or out of a GPX file. Throws when it can't be drawn. */
export function routeLines(lines: unknown): [lon: number, lat: number][][];
export function gpxLines(text: string): [lon: number, lat: number][][];
