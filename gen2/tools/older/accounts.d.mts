import type { Run, Site } from '../cloud.mjs'; import type { told } from '../practice.mjs';
/** Someone already told of, as `found` has them */
export interface Found { gen1: string; done: number | null; why: string | null }
export interface Sorted { all: number; odd: number; here: number; fresh: string[]; waits: number; left: number; back: string[]; /** still waited for, and not there any more */ off: number; clear: string[] }
export const isId: (v: unknown) => v is string, quoted: (id: string) => string;
export function sorted(theirs: unknown[], found: Found[], here: string[]): Sorted; export function added(s: Pick<Sorted, 'fresh' | 'back' | 'clear'>, at: number): string[];
export function look(site: Site, o?: { run?: Run; say?: (line: string) => void; now?: number; ask?: typeof told }): Promise<boolean>;
export const STAGING: Record<'address' | 'forward' | 'month' | 'quiet' | 'goes' | 'afresh', string>; export const LIST: [string, string[]][]; export function list(): string;
