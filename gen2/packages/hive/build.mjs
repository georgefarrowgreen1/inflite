// Makes what's built of Ask's engine, for tools/build.mjs: the library that runs a model, the word lists and what reads them, a hash, and their licences.
//   No model is here: each is fetched when somebody asks for it, and local-model.js says how large it is and what its bytes come to.
import { buildSync } from 'esbuild'; import { createHash } from 'node:crypto'; import { createRequire } from 'node:module';
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'; import { join } from 'node:path';
import { lexicon } from 'vader-sentiment/src/vader_lexicon.js';
import { packs, runtime } from './roof/local-model.js';

const here = import.meta.dirname;
/** Where a package is, found as Node finds it from here (or from another package), so that it's ours whatever is beside this repository's folder. */
function folder(name, from = here) { const at = createRequire(join(from, 'x.js')).resolve.paths(name).map((p) => join(p, name)).find((p) => existsSync(join(p, 'package.json'))); if (!at) throw new Error(`${name} isn’t installed: npm ci.`); return at; }

/** Puts it all in `out`, at the address everything here asks for it by (`runtime`). */
export function buildLocalRuntime(out) {
  const to = join(out, runtime), wllama = folder('@wllama/wllama'), compat = folder('@wllama/wllama-compat'), nspell = folder('nspell'), english = folder('dictionary-en-gb'), vader = folder('vader-sentiment');
  const read = (...at) => readFileSync(join(...at), 'utf8'), put = (file, text) => writeFileSync(join(to, file), text); mkdirSync(to, { recursive: true });
  put('licenses.txt', [read(wllama, 'LICENCE'), read(here, 'assets/llama.cpp-LICENSE.txt'), read(folder('@noble/hashes'), 'LICENSE'), read(nspell, 'license'), read(folder('is-buffer', nspell), 'LICENSE'), read(english, 'license'),
    'VADER. Adapted to load its lexicon separately. MiniLM L6 v2 from sentence-transformers, GGUF by Second State. Both under Apache 2.0.', read(vader, 'NOTICE'), read(vader, 'LICENSE')].join('\n\n'));
  copyFileSync(join(here, 'assets/lfm-license.txt'), join(to, 'lfm-license.txt'));
  for (const [from, file] of [[join(wllama, 'esm/index.min.js'), 'wllama.js'], [join(wllama, 'esm/wasm/wllama.wasm'), 'wllama.wasm'], [join(compat, 'wasm/wllama.wasm'), 'compat.wasm']]) copyFileSync(from, join(to, file));
  // (what's kept on a device is only ever data, checked against its size and hash there. If a package gives other bytes, nothing that's kept would match)
  const pack = (p, value) => { const text = JSON.stringify(value); if (Buffer.byteLength(text) !== p.bytes || createHash('sha256').update(text).digest('hex') !== p.sha256) throw new Error(`What ${p.id} is made from has changed, and isn’t what roof/local-model.js says it is.`); put(p.url.split('/').pop(), text); };
  pack(packs.spelling, { aff: read(english, 'index.aff'), dic: read(english, 'index.dic') }); pack(packs.tone, lexicon);
  const bundle = (file, contents) => buildSync({ stdin: { contents, resolveDir: here }, outfile: join(to, file), format: 'esm', bundle: true, platform: 'browser', minify: true });
  bundle('hash.js', "export { sha256 } from '@noble/hashes/sha2.js';"); bundle('spelling.js', "export { default } from 'nspell';");
  // (its word list comes from the pack, not with its code)
  const tone = read(vader, 'src/vaderSentiment.js').replace("const LEXICON = require('./vader_lexicon.js').lexicon;", 'let LEXICON; export function init(data) { LEXICON = data; return text => SentimentIntensityAnalyzer.polarity_scores(text).compound; }');
  if (!tone.includes('export function init(')) throw new Error('vader-sentiment no longer takes its word list where packages/hive/build.mjs expects.'); bundle('tone.js', tone);
}
