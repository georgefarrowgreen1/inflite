// What a note holds, apart from how it's kept or drawn: its words cleaned to what core keeps, two people's versions put
// together, what to send, going back a step, and a list's own changes. Pure, and the same for a sealed note as for any.
import type { Item, ItemData } from '@inflite/contract';
import type { Patch } from '@inflite/client';
import { lists } from '@inflite/client/clash.ts';
import { joinLines, linesOf, mergeHtml, paired } from '@inflite/client/words.ts';

export type Doc = Extract<Item, { type: 'document' }>;
export type Tick = NonNullable<ItemData['document']['checks']>[number];
/** What a person reads and writes, whether or not it's sealed. */
export interface Words { title: string; body: string; checks: Tick[] }
/** The most core takes. */
export const MOST = { body: 400_000, sealed: 440_000, checks: 500, line: 500, title: 500 } as const;

/* ---- cleaning ---- */
interface Tag { name: string; kids: Node[]; href?: string; src?: string; alt?: string }
type Node = Tag | string;
const VOID = new Set(['br', 'hr', 'img', 'input', 'meta', 'link', 'col', 'wbr', 'source', 'area', 'base', 'embed', 'param', 'track']), GONE = new Set(['script', 'style', 'head', 'title', 'template', 'noscript', 'svg', 'math', 'iframe', 'object', 'textarea', 'select', 'button', 'canvas', 'video', 'audio']);
const BLOCKS: Record<string, string> = { p: 'p', div: 'p', section: 'p', article: 'p', header: 'p', footer: 'p', main: 'p', aside: 'p', figure: 'p', figcaption: 'p', address: 'p', dd: 'p', dt: 'p', tr: 'p', caption: 'p', h1: 'h2', h2: 'h2', h3: 'h3', h4: 'h3', h5: 'h3', h6: 'h3', blockquote: 'blockquote', pre: 'pre', ul: 'ul', ol: 'ol', li: 'li', hr: 'hr' };
const INLINE: Record<string, string> = { b: 'strong', strong: 'strong', i: 'em', em: 'em', cite: 'em', u: 'u', ins: 'u', s: 's', strike: 's', del: 's', code: 'code', kbd: 'code', a: 'a', br: 'br', img: 'img' };
const NAMED: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0' };
export const unescaped = (s: string) => s.replace(/&(#x[0-9a-f]{1,6}|#\d{1,7}|[a-z]{2,6});/gi, (all, e: string) => { if (e[0] !== '#') return NAMED[e.toLowerCase()] ?? all; const n = e[1]!.toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : Number(e.slice(1)); return n > 0 && n <= 0x10ffff && (n < 0xd800 || n > 0xdfff) ? String.fromCodePoint(n) : ''; });
export const escaped = (s: string) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
/** An address a link may go to, or null. */
export function linkTo(s: string): string | null { const u = s.trim(); return /^(https?:\/\/|mailto:|tel:)[^\s"'<>\\\u0000-\u001f]+$/i.test(u) ? u : null; }
/** What someone types as an address: "example.com" and "maya@example.com" will do. */
export function typedLink(s: string): string | null { const t = s.trim(); return linkTo(t) ?? (/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(t) ? linkTo(`mailto:${t}`) : /^[\w-]+(\.[\w-]+)+([/?#]\S*)?$/.test(t) ? linkTo(`https://${t}`) : null); }
const FILE = /^\/v2\/files\/(itm_[A-Za-z0-9_-]{1,80})$/, INSIDE = /^data:image\/(?:png|jpeg|webp|gif);base64,[A-Za-z0-9+/]+=*$/;
export const fileAt = (id: string) => `/v2/files/${id}`;
/** The files whose pictures are in it. */
export const picturesIn = (body: string): string[] => [...new Set([...body.matchAll(/[<]img src="\/v2\/files\/(itm_[A-Za-z0-9_-]{1,80})"/g)].map((m) => m[1]!))];
/** The pictures that are inside it, as a sealed note's are. */
export const insideIn = (body: string): string[] => [...new Set([...body.matchAll(/[<]img src="(data:[^"]+)"/g)].map((m) => m[1]!))];

const IMG = '<' + 'img ', ANY = /[<]img (?:src="(?:data:)?[^"]*" )?alt="([^"]*)">/g;
export const pictureTag = (src: string, alt = '') => `${IMG}src="${escaped(src)}" alt="${escaped(alt)}">`;
/** What each picture in it is said to be, in order. */
export const altsIn = (body: string): string[] => [...body.matchAll(ANY)].map((m) => unescaped(m[1]!));
/** Only a sealed note has pictures inside it. */
export const withoutInside = (body: string) => body.replace(/[<]img src="data:[^>]*>/g, '');
export const swapped = (body: string, from: string, to: string) => body.replaceAll(`src="${from}"`, `src="${escaped(to)}"`);

const ATTR = /([a-z-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/gi;
/** Well-formed HTML (a browser's own innerHTML, or what core gave) as a tree of the tags a note has, and nothing else. */
function parsed(html: string): Tag {
  const root: Tag = { name: '', kids: [] }, open: { raw: string; at: Tag }[] = [{ raw: '', at: root }]; let from = 0, silent = '';
  const text = (to: number) => { if (!silent && to > from) open.at(-1)!.at.kids.push(unescaped(html.slice(from, to)).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u200b\u2060\ufeff]/g, '')); };
  for (const m of html.matchAll(/<!--[\s\S]*?(?:-->|$)|<(\/?)([a-z][a-z0-9:-]*)((?:"[^"]*"|'[^']*'|[^>"'])*)>/gi)) {
    text(m.index); from = m.index + m[0].length; if (!m[2]) continue; const raw = m[2].toLowerCase();
    if (silent) { if (m[1] && raw === silent) silent = ''; continue; } if (GONE.has(raw)) { if (!m[1]) silent = raw; continue; }
    if (m[1]) { const at = open.findLastIndex((x) => x.raw === raw); if (at > 0) open.length = at; continue; }
    const a: Record<string, string> = {}; for (const x of (m[3] ?? '').matchAll(ATTR)) a[x[1]!.toLowerCase()] = unescaped(x[2] ?? x[3] ?? x[4] ?? '');
    const into = open.at(-1)!.at; let at = into; const put = (t: Tag) => { at.kids.push(t); at = t; }, name = BLOCKS[raw] ?? INLINE[raw], { style = '' } = a;
    if (raw === 'td' || raw === 'th') into.kids.push(' ');
    if (raw === 'img') { const src = FILE.test(a.src ?? '') || INSIDE.test(a.src ?? '') ? a.src! : ''; if (src) into.kids.push({ name: 'img', kids: [], src, alt: (a.alt ?? '').trim().slice(0, 300) }); continue; }
    if (raw === 'a') { const href = linkTo(a.href ?? ''); if (href) put({ name: 'a', kids: [], href }); }
    // (some editors say bold with a <span>, and some wrap everything in a <b> that isn't)
    else if (name && !(name === 'strong' && /font-weight:\s*(?:normal|[1-4]00)/i.test(style))) put({ name, kids: [] });
    if (!BLOCKS[raw] && name !== 'strong' && /font-weight:\s*(?:bold|[6-9]00)/i.test(style)) put({ name: 'strong', kids: [] }); if (!BLOCKS[raw] && name !== 'em' && /font-style:\s*italic/i.test(style)) put({ name: 'em', kids: [] });
    if (!VOID.has(raw)) open.push({ raw, at });
  }
  text(html.length); return root;
}
const isBlock = (n: Node): n is Tag => typeof n !== 'string' && n.name in BLOCKS;
const hasBlock = (n: Node): boolean => typeof n !== 'string' && (n.name in BLOCKS || n.kids.some(hasBlock));
/** Words and what's round them, on one line. Marks round nothing go, and so do two of the same inside each other. */
function inline(kids: Node[], within: string[] = []): string {
  let out = ''; for (const n of kids) {
    if (typeof n === 'string') { out += escaped(within.includes('pre') ? n : n.replace(/[ \t\r\n]+/g, ' ')); continue; } if (n.name === 'br') { out += '<br>'; continue; } if (n.name === 'img') { out += pictureTag(n.src!, n.alt); continue; }
    const inner = inline(n.kids, [...within, n.name]); if (!inner) continue; if (!(n.name in INLINE_OUT) || within.includes(n.name)) { out += inner; continue; }
    out += n.name === 'a' ? `<a href="${escaped(n.href!)}">${inner}</a>` : `<${n.name}>${inner}</${n.name}>`;
  }
  return out;
}
const INLINE_OUT = { strong: 1, em: 1, u: 1, s: 1, code: 1, a: 1 };
const trimmed = (s: string) => s.replace(/^ +| +$/g, '').replace(/(?<!<br>)<br>$/, '');
/** Blocks inside something that only holds words, brought out to stand by themselves, each still in the marks it was in. */
function lifted(n: Tag): Node[] { if (!hasBlock(n)) return [n]; const out: Node[] = []; let run: Node[] = []; const end = () => { if (run.length) out.push({ ...n, kids: run }); run = []; }; for (const k of n.kids.flatMap((x) => typeof x === 'string' || isBlock(x) ? [x] : lifted(x))) { if (isBlock(k)) { end(); out.push(k.name in { ul: 1, ol: 1, hr: 1 } ? k : { ...k, kids: [{ ...n, kids: k.kids }] }); } else run.push(k); } end(); return out; }
function blocks(kids: Node[], as = 'p'): string {
  let out = '', run: Node[] = []; const line = (name: string, all: Node[]) => { const s = name === 'pre' ? inline(all, ['pre']) : trimmed(inline(all)); return s || name === 'p' ? `<${name}>${s || '<br>'}</${name}>` : ''; };
  const flush = () => { if (run.some((x) => typeof x !== 'string' || x.trim())) out += line(as, run); run = []; };
  for (const n of kids.flatMap((x) => typeof x === 'string' || isBlock(x) ? [x] : lifted(x))) {
    if (!isBlock(n)) { run.push(n); continue; } flush();
    if (n.name === 'hr') out += '<hr>';
    else if (n.name === 'ul' || n.name === 'ol') { const s = items(n); if (s) out += `<${n.name}>${s}</${n.name}>`; }
    else if (n.name === 'li') out += `<ul>${items({ name: 'ul', kids: [n] })}</ul>`;
    else if (n.kids.some(hasBlock)) out += blocks(n.kids, n.name); else out += line(n.name === 'p' ? as : n.name, n.kids);
  }
  flush(); return out;
}
function items(list: Tag): string {
  const out: string[] = []; for (const n of list.kids) {
    if (typeof n === 'string') { if (n.trim()) out.push(`<li>${trimmed(inline([n]))}</li>`); continue; }
    // (a list straight inside a list belongs to the thing before it)
    if (n.name === 'ul' || n.name === 'ol') { const s = items(n), sub = `<${n.name}>${s}</${n.name}>`; if (s) { if (out.length) out.push(out.pop()!.replace(/<\/li>$/, `${sub}</li>`)); else out.push(`<li>${sub}</li>`); } continue; }
    let words = '', under = ''; for (const k of n.name === 'li' ? n.kids.flatMap((x) => typeof x === 'string' || isBlock(x) ? [x] : lifted(x)) : [n]) if (typeof k !== 'string' && (k.name === 'ul' || k.name === 'ol')) { const s = items(k); if (s) under += `<${k.name}>${s}</${k.name}>`; } else if (isBlock(k)) { const s = trimmed(inline(k.kids)); if (s) words += `${words && !words.endsWith('<br>') ? '<br>' : ''}${s}`; } else words += inline([k]);
    out.push(`<li>${trimmed(words)}${under}</li>`);
  }
  return out.join('');
}
/** A note's words as they're kept: only the tags a note has, each line in a block, nothing at the end that's empty. Doing it twice changes nothing. */
export const tidy = (html: string): string => joinLines([blocks(parsed(html).kids)]).replace(/(?:<p><br><\/p>)+$/, '').replaceAll('\u00a0', '&nbsp;').replace(/(?<=[^\s>]|<\/(?:strong|em|u|s|code|a)>)&nbsp;(?=[^\s&<]|<(?:strong|em|u|s|code|a)\b)/g, ' ');
/** Plain words as a note's: a blank line begins a paragraph. */
export const fromText = (s: string): string => tidy(s.replace(/\r\n?/g, '\n').trim().split(/\n{2,}/).map((p) => `<p>${escaped(p).replaceAll('\n', '<br>')}</p>`).join(''));
/** What it says, without the tags: for finding something in it, and for the line under a sealed note's name. */
export const plainOf = (html: string): string => unescaped(html.replace(/<(?:\/?(?:p|div|h[1-6]|li|ul|ol|blockquote|pre)|br|hr)\b[^>]*>/gi, '\n').replace(/<[^>]*>/g, '')).replace(/[ \t\u00a0]+/g, ' ').replace(/ ?\n[ \n]*/g, '\n').trim();

/* ---- keeping ---- */
export const nothing: Words = { title: '', body: '', checks: [] };
/** An open item's words. A sealed one's come from openSealed() instead, through cleaned(). */
export const wordsOf = (i: Doc): Words => cleaned({ title: i.title, body: i.data.body, checks: i.data.checks });
export const cleaned = (n: { title: string; body?: string; checks?: Tick[] }): Words => ({ title: n.title, body: tidy(n.body ?? ''), checks: n.checks ?? [] });
const alike = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
export const sameWords = (a: Words, b: Words): boolean => a.title === b.title && a.body === b.body && alike(a.checks, b.checks);
/** Two versions of a note that both began as `was`. `clash`: they both changed the same line, and `words` has this device's. */
export function joined(was: Words, mine: Words, theirs: Words): { words: Words; clash: boolean } {
  const body = mine.body === was.body ? theirs.body : theirs.body === was.body ? mine.body : mergeHtml(was.body, mine.body, theirs.body);
  return { clash: body === null, words: { title: mine.title === was.title ? theirs.title : mine.title, body: body ?? mine.body, checks: alike(mine.checks, was.checks) ? theirs.checks : alike(theirs.checks, was.checks) ? mine.checks : lists(was.checks, mine.checks, theirs.checks) as Tick[] } };
}
/** What to send to make `was` into `now`; null when nothing's different. For a note that isn't sealed. */
export function patchFor(was: Words, now: Words): Patch | null {
  const p: Patch = {}, data: Record<string, unknown> = {}; if (was.title !== now.title) p.title = now.title; if (was.body !== now.body) data.body = now.body || null; if (!alike(was.checks, now.checks)) data.checks = now.checks;
  if (Object.keys(data).length) p.data = data; return Object.keys(p).length ? p : null;
}
/** Why it can't be kept as it is, or null. */
export function tooBig(w: Words, sealed: boolean): string | null {
  if (sealed ? new TextEncoder().encode(JSON.stringify(w)).length > MOST.sealed : w.body.length > MOST.body) return sealed ? 'This is more than one sealed note can hold, so the newest of it isn’t saved yet. Take a picture out, or carry on in another note.' : 'This is more than one note can hold, so the newest of it isn’t saved yet. Carry on in another note.';
  return w.checks.length > MOST.checks ? `A list holds up to ${MOST.checks} things. Take some out, and the rest will be saved.` : null;
}
/** The one line worth showing under its name. */
export function gistOf(w: Words): string { const done = w.checks.filter((c) => c.done).length; return w.checks.length && !w.body ? done === w.checks.length ? 'All done' : `${done} of ${w.checks.length} done` : plainOf(w.body).split('\n')[0] ?? ''; }

/* ---- where the cursor is ---- */
/** A line of the note, and how many characters along it. */
export interface Caret { line: number; at: number }
/** The same place once the note has changed round it. */
export function movedCaret(was: string, now: string, c: Caret): Caret {
  const b = linesOf(now), to = paired(linesOf(was), b), end = Math.max(0, b.length - 1); if (!to) return { line: Math.min(c.line, end), at: c.at }; let up = Math.min(c.line, to.length - 1); while (up >= 0 && to[up]! < 0) up--;
  return { line: Math.min(end, up < 0 ? c.line : to[up]! + c.line - up), at: c.at };
}

/* ---- going back a step ---- */
interface Step { words: Words; caret: Caret | null }
/** The steps taken since a note was opened. Typing that runs on is one step. */
export function steps(first: Words, most = 200) {
  let back: Step[] = [], on: Step[] = [], now: Step = { words: first, caret: null }, last = 0, kind = '';
  return {
    canBack: () => back.length > 0, canOn: () => on.length > 0,
    /** `run`: what sort of change it was; the same sort again within a second or so is the same step */
    took(words: Words, caret: Caret | null, run: string, at: number) { if (sameWords(words, now.words)) { now.caret = caret; return; } if (run !== kind || !run || at - last > 1200) { back.push(now); if (back.length > most) back.shift(); } on = []; now = { words, caret }; kind = run; last = at; },
    back(): Step | null { const s = back.pop(); if (!s) return null; on.push(now); now = s; kind = ''; return s; },
    on(): Step | null { const s = on.pop(); if (!s) return null; back.push(now); now = s; kind = ''; return s; },
    /** Someone else's change came in: it's under every step, so that going back never takes theirs away. */
    under(theirs: Words) { const was = now.words, over = (s: Step): Step[] => { const j = joined(was, s.words, theirs); return j.clash ? [] : [{ ...s, words: j.words }]; }; back = back.flatMap(over); on = on.flatMap(over); now = { ...now, words: theirs }; kind = ''; },
  };
}

/* ---- a list ---- */
const line = (s: string) => s.replace(/\s+/g, ' ').slice(0, MOST.line);
export const ticked = (all: Tick[], id: string, done: boolean): Tick[] => all.map((c) => c.id === id ? { ...c, done } : c);
export const retold = (all: Tick[], id: string, text: string): Tick[] => all.map((c) => c.id === id ? { ...c, text: line(text) } : c);
export const without = (all: Tick[], id: string): Tick[] => all.filter((c) => c.id !== id);
/** Things put in after `id`, or at the end of what's still to do: one for each line of what was typed or pasted. */
export function added(all: Tick[], after: string | null, texts: string[], id: () => string): { checks: Tick[]; last: string | null } {
  const some = texts.map((t) => ({ id: id(), text: line(t), done: false })).slice(0, Math.max(0, MOST.checks - all.length)), i = after === null ? -1 : all.findIndex((c) => c.id === after); return { checks: i < 0 ? [...all, ...some] : [...all.slice(0, i + 1), ...some, ...all.slice(i + 1)], last: some.at(-1)?.id ?? null };
}
/** The lines of something pasted, without the bullets, numbers and boxes it may have come with. */
export const linesFrom = (text: string): string[] => text.split(/\r?\n/).map((l) => l.replace(/^\s*(?:[-*•◦‣]\s+(?:\[[ xX]?\]\s+)?|\[[ xX]?\]\s+|\d{1,3}[.)]\s+)/, '').trim()).filter(Boolean);
/** One of the things still to do, moved to another place among them. The done ones stay where they were. */
export function movedTo(all: Tick[], id: string, to: number): Tick[] {
  const left = all.filter((c) => !c.done), from = left.findIndex((c) => c.id === id); if (from < 0) return all; const [it] = left.splice(from, 1); left.splice(Math.max(0, Math.min(to, left.length)), 0, it!); let n = 0; return all.map((c) => c.done ? c : left[n++]!);
}
