// The sky over a lake that an answer's day is drawn on: its light as it goes, the sun where it is, and rain that falls and lifts the water.
// Across is always a share of the width, so it's right at any width without being measured. Nothing here is read out: ./ask.tsx says it.
import { useId } from 'preact/hooks';
import type { RibbonDay } from './ask.tsx';

/** Where the lake lies, and how far heavy rain lifts it: shares of the height. */
const LAKE = 82, LIFT = 50;
/** The same every time, so that a picture doesn't change as it's looked at. */
const some = (n: number) => { let x = Math.imul(n + 1013 ^ n + 1013 >>> 15, 0x2c1b3c6d); x = Math.imul(x ^ x >>> 12, 0x297a2d39); return ((x ^ x >>> 15) >>> 0) / 2 ** 32; };
type Hour = { at: number; tall: number };
/** The water's edge through the middle of each hour: never higher than the hour is, nor lower than the lake. */
function edge(hours: Hour[], from: number, to: number) {
  const all = to - from, ends = (h: Hour | undefined, there: boolean) => LAKE - (there && h ? LIFT * h.tall : 0), first = hours[0], last = hours.at(-1);
  // (rain that's falling as the picture starts or stops carries on past its edge)
  const pts = [{ x: 0, y: ends(first, first?.at === from) }, ...hours.map((h) => ({ x: (h.at + 30 - from) / all * 1000, y: LAKE - LIFT * h.tall })), { x: 1000, y: ends(last, last !== undefined && last.at + 60 >= to) }], n = pts.length;
  const rise = pts.slice(1).map((p, i) => (p.y - pts[i]!.y) / (p.x - pts[i]!.x || 1)), lean = pts.map((_, i) => { const a = rise[i - 1], b = rise[i]; return a === undefined || b === undefined || a * b <= 0 ? 0 : 2 * a * b / (a + b); });
  let d = `M0 ${pts[0]!.y.toFixed(2)}`; for (let i = 0; i < n - 1; i++) { const p = pts[i]!, q = pts[i + 1]!, k = (q.x - p.x) / 2.6; d += `C${(p.x + k).toFixed(1)} ${(p.y + lean[i]! * k).toFixed(2)} ${(q.x - k).toFixed(1)} ${(q.y - lean[i + 1]! * k).toFixed(2)} ${q.x.toFixed(1)} ${q.y.toFixed(2)}`; } return d;
}
const Stop = ({ at, of, by = 1 }: { at: number; of: string; by?: number }) => <stop offset={`${at}%`} style={{ stopColor: `var(--light-${of})`, stopOpacity: by }} />;

