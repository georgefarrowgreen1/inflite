// Words with the addresses in them found, so that they can be made into links. They're someone else's words, so nothing
// else about them means anything, and however long they are they're gone over once.
export interface Bit { text: string; href?: string }
/** The longest thing taken for an address, and the most links made of one person's words. What's past either stays as words. */
const LONGEST = 2000, MOST = 1000;
/** Where an address really ends: a full stop after it isn't part of it, nor a bracket that was open before it. */
function endOf(s: string): number {
  let open = 0, end = s.length; for (const c of s) if (c === '(' || c === '[') open++; else if (c === ')' || c === ']') open--;
  for (; end; end--) { const c = s[end - 1]!; if ((c === ')' || c === ']') && open < 0) open++; else if (!'.,;:!?\'’'.includes(c)) break; } return end;
}
/** `mailTo` says where an email address leads; without it they're left as words. */
export function linked(text: string, mailTo?: (address: string) => string): Bit[] {
  const out: Bit[] = []; let at = 0, made = 0;
  for (const m of text.matchAll(/\bhttps?:\/\/[^\s<>"“”]+|(?<![\w.+-])[\w.+-]{1,64}@[\w-]{1,63}(?:\.[\w-]{1,63}){1,8}/gi)) {
    if (made === MOST) break; const s = m[0].slice(0, endOf(m[0])), web = /^https?:/i.test(s); if (web ? s.length > LONGEST || !URL.canParse(s) : !mailTo) continue;
    // (an address with somebody else's name before an @ goes where the name doesn't: it's left as words)
    if (web && /^https?:\/\/[^/?#]*@/i.test(s)) continue;
    if (m.index > at) out.push({ text: text.slice(at, m.index) }); out.push({ text: s, href: web ? s : mailTo!(s) }); at = m.index + s.length; made++;
  } if (at < text.length) out.push({ text: text.slice(at) }); return out;
}
