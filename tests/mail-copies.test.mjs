// Mail's copies of what it shares (InFlite's menu, email/public/shared/menu.js, from the georgefarrowgreen repo's
// .tools/inflite/menu.js; the orbs behind it, email/public/wallpaper/, from today/public/roof/): each written by the
// tool named in its first line, which ends with the fingerprint of everything after it. A copy changed here by hand
// fails this (make the change at its source, then run that tool), as the tool itself won't write over one.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';

const PUB = new URL('../email/public/', import.meta.url);
const read = (f) => readFileSync(new URL(f, PUB), 'utf8');
const sum = (body) => createHash('sha256').update(body).digest('hex');
function copied(f) {
  const text = read(f), nl = text.indexOf('\n'), head = text.slice(0, nl);
  const m = / sha256:([0-9a-f]{64})$/.exec(head);
  assert.ok(m, `${f}: its first line says where it's from, and its fingerprint`);
  assert.equal(sum(text.slice(nl + 1)), m[1], `${f} was changed by hand: change it where its first line says, then run that tool`);
  return { head, body: text.slice(nl + 1) };
}

test('Mail’s copy of InFlite’s menu is as it was copied, and Mail imports it rather than keeping its own', () => {
  const { head, body } = copied('shared/menu.js');
  assert.match(head, /from \.tools\/inflite\/menu\.js \(the georgefarrowgreen repo\) by node \.tools\/iflmenu\.mjs/);
  assert.match(body, /\nexport \{ IFL \};\n$/);
  const app = read('app.js');
  assert.match(app, /^import \{ IFL \} from "\.\/shared\/menu\.js";$/m);
  assert.doesNotMatch(app, /IFL-MENU-(?:JS-)?(?:START|END)/);
});

test('Mail’s orbs are as they were copied from Today’s, each the same as Today’s own', () => {
  const files = readdirSync(new URL('wallpaper/', PUB)).filter((f) => f.endsWith('.js')).sort();
  assert.deepEqual(files, ['bubble-colours.js', 'bubble-motion.js', 'bubble-surface.js', 'bubbles.js', 'wallpaper.js']);
  for (const f of files) {
    const { head, body } = copied(`wallpaper/${f}`);
    assert.match(head, new RegExp(`today/public/roof/${f.replace('.', '\\.')}\\) by \\.tools/wallpaper\\.mjs`));
    // (wallpaper.js's copy has its one change for a page with no workspace: the rest, Today's own)
    if (f !== 'wallpaper.js') assert.equal(body, readFileSync(new URL(`../today/public/roof/${f}`, import.meta.url), 'utf8'), `wallpaper/${f}`);
  }
});
