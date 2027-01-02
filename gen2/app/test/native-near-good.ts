// What has to be so of the parts a day's weather, a warning and the like are made of (../src/native/parts-near.ts), whoever makes one. ios/Native/Sums/NearBits.swift is held to the same (`sound`). And where the made-up ones are kept.
import assert from 'node:assert/strict'; import { readFileSync, writeFileSync } from 'node:fs';
import { MOST, type Paper } from '../src/native/paper.ts'; import type { NearParts } from '../src/native/parts-near.ts'; import { isPaper } from './native-good.ts'; import { isDeep } from './native-deep-good.ts';
const one = (n: number | null | undefined, what: string) => { if (n !== null && n !== undefined) assert.ok(Number.isFinite(n) && n >= 0 && n <= 1, `${what}: ${n}`); }, said = (t: string | undefined, what: string) => assert.ok(t?.trim() && !/undefined|NaN|\[object|Invalid/.test(t), `${what}: “${t}”`);
export const isNear = (x: { k: string }): x is NearParts => /^near[A-Z]/.test(x.k);
export function goodNear(p: Paper): Paper {
  isPaper(p); isDeep(p); const text = JSON.stringify(p); assert.ok(text.length < MOST / 2, `${p.at}: ${text.length}`); assert.doesNotMatch(text, /undefined|\bNaN\b|\[object|Invalid Date|lime/);
  for (const x of (p.parts as { k: string; id: string }[]).filter(isNear)) switch (x.k) {
    case 'nearDay': said(x.high, x.id); said(x.low, x.id); said(x.title, x.id); said(x.turn.label, x.id); let was = -1; for (const s of x.stops) { assert.ok(s.at > was && s.at <= 24, `${s.time} is out of order`); was = s.at; one(s.t, s.time); one(s.r, s.time); one(s.w, s.time); one(s.warm, s.time); for (const w of Object.values(s.says)) said(w, s.time); }
      assert.ok(x.stops.length ? x.stops[x.rest] : x.wait || x.none, 'no hours, and nothing says why'); for (const f of x.facts) { said(f.label, f.id); said(f.value, f.id); } if (x.sun) assert.ok(x.sun.up < x.sun.down && x.sun.up >= 0 && x.sun.down <= 24); break;
    case 'nearWarn': said(x.tag, x.id); said(x.day, x.id); said(x.when, x.id); one(x.bar.from, 'from'); one(x.bar.to, 'to'); assert.ok(x.bar.from < x.bar.to, `${x.bar.from} to ${x.bar.to}`); for (const t of x.bar.ticks) { one(t.at, t.label); said(t.label, 'tick'); } for (const s of x.bar.stops) { one(s.at, s.says); said(s.says, 'stop'); } assert.ok(!x.bar.stops.length || x.bar.stops[x.bar.rest]);
      assert.ok(x.title || x.text.length || x.by, 'it says nothing'); for (const a of x.map?.areas ?? []) assert.ok(a.ring.length >= 8 && a.ring.length % 2 === 0); break;
    case 'nearYes': { assert.ok(x.items.length, x.id); assert.equal(new Set(x.items.map((i) => i.id)).size, x.items.length); const span = (t: [number, number] | undefined, what: string) => { if (t) { one(t[0], what); one(t[1], what); assert.ok(t[0] < t[1], `${what}: ${t}`); } };
      for (const i of x.items) { said(i.title, i.id); assert.ok(i.lines.length, `nothing’s said of ${i.id}`); for (const l of i.lines) said(l, i.id); span(i.was, i.id); span(i.will, i.id); } if (x.day) { said(x.day.title, x.id); said(x.day.says, x.id); for (const t of x.day.ticks) { one(t.at, t.label); said(t.label, 'tick'); } for (const b of x.day.blocks) { said(b.title, b.id); said(b.time, b.id); span([b.from, b.to], b.id); } assert.equal(new Set(x.day.blocks.map((b) => b.id)).size, x.day.blocks.length); } break; }
  }
  return p;
}
/** The app's own example of it. With WRITE=1 it's written. */
export function kept(name: string, p: Paper): void { goodNear(p); const text = `${JSON.stringify(p, null, 1)}\n`, file = new URL(`../../ios/Fixtures/papers/paper-${name}.json`, import.meta.url); if (process.env.WRITE) writeFileSync(file, text); assert.equal(readFileSync(file, 'utf8'), text, name); }
