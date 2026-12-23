// What's behind the parts in money.tsx: an amount as people write one ("£1,200", "52p", "3.4k"), and a number that goes a step at a time. What a
// field says it understood is worked out from what it gives, so the two can't differ. Pure.
const LOCALE = 'en-GB', FINER = 4;

/** Null: nothing's written. 'unclear': something is, and it isn't an amount, so it can't be kept. */
export type Amount = number | null | 'unclear';
/** `price`: one of something, which may have parts of a penny. As everywhere in InFlite, an amount is whole small units (pence) and a price is in the main one (pounds). */
export interface Kind { currency: string; price?: boolean }

const known = new Map<string, { sign: string; places: number }>();
/** A currency's own sign, and how many places it goes to: £ and 2, ¥ and none. */
function currencyOf(code: string) {
  let c = known.get(code); if (c) return c;
  try { const f = new Intl.NumberFormat(LOCALE, { style: 'currency', currency: code, currencyDisplay: 'narrowSymbol' }); c = { sign: f.formatToParts(1).find((p) => p.type === 'currency')?.value ?? code, places: f.resolvedOptions().maximumFractionDigits ?? 2 }; } catch { c = { sign: code, places: 2 }; }
  known.set(code, c); return c;
}
const placesOf = (k: Kind) => currencyOf(k.currency).places + (k.price ? FINER : 0), mainOf = (v: number, k: Kind) => k.price ? v : v / 10 ** currencyOf(k.currency).places;

/** "1,200.50" as "1200.50", or null. With one or two figures after it a comma is a point, which is all some keypads have. */
function plain(t: string): string | null {
  if (!/\d/.test(t)) return null;
  if (/^(?:\d+|\d{1,3}(?:([, ])\d{3})(?:\1\d{3})*)?(?:\.\d*)?$/.test(t)) return t.replace(/[, ]/g, '');
  return /^(?:\d+|\d{1,3}(?:([. ])\d{3})(?:\1\d{3})*),\d{1,2}$/.test(t) ? t.replace(/[. ]/g, '').replace(',', '.') : null;
}
const tidy = (t: string) => t.normalize('NFKC').replace(/\s+/g, ' ').trim(), codes = () => { try { return Intl.supportedValuesOf('currency'); } catch { return []; } };

