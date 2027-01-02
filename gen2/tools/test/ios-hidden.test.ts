// What's covered in the iPhone app isn't there to be read out either (ios/Native/Frame/OwnPages.swift). `.accessibilityHidden(false)` is an answer of its own: inside a page that's hidden it brings what it's on
// back for VoiceOver. So nothing says it with a yes or a no worked out on the spot: it's `.accessibilityHidden(true, isEnabled: …)`, which says nothing where it isn't so.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

const ios = join(import.meta.dirname, '../../ios');

test('nothing in the app says that it isn’t hidden', () => {
  const said: string[] = []; let seen = 0;
  for (const folder of ['App', 'Native']) for (const name of readdirSync(join(ios, folder), { recursive: true, encoding: 'utf8' })) {
    if (!name.endsWith('.swift')) continue;
    for (const [n, line] of readFileSync(join(ios, folder, name), 'utf8').split('\n').entries()) for (const [, how] of line.matchAll(/\.accessibilityHidden\(([^),]*)/g)) { seen++; if (how !== 'true') said.push(`${folder}/${name}:${n + 1}`); }
  }
  assert.ok(seen > 50, `${seen} were found`); assert.deepEqual(said, []);
});
