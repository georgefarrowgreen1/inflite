// A picture of a ride, or of a year, to give to somebody or put in a story: 1080 by 1920, as a PNG. It's drawn on this device and goes
// nowhere until whoever it is gives it away. Everything that's said is kept clear of the 250 px at the top and bottom that such apps cover.
//
//   const file = await ridePicture({ title, when, line, stats })      as soon as the sheet opens, so that it's ready
//   onClick={() => giveAway(file, title)}                             the device's own Share, or a download where there isn't one
//
// Where the ride went is a shape on a plain ground, without its ends: a picture gets about, and most rides begin at somebody's front door.
import { ZONES, fileName, metresBetween, type LonLat } from '@inflite/fit';

export type Placed = LonLat | null;
/** `stats`: a label and its figure, in words, up to six. `zones`: seconds in each of the seven, drawn when there's nowhere to draw. `note`: how the session went. */
export interface RidePicture { title: string; when: string; line?: readonly Placed[] | null; stats: readonly (readonly [label: string, figure: string])[]; zones?: readonly number[] | null; note?: string | null; /** the whole of it, from door to door: only when they've said so */ whole?: boolean }
/** `months`: how much in each of the twelve. The most is picked out. `rows`: up to four things worth saying. */
export interface YearPicture { title: string; big: readonly [figure: string, unit: string]; line: string; months: readonly number[]; rows: readonly (readonly [label: string, figure: string, more?: string])[] }

const WIDE = 1080, TALL = 1920, PAD = 84, ROOM = WIDE - 2 * PAD, CUT = 500, LEAST = 1000;
export interface Box { x: number; y: number; w: number; h: number }
/** Without its first and last 500 metres, or anywhere it comes back within that of either end: in pieces, where a loop passes home on the way. Nothing, when there'd be next to nothing left. */
export function away(line: readonly Placed[], cut = CUT): LonLat[][] {
  const all = line.filter((p): p is LonLat => !!p && Number.isFinite(p[0]) && Number.isFinite(p[1]) && Math.abs(p[1]) <= 85); if (all.length < 2) return []; if (!cut) return [all];
  // (by the stretch and not the point: a line has points only where the road turns, and a straight one may go by the door with none near it)
  const out: LonLat[][] = []; let left = 0, on = false; const add = (from: LonLat, to: LonLat) => { left += metresBetween(from, to); if (on) out.at(-1)!.push(to); else out.push([from, to]); on = true; };
  for (const [i, q] of all.slice(1).entries()) {
    const p = all[i]!, at = (k: number): LonLat => k === 0 ? p : k === 1 ? q : [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k]; let k = 0;
    for (const [from, to] of [within(p, q, all[0]!, cut), within(p, q, all.at(-1)!, cut)].sort((x, y) => x[0] - y[0])) { if (to <= from) continue; if (from > k) add(at(k), at(from)); if (to > k) { k = to; on = false; } }
    if (k < 1) add(at(k), q);
  }
  return left < LEAST ? [] : out;
}
/** The part of the way from `p` to `q` that's no further than `cut` from `end`, as shares of it: a circle and a line, on ground that's flat for so short a way. */
function within(p: LonLat, q: LonLat, end: LonLat, cut: number): [from: number, to: number] {
  const up = 111_195, along = up * Math.cos(end[1] * Math.PI / 180), x = (p[0] - end[0]) * along, y = (p[1] - end[1]) * up, dx = (q[0] - p[0]) * along, dy = (q[1] - p[1]) * up, a = dx * dx + dy * dy, b = x * dx + y * dy, c = x * x + y * y - (cut * 1.005) ** 2;
  if (!a) return c < 0 ? [0, 1] : [0, 0]; const root = Math.sqrt(b * b - a * c); return root > 0 ? [Math.min(1, Math.max(0, (-b - root) / a)), Math.max(0, Math.min(1, (-b + root) / a))] : [0, 0];
}
/** Where each place goes in a box: north up, as large as fits, in the middle. */
export function fitted(pieces: readonly LonLat[][], { x, y, w, h }: Box): [number, number][][] {
  const all = pieces.flat(); if (!all.length) return []; let north = -Infinity, south = Infinity, east = -Infinity, west = Infinity; for (const [lon, lat] of all) { north = Math.max(north, lat); south = Math.min(south, lat); east = Math.max(east, lon); west = Math.min(west, lon); }
  const narrow = Math.cos((north + south) / 2 * Math.PI / 180), wide = (east - west) * narrow, tall = north - south, by = Math.min(wide ? w / wide : Infinity, tall ? h / tall : Infinity); if (!Number.isFinite(by)) return [];
  return pieces.map((p) => p.map(([lon, lat]) => [x + w / 2 + (lon - (east + west) / 2) * narrow * by, y + h / 2 - (lat - (north + south) / 2) * by]));
}
/** Over as many lines as it needs, up to `most`: the last ends in … when there's more, after a whole word if there's one to end on. A word that's too long by itself is broken. */
export function wrapped(text: string, wide: (s: string) => number, room: number, most = 2): string[] {
  const out: string[] = []; let line = '', left = text.trim().split(/\s+/).join(' ');
  while (left) {
    const [word] = left.split(' ', 1) as [string], next = line ? `${line} ${word}` : word; if (wide(next) <= room) { line = next; left = left.slice(word.length).trimStart(); continue; }
    if (!line) { let n = word.length - 1; while (n > 1 && wide(word.slice(0, n)) > room) n--; line = word.slice(0, n); left = left.slice(line.length); }
    if (out.length === most - 1) { let cut = [...`${line} ${left}`]; while (cut.length && wide(`${cut.join('').trimEnd()}…`) > room) cut = cut.slice(0, -1); const all = `${line} ${left}`.trimStart(), some = cut.join('').trimStart(), word = some.lastIndexOf(' '), end = all[some.length] !== ' ' && word > some.length / 2 ? some.slice(0, word) : some; return [...out, `${end.trimEnd().replace(/[,;:–-]+$/, '')}…`]; } out.push(line); line = '';
  }
  return line ? [...out, line] : out;
}

