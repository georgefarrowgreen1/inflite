// Hills whose height is a figure: a season of fitness, or a session's own efforts. Only sums. Given the same figures and the same room it's the same land
// every time, down to the last pine, so it stays still while something else on the screen changes. season.tsx draws it.

/** One height along it: `at` is how far across, 0 to 1. */
export interface Height { at: number; value: number }
export type Point = [x: number, y: number];
export interface LandOf { points: Height[]; /** what stands on the ground, and what's as high as it goes */ lo: number; hi: number; /** how wide and tall the picture is, and how far down it the highest and the lowest are */ wide: number; tall: number; top: number; foot: number; rough?: number; seed?: number; /** more than 1 makes the high ones stand out */ steep?: number }

const r = (n: number) => +n.toFixed(1);
/** Numbers from 0 to 1 that look like chance, and are the same each time. */
export function chance(seed: number): () => number { let a = seed * 2654435761 >>> 0; return () => { a = a + 0x6d2b79f5 >>> 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
/** Rises and falls, from about -2 to 2: big slow ones, with smaller ones on them. */
export function rises(seed: number): (x: number, times?: number) => number {
  const next = chance(seed), at = Array.from({ length: 512 }, () => next() * 2 - 1), one = (x: number) => { const i = Math.floor(x), t = x - i, s = t * t * (3 - 2 * t); return at[(i % 512 + 512) % 512]! * (1 - s) + at[((i + 1) % 512 + 512) % 512]! * s; };
  return (x, times = 4) => { let n = 0; for (let k = 0; k < times; k++) n += one(x * 2 ** k + k * 17.3) / 2 ** k; return n; };
}
/** A line through all of them that never goes above or below what's there. Before the first and after the last, it's level. */
export function through(points: Height[]): (at: number) => number {
  const p = [...points].sort((a, b) => a.at - b.at).filter((x, i, all) => !i || x.at > all[i - 1]!.at); if (p.length < 2) { const v = p[0]?.value ?? 0; return () => v; }
  const d = p.slice(1).map((b, i) => (b.value - p[i]!.value) / (b.at - p[i]!.at)), m = p.map((_, i) => { const a = d[i - 1], b = d[i]; return a === undefined ? b! : b === undefined ? a : a * b <= 0 ? 0 : 2 * a * b / (a + b); });
  return (at) => { if (at <= p[0]!.at) return p[0]!.value; if (at >= p.at(-1)!.at) return p.at(-1)!.value; let i = 0, j = p.length - 1; while (j - i > 1) { const k = i + j >> 1; if (p[k]!.at <= at) i = k; else j = k; }
    const a = p[i]!, b = p[i + 1]!, h = b.at - a.at, t = (at - a.at) / h; return (2 * t ** 3 - 3 * t * t + 1) * a.value + (t ** 3 - 2 * t * t + t) * h * m[i]! + (-2 * t ** 3 + 3 * t * t) * b.value + (t ** 3 - t * t) * h * m[i + 1]!; };
}
export const pathOf = (p: Point[], floor?: number) => `M${p.map(([x, y]) => `${r(x)} ${r(y)}`).join('L')}${floor === undefined ? '' : `V${r(floor)}H${r(p[0]![0])}Z`}`;

export interface Land { /** how high the ground is at a place, in the picture's own measure */ y: (x: number) => number; /** …and nowhere near it is it any higher than this */ over: (x: number, near?: number) => number; ridge: (from?: number, to?: number, step?: number) => Point[]; of: LandOf }
export function landOf(of: LandOf): Land {
  const { wide, top, foot, lo, hi, rough = 1, seed = 3, steep = 1.12 } = of, f = through(of.points), n = rises(seed);
  // (a small roughness, so that a straight line in the figures isn't one on the ground. It never moves a summit by more than a few points)
  const y = (x: number) => { const v = Math.max(0, (f(x / wide) - lo) / Math.max(1e-6, hi - lo)); return foot - (foot - top) * v ** steep + 2 * rough * n(x * .055); };
  const ridge = (from = 0, to = wide, step = 3) => { const p: Point[] = []; for (let x = from; x < to; x += step) p.push([x, y(x)]); p.push([to, y(to)]); return p; };
  return { y, ridge, of, over: (x, near = 6) => { let m = Infinity; for (let q = -near; q <= near; q += 2) m = Math.min(m, y(Math.max(0, Math.min(wide, x + q)))); return m; } };
}
/** The two ranges behind it, the further first. */
export const farOf = ({ of: { wide, tall, top, foot } }: Land): { d: string; from: number }[] => ([[.42, 34, .011], [.26, 26, .017]] as const).map(([lift, high, often], i) => { const base = foot - (foot - top) * lift, n = rises(40 + i), p: Point[] = []; for (let x = 0; x <= wide + 4; x += 4) p.push([x, base + high * .8 * n(x * often + i * 9, 5)]); return { d: pathOf(p, tall), from: r(base - 20) }; });
export interface Facet { d: string; lit: boolean; by: number }
/** Spurs that run down from the ridge. The light's from the left: one side of each has it, and the other hasn't. */
export function facetsOf(land: Land): Facet[] {
  const { wide, foot } = land.of, n = Math.round(Math.max(40, Math.min(66, wide / 16.5))), next = chance(11), between = (a: number, b: number) => a + (b - a) * next(), out: Facet[] = [];
  for (let k = 0; k <= n; k++) {
    const x0 = wide * k / n, y0 = land.y(x0), high = foot - y0; if (high < 14) continue; const long = high * between(.7, 1.05), lean = between(.12, .42) * long, w = wide / n * between(.9, 1.9), off = () => between(-1, 1) * w * .16;
    const down: Point[] = [[x0, y0], ...[.2, .42, .66, 1].map((t): Point => [x0 + lean * t + off(), y0 + long * t])], up = [.9, .6, .34, .12].map((t): Point => { const x = x0 + w * (.55 + .6 * t) + lean * t; return [x + off(), Math.max(y0 + long * t * .93, land.y(Math.min(wide, x)))]; });
    out.push({ d: `${pathOf([...down, ...up])}Z`, lit: false, by: r(between(10, 20)) / 100 });
    const left: Point[] = [[x0, y0], ...[.35, .7, 1].map((t): Point => [x0 - w * .5 * t - lean * .35 * t + off() * .6, y0 + long * .62 * t]), ...[.8, .45].map((t): Point => [x0 + lean * .4 * t, y0 + long * .62 * t])]; out.push({ d: `${pathOf(left)}Z`, lit: true, by: r(between(7, 22)) / 100 });
  }
  return out;
}
/** Where the ground folds, lower and lower down it. */
export const foldsOf = (land: Land): { d: string; by: number }[] => ([[.34, .16], [.58, .2], [.8, .26]] as const).map(([down, by], i) => { const n = rises(7 + i), { wide, tall, foot } = land.of, p: Point[] = []; for (let x = 0; x <= wide + 5; x += 5) { const y = land.y(Math.min(x, wide)); p.push([x, y + (foot - y) * down + 7 * n(x * .03)]); } return { d: pathOf(p, tall), by }; });
/** Pines in both of the near corners, standing at `on`. */
export function pinesOf(wide: number, on: number): string {
  const next = chance(2), side = Math.min(wide * .22, 210), tree = (x: number, high: number) => [0, 1, 2].map((k) => { const half = high * (.13 + .055 * k); return `M${r(x)} ${r(on - high + k * high * .24)}l${r(half)} ${r(high * .42)}h${r(-2 * half)}z`; }).join(''); let d = '';
  for (const left of [true, false]) { const n = Math.max(5, Math.round(side / 7)); for (let i = 0; i < n; i++) { const e = i / (n - 1), high = (14 + 20 * next()) * (1.25 - .75 * e); d += tree((left ? -4 + side * e : wide + 4 - side * e) + (next() * 6 - 3), high); } }
  return d;
}
export const starsOf = (wide: number, low: number): { x: number; y: number; r: number; by: number }[] => { const next = chance(5); return Array.from({ length: Math.round(Math.min(150, wide / 7)) }, () => ({ x: r(next() * wide), y: r(next() * low), r: [.6, .6, .8, 1.2][Math.floor(next() * 4)]!, by: r(3 + next() * 6) / 10 })); };

/* ---- a session's own hills ---- */
/** `for`: how long, in anything as long as it's the same for all of them. `hard`: 0 to 1. */
export interface Push { for: number; hard: number }
/** What's steady is a hill to go over, with its ups and downs; what comes and goes is a peak each time. It begins and ends near the ground, however hard its ends are. */
export function hillsOf(all: Push[]): Height[] {
  const each = all.filter((x) => x.for > 0), long = each.reduce((n, x) => n + x.for, 0); if (!long) return [{ at: 0, value: .1 }, { at: .28, value: .16 }, { at: .56, value: .1 }, { at: .8, value: .17 }, { at: 1, value: .1 }];
  const hard = each.map((x) => x.hard), flat = Math.max(...hard) - Math.min(...hard) < .16 || each.length < 3;
  if (flat) { const top = each.reduce((n, x) => n + x.for * x.hard, 0) / long; return [[0, .18], [.13, .72], [.32, 1], [.5, .78], [.68, 1.02], [.85, .66], [1, .22]].map(([at, by]) => ({ at: at!, value: top * by! })); }
  const out: Height[] = [{ at: 0, value: Math.min(hard[0]!, .08) }]; let at = 0;
  // (a wall on each side, never straight up: a short one is a point, a long one has a top to it that rises a little. The warming up and the cooling down are slopes)
  each.forEach((x, i) => { const w = x.for / long, first = i === 0, last = i === each.length - 1, side = Math.min(w * .3, .022), from = first ? w * .72 : side, to = last ? w * .28 : side; out.push({ at: at + from, value: first ? x.hard * .8 : x.hard * .97 }, { at: at + w - to, value: last ? x.hard * .55 : x.hard }); at += w; });
  out.push({ at: 1, value: Math.min(hard.at(-1)!, .06) }); return out.filter((x, i) => !i || x.at > out[i - 1]!.at + 1e-4);
}
/** A long line of figures as heights: no more than `most`, each the middle of what's round it, so that one odd reading isn't a peak. */
export function heightsOf(all: (number | null)[], most = 90): Height[] {
  const n = Math.min(most, all.length), out: Height[] = []; if (n < 2) return [];
  for (let i = 0; i < n; i++) { const a = Math.floor(i * all.length / n), b = Math.max(a + 1, Math.floor((i + 1) * all.length / n)), some = all.slice(a, b).filter((x): x is number => x !== null).sort((x, y) => x - y); if (some.length) out.push({ at: i / (n - 1), value: some[some.length >> 1]! }); }
  return out.map((x, i) => ({ at: x.at, value: ((out[i - 1] ?? x).value + 2 * x.value + (out[i + 1] ?? x).value) / 4 }));
}

/* ---- what's written over it ---- */
export interface Flag { x: number; /** the ground under it */ y: number; name: string; detail?: string; main?: boolean }
export interface Placed { x: number; y: number; side: 'middle' | 'before' | 'after' }
/** Where each one's name goes: over its summit if there's room, or to one side, or a little higher. The main ones choose first. Null is no room at all: that one's name is still said below, and by touching the line there. `em`: how big the writing is; `top`: nothing goes over this. */
export function placed(all: Flag[], { wide, top, em, taken = [], ground }: { wide: number; top: number; em: number; taken?: { x: number; y: number; w: number; h: number }[]; /** the highest the ground is between two places: nothing's written over it if it can be over the sky */ ground?: (from: number, to: number) => number }): (Placed | null)[] {
  const boxes = [...taken], out: (Placed | null)[] = all.map(() => null), order = all.map((_, i) => i).sort((a, b) => Number(!!all[b]!.main) - Number(!!all[a]!.main) || a - b);
  for (const i of order) {
    const f = all[i]!, size = f.main ? em * 1.16 : em, w = Math.max(f.name.length * size * .56, (f.detail?.length ?? 0) * em * .52), h = size * 1.25 + (f.detail ? em * 1.25 : 0), tries: Placed[] = [];
    for (const up of [8, 8 + h * .7, 8 + h * 1.4, 8 + h * 2.1]) tries.push({ x: f.x, y: f.y - up, side: 'middle' }, { x: f.x - 8, y: f.y - up + 6, side: 'before' }, { x: f.x + 8, y: f.y - up + 6, side: 'after' });
    for (const open of ground ? [true, false] : [false]) for (const t of out[i] ? [] : tries) { const x = t.side === 'middle' ? t.x - w / 2 : t.side === 'before' ? t.x - w : t.x, b = { x, y: t.y - h, w, h }; if (b.x < 8 || b.x + w > wide - 8 || b.y < top || boxes.some((o) => b.x < o.x + o.w + 6 && o.x < b.x + b.w + 6 && b.y < o.y + o.h + 2 && o.y < b.y + b.h + 2) || open && b.y + b.h > ground!(b.x, b.x + w) - 1) continue; boxes.push(b); out[i] = { x: r(t.x), y: r(t.y), side: t.side }; break; }
  }
  return out;
}
