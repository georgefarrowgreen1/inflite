// What tests use of the tools, which are plain JavaScript so that node runs them as they are.
declare module '*/lint-design.mjs' { export function lint(files: Record<string, string>): string[] }
declare module '*/lint-walls.mjs' { export function lintImports(files: Record<string, string>): string[]; export function lintBindings(services: Record<string, { text: string; src?: string }>): string[]; export function lintRoutes(files: Record<string, string>): string[] }
declare module '*/docs.mjs' { export function docs(): Record<string, string>; export function brief(schema: unknown): string }
declare module '*/browser.mjs' { export function launch(options?: import('playwright').LaunchOptions): Promise<import('playwright').Browser> }
declare module '*/build.mjs' { export const facts: import('esbuild').Plugin; export const PUBLIC: string; export const MOST: number; export function run(o: { out?: string; quick?: boolean; entry?: string; say?: (line: string) => void }): Promise<unknown> }
declare module '*/styles.mjs' { export function sheets(): string[]; export function styles(): { contents: string; resolveDir: string; loader: 'css' } }
declare module '*/source.mjs' { export function jsonc(text: string): unknown }
declare module '*/ios-look.mjs' { export function swift(css: string): string; export function launch(css: string): string; export function looks(css: string): Record<string, string> }
declare module '*/invite.mjs' { export function invitation(role?: 'member' | 'guest', email?: string | null, now?: number): Promise<{ code: string; row: { id: string; hash: string; role: string; email: string | null; created: number; expires: number } }> }
declare module '*/turns.mjs' { export function turn(o?: { dir?: string; most?: number; every?: number; stale?: number; waiting?: () => void }): Promise<() => void> }
declare module '*/shots.mjs' {
  type Page = import('playwright').Page; export const SIZES: Record<'phone' | 'middle' | 'wide', { width: number; height: number }>; export function still(page: Page): Promise<void>; export function nameOf(path: string): string;
  export function lookAt(page: Page, size: 'phone' | 'middle' | 'wide', name: string, out: string, o?: { long?: boolean }): Promise<{ wrong: string[] }>; export function look(page: Page, name: string, out: string, o?: { long?: boolean }): Promise<string[]>;
}
declare module '*/cloud.mjs' {
  export interface Said { ok: boolean; out: string; err: string } export interface Site { name: string; called: string; env: string; origin: string; first: boolean; services: Record<string, { name: string; vars: Record<string, string>; secrets?: { required: string[] }; d1_databases?: { database_name: string }[] }> }
  export type Run = (site: Site, service: string, args: string[], o?: { show?: boolean }) => Promise<Said>; export const SERVICES: string[]; export function siteOf(name: string, read?: (service: string) => string): Site; export function jsonIn(text: string): unknown; export function notThere(r: Said): boolean;
}
declare module '*/ready.mjs' {
  type Cloud = typeof import('*/cloud.mjs'); export interface Found { kind: 'release' | 'open' | 'later' | 'unsure' | 'done'; what: string; how?: string }
  export function look(site: ReturnType<Cloud['siteOf']>, o?: { run?: import('*/cloud.mjs').Run; fetch?: typeof fetch; mx?: (name: string) => Promise<{ exchange: string; priority: number }[]>; repo?: string; chat?: boolean }): Promise<Found[]>;
  export function words(site: ReturnType<Cloud['siteOf']>, found: Found[]): string; export function migrations(service: string): string[];
}
declare module '*/release.mjs' {
  type S = import('*/cloud.mjs').Site; type R = import('*/cloud.mjs').Run; type Was = Record<string, string | null>;
  export function wrong(site: S, o?: { version?: string | null; fetch?: typeof fetch }): Promise<string | null>; export function running(site: S, run?: R): Promise<Was>; export function back(site: S, was: Was, o?: { run?: R; say?: (line: string) => void; only?: string[] }): Promise<string[]>;
  export function release(site: S, o?: { run?: R; say?: (line: string) => void; ready?: (site: S) => Promise<import('*/ready.mjs').Found[]>; check?: (site: S, o: { version?: string | null }) => Promise<string | null>; version?: () => string | null; keep?: (was: Was) => void; note?: string }): Promise<boolean>;
}
declare module '*/doors.mjs' {
  type At = 'live' | 'next' | import('*/cloud.mjs').Site; type Part = 'stay' | 'holes' | 'wide'; type Table = Record<string, Record<Part, [string, string | null][]>>; export interface Laid { pattern: string; script: string | null; part?: Part }
  export const ZONE: string; export const HOMES: Record<'live' | 'next', string>; export const DOORS: Table; export const PRACTICE: Table; export const ORDER: string[];
  export function tableOf(site: At): Table; export function stepsOf(site: At): string[]; export function routesOf(site: At, step: string): Required<Laid>[]; export function whose(site: At, url: string, laid: (string | Laid)[]): string | null;
}
