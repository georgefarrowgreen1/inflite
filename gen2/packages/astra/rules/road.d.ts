// What road.js gives: a private road, as it's kept.
/** x and z are metres from where it starts; y is height. */
export interface Road { line: [x: number, y: number, z: number][]; flat: boolean; surface?: 'Gravel' | 'Asphalt' }
/** The most a road may be, in bytes, before it's compressed. */
export const maxRoadBytes: number;
export function valid(road: unknown): road is Road;