/* ---- drawing ---- */
type Pen = OffscreenCanvasRenderingContext2D; type Ink = (name: string, or?: string) => string;
/** Colours as they are on dark, whichever the device is in. `light-dark(a, b)` is still written out in a token when it's read. */
function inks(): Ink { const at = getComputedStyle(document.documentElement), one = (name: string) => { const v = at.getPropertyValue(name).trim(); return /^light-dark\([^,]+,\s*(.+)\)$/.exec(v)?.[1] ?? v; }; return (name, or) => one(name) || (or ? one(or) : ''); }
async function sheet(): Promise<{ g: Pen; ink: Ink; face(weight: number, size: number): void; done(): Promise<Blob> }> {
  const c = new OffscreenCanvas(WIDE, TALL), g = c.getContext('2d')!, ink = inks(), family = getComputedStyle(document.documentElement).getPropertyValue('--font'), of = (weight: number, size: number) => `${weight} ${size}px ${family}`;
  await Promise.all([500, 650, 750].map((w) => document.fonts.load(of(w, 30)))).catch(() => {});
  g.fillStyle = ink('--navy'); g.fillRect(0, 0, WIDE, TALL); g.lineJoin = g.lineCap = 'round';
  const face = (weight: number, size: number) => { g.font = of(weight, size); };
  return { g, ink, face, async done() {
    const mark = await fetch('/icon-192.png').then((r) => r.ok ? r.blob() : Promise.reject(new Error('no mark'))).then(createImageBitmap).catch(() => null), size = 40, gap = 12, y = TALL - 286; face(600, 28); g.fillStyle = ink('--on-navy-mut'); const w = g.measureText('InFlite').width, x = (WIDE - w - (mark ? size + gap : 0)) / 2;
    if (mark) { g.save(); g.beginPath(); g.roundRect(x, y - size / 2, size, size, 10); g.clip(); g.drawImage(mark, x, y - size / 2, size, size); g.restore(); mark.close(); } g.fillText('InFlite', x + (mark ? size + gap : 0), y + 10);
    return c.convertToBlob({ type: 'image/png' });
  } };
}
const words = (g: Pen, text: string, x: number, y: number, lead: number, most = 2) => { const all = wrapped(text, (s) => g.measureText(s).width, ROOM, most); all.forEach((l, i) => g.fillText(l, x, y + i * lead)); return Math.max(1, all.length); };
const png = (b: Blob, title: string) => new File([b], fileName(title, 'png'), { type: 'image/png' });

