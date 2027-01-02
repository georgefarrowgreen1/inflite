// What's over the whole screen, in a frame of its own or shown once, as the iPhone app draws it (./parts-whole.ts): each says what it's of (@inflite/ui/more/told.ts), and this sets it out. ./reads.ts asks for what's over a page, and ./reader.ts for what's in one.
// Pure, but for `over` and `within`, which hand over what's big.
import { toldOf, type MapOf, type Told } from '@inflite/ui/more/told.ts';
import type { Kept, MenuItem } from '@inflite/ui';
import { go } from '../router.ts';
import { letterBody } from '@inflite/ui/more/letter-body.ts';
import type { Does } from './made.ts';
import { openOut } from './out.ts';
import type { Act, Paper, Part } from './paper.ts';
import type { Ground, Seen } from './parts-whole.ts';
import { againBig, bigFilm, bigLetter, bigPic, letters as ready } from './whole-send.ts';

/** What's on the page hasn't changed, and what's to be said of it has. (./reads.ts hears it) */
const afresh = (): void => { document.dispatchEvent(new Event('change')); };
type Viewed = Extract<Told, { is: 'view' }>;
/** As many either side of the one they're at as are said: a chat can have thousands, and each that's come to says the next. */
const ROUND = 30;
/** How a picture or a film is handed over: its key, or for a film an address of InFlite's own. Nothing for one that can't be. */
export interface Hands { pic(src: string): string | undefined; film(src: string): string | undefined }
/** The ones round where they are, and only those beside it with anything to see: `hands` is asked for no more than three. */
export function seenOf(v: Pick<Viewed, 'items' | 'at'>, hands: Hands): Seen[] {
  return v.items.slice(Math.max(0, v.at - ROUND), v.at + ROUND + 1).map((x): Seen => {
    const near = Math.abs(v.items.indexOf(x) - v.at) < 2, film = x.kind === 'film', key = near && x.src ? film ? hands.film(x.src) : hands.pic(x.src) : undefined, state = x.state === 'lost' || x.state === 'away' ? x.state : near && x.src && !key ? 'lost' as const : undefined;
    return { id: x.id, title: x.name, ...(x.detail ? { text: x.detail } : {}), ...(key ? film ? { film: key } : { pic: key } : state ? { state } : {}), ...(x.shape ? { shape: Math.round(x.shape * 1000) / 1000 } : {}) };
  });
}
const LINE = 4000, STOPS = 240, r6 = (n: number) => Math.round(n * 1e6) / 1e6, pair = ([a, b]: readonly [number, number]): [number, number] => [r6(a), r6(b)];
/** A map's lines, no finer than can be seen, and what was so at no more places along the first than a finger can tell apart. Where one colour ends is always a point of it. */
export function groundOf(of: MapOf): Ground {
  const thin = (n: number, most: number, keep: number[] = []): number[] => { const step = Math.max(1, (n - 1) / (most - 1)), all = new Set<number>(keep); for (let i = 0; i < n - 1; i += step) all.add(Math.round(i)); if (n) all.add(n - 1); return [...all].sort((a, b) => a - b); };
  const its = of.lines.filter((l) => l.line.length > 1), all = its.reduce((n, l) => n + l.line.length, 0), /* (they share it: a paper has only so much room) */ share = (n: number) => Math.max(2, all > LINE ? Math.floor(LINE * n / all) : n);
  const lines = its.map((l) => { const n = l.line.length, pieces = (l.pieces ?? []).flatMap((p) => { const level = Number(/^effort([1-7])$/.exec(p.tone)?.[1]); return level ? [{ to: Math.min(n - 1, p.to), from: p.from, level }] : []; }).sort((a, b) => a.from - b.from), at = thin(n, share(n), pieces.flatMap((p) => [p.from, p.to])), where = new Map(at.map((i, k) => [i, k])); return { at, made: { line: at.map((i) => pair(l.line[i]!)), ...(pieces.length ? { runs: pieces.map((p): [number, number] => [where.get(p.to)!, p.level]) } : {}) } }; });
  const first = lines[0], stops = first && of.stop ? thin(first.at.length, STOPS).flatMap((k) => { const s = of.stop!(first.at[k]!); return s ? [{ i: k, title: s.title, ...(s.text ? { text: s.text } : {}) }] : []; }) : [];
  return { label: of.label, lines: lines.map((l) => l.made), ...(of.points?.length ? { ends: of.points.slice(0, 60).map((p) => ({ at: pair(p.at), is: p.kind === 'start' || p.kind === 'end' ? p.kind : 'place' as const, label: p.label })) } : {}), ...(of.key?.length ? { key: of.key } : {}), ...(stops.length ? { stops } : {}) };
}
/** What can be done with this one, in the corner. */
export function actsOf(all: MenuItem[], does: Does): Act[] { return all.map((i, n) => { const id = `view:do:${n}`; does[id] = () => i.onPick ? i.onPick() : i.href ? i.href.startsWith('/') ? go(i.href) : openOut(i.href) : undefined; return { id, label: i.label, ...(i.glyph ? { glyph: i.glyph } : {}) }; }); }
/** One that's made ready stays so while it's looked at: a page is read again at each thing that moves on it. */
export function readied(html: string, pictures: boolean): ReturnType<typeof letterBody> { const key = `${pictures ? 'p' : ''}:${html}`; let its = ready.get(key); if (!its) { its = letterBody(html, pictures); if (ready.size > 5) ready.delete(ready.keys().next().value!); ready.set(key, its); } return its; }
/** What was told of the part to keep, or nothing for what isn't one. */
export function keptOf(v: string | undefined): Kept | null { const n = (v ?? '').split(',').map(Number), [x, y, size, turn] = n; return n.length === 4 && n.every(Number.isFinite) && x! >= 0 && x! <= 1 && y! >= 0 && y! <= 1 && size! > 0 && size! <= 1 && [0, 1, 2, 3].includes(turn!) ? { x: x!, y: y!, size: size!, turn: turn as Kept['turn'] } : null; }
/** Only ever a web page: nothing else a letter has in it is followed from here. */
export const followable = (to: string | undefined): string | null => { if (!to || to.length > 4000 || !URL.canParse(to)) return null; const u = new URL(to); return (u.protocol === 'https:' || u.protocol === 'http:') && !u.username && !u.password && u.hostname.includes('.') ? u.href : null; };

