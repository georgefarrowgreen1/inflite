// Builds the design system's gallery and photographs it: node tools/gallery.mjs [out-dir]
import { build } from 'esbuild'; import { mkdirSync, writeFileSync } from 'node:fs'; import { resolve } from 'node:path'; import { launch } from './browser.mjs';
const root = resolve(import.meta.dirname, '..'), out = resolve(process.argv[2] ?? `${root}/.state/gallery`); mkdirSync(out, { recursive: true });
const js = await build({ entryPoints: [`${root}/packages/ui/gallery/index.tsx`], bundle: true, format: 'iife', jsx: 'automatic', jsxImportSource: 'preact', write: false, outdir: out });
const css = await build({ stdin: { contents: "@import './tokens.css';@import './ui.css';", resolveDir: `${root}/packages/ui/src`, loader: 'css' }, bundle: true, write: false });
writeFileSync(`${out}/index.html`, `<!DOCTYPE html><html lang="en-GB"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>InFlite 2 design system</title><style>${css.outputFiles[0].text}</style><div id="app"></div><script>${js.outputFiles[0].text.replaceAll('</script', '<\\/script')}</script></html>`);
const b = await launch(), errs = [];
await Promise.all([['phone', 352, 700, 'light'], ['phone', 390, 844, 'dark'], ['wide', 1280, 800, 'light'], ['wide', 1280, 800, 'dark'], ['middle', 820, 900, 'light']].map(async ([n, width, height, colorScheme]) => {
  const p = await b.newPage({ viewport: { width, height }, colorScheme }); p.on('pageerror', (e) => errs.push(e.message));
  for (const v of ['day', 'people', 'library', 'ask', 'join', 'desk', 'parts']) { await p.goto(`file://${out}/index.html#${v}`); await p.reload(); await p.screenshot({ path: `${out}/${n}-${colorScheme}-${v}.png`, fullPage: v === 'parts' }); const w = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (w > 0) errs.push(`${n} ${v} scrolls sideways by ${w}`); }
}));
await b.close(); console.log(errs.length ? errs.join('\n') : `gallery ok: ${out}`); process.exitCode = errs.length ? 1 : 0;
