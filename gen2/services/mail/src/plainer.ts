// HTML on its way to be read for its words and for what's booked, kept to what an ordinary page has in it.
import { dropBlocks, entities } from '../../../../email/src/spot.js';
import { htmlToText } from '../../../../email/src/quote.js';
import { MOST, tag } from './clean.ts';

/** Left out with everything inside, and what ends a line. */
const UNREAD = new Set(['script', 'style', 'head', 'title']), LINE = new Set(['p', 'div', 'tr', 'li', 'h1', 'h2', 'h3', 'h4', 'blockquote']);
/** What a page says, without how it's laid out. It's gone through once, a tag at a time, and only its words and where its lines end go on to be read. */
export function inWords(html: string): string {
  const s = html.slice(0, MOST), after = (i: number) => { const e = s.indexOf('>', i); return e < 0 ? s.length : e + 1; }; let out = '';
  for (let at = 0; at < s.length;) {
    const lt = s.indexOf('<', at); if (lt < 0) { out += s.slice(at); break; } out += s.slice(at, lt);
    if (s.startsWith('<!--', lt)) { const re = /--!?>/g; re.lastIndex = lt + 4; at = re.exec(s) ? re.lastIndex : s.length; continue; }
    const closing = s[lt + 1] === '/', first = s[lt + (closing ? 2 : 1)] ?? ''; if (!/[a-z]/i.test(first)) { if (first === '!' || first === '?') at = after(lt); else { out += '&lt;'; at = lt + 1; } continue; }
    const t = tag(s, lt + (closing ? 2 : 1)); if (!t) break; at = t.at;
    if (closing ? LINE.has(t.name) : t.name === 'br') out += closing ? '</p>' : '<br>';
    if (!closing && UNREAD.has(t.name)) { const re = new RegExp(`</${t.name}(?=[\\s/>])`, 'ig'); re.lastIndex = at; const end = re.exec(s); at = end ? after(end.index) : s.length; }
  }
  return htmlToText(out);
}

/** With no tag's name longer than any there is, no gap longer than any page has, and the end of a script and the like written out short. */
const plainer = (html: string): string => html.slice(0, MOST).replace(/\s+/g, (gap) => gap.length < 200 ? gap : gap.includes('\n') ? '\n\n' : ' ')
  .replace(/<(\/?)[a-z][^\s/><]{60,}/gi, '<$1x').replace(/<\/(script|style|head|title)(?=[\s/>])[^<>]*>?/gi, '</$1>');
/** The names one part of a booking may go by, and how many a page has in all. A real part has one or two, and a real page a few hundred. */
const NAMES = 20, IN_ALL = 4000;
/** Whether a page gives its parts more names than any booking has. The page is taken apart here as its reader (microdata, in spot.js) takes it apart. */
function crowded(html: string): boolean {
  if (!/\bitemscope\b/i.test(html)) return false; let page = '', from = 0, all = 0; const s = html.slice(0, 256 * 1024);
  for (let i; (i = s.indexOf('<!--', from)) !== -1;) { const end = s.indexOf('-->', i + 4); if (end === -1) break; page += s.slice(from, i); from = end + 3; }
  for (const m of dropBlocks(page + s.slice(from)).matchAll(/<\/?[a-zA-Z][\w:-]*((?:[^<>"']|"[^"]*"|'[^']*')*)>|[^<]+/g)) if (m[1] && /itemprop/i.test(m[1])) for (const a of m[1].matchAll(/([^\s=/"'<>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g)) {
    if (a[1]!.toLowerCase() !== 'itemprop') continue; const n = entities(a[2] ?? a[3] ?? a[4] ?? '').trim().split(/\s+/).length; if (n > NAMES || (all += n) > IN_ALL) return true;
  }
  return false;
}
/** A page on its way to the readers of what's booked, sent or owed. One with more names than any booking has is read for its words alone. */
export const forBookings = (html: string): string => { const s = plainer(html); return crowded(s) ? s.replace(/\bitemscope\b/gi, ' ') : s; };
