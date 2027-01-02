// Who a payment was to: the name out of what a bank wraps round it, what's the same about it however it's written, and whether two are likely the same. Pure.
/** Without what can't be seen, and with one space where there were more. */
export const clean = (s: string) => s.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]+/g, ' ').replace(/\s+/g, ' ').trim();

/** Who it was to, out of what a bank wraps round it: "'1234 20DEC26 , TESCO STORES 3214 , LONDON GB" is Tesco Stores 3214. */
export function payeeOf(raw: string): string {
  let s = clean(raw.split('\t')[0]!).replace(/^'/, '').replace(/^\d{4} \d{2}[A-Z]{3}\d{2}\s*,?\s*(?:CD?\s*,\s*)?/, '').replace(/^(?:CARD PAYMENT TO|DIRECT DEBIT PAYMENT TO|BILL PAYMENT (?:VIA FASTER PAYMENT )?TO|FASTER PAYMENTS? (?:RECEIPT )?(?:TO|FROM)|STANDING ORDER (?:VIA FASTER PAYMENT )?TO|CREDIT FROM|BANK GIRO CREDIT REF)\s+/i, '');
  s = s.replace(/\s*\){3}\s*$/, '').replace(/\s+ON \d{1,2} [A-Z]{3}(?:\s+[A-Z]{3})?$/i, '').replace(/,?\s+(?:ON \d\d-\d\d-\d{4}|REFERENCE .*|REF[. :].*|MANDATE NO .*)$/i, '').replace(/\s+,.*$/, '').trim() || clean(raw);
  if (/[A-Z]{3}/.test(s) && s === s.toUpperCase()) s = s.toLowerCase().replace(/(^|[\s&/*.(-])([a-z])/g, (_, a: string, b: string) => a + b.toUpperCase()).replace(/\b(Uk|Bp|Ee|Hmrc|Dvla|Tv|Bt|Ikea|Hsbc|Tfl)\b/g, (w) => w.toUpperCase()).replace(/\bTFL\b/, 'TfL');
  return [...s].slice(0, 200).join('');
}
/** What's the same about a payee however a bank writes it. */
export const payeeKey = (s: string) => payeeOf(s).toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}]+/gu, '');

const NOISE = new Set(['the', 'and', 'ltd', 'plc', 'limited', 'bill', 'payment', 'direct', 'debit', 'card', 'com', 'www', 'services', 'service', 'group']);
export const words = (s: string) => new Set(s.toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '').split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 2 && !NOISE.has(w)));
/** One is the start of the other, and long enough to say something. */
export const runsOn = (x: string, y: string) => !!x && !!y && Math.min(x.length, y.length) >= 4 && (x.startsWith(y) || y.startsWith(x));
/** Whether two names are likely the same payee: one runs on from the other, or they share a telling word. */
export function alike(a: string, b: string): boolean { if (runsOn(payeeKey(a), payeeKey(b))) return true; const w = words(b); return [...words(a)].some((v) => w.has(v)); }
