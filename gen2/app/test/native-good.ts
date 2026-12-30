// What has to be so of any page the app's given, whoever makes it (../src/native/paper.ts). And the made-up ones the app's own tests draw.
import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs'; import { join } from 'node:path';
import { MOST, type Paper } from '../src/native/paper.ts';
import { DONE_KINDS } from '../src/native/parts-done.ts'; import { KIT_KINDS } from '../src/native/parts-kit.ts'; import { PLAN_KINDS } from '../src/native/parts-plan.ts'; import { PLANNER_KINDS } from '../src/native/parts-planner.ts';

const KINDS = ['list', 'say', 'figures', 'line', 'bars', 'acts', 'choose', 'hours', 'days', 'tiles', 'cards', 'faces', 'field', 'map', 'talk', 'peaks', 'breathe', 'arc', 'month', 'hills', 'blocks', 'beat', 'dots', 'track', 'fold', 'head', 'sky', 'dials', 'lakes', 'ride', 'input', ...PLAN_KINDS, ...DONE_KINDS, ...KIT_KINDS, ...PLANNER_KINDS] as string[];
/** (`read`: it's read off the web's own page, which may have anything there is on it) */
export function isPaper(p: Paper, read = false): void {
  const ids = p.parts.map((x) => x.id), rows = p.parts.flatMap((x) => x.k === 'list' ? x.rows : []), text = JSON.stringify(p); assert.equal(new Set(ids).size, ids.length, `${p.at}: ${ids.join(' ')}`); const odd = p.parts.find((x) => !read && !KINDS.includes(x.k)); assert.equal(odd, undefined, `${p.at}: ${odd?.k}`);
  for (const x of p.parts) { const all = x.k === 'list' ? x.rows : x.k === 'tiles' || x.k === 'cards' || x.k === 'faces' ? x.items : []; assert.equal(new Set(all.map((r) => r.id)).size, all.length, `${p.at} ${x.id}`); if (x.k === 'list' || x.k === 'tiles' || x.k === 'cards' || x.k === 'faces') assert.ok(all.length, `${x.id} is empty`); if (x.k === 'tiles') for (const t of x.items) assert.ok(t.ring === undefined || t.ring >= 0 && t.ring <= 1); if (x.k === 'faces') assert.ok(x.items.length <= 12); if (x.k === 'sky') { assert.ok(x.days.some((d) => d.day === x.on)); for (const n of [...x.days.flatMap((d) => [d.from, d.to, d.cool, d.warm]), ...(x.hours ?? []).flatMap((h) => [h.t, h.warm, h.r, h.w])]) assert.ok(n >= 0 && n <= 1, `${n}`); }
    if (x.k === 'dials') { assert.equal(new Set(x.items.map((d) => d.id)).size, x.items.length); assert.ok(x.items.length && x.items.every((d) => d.title && d.says)); } if (x.k === 'choose') assert.ok(x.on === '' || x.items.some((i) => i.id === x.on), `${p.at} ${x.id}`); }
  assert.ok(rows.every((r) => r.title)); assert.ok((text.match(/"kind":"go"/g) ?? []).length <= 1); assert.ok(new TextEncoder().encode(text).length < MOST);
}
export const madeUp = (name: string): Paper => JSON.parse(readFileSync(join(import.meta.dirname, `../../ios/Fixtures/papers/paper-${name}.json`), 'utf8')) as Paper;
