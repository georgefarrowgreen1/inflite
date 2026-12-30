// One investment or company, for the app to draw: what it's worth, what its price has done, what's theirs of it, and what's known of it (../screens/money/company.tsx).
// Every price, sum and word is the web page's own. Pure.
import type { AnswerOf } from '@inflite/contract';
import { ago, coins, count, dateName, dayAt, money } from '../parts/words.ts';
import { EXPLAINED, KIND_NAME, accountOf, boughtIn, gainOf, manySaid, moveSaid, partOf, priceLine, pricedSaid, type Over } from '../screens/money/held.ts';
import { ageSaid, type Cash, type Holding } from '../screens/money/sums.ts';
import { askew, cameTo, ordered, pooled, priceSaid, short, tradeSaid, type Trade } from '../screens/money/trades.ts';
import { list, quietly } from './bits.ts'; import { acts, type Page } from './page-bits.ts'; import type { Act, Part, Row } from './paper.ts'; import type { PriceDrawn, Told } from './parts-invest.ts';

type Company = AnswerOf<'money.company'>; type Income = AnswerOf<'money.income'>; type News = AnswerOf<'money.news'>;
export const SPANS: { id: Over; label: string }[] = [{ id: 'day', label: 'Day' }, { id: 'week', label: 'Week' }, { id: 'month', label: 'Month' }, { id: 'year', label: 'Year' }, { id: 'five', label: '5 years' }];
/** How many are shown of the news and of what's been bought and sold, until they ask for the rest. */
const NEWS = 3, MOST = 6, INKS = 6;
export const inkOf = (id: string): number => { let h = 7; for (let i = 0; i < id.length; i++) h = Math.imul(h, 31) + id.charCodeAt(i) >>> 0; return h % INKS; };
export const letterOf = (name: string): string => (/[\p{L}\p{N}]/u.exec(name)?.[0] ?? '?').toUpperCase();

export interface InvestIn {
  /** nothing of it has a price of its own, or could have */ written?: true; symbol: string; name: string; item?: Cash; of?: Holding; every: Holding[]; c?: Company; /** why there's no word of it, where there isn't */ trouble?: string;
  over: Over; line?: PriceDrawn; /** why there's none */ none?: string;
  /** whether it's split since they bought it, which only they can say */ split?: string | null; income?: Income; news?: News; /** all of the news, and all of what's been bought and sold */ allNews?: boolean; allTrades?: boolean;
  because?: { text: string; undo: boolean }; /** why it can't be changed */ fixed: string | null; /** the older InFlite has it still */ older: boolean; sold: boolean; /** what they're to be told of, and whether they may choose it */ alert: string | null; /** who can see it */ kept: string; ask?: { title: string; label: string; detail: string };
  online: boolean; now: number; zone: string; today: string; notes: Part[];
}
/** The line of its price, between its lowest and its highest. (A slip of half a per cent shouldn't look like a cliff.) */
export function drawnOf(c: Pick<AnswerOf<'money.chart'>, 'points' | 'before' | 'quoted'>, over: Over, now: number, zone: string, trades: readonly Trade[] = [], tradesIn = c.quoted): PriceDrawn | null {
  const line = priceLine(c, over, now, zone, trades), close = line.points[0]?.second ?? undefined, all = [...line.points.map((p) => p.value), ...(close === undefined ? [] : [close])]; if (line.points.length < 2) return null;
  const top = Math.max(...all), low = Math.min(...all), tall = Math.max(top - low, Math.abs(top) * .02) || 1, foot = (top + low - tall) / 2, part = (n: number) => Math.round((n - foot) / tall * 1000) / 1000;
  // (the same ones the line marks, in the same order, to say how many it was and at what)
  const first = dayAt(zone, c.points[0]!.at), end = dayAt(zone, c.points.at(-1)!.at), its = trades.filter((t) => t.id !== 'start' && !!t.units && t.on >= first && t.on <= end), marks = line.marks.map((m, i) => { const t = its.length === line.marks.length ? its[i] : undefined; return { at: m.at, text: t ? tradeSaid(t, tradesIn) : m.label, ...(t && t.units! < 0 ? { sale: true as const } : {}) }; });
  return { says: line.summary, points: line.points.map((p) => ({ at: p.at, value: p.said, part: part(p.value) })), ...(marks.length ? { marks } : {}), ...(close === undefined ? {} : { close: { part: part(close), text: `${priceSaid(close, c.quoted)} at the last close` } }) };
}
const toned = (text: string, by: number): Told => ({ text, ...(by > 0 ? { tone: 'up' as const } : by < 0 ? { tone: 'down' as const } : {}) });
const UP = { href: '/money/held', label: 'Investments' }, ADVICE = 'InFlite shows prices. It doesn’t give advice, and never buys or sells.';

