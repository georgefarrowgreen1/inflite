// Files that are chosen straight away, with no sheet before them: what's asked for is on the page while it's asked, and gone after, whatever came of it.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs'; import { join } from 'node:path';
import { askFiles } from '@inflite/ui/more/ask-files.ts';

interface Field { type?: string; multiple?: boolean; hidden?: boolean; dataset: Record<string, string>; files: File[] | null; pressed: number; oncancel?: () => void; onchange?: () => void; remove: () => void; click: () => void }
const on: Field[] = [];
Object.assign(globalThis, { document: {
  querySelector: (q: string) => { assert.equal(q, 'input[data-asks]'); return on.find((f) => 'asks' in f.dataset) ?? null; },
  createElement: (): Field => { const f: Field = { dataset: {}, files: null, pressed: 0, remove: () => { const i = on.indexOf(f); if (i >= 0) on.splice(i, 1); }, click: () => { assert.ok(on.includes(f), 'the app reads what’s wanted off the page'); f.pressed++; } }; return f; },
  body: { appendChild: (f: Field) => { on.push(f); } },
} });

test('files asked for at once: several, handed over together, and nothing’s left on the page', () => {
  const got: File[][] = []; askFiles((f) => got.push(f)); const [f] = on as [Field]; assert.deepEqual([f.type, f.multiple, f.hidden, f.pressed], ['file', true, true, 1]);
  f.files = [new File(['a'], 'Papers.pdf'), new File(['b'], 'Lamp.jpg')]; f.onchange!(); assert.deepEqual(got.map((x) => x.map((y) => y.name)), [['Papers.pdf', 'Lamp.jpg']]); assert.equal(on.length, 0);
});
test('thought better of, nothing’s called; and asked again, there’s only ever one', () => {
  let n = 0; askFiles(() => n++); on[0]!.oncancel!(); assert.equal(on.length, 0); askFiles(() => n++); askFiles(() => n++); assert.equal(on.length, 1); on[0]!.files = []; on[0]!.onchange!(); assert.equal(n, 0); assert.equal(on.length, 0);
});
test('Library’s tile asks at once only where the app can, and never for something pressed before the page was there', () => {
  const read = (f: string) => readFileSync(join(import.meta.dirname, '../src/native', f), 'utf8');
  assert.match(read('wires.tsx'), /if \(!hello\.peek\(\)\?\.can\.picks \|\| isLate\(\)\) return false; askFiles\(then, want\); return true;/); assert.match(read('library.tsx'), /if \(!chooseHere\(ask\)\) ask\(\[\]\);/);
});
