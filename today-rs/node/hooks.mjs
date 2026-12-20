// The resolve hook behind swap.mjs: an import made by a test (tests/…) of one of these JS modules resolves to its twin
// in ./swap/, which re-exports the original's helpers and answers its handlers with the Rust Worker. Imports made by
// anything else (the swap modules themselves, the JS modules among themselves) are left as they are.
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, join, resolve as resolvePath } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolvePath(here, "..", "..");
const SWAPS = new Map([
  ["today/src/index.js", "index.mjs"],
  ["today/src/hub.js", "hub.mjs"],
  ["today/src/mailroof.js", "mailroof.mjs"],
  ["today/src/mailhost.js", "mailhost.mjs"],
  ["today/src/files.js", "files.mjs"],
  ["today/src/identity.js", "identity.mjs"],
  ["today/src/organise.js", "organise.mjs"],
  ["today/src/security.js", "security.mjs"],
  ["today/src/system.js", "system.mjs"],
  ["today/src/workspaces.js", "workspaces.mjs"],
  ["today/src/extra-apps.js", "extra-apps.mjs"],
  ["today/src/london-weather.js", "london-weather.mjs"],
  ["today/src/contact.js", "contact.mjs"],
  ["shared/asset-build.js", "asset-build.mjs"],
].map(([k, v]) => [pathToFileURL(join(repo, k)).href, pathToFileURL(join(here, "swap", v)).href]));
const TESTS = pathToFileURL(join(repo, "tests")).href + "/";

export async function resolve(specifier, context, next) {
  const r = await next(specifier, context);
  const swap = context.parentURL?.startsWith(TESTS) && SWAPS.get(r.url);
  return swap ? { url: swap, shortCircuit: true } : r;
}
