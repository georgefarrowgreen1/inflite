// Two made-up routes on a moor that isn't there (tests/e2e/land.ts has its villages): a loop with two hills, and one that goes over it.
import type { Line } from '@inflite/fit/route/line.ts';

const of = (n: number, f: (t: number) => { at: [number, number]; up: number }) => { const all = Array.from({ length: n }, (_, i) => f(i / (n - 1))); return { line: all.map((x): Line[number] => [Math.round(x.at[0] * 1e5) / 1e5, Math.round(x.at[1] * 1e5) / 1e5]), heights: all.map((x) => Math.round(x.up * 10) / 10) }; };
export const loop = of(161, (f) => { const t = f * 2 * Math.PI; return { at: [54.4 + .025 * Math.sin(t) * (1 + .2 * Math.sin(3 * t)), -.9 + .05 * Math.cos(t)], up: 120 + 90 * Math.sin(2 * t - 1) + 20 * Math.sin(5 * t) }; });
export const there = of(121, (f) => ({ at: [54.38 + .05 * f, -.95 + .1 * f + .01 * Math.sin(f * 9)], up: 60 + 240 * Math.sin(f * Math.PI) }));
