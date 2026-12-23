// Where the towns are, so that a loop off the road can keep out of them. From the European Commission's GHS-SMOD R2023A, for 2020, cut down to the United Kingdom
// by 1.0 (its workers/routing/scripts/build-settlement-grid.py makes the file again). © European Union, CC BY 4.0. https://human-settlement.emergency.copernicus.eu/ghs_smod2023.php
import grid from './settlement-grid.json' with { type: 'json' };
import { metresBetween, type LonLat } from './lonlat.ts';

const [west, south, east, north] = grid.bounds as [number, number, number, number], [wide, high] = grid.resolution as [number, number];
/** By row, from the north: from which column, to which, and how built up it is there. */
const rows = grid.rows as { [row: string]: number[] | undefined };

/** 0 in the country, or where nothing's known; from 1 in a suburb to 4 in the middle of a city. */
export function density(lon: number, lat: number): number {
  if (lon < west || lon >= east || lat <= south || lat > north) return 0;
  const row = rows[Math.floor((north - lat) / high)]; if (!row) return 0; const column = Math.floor((lon - west) / wide); let lo = 0, hi = row.length / 3;
  while (lo < hi) { const mid = Math.floor((lo + hi) / 2), i = mid * 3; if (column < row[i]!) hi = mid; else if (column >= row[i + 1]!) lo = mid + 1; else return row[i + 2]!; } return 0;
}
/** Metres of a straight piece that are in towns, a suburb's counting for less. It's looked at every 250 m, so that a city between its ends isn't missed. */
export function builtUpEdge([lon, lat]: LonLat, [lon2, lat2]: LonLat, metres: number): number {
  const steps = Math.max(1, Math.ceil(metres / 250)); let sum = 0; for (let n = 0; n < steps; n++) { const t = (n + .5) / steps; sum += density(lon + (lon2 - lon) * t, lat + (lat2 - lat) * t); } return metres / steps * sum / 4;
}
const known = new WeakMap<LonLat[], number>();
export function builtUp(coords: LonLat[]): number {
  let sum = known.get(coords); if (sum !== undefined) return sum; sum = 0;
  for (let i = 1; i < coords.length; i++) sum += builtUpEdge(coords[i - 1]!, coords[i]!, metresBetween(coords[i - 1]!, coords[i]!)); known.set(coords, sum); return sum;
}
