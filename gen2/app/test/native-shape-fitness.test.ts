// Every sheet of Fitness's and Astra's own says which of the app's shapes it has (../src/parts/sheet-is.tsx), so that none changes its look as its rows come in, and none that only waits is drawn as the older ones were. One that only asks has a button that leaves things be, as the app gives it no cross.
import assert from 'node:assert/strict'; import { test } from 'node:test'; import { readFileSync, readdirSync } from 'node:fs';
import { SHAPES } from '../src/native/parts-deep.ts';
const src = new URL('../src/', import.meta.url), under = (dir: string) => readdirSync(new URL(dir, src), { recursive: true }).map(String).filter((f) => f.endsWith('.tsx')).map((f) => dir + f);
/** Made over the whole screen, or another family's: their makers say. */
const OTHERS = /title="(?:Share a picture|Weather along it)"|Comments on|<Sheet of="" title=\{v\.name\}|kind="event"/;
/** Short enough to be the iPhone's own question, which is given a Cancel where every button does something (ios/Native/Sums/AskedSums.swift). */
const SHORT = /title="Throw it away\?"/;
/** The older Fitness's are never shown in the app. */
const FILES = [...under('screens/fitness/').filter((f) => !f.includes('/older/')), ...under('parts/fit/'), ...under('parts/ride/'), 'native/record.tsx', 'native/planner.tsx', 'native/workouts.tsx', 'screens/astra/make.tsx', 'screens/astra/events.tsx', 'screens/astra/event.tsx'];
/** Each one's own tag, and the next thing in it. */
function sheets(s: string) { const out: { tag: string; then: string }[] = []; for (let k = s.indexOf('<Sheet '); k >= 0; k = s.indexOf('<Sheet ', k + 1)) { let deep = 0, j = k; for (let q = false; s[j] !== '>' || deep || q; j++) { if (s[j] === '"' && !deep) q = !q; else if (s[j] === '{') deep++; else if (s[j] === '}') deep--; } out.push({ tag: s.slice(k, j + 1), then: s.slice(j + 1, j + 24) }); } return out; }
test('each says its shape', () => {
  let n = 0; for (const f of FILES) for (const { tag, then } of sheets(readFileSync(new URL(f, src), 'utf8'))) { if (OTHERS.test(tag)) continue; n++; const a = /^<SheetIs a="(\w)" \/>/.exec(then)?.[1]; assert.ok(a && (SHAPES as readonly string[]).includes(a), `${f}: ${tag.slice(0, 80)}`); if (a === 'q' && !SHORT.test(tag)) assert.match(tag, /footer=\{<>.*<Button (?:disabled=\{[^}]*\} )?onClick=\{(?:onClose|shut|\(\) => ask\(false\))\}/, `${f}: ${tag.slice(0, 80)}`); }
  assert.ok(n > 50, String(n));
});
