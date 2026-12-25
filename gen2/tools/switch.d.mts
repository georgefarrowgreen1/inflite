import type { Site } from './cloud.mjs'; import type { Before, Found } from './across.mjs'; import type { Ask, Way } from './zone.mjs';
export interface Times { /** how long the first path may take to answer */ try: number; watch: number; /** how long something may be wrong */ bad: number; every: number }
export interface How extends Way { ask?: Ask; say?: (line: string) => void; now?: () => number; wait?: (ms: number) => Promise<unknown>; returns?: boolean; mac?: boolean; without?: number; bare?: boolean; ready?: (site: Site, step: string, o: Before) => Promise<Found[]>; state?: string; keep?: (note: object) => void; times?: Times }
export function wayBack(site: Site, step: string): string;
export function give(site: Site, step: string, o?: How): Promise<boolean>; export function giveBack(site: Site, step: string, o?: How & { /** with /v2 */ all?: boolean }): Promise<boolean>;
export function plan(site: Site, step: string, o?: Omit<How, 'now'> & { now?: number }): Promise<string>; export function looked(site: Site, o?: Way & { now?: number }): Promise<string>;
/** by what's out now */ export function wrongNow(site: Site, step: string, o?: { ask?: Ask }): Promise<string[]>; export function wrongAt(site: Site, step: string, is: object | null, was: object[], o?: { ask?: Ask }): Promise<string[]>; export function backWrong(site: Site, step: string, o?: { ask?: Ask }): Promise<string | null>;
export function asked(args: string[]): { site: 'live' | 'next'; step?: string; go?: true; back?: true; look?: true; all?: true; returns?: true; mac?: true; bare?: true; without?: number };
export function forLog(text: string): string;
