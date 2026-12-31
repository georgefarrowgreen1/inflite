// How Astra eases off while the phone's warm or saving power (our own: `st.heat`, packages/astra/index.d.ts's `heat`). What the engine does without it is as it was: astra-adaptive8.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { createScene, displayBudget, framePacer, frameQuality, pixelBudget, warmPace, warmth } from '../../engine/alpine-scene.js'; import { files } from '../../engine/files.js';

const MIN = 60_000, SHAPES = { phone: [440, 956, 3], sideways: [956, 440, 3], tv: [1920, 1080, 1], big: [1920, 1080, 2], half: [960, 540, 2] };
/** What it was before there was any heat, word for word. */
function before(st, w, h, dpi, budget, economy = false) {
  const { min, sqrt } = Math, setting = st.quality || 'auto', pixels = w * h, level = setting === 'performance' ? 0 : setting === 'balanced' ? 1 : setting === 'ultra' || setting === 'cinematic' ? 3 : 2;
  const requested = [1080, 1440, 2160, 2880, 3384, 4320].includes(st.pixels) ? st.pixels : 0, target = requested ? requested * requested * 16 / 9 : setting === 'cinematic' ? 8294400 : [720000, 1120000, 1680000, 3686400][level] * (budget < 10 && setting === 'auto' ? .78 : 1);
  const base = min(dpi * (level === 3 && !requested ? 1.33 : 1), 2, sqrt((economy ? level === 0 ? 100000 : 141000 : target) / pixels)); return { setting, level, base, cap: !requested && !economy && w >= 880 && h > 520 && w > h && setting === 'auto' ? min(dpi, 1.7, sqrt(3686400 / pixels)) : base };
}
/** So many seconds of pictures that all come on time, or all `late` times as long, and how many pixels there are at the end. */
function ridden(shape, st, { secs = 60, q = frameQuality(), late = 1, each } = {}) {
  const [w, h, dpi] = SHAPES[shape], budget = 1000 / (st.heat > 2 ? 30 : 60); let of = 0;
  for (let t = 0; t < secs * 1000; t += budget * late) { const { base, cap } = pixelBudget(st, w, h, dpi, budget), size = base * q.sample(t ? budget * late : 0, budget, cap / base); of = w * h * size * size; each?.(of); } return of / 1e6;
}

