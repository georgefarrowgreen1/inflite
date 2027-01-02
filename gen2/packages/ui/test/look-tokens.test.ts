// The colours, worked out from tokens.css as it is: what's white on them, what they stand on, and that harder always stands out more.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs'; import { resolve } from 'node:path';

const css = readFileSync(resolve(import.meta.dirname, '../src/tokens.css'), 'utf8').replace(/\/\*.*?\*\//gs, ''), THEMES = ['light', 'dark'] as const, hex = /#[\da-f]{6}\b/gi;
/** A token's colour in each theme. One that's the same in both is written once. */
const token = (name: string) => { const said = css.match(new RegExp(`--${name}:([^;]+);`))?.[1] ?? '', [light, dark = light] = said.match(hex) ?? []; assert.ok(light && dark, `--${name} isn’t a colour: ${said}`); return { light, dark }; };
const parts = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255).map((v) => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4) as [number, number, number];
const light = (c: string) => { const [r, g, b] = parts(c); return .2126 * r + .7152 * g + .0722 * b; }, contrast = (a: string, b: string) => { const [x, y] = [light(a), light(b)].sort((p, q) => q - p) as [number, number]; return (x + .05) / (y + .05); };
/** How light it looks, 0 to 1 (OKLab): equal steps of it look equal, which contrast's don't. */
const seen = (c: string) => { const [r, g, b] = parts(c), l = Math.cbrt(.4122214708 * r + .5363325363 * g + .0514459929 * b), m = Math.cbrt(.2119034982 * r + .6806995451 * g + .1073969566 * b), s = Math.cbrt(.0883024619 * r + .2817188376 * g + .6299787005 * b); return .2104542553 * l + .793617785 * m - .0040720468 * s; };

test('everyone’s colour can be read on, and stands out from a card, in both themes', () => {
  const hues = [...new Set([...css.matchAll(/--(hue-[a-z]+):/g)].map((m) => m[1]!))], on = token('surface'); assert.equal(hues.length, 8);
  for (const h of hues) for (const t of THEMES) { const c = token(h)[t]; assert.ok(contrast(c, '#ffffff') >= 4.5, `white on --${h}, ${t}: ${contrast(c, '#ffffff').toFixed(2)}`); assert.ok(contrast(c, on[t]) >= 3, `--${h} on a card, ${t}: ${contrast(c, on[t]).toFixed(2)}`); }
});
test('how hard is seven even steps, each standing out more than the one before, in both themes', () => {
  const on = token('surface'); for (const t of THEMES) {
    const all = [1, 2, 3, 4, 5, 6, 7].map((n) => token(`effort-${n}`)[t]), against = all.map((c) => contrast(c, on[t])), steps = all.map(seen), gaps = steps.slice(1).map((x, i) => Math.abs(x - steps[i]!));
    assert.deepEqual([...against].sort((a, b) => a - b), against, `${t}: in order`); assert.ok(against[0]! >= 2, `${t}: the easiest can still be seen, ${against[0]!.toFixed(2)}`); assert.ok(Math.max(...gaps) - Math.min(...gaps) < .012, `${t}: ${gaps.map((g) => g.toFixed(3)).join(', ')}`);
  }
});
test('words can be read on everything they stand on, in both themes', () => {
  for (const [ink, grounds] of [['ink', ['ground', 'surface', 'sunk', 'quiet', 'btn', 'chip', 'lime-tint', 'warn-tint']], ['mut', ['ground', 'surface', 'sunk', 'quiet', 'chip', 'lime-tint']], ['link', ['ground', 'surface']], ['bad', ['surface', 'ground', 'bad-tint']], ['late', ['surface']], ['good', ['surface', 'ground']], ['warn', ['surface', 'ground']], ['ground', ['ink']]] as const)
    for (const g of grounds) for (const t of THEMES) { const n = contrast(token(ink)[t], token(g)[t]); assert.ok(n >= 4.5, `--${ink} on --${g}, ${t}: ${n.toFixed(2)}`); }
});
test('every light of the lake has its sky’s colour for round the page, on a phone', () => {
  const lake = readFileSync(resolve(import.meta.dirname, '../src/more/lakeside.css'), 'utf8'), lights = [...css.matchAll(/--sky-([a-z]+):/g)].map((m) => m[1]!); assert.equal(lights.length, 8);
  for (const l of lights) assert.ok(lake.includes(`[data-light="${l}"] { --sky: var(--sky-${l}); }`), l);
});
test('the six colours of what money went on can be told apart by everybody, and are the iPhone app’s', () => {
  // OKLab, a hundred to one
  const lab = (v: number[]) => { const [r, g, b] = v as [number, number, number], l = Math.cbrt(.4122214708 * r + .5363325363 * g + .0514459929 * b), m = Math.cbrt(.2119034982 * r + .6806995451 * g + .1073969566 * b), s = Math.cbrt(.0883024619 * r + .2817188376 * g + .6299787005 * b); return [.2104542553 * l + .793617785 * m - .0040720468 * s, 1.9779984951 * l - 2.428592205 * m + .4505937099 * s, .0259040371 * l + .7827717662 * m - .808675766 * s]; };
  const apart = (a: number[], b: number[]) => 100 * Math.hypot(...lab(a).map((x, i) => x - lab(b)[i]!));
  const swift = readFileSync(resolve(import.meta.dirname, '../../../ios/Native/Sums/ShelfHue.swift'), 'utf8');
  for (const t of THEMES) {
    const six = [1, 2, 3, 4, 5, 6].map((n) => token(`sort-${n}`)[t]); assert.deepEqual([...swift.match(new RegExp(`static let ${t}: \\[UInt32\\] = \\[([^\\]]+)`))![1]!.matchAll(/0x([\da-f]{6})/g)].map((m) => `#${m[1]}`), six, `${t}: the app’s are the same`);
    for (const [i, a] of six.entries()) for (const b of six.slice(i + 1)) assert.ok(apart(parts(a), parts(b)) >= 15, `${t}: ${a} and ${b} are ${apart(parts(a), parts(b)).toFixed(1)} apart`);
    for (const a of six) assert.ok(contrast(a, token('surface')[t]) >= 2, `${t}: ${a} on a card, ${contrast(a, token('surface')[t]).toFixed(2)}`);
  }
});
