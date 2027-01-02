// What sort of thing a payment was for. The first that says so, of: they did, for this payment or for everybody it's ever been paid to; it's for a bill of theirs; the bank's own word; its name, where that can only mean one thing.
// Nothing's guessed: what none of those know stays unsorted, and every answer says which of them it came from.
import { payeeKey, payeeOf, runsOn } from './payee.ts';
import type { By, Cash, Rules } from './types.ts';

/** The sorts InFlite knows. The first six keep their ink for good, so that a colour means one thing from month to month; each of the rest has one of those six. Money only moved between someone's own accounts is `moved`, which isn't among them. */
export const SORTS: readonly { id: string; label: string; ink: number }[] = [
  { id: 'bills', label: 'Bills', ink: .04 }, { id: 'getting-about', label: 'Getting about', ink: .18 }, { id: 'food', label: 'Food', ink: .33 }, { id: 'home', label: 'Home', ink: .46 }, { id: 'shopping', label: 'Shopping', ink: .58 }, { id: 'eating-out', label: 'Eating out', ink: .7 },
  { id: 'fun', label: 'Fun', ink: .58 }, { id: 'holidays', label: 'Holidays', ink: .18 }, { id: 'health', label: 'Health', ink: .46 }, { id: 'family', label: 'Family', ink: .7 }, { id: 'giving', label: 'Giving', ink: .33 }, { id: 'cash', label: 'Cash', ink: .04 },
];
export const FIXED = new Map(SORTS.slice(0, 6).map((s) => [s.id, s.ink])), LABELS = new Map(SORTS.map((s) => [s.id, s.label]));
const INKS = [...FIXED.values()];
/** The ink it would have by itself: its own, or one of the six by the letters of its name. */
export function inkOf(id: string): number { const own = SORTS.find((s) => s.id === id); if (own) return own.ink; let n = 7; for (const c of id) n = (n * 31 + c.codePointAt(0)!) >>> 0; return INKS[n % 6]!; }
/** The inks of a strip's sorts. The six have theirs, always. Each of the others (by name, so that what was spent changes nothing) has its own, or the next along that none of these has. */
export function inksOf(ids: string[]): Map<string, number> {
  const out = new Map(ids.filter((id) => FIXED.has(id)).map((id) => [id, FIXED.get(id)!])), had = new Set(out.values());
  for (const id of ids.filter((x) => !FIXED.has(x)).sort()) { let at = INKS.indexOf(inkOf(id)); for (let n = 0; n < 6 && had.has(INKS[at]!); n++) at = (at + 1) % 6; out.set(id, INKS[at]!); had.add(INKS[at]!); } return out;
}

const plain = (s: string) => s.toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '').replace(/&/g, ' and ').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
/* (one that's only a picture is that picture) */
const slug = (s: string) => plain(s).replaceAll(' ', '-') || [...s.trim()].map((c) => c.codePointAt(0)!.toString(36)).join('-') || 'sort';
/** In their words, or the bank's, but not shouted, and beginning with a capital. */
const label = (s: string) => { const t = s.replaceAll('_', ' ').replace(/\s+/g, ' ').trim(), w = /\p{Lu}/u.test(t) && t === t.toUpperCase() && t.length > 3 ? t.toLowerCase() : t; return w.charAt(0).toUpperCase() + w.slice(1); };
/** A sort by its id or its name here, `moved`, or one of their own. `null`: they've said it's none of them. */
const named = (as: string): { id: string; label: string } | null => { const t = plain(as), own = SORTS.find((s) => s.id === as || plain(s.label) === t); return own ? { id: own.id, label: own.label } : t === 'other' ? null : t === 'moved' ? { id: 'moved', label: 'Moved' } : { id: slug(as), label: label(as) }; };

/** What banks call things. Those that say nothing of what was bought aren't sorts: a bank calls rent to a landlord a transfer. */
const SAYS: Record<string, string | null> = {
  groceries: 'food', supermarkets: 'food', food: 'food', 'eating out': 'eating-out', restaurants: 'eating-out', transport: 'getting-about', bills: 'bills', 'bills and services': 'bills', shopping: 'shopping', entertainment: 'fun', lifestyle: 'fun', holidays: 'holidays', home: 'home', health: 'health', 'personal care': 'health',
  family: 'family', children: 'family', gifts: 'giving', charity: 'giving', cash: 'cash', savings: 'moved', saving: 'moved', pots: 'moved', pot: 'moved',
  transfers: null, transfer: null, general: null, payments: null, payment: null, other: null, expenses: null, finances: null, income: null, refunds: null, uncategorised: null, uncategorized: null, unknown: null, none: null, miscellaneous: null, misc: null,
};