test('with nothing said of any heat it’s the size it always was, whatever was chosen', () => {
  for (const [w, h, dpi] of Object.values(SHAPES)) for (const quality of [undefined, 'auto', 'performance', 'balanced', 'high', 'ultra', 'cinematic']) for (const pixels of [undefined, 1080, 2160, 4320]) for (const budget of [1000 / 120, 1000 / 60]) for (const economy of [false, true]) for (const heat of [undefined, 0])
    assert.deepEqual(pixelBudget({ quality, pixels, heat }, w, h, dpi, budget, economy), before({ quality, pixels }, w, h, dpi, budget, economy));
});
test('each step of heat holds the picture to its own size, on the TV and in the hand', () => {
  assert.ok(ridden('tv', {}) > 2); assert.ok(ridden('big', {}) > 3.4);
  for (const [heat, most] of [[1, 1.68], [2, 1.12], [3, .72]]) for (const shape of Object.keys(SHAPES)) { const of = ridden(shape, { heat }), all = Math.min(most, ridden(shape, {})); assert.ok(of <= all + 1e-6 && of > all * .93, `${shape} at ${heat}: ${of}`); }
  assert.equal(ridden('phone', { heat: 1 }), ridden('phone', {}), 'in the hand the first step takes nothing: it’s no larger than that already');
  assert.ok(ridden('big', { heat: 1, quality: 'cinematic' }) <= 1.68 + 1e-6); assert.equal(ridden('phone', { heat: 2, quality: 'performance' }), ridden('phone', { quality: 'performance' }), 'and less was asked for than it’d allow');
});
test('a size picked by hand gives way only when the phone’s nearly too hot', () => {
  for (const heat of [1, 2]) assert.equal(ridden('big', { heat, pixels: 1440 }), ridden('big', { pixels: 1440 })); assert.ok(ridden('big', { heat: 3, pixels: 1440 }) <= .72 + 1e-6);
  // (the smallest it goes to by itself is a part of the size that was picked, which can be more than the heat allows: it mustn't go back and forth between them)
  const q = frameQuality(); ridden('big', { heat: 3, pixels: 4320 }, { q, secs: 2 }); let most = 0; ridden('big', { heat: 3, pixels: 4320 }, { q, secs: 20, late: 3, each: (n) => { most = Math.max(most, n); } }); assert.ok(most <= .72e6 + 1, String(most));
});
test('cooler again, it grows by the engine’s own small steps, and isn’t suddenly larger', () => {
  const q = frameQuality(); assert.ok(ridden('big', { heat: 2 }, { q }) <= 1.12); let was = 0, most = 0, steps = 0; const now = ridden('big', {}, { q, each: (n) => { if (was && n > was) { steps++; most = Math.max(most, n / was); } was = n; } }); assert.ok(now > 3.4); assert.ok(steps > 8 && most < 1.15, `${steps} steps, ${most} at most`);
});
test('it eases off at once, and comes back a step at a time after a minute cooler', () => {
  const warm = warmth(); assert.equal(warm(0, null), 0); assert.equal(warm(1, undefined), 0); assert.equal(warm(2, { level: 1, low: false }), 1); assert.equal(warm(3, { level: 3, low: false }), 3);
  const cool = { level: 0, low: false }; assert.equal(warm(4 + 59_000, cool), 3, 'not yet'); assert.equal(warm(3 + MIN, cool), 2); assert.equal(warm(3 + MIN * 2 - 1, cool), 2); assert.equal(warm(3 + MIN * 2, cool), 1);
  assert.equal(warm(3 + MIN * 2 + 10, { level: 1, low: false }), 1); assert.equal(warm(3 + MIN * 3, cool), 1, 'it was as warm as that a minute ago, and not two'); assert.equal(warm(3 + MIN * 3 + 10, cool), 0); assert.equal(warm(3 + MIN * 9, null), 0);
});
test('saving power is the second step, and what makes no sense is none', () => {
  assert.equal(warmth()(0, { level: 0, low: true }), 2); assert.equal(warmth()(0, { level: 3, low: true }), 3); for (const level of [undefined, NaN, 'hot', -2]) assert.equal(warmth()(0, { level }), 0); assert.equal(warmth()(0, { level: 9 }), 3);
});
/** How many pictures a second there are, and the longest one's allowed, on a screen that asks so often. */
const paced = (hz, rate, level, pace = warmPace(rate)) => { let n = 0, budget = 0; for (let i = 0; i < hz * 4; i++) { const b = pace(i * 1000 / hz, level); if (b) { n++; budget = b; } } return [Math.round(n / 4), Math.round(budget * 10) / 10]; };
test('thirty a second at the last, or the fewer they chose; till then it’s as it was', () => {
  for (const hz of [60, 90, 120]) for (const rate of [0, 30, 60, 90]) { const pace = warmPace(rate), present = framePacer(rate), measure = displayBudget(rate); for (let i = 0; i < hz * 3; i++) { const now = i * 1000 / hz, b = measure(now); assert.equal(pace(now, i % 7 ? 0 : 1), present(now) ? b : 0); } }
  assert.deepEqual(paced(60, 0, 3), [30, 33.3]); assert.deepEqual(paced(120, 60, 3), [30, 33.3]); assert.deepEqual(paced(60, 24, 3), [24, 41.7]); assert.deepEqual(paced(60, 0, 2), [60, 16.7]);
  const pace = warmPace(0); assert.equal(paced(60, 0, 3, pace)[0], 30); let n = 0; for (let i = 0; i < 60; i++) if (pace(5000 + i * 1000 / 60, 0)) n++; assert.equal(n, 60, 'and all of them again once it’s cooler');
});
test('a phone that halves how often the page may draw isn’t taken for one that can’t keep up', () => {
  assert.deepEqual(paced(30, 0, 2), [30, 33.3]); assert.deepEqual(paced(30, 0, 0), [30, 16.7], 'as it is without any heat'); const q = frameQuality(); for (let i = 0; i < 900; i++) q.sample(1000 / 30, 1000 / 30, .8); assert.equal(q.stress, 0); assert.equal(q.sample(1000 / 30, 1000 / 30, .8), .8);
});

/** A canvas and a worker that only write down what they're given. */
function pretend(t) {
  const sent = [], had = { Worker: globalThis.Worker, window: globalThis.window }; let worker;
  globalThis.Worker = class { constructor() { worker = this; } postMessage(m) { sent.push(m); } terminate() {} }; globalThis.window = { devicePixelRatio: 3 }; files.scene = '/scene.js';
  t.after(() => { Object.assign(globalThis, had); delete files.scene; }); return { sent, hears: (data) => worker.onmessage({ data }), canvas: { clientWidth: 956, clientHeight: 440, transferControlToOffscreen: () => ({}) } };
}
test('drawn in a worker, the heat goes with each picture and the size comes back once', (t) => {
  const o = pretend(t), scene = createScene(o.canvas, null, null, { renderer: 'webgpu' }); assert.equal(scene.render({ heat: 2 }, [], 'day', 0, 'hoods', 16, false), null); const [st, , , , , , , w, h, dpi] = o.sent.at(-1); assert.deepEqual([st.heat, w, h, dpi], [2, 956, 440, 3]);
  assert.equal(scene.takeSize(), null); o.hears({ labels: [], fps: 60, size: [2868, 1320, 1560, 718] }); assert.deepEqual(scene.takeSize(), [2868, 1320, 1560, 718]); assert.equal(scene.takeSize(), null); o.hears({ labels: [], fps: 60, size: null }); assert.equal(scene.takeSize(), null); scene.destroy();
});
test('every picture of the world goes by it: a ride’s, one that’s watched, and one that’s looked over first', () => {
  const engine = readFileSync(new URL('../../engine/alpine.js', import.meta.url), 'utf8'), drawn = [...engine.matchAll(/\bcreateScene\(/g)].length; assert.equal(drawn, 3); assert.equal([...engine.matchAll(/\b(st|focus|target)\.heat=/g)].length, drawn);
  const scene = readFileSync(new URL('../../engine/alpine-scene.js', import.meta.url), 'utf8'); assert.match(scene, /pixelBudget\(st,w,h,dpi,budget,economy\)/); assert.match(scene, /size:scene\.takeSize\(\)/);
});
