// What tests use of the tools, which are plain JavaScript so that node runs them as they are.
declare module '*/lint-design.mjs' { export function lint(files: Record<string, string>): string[] }
declare module '*/lint-walls.mjs' { export function lintImports(files: Record<string, string>): string[]; export function lintLoads(files: Record<string, string>): string[]; export function lintTests(files: Record<string, string>): string[]; export function lintBindings(services: Record<string, { text: string; src?: string }>): string[]; export function lintRoutes(files: Record<string, string>): string[] }
declare module '*/docs.mjs' { export function docs(): Record<string, string>; export function brief(schema: unknown): string }
declare module '*/browser.mjs' { export function launch(options?: import('playwright').LaunchOptions): Promise<import('playwright').Browser> }
declare module '*/astra.mjs' { export const ASTRA_MOST: number; export const PHONE_MOST: number; export function astra(o: { out: string; quick?: boolean; say?: (line: string) => void; most?: number; phoneMost?: number }): Promise<Record<'entry' | 'scene' | 'reader' | 'phone' | 'css' | 'coast' | 'pass', string> & { all: string[] }> }
declare module '*/build.mjs' { export const facts: import('esbuild').Plugin; export const root: string; export const PUBLIC: string; export const MOST: number; export function run(o: { out?: string; quick?: boolean; alone?: boolean; entry?: string; say?: (line: string) => void }): Promise<unknown> }
declare module '*/styles.mjs' { export function sheets(): string[]; export function styles(): { contents: string; resolveDir: string; loader: 'css' } }
declare module '*/source.mjs' { export function jsonc(text: string): unknown; export function files(folders: string[], wanted: RegExp, base?: string): Record<string, string>; export function uncommented(text: string): string }
declare module '*/build-status.mjs' { export const MOST: number; export function build(to?: string, say?: (line: string) => void): string }
declare module '*/ios-look.mjs' { export function swift(css: string): string; export function launch(css: string): string; export function looks(css: string): Record<string, string> }
declare module '*/invite.mjs' { export function invitation(role?: 'member' | 'guest', email?: string | null, now?: number): Promise<{ code: string; row: { id: string; hash: string; role: string; email: string | null; created: number; expires: number } }> }
declare module '*/turns.mjs' { export function turn(o?: { dir?: string; most?: number; every?: number; stale?: number; waiting?: () => void }): Promise<() => void> }
declare module '*/shots.mjs' {
  type Page = import('playwright').Page; type Size = 'phone' | 'middle' | 'wide' | 'large'; interface How { long?: boolean; big?: boolean } export const SIZES: Record<Size, { width: number; height: number }>; export function sizesOf(path: string, large?: boolean): Size[]; export function still(page: Page): Promise<void>; export function nameOf(path: string): string;
  export function lookAt(page: Page, size: Size, name: string, out: string, o?: How): Promise<{ wrong: string[] }>; export function look(page: Page, name: string, out: string, o?: How): Promise<string[]>;
}
declare module '*/cloud.mjs' {
  export interface Said { ok: boolean; out: string; err: string } export interface Site { name: string; called: string; env: string; origin: string; /** the status page's address */ status: string; first: boolean; services: Record<string, { name: string; vars: Record<string, string>; services?: { binding: string; service: string }[]; secrets?: { required: string[] }; d1_databases?: { binding?: string; database_name: string; database_id?: string; migrations_dir?: string }[]; r2_buckets?: { binding: string; bucket_name: string }[] }> }
  export type Run = (site: Site, service: string, args: string[], o?: { show?: boolean }) => Promise<Said>; export const SERVICES: string[]; export const ALONE: string[]; export function siteOf(name: string, read?: (service: string) => string): Site; export function jsonIn(text: string): unknown; export function notThere(r: Said): boolean;
}
declare module '*/ready.mjs' {
  type Cloud = typeof import('*/cloud.mjs'); export interface Found { kind: 'release' | 'switch' | 'open' | 'owner' | 'later' | 'unsure' | 'note' | 'done'; what: string; how?: string; /** only the one that says to plan some work */ plan?: true }
  export function look(site: ReturnType<Cloud['siteOf']>, o?: { run?: import('*/cloud.mjs').Run; fetch?: typeof fetch; mx?: (name: string) => Promise<{ exchange: string; priority: number }[]>; repo?: string; chat?: boolean; /** this release's */ number?: string; rooms?: string | null }): Promise<Found[]>;
  export function words(site: ReturnType<Cloud['siteOf']>, found: Found[], only?: string | null): string; export function lookAlone(site: ReturnType<Cloud['siteOf']>, o?: { run?: import('*/cloud.mjs').Run; fetch?: typeof fetch }): Promise<Found[]>; export function migrations(service: string): string[];
  export interface Counted { what: string; n: number | null; say?: string } export function counts(site: ReturnType<Cloud['siteOf']>, o?: { run?: import('*/cloud.mjs').Run }): Promise<Counted[]>; export function table(all: Counted[]): string;
}
declare module '*/floor.mjs' {
  type S = import('*/cloud.mjs').Site; export interface Floor { version: string; why: string; once?: string; when?: { db: string; sql: string } } export interface Stop { version: string; why: string; unasked: boolean }
  export const ROOMS: string | null; export function roomsFloor(v: string): Floor; export function unset(number: string, v?: string | null): string | null; export const FLOORS: Floor[]; export const FIRST: string; export function exact(v: unknown): string | null; export function order(a: string, b: string): number; export function says(site: S, o?: { fetch?: typeof fetch }): Promise<string | null>;
  export function below(site: S, to: string, o?: { seen?: string[]; unsure?: boolean; mine?: string | null; run?: import('*/cloud.mjs').Run; floors?: Floor[] }): Promise<Stop[]>; export function reasons(found: Stop[]): string;
}
declare module '*/release.mjs' {
  type S = import('*/cloud.mjs').Site; type R = import('*/cloud.mjs').Run; type Was = Record<string, string | null>; type Check = (site: S, o: { version?: string | null; release?: string | null; least?: boolean }) => Promise<string | null>; export interface Kept { release: string | null; services: Was }
  interface With { run?: R; say?: (line: string) => void; check?: Check; fetch?: typeof fetch; floors?: import('*/floor.mjs').Floor[]; number?: string; anyway?: boolean }
  export function asked(args: string[]): { name: string; what: 'say' | 'go' | 'check' | 'back'; anyway: boolean; only?: string; note?: string; file?: string };
  export function noteSaid(name: string, file: string, was: Kept): string;
  export const NUMBER: string; export function stored(site: S, which?: string[]): string[]; export function steps(site: S, note?: string, number?: string, which?: string[], from?: { commit: string; mark: string } | null): Record<'build' | 'add' | 'send', [string, string, string[]][]>; export function noted(site: S, ok: boolean, number: string, say?: string | null): [string, string, string[]]; export function numbers(site: S, was: Was | null, o?: { run?: R; fetch?: typeof fetch }): Promise<{ seen: string[]; unsure: boolean }>;
  export function wrong(site: S, o?: { version?: string | null; release?: string | null; least?: boolean; fetch?: typeof fetch }): Promise<string | null>; export function settled(site: S, o?: Parameters<typeof wrong>[1], tries?: { tries?: number; every?: number }): Promise<string | null>;
  export function byNumber(site: S, to: string, run?: R): Promise<Kept>;
  export function running(site: S, run?: R, which?: string[]): Promise<Was>; export function back(site: S, was: Was, o?: { run?: R; say?: (line: string) => void; only?: string[] }): Promise<string[]>; export function goBack(site: S, kept: Kept | Was, o?: With & { laid?: () => Promise<import('*/doors.mjs').Laid[]> }): Promise<boolean>;
  export function release(site: S, o?: With & { laid?: (site: S) => Promise<import('*/doors.mjs').Laid[] | null>; ready?: (site: S) => Promise<import('*/ready.mjs').Found[]>; version?: () => string | null; keep?: (was: Kept) => void; note?: string; /** the commit it's sent from */ made?: { commit: string; mark: string } | null; /** gets the road map */ roads?: (o: { say: (line: string) => void }) => Promise<string> }): Promise<boolean>;
  interface LookAlone { since?: number; old?: number; least?: boolean; fetch?: typeof fetch; now?: () => number } interface Alone { run?: R; say?: (line: string) => void; now?: () => number; check?: (site: S, o: LookAlone, tries?: { tries?: number; every?: number }) => Promise<string | null> }
  export const NONE: string; export function wrongAlone(site: S, o?: LookAlone): Promise<string | null>; export function watchAlone(site: S, o?: { fetch?: typeof fetch; now?: () => number }): Promise<{ say: string; wrong: boolean; yet: boolean }>;
  export function releaseAlone(site: S, o?: Alone & { ready?: (site: S) => Promise<import('*/ready.mjs').Found[]>; keep?: (was: Kept) => void; note?: string; number?: string }): Promise<boolean>; export function goBackAlone(site: S, kept: Kept, o?: Alone): Promise<boolean>;
}
declare module '*/doors.mjs' {
  type At = 'live' | 'next' | import('*/cloud.mjs').Site; type Part = 'stay' | 'holes' | 'wide'; type Table = Record<string, Record<Part, [string, string | null][]>>; export interface Laid { pattern: string; script: string | null; part?: Part }
  export const ZONE: string; export const HOMES: Record<'live' | 'next', string>; export const DOORS: Table; export const PRACTICE: Table; export const THEIRS: Record<'live' | 'next', Record<string, string>>; export const ORDER: string[];
  export function tableOf(site: At): Table; export function stepsOf(site: At): string[]; export function routesOf(site: At, step: string): Required<Laid>[]; export function whose(site: At, url: string, laid: (string | Laid)[]): string | null;
}
declare module '*/cards.mjs' { export function made(): Promise<string> }
