import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { sealShellWorker } from './shell-integrity.mjs';
import { settingsDocuments } from './settings-documents.mjs';
import { compileEntries } from './entry-assets.mjs';

const source = fileURLToPath(new URL('../today/public/', import.meta.url));

// Other repos measure the shell with their own transformer. Only a full
// release also bundles the separately loaded Hive Local runtime.
export function buildShellAssets(destination, transform, buildExtraAssets) {
  const stage = mkdtempSync(join(dirname(destination), '.assets-stage-'));
  const next = join(stage, 'next');
  const previous = join(stage, 'previous');
  try {
    cpSync(source, next, { recursive: true });
    writeFileSync(join(next, "settings-documents.js"), settingsDocuments(pathToFileURL(join(next, "index.html"))));
    const roof = join(next, 'roof');
    const modules = readdirSync(roof, { withFileTypes: true })
      .filter(entry => entry.isFile() && entry.name.endsWith('.js'))
      .map(entry => join(roof, entry.name));
    modules.push(join(next,'settings-index.js'),join(next,'settings-panel.js'),join(next,'settings-service.js'),join(next, 'ride-departures.js'), join(next, 'pdf', 'preview.js'));
    for (const path of modules) {
      const { code } = transform(readFileSync(path, 'utf8'), {
        sourcefile: basename(path), format: 'esm', target: 'esnext', charset: 'utf8',
        legalComments: 'none', minify: true,
      });
      writeFileSync(path, code);
    }
    compileEntries(next, transform, 'esm');
    buildExtraAssets?.(next);
    const worker = pathToFileURL(join(next, 'sw.js'));
    writeFileSync(worker, sealShellWorker(readFileSync(worker, 'utf8'), worker));
    if (existsSync(destination)) renameSync(destination, previous);
    try {
      renameSync(next, destination);
    } catch (error) {
      if (existsSync(previous)) renameSync(previous, destination);
      throw error;
    }
  } finally {
    rmSync(stage, { recursive: true, force: true });
  }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const { transformSync } = await import('esbuild');
  const { buildLocalRuntime } = await import('./hive-local-assets.mjs');
  buildShellAssets(fileURLToPath(new URL('../today/.assets', import.meta.url)), transformSync, buildLocalRuntime);
}
