import type { Run, Site } from './cloud.mjs';
export interface Found { kind: 'switch' | 'done'; what: string; how?: string }
export interface Before { run?: Run; fetch?: typeof fetch; now?: number; state?: string; returns?: boolean; mac?: boolean; /** the status page's database, or null when there's no status page */ status?: string | null }
export interface Count { what: string; there: number | null; here: number | null; /** null for one that only informs */ ok: boolean | null; say?: string }
export const STATE: string; export const THEIRS: string;
export function askOf(site: Site, run: Run): (service: string, sql: string, db?: string) => Promise<Record<string, unknown>[] | null>; export function versionAt(at: string, get?: typeof fetch): Promise<string | null>;
export function before(site: Site, step: string, o?: Before): Promise<Found[]>; export function older(site: Site, o?: { run?: Run; now?: number; built?: string }): Promise<Count[]>; export function table(rows: Count[]): string;