/** What was understood: the amount, how it's said, and when it's unclear what to do about it. */
export function read(typed: string, of: Kind): { value: Amount; said: string; why: string } {
  const { sign, places } = currencyOf(of.currency), un = (why: string) => ({ value: 'unclear' as const, said: '', why }); let t = tidy(typed), signed = false; if (!t) return { value: null, said: '', why: '' };
  const other = [...t.matchAll(/(?!¢)\p{Sc}/gu)].map((m) => m[0]).find((s) => s !== sign) ?? t.toUpperCase().match(/(?<![A-Z])[A-Z]{3}(?![A-Z])/g)?.find((c) => c !== of.currency && c !== sign.toUpperCase() && codes().includes(c)); if (other) return un(`This is in ${sign}, not ${other}.`);
  t = t.toLowerCase(); for (const own of [sign, of.currency].map((x) => x.toLowerCase())) { const had = t; if (t.startsWith(own)) t = t.slice(own.length).trim(); else if (t.endsWith(own)) t = t.slice(0, -own.length).trim(); signed ||= t !== had; }
  if (/^[-−(]/.test(t) || /^[-−(]/.test(tidy(typed))) return un('Write it without the minus.');
  const small = (of.currency === 'GBP' ? /^(.*\d\.?) ?(?:p|pence|penny)$/ : /^(.*\d\.?) ?(?:c|¢|cents?)$/).exec(t), large = /^(.*\d\.?) ?(k|m|thousand|million)$/.exec(t), shift = small ? -2 : large ? /^[kt]/.test(large[2]!) ? 3 : 6 : 0;
  const n = small && (signed || places !== 2) ? null : plain((small ?? large)?.[1] ?? t); if (n === null) return un(places ? 'Write it as a number, like 42.10.' : 'Write it as a number, like 1,200.');
  // (the point is moved in the words and not by a sum, so that no penny is lost to one)
  let [whole = '', parts = ''] = n.split('.'); if (shift < 0) { whole = whole.padStart(3, '0'); parts = whole.slice(shift) + parts.replace(/0+$/, ''); whole = whole.slice(0, shift); } else { parts = parts.padEnd(shift, '0'); whole += parts.slice(0, shift); parts = parts.slice(shift); }
  if (parts.length > placesOf(of)) {
    // (said of what was written: 52.4p has too many for pence, and 1.234567k for thousands)
    const most = placesOf(of) + shift, word = ['', 'One figure', 'Two figures', 'Three figures', 'Four figures', 'Five figures', 'Six figures', 'Seven figures'][most];
    return un(!most ? small ? of.currency === 'GBP' ? 'Write it in whole pence, like 52p.' : 'Write it in whole cents, like 52c.' : 'Write it as a whole number, like 1,200.' : word ? `${word} after the point at most${most === 2 ? ', like 42.10' : ''}.` : 'That has too many figures after the point.');
  }
  const main = Number(`${whole || 0}.${parts || 0}`); if (main > (of.price ? 1e9 : 1e12)) return un('That’s more than InFlite can keep.');
  const value = of.price ? main : Number(whole + parts.padEnd(places, '0')); return { value, said: amountSaid(value, of), why: '' };
}
/** "£1,200", "£42.10", and under a pound "52p" or, for a price, "52.4p". */
export function amountSaid(value: number, of: Kind): string {
  const { places } = currencyOf(of.currency), v = mainOf(value, of); if (of.currency === 'GBP' && v > 0 && v < 1) return `${Number((v * 100).toFixed(FINER))}p`;
  try { return new Intl.NumberFormat(LOCALE, { style: 'currency', currency: of.currency, currencyDisplay: 'narrowSymbol', minimumFractionDigits: Number.isInteger(v) ? 0 : places, maximumFractionDigits: placesOf(of) }).format(v); } catch { return `${Number(v.toFixed(placesOf(of)))} ${of.currency}`; }
}
/** An amount as someone would have typed it, which `read` takes back. */
export function typedOf(value: Amount, of: Kind): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) return ''; const { places } = currencyOf(of.currency), t = mainOf(value, of).toFixed(placesOf(of)), [whole, parts = ''] = t.split('.'), left = parts.replace(/0+$/, ''); return left ? `${whole}.${left.padEnd(places, '0')}` : whole!;
}

/* ---- a number, a step at a time ---- */
/** What it's of: "%", "years", or one and many when they're said differently, ["part", "parts"]. */
export type Unit = string | [one: string, many: string];
export const unitSaid = (n: number, unit: Unit = '') => typeof unit === 'string' ? unit : unit[n === 1 ? 0 : 1];
/** "3 parts", "−2.5%". */
export function numberSaid(n: number, unit?: Unit): string { const u = unitSaid(n, unit); return `${n < 0 ? '−' : ''}${new Intl.NumberFormat(LOCALE, { maximumFractionDigits: FINER }).format(Math.abs(n))}${u && !/^[%°]/.test(u) ? ' ' : ''}${u}`; }
/** "1,5", "−2.5%" and "3 parts" are numbers. Null when it isn't one, or isn't yet. */
export function numberFrom(typed: string, unit: Unit = ''): number | null {
  let t = tidy(typed).toLowerCase(); for (const u of [unit].flat().map((x) => x.toLowerCase()).sort((a, b) => b.length - a.length)) if (u && t.endsWith(u)) { t = t.slice(0, -u.length).trim(); break; }
  const less = /^[-−] ?/.exec(t), n = plain(less ? t.slice(less[0].length) : t); return n === null ? null : Number(Number(`${less ? '-' : ''}${n}`).toFixed(FINER)) + 0;
}
export interface Steps { step: number; min?: number; max?: number }
export const within = (n: number, { min = -Infinity, max = Infinity }: Steps) => Math.min(max, Math.max(min, n));
/** So many steps up or down. From between two steps, the first goes to the nearest one that way. */
export function stepped(from: number, by: number, s: Steps): number {
  const k = from / s.step, near = Math.round(k), at = Math.abs(k - near) < 1e-9 ? near : by > 0 ? Math.floor(k) : Math.ceil(k);
  return within(Number(((at + by) * s.step).toFixed(8)) + 0, s);
}
