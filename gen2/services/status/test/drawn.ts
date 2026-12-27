// The status page's own `answer`, for tests. Node can't read a .tsx by itself, so it's bundled once, as the Worker is. With `stand` the owner's side,
// what takes a browser and what looks are pretend ones (./stand.ts), so that the page can be proved by itself.
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join, resolve } from 'node:path'; import { pathToFileURL } from 'node:url'; import { build, type Plugin } from 'esbuild';
import type * as Routes from '../src/routes.ts'; import type * as Now from '../src/now.ts'; import type * as Words from '../src/words.ts'; import type * as Day from '../src/day.tsx'; import type * as Part from '../src/part.tsx'; import type * as Told from '../src/told.ts';

const src = resolve(import.meta.dirname, '../src'), contents = ['routes.ts', 'now.ts', 'words.ts', 'day.tsx', 'part.tsx', 'told.ts'].map((f) => `export * from './${f}';`).join('');
const pretend: Plugin = { name: 'pretend', setup(b) { b.onResolve({ filter: /^\.\/(owner|subs|look)\.ts$/ }, ({ importer, path }) => /\/(routes|now)\.ts$/.test(importer) ? { path: resolve(import.meta.dirname, 'stand.ts'), suffix: `?${path}` } : undefined); } };
export type Drawn = typeof Routes & typeof Now & typeof Words & typeof Day & typeof Part & typeof Told;
export async function drawn(stand = false): Promise<Drawn> {
  const made = await build({ stdin: { contents, resolveDir: src, loader: 'ts' }, bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic', jsxImportSource: 'preact', plugins: stand ? [pretend] : [] });
  // (from a file, and not as an address with all of it in: what's logged when something breaks says where, and that would be megabytes each time)
  const at = mkdtempSync(join(tmpdir(), 'status-')), file = join(at, 'drawn.mjs'); try { writeFileSync(file, made.outputFiles[0]!.contents); return await import(pathToFileURL(file).href) as Drawn; } finally { rmSync(at, { recursive: true, force: true }); }
}
