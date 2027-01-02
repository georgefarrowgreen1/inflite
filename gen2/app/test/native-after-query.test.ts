// What comes after the ? in an address never has an app from 14 on given the web's own page for it, whichever page it's of (app/src/native/here.ts, `asksMore`): one that says what the web does with a word asks that only for an app from before.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync, readdirSync } from 'node:fs';
import { newAt } from '../src/parts/home.ts';

const DIR = new URL('../src/native/', import.meta.url), read = (f: string) => readFileSync(new URL(f, DIR), 'utf8');
// (Mail's has its own way round: with the rebuilt pages it's the list that answers)
const OWN = ['here.ts', 'mail.tsx'];
test('a page that leaves a word after the ? to the web leaves it only for an app from before the rebuilt pages', () => {
  let seen = 0; for (const f of readdirSync(DIR).filter((x) => /\.tsx?$/.test(x) && !OWN.includes(x))) for (const m of read(f).matchAll(/(.{0,16})asksMore\((?:p\.)?query, \[/g)) { seen++; assert.match(m[1]!, /(?:!deep14\(\) && |!deep && |deep14\(\) \|\| !|!isNew && \()$/, `${f}: ${m[0]}`); }
  assert.ok(seen > 12, `${seen} of them`);
});
test('a day asked for after the ? on Today, and what the older Fitness had there, are gone to as on the web', () => {
  assert.match(read('today.tsx'), /deep14\(\) && p\.shows \? p\.query\.day[^\n]*to=\{`\/day\/\$\{day\}`\}/); assert.match(read('fitness.tsx'), /deep14\(\) && is === 'here' && p\.shows \? newAt\(\{\}, p\.query\)/);
  assert.equal(newAt({}, { from: '2026-12-21' }), '/fitness/plan?from=2026-12-21'); assert.equal(newAt({}, { show: 'routes' }), '/fitness/routes'); assert.equal(newAt({}, { other: 'x' }), null);
});
