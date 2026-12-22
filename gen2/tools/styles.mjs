// The one stylesheet: the tokens, the shared parts, then each screen's own from packages/ui/src/more, by name.
import { existsSync, readdirSync } from 'node:fs'; import { join, resolve } from 'node:path';
const src = resolve(import.meta.dirname, '../packages/ui/src'), more = join(src, 'more');
/** Every stylesheet there is, in the order they apply. */
export const sheets = () => ['tokens.css', 'ui.css', ...(existsSync(more) ? readdirSync(more).filter((f) => f.endsWith('.css')).sort().map((f) => `more/${f}`) : [])];
/** What esbuild is given to make it. */
export const styles = () => ({ contents: sheets().map((f) => `@import './${f}';`).join(''), resolveDir: src, loader: 'css' });
