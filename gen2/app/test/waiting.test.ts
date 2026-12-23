// The tests in a real browser wait for what they say they do: waitForFunction takes a promise for a yes, whatever it comes to.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync, readdirSync } from 'node:fs'; import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../..');
test('nothing waits on a promise with waitForFunction, which neither waits nor fails: tests/e2e/until.ts does', () => {
  const bad: string[] = []; for (const dir of ['tests', 'tools']) for (const f of readdirSync(join(root, dir), { recursive: true, encoding: 'utf8' })) {
    if (!/\.(ts|mjs)$/.test(f)) continue; const text = readFileSync(join(root, dir, f), 'utf8');
    for (let i = text.indexOf('waitForFunction('); i >= 0; i = text.indexOf('waitForFunction(', i + 1)) {
      let deep = 0, end = i + 15; do { deep += text[end] === '(' ? 1 : text[end] === ')' ? -1 : 0; end++; } while (deep && end < text.length);
      const asked = text.slice(i, end); if (/^waitForFunction\(\s*async\b|\.then\(/.test(asked)) bad.push(`${dir}/${f}:${text.slice(0, i).split('\n').length}`);
    }
  }
  assert.deepEqual(bad, []);
});
