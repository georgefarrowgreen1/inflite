// Pictures of something they've done, to put over a photo of their own: the line of where it went, a few figures and InFlite's name, with nothing behind them.
// They're drawn on this device, at whatever size is asked for, and go nowhere until whoever it is gives them away.
//
//   await ready()                                                   the lettering, once
//   const src = await preview('edge', shot, false)                  a small one, to choose by
//   const file = await shotFile('edge', shot, { tall: 3840 })       the picture itself: 2160 by 3840, or 4320 by 7680
//
// The line is without its ends, as in ./picture.ts, unless they've said so. What's drawn keeps clear of the 250 units at the top and bottom that story apps cover.
import { fileName, type LonLat } from '@inflite/fit';
import { LETTERS } from './letters.ts'; import type { Look } from './looks.ts'; import { CUT, away, fitted, inks, type Box, type Placed } from './picture.ts'; import { pngOf } from './png.ts';

export { LOOKS } from './looks.ts'; export type { Look }; export type Figure = readonly [label: string, value: string];
/** `figures`: up to five, the main one first. */
export interface Shot { title: string; line?: readonly Placed[] | null; /** from door to door: only when they've said so */ whole?: boolean; figures: readonly Figure[] }
export const WIDE = 1080, TALL = 1920, SIZES = { '4k': 3840, '8k': 7680 } as const;

const FACE = 'InFlite Wide'; let had: Promise<void> | null = null;
/** Its own lettering. Where that can't be had, the device's is used, and it's asked for again next time. */
export const ready = (): Promise<void> => had ??= new FontFace(FACE, Uint8Array.from(atob(LETTERS), (c) => c.charCodeAt(0)), { weight: '600 800' }).load().then((f) => { document.fonts.add(f); }).catch(() => { had = null; });

type Pen = OffscreenCanvasRenderingContext2D; type Side = 'left' | 'center' | 'right';
const face = (g: Pen, size: number, weight: number) => { g.font = `${weight} ${size}px "${FACE}", system-ui, sans-serif`; };
const wide = (g: Pen, size: number, weight: number, text: string) => { face(g, size, weight); return g.measureText(text).width; };
/** Words in a row, made smaller when there isn't the room. */
function put(g: Pen, x: number, y: number, size: number, weight: number, text: string, side: Side = 'left', room = Infinity) { const w = wide(g, size, weight, text); if (w > room) face(g, size * room / w, weight); g.textAlign = side; g.fillText(text, x, y); }
/** InFlite's mark and name, in the one white. */
function name(g: Pen, x: number, y: number, size: number, side: Side = 'left') {
  const all = size * 1.18 + wide(g, size, 800, 'InFlite'), left = side === 'center' ? x - all / 2 : side === 'right' ? x - all : x;
  g.save(); g.translate(left + size / 2, y - size * .36); for (let i = 0; i < 4; i++) { g.rotate(Math.PI / 4 * (i ? 2 : 1)); g.beginPath(); g.roundRect(-size * .105, -size * .56, size * .21, size * .39, size * .105); g.fill(); } g.beginPath(); g.arc(0, 0, size * .125, 0, 7); g.fill(); g.restore(); put(g, left + size * 1.18, y, size, 800, 'InFlite');
}
const BEND = 9;
/** Its corners are rounded a little and no more: a recording is a point a second, and a planned line has one only where the road turns. */
function trace(g: Pen, pieces: readonly LonLat[][], box: Box, thick: number, ink: string) {
  g.strokeStyle = ink; g.lineWidth = thick; g.lineJoin = g.lineCap = 'round'; const pad = thick / 2;
  for (const p of fitted(pieces, { x: box.x + pad, y: box.y + pad, w: box.w - thick, h: box.h - thick })) {
    const toward = ([x, y]: [number, number], [u, v]: [number, number]): [number, number] => { const far = Math.hypot(u - x, v - y), k = far ? Math.min(.5, BEND / far) : 0; return [x + (u - x) * k, y + (v - y) * k]; };
    g.beginPath(); g.moveTo(...p[0]!); for (let i = 1; i < p.length - 1; i++) { g.lineTo(...toward(p[i]!, p[i - 1]!)); g.quadraticCurveTo(...p[i]!, ...toward(p[i]!, p[i + 1]!)); } g.lineTo(...p.at(-1)!); g.stroke();
  }
}
/** Drawn with x going up the picture. */
function upward(g: Pen, x: number, y: number, draw: () => void) { g.save(); g.translate(x, y); g.rotate(-Math.PI / 2); draw(); g.restore(); }
/** Labels in one row and figures in another, so that they're level. Its length. */
function pairs(g: Pen, all: readonly Figure[], size = 31): { long: number; draw: (from: number) => void } {
  const label = Math.max(0, ...all.map(([l]) => wide(g, size, 600, l))) + 22, long = label + Math.max(0, ...all.map(([, v]) => wide(g, size, 700, v)));
  return { long, draw: (from) => all.forEach(([l, v], i) => { put(g, from, i * 46, size, 600, l); put(g, from + label, i * 46, size, 700, v); }) };
}