/** Shops and companies that sell one sort of thing, by how their name begins as `payeeKey` has it: the longest that fits, and only whole words of it. Those that sell all sorts (marketplaces, department stores, whoever takes the payment for somebody else) are left off on purpose. The last are here as nothing: they begin as one of these does, and sell something else. */
const SHOPS: [id: string, names: string][] = [
  ['food', 'tesco sainsburys sainsbury asda morrisons wmmorrisons aldi lidl waitrose iceland coopgroup coopfood cooperativefood ocado budgens londis farmfoods booths costcutter marksandspencersimplyfood mssimplyfood hellofresh gousto abelandcole riverford oddbox milkandmore majesticwine'],
  ['eating-out', 'greggs pret pretamanger costacoffee starbucks caffenero mcdonalds burgerking kfc nandos wagamama pizzaexpress dominospizza papajohns pizzahut deliveroo justeat ubereats fiveguys itsu jdwetherspoon wetherspoon zizzi'],
  ['getting-about', 'trainline thetrainline tfl transportforlondon southernrailway southeastern southwesternrailway greatwesternrailway gwr lner avantiwestcoast crosscountrytrains scotrail northernrail transpennineexpress eastmidlandsrailway greateranglia c2c thameslink merseyrail chilternrailways nationalrail nationalexpress megabus stagecoach arriva firstbus uber bp esso texaco ringgo paybyphone justpark ncp apcoa zipcar tescopetrol tescopfs tescopayatpump sainsburyspetrol asdapetrol morrisonspetrol'],
  ['bills', 'britishgas edfenergy edf eonnext octopusenergy ovoenergy scottishpower sse utilita utilitywarehouse thameswater anglianwater severntrent unitedutilities yorkshirewater southernwater southeastwater affinitywater wessexwater southwestwater northumbrianwater scottishwater virginmedia talktalk plusnet vodafone o2 ee bt giffgaff tescomobile lebara tvlicensing'],
  ['home', 'ikea bq bandq screwfix toolstation wickes homebase dunelm'], ['shopping', 'primark hm uniqlo asos newlook decathlon waterstones tkmaxx'], ['health', 'boots superdrug specsavers visionexpress bupa'], ['fun', 'netflix spotify disneyplus odeon cineworld vuecinema'], ['giving', 'oxfam justgiving rnli cancerresearchuk'],
  ['', 'tescobank tescopersonalfinance tescoinsurance sainsburysbank sainsburysinsurance asdamoney'],
];
const SHOP = new Map(SHOPS.flatMap(([id, all]) => all.split(' ').map((k) => [k, id || null] as const))), LONG = Math.max(...[...SHOP.keys()].map((k) => k.length));
/** Words that can only mean one thing, whoever's name they're in. */
const WORDS = new Map(([['food', 'greengrocer greengrocers butcher butchers bakery fishmonger fishmongers grocer grocers grocery groceries supermarket'], ['eating-out', 'cafe restaurant pizzeria takeaway brasserie bistro trattoria'], ['getting-about', 'parking petrol railway railways taxi taxis'],
  ['bills', 'electricity broadband insurance mortgage'], ['health', 'pharmacy pharmacies chemist chemists dental dentist dentists optician opticians physiotherapy'], ['cash', 'cashpoint atm']] as const).flatMap(([id, all]) => all.split(' ').map((w) => [w, id] as const))), PAIRS: [RegExp, string][] = [[/\bcouncil tax\b/, 'bills'], [/\btv licen[cs]e\b/, 'bills'], [/\bcar park\b/, 'getting-about'], [/\bcash (machine|withdrawal)\b/, 'cash']];
const byName = new Map<string, string | null>();
/** What its name alone says, or null. Words that disagree say nothing. */
export function nameSays(payee: string): string | null {
  let id = byName.get(payee); if (id !== undefined) return id; if (byName.size > 5000) byName.clear(); const name = payeeOf(payee), key = payeeKey(payee), ends = new Set<number>(); let at = 0, shop: string | null | undefined; for (const w of name.toLowerCase().normalize('NFKD').split(/[^\p{L}\p{N}\p{M}]+/u)) ends.add(at += w.replace(/\p{M}/gu, '').length);
  for (let n = Math.min(LONG, key.length); n > 1 && shop === undefined; n--) if (ends.has(n) || /^(?:\d|uk$|uk\d|gb$|com)/.test(key.slice(n))) shop = SHOP.get(key.slice(0, n));
  if (shop !== undefined) id = shop; else { const t = plain(payee), all = new Set([...t.split(' ').flatMap((w) => WORDS.get(w) ?? []), ...PAIRS.flatMap(([is, x]) => is.test(t) ? [x] : [])]); id = all.size === 1 ? [...all][0]! : null; } byName.set(payee, id); return id;
}

