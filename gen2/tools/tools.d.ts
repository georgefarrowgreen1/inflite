// What tests use of the tools, which are plain JavaScript so that node runs them as they are.
declare module '*/lint-design.mjs' { export function lint(files: Record<string, string>): string[] }
declare module '*/lint-walls.mjs' { export function lintImports(files: Record<string, string>): string[]; export function lintBindings(services: Record<string, { text: string; src?: string }>): string[] }
declare module '*/docs.mjs' { export function docs(): Record<string, string>; export function brief(schema: unknown): string }
declare module '*/browser.mjs' { export function launch(options?: import('playwright').LaunchOptions): Promise<import('playwright').Browser> }
declare module '*/build.mjs' { export const PUBLIC: string; export const MOST: number; export function run(o: { out?: string; quick?: boolean; entry?: string; say?: (line: string) => void }): Promise<unknown> }
declare module '*/styles.mjs' { export function sheets(): string[]; export function styles(): { contents: string; resolveDir: string; loader: 'css' } }
declare module '*/source.mjs' { export function jsonc(text: string): unknown }
declare module '*/invite.mjs' { export function invitation(role?: 'member' | 'guest', email?: string | null, now?: number): Promise<{ code: string; row: { id: string; hash: string; role: string; email: string | null; created: number; expires: number } }> }
declare module '*/turns.mjs' { export function turn(o?: { dir?: string; most?: number; every?: number; stale?: number; waiting?: () => void }): Promise<() => void> }
declare module '*/shots.mjs' {
  type Page = import('playwright').Page; export const SIZES: Record<'phone' | 'middle' | 'wide', { width: number; height: number }>; export function still(page: Page): Promise<void>; export function nameOf(path: string): string;
  export function lookAt(page: Page, size: 'phone' | 'middle' | 'wide', name: string, out: string, o?: { long?: boolean }): Promise<{ wrong: string[] }>; export function look(page: Page, name: string, out: string, o?: { long?: boolean }): Promise<string[]>;
}
