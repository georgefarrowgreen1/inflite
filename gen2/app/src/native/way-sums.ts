// What way-page.ts works out of what's on a page, apart from the page, so that each can be tried by itself.
import type { Part } from './paper.ts';

/** A code's lines, as 1s and 0s, out of how it's drawn: `M4 4h1v1h-1z` for every dark square, with four light ones all round (QrCode, packages/ui/src/more/b1.tsx). Nothing, for a drawing that isn't one. */
export function rowsOf(d: string, wide: number): string[] | null {
  const n = wide - 8; if (!Number.isInteger(n) || n < 21 || n > 177 || (n - 17) % 4) return null; const all = Array.from({ length: n }, () => new Array<string>(n).fill('0')); let some = false;
  for (const [, x, y] of d.matchAll(/M(\d+) (\d+)h1v1h-1z/g)) { const row = all[Number(y) - 4]; if (!row || Number(x) - 4 >= n || Number(x) < 4) return null; row[Number(x) - 4] = '1'; some = true; } return some ? all.map((r) => r.join('')) : null;
}
export interface Typing { label: string; type: string; value: string; /** what was in it before anything was typed */ before: string; keys: string; fill: string; capitals: string; rows: number; most: number; off: boolean; holds: string; hint: string; error: string }
type Input = Extract<Part, { k: 'input' }>; const KINDS = ['text', 'email', 'url', 'search', 'date', 'time', 'number', 'password', 'tel', 'long'];
/** A field. What's been typed in it is never said back (`typed` is all there is of it), and what opens an account isn't even where it was there before. `own`: it's on one of their own pages, which is said only to them, as any page with something to fill in is. */
export function inputOf(x: Typing, own = false): Omit<Input, 'id'> {
  const plain = x.capitals === 'characters', secret = plain || x.type === 'password' || x.fill === 'one-time-code' || x.fill === 'current-password' || x.keys === 'numeric', shown = x.value !== '' && !secret && (own || x.value === x.before);
  return { k: 'input', label: x.label, kind: (KINDS.includes(x.type) ? x.type : 'text') as Input['kind'], value: shown ? x.value : '', ...(x.value && !shown ? { typed: true as const } : {}), ...(x.hint ? { hint: x.hint } : {}), ...(x.error ? { error: x.error } : {}), ...(x.off ? { off: true } : {}), ...(x.holds ? { holds: x.holds } : {}), ...(x.fill && x.fill !== 'off' ? { fill: x.fill } : {}), ...(x.keys ? { keys: x.keys } : {}), ...(plain ? { plain: true } : {}), ...(x.most > 0 ? { most: x.most } : {}) };
}
/** The pages that are open to anybody (../router.ts), which whoever's in has as pages of theirs. `words`: those that are only for reading. */
export const OPENLY = { words: ['/about', '/privacy', '/terms', '/status'], is: (path: string): boolean => ['/about', '/privacy', '/terms', '/status', '/contact', '/coming'].includes(path) || path.startsWith('/stayed/') };
/** What an assistant asks of somebody, each at an address of its own (../router.ts): the web has them as steps are, with nothing round them, and the app has a page of its own made for each (./ask-asked.tsx). Nothing that has to be got past is ever over one of them. */
export const ASKED = (path: string): boolean => /^\/ask\/(job|left|like|more)\/[^/]+$/.test(path);
/** What's said at /signin just now: a sheet over a step, the step, or whatever else is on the page with nobody in. Nothing (null), where it's not known yet who's here, where the app has a page of its own made for it, and where it's one of their own pages. */
export function stepAt(x: { state: string; path: string; /** a step's there */ way: boolean; /** and a sheet over it */ sheet: boolean; /** one of the first time's last steps (./first.ts) */ first: boolean; /** it's the first page of the way in (./way-in.ts) */ front: boolean; root: boolean }): 'sheet' | 'way' | 'root' | null {
  if (x.state === 'opening') return null; if (x.state === 'in') return !x.way || x.front || x.first || OPENLY.is(x.path) || ASKED(x.path) ? null : x.sheet ? 'sheet' : 'way';
  if (x.sheet) return 'sheet'; if (x.front) return null; return x.way ? 'way' : x.root ? 'root' : null;
}
