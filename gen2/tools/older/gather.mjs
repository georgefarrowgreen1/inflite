// Finds the stand-in's areas: every tools/older/<area>.mjs with `answers`. Run by wrangler before the Worker's made (wrangler.jsonc, "build"),
// it writes dist/areas.mjs, which names them, as a Worker can't look in a folder for itself, and dist/first.mjs, what of the first InFlite's own code its pages run.
import { createHash } from 'node:crypto'; import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs'; import { join } from 'node:path';
import { buildSync } from 'esbuild';
const here = import.meta.dirname, NOT = new Set(['index.mjs', 'gather.mjs', 'accounts.mjs', 'accounts-stand.mjs']), files = (at) => readdirSync(at).filter((f) => f.endsWith('.mjs')).sort();

/** The first InFlite's own way of updating, and of keeping what isn't sent, cut from its files as they are: what's practised with is what people have. */
export function first(from = join(here, '../../../today/public')) {
  const app = readFileSync(join(from, 'app.js'), 'utf8'), cut = (a, b) => { const i = app.indexOf(a), j = app.indexOf(b, i); if (i < 0 || j < 0) throw new Error(`The first InFlite’s app.js has changed: “${(i < 0 ? a : b).trim()}” isn’t in it. See to tools/older/gather.mjs.`); return app.slice(i, j); };
  // (from that folder whatever folder this is run in: esbuild names files by where it is, and `mark` would say that what's just been sent isn't what's here)
  const own = buildSync({ stdin: { contents: "export { openOfflineStore } from './roof/offline-store.js'; export { localHistory } from './hive/roof/local-history.js';", resolveDir: from }, absWorkingDir: from, bundle: true, format: 'esm', target: 'es2022', write: false, logLevel: 'silent' }).outputFiles[0].text;
  return { build: /^\s*const BUILD = "([\d.]+)"/m.exec(app)[1], updates: cut('  const U = { app: "",', '  // the menu, from your photo:') + cut('  async function prepareShell(', '  IFL.updates('), own };
}
const save = (name, text) => { const at = join(here, 'dist', name); mkdirSync(join(here, 'dist'), { recursive: true }); if (existsSync(at) && readFileSync(at, 'utf8') === text) return; writeFileSync(`${at}.${process.pid}`, text); renameSync(`${at}.${process.pid}`, at); };
const firstText = () => Object.entries(first()).map(([k, v]) => `export const ${k} = ${JSON.stringify(v)};\n`).join('');

/** { diary: the module }, in order. The other files beside them are what an area's made of, or tools of its own. (Who's there, accounts-stand.mjs, isn't among them: index.mjs has it whatever else there is) */
export async function areas(at = here) {
  if (at === here) save('first.mjs', firstText()); const all = {}; for (const f of files(at)) { if (NOT.has(f)) continue; const m = await import(join(at, f)); if (typeof m.answers === 'function') all[f.slice(0, -4)] = m; } return all;
}
/** What it's all made of, in twelve letters: whether what's on staging is what's here. (accounts.mjs only asks it) */
export const mark = (at = here) => { const h = createHash('sha256'); for (const f of [...files(at).filter((f) => f !== 'accounts.mjs'), 'worker.ts']) h.update(f).update(readFileSync(join(at, f))); if (at === here) h.update(firstText()); return h.digest('hex').slice(0, 12); };
export const listed = (names, made) => `${names.map((n, i) => `import * as a${i} from '../${n}.mjs';\n`).join('')}export const areas = { ${names.map((n, i) => `'${n}': a${i}`).join(', ')} }, made = '${made}';\n`;
if (import.meta.main) save('areas.mjs', listed(Object.keys(await areas()), mark()));