/** What's over the page, where it's one of these. */
export function wholeOver(over: Element): { paper: Omit<Paper, 'at'>; does: Does } | null {
  const t = toldOf(over), does: Does = {}; if (!t) return null;
  if (t.is === 'view') {
    const on = t.items[t.at]; if (!on) return null; does.view = (id) => { const i = t.items.findIndex((x) => x.id === id); if (i >= 0 && i !== t.at) t.onAt(i); };
    does['view:again'] = (id) => { const x = t.items.find((y) => y.id === id); if (x?.src) againBig(x.src); t.onRetry(); afresh(); };
    return { paper: { title: on.name, look: 'plain', parts: [{ id: 'view', k: 'view', items: seenOf(t, { pic: bigPic, film: bigFilm }), at: on.id, ...(t.once ? { once: true as const } : {}) }], ...(t.actions.length ? { acts: actsOf(t.actions, does) } : {}) }, does };
  }
  return t.is === 'map' ? { paper: { title: t.title, look: 'plain', parts: [{ id: 'ground', k: 'ground', ...groundOf(t.of) }] }, does } : null;
}
/** Something in a page or a sheet that's one of these. `name` gives it an id of its own, and what's told by that. */
export function wholeIn(e: Element, name: (kind: string, called: string, does: (v?: string) => unknown, again?: () => unknown) => string): Part | null {
  if (e.hasAttribute('data-secret')) { const says = (q: string) => e.querySelector(q)?.textContent?.trim() ?? '', value = says('code'), text = says('p'), label = says(':scope > span'); return value ? { id: name('secret', label, () => {}), k: 'secret', label, value, ...(text ? { text } : {}) } : null; }
  const t = toldOf(e.matches('.i-crop-all') ? e.querySelector('.i-crop') ?? e : e); if (!t) return null;
  if (t.is === 'code') return { id: name('qr', t.label, () => {}), k: 'qr', label: t.label, value: t.value };
  if (t.is === 'crop') { const pic = bigPic(t.src); return pic ? { id: name('crop', t.label, (v) => { const k = keptOf(v); if (k) t.onChange(k); }, () => { againBig(t.src); afresh(); }), k: 'crop', label: t.label, pic } : null; }
  return t.is === 'letter' ? framedIn(t.html, t.label, t.images, name) : null;
}
/** Writing that's shown in the app's own frame for it, made safe first. Nothing for more than the app takes. */
export function framedIn(html: string, label: string, pictures: boolean, name: Parameters<typeof wholeIn>[1]): Part | null {
  const { body, own, night } = readied(html, pictures), key = bigLetter(body); if (!key) return null;
  const id = name('framed', label, (to) => { const safe = followable(to); if (safe) openOut(safe); }, () => { againBig(body); afresh(); });
  return { id, k: 'framed', label, key, ...(own ? { own: true as const } : {}), ...(night ? { night } : {}), ...(pictures ? { pictures: true as const } : {}) };
}
