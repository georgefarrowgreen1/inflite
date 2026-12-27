// Draws the parts to text, for tests with no browser. Node can't read a .tsx by itself, so they're bundled once, as a browser would have them.
import { resolve } from 'node:path'; import { build } from 'esbuild';
import type * as Ui from '../src/index.ts'; import type { h as H } from 'preact';

const contents = `export * as ui from './index.ts'; export { h } from 'preact'; export { renderToString as text } from 'preact-render-to-string';`;
const made = await build({ stdin: { contents, resolveDir: resolve(import.meta.dirname, '../src'), loader: 'ts' }, bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic', jsxImportSource: 'preact' });
export const { ui, h, text } = await import(`data:text/javascript;base64,${Buffer.from(made.outputFiles[0]!.contents).toString('base64')}`) as { ui: typeof Ui; h: typeof H; text: (of: unknown) => string };

/** The same, as a phone would have it. (Everything else is drawn as for a screen with room.) */
export function onPhone<T>(draw: () => T): T {
  const was = globalThis.matchMedia; globalThis.matchMedia = ((q: string) => ({ matches: q.includes('max-width'), addEventListener() {}, removeEventListener() {} })) as never;
  try { return draw(); } finally { globalThis.matchMedia = was; }
}
/** What's heard of it: its words, without what's only for the eye. */
export const heard = (html: string) => html.replace(/<(svg|i)\b[^>]*aria-hidden[^>]*>.*?<\/\1>/gs, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').replace(/ ([,:.])/g, '$1').trim();
/** Everything that matches, or the first part in brackets of it. */
export const every = (html: string, of: RegExp) => [...html.matchAll(new RegExp(of, 'gs'))].map((m) => m[1] ?? m[0]);
