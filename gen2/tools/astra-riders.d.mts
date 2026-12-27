import type { Run, Site } from './cloud.mjs';
export interface Order { site: string; space: string; riders: number; minutes: number; clear: boolean }
export interface Person { account: string; name: string; session: string; token: string; hash: string }
/** Times are ms. `no`, `closed` and `byes`: what was refused, how sockets closed before the end, and why any was told goodbye. */
export interface Tally { open: number; sent: number; poses: number; seen: number; answers: number[]; acks: number[]; no: Record<string, number>; closed: Record<string, number>; byes: string[] }
export function asked(args: string[]): Order;
export function people(n: number, space: string, now?: number): Promise<{ all: Person[]; sql: Record<'identity' | 'core', string> }>;
export const away: Record<'identity' | 'core', string>;
export function tallied(): Tally; export function words(t: Tally): string;
export function rider(open: (i: number) => WebSocket, i: number, tally: Tally, o?: { route?: string; every?: number; now?: () => number; ours?: (id: string) => boolean }): { stop(): void; st: { edge: number; s: number; dir: number; speed: number }; met(): number };
export function ride(site: Site, o: Order, how?: { run?: Run; say?: (line: string) => void; until?: Promise<unknown>; open?: (i: number) => WebSocket }): Promise<boolean>;
