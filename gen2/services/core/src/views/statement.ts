// Reads a bank statement: CSV as the UK's banks lay it out, OFX, QIF, and Santander's text file. Pure. Nothing is
// assumed about which bank it is: the headings, the way dates are written and the sign of money are worked out from the
// file itself. What a cell says is only ever text; a payee that looks like a formula or markup stays the words it is.
import { Refused } from '@inflite/contract';
import { addDays, isDay } from './when.ts';

export interface Payment { date: string; /** minor units; negative is money out */ amount: number; currency: string; payee: string; /** the bank's own id for it */ id?: string; category?: string }
export interface Statement { kind: 'csv' | 'ofx' | 'qif' | 'text'; rows: Payment[]; /** lines that should have been payments and couldn't be read */ skipped: number; balance?: { amount: number; currency: string; day: string } }
interface Options { currency: string; /** today, where the person is */ today: string }

const cannot = (say: string) => new Refused('cannot', say, { field: 'text' });
const clean = (s: string) => s.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]+/g, ' ').replace(/\s+/g, ' ').trim();

/* ---- money ---- */
const digitsOf = (currency: string) => { try { return new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions().maximumFractionDigits ?? 2; } catch { return 2; } };
/** What a bank puts after an amount to say which way it went. The D of USD isn't one. */
const MARK = /(?<=[\d).+-]|[\d).+-][A-Z]{3})(CR|DR|C|D)$/, REAL = new Set(Intl.supportedValuesOf('currency')), SIGNS: Record<string, string[]> = { '£': ['GBP'], '€': ['EUR'], $: ['USD', 'AUD', 'CAD', 'HKD', 'NZD', 'SGD'], '¥': ['JPY', 'CNY'] };
/** The currency an amount says it's in, by its code or its sign; null when it doesn't say. "$" is `own` when that's one of the dollars. */
export function currencyOf(text: string, own: string): string | null {
  const s = text.replace(/[\s\u00a0\u202f]/g, '').toUpperCase().replace(MARK, ''), m = /^[+-]?\(?[+-]?([A-Z]{3})(?=[\d.,+(-])|(?<=[\d.,)+-])([A-Z]{3})\)?$/.exec(s), code = m && (m[1] ?? m[2]!); if (code && REAL.has(code)) return code;
  const sign = /[£€$¥]/.exec(s), all = sign && SIGNS[sign[0]]!; return all && /\d/.test(s) ? all.includes(own) ? own : all[0]! : null;
}
/** "£1,234.56", "(12.00)", "12,50-", "1.234,56 DR" as minor units, exactly; null when it isn't an amount. `comma`: this file writes 12,50. */
export function amountOf(text: string, digits = 2, comma = false): number | null {
  let s = text.replace(/[\s\u00a0\u202f'’]/g, '').replace(/[−–]/g, '-').toUpperCase(); if (!s) return null;
  let minus = false; const out = MARK.exec(s); if (out) { minus = out[1]![0] === 'D'; s = s.slice(0, -out[1]!.length); }
  if (/^\(.*\)$/.test(s)) { minus = !minus; s = s.slice(1, -1); }
  // (a £ from another alphabet arrives as Â£, or as a mark for something unreadable)
  s = s.replace(/^([+-]?)(?:Â?[£€$¥]|\ufffd|[A-Z]{3})([+-]?)/, '$1$2').replace(/(?:[£€$¥]|[A-Z]{3})$/, '');
  if (/^[+-]/.test(s)) { if (s[0] === '-') minus = !minus; s = s.slice(1); } else if (/[+-]$/.test(s)) { if (s.endsWith('-')) minus = !minus; s = s.slice(0, -1); }
  if (!/^\d[\d.,]*$|^[.,]\d+$/.test(s)) return null;
  const dot = s.lastIndexOf('.'), com = s.lastIndexOf(','), mark = dot >= 0 && com >= 0 ? Math.max(dot, com) : com >= 0 ? (comma || !/^\d{1,3}(,\d{3})+$/.test(s) ? com : -1) : dot >= 0 && !(comma && /^\d{1,3}(\.\d{3})+$/.test(s)) ? dot : -1;
  const front = mark < 0 ? s : s.slice(0, mark), part = mark < 0 ? '' : s.slice(mark + 1); if (/[.,]/.test(front) && !/^\d{1,3}(?:([.,])(?:\d{2,3}\1)*\d{3})$/.test(front)) return null;
  const whole = front.replace(/[.,]/g, '');
  const n = Number((whole || '0') + part.slice(0, digits).padEnd(digits, '0')) + (Number(part[digits] ?? 0) >= 5 ? 1 : 0);
  return Number.isSafeInteger(n) ? minus && n ? -n : n : null;
}
const isComma = (cells: string[]) => { const s = cells.map((c) => c.replace(/[^\d.,]/g, '')); return s.some((c) => /,\d{1,2}$/.test(c)) && !s.some((c) => /\.\d{1,2}$/.test(c)); };

/* ---- dates ---- */
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
type Order = 'dmy' | 'mdy';
const made = (y: string, m: number, d: string) => { const s = `${y.length === 2 ? `20${y}` : y}-${String(m).padStart(2, '0')}-${d.padStart(2, '0')}`; return isDay(s) ? s : null; };
const NUMBERS = /^(\d{1,2})[/.-](\d{1,2})[/.'-]\s?(\d{4}|\d{2})(?!\d)/;
export function dateOf(text: string, order: Order = 'dmy'): string | null {
  const s = clean(text).replace(/^(mon|tue|wed|thu|fri|sat|sun)[a-z]*,?\s+/i, ''); let m = /^(\d{4})[/.-](\d{1,2})[/.-](\d{1,2})(?!\d)/.exec(s); if (m) return made(m[1]!, Number(m[2]), m[3]!);
  m = /^(\d{4})(\d\d)(\d\d)(?!\d{3,}$)/.exec(s); if (m && Number(m[2]) <= 12) return made(m[1]!, Number(m[2]), m[3]!);
  m = NUMBERS.exec(s); if (m) return order === 'dmy' ? made(m[3]!, Number(m[2]), m[1]!) : made(m[3]!, Number(m[1]), m[2]!);
  m = /^(\d{1,2})(?:st|nd|rd|th)?[\s-]*([a-z]{3,9})\.?[\s,-]*(\d{4}|\d{2})(?!\d)/i.exec(s); if (m) { const i = MONTHS.indexOf(m[2]!.slice(0, 3).toLowerCase()); return i < 0 ? null : made(m[3]!, i + 1, m[1]!); }
  m = /^([a-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})/i.exec(s); if (m) { const i = MONTHS.indexOf(m[1]!.slice(0, 3).toLowerCase()); return i < 0 ? null : made(m[3]!, i + 1, m[2]!); }
  return null;
}
/** Which way round this file writes its dates. Any date past the 12th settles it. If none does it's day first, unless that puts payments in the future and the other way doesn't. */
export function orderOf(dates: string[], today: string): Order {
  const all = dates.flatMap((d) => { const m = NUMBERS.exec(clean(d)); return m ? [[Number(m[1]), Number(m[2])]] : []; }), day = all.some(([a]) => a! > 12), month = all.some(([, b]) => b! > 12);
  if (day && month) throw cannot('The dates in that file are written two different ways, so it can’t be read safely.');
  if (day || month) return day ? 'dmy' : 'mdy';
  const limit = addDays(today, 7), late = (o: Order) => dates.some((d) => (dateOf(d, o) ?? '') > limit); return late('dmy') && !late('mdy') ? 'mdy' : 'dmy';
}

/* ---- payees ---- */
/** Who it was to, out of what a bank wraps round it: "'1234 20DEC26 , TESCO STORES 3214 , LONDON GB" is Tesco Stores 3214. */
export function payeeOf(raw: string): string {
  let s = clean(raw.split('\t')[0]!).replace(/^'/, '').replace(/^\d{4} \d{2}[A-Z]{3}\d{2}\s*,?\s*(?:CD?\s*,\s*)?/, '').replace(/^(?:CARD PAYMENT TO|DIRECT DEBIT PAYMENT TO|BILL PAYMENT (?:VIA FASTER PAYMENT )?TO|FASTER PAYMENTS? (?:RECEIPT )?(?:TO|FROM)|STANDING ORDER (?:VIA FASTER PAYMENT )?TO|CREDIT FROM|BANK GIRO CREDIT REF)\s+/i, '');
  s = s.replace(/\s*\){3}\s*$/, '').replace(/\s+ON \d{1,2} [A-Z]{3}(?:\s+[A-Z]{3})?$/i, '').replace(/,?\s+(?:ON \d\d-\d\d-\d{4}|REFERENCE .*|REF[. :].*|MANDATE NO .*)$/i, '').replace(/\s+,.*$/, '').trim() || clean(raw);
  if (/[A-Z]{3}/.test(s) && s === s.toUpperCase()) s = s.toLowerCase().replace(/(^|[\s&/*.(-])([a-z])/g, (_, a: string, b: string) => a + b.toUpperCase()).replace(/\b(Uk|Bp|Ee|Hmrc|Dvla|Tv|Bt|Ikea|Hsbc|Tfl)\b/g, (w) => w.toUpperCase()).replace(/\bTFL\b/, 'TfL');
  return [...s].slice(0, 200).join('');
}
/** What's the same about a payee however a bank writes it. */
export const payeeKey = (s: string) => payeeOf(s).toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}]+/gu, '');

/* ---- the balance ---- */
/** What was left after a payment, in the order the file has them. */
interface Left { day: string; amount: number; /** the payment itself */ by: number }
/** The last word on the balance, which is at the newest end. With one day at both ends the sums say which that is: each balance is the one before it and its own payment. When they don't, it's the last, or the first when `top`. */
function latest(all: Left[], top = false): Left {
  const first = all[0]!, last = all[all.length - 1]!; if (first.day !== last.day) return first.day > last.day ? first : last;
  let up = 0, down = 0; for (let i = 1; i < all.length; i++) { const a = all[i - 1]!, b = all[i]!; if (a.amount + b.by === b.amount) down++; if (b.amount + a.by === a.amount) up++; } return up > down || (up === down && top) ? first : last;
}

/* ---- csv ---- */
/** Rows of cells: quotes, doubled quotes, line breaks inside them, and any of the usual separators. */
export const COLUMNS = 200; // (no bank's file has more, and every one of them is looked at)
export function cells(text: string, by: string): string[][] {
  const rows: string[][] = []; let row: string[] = [], cell = '', quoted = false, any = false, i = 0;
  const end = () => { if (row.length < COLUMNS) row.push(cell); cell = ''; any = false; }, line = () => { end(); if (row.some((c) => c.trim())) rows.push(row); row = []; };
  for (; i < text.length; i++) {
    const c = text[i]!;
    if (quoted) { if (c !== '"') { cell += c; any = true; } else if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false; }
    else if (c === '"' && !any) { quoted = true; cell = ''; } else if (c === by) end(); else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; line(); } else { cell += c; any ||= !!c.trim(); }
  }
  if (cell || row.length) line(); return rows;
}
const separator = (text: string) => { const top = text.slice(0, 20000).split(/\r\n|\r|\n/).filter((l) => l.trim()).slice(0, 25); return [',', ';', '\t', '|'].map((by) => { const n = top.map((l) => cells(l, by)[0]?.length ?? 0).filter((x) => x > 1), most = Math.max(0, ...n); return { by, score: n.filter((x) => x === most).length * Math.min(most, 6) }; }).sort((a, b) => b.score - a.score)[0]!.by; };
const HEAD = {
  date: ['transaction date', 'date', 'completed date', 'date of transaction', 'posting date', 'posted date', 'value date', 'started date', 'created'], amount: ['amount', 'value', 'transaction amount', 'net amount'],
  out: ['paid out', 'money out', 'debit amount', 'debit', 'debits', 'out', 'withdrawn', 'withdrawal', 'withdrawals', 'payments', 'amount out', 'spent'], in: ['paid in', 'money in', 'credit amount', 'credit', 'credits', 'in', 'deposit', 'deposits', 'receipts', 'amount in', 'received'],
  payee: ['name', 'counter party', 'counterparty', 'merchant name', 'merchant', 'payee', 'payee name', 'transaction description', 'description', 'details', 'transaction details', 'narrative', 'memo', 'reference', 'transaction type', 'type', 'subcategory'],
  id: ['transaction id', 'transferwise id', 'wise id', 'fitid', 'id'], currency: ['currency', 'currency code'], state: ['state', 'status'], fee: ['fee'], category: ['category', 'spending category'], balance: ['balance', 'running balance', 'account balance', 'available balance'], way: ['debit/credit', 'credit/debit', 'dr/cr', 'cr/dr', 'direction'], first: ['started date'],
};
type Head = keyof typeof HEAD;
/** What a heading means, and the money it's in: "Amount (GBP)". */
const plainHead = (s: string) => { const h = clean(s).toLowerCase().replace(/_/g, ' '), m = /^(.*?)\s*[([]?\b(gbp|eur|usd|£|€|\$)[)\]]?$/.exec(h.replace(/\s*\((?:£)\)$/, ' (gbp)')); return m && m[1] ? { name: m[1].trim(), currency: { '£': 'GBP', '€': 'EUR', $: 'USD' }[m[2]!] ?? m[2]!.toUpperCase() } : { name: h, currency: undefined }; };
interface Columns { at: Partial<Record<Head, number[]>>; currency?: string }
function columnsOf(row: string[]): Columns | null {
  const names = row.map(plainHead), at: Columns['at'] = {}; for (const k of Object.keys(HEAD) as Head[]) { const found = HEAD[k].flatMap((n) => names.flatMap((x, i) => x.name === n ? [i] : [])); if (found.length) at[k] = found; }
  return at.date && (at.amount || at.out || at.in) ? { at, currency: names[(at.amount ?? at.out ?? at.in)![0]!]!.currency } : null;
}
/** No headings (HSBC gives none): one column is always a date, the widest words are who, and the first money is how much. */
function guess(rows: string[][]): Columns | null {
  const some = rows.slice(0, 50), width = Math.max(...some.map((r) => r.length)), share = (i: number, ok: (s: string) => boolean) => some.filter((r) => ok(r[i] ?? '')).length / some.length, all = Array.from({ length: width }, (_, i) => i);
  const date = all.find((i) => share(i, (s) => dateOf(s, 'dmy') !== null || dateOf(s, 'mdy') !== null) === 1); if (date === undefined) return null;
  const sums = all.filter((i) => i !== date && share(i, (s) => /\d/.test(s) && !dateOf(s) && amountOf(s) !== null) === 1), words = all.filter((i) => i !== date && !sums.includes(i)).sort((a, b) => some.reduce((n, r) => n + (r[b]?.length ?? 0) - (r[a]?.length ?? 0), 0));
  return sums.length && words.length ? { at: { date: [date], amount: [sums[0]!], payee: words, ...(sums[1] === undefined ? {} : { balance: [sums[1]] }) } } : null;
}
function readCsv(text: string, o: Options): Statement {
  const all = cells(text, separator(text)); let top = all.slice(0, 40).findIndex((r) => columnsOf(r)), cols = top >= 0 ? columnsOf(all[top]!) : null; if (!cols) { top = -1; cols = all.length ? guess(all) : null; }
  if (!cols) throw cannot('That doesn’t look like a bank statement. Export it from your bank as CSV, OFX or QIF.');
  const rows = all.slice(top + 1), get = (r: string[], k: Head) => { for (const i of cols.at[k] ?? []) { const v = r[i]?.trim(); if (v) return v; } return ''; };
  const order = orderOf(rows.map((r) => get(r, 'date')), o.today), comma = isComma(rows.flatMap((r) => [get(r, 'amount'), get(r, 'out'), get(r, 'in')])), own = cols.currency ?? o.currency.toUpperCase();
  const out: Statement = { kind: 'csv', rows: [], skipped: 0 }; const balances: Left[] = [];
  for (const r of rows) {
    const when = get(r, 'date') || get(r, 'first'), date = dateOf(when, order), code = get(r, 'currency').toUpperCase(), named = /^[A-Z]{3}$/.test(code) ? code : cols.currency, said = [...new Set((['amount', 'out', 'in', 'fee'] as const).flatMap((k) => currencyOf(get(r, k), named ?? own) ?? []))], currency = named ?? said[0] ?? own, digits = digitsOf(currency), sum = (k: Head) => { const v = get(r, k); return v ? amountOf(v, digits, comma) : null; };
    if (/^(reverted|declined|failed|pending|cancelled|canceled)$/i.test(get(r, 'state'))) continue;
    let amount: number | null = null;
    if (cols.at.amount) { amount = sum('amount'); const way = get(r, 'way'); if (amount !== null && way) amount = /^(d|out)/i.test(way) ? -Math.abs(amount) : Math.abs(amount); }
    else { const gone = sum('out'), came = sum('in'); amount = gone === null && came === null ? null : Math.abs(came ?? 0) - Math.abs(gone ?? 0); }
    const fee = sum('fee'); if (amount !== null && fee) amount -= Math.abs(fee);
    // (a line with neither a date nor an amount is a heading, a total or a note, not a payment)
    if (!date || amount === null) { if (date || (when && amount !== null)) out.skipped++; continue; }
    // (an amount that names another currency than its column does could be either, so it's counted as one that couldn't be read)
    if (said.some((x) => x !== currency)) { out.skipped++; continue; }
    const left = sum('balance'); if (left !== null && (currencyOf(get(r, 'balance'), currency) ?? currency) === own) balances.push({ day: date, amount: left, by: amount });
    const id = get(r, 'id'), category = clean(get(r, 'category')).slice(0, 60);
    out.rows.push({ date, amount, currency, payee: payeeOf(get(r, 'payee')) || 'Unknown', ...(id ? { id: clean(id).slice(0, 200) } : {}), ...(category ? { category: category.replaceAll('_', ' ') } : {}) });
  }
  // A card statement counts spending up: American Express marks what you spend with a plus, and what you pay off with a minus.
  const card = top >= 0 && all[top]!.some((h) => /^(card member|account #|appears on your statement as)$/i.test(clean(h))), paidOff = out.rows.filter((x) => /^payment received|thank you$/i.test(x.payee));
  if (cols.at.amount && !cols.at.way && (card || (paidOff.length > 0 && paidOff.every((x) => x.amount < 0) && out.rows.some((x) => x.amount > 0)))) for (const x of out.rows) x.amount = -x.amount || 0;
  if (balances.length) { const b = latest(balances); out.balance = { amount: b.amount, currency: own, day: b.day }; }
  return out;
}

/* ---- ofx ---- */
const entity = (s: string) => s.replace(/&(amp|lt|gt|quot|apos|nbsp|#\d{1,6});/gi, (_, e: string) => e[0] === '#' ? String.fromCodePoint(Math.min(Number(e.slice(1)), 0xffff)) : { amp: '&', lt: '<', gt: '>', quot: '"', apos: '’', nbsp: ' ' }[e.toLowerCase()]!);
function readOfx(text: string, o: Options): Statement {
  const tag = (s: string, t: string) => { const m = new RegExp(`<${t}>([^<\\r\\n]*)`, 'i').exec(s); return m ? entity(m[1]!).trim() : ''; }, out: Statement = { kind: 'ofx', rows: [], skipped: 0 };
  const code = tag(text, 'CURDEF').toUpperCase(), own = /^[A-Z]{3}$/.test(code) ? code : o.currency.toUpperCase(), digits = digitsOf(own), sum = (s: string) => amountOf(s, digits, /^[+-]?\d+,\d{1,2}$/.test(s));
  for (const part of text.split(/<STMTTRN>/i).slice(1)) {
    const s = part.split(/<\/STMTTRN>|<\/BANKTRANLIST>|<LEDGERBAL>/i)[0]!, date = dateOf(tag(s, 'DTPOSTED').slice(0, 8)), amount = sum(tag(s, 'TRNAMT')), id = tag(s, 'FITID'), name = tag(s, 'NAME'), memo = tag(s, 'MEMO');
    if (!date || amount === null) { out.skipped++; continue; }
    out.rows.push({ date, amount, currency: own, payee: payeeOf(name || memo) || 'Unknown', ...(id ? { id: clean(id).slice(0, 200) } : {}) });
  }
  const last = text.split(/<LEDGERBAL>/i)[1], left = last && sum(tag(last, 'BALAMT')), day = last && dateOf(tag(last, 'DTASOF').slice(0, 8)); if (typeof left === 'number' && day) out.balance = { amount: left, currency: own, day };
  return out;
}

/* ---- qif, and Santander's text ---- */
interface Loose { date: string; amount: string; payee: string; category?: string; balance?: string }
function fromLoose(kind: Statement['kind'], all: Loose[], o: Options): Statement {
  const own = o.currency.toUpperCase(), order = orderOf(all.map((x) => x.date), o.today), comma = isComma(all.map((x) => x.amount)), out: Statement = { kind, rows: [], skipped: 0 }, balances: Left[] = [];
  for (const x of all) { const currency = currencyOf(x.amount, own) ?? own, digits = digitsOf(currency), date = dateOf(x.date, order), amount = amountOf(x.amount, digits, comma); if (!date || amount === null) out.skipped++; else { out.rows.push({ date, amount, currency, payee: payeeOf(x.payee) || 'Unknown', ...(x.category ? { category: clean(x.category).slice(0, 60) } : {}) }); const left = x.balance && amountOf(x.balance, digits, comma); if (typeof left === 'number' && currency === own && (currencyOf(x.balance!, own) ?? own) === own) balances.push({ day: date, amount: left, by: amount }); } }
  // (the one bank that sends these has the newest first)
  if (balances.length) { const b = latest(balances, true); out.balance = { amount: b.amount, currency: own, day: b.day }; } return out;
}
function readQif(text: string, o: Options): Statement {
  const all: Loose[] = []; let bank = false, now: Partial<Loose> & { memo?: string } = {};
  for (const line of text.split(/\r\n|\r|\n/)) {
    const k = line[0], v = line.slice(1).trim();
    if (k === '!') { bank = /^type:\s*(bank|cash|ccard|oth [al])/i.test(v); now = {}; }
    else if (!bank) continue;
    else if (k === '^') { if (now.date || now.amount) all.push({ date: now.date ?? '', amount: now.amount ?? '', payee: now.payee || now.memo || '', category: now.category }); now = {}; }
    else if (k === 'D') now.date = v; else if (k === 'T' || (k === 'U' && !now.amount)) now.amount = v; else if (k === 'P') now.payee = v; else if (k === 'M') now.memo = v; else if (k === 'L' && !v.startsWith('[')) now.category = v;
  }
  if (now.date && now.amount) all.push({ date: now.date, amount: now.amount, payee: now.payee || now.memo || '', category: now.category });
  return fromLoose('qif', all, o);
}
function readText(text: string, o: Options): Statement {
  const all: Loose[] = []; let now: Partial<Loose> = {}; const end = () => { if (now.date) all.push({ date: now.date, amount: now.amount ?? '', payee: now.payee ?? '', balance: now.balance }); now = {}; };
  for (const line of text.replaceAll('\u00a0', ' ').replaceAll('\ufffd', ' ').split(/\r\n|\r|\n/)) { const l = line.trim(), m = /^(Date|Description|Amount|Balance):/i.exec(l); if (!m) continue; const k = m[1]!.toLowerCase(), v = l.slice(m[0].length).trim(); if (k === 'date') { end(); now.date = v; } else if (k === 'description') now.payee = v; else if (k === 'amount') now.amount = v; else now.balance = v; }
  end(); return fromLoose('text', all, o);
}

export function readStatement(text: string, o: Options): Statement {
  const s = text.replace(/^\ufeff/, ''), head = s.slice(0, 4000);
  if (/^\s*%PDF/.test(head)) throw cannot('That’s a PDF. Export the statement from your bank as CSV, OFX or QIF.'); if (/^(PK\u0003\u0004|\u00d0\u00cf)/.test(head)) throw cannot('That’s a spreadsheet. Save it as CSV first.');
  if (/^\s*<(!doctype html|html)/i.test(head)) throw cannot('That’s a web page. Export the statement from your bank as CSV, OFX or QIF.');
  const out = /<OFX>|OFXHEADER/i.test(head) ? readOfx(s, o) : /^\s*!(type|account|option|clear)/im.test(head.slice(0, 400)) ? readQif(s, o) : /^\s*Date:/im.test(head) && /^\s*Amount:/im.test(head) ? readText(s, o) : readCsv(s, o);
  if (!out.rows.length) throw cannot(out.skipped ? 'None of the payments in that file could be read. Try exporting it again, as CSV, OFX or QIF.' : 'There are no payments in that file.');
  return out;
}
