// The way of an SVG path, for the app to draw: only moves, lines, curves and closings, all of them where they are on the picture. Pure.
/** `m`: how the path's own places come to be the picture's (a DOMMatrix's a to f). "M10 20L30 40C…Z", to a tenth. */
export type Turned = { a: number; b: number; c: number; d: number; e: number; f: number };
const ASKS: Record<string, number> = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7, Z: 0 };
export function wayOf(d: string, m: Turned = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }): string {
  let out = '', x = 0, y = 0, sx = 0, sy = 0, lx = 0, ly = 0, was = ''; const n = (v: number) => String(Math.round(v * 10) / 10 || 0), at = (px: number, py: number) => `${n(m.a * px + m.c * py + m.e)} ${n(m.b * px + m.d * py + m.f)}`;
  const curve = (a: number, b: number, c: number, e: number, px: number, py: number) => { out += `C${at(a, b)} ${at(c, e)} ${at(px, py)}`; lx = c; ly = e; x = px; y = py; }, quad = (a: number, b: number, px: number, py: number) => { curve(x + 2 / 3 * (a - x), y + 2 / 3 * (b - y), px + 2 / 3 * (a - px), py + 2 / 3 * (b - py), px, py); lx = a; ly = b; };
  for (const [, letter, rest] of d.matchAll(/([MLHVCSQTAZ])([^MLHVCSQTAZ]*)/gi)) {
    let c = letter!.toUpperCase(); const by = letter !== c, ask = ASKS[c]!, all: number[] = [];
    // (an arc's two flags may be written with nothing between them: "a3 3 0 0110 0")
    { const re = /[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/iy, flag = /[01]/y, gap = /[\s,]*/y; let i = 0; for (;;) { gap.lastIndex = i; i += gap.exec(rest!)![0].length; if (i >= rest!.length) break; const r = c === 'A' && (all.length % 7 === 3 || all.length % 7 === 4) ? flag : re; r.lastIndex = i; const got = r.exec(rest!); if (!got) break; all.push(Number(got[0])); i += got[0].length; } }
    if (c === 'Z') { out += 'Z'; x = sx; y = sy; was = c; continue; }
    for (let i = 0; i + ask <= all.length; i += ask) {
      const v = all.slice(i, i + ask), dx = by ? x : 0, dy = by ? y : 0;
      if (c === 'M') { x = v[0]! + dx; y = v[1]! + dy; sx = x; sy = y; out += `M${at(x, y)}`; was = 'M'; c = 'L'; continue; }
      if (c === 'L' || c === 'H' || c === 'V') { x = c === 'V' ? x : v[0]! + dx; y = c === 'H' ? y : c === 'V' ? v[0]! + dy : v[1]! + dy; out += `L${at(x, y)}`; }
      else if (c === 'C') curve(v[0]! + dx, v[1]! + dy, v[2]! + dx, v[3]! + dy, v[4]! + dx, v[5]! + dy);
      else if (c === 'S') { const on = was === 'C' || was === 'S'; curve(on ? 2 * x - lx : x, on ? 2 * y - ly : y, v[0]! + dx, v[1]! + dy, v[2]! + dx, v[3]! + dy); }
      else if (c === 'Q') quad(v[0]! + dx, v[1]! + dy, v[2]! + dx, v[3]! + dy);
      else if (c === 'T') { const on = was === 'Q' || was === 'T'; quad(on ? 2 * x - lx : x, on ? 2 * y - ly : y, v[0]! + dx, v[1]! + dy); }
      else arc(v, v[5]! + dx, v[6]! + dy);
      was = c;
    }
  }
  /** An arc, a quarter turn at most at a time. */
  function arc(v: number[], px: number, py: number): void {
    let rx = Math.abs(v[0]!), ry = Math.abs(v[1]!); if (!rx || !ry || (px === x && py === y)) { out += `L${at(px, py)}`; x = px; y = py; return; }
    const t = v[2]! * Math.PI / 180, cos = Math.cos(t), sin = Math.sin(t), hx = (x - px) / 2, hy = (y - py) / 2, ax = cos * hx + sin * hy, ay = cos * hy - sin * hx, grow = Math.sqrt(ax * ax / (rx * rx) + ay * ay / (ry * ry)); if (grow > 1) { rx *= grow; ry *= grow; }
    const top = rx * rx * ry * ry - rx * rx * ay * ay - ry * ry * ax * ax, k = (v[3] === v[4] ? -1 : 1) * Math.sqrt(Math.max(0, top / (rx * rx * ay * ay + ry * ry * ax * ax))), qx = k * rx * ay / ry, qy = -k * ry * ax / rx, cx = cos * qx - sin * qy + (x + px) / 2, cy = sin * qx + cos * qy + (y + py) / 2;
    const from = Math.atan2((ay - qy) / ry, (ax - qx) / rx); let by = Math.atan2((-ay - qy) / ry, (-ax - qx) / rx) - from; if (v[4] && by < 0) by += 2 * Math.PI; if (!v[4] && by > 0) by -= 2 * Math.PI;
    const parts = Math.max(1, Math.ceil(Math.abs(by) / (Math.PI / 2) - 1e-6)), step = by / parts, h = 4 / 3 * Math.tan(step / 4), on = (a: number, b: number): [number, number] => [cx + cos * rx * a - sin * ry * b, cy + sin * rx * a + cos * ry * b];
    for (let i = 0; i < parts; i++) { const a = from + i * step, b = a + step, p = on(Math.cos(a) - h * Math.sin(a), Math.sin(a) + h * Math.cos(a)), q = on(Math.cos(b) + h * Math.sin(b), Math.sin(b) - h * Math.cos(b)), e = i === parts - 1 ? [px, py] as const : on(Math.cos(b), Math.sin(b)); curve(...p, ...q, ...e); }
  }
  return out;
}
const N = (v: string | null, or = 0) => { const n = Number.parseFloat(v ?? ''); return Number.isFinite(n) ? n : or; };
/** What a shape that isn't a path comes to as one. Nothing, for one that draws nothing. */
export function pathOf(tag: string, of: (name: string) => string | null): string {
  switch (tag) {
    case 'path': return of('d') ?? '';
    case 'line': return `M${N(of('x1'))} ${N(of('y1'))}L${N(of('x2'))} ${N(of('y2'))}`;
    case 'polyline': case 'polygon': { const p = of('points')?.match(/[-+.\de]+/gi) ?? []; return p.length < 4 ? '' : `M${p.join(' ')}${tag === 'polygon' ? 'Z' : ''}`; }
    case 'circle': case 'ellipse': { const cx = N(of('cx')), cy = N(of('cy')), rx = N(of(tag === 'circle' ? 'r' : 'rx')), ry = N(of(tag === 'circle' ? 'r' : 'ry')); return rx > 0 && ry > 0 ? `M${cx - rx} ${cy}A${rx} ${ry} 0 1 0 ${cx + rx} ${cy}A${rx} ${ry} 0 1 0 ${cx - rx} ${cy}Z` : ''; }
    case 'rect': { const x = N(of('x')), y = N(of('y')), w = N(of('width')), h = N(of('height')), r = Math.min(N(of('rx'), N(of('ry'))), w / 2, h / 2); return !(w > 0 && h > 0) ? '' : r > 0 ? `M${x + r} ${y}H${x + w - r}A${r} ${r} 0 0 1 ${x + w} ${y + r}V${y + h - r}A${r} ${r} 0 0 1 ${x + w - r} ${y + h}H${x + r}A${r} ${r} 0 0 1 ${x} ${y + h - r}V${y + r}A${r} ${r} 0 0 1 ${x + r} ${y}Z` : `M${x} ${y}H${x + w}V${y + h}H${x}Z`; }
    default: return '';
  }
}
