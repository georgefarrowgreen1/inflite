// The lake an answer's day is drawn on: one place, seen from left to right as the hours go. Its light is what it is at that hour, it rains where there's rain, and how much is drawn over the water.
// Across is always a share of the width, so it's right at any width without being measured. Nothing here is read out: ./ask.tsx says it.
import { useId } from 'preact/hooks';
import type { RibbonDay } from './ask.tsx';

/** How far up the water the heaviest rain comes: a share of the height. */
const LIFT = 40, LOW = 97;
/** The lights, in the order they're in the picture (tools/lake/strip.py). */
const LIGHTS = ['night', 'day', 'dawn', 'sunset', 'rain', 'dark rain'] as const;
/** The same every time, so that a picture doesn't change as it's looked at. */
const some = (n: number) => { let x = Math.imul(n + 1013 ^ n + 1013 >>> 15, 0x2c1b3c6d); x = Math.imul(x ^ x >>> 12, 0x297a2d39); return ((x ^ x >>> 15) >>> 0) / 2 ** 32; };
type Hour = { at: number; tall: number };
const ease = (a: number, b: number, m: number) => { const t = Math.min(1, Math.max(0, (m - a) / (b - a))); return t * t * (3 - 2 * t); };
/** Hours of rain with none between them. */
const runs = (hours: Hour[]) => hours.filter((h) => h.tall > 0).reduce<Hour[][]>((all, h) => { const last = all.at(-1); if (last?.at(-1)?.at === h.at - 60) last.push(h); else all.push([h]); return all; }, []);
/** The line over a run of rain, through the middle of each hour: never higher than the hour is. It starts and ends at the water, or carries on past the picture's edge. */
function line(run: Hour[], from: number, to: number) {
  const x = (m: number) => (m - from) / (to - from) * 1000, y = (h: Hour) => LOW - LIFT * h.tall, a = run[0]!, b = run.at(-1)!;
  const pts = [{ x: x(Math.max(from, a.at - 25)), y: a.at <= from ? y(a) : LOW }, ...run.map((h) => ({ x: x(h.at + 30), y: y(h) })), { x: x(Math.min(to, b.at + 85)), y: b.at + 60 >= to ? y(b) : LOW }], n = pts.length;
  const rise = pts.slice(1).map((p, i) => (p.y - pts[i]!.y) / (p.x - pts[i]!.x || 1)), lean = pts.map((_, i) => { const l = rise[i - 1], r = rise[i]; return l === undefined || r === undefined || l * r <= 0 ? 0 : 2 * l * r / (l + r); });
  let d = `M${pts[0]!.x.toFixed(1)} ${pts[0]!.y.toFixed(2)}`; for (let i = 0; i < n - 1; i++) { const p = pts[i]!, q = pts[i + 1]!, k = (q.x - p.x) / 2.6; d += `C${(p.x + k).toFixed(1)} ${(p.y + lean[i]! * k).toFixed(2)} ${(q.x - k).toFixed(1)} ${(q.y - lean[i + 1]! * k).toFixed(2)} ${q.x.toFixed(1)} ${q.y.toFixed(2)}`; }
  return { d, under: `${d}V100H${pts[0]!.x.toFixed(1)}Z` };
}
const Stop = ({ at, by }: { at: number; by: number }) => <stop offset={`${at}%`} style={{ stopColor: 'var(--light-crest)', stopOpacity: by }} />;

