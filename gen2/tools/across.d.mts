import type { Run, Site } from './cloud.mjs';
export interface Found { kind: 'switch' | 'done' | /** it only informs */ 'note'; what: string; how?: string }
export interface Before { run?: Run; fetch?: typeof fetch; now?: number; state?: string; returns?: boolean; /** what the owner has let by */ said?: OwnerSaid; mac?: boolean; /** how many people they've said may be left with it only in the older one */ without?: number; /** that it goes on without a backup */ bare?: boolean; /** the status page's database, or null when there's no status page */ status?: string | null }
export interface Count { what: string; there: number | null; here: number | null; /** null for one that only informs */ ok: boolean | null; say?: string }
/** what the release that's out calls itself, and since when */ export function calls(site: Site, run: Run, enough?: number): Promise<{ is: string | null; since: number | null }>;
export const STATE: string; export const THEIRS: string; export function telling(origin: string): { method: string; headers: Record<string, string>; body: string }; export function tells(status: number): boolean;
export function askOf(site: Site, run: Run): (service: string, sql: string, db?: string, /** what it is when there's no such table, [] unless it's said */ none?: null) => Promise<Record<string, unknown>[] | null>; export function versionAt(at: string, get?: typeof fetch): Promise<string | null>;
export function before(site: Site, step: string, o?: Before): Promise<Found[]>; export function older(site: Site, o?: { run?: Run; now?: number; built?: string }): Promise<Count[]>; export function table(rows: Count[]): string;
/** What the owner has let by, by a step: a week not had, people left with it only in the older one, no backup, and a fortnight the status page hasn’t run for. Each until a moment. */
export type OwnerSaid = Record<string, { week?: number; without?: number; backup?: number; fortnight?: number; early?: number }>;
export const OWNER_SAID: OwnerSaid;
/** which area of MOVES brings each part */ export const AREA: Record<string, string>; export const ANYONE: string;
/** what a service that's out was given, as Cloudflare has it */ export function givenTo(site: Site, run: Run, service: string): Promise<{ vars: Record<string, string>; joins: string[] } | null>;
