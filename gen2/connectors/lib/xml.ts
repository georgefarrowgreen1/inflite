// Just enough XML to read a WebDAV answer: elements by local name, whatever prefix the server chose. No DTDs, no
// entities but the five and numbers, so nothing in it can make this reach for anything else.
import { unescapeHtml } from './text.ts';
export interface El { name: string; /** as written: `name="VEVENT"` */ attrs: string; kids: El[]; text: string }
export function parseXml(s: string): El {
  const root: El = { name: '', attrs: '', kids: [], text: '' }, open = [root]; let i = 0;
  while (i < s.length) {
    const lt = s.indexOf('<', i), top = open.at(-1)!; if (lt < 0) break;
    if (lt > i) top.text += unescapeHtml(s.slice(i, lt));
    if (s.startsWith('<![CDATA[', lt)) { const end = s.indexOf(']]>', lt); if (end < 0) break; top.text += s.slice(lt + 9, end); i = end + 3; continue; }
    if (s.startsWith('<!--', lt)) { const end = s.indexOf('-->', lt); if (end < 0) break; i = end + 3; continue; }
    let gt = lt + 1, q = ''; for (; gt < s.length; gt++) { const c = s[gt]!; if (q) { if (c === q) q = ''; } else if (c === '"' || c === "'") q = c; else if (c === '>') break; }
    if (gt >= s.length) break; const tag = s.slice(lt + 1, gt); i = gt + 1;
    if (tag[0] === '?' || tag[0] === '!') continue;
    if (tag[0] === '/') { const n = local(tag.slice(1)), at = open.findLastIndex((e) => e.name === n); if (at > 0) open.length = at; continue; }
    const el: El = { name: local(tag), attrs: tag.replace(/^[^\s/>]+/, ''), kids: [], text: '' }; top.kids.push(el); if (!tag.endsWith('/') && open.length < 100) open.push(el);
  }
  return root;
}
const local = (tag: string) => (/^[^\s/>]+/.exec(tag)?.[0] ?? '').replace(/^.*:/, '').toLowerCase();
/** The first one down each step: at(answer, 'propstat', 'prop', 'getetag'). */
export const at = (e: El | undefined, ...path: string[]): El | undefined => path.reduce<El | undefined>((x, n) => x?.kids.find((k) => k.name === n), e);
export const all = (e: El | undefined, name: string): El[] => e ? e.kids.flatMap((k) => k.name === name ? [k] : all(k, name)) : [];
export const words = (e: El | undefined) => e?.text.trim() ?? '';