/** `src`: the lake's lights. `tall`: it's the only one, with room for rain falling. `on`: the hour that's picked. */
export function AskSky({ src, d, hours, from, to, tall, on }: { src?: string; d: RibbonDay; hours: Hour[]; from: number; to: number; tall?: boolean; on?: Hour }) {
  const id = useId(), all = to - from, x = (m: number) => (m - from) / all * 100, wet = runs(hours), falls = hours.filter((h) => h.tall > 0), { rise, set } = d;
  // (how much of each light there is at an hour. They're wide, so that one goes into the next as light does)
  const day = (m: number) => ease(rise - 100, rise + 70, m) * (1 - ease(set - 70, set + 100, m)), dawn = (m: number) => .96 * ease(rise - 120, rise + 20, m) * (1 - ease(rise + 20, rise + 185, m)), dusk = (m: number) => .95 * ease(set - 230, set - 15, m) * (1 - ease(set - 15, set + 160, m)), rain = (m: number) => .92 * Math.max(0, ...wet.map((r) => (r[0]!.at <= from ? 1 : ease(r[0]!.at - 75, r[0]!.at + 25, m)) * (r.at(-1)!.at + 60 >= to ? 1 : 1 - ease(r.at(-1)!.at + 35, r.at(-1)!.at + 135, m))));
  const over = (by: (m: number) => number) => { const g = `linear-gradient(90deg, ${Array.from({ length: 49 }, (_, i) => `color-mix(in srgb, var(--navy) ${(by(from + all * i / 48) * 100).toFixed(0)}%, transparent) ${(i / 48 * 100).toFixed(1)}%`).join(', ')})`; return { maskImage: g, WebkitMaskImage: g }; };
  const lit = (is: typeof LIGHTS[number], by?: (m: number) => number) => <i style={{ backgroundImage: src && `url("${src}")`, backgroundPositionY: `${LIGHTS.indexOf(is) * 100 / (LIGHTS.length - 1)}%`, ...(by && over(by)) }} />;
  const now = d.now !== undefined && d.now > from && d.now < to ? d.now : null;
  return <div class="i-ask-sky" data-tall={tall || undefined} aria-hidden="true">
    {lit('night')}{lit('day', day)}{lit('dawn', dawn)}{lit('sunset', dusk)}
    {wet.length > 0 && <div style={over(rain)}>{lit('dark rain')}{lit('rain', day)}</div>}
    <svg><defs><linearGradient id={`${id}w`} gradientUnits="userSpaceOnUse" x1="0" x2="0" y1={LOW - LIFT} y2="100"><Stop at={0} by={.72} /><Stop at={55} by={.42} /><Stop at={100} by={.12} /></linearGradient></defs>
      {tall && falls.flatMap((h) => Array.from({ length: Math.round(9 + 20 * h.tall) }, (_, i) => { const n = h.at * 31 + i, at = x(h.at + 60 * some(n)), deep = some(n + 5e4), y = 2 + (LOW - LIFT * h.tall - 12) * some(n + 9e4); return <line key={n} class="i-ask-rain" x1={`${at}%`} x2={`${at - .3 - deep * .3}%`} y1={`${y}%`} y2={`${y + 4 + deep * 5}%`} stroke-width={.6 + deep * .6} style={{ '--by': .22 + deep * .42, animationDelay: `${(-1.4 * some(n + 7e4)).toFixed(2)}s` }} />; }))}
      <svg viewBox="0 0 1000 100" preserveAspectRatio="none">{wet.map((r) => { const l = line(r, from, to); return <g key={r[0]!.at}><path d={l.under} fill={`url(#${id}w)`} /><path class="i-ask-edge" d={l.d} /></g>; })}</svg>
      {tall && now !== null && <><line class="i-ask-now" x1={`${x(now)}%`} x2={`${x(now)}%`} y1="0" y2="100%" /><circle class="i-ask-sun" data-up={now > rise && now < set || undefined} cx={`${x(now)}%`} cy="15" r="6" /></>}
      {on && <><line class="i-ask-on" x1={`${x(on.at + 30)}%`} x2={`${x(on.at + 30)}%`} y1="0" y2={`${LOW - LIFT * on.tall}%`} /><circle class="i-ask-sun" data-up cx={`${x(on.at + 30)}%`} cy={`${LOW - LIFT * on.tall}%`} r="5.5" /></>}
    </svg>
  </div>;
}
