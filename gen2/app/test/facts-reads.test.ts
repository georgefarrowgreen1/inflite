// What Ask's facts are made from (app/src/screens/ask/next/): nothing but what Ask could read already, nothing that's sent or changed, and no way of its own out of the phone. Read from the code itself, and then seen as it's run.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync, readdirSync } from 'node:fs';
import { clockAt } from './how-clock.ts';
const { ASKED, life } = await import('./facts-off-asked.ts'), R = await import('./mind-rig.ts'), { FACTS } = await import('../src/screens/ask/next/facts-on.ts');
const NEXT = new URL('../src/screens/ask/next/', import.meta.url), FILES = ['facts-on', 'facts', 'sums', 'lines', 'lines-day', 'sort', 'finding', 'find-day', 'fits-day', 'choose', 'page', 'redone'], text = (f: string): string => readFileSync(new URL(`${f}.ts`, NEXT), 'utf8'), code = (f: string): string => text(f).replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
/** All that's read by name of InFlite itself, and the look-ups that are run as they are. */
const ROUTES = new Set(['likes.get']), LOOKS = new Set(['read_mail', 'move_thing']);
test('nothing’s called by name but what’s on this list', () => {
  for (const f of FILES) { const s = code(f); for (const m of s.matchAll(/\b(?:ask|call|answer|read|route)\(\s*(?:[\w.]+,\s*)?'([a-z]+\.[a-z]+)'/g)) assert.ok(ROUTES.has(m[1]!), `${f}: ${m[1]}`); for (const m of s.matchAll(/\.name === '(\w+_\w+)'/g)) if (!/^read_day$/.test(m[1]!)) assert.ok(LOOKS.has(m[1]!), `${f}: ${m[1]}`); assert.doesNotMatch(s, /\bfetch\(|XMLHttpRequest|sendBeacon|WebSocket|localStorage|sessionStorage|https?:\/\//, f); }
});
test('each file is here, its imports are Ask’s own, and what makes a page never writes', () => {
  const here = new Set(readdirSync(NEXT)); for (const f of FILES) { assert.ok(here.has(`${f}.ts`), f); const s = text(f); for (const m of s.matchAll(/from '([^']+)'/g)) assert.match(m[1]!, /^(?:\.|@inflite\/contract$)/, f); assert.doesNotMatch(code(f), /\bwrite\(|\.keep\(|items\.make|items\.change|mail\.send|willSend/, f); }
  assert.match(code('page'), /write: async \(\) => null/, 'a look-up that it runs has nobody to write with');
});
test('the facts, the sums and the lines are worked out by themselves, with nothing to read from', () => { for (const f of ['facts', 'sums', 'lines', 'lines-day', 'redone']) assert.doesNotMatch(code(f), /\bawait\b|\basync\b|import\(|Date\.now|Math\.random/, f); });
test('only Ask’s own mind and its trial know that it can be turned off', () => {
  const src = new URL('../src/', import.meta.url), walk = (d: URL): string[] => readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(new URL(`${e.name}/`, d)) : /\.tsx?$/.test(e.name) ? [new URL(e.name, d).pathname] : []), who = walk(src).filter((p) => /facts-on\.ts'/.test(readFileSync(p, 'utf8'))).map((p) => p.split('/src/')[1]!); for (const p of who) assert.match(p, /^screens\/ask\/(?:mind|next|trial)\//, p); assert.ok(who.length >= 3);
});
test('asked right through, nothing’s changed, sent or left before gold, and nothing sealed is opened', async () => {
  const READS = /^(?:day\.get|items\.(?:list|get)|people\.list|likes\.get|mail\.(?:access|list|thread)|spaces\.list|weather\.get|fitness\.\w+|minds?\.\w+|me\.\w+|chats?\.list|sync\.\w+)$/; FACTS.on = true; for (const q of ASKED.slice(0, 13)) { await life(); clockAt('2027-01-12', '09:00'); R.world.asked.length = 0; const m = await R.asks(q.say[0]!); assert.ok(m.built, q.say[0]); for (const n of R.world.asked) assert.match(n, READS, `${q.say[0]}: ${n}`); assert.equal(R.world.mails.length, 0); assert.equal(R.world.said.length, 0); }
});