export const payeeIn = (x: Cash) => x.data.payee || x.title;
const keys = new Map<string, string>();
/** Who it is, whichever branch or till it was: a shop's number of three to five figures isn't part of its name. An account's, which is longer, is. */
const who = (payee: string) => { const bare = payeeKey(payeeOf(payee).replace(/(?<![\p{L}\p{N}])\d{3,5}(?![\p{L}\p{N}])/gu, ' ')); return bare.length > 3 ? bare : payeeKey(payee) || payee; };
/** A payee's own key, kept: the same few hundred names are asked for thousands of times. */
export const keyOf = (payee: string) => { let k = keys.get(payee); if (k === undefined) { if (keys.size > 20000) keys.clear(); keys.set(payee, k = who(payee)); } return k; };
const close = (a: number, b: number) => Math.abs(Math.abs(a) - Math.abs(b)) * 4 <= Math.abs(b);
const isPaid = (x: Cash) => x.data.kind === 'payment' || x.data.kind === 'income';
/** What they've said of each payee, and what their bills are. The newest they said counts, by when they said it: an item is touched for other reasons. */
export function rulesOf(all: Cash[], me: string): Rules {
  const said = new Map<string, { as: string; at: number; id: string }>(), bills = new Map<string, number[]>();
  for (const x of all) {
    if (x.deleted) continue; const d = x.data;
    if (isPaid(x)) { const s = d.sort; if (!s?.all || !(x.space === 'me' || x.owner === me)) continue; const k = keyOf(payeeIn(x)), had = said.get(k), at = Date.parse(s.at); if (!had || at > had.at || (at === had.at && x.id > had.id)) said.set(k, { as: s.as, at, id: x.id }); continue; }
    if ((d.kind === 'bill' || d.kind === 'subscription') && d.amount < 0) for (const k of new Set([keyOf(x.title), ...(d.payee ? [keyOf(d.payee)] : [])])) { const had = bills.get(k); if (had) had.push(d.amount); else bills.set(k, [d.amount]); }
  }
  return { said: new Map([...said].map(([k, v]) => [k, v.as])), bills };
}
/** What a payee's bills come to, whichever of the bill's names it goes by: looked through once for each payee and not for each payment. */
const owed = new WeakMap<Rules, Map<string, number[]>>();
function owedTo(key: string, r: Rules): number[] { let all = owed.get(r); if (!all) owed.set(r, all = new Map()); let its = all.get(key); if (!its) all.set(key, its = [...r.bills].flatMap(([k, n]) => k === key || runsOn(k, key) ? n : [])); return its; }
const bankSays = new Map<string, string | null | undefined>();
/** The bank's word as one of these sorts; null where it says nothing, and undefined where it's a sort of its own. */
const bankOf = (word?: string) => { if (!word) return null; if (bankSays.has(word)) return bankSays.get(word); if (bankSays.size > 2000) bankSays.clear(); const w = plain(word), is = Object.hasOwn(SAYS, w) ? SAYS[w]! : w ? undefined : null; bankSays.set(word, is); return is; };
/** What sort it is, and how that's known. Null: nobody can say. */
export function sortOf(x: Cash, r: Rules): { id: string; by: By; label: string } | null {
  const d = x.data, payee = payeeIn(x), key = keyOf(payee), own = d.sort?.as ?? r.said.get(key); if (own !== undefined) { const s = named(own); return s && { ...s, by: 'you' }; }
  const is = (id: string, by: By) => ({ id, by, label: LABELS.get(id) ?? 'Moved' }), bank = bankOf(d.category);
  // (money in isn't for anything. It may only have been moved)
  if (d.amount > 0) return bank === 'moved' ? is('moved', 'bank') : null;
  if (d.pays) return is('bills', 'bill'); if (owedTo(key, r).some((n) => close(d.amount, n))) return is('bills', 'bill');
  if (bank) return is(bank, 'bank'); if (bank === undefined) return { ...named(d.category!)!, by: 'bank' };
  const name = nameSays(payee); return name ? is(name, 'name') : null;
}
