// Words with the addresses in them found, so that they can be made into links. They're someone else's words, so nothing
// else about them means anything.
const many = (s: string, what: RegExp) => s.match(what)?.length ?? 0;
export interface Bit { text: string; href?: string }
/** `mailTo` says where an email address leads; without it they're left as words. A full stop after an address isn't part of it, nor a bracket that was open before it. */
export function linked(text: string, mailTo?: (address: string) => string): Bit[] {
  const out: Bit[] = []; let at = 0;
  for (const m of text.matchAll(/\bhttps?:\/\/[^\s<>"“”]+|[\w.+-]+@[\w-]+(?:\.[\w-]+)+/gi)) {
    let s = m[0].replace(/[.,;:!?'’]+$/, ''); while (/[)\]]$/.test(s) && many(s, /[)\]]/g) > many(s, /[(\[]/g)) s = s.slice(0, -1).replace(/[.,;:!?]+$/, ''); const web = /^https?:/i.test(s); if (web ? !URL.canParse(s) : !mailTo || s.length > 320) continue;
    if (m.index > at) out.push({ text: text.slice(at, m.index) }); out.push({ text: s, href: web ? s : mailTo!(s) }); at = m.index + s.length;
  } if (at < text.length) out.push({ text: text.slice(at) }); return out;
}
