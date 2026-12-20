import { cpSync, existsSync, mkdtempSync, renameSync, rmSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildSync, transformSync } from "esbuild";
import { compileEntries } from "../../tools/entry-assets.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const stage = mkdtempSync(join(root, ".assets-stage-"));
const next = join(stage, "next");
const previous = join(stage, "previous");
const target = join(root, ".assets");
try {
  cpSync(join(root, "public"), next, { recursive: true });
  // Mail's script and the modules it imports (public/app/, public/shared/menu.js) sent as one, minified, as it always was
  const bundle = (entry) => buildSync({ entryPoints: [entry], bundle: true, format: "esm", minify: true, legalComments: "none", charset: "utf8", write: false }).outputFiles[0].text;
  compileEntries(next, transformSync, undefined, bundle);
  if (existsSync(target)) renameSync(target, previous);
  try {
    renameSync(next, target);
  } catch (error) {
    if (existsSync(previous)) renameSync(previous, target);
    throw error;
  }
} finally {
  rmSync(stage, { recursive: true, force: true });
}