export async function ridePicture(p: RidePicture): Promise<File> {
  const { g, ink, face, done } = await sheet(), stats = p.stats.slice(0, 6);
  face(600, 34); g.fillStyle = ink('--on-navy-mut'); words(g, p.when, PAD, 314, 40, 1); face(750, 76); g.fillStyle = ink('--on-navy'); const head = 404 + (words(g, p.title, PAD, 404, 86) - 1) * 86 + 40;
  const pieces = p.line ? away(p.line, p.whole ? 0 : CUT) : [], zones = !pieces.length && p.zones?.some((z) => z > 0) ? p.zones.slice(0, 7) : null, drawn = pieces.length > 0 || !!zones;
  // (with nothing to draw, the figures have the middle to themselves, and one to a line when they're few)
  const few = !drawn && stats.length < 4, cols = drawn ? 3 : few ? 1 : 2, tall = drawn ? 150 : few ? 300 : 250, rows = Math.ceil(stats.length / cols) * tall, top = drawn ? 1580 - rows : head + (1580 - head - rows) / 2, box: Box = { x: PAD, y: head + 40, w: ROOM, h: top - head - (p.note ? 150 : 80) };
  if (pieces.length) { g.lineWidth = 14; g.strokeStyle = ink('--lime'); for (const line of fitted(pieces, { x: box.x + 10, y: box.y + 10, w: box.w - 20, h: box.h - 20 })) { g.beginPath(); line.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.stroke(); } }
  if (zones) {
    const all = zones.reduce((a, b) => a + b, 0), most = Math.max(...zones), step = Math.min(92, box.h / 7), from = box.y + (box.h - 7 * step) / 2, label = 230;
    zones.forEach((z, i) => { const y = from + i * step, h = step * .56, w = Math.max(z ? 10 : 0, (box.w - label - 110) * z / most); face(600, 30); g.fillStyle = ink('--on-navy-mut'); g.fillText(ZONES[i]!.name, box.x, y + h * .74); g.fillStyle = ink(`--effort-${i + 1}`, '--lime'); if (w) { g.beginPath(); g.roundRect(box.x + label, y, w, h, 10); g.fill(); } g.fillStyle = ink('--on-navy'); g.fillText(`${Math.round(z / all * 100)}%`, box.x + label + w + (w ? 16 : 0), y + h * .74); });
  }
  if (p.note) { face(650, 34); g.fillStyle = ink('--lime'); words(g, p.note, PAD, top - 34, 40, 1); }
  stats.forEach(([label, figure], i) => { const x = PAD + i % cols * (ROOM / cols), y = top + Math.floor(i / cols) * tall, room = ROOM / cols - 24; face(600, drawn ? 28 : few ? 42 : 36); g.fillStyle = ink('--on-navy-mut'); g.fillText(label, x, y + 40, room); face(750, drawn ? 56 : few ? 160 : 96); g.fillStyle = ink('--on-navy'); g.fillText(figure, x, y + (drawn ? 104 : few ? 196 : 144), room); });
  return png(await done(), p.title);
}
export async function yearPicture(p: YearPicture): Promise<File> {
  const { g, ink, face, done } = await sheet(); face(600, 34); g.fillStyle = ink('--on-navy-mut'); words(g, p.title, PAD, 314, 40, 1);
  let size = 184; face(750, size); const unit = () => { const w = g.measureText(p.big[0]).width; g.save(); face(650, 60); const u = g.measureText(p.big[1]).width; g.restore(); return [w, u] as const; }; while (size > 80 && unit().reduce((a, b) => a + b, 20) > ROOM) { size -= 8; face(750, size); }
  const [w] = unit(); g.fillStyle = ink('--on-navy'); g.fillText(p.big[0], PAD, 510); face(650, 60); g.fillStyle = ink('--on-navy-mut'); g.fillText(p.big[1], PAD + w + 20, 510); face(500, 38); g.fillStyle = ink('--on-navy'); words(g, p.line, PAD, 592, 50);
  const most = Math.max(...p.months, 0), best = p.months.indexOf(most), slot = ROOM / 12, floor = 960, tall = 240;
  p.months.slice(0, 12).forEach((m, i) => { const h = m > 0 ? Math.max(8, m / most * tall) : 3, x = PAD + i * slot, top = most > 0 && i === best; g.fillStyle = ink(top ? '--lime' : '--dry'); g.beginPath(); g.roundRect(x + 9, floor - h, slot - 18, h, [Math.min(12, h / 2), Math.min(12, h / 2), 0, 0]); g.fill(); face(top ? 750 : 600, 30); g.fillStyle = ink(top ? '--on-navy' : '--on-navy-mut'); g.textAlign = 'center'; g.fillText('JFMAMJJASOND'[i]!, x + slot / 2, floor + 44); g.textAlign = 'left'; });
  p.rows.slice(0, 4).forEach(([label, figure, more], i) => { const y = 1070 + i * 122; g.fillStyle = ink('--dry'); g.fillRect(PAD, y, ROOM, 2); face(750, 46); g.textAlign = 'right'; g.fillStyle = ink('--on-navy'); g.fillText(figure, WIDE - PAD, y + 76); const room = ROOM - Math.min(ROOM / 2, g.measureText(figure).width) - 40; g.textAlign = 'left'; face(600, 34); g.fillText(label, PAD, y + (more ? 54 : 74), room); if (more) { face(500, 28); g.fillStyle = ink('--on-navy-mut'); g.fillText(more, PAD, y + 94, room); } });
  return png(await done(), p.title);
}
/** Call it straight from the tap: a browser lets a page share only then. `stopped`: they thought better of it. */
export async function giveAway(file: File, title: string): Promise<'shared' | 'saved' | 'stopped'> {
  if (navigator.canShare?.({ files: [file] })) try { await navigator.share({ files: [file], title }); return 'shared'; } catch (e) { if ((e as Error).name === 'AbortError') return 'stopped'; }
  const url = URL.createObjectURL(file), a = document.createElement('a'); a.href = url; a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 60e3); return 'saved';
}
