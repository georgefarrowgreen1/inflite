// A test that `npm test` doesn't find passes for ever.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { globSync, readFileSync } from 'node:fs'; import { matchesGlob } from 'node:path';
const root = new URL('../../', import.meta.url), script = (JSON.parse(readFileSync(new URL('package.json', root), 'utf8')) as { scripts: Record<string, string> }).scripts, said = [...`${script.test} ${script['test:e2e']}`.matchAll(/"([^"]+)"/g)].map((m) => m[1]!), run = (f: string) => said.some((g) => matchesGlob(f, g));

test('every test here is one `npm test` or `test:e2e` runs, and so will be the first generation’s own, when they come', () => {
  const all = globSync('{packages,services,connectors,tools,app,tests}/**/*.test.{ts,mjs}', { cwd: root, exclude: (f) => String(f).endsWith('node_modules') }); assert.ok(all.length > 50); assert.deepEqual(all.filter((f) => !run(f)), []);
  for (const f of ['packages/fit/test/rhythm2.test.mjs', 'packages/astra/test/rules/finish.test.mjs']) assert.ok(run(f), f);
});
