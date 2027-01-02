// A page the iPhone app can't be given as it is: one that's too big goes a piece at a time, and one it wouldn't have is said again in the plainest way there is. Either way it's the page, and
// what's missing from it is said on it. Pure.
import type { Act, Paper, Part, Row, Said } from './paper.ts';
import { BEFORE, REST } from './stand-in.ts';

type Page = Omit<Paper, 'at'>;
type Loose = Record<string, unknown>;
const isPart = (x: unknown): x is Part => !!x && typeof x === 'object' && typeof (x as Loose).id === 'string' && typeof (x as Loose).k === 'string';
const sizeOf = (x: unknown): number => new TextEncoder().encode(JSON.stringify(x)).length + 1, sum = (all: number[]) => all.reduce((a, b) => a + b, 0);
const note = (id: string, text: string): Part => ({ id, k: 'say', quiet: true, text });

/* ---- too big ---- */
const DRAWN = ['drawn', 'model', 'chart', 'map'];
/** Without its drawings, wherever on it they are: they're what's largest, and the words say what matters. */
const undrawn = <T>(x: T): T => Array.isArray(x) ? x.filter((y) => !(isPart(y) && DRAWN.includes(y.k))).map(undrawn) as T : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, undrawn(v)])) as T : x;
const pieces = <T>(all: T[], n: number): T[][] => Array.from({ length: Math.ceil(all.length / n) }, (_, i) => all.slice(i * n, (i + 1) * n));
/** As much as is said at once of something long, in characters, and how many rows of a long list. */
const WORDS = 8000, ROWS = 40;
/** One part, as several that say the same between them. What's being written can only be read then: changed in pieces, the rest of it would be lost. */
function broken(p: Part): Part[] {
  if (p.k === 'list' && p.rows.length > ROWS && p.fold === undefined) return pieces(p.rows, ROWS).map((rows, i, all): Part => { const { title, end, ...rest } = p; return { ...rest, id: i ? `${p.id}~${i}` : p.id, rows, ...(title && !i ? { title } : {}), ...(end && i === all.length - 1 ? { end } : {}) }; });
  if (p.k === 'write') return [note(`${p.id}~why`, 'This is too long to change here. You can read all of it.'), ...said(p.id, p.lines.map((l) => l.says ?? (l.runs ?? []).map((r) => r.t).join('')).join('\n'))];
  if (p.k === 'say' && p.text.length > WORDS) return said(p.id, p.text); return [p];
}
function said(id: string, text: string): Part[] { const out: Part[] = []; for (let at = 0; at < text.length;) { let end = Math.min(text.length, at + WORDS); if (end < text.length) { const gap = Math.max(text.lastIndexOf('\n', end), text.lastIndexOf(' ', end)); if (gap > at) end = gap; } const bit = text.slice(at, end).trim(); if (bit) out.push({ id: `${id}~${out.length}`, k: 'say', text: bit }); at = end; } return out; }
/** What's always there, whichever piece of the page it is: where they write, and who it's with. */
const stays = (p: Part): boolean => p.k === 'field' || p.k === 'faces' && p.id === 'who' || p.k === 'acts' && p.id === 'add';
const row = (id: string, label: string): Part => ({ id, k: 'acts', acts: [{ id, label }] });
/** `room`: how many bytes the app would take. `nth`: which piece of it. Null when even its name's too much. */
export function smaller(page: Page, room: number, nth = 0): Page | null {
  const bare = undrawn(page), left = sizeOf(bare) !== sizeOf(page) ? [note('less:drawn', 'Its drawings are left out, as there’s so much here.')] : [], first: Page = { ...bare, parts: [...bare.parts, ...left] }; if (sizeOf(first) <= room) return first;
  const talk = bare.parts.find((p) => p.k === 'talk'); if (talk?.k === 'talk' && talk.items.length > 1) return newest(bare, talk, room, nth);
  // (each piece is as much as there's room for, and one thing that's too big by itself is said to be)
  const head = (own: Part[], n: number, more: boolean): Page => ({ ...bare, parts: [...(n ? [row(BEFORE, 'Show what came before')] : []), ...own, ...bare.parts.filter(stays), ...(more ? [row(REST, 'Show the rest')] : []), ...left] }), all: Part[][] = [[]], free = room - sizeOf(head([], 1, true)); let used = 0; if (free < 0) return null;
  const put = (p: Part, size = sizeOf(p)) => { if (used + size > free) { all.push([]); used = 0; } all.at(-1)!.push(p); used += size; };
  for (const p of bare.parts.filter((x) => !stays(x)).flatMap(broken)) put(sizeOf(p) > free ? note(`${p.id}~big`, 'One part of this is too long to show here.') : p);
  const some = all.filter((x) => x.length), n = Math.min(Math.max(nth, 0), some.length - 1), out = head(some[n] ?? [], Math.max(0, n), n < some.length - 1); return sizeOf(out) <= room ? out : null;
}
/** A conversation, from the newest: as many at once as there's room for, however far back they've gone. */
function newest(page: Page, talk: Extract<Part, { k: 'talk' }>, room: number, nth: number): Page | null {
  const of = (items: Said[], n: number, more: boolean): Page => ({ ...page, parts: page.parts.flatMap((p): Part[] => p !== talk ? [p] : [...(more ? [row(REST, 'Show earlier ones')] : []), { ...talk, items }, ...(n ? [row(BEFORE, 'Show later ones')] : [])]) }), free = room - sizeOf(of([], 1, true)), back = [...talk.items].reverse(), sizes = back.map(sizeOf);
  for (let many = back.length; many >= 1; many = Math.floor(many / 2)) { if (!pieces(sizes, many).every((x) => sum(x) <= free)) continue; const all = pieces(back, many).map((x) => x.reverse()), n = Math.min(Math.max(nth, 0), all.length - 1); return of(all[n]!, n, n < all.length - 1); } return null;
}

