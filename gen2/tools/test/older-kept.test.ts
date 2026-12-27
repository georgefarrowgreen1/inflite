// The older InFlite is what everybody's things are copied from, and after inflite.ai is this InFlite's it may be the only other copy. Nothing here takes
// anything away there but what a person does themselves in InFlite: their photo, a friend, a draft and what's in the older Mail's bin. A new one has to be put here on purpose.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync, readdirSync } from 'node:fs'; import { join } from 'node:path';
import { connectors } from '../../connectors/index.ts';
const root = join(import.meta.dirname, '../..'), files = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? files(join(d, e.name)) : /\.ts$/.test(e.name) ? [join(d, e.name)] : []);
const lines = ['web', 'identity', 'core', 'mail', 'chat', 'live', 'doors'].flatMap((s) => files(join(root, `services/${s}/src`)).flatMap((f) => readFileSync(f, 'utf8').split('\n').map((text) => ({ at: f.slice(root.length + 1), text })))), where = (is: RegExp) => [...new Set(lines.filter((l) => is.test(l.text)).map((l) => l.at))].sort();
test('what’s deleted in the older InFlite is only ever what somebody deletes themselves', () => {
  assert.deepEqual(where(/['"`]DELETE['"`]/), ['services/chat/src/move/old.ts', 'services/core/src/carry/photo.ts', 'services/live/src/oauth.ts', 'services/mail/src/gen1box.ts']);
  // (live's is a goodbye to a service that's been disconnected: one of the connectors' own addresses, and none of those is InFlite's)
  assert.deepEqual(lines.filter((l) => l.at === 'services/live/src/oauth.ts' && /['"`]DELETE['"`]/.test(l.text)).map((l) => /reach\(d, s\.revoke, /.test(l.text)), [true]);
  const byes = connectors.flatMap((c) => c.signIn.how === 'oauth' && c.signIn.letsGo === 'delete' ? [c.signIn.revoke!] : []); assert.deepEqual(byes, ['https://api.wahooligan.com/v1/permissions']);
  assert.deepEqual(where(/\/api\/messages\/batch/), ['services/mail/src/gen1box.ts']); assert.deepEqual(where(/gen1\/remove|gen2\/remove|endThere\(/).filter((f) => !f.startsWith('services/identity/')), []);
});
test('nothing here is given the older one’s databases or files, which would be a way round that', () => {
  for (const s of ['web', 'identity', 'core', 'chat', 'live', 'doors']) assert.doesNotMatch(readFileSync(join(root, `services/${s}/wrangler.jsonc`), 'utf8').replace(/^\s*\/\/.*$/gm, ''), /bio-db|bio-media|BIO_KV|inflite-email-db/, s);
});
