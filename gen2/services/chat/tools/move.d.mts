import type { Run, Site } from '../../../tools/cloud.mjs';
export interface Row { state: string | null; there: string | null; here: string | null; apart: string | null; tries: number | null; at: number | null; trouble: string | null }
export interface Asked { site: 'next' | 'live'; back: boolean }
export const HOME: string, BACK: string, LOOK: string;
export function asked(args: string[]): Asked; export function words(site: Pick<Site, 'called'>, home: string, rows: Row[], now: number): string;
export function move(o: Asked, tools?: { run?: Run; say?: (line: string) => void; now?: number; site?: Site }): Promise<boolean>;
