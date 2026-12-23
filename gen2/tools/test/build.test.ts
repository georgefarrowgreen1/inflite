// What a build puts beside the app's own scripts, and what every device is told to keep.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { mkdtempSync, readFileSync, rmSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path';
import { run } from '../build.mjs';

test('the worker that reads training files is a file of its own, and it’s kept for when there’s no connection', { timeout: 60_000 }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'built-')), out = join(dir, 'public'); try {
    const { files } = await run({ out, quick: true, say: () => {} }) as { files: string[] }, work = files.filter((f) => f.includes('fit-work')); assert.equal(work.length, 1); assert.match(work[0]!, /^\/assets\/fit-work-[A-Z2-7]{8}\.js$/, 'as public/sw.js knows a file that never changes');
    assert.match(readFileSync(join(out, work[0]!), 'utf8'), /cannot/); assert.ok(readFileSync(join(out, 'sw.js'), 'utf8').includes(JSON.stringify(work[0]))); assert.ok(!readFileSync(join(out, 'index.html'), 'utf8').includes('fit-work'), 'and isn’t in the first visit'); assert.deepEqual(files.filter((f) => f.startsWith('/assets/astra/')), [], 'nor is Astra on every device');
    const page = readFileSync(join(out, 'index.html'), 'utf8'), mark = /includes\('(<meta name="inflite"[^']+)'\)/.exec(readFileSync(join(out, 'sw.js'), 'utf8'))![1]!; assert.equal(page.split(mark).length, 2, 'the page says it’s this InFlite’s, in the words its worker looks for'); assert.ok(page.includes('</html>'));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