/** What can be done with one that's kept, in the corner. */
function menuOf(o: InvestIn): Act[] {
  const { item, fixed, older, sold } = o; if (!item) return []; const held = item.data.kind === 'holding';
  return [{ id: 'more', label: 'More', glyph: 'more', acts: [...(fixed || !held || sold ? [] : [{ id: 'change', label: 'Change', glyph: 'edit' }]), ...(fixed || older ? [] : [{ id: 'share', label: 'Share with a space', glyph: 'people' }]), { id: 'history', label: 'Its history', glyph: 'clock' }, ...(fixed || !o.ask ? [] : [{ id: 'remove', label: held ? 'Remove' : 'Stop following', glyph: 'bin', kind: 'danger' as const, sure: o.ask }])] }];
}
/** What's said of any that's kept: who changed it, why it can't be, and who sees it. */
const keptParts = (o: InvestIn): Part[] => !o.item ? [] : [...(o.because ? list('because', [{ id: 'because', title: o.because.text, glyph: 'repeat', ...(o.because.undo ? { acts: [{ id: 'because:undo', label: 'Undo' }] } : {}) }]) : []), ...(o.fixed ? [{ id: 'fixed', k: 'note', text: o.fixed } satisfies Part] : []), ...quietly('kept', o.kept)];

