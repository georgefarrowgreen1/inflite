import type { Run, Site } from './cloud.mjs'; import type { Laid } from './doors.mjs';
export interface Route { id?: string; pattern: string; script: string | null }
export interface Way { run?: Run; fetch?: typeof fetch; env?: Record<string, string | undefined>; /** how long to wait before asking again, in ms */ pause?: number }
export type Ask = (url: string, o?: { method?: string; headers?: Record<string, string>; body?: string }) => Promise<Response>;
export function list(all: string[], and?: string): string; export function same(a: Laid, b: Laid): boolean; export function hostsOf(site: Site, step: string): string[]; export function known(site: Site): Laid[]; export function strange(site: Site, step: string, now: Route[]): Route[];
export function laidOf(site: Site, now: Route[]): { all: string[]; some: string[] };
/** `needs`: what a sign-in has to be allowed, in words, for when it isn't. */
export function cloudflare(site: Site, o?: Way & { needs?: string }): { ask<T = unknown>(path: string, method?: string, body?: object): Promise<T>; again<T>(f: () => Promise<T>): Promise<T>; all<T = unknown>(path: string): Promise<T[]>; bytes(path: string): Promise<Buffer | null>; account(): Promise<string> };
export function zone(site: Site, o?: Way): { routes(): Promise<Route[]>; lay(r: Laid): Promise<boolean>; /** whether it was there, or whose it is again */ take(r: Laid): Promise<boolean | string> };
/** the address web (or `status`) has had since it began */ export function ownOf(site: Site, service?: 'web' | 'status'): string; /** the site by an address that's this InFlite's just now */ export function placeOf(site: Site, get?: typeof fetch): Promise<Site>;
export const KNOWS: string; export const NEWEST: string; export function knowsOf(step: string): string; /** whether a release answers at a step's address, and shouldn't be there */ export function losesAt(step: string, v: string | null | undefined): boolean; export function atLeast(v: string | null | undefined, least: string): boolean;
/** Which version of each service, as a release notes them, with or without its number. */
export type Kept = Record<string, string | null> | { release: string; services: Record<string, string | null> };
/** `say` hears it when the routes couldn't be read and it's let through all the same. */ export function tooFar(site: Site, kept: Kept, routes?: () => Promise<Route[]>, o?: { fetch?: typeof fetch; say?: (m: string) => void }): Promise<string | null>; export function changed(before: Route[] | null, after: Route[] | null): string | null;
export const outside: Ask;
