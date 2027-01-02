// A figure that rolls is drawn only inside its own edges, and SwiftUI's `.tracking` takes its closeness off the last one's side as well: a large 5 was cut
// (Kit/CloseText.swift). One set closer by a point or more goes through `Text.close`, which leaves the last one all of its room.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { readdirSync, readFileSync } from 'node:fs'; import { resolve } from 'node:path';
const root = resolve(import.meta.dirname, '../../ios');

/** Lines of Swift where a `Text` that rolls is set close by SwiftUI's own way. */
function cut(swift: string): number[] {
  const lines = swift.split('\n'), found = new Set<number>();
  lines.forEach((line, i) => {
    if (!line.includes('.numericText')) return;
    // (from the Text it's said of, to the end of what's said of it)
    let from = i; while (from > 0 && !/\bText(\.close)?\(/.test(lines[from]!)) from--;
    let to = i; while (to + 1 < lines.length && /^\s*(\.|\/\/)/.test(lines[to + 1]!)) to++;
    for (let n = from; n <= to; n++) { const by = /\.(?:tracking|kerning)\(([^)]*)/.exec(lines[n]!)?.[1]; if (by === undefined) continue; const all = [...by.matchAll(/-(\d+(?:\.\d+)?|[a-z]\w*)/g)].map((m) => m[1]!); if (all.some((x) => !/^\d/.test(x) || Number(x) >= 1)) found.add(n + 1); }
  });
  return [...found];
}

test('no large figure that rolls is cut at its side', () => {
  const files = readdirSync(root, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.swift')); assert.ok(files.length > 300, `${files.length} files`);
  const all = files.flatMap((f) => cut(readFileSync(resolve(root, f), 'utf8')).map((n) => `${f}:${n}`)); assert.deepEqual(all, [], 'use Text.close(value, by:)');
});
test('the check finds one', () => {
  assert.deepEqual(cut('Text(x)\n  .font(.a)\n  .tracking(-6 * CGFloat(scale))\n  .contentTransition(.numericText())'), [3]); assert.deepEqual(cut('Text(x)\n  .contentTransition(still ? .identity : .numericText())\n  // (why)\n  .tracking(-size * 0.03)'), [4]);
  assert.deepEqual(cut('Text(x).tracking(-2.5).contentTransition(.numericText())'), [1]); assert.deepEqual(cut('Text(x)\n  .tracking(low ? -0.6 : -1.8)\n  .contentTransition(.numericText())'), [2]);
  assert.deepEqual(cut('Text(x)\n  .tracking(-0.7)\n  .contentTransition(.numericText())\n\nText(y)\n  .tracking(-5)'), []); assert.deepEqual(cut('Text.close(x, by: -6)\n  .contentTransition(.numericText())'), []);
});
