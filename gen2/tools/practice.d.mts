import type { Run, Site } from './cloud.mjs'; import type { Order, Said } from './older/index.mjs';
export type Asked = Order | { send: true; go: boolean } | { home: 'list' | 'done' } | { page: 'astra' };
/** What the switch wrote down of one go at it (.state/doors). */
export interface Gone { site: string; step: string; done?: number | null; back?: boolean }
export const RUN: [string, string[]][]; export function run(): string; export function unseen(notes: (Gone | null)[], now: number): string | null; export function seen(o?: { state?: string; now?: number; say?: (line: string) => void }): boolean;
export interface Tools { run?: Run; say?: (line: string) => void; made?: string }
export function asked(args: string[], known: string[]): Asked;
export function words(site: Site, said: Said & { made?: string }, order: Order, made?: string): string;
export function told(order: Order, o?: Tools & { tries?: number; every?: number }): Promise<(Said & { made: string }) | null>;
/** Says how to put a device's own part there: `script` is run in a page. */
export function pasted(script: string, say?: (line: string) => void): true;
export function practise(site: Site, order: Order, o?: Tools & { tries?: number; every?: number }): Promise<boolean>;
export function send(site: Site, o?: Tools & { go?: boolean }): Promise<boolean>;