type Draw = (g: Pen, f: readonly Figure[], line: (box: Box, thick: number) => boolean) => void;
const DRAW: Record<Look, Draw> = {
  // its figures run up the side of it
  edge(g, f, line) {
    line({ x: 140, y: 500, w: 660, h: 836 }, 11); name(g, 140, 300, 50); const low = pairs(g, f.slice(0, 2)), mid = pairs(g, [f[2], f[4]].filter((x) => !!x)), top = pairs(g, f.slice(3, 4));
    upward(g, 900, 1640, () => { low.draw(0); if (f[2]) mid.draw(f[3] ? low.long + (1378 - low.long - mid.long - top.long) / 2 : 1378 - mid.long); if (f[3]) top.draw(1378 - top.long); });
  },
  // its figures go down the middle, and it's behind them
  centre(g, f, line) { line({ x: 190, y: 500, w: 700, h: 880 }, 14); const step = 168, first = 940 - (f.length - 1) * step / 2 - 4; name(g, 540, Math.min(440, first - 160), 54, 'center'); f.forEach(([l, v], i) => { put(g, 540, first + i * step, 32, 600, l, 'center'); put(g, 540, first + 56 + i * step, 58, 700, v, 'center', 860); }); },
  // a short list under it
  list(g, f, line) {
    const top = 1630 - (f.length - 1) * 56; line({ x: 210, y: 280, w: 660, h: top - 96 - 60 - 280 }, 11); name(g, 190, top - 96, 48);
    f.forEach(([l, v], i) => { const y = top + i * 56; put(g, 190, y, 32, 600, l); put(g, 890, y, 32, 700, v, 'right', 420); if (i) { g.save(); g.globalAlpha = .4; g.fillRect(190, y - 39, 700, 1.5); g.restore(); } });
  },
  // a figure to a corner, and it's alone in the middle
  corners(g, f, line) { line({ x: 160, y: 510, w: 760, h: 900 }, 11); name(g, 540, 384, 44, 'center'); f.slice(0, 4).forEach(([l, v], i) => { const right = i % 2 === 1, x = right ? 960 : 120, y = i < 2 ? 384 : 1614, side = right ? 'right' : 'left'; put(g, x, y - 54, 31, 600, l, side); put(g, x, y, 50, 700, v, side, i < 2 ? 290 : 400); }); },
  // only the main figure, up the side, for a photo that shows the rest
  words(g, f) {
    name(g, 120, 1640, 50); const [main, ...more] = f, rest = more.slice(0, 2).map(([l, v]) => l === 'Climbed' ? `${v} climbed` : l === 'Time' || l === 'Speed' || l === 'Pace' ? v : `${l} ${v}`), gap = 44, side = Math.max(0, ...rest.map((t) => wide(g, 34, 600, t)));
    if (main) upward(g, 952, 1640, () => { const room = 1370 - (rest.length ? side + gap : 0), w = Math.min(room, wide(g, 132, 750, main[1])); put(g, 0, 0, 132, 750, main[1], 'left', room); rest.forEach((t, i) => put(g, w + gap, -46 * (rest.length - 1 - i), 34, 600, t)); });
  },
};
/** Everything that's worked out once, and then what draws it: over the photo it'll be put on, or on InFlite's own dark. */
function painter(look: Look, s: Shot, dark: boolean): (g: Pen) => void {
  const pieces = s.line ? away(s.line, s.whole ? 0 : CUT) : [], ink = inks(), sun = ink('--went'), navy = ink('--navy'), white = ink('--on-navy'), figures = s.figures.slice(0, 5);
  return (g) => { if (dark) { g.fillStyle = navy; g.fillRect(0, 0, WIDE, TALL); } g.fillStyle = white; g.textBaseline = 'alphabetic'; DRAW[look](g, figures, (box, thick) => { if (pieces.length) trace(g, pieces, box, thick, sun); return pieces.length > 0; }); };
}
/** A small one, as an address. Whoever asks lets go of it. */
export async function preview(look: Look, s: Shot, dark: boolean, tall = 1280): Promise<string> { const c = new OffscreenCanvas(tall * WIDE / TALL, tall), g = c.getContext('2d')!; g.scale(tall / TALL, tall / TALL); painter(look, s, dark)(g); return URL.createObjectURL(await c.convertToBlob({ type: 'image/png' })); }
/** The picture itself, or nothing if it was given up. */
export async function shotFile(look: Look, s: Shot, { tall, dark = false, stop }: { tall: number; dark?: boolean; stop?: () => boolean }): Promise<File | null> { await ready(); const b = await pngOf(tall * WIDE / TALL, tall, tall / TALL, painter(look, s, dark), stop); return b && new File([b], fileName(s.title, 'png'), { type: 'image/png' }); }
