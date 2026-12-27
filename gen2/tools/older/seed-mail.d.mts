import type { Run, Site } from '../cloud.mjs';
export interface Asked { do: 'fill' | 'late' | 'read'; /** otherwise it only says what it would do */ go: boolean }
export function asked(args: string[]): Asked;
export function placeOf(site: Site): { db: string; bucket: string; home: string; mine: string };
export function seed(site: Site, o: Asked, how?: { run?: Run; say?: (line: string) => void; now?: number; /** with the 20 MB of files */ big?: boolean }): Promise<boolean>;
