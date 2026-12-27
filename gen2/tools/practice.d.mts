import type { Run, Site } from './cloud.mjs'; import type { Order, Said } from './older/index.mjs';
export type Asked = Order | { send: true; go: boolean } | { home: 'list' | 'done' } | { page: 'astra' };
export const RUN: [string, string[]][]; export function run(): string; export function seen(o?: { now?: number; run?: Run; say?: (line: string) => void; /** what's wrong at the address just now */ look?: (site: Site, step: string) => Promise<string[]>; wait?: (ms: number) => Promise<unknown> }): Promise<boolean>;
export interface Tools { run?: Run; say?: (line: string) => void; made?: string }
export function asked(args: string[], known: string[]): Asked;
export function words(site: Site, said: Said & { made?: string }, order: Order, made?: string): string;
export function told(order: Order, o?: Tools & { tries?: number; every?: number }): Promise<(Said & { made: string }) | null>;
/** Says how to put a device's own part there: `script` is run in a page. */
export function pasted(script: string, say?: (line: string) => void): true;
export function practise(site: Site, order: Order, o?: Tools & { tries?: number; every?: number }): Promise<boolean>;
export function send(site: Site, o?: Tools & { go?: boolean }): Promise<boolean>;
