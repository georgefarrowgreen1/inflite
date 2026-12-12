// Optional Hive Local runtime. No model weights, tab-wide polyfills or shell
// precache entries. The browser selects one of the two WASM builds on demand.
import { buildSync } from 'esbuild';
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { createHash } from 'node:crypto';
import { lexicon } from 'vader-sentiment/src/vader_lexicon.js';
import { packs } from '../today/public/hive/roof/local-model.js';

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
    license('nspell/license'), license('is-buffer/LICENSE'), license('dictionary-en-gb/license'),
    'VADER. Adapted to load its lexicon separately. MiniLM L6 v2 from sentence-transformers, GGUF by Second State. Both under Apache 2.0.',
    license('vader-sentiment/NOTICE'), license('vader-sentiment/LICENSE'),
  ];
  writeFileSync(join(target, 'licenses.txt'), notices.join('\n\n'));
  copyFileSync(join(wllama, 'esm/index.min.js'), join(target, 'wllama.js'));
  copyFileSync(join(wllama, 'esm/wasm/wllama.wasm'), join(target, 'wllama.wasm'));
  copyFileSync(join(modules, '@wllama/wllama-compat/wasm/wllama.wasm'), join(target, 'compat.wasm'));
  // Store only data in the removable packs. Executable logic stays on our origin.
  function data(pack, value) {
    const bytes = JSON.stringify(value);
    if (Buffer.byteLength(bytes) !== pack.bytes || createHash('sha256').update(bytes).digest('hex') !== pack.sha256)
      throw Error('Update the verified Hive Local manifest for ' + pack.id);
    writeFileSync(join(target, pack.url.split('/').pop()), bytes);
  }
  data(packs.spelling, { aff: license('dictionary-en-gb/index.aff'), dic: license('dictionary-en-gb/index.dic') });
  data(packs.tone, lexicon);
  const bundle = (file, contents) => buildSync({
    stdin: { contents, resolveDir: root }, outfile: join(target, file),
    format: 'esm', bundle: true, platform: 'browser', minify: true,
  });
  bundle('hash.js', "export { sha256 } from '@noble/hashes/sha2.js';");
  bundle('spelling.js', "export { default } from 'nspell';");
  const vader = license('vader-sentiment/src/vaderSentiment.js').replace(
    "const LEXICON = require('./vader_lexicon.js').lexicon;",
    'let LEXICON; export function init(data) { LEXICON = data; return text => SentimentIntensityAnalyzer.polarity_scores(text).compound; }'
  );
  if (!vader.includes('export function init(')) throw Error('Review VADER data loader.');
  bundle('tone.js', vader);
}
