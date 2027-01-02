// Money that's hidden, on the app's Library (./shelf-paper.ts): no amount in anything that's said there, whoever wrote it and however they put it. It's done twice: to the words as they came, before any of them is
// cut to length, for a cut can fall inside the word that says a figure's money; and to all that's said, once it's made. It would sooner take out a figure too many than leave one in. Pure.

const NBSP = ' \\u00a0\\u202f', DASH = '-‐‑–—';
/** A figure, from its first digit. (No longer than anybody writes one: what's in a letter was written by somebody else, and may be anything) */
const FIGURE = `(?<!\\p{Nd})\\p{Nd}+(?:[.,'’]\\p{Nd}+|[${NBSP}]\\p{Nd}{3}(?!\\p{Nd})){0,8}(?:\\s?(?:[kKmM]|bn|hundred|thousand|million|billion|lakh|crore|grand|dozen)(?!\\p{L}))?`;
const SIGN = '(?:(?<!\\p{L})[A-Z]{1,3})?\\p{Sc}', AND = `(?:\\s{0,3}[${DASH}/&+]\\s{0,3}|\\s{1,3}(?:to|or|and)\\s{1,3})`, MANY = `(?:${FIGURE}(?:${AND}|,\\s)){0,4}${FIGURE}`, MINUS = '\\s{0,3}[-−+~]?\\s?';
const codes = () => { try { return Intl.supportedValuesOf('currency'); } catch { return ['GBP', 'EUR', 'USD', 'CHF', 'SEK', 'NOK', 'DKK', 'ISK', 'PLN', 'CZK', 'HUF', 'RON', 'TRY', 'JPY', 'CNY', 'HKD', 'SGD', 'AUD', 'NZD', 'CAD', 'INR', 'ZAR', 'AED', 'THB', 'MXN', 'BRL']; } };
/** What money's called, each way it's written with and without a capital; what's put before a figure or after it in place of a sign; and those that are only ever written small. */
const NAMES = ['pound', 'pounds', 'quid', 'euro', 'euros', 'dollar', 'dollars', 'buck', 'bucks', 'pence', 'penny', 'pennies', 'cent', 'cents', 'sterling', 'yen', 'yuan', 'renminbi', 'franc', 'francs', 'rupee', 'rupees', 'krona', 'kronas', 'kronor', 'krone', 'kroner', 'króna', 'krónur', 'crowns', 'zloty', 'zlotys', 'złoty', 'złotych', 'koruna', 'forint', 'forints', 'lira', 'liras', 'rand', 'peso', 'pesos', 'reais', 'baht', 'ringgit', 'rupiah', 'shekel', 'shekels', 'dirham', 'dirhams', 'riyal', 'riyals', 'dinar', 'dinars', 'shilling', 'shillings', 'naira', 'rubles', 'roubles', 'hryvnia', 'fiver', 'fivers', 'tenner', 'tenners'];
const MARKS = ['kr', 'Kr', 'KR', 'Rs', 'RS', 'rs', 'Rp', 'RM', 'KSh', 'Ksh', 'TSh', 'USh', 'Dhs', 'SFr', 'sFr', 'Fr', 'zł', 'zl', 'Kč', 'Kc', 'Ft', 'TL', 'lei', 'leu', 'лв', 'лв', 'руб', 'грн', 'gbp', 'Gbp', 'eur', 'Eur', 'usd', 'Usd'], NUMBERS = ['a', 'an', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty', 'thirty', 'forty', 'fourty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety', 'hundred', 'thousand', 'million', 'billion', 'dozen', 'half'];
/** (“pound”, “Pound” and “POUND”, and not every mixture: “TRY 40” is money and “try 40” isn't) */
const ways = (all: string[]) => all.flatMap((w) => [w, `${w[0]!.toUpperCase()}${w.slice(1)}`, w.toUpperCase()]).sort((a, b) => b.length - a.length).join('|');
/** “40 US dollars”, “40 Hong Kong dollars” */
const WHOSE = '(?:\\p{Lu}[\\p{L}.]{0,20}\\s){0,2}', GAP = `(?:\\s{0,4}|\\s?[${DASH}]\\s?)`, /** pence, and not “7 p.m.” */ P = 'p(?!\\p{L}|\\.?\\s?m(?!\\p{L}))', END = '(?!\\p{L})';
interface Ways { figures: RegExp[]; words: RegExp; /** there's nothing of `words` in what this isn't in */ wordy: RegExp; cut: RegExp; names: string[] }
let its: Ways | undefined;
function waysOf(): Ways {
  if (its) return its; const real = codes(), names = ways(NAMES), marks = [...MARKS, ...real].join('|'), said = `(?<!\\p{L})(?:(?:${ways(NUMBERS)}|${FIGURE})(?:\\s{1,3}(?:(?:and|or|to)\\s{1,3})?|\\s?[${DASH}/,]\\s?)){0,8}(?:${ways(NUMBERS)})`;
  const all = (x: string) => new RegExp(x, 'gu'); return its = {
    figures: [`${SIGN}${MINUS}${FIGURE}(?:${AND}(?:${SIGN}\\s?)?${FIGURE}){0,4}`, `${MANY}\\s{0,3}\\p{Sc}`, `${MANY}${GAP}(?:${WHOSE}(?:${names})|${marks}|grand)${END}`, `(?<!\\p{L})(?:${marks})\\.?${MINUS}${FIGURE}(?:${AND}${FIGURE}){0,4}`, `(?<![\\p{L}\\p{Nd}])R\\s?\\p{Nd}{2,}(?:[.,]\\p{Nd}+){0,4}`, `${MANY}(?:\\s?${P}|c${END}|[,.:][${DASH}](?!\\p{Nd}))`].map(all),
    // (a grand piano isn't money; five grand is, and so is a grand at the end of what's said)
    words: all(`${said}(?:\\s{1,3}(?:and a half\\s)?|\\s?[${DASH}]\\s?)(?:${WHOSE}(?:${names})${END}|(?<!(?<!\\p{L})[Aa]\\s)grand${END}|grand(?!\\s?\\p{L})|${P})|(?<!\\p{L})(?:${ways(['fiver', 'fivers', 'tenner', 'tenners'])})${END}`), wordy: new RegExp(`${NAMES.filter((n) => !/s$/.test(n)).join('|')}|grand|p(?!\\p{L})`, 'iu'),
    cut: new RegExp(`(?:(?<!\\p{Nd}:)(${MANY})|${said})${GAP}${WHOSE}(\\p{L}{0,12})…$`, 'u'), names: [...NAMES, ...MARKS, ...real, 'grand', 'hundred', 'thousand', 'million', 'billion'].map((x) => x.toLowerCase()),
  };
}
const GONE = '•••', /** a number in words that's seldom of anything but money, where what it's of has been cut off */ MUCH = /eleven|twelve|teen|ty\b|hundred|thousand|million|billion/i, /** more than is ever shown of one thing */ LONG = 4000, /** as much of its end as a cut amount could be */ TAIL = 160;
/** Somebody's own words with no amount in them. (The other things a figure's of are as they were: 5 GB, 40 miles.) Where they've been cut short, a figure that's left at the end may have been one: “1,200 pou…”. `short`: they may have been, though nothing shows it. */
export function hush(s: string, short = false): string {
  const w = waysOf(), over = s.length > LONG, cut = over || short && !s.endsWith('…'); let t = over ? `${s.slice(0, LONG)}…` : cut ? `${s}…` : s;
  if (/\p{Nd}/u.test(t)) for (const x of w.figures) t = t.replace(x, GONE); if (w.wordy.test(t)) t = t.replace(w.words, GONE);
  if (t.endsWith('…')) t = t.slice(0, -TAIL) + t.slice(-TAIL).replace(w.cut, (all: string, figure: string | undefined, word: string) => (word ? (word.length > 2 || !/^an?\s/i.test(all)) && w.names.some((n) => n.startsWith(word.toLowerCase())) : figure !== undefined || MUCH.test(all)) ? `${GONE}…` : all); return cut && !over ? t.slice(0, -1) : t;
}

/** What's never read out is left as it is, for what's opened and pressed goes by those. */
const PLAINLY = new Set(['id', 'href', 'k', 'pic', 'glyph', 'press']);
/** Every word of a paper, hushed. */
export const hushed = <T>(x: T, key = ''): T => typeof x === 'string' ? PLAINLY.has(key) ? x : hush(x) as T : Array.isArray(x) ? x.map((y: unknown) => hushed(y, key)) as T : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).map(([k, y]) => [k, hushed(y, k)])) as T : x;
/** And of what it's to be made of: what's looked up, gone by or sent is as it was. (A note's body isn't words until it's been read out of its page, and is hushed there.) */
const AS_IT_IS = new Set([...PLAINLY, 'address', 'usual', 'at', 'updated', 'created', 'starts', 'ends', 'allDay', 'allDayUntil', 'day', 'later', 'today', 'zone', 'space', 'owner', 'source', 'type', 'kind', 'mime', 'body']);
/** (a letter's first words come from InFlite cut at 240, and nothing shows that they were) */
const CUT = 200;
export function hushIn<T>(x: T, key = ''): T {
  if (typeof x === 'string') return AS_IT_IS.has(key) ? x : hush(x, key === 'preview' && x.length >= CUT) as T; if (!x || typeof x !== 'object' || x instanceof Set) return x;
  if (x instanceof Map) return new Map([...x].map(([k, y]) => [k, hushIn(y as unknown)])) as T; return (Array.isArray(x) ? x.map((y: unknown) => hushIn(y, key)) : Object.fromEntries(Object.entries(x).map(([k, y]) => [k, hushIn(y, k)]))) as T;
}
