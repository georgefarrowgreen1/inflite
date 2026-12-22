// Finds the stand-in's areas: every tools/older/<area>.mjs with `answers`. Run by wrangler before the Worker's made (wrangler.jsonc, "build"),
// it writes dist/areas.mjs, which names them, as a Worker can't look in a folder for itself.
import { createHash } from 'node:crypto'; import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'; import { join } from 'node:path';
const here = import.meta.dirname, NOT = new Set(['index.mjs', 'gather.mjs']), files = (at) => readdirSync(at).filter((f) => f.endsWith('.mjs')).sort();

/** { diary: the module }, in order. The other files beside them are what an area's made of, or tools of its own. */
export async function areas(at = here) {
  const all = {}; for (const f of files(at)) { if (NOT.has(f)) continue; const m = await import(join(at, f)); if (typeof m.answers === 'function') all[f.slice(0, -4)] = m; } return all;
}
/** What it's all made of, in twelve letters: whether what's on staging is what's here. */
export const mark = (at = here) => { const h = createHash('sha256'); for (const f of [...files(at), 'worker.ts']) h.update(f).update(readFileSync(join(at, f))); return h.digest('hex').slice(0, 12); };
export const listed = (names, made) => `${names.map((n, i) => `import * as a${i} from '../${n}.mjs';\n`).join('')}export const areas = { ${names.map((n, i) => `'${n}': a${i}`).join(', ')} }, made = '${made}';\n`;
if (import.meta.main) { mkdirSync(join(here, 'dist'), { recursive: true }); writeFileSync(join(here, 'dist/areas.mjs'), listed(Object.keys(await areas()), mark())); }