export function investPaper(o: InvestIn): Page {
  if (o.written) return writtenPaper(o);
  const { item, of, c, symbol, name, now, zone, today, fixed, older, sold } = o, d = item?.data, quoted = c?.quoted ?? of?.quoted ?? d?.quoted ?? d?.currency ?? 'GBP', price = c?.price ?? of?.price ?? null, session = c?.session ?? of?.session, stale = c?.stale ?? of?.stale ?? false, at = c?.at ?? of?.at ?? null, old = stale && (!at || now - Date.parse(at) > 9e5);
  const owned = d?.kind === 'holding' || !item && !!of && of.units > 0, theirs = owned && !sold && of ? of : undefined, buyable = !c || c.kind !== 'index' && c.kind !== 'currency', tradesIn = d ? boughtIn(d, quoted) : quoted, trades = d?.trades ?? [], wrong = short(trades);
  const each = d?.each !== undefined && (d.quoted ?? quoted) === quoted ? d.each : null, gain = theirs ? gainOf({ ...theirs, price: theirs.live ? theirs.price ?? price : null, quoted }, each) : null, made = trades.length ? pooled(trades).made : null, account = accountOf(d), worth = theirs && theirs.value !== null ? coins(theirs.value, theirs.currency) : null;
  const moved = c && c.change !== null && price !== null ? toned(moveSaid(c.change, c.percent, quoted, at, now, zone), c.change) : undefined, aged = price === null ? !o.online ? 'Its price comes when you’re online' : o.trouble ?? '' : `${pricedSaid(at, old, now, zone, true)}${old ? '' : session === 'delayed' ? ', delayed 15 minutes' : session === 'shut' ? '. Its market is shut' : ''}`;
  const large = worth ?? (price === null ? c || !o.online || o.trouble ? 'No price' : 'One moment' : priceSaid(price, quoted)), more = [worth || sold ? moved?.text : '', aged].filter(Boolean).join('. ');
  const stock: Part = { id: 'stock', k: 'stock', name, letter: letterOf(name), ink: inkOf(symbol), detail: theirs ? [manySaid(theirs.units, theirs.symbol), account].filter(Boolean).join('. ') : sold ? 'You have none now' : 'You don’t own any', big: large,
    ...(theirs ? gain ? { under: toned(gain.by ? `${gain.said}, since you bought it` : gain.said, gain.by) } : {} : sold ? made === null ? {} : { under: toned(made ? `Made ${made > 0 ? '' : 'a loss of '}${priceSaid(made, quoted)} by selling` : 'Selling them came out even', made) } : moved ? { beside: moved } : {}),
    ...(worth ? { each: 'each' } : {}), ...(o.line ? { line: o.line } : o.none ? { none: o.none } : { waits: true }), spans: { on: o.over, items: SPANS }, ...(more ? { more } : {}) };

  /* what's theirs */
  const got = item ? o.income?.got.filter((x) => x.item === item.id) ?? [] : [], year = got.filter((x) => x.on >= `${today.slice(0, 4)}-01-01` && x.on <= today).reduce((n, x) => n + x.amount, 0), share = partOf(theirs, o.every);
  const mine = !theirs ? [] : [...(each !== null ? [{ value: priceSaid(each, quoted), label: 'each, on average' }] : theirs.cost !== undefined ? [{ value: money(theirs.cost, theirs.currency), label: 'what they cost' }] : []), ...(worth && price !== null ? [{ value: priceSaid(price, quoted), label: 'now' }] : []), ...(year > 0 ? [{ value: coins(year, 'GBP'), label: 'paid out this year' }] : [])];
  const facts: Row[] = !theirs ? [] : [...(share ? [{ id: 'fact:part', title: 'Of all you hold', end: share }] : []), ...(gain?.also ? [{ id: 'fact:also', title: 'Since you bought', detail: gain.also }] : []), ...(theirs.back && theirs.back !== year ? [{ id: 'fact:back', title: 'Dividends', end: `${coins(theirs.back, theirs.currency)} so far` }] : []), ...(made ? [{ id: 'fact:made', title: 'Made by selling', end: `${made < 0 ? '−' : ''}${priceSaid(made, quoted)}` }] : [])];
  const may = !!item && !fixed, can: Act[] = !may || !owned ? [] : older ? [{ id: 'change', label: 'Change' }] : sold ? [{ id: 'buy', label: 'Add a buy' }] : [{ id: 'sell', label: 'Add a sale' }, { id: 'buy', label: 'Add a buy', kind: 'go' }];
  const yours: Part[] = [...(mine.length ? [{ id: 'mine', k: 'mine', title: 'Yours', items: mine, ...(gain === null && worth && may ? { says: 'It isn’t written down what they cost, so there’s no saying what they’ve made.' } : {}) } satisfies Part] : []), ...list('facts', facts)];
  const all = ordered(trades).reverse(), seen = o.allTrades ? all : all.slice(0, MOST), bought = list('trades', seen.map((t): Row => { const n = cameTo(t, tradesIn); return { id: `trade:${t.id}`, title: tradeSaid(t, tradesIn), detail: `${t.id === 'start' ? 'Since ' : ''}${dateName(t.on, today)}`, ...(n === null ? {} : { end: money(n, tradesIn) }), ...(fixed || older ? {} : { press: `trade:${t.id}` }) }; }), { title: 'Buys and sales', ...(all.length > seen.length ? { end: { id: 'trades:all', label: `Show all ${all.length}` } } : {}) });

  /* what's known of it */
  const stories = o.news?.offered ? o.news.stories.slice(0, MOST) : [], few = o.allNews ? stories : stories.slice(0, NEWS), news: Part[] = [...list('news', few.map((s, i): Row => ({ id: `news:${s.url}`, title: s.title, detail: `${s.by}${s.also.length ? `, and ${count(s.also.length, 'other')}` : ''}. ${ago(s.at, now, zone)}`, press: `news:${i}` })), { title: 'In the news', ...(stories.length > few.length ? { end: { id: 'news:all', label: 'Show more' } } : {}) }), ...quietly('news:credit', few.length > 0 && o.news?.credit)];
  const sits = (id: string, r: { low: number; high: number } | null | undefined, label?: string) => { if (!r || !(r.high > r.low)) return []; const low = priceSaid(r.low, quoted), high = priceSaid(r.high, quoted); return [{ id, ...(label ? { label } : {}), low: `${low}, lowest`, high: `highest, ${high}`, ...(price === null ? {} : { at: Math.round(Math.min(1, Math.max(0, (price - r.low) / (r.high - r.low))) * 1000) / 1000 }), says: `${label ? 'Over a day' : 'Over a year'}: lowest ${low}, highest ${high}${price === null ? '' : `, and ${priceSaid(price, quoted)} now`}` }]; };
  const range: Part[] = c?.year && c.year.high > c.year.low ? [{ id: 'sits', k: 'sits', title: 'Where it sits this year', rows: [...sits('year', c.year), ...sits('day', c.day, 'A day')] }] : [];
  const v = c?.dividend, about: Part[] = !c ? [] : [{ id: 'about', k: 'about', title: 'What it is', name: `${KIND_NAME[c.kind]}${c.where && c.kind !== 'crypto' && c.kind !== 'currency' ? `, ${c.where}` : ''}`, ...(name === symbol ? {} : { code: symbol }), ...(EXPLAINED[c.kind] ? { text: EXPLAINED[c.kind]![1] } : {}), items: v ? [...(c.price ? [{ value: `${(v.year / c.price * 100).toFixed(1)}%`, label: 'paid out a year' }] : []), { value: priceSaid(v.year, quoted), label: 'a share, over a year' }] : [] }];
  const its = owned && item ? item.id : undefined, next = its && o.income?.coming.filter((x) => x.item === its && x.on >= today).sort((a, b) => a.on < b.on ? -1 : 1)[0] || undefined, pays = its ? o.income?.payers.find((x) => x.item === its) : undefined;
  const paying: Part[] = !v && !next && !(its && got.length) ? [] : [...list('pays', [...(next ? [{ id: 'pays:next', title: 'Next one', detail: `Around ${dateName(next.on, today)}`, end: `About ${coins(next.amount, 'GBP')}` }] : []), ...(v ? [{ id: 'pays:last', title: 'Last one', detail: dateName(v.last, today), end: `${priceSaid(v.each, quoted)} a share` }] : []), ...(v && pays && pays.year > 0 && (of?.units ?? 0) > 0 ? [{ id: 'pays:year', title: 'Yours, over a year', end: coins(pays.year, 'GBP') }] : []), ...(its && got.length ? [{ id: 'pays:all', title: 'All your dividends', href: '/money/income' }] : [])], { title: 'Dividends' }),
    ...quietly('pays:but', next ? 'The next one goes by what it paid last year. Nobody has promised it.' : !!v && 'That’s what it has paid, and no promise of what it will.')];
  const told = !!item && !sold && (!!o.alert || !older && (!fixed || item.space !== 'me')) ? list('alert', [{ id: 'alert', title: o.alert ?? 'No alert on it', detail: older ? 'The older InFlite tells you of it, and it’s changed there until your investments have moved.' : fixed ? 'Only people who can change this can have an alert on it.' : o.alert ? 'Only you’re told.' : 'Be told when it moves a lot in a day, or goes past a price.', glyph: 'bell', ...(fixed || older ? {} : { press: 'alert' }) }], { title: 'Alert' }) : [];
  const begin = !owned && !fixed ? acts('begin', [buyable && { id: 'own', label: 'I own this' }, !item && { id: 'follow', label: 'Keep an eye on it', kind: 'go', glyph: 'eye' }]) : [];
  const notes: Part[] = [...o.notes, ...(o.split ? [{ id: 'split', k: 'note', text: o.split, acts: [{ id: 'split:no', label: 'No' }, { id: 'split:yes', label: 'Yes' }] } satisfies Part] : []), ...(wrong ? [{ id: 'askew', k: 'note', text: askew(wrong, today), bad: true } satisfies Part] : [])];
  const moving = older && !fixed ? 'This is still kept in the older InFlite. How many you have and what they cost can be changed here, and the rest of it once your investments have moved.' : !item && of ? 'This comes from the older InFlite, and is changed there until your investments have moved.' : '';
  const corner = menuOf(o); return { title: name, look: 'plain', up: UP, ...(corner.length ? { acts: corner } : {}), parts: [...notes, stock, ...(owned ? [...yours, ...news, ...bought, ...acts('trade', can), ...quietly('moving', moving), ...range, ...about, ...paying, ...told] : [...range, ...about, ...begin, ...quietly('moving', moving), ...told, ...paying, ...news]), ...keptParts(o), ...quietly('advice', [c?.credit, ADVICE].filter(Boolean).join(' '))] };
}

