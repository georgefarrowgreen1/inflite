// The gallery (packages/ui/gallery) as one page with nothing running behind it, for a test that uses a part by finger, mouse and key: every view of
// every part is at #file/name.
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join, resolve } from 'node:path';
import { build } from 'esbuild'; import type { Browser, BrowserContextOptions, Page } from 'playwright';
import { launch } from '../../tools/browser.mjs'; import { still } from '../../tools/shots.mjs'; import { styles } from '../../tools/styles.mjs';

export const WIDE = { width: 1366, height: 860 }, MIDDLE = { width: 820, height: 1180 }, PHONE = { width: 390, height: 844 }, FINGER = { viewport: PHONE, hasTouch: true, isMobile: true } as const;
export interface Gallery { browser: Browser; /** where the page is: what's put beside it has an address there */ dir: string; /** what's gone wrong on any of its pages */ errors: string[]; open(at: string, how?: BrowserContextOptions): Promise<Page>; stop(): Promise<void> }
export async function gallery(): Promise<Gallery> {
  const dir = mkdtempSync(join(tmpdir(), 'gallery-')), root = resolve(import.meta.dirname, '../..'), errors: string[] = [];
  const [js, css] = await Promise.all([build({ entryPoints: [join(root, 'packages/ui/gallery/index.tsx')], bundle: true, format: 'iife', jsx: 'automatic', jsxImportSource: 'preact', write: false }), build({ stdin: styles() as never, bundle: true, write: false })]);
  writeFileSync(join(dir, 'index.html'), `<!DOCTYPE html><html lang="en-GB"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>Parts</title><style>${css.outputFiles[0]!.text}</style><div id="app"></div><script>${js.outputFiles[0]!.text.replaceAll('</script', '<\\/script')}</script></html>`);
  const browser = await launch();
  return { browser, dir, errors, stop: async () => { await browser.close(); rmSync(dir, { recursive: true, force: true }); }, async open(at, how = {}) {
    const p = await (await browser.newContext({ viewport: WIDE, locale: 'en-GB', timezoneId: 'Europe/London', ...how })).newPage(); p.setDefaultTimeout(8000); p.on('pageerror', (e) => errors.push(`${at}: ${e.message}`)); await p.goto(`file://${dir}/index.html#${at}`); await still(p); return p;
  } };
}