/* ---- refused ---- */
const words = (x: unknown): string | undefined => typeof x === 'string' ? x : undefined, isOn = (x: unknown): x is { id: string; on: boolean; off?: boolean } => !!x && typeof x === 'object' && typeof (x as Loose).id === 'string' && typeof (x as Loose).on === 'boolean';
/** Only those of `keys` that are words. */
const only = (x: Loose, ...keys: string[]): Loose => Object.fromEntries(keys.flatMap((k) => words(x[k]) === undefined ? [] : [[k, x[k]]]));
function act(a: Act): Act[] {
  if (!words(a.id) || !words(a.label)) return []; if (a.acts) return Array.isArray(a.acts) ? a.acts.flatMap(act) : [];
  const s = a.sure as Loose | undefined; /* (one that asks first always asks first, or isn't there) */ if (s && (!words(s.title) || !words(s.label))) return [];
  return [{ id: a.id, label: a.label, ...only(a as unknown as Loose, 'href', 'glyph'), ...(['go', 'plain', 'danger'].includes(a.kind ?? '') ? { kind: a.kind } : {}), ...(s ? { sure: only(s, 'title', 'detail', 'label') as unknown as NonNullable<Act['sure']> } : {}), ...(a.off === true ? { off: true } : {}) }];
}
const list = <T, U>(x: readonly T[] | undefined, f: (y: T) => U[]): U[] => Array.isArray(x) ? (x as T[]).filter((y) => !!y && typeof y === 'object').flatMap(f) : [];
const line = (r: Row): Row[] => words(r.id) === undefined || words(r.title) === undefined ? [] : [{ id: r.id, title: r.title, ...only(r as unknown as Loose, 'detail', 'end', 'href', 'press'), ...(isOn(r.tick) ? { tick: { id: r.tick.id, on: r.tick.on, ...(r.tick.off === true ? { off: true } : {}) } } : {}), ...(isOn(r.turn) ? { turn: { id: r.turn.id, on: r.turn.on, ...(r.turn.off === true ? { off: true } : {}) } } : {}) }];
const acts = (id: string, all: readonly Act[] | undefined): Part[] => { const some = list(all, act); return some.length ? [{ id: `${id}~acts`, k: 'acts', acts: some }] : []; };
const say = (id: string, text: unknown, more: { strong?: boolean; quiet?: boolean } = {}): Part[] => words(text)?.trim() ? [{ id, k: 'say', text: text as string, ...more }] : [];
function plain(p: Part): Part[] {
  if (!isPart(p)) return [];
  switch (p.k) {
    case 'say': return say(p.id, p.text); case 'note': return [...say(p.id, p.text), ...acts(p.id, p.acts)]; case 'acts': { const some = list(p.acts, act); return some.length ? [{ id: p.id, k: 'acts', acts: some }] : []; }
    case 'head': return [...say(p.id, p.text, { strong: true }), ...say(`${p.id}~says`, p.says), ...acts(p.id, p.acts)]; case 'none': return [...say(p.id, p.title, { strong: true }), ...say(`${p.id}~says`, p.text), ...acts(p.id, p.acts)];
    case 'list': { const rows = list(p.rows, line), end = p.end ? act(p.end)[0] : undefined; return rows.length ? [{ id: p.id, k: 'list', rows, ...only(p as unknown as Loose, 'title', 'fold'), ...(end ? { end } : {}) }] : []; }
    case 'figures': { const items = list(p.items, (x) => words(x.label) === undefined || words(x.value) === undefined ? [] : [{ label: x.label, value: x.value, ...only(x as unknown as Loose, 'detail') }]); return items.length ? [{ id: p.id, k: 'figures', items }] : []; }
    case 'field': return words(p.hint) === undefined || words(p.send) === undefined ? [] : [{ id: p.id, k: 'field', hint: p.hint, send: p.send, ...only(p as unknown as Loose, 'text') }];
    case 'talk': { const items = list(p.items, (x): Said[] => words(x.id) === undefined || typeof x.me !== 'boolean' || words(x.time) === undefined ? [] : [{ id: x.id, me: x.me, time: x.time, ...only(x as unknown as Loose, 'text', 'pic', 'day', 'state'), ...(x.who && words(x.who.id) !== undefined && words(x.who.name) !== undefined ? { who: { id: x.who.id, name: x.who.name } } : {}), ...(words(x.text) === undefined && words(x.pic) === undefined ? { text: 'This one couldn’t be shown here.' } : {}) }]); return items.length ? [{ id: p.id, k: 'talk', items, ...(p.more ? { more: act(p.more)[0] } : {}) } as Part] : []; }
    case 'fold': return [...say(p.id, p.label, { strong: true }), ...list(p.parts, plain)]; case 'card': return list(p.parts, plain);
    default: return [];
  }
}
/** The same page with only what any app can draw, each thing on it looked over, and a line that says there's less of it. Null when there's nothing left to say. */
export function plainer(page: Page): Page | null {
  const parts = list(page.parts, plain), some = list(page.acts, act); if (!parts.length) return null;
  return { title: words(page.title) ?? '', ...only(page as unknown as Loose, 'says'), look: 'plain', parts: [...parts, note('less:plain', 'Some of this couldn’t be shown here.')], ...(some.length ? { acts: some } : {}), ...(page.up && words(page.up.href) !== undefined && words(page.up.label) !== undefined ? { up: { href: page.up.href, label: page.up.label } } : {}) };
}
