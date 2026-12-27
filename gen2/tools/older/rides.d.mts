// The made-up rides, in types.
type Sport = 'ride' | 'run' | 'swim'; type Kind = 'fit' | 'gpx' | 'tcx';
/** How to make one. Everything but `start` has something it is when it isn't said. */
export interface Made { start: number; sport?: Sport; kind?: Kind; secs?: number; watts?: number; hard?: number; beats?: number; speed?: number; lat?: number; lon?: number; every?: number; name?: string; device?: string; indoor?: boolean;
  /** packed */ gz?: boolean; /** only half of its file */ cut?: boolean; /** made up to this many bytes */ pad?: number; /** its figure there is this much out */ off?: number; legs?: { sport: Sport; secs: number; speed?: number; beats?: number; watts?: number }[]; whole?: number; leg?: number }
export interface MadeRide extends Made { id: string; sport: Sport; kind: Kind; name: string; also?: { source: string; ref: string; apart: number; title: string } }
export function dice(seed: number): () => number; export function clock(now: number, days: number, h: number, m?: number): number; export function dayOf(t: number): string; export function keyOf(now: number, days: number): string;
export function legsAt(o: Pick<Made, 'legs' | 'whole'>): number[]; export function fileOf(o: Made): Promise<Uint8Array<ArrayBuffer>>;
export function sumOf(o: Made, my?: { ftp?: number; lthr?: number; runPace?: number; css?: number }): Record<string, unknown>;
export function unusual(now: number): MadeRide[]; export function years(seed: number, n: number, over: number, now: number): MadeRide[];
