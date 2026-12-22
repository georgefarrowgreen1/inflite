// HTML on its way to be read for its words and for what's booked, kept to what an ordinary page has in it.
import { dropBlocks, entities } from '../../../../email/src/spot.js';
import { htmlToText } from '../../../../email/src/quote.js';
import { MOST, tag } from './clean.ts';

/** Left out with everything inside, and what ends a line. (A page's head shows nothing else, and may have no end of its own.) */
const UNREAD = new Set(['script', 'style', 'title']), LINE = new Set(['p', 'div', 'tr', 'li', 'h1', 'h2', 'h3', 'h4', 'blockquote']);
/** What else begins and ends one. */
const ALSO = new Set(['h5', 'h6', 'ul', 'ol', 'dl', 'dt', 'dd', 'table', 'caption', 'section', 'article', 'header', 'footer', 'main', 'nav', 'aside', 'center', 'pre', 'hr', 'address', 'figure', 'figcaption', 'fieldset', 'legend', 'form', 'details', 'summary']);
/** Letters written by name: these are 192 to 255, in order, and the four English and its neighbours use besides. */
const LETTERS = new Map([...'Agrave Aacute Acirc Atilde Auml Aring AElig Ccedil Egrave Eacute Ecirc Euml Igrave Iacute Icirc Iuml ETH Ntilde Ograve Oacute Ocirc Otilde Ouml times Oslash Ugrave Uacute Ucirc Uuml Yacute THORN szlig agrave aacute acirc atilde auml aring aelig ccedil egrave eacute ecirc euml igrave iacute icirc iuml eth ntilde ograve oacute ocirc otilde ouml divide oslash ugrave uacute ucirc uuml yacute thorn yuml'.split(' ').map((n, i) => [n, String.fromCharCode(192 + i)] as const), ['OElig', 'Œ'], ['oelig', 'œ'], ['Scaron', 'Š'], ['scaron', 'š']]);
/** The same words with any letter that was written by its name written as itself. */
export const spelt = (s: string): string => s.replace(/&([a-z]{3,6});/gi, (all, n: string) => LETTERS.get(n) ?? all);
/** What a page says, without how it's laid out. It's gone through once, a tag at a time, and only its words and where its lines end go on to be read. */
export function inWords(html: string): string {
  const s = html.slice(0, MOST), after = (i: number) => { const e = s.indexOf('>', i); return e < 0 ? s.length : e + 1; }; let out = '', begun = false; const add = (words: string) => { out += spelt(words); begun ||= /\S/.test(words); };
  for (let at = 0; at < s.length;) {
    const lt = s.indexOf('<', at); if (lt < 0) { add(s.slice(at)); break; } add(s.slice(at, lt));
    if (s.startsWith('<!--', lt)) { const none = /^-?>/.exec(s.slice(lt + 4, lt + 6)); if (none) { at = lt + 4 + none[0].length; continue; } const re = /--!?>/g; re.lastIndex = lt + 4; at = re.exec(s) ? re.lastIndex : s.length; continue; }
    const closing = s[lt + 1] === '/', first = s[lt + (closing ? 2 : 1)] ?? ''; if (!/[a-z]/i.test(first)) { if (closing || first === '!' || first === '?') at = after(lt); else { add('&lt;'); at = lt + 1; } continue; }
    const t = tag(s, lt + (closing ? 2 : 1)); if (!t) break; at = t.at;
    // (a line that nothing's been written on isn't ended again by what begins the next)
    if (closing ? LINE.has(t.name) : t.name === 'br') { out += closing ? '</p>' : '<br>'; begun = false; } else if (LINE.has(t.name) || ALSO.has(t.name)) { if (begun) out += '<br>'; begun = false; } else if (t.name === 'td' || t.name === 'th') out += ' ';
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
