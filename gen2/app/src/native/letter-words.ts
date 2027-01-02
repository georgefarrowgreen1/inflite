// A letter that came as a page of its own (an invitation, a newsletter), as its words for the iPhone app to draw: from the very copy the site's own "Just the words" is made from, so nothing
// of its looks, its scripts or what it would fetch comes with it. Its links say where they lead and are only followed when they're pressed. What's in it is somebody else's: it's only ever words. Pure.
import { tidy, type Leaf } from '@inflite/ui/more/mail-html.ts';
import type { Part, Run } from './paper.ts';

/** A picture in it. One the letter brought with it has its own address (`data:`). One from outside is only known where they've asked for its pictures. */
export interface Shown { src: string; says: string; wide: number; tall: number }
export interface Reading { /** the letter's own picture, on its way to the app by this key */ pic: (src: string) => string | undefined; /** what pressing it does: each has a name of its own */ out: (to: string, name: string) => string }
const unsafe = (s: string) => s.replace(/&(amp|lt|gt|quot);/g, (_, x: string) => ({ amp: '&', lt: '<', gt: '>', quot: '"' })[x]!);
/** What a picture that leads somewhere is called, where its letter doesn't say. */
export const LINK = 'A picture that’s a link';
/** Where each picture was, among the words: nothing anybody types. */
export const placeOf = (n: number): string => `\uE000${n}\uE001`;
const PLACE = /\uE000(\d+)\uE001/;
/** `root`: the letter, read and never drawn, with `placeOf` each of its pictures where it was. */
export function wordsOf(root: Leaf, pictures: Shown[], r: Reading): Part[] {
  const out: Part[] = [], away: Shown[] = []; let runs: Run[] = [], n = 0; const how = { b: 0, i: 0, quote: 0, lists: [] as { ordered: boolean; n: number }[], dot: '' }; let link = '', press = '';
  const shut = () => {
    while (runs.length && !runs[0]!.t.trim()) runs.shift(); while (runs.length && !runs.at(-1)!.t.trim()) runs.pop(); if (runs[0]) runs[0].t = runs[0].t.trimStart(); const last = runs.at(-1); if (last) last.t = last.t.trimEnd(); const its = runs; runs = []; const text = its.map((x) => x.t).join(''); if (!text) return;
    out.push({ id: `words:${n++}`, k: 'say', text, ...(its.some((x) => x.b || x.i || x.href || x.press) ? { runs: its } : {}), ...(how.dot ? { dot: how.dot } : {}), ...(how.quote ? { quote: true } : {}) }); how.dot = '';
  };
  const put = (t: string) => { const last = runs.at(-1), b = how.b > 0, i = how.i > 0, to = press ? { press } : link ? { href: link } : {}; if (last && !!last.b === b && !!last.i === i && last.press === (press || undefined) && last.href === (press ? undefined : link || undefined)) last.t += t; else runs.push({ t, ...(b ? { b } : {}), ...(i ? { i } : {}), ...to }); };
  const picture = (x: Shown | undefined) => {
    // (a dot nobody can see is there to tell its sender that it was opened, and has nothing to show)
    if (!x || x.wide <= 2 && x.wide > 0 || x.tall <= 2 && x.tall > 0) return; /* (one that's a link says so beside it, or a letter that's all pictures would lead nowhere) */ const leads = () => { if (press || link) put(x.says || LINK); }; if (!x.src.startsWith('data:')) { if (/^https?:/.test(x.src)) away.push(x); return leads(); } const key = r.pic(x.src); if (!key) return leads(); shut(); out.push({ id: `picture:${n++}`, k: 'image', pic: key, says: x.says, shape: x.wide && x.tall ? Math.round(x.wide / x.tall * 100) / 100 : 1.5 }); leads();
  };
  for (const [all, end, tag, to] of tidy(root).matchAll(/<(\/?)(\w+)(?: href="([^"]*)")?>|[^<]+/g)) {
    if (!tag) { const bits = unsafe(all!).split(new RegExp(PLACE, 'g')); bits.forEach((t, i) => { if (i % 2) picture(pictures[Number(t)]); else if (t) put(t); }); continue; }
    if (tag === 'b' || tag === 'i') how[tag] += end ? -1 : 1; else if (tag === 'br') put('\n');
    else if (tag === 'a') { link = press = ''; if (!end && to) { const where = unsafe(to), mail = /^mailto:([^?]+)/i.exec(where)?.[1]; if (mail) link = `/mail/new?to=${encodeURIComponent(safely(mail))}`; else press = r.out(where, `link:${n}:${runs.length}`); } }
    else if (tag === 'p') shut(); else if (tag === 'blockquote') { shut(); how.quote += end ? -1 : 1; }
    else if (tag === 'ul' || tag === 'ol') { shut(); if (end) how.lists.pop(); else how.lists.push({ ordered: tag === 'ol', n: 0 }); } else if (tag === 'li') { shut(); const at = how.lists.at(-1); if (!end && at) how.dot = at.ordered ? `${++at.n}.` : '•'; }
  }
  // (InFlite's page fetches nothing from anywhere else, so what's outside is opened where such things are)
  shut(); if (!out.length && !away.length) out.push({ id: 'words:none', k: 'say', text: 'There are no words in this message.', quiet: true });
  if (away.length) out.push({ id: 'pictures', k: 'list', title: away.length === 1 ? 'Its picture' : 'Its pictures', rows: away.slice(0, 24).map((x, i) => ({ id: `outside:${i}`, title: x.says || `Picture ${i + 1}`, detail: 'Opens in your browser', glyph: 'image', press: r.out(x.src, `outside:${i}`) })) }); return out;
}
const safely = (s: string) => { try { return decodeURIComponent(s); } catch { return s; } };
