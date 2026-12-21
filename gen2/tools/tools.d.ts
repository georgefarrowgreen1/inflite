// What tests use of the tools, which are plain JavaScript so that node runs them as they are.
declare module '*/lint-design.mjs' { export function lint(files: Record<string, string>): string[] }
declare module '*/lint-walls.mjs' { export function lintImports(files: Record<string, string>): string[]; export function lintBindings(services: Record<string, { text: string; src?: string }>): string[] }
declare module '*/docs.mjs' { export function docs(): Record<string, string>; export function brief(schema: unknown): string }
declare module '*/browser.mjs' { export function launch(options?: import('playwright').LaunchOptions): Promise<import('playwright').Browser> }
declare module '*/build.mjs' { export const PUBLIC: string; export const MOST: number; export function run(o: { out?: string; quick?: boolean; entry?: string; say?: (line: string) => void }): Promise<unknown> }
declare module '*/source.mjs' { export function jsonc(text: string): unknown }
declare module '*/invite.mjs' { export function invitation(role?: 'member' | 'guest', email?: string | null, now?: number): Promise<{ code: string; row: { id: string; hash: string; role: string; email: string | null; created: number; expires: number } }> }