/** One that was only written down: it's worth what they last wrote. */
function writtenPaper(o: InvestIn): Page {
  const { of, now, zone } = o, item = o.item!, d = item.data, gain = of ? gainOf(of, null) : null, share = partOf(of, o.every), corner = menuOf(o), at = ageSaid(of?.at ?? null, now, zone, 'As you wrote it down');
  return { title: o.name, look: 'plain', up: UP, ...(corner.length ? { acts: corner } : {}), parts: [...o.notes, { id: 'stock', k: 'stock', name: o.name, letter: letterOf(o.name), ink: inkOf(item.id), detail: [manySaid(d.units ?? 0, ''), accountOf(d)].filter(Boolean).join('. '), big: money(of?.value ?? d.amount, d.currency), ...(gain ? { under: toned(gain.by ? `${gain.said}, since you bought it` : gain.said, gain.by) } : {}), more: at },
    ...list('facts', [...(share ? [{ id: 'fact:part', title: 'Of all you hold', end: share }] : []), ...(d.cost !== undefined ? [{ id: 'fact:cost', title: 'Cost', end: money(d.cost, d.currency) }] : [])]), ...(o.fixed ? [] : [...acts('trade', [{ id: 'change', label: 'Change', glyph: 'edit' }]), ...quietly('written', 'It has no price of its own, so it’s worth what you last wrote. If it’s traded, change it and give its symbol, and InFlite follows its price.')]), ...keptParts(o)] };
}