/** `tall`: it's the only one, with room for the stars, the sun's way over and rain falling. `on`: the hour that's picked. */
export function AskSky({ d, hours, from, to, tall, on }: { d: RibbonDay; hours: Hour[]; from: number; to: number; tall?: boolean; on?: Hour }) {
  const id = useId(), all = to - from, x = (m: number) => (m - from) / all * 100, hour = 6000 / all, wet = hours.filter((h) => h.tall > 0), line = edge(hours, from, to), url = (n: string) => `url(#${id}${n})`;
  const swell = edge(hours.map((h, i) => ({ at: h.at, tall: Math.min(1.2, Math.max(h.tall * 1.14, ((hours[i - 1]?.tall ?? 0) + 2 * h.tall + (hours[i + 1]?.tall ?? 0)) / 4 * 1.12)) })), from, to);
  // (daylight stands over the hours the sun's up, round-shouldered, as a sky's does)
  const noon = (d.rise + d.set) / 2, wide = (d.set - d.rise) / 2 + 80, lit = (m: number, y: number) => Math.hypot((m - noon) / wide, (LAKE - y) / 128);
  // (its way over, and what's in the sky now)
  const up = (m: number) => LAKE - 65 * Math.sin(Math.PI * (m - d.rise) / (d.set - d.rise)), path = Array.from({ length: 33 }, (_, i) => d.rise + (d.set - d.rise) * i / 32).map((m, i) => `${i ? 'L' : 'M'}${(x(m) * 10).toFixed(1)} ${up(m).toFixed(1)}`).join(''), now = d.now !== undefined && d.now > from && d.now < to ? d.now : null, day = now !== null && now > d.rise && now < d.set;
  const stars = tall ? Array.from({ length: 64 }, (_, i) => ({ i, at: some(i + 1), y: 3 + some(i + 70) * 66 })).filter((s) => lit(from + all * s.at, s.y) > 1.02 && !wet.some((h) => Math.abs(h.at + 30 - from - all * s.at) < 60)) : [];
  return <svg class="i-ask-sky" data-tall={tall || undefined} aria-hidden="true">
    <defs>
      <linearGradient id={`${id}n`} x2="0" y2="1"><Stop at={0} of="deep" /><Stop at={LAKE} of="night" /></linearGradient>
      <linearGradient id={`${id}d`} x2="0" y2="1"><Stop at={0} of="day" /><Stop at={LAKE} of="haze" /></linearGradient>
      <radialGradient id={`${id}u`}>{[[0, 1], [50, 1], [62, .93], [74, .7], [85, .36], [93, .12], [100, 0]].map(([at, by]) => <stop key={at} offset={`${at}%`} style={{ stopColor: 'var(--on-navy)', stopOpacity: by }} />)}</radialGradient>
      <mask id={`${id}m`}><ellipse cx={`${x(noon)}%`} cy={`${LAKE}%`} rx={`${wide / all * 126}%`} ry="160%" fill={url('u')} /></mask>
      <radialGradient id={`${id}e`}><Stop at={0} of="edge" by={.85} /><Stop at={40} of="edge" by={.5} /><Stop at={72} of="edge" by={.16} /><Stop at={100} of="edge" by={0} /></radialGradient>
      <radialGradient id={`${id}g`}><Stop at={0} of="sun" by={.9} /><Stop at={22} of="glow" by={.72} /><Stop at={58} of="glow" by={.2} /><Stop at={100} of="glow" by={0} /></radialGradient>
      <radialGradient id={`${id}s`}><Stop at={0} of="sun" by={.7} /><Stop at={36} of="sun" by={.22} /><Stop at={100} of="sun" by={0} /></radialGradient>
      <radialGradient id={`${id}c`}><Stop at={0} of="cloud" by={.5} /><Stop at={35} of="cloud" by={.34} /><Stop at={70} of="cloud" by={.1} /><Stop at={100} of="cloud" by={0} /></radialGradient>
      <linearGradient id={`${id}w`} gradientUnits="userSpaceOnUse" x1="0" x2="0" y1={LAKE - LIFT} y2={LAKE}><Stop at={0} of="crest" by={.92} /><Stop at={30} of="water" by={.74} /><Stop at={100} of="water" by={.26} /></linearGradient>
      <linearGradient id={`${id}l`} x2="0" y2="1"><Stop at={0} of="water" by={.5} /><Stop at={30} of="lake" by={.72} /><Stop at={100} of="deep" by={.9} /></linearGradient>
      <clipPath id={`${id}a`}><rect width="100%" height={`${LAKE}%`} /></clipPath>
    </defs>
    <rect width="100%" height="100%" fill={url('n')} /><rect width="100%" height="100%" fill={url('d')} mask={url('m')} />
    {stars.map((s) => <circle key={s.i} class="i-ask-star" cx={`${s.at * 100}%`} cy={`${s.y}%`} r={.4 + some(s.i + 190) ** 3 * 1.1} opacity={(.45 + some(s.i + 30) * .55).toFixed(2)} />)}
    {/* (the light at each end lies along the water, on both sides of it) */}
    {[d.rise, d.set].map((m) => <g key={m}><ellipse cx={`${x(m)}%`} cy={`${LAKE}%`} rx={`${hour * 4.2}%`} ry="62%" fill={url('e')} /><ellipse cx={`${x(m)}%`} cy={`${LAKE}%`} rx={`${hour * 2.5}%`} ry="30%" fill={url('g')} /></g>)}
    {tall && <svg viewBox="0 0 1000 100" preserveAspectRatio="none"><path class="i-ask-way" d={path} /></svg>}
    <g clip-path={url('a')}>{now !== null && (day ? <><circle cx={`${x(now)}%`} cy={`${up(now)}%`} r={tall ? 38 : 12} fill={url('s')} /><circle class="i-ask-sun" cx={`${x(now)}%`} cy={`${up(now)}%`} r={tall ? 8.5 : 4} /></> : tall && <><circle cx={`${x(now)}%`} cy="20%" r="26" fill={url('s')} opacity=".45" /><svg x={`${x(now)}%`} y="20%" overflow="visible"><path class="i-ask-moon" d="M2-8.5A8.5 8.5 0 1 0 8.5 3 7.2 7.2 0 0 1 2-8.5Z" /></svg></>)}</g>
    {wet.flatMap((h) => [0, 1, 2].map((i) => <ellipse key={`${h.at} ${i}`} cx={`${x(h.at + 30 + (i - 1) * 26 + (some(h.at + i) - .5) * 22)}%`} cy={`${-2 + some(h.at + i * 5) * 13}%`} rx={`${hour * (1.15 + some(h.at + i * 9) * .6)}%`} ry={`${22 + 20 * h.tall + some(h.at + i * 11) * 10}%`} fill={url('c')} />))}
    <svg viewBox="0 0 1000 100" preserveAspectRatio="none">{wet.length > 0 && <><path d={`${swell}V${LAKE}H0Z`} fill={url('w')} opacity=".3" /><path d={`${line}V${LAKE}H0Z`} fill={url('w')} /></>}</svg>
    {tall && wet.flatMap((h) => Array.from({ length: Math.round(7 + 17 * h.tall) }, (_, i) => { const n = h.at * 31 + i, at = x(h.at + 60 * some(n)), deep = some(n + 5e4), y = 13 + (LAKE - LIFT * h.tall - 22) * some(n + 9e4); return <line key={n} class="i-ask-rain" x1={`${at}%`} x2={`${at - .35 - deep * .35}%`} y1={`${y}%`} y2={`${y + 3.5 + deep * 4.5}%`} stroke-width={.7 + deep * .7} style={{ '--by': .25 + deep * .5, animationDelay: `${(-1.4 * some(n + 7e4)).toFixed(2)}s` }} />; }))}
    <rect y={`${LAKE}%`} width="100%" height={`${100 - LAKE}%`} fill={url('l')} />
    <svg viewBox="0 0 1000 100" preserveAspectRatio="none"><path class="i-ask-edge" d={line} /></svg>
    {/* (what's bright lies broken on the water under it) */}
    {tall && day && <><ellipse cx={`${x(now)}%`} cy={`${LAKE + 7}%`} rx={`${hour * 1.1}%`} ry="9%" fill={url('s')} />{[2.3, 1.5, 1.9, 1.1, .7].map((w, i) => <ellipse key={i} class="i-ask-sun" cx={`${x(now) + (some(i + 3) - .5) * 1.3}%`} cy={`${LAKE + 2.6 + i * 2.7}%`} rx={`${w * .8}%`} ry={.8 - i * .06} opacity={(.8 - i * .13).toFixed(2)} />)}</>}
    {on && <><line class="i-ask-on" x1={`${x(on.at + 30)}%`} x2={`${x(on.at + 30)}%`} y1="0" y2={`${LAKE - LIFT * on.tall}%`} /><circle class="i-ask-sun" cx={`${x(on.at + 30)}%`} cy={`${LAKE - LIFT * on.tall}%`} r="5" /></>}
  </svg>;
}
