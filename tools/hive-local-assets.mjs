// Optional Hive Local runtime. No model weights, tab-wide polyfills or shell
// precache entries. The browser selects one of the two WASM builds on demand.
import { buildSync } from 'esbuild';
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export function buildLocalRuntime(destination) {
  const root = fileURLToPath(new URL('../', import.meta.url));
  const modules = join(root, 'node_modules');
  const wllama = join(modules, '@wllama/wllama');
  const target = join(destination, 'assets/hive-local/4.0.0');
  mkdirSync(target, { recursive: true });
  const license = name => readFileSync(join(modules, name), 'utf8');
  const notices = [
    license('@wllama/wllama/LICENCE'),
    readFileSync(join(root, 'tools/llama.cpp-LICENSE.txt'), 'utf8'),
    license('@noble/hashes/LICENSE'),
  ];
  writeFileSync(join(target, 'licenses.txt'), notices.join('\n\n'));
  copyFileSync(join(wllama, 'esm/index.min.js'), join(target, 'wllama.js'));
  copyFileSync(join(wllama, 'esm/wasm/wllama.wasm'), join(target, 'wllama.wasm'));
  copyFileSync(join(modules, '@wllama/wllama-compat/wasm/wllama.wasm'), join(target, 'compat.wasm'));
  buildSync({
    stdin: { contents: "export { sha256 } from '@noble/hashes/sha2.js';", resolveDir: root },
    outfile: join(target, 'hash.js'), format: 'esm', bundle: true, platform: 'browser', minify: true,
  });
}
