import type { Area, Holds, Person, State } from './index.mjs';
/** Someone, with their sign-ins there. */
export interface Whole extends Person { cookie: string | null; bearer: string | null; browser?: string | null }
export interface Everyone extends State { all(): Whole[]; keep(all: Whole[]): void }
export const PASSWORDS: [string, string];
export function invented(who: string): Whole; export function three(): Whole[]; export function token(): string; export function there(all: Whole[]): string[];
export const answers: Area['answers'], seed: Area['seed'], later: Area['later']; export function holds(state: State): Holds;
