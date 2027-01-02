// Investments, for the app to draw from 14 on (../screens/money/invest.tsx): what they've been worth as a line that a finger goes along, each of them, what they're made of, what's followed and what's been sold. Every price, sum and
// word is the web page's own (../screens/money/held.ts). Pure.
import type { AnswerOf } from '@inflite/contract';
import { cap, count, dateName, money, monthName } from '../parts/words.ts';
import { AGAINST, ORDERS, againstLine, drawnOf, leftSaid, lineLeaves, manySaid, mixOf, percent, undrawn, worthLine, type Order, type Span } from '../screens/money/held.ts';
import { under, type Holding } from '../screens/money/sums.ts';
import { priceSaid } from '../screens/money/trades.ts';
import { list, quietly } from './bits.ts';
import { INK, dayFoot } from './deep-bits.ts';
import { SHARED, along, between, inPounds, moreOf, piece, thin } from './held-bits.ts';
import { ADVICE, UP, faced, go, nothing, topOf } from './money-alike.ts';
import type { Page } from './page-bits.ts';
import type { Act, Part, Row } from './paper.ts';
import type { Deep, DeepStop } from './parts-deep.ts';

type Worth = AnswerOf<'money.worth'>; export type Market = keyof typeof AGAINST; export type MixBy = 'holding' | 'kind' | 'account';
export const SPANS: { id: Span; label: string }[] = [{ id: 'week', label: 'Week' }, { id: 'month', label: 'Month' }, { id: 'year', label: 'Year' }, { id: 'five', label: '5 years' }];
export const ALONE = 'none', MARKETS: { id: string; label: string }[] = [{ id: ALONE, label: 'On its own' }, ...(Object.keys(AGAINST) as Market[]).map((id) => ({ id, label: AGAINST[id] }))];
export const MIXES: { id: MixBy; label: string }[] = [{ id: 'holding', label: 'By holding' }, { id: 'kind', label: 'By kind' }, { id: 'account', label: 'By account' }];
/** More places than this can't be told apart by a finger. */
const PLACES = 240;

export interface Held {
  online: boolean; today: string; notes: Part[]; /** what can be done here, behind the + */ adds: Act[];
  /** what they come to, and how that's moved */ total: string; priced: string | null; none: boolean; moved?: string; since: string | null;
  /** each, in the order they're in */ all: Holding[]; by: Order; /** what's said of one under its name */ detail: (h: Holding) => string; href: (h: Holding) => string; may: (h: Holding) => boolean; /** how many are shown */ upTo: number; /** their own order is being changed */ moving: boolean;
  over: Span; beside: Market | null; worth?: Worth; /** why there's none */ trouble?: string; /** the one beside it is asked for and isn't here: still on its way, or there's too little to set it beside */ unbeside?: 'late' | 'few'; undated: Holding[];
  facts: string[]; mix: MixBy; /** what each is is still being found out */ finding: boolean; kinds: Parameters<typeof mixOf>[2];
  watching: Holding[]; /** sold, and `paid`: why what they paid isn't known */ sold: { id: string; title: string; href: string; detail: string; said: string }[]; paid?: string;
  credit?: string | undefined; /** the day exchange rates are from */ rates?: string | null | undefined;
}
/** (its face is the same on every page it's on) */
const faceOf = (h: Holding) => faced(h.item?.id ?? h.key, h.name);
/** What one's worth, or why that isn't said. */
const worthOf = (h: Holding, online: boolean): string => h.value !== null ? money(h.value, h.currency) : h.fresh ? online ? 'Getting its price' : 'No price yet' : 'No price just now';
/** “Up 0.7%”, which its market did on its last day. Nothing where that isn't known. */
export const dayOf = (h: Pick<Holding, 'day' | 'stale'>): string => h.day === null || !h.day && h.stale ? '' : h.day ? `${h.day > 0 ? 'Up' : 'Down'} ${percent(h.day)}` : 'No change';

/** The line of it. None: there's nothing to draw yet. */
function drawn(o: Held, d: Worth): Deep | null {
  const against = o.beside ? d.against : null, all = against ? d.points.slice(0, Math.min(d.points.length, against.yours.length, against.theirs.length)) : d.points, line = against ? againstLine(d.points, against, o.over, o.today) : worthLine(d.points, 'GBP', o.over, o.today), cost = 'cost' in line && line.cost; if (line.points.length < 2) return null;
  const two = !!against || cost, at = between(line.points.flatMap((p) => [p.value, ...(two && p.second != null ? [p.second] : [])])), some = thin(line.points.length, PLACES), pc = (n: number) => `${n < 0 ? '−' : ''}${percent(n)}`, of = drawnOf(o.all, d.left);
  const stops = some.map((i, n): DeepStop => { const p = line.points[i]!, on = all[i]!.on, a = against ? pc(p.value) : money(p.value, 'GBP'), b = p.second == null ? '' : against ? pc(p.second) : money(p.second, 'GBP'); return { id: on, at: along(n, some.length), values: two ? [at.of(p.value), p.second == null ? null : at.of(p.second)] : [at.of(p.value)], ...(two ? {} : { top: a }), foot: o.over === 'five' ? `${monthName(on).slice(0, 3)} ${on.slice(0, 4)}` : dayFoot(on), figs: two ? [a, b] : [], title: cap(p.at), said: `${cap(p.at)}. ${p.said}` }; });
  const rest = stops.at(-1)!; delete rest.title;
  return { mark: 'curve', name: against ? `Yours beside ${against.name}` : of, inks: two ? [INK.easy, null] : [INK.easy], stops, rest: rest.id, axis: line.points.flatMap((p, i) => p.tick ? [{ at: along(i, line.points.length), label: p.tick }] : []).slice(0, 6),
    figs: two ? [{ id: 'yours', label: against ? 'Yours' : 'Worth', ink: INK.easy, part: 0 }, { id: 'beside', label: against ? against.name : 'What you put in', part: 1 }] : [], tall: 260, title: against ? line.summary.replace(/\.$/, '') : o.since ?? of, text: `Past days, not a promise of later ones.${against ? ' Dividends count in both, and money you put in or took out in neither.' : ''}`,
    scale: against ? { low: Math.round(at.low * 10) / 10, high: Math.round(Math.max(at.high, at.low + .1) * 10) / 10, unit: 'per cent' } : inPounds(at.low, at.high) };
}
/** What they come to, how that's moved, and when it's from. What it's done since they bought them is over the line, or here where there's none. */
const all = (o: Held, drawn: boolean): Part => { const text = [o.moved, o.priced ?? (o.none ? `${count(o.all.length, 'investment')}, and no price yet for ${o.all.length === 1 ? 'it' : 'any of them'}` : 'As you wrote it down'), !drawn && o.since].filter(Boolean).join('. '); return topOf({ value: o.total, ...(text ? { text } : {}) }); };

/** What they come to, and the line of it or why there isn't one. */
function top(o: Held): Part[] {
  const some = o.all.some((h) => h.value !== null), d = o.worth, deep = some && d ? drawn(o, d) : null, left = leftSaid(o.all.filter((h) => h.value === null && !h.fresh).map((h) => h.name)), head: Part[] = [all(o, !!deep), ...(deep ? [{ id: 'worth', k: 'deep' as const, ...deep }] : [])], missing = quietly('left', !o.none && left); if (!some) return [...head, ...missing];
  const why = deep ? '' : d ? 'There’s nothing to draw yet: it starts from the day you bought something, or say you did.' : o.trouble ?? 'Working out what it’s been worth.', others = (d?.left ?? []).filter((x) => !o.undated.some((h) => h.name === x.name)), n = o.undated.length;
  return [...head, ...quietly('why', why), { id: 'span', k: 'choose', label: 'How far back', items: SPANS, on: o.over }, ...(deep || o.beside ? [{ id: 'beside', k: 'choose', label: 'Against the market', title: 'Against the market', items: MARKETS, on: o.beside ?? ALONE } satisfies Part] : []),
    ...quietly('unbeside', o.unbeside && (o.unbeside === 'late' ? 'That one’s still on its way.' : 'There isn’t enough here yet to set beside it.')), ...missing, ...quietly('leaves', !!deep && !!d!.left.length && lineLeaves(d!.left)),
    ...list('undated', n ? [{ id: 'undated', title: n === 1 ? `Say when you bought ${o.undated[0]!.name}` : `Say when you bought ${n} of these`, detail: `The line above can’t have ${n === 1 ? 'it' : 'them'} in until you do.`, glyph: 'calendar', press: 'undated' }] : []), ...undrawn(others).flatMap((x, i) => quietly(`undrawn:${i}`, x))];
}
function each(o: Held): Part[] {
  if (!o.all.length) return [];
  // (one that's only looked at can't be given a place, so it stays where it is)
  if (o.moving) return [{ id: 'move:head', k: 'say', text: 'Your order', strong: true }, { id: 'move', k: 'nearOrder', press: 'move', items: movable(o).map((h) => ({ id: h.key, title: h.name, detail: manySaid(h.units, h.symbol) })) }, { id: 'moved', k: 'acts', acts: [{ id: 'moved', label: 'Done' }] }];
  const { from, shown, more } = piece(o.all, o.upTo), rows = shown.map((h): Row => ({ id: `held:${h.key}`, title: h.name, ...faceOf(h), detail: under(dayOf(h), o.detail(h)), end: worthOf(h, o.online), href: o.href(h) }));
  return [...(from ? list('first', [{ id: 'first', title: 'Back to the first', glyph: 'up', press: 'first' }]) : []), ...list('held', rows, { title: 'Holdings', ...moreOf('more', more) }), ...(!more && o.by === 'own' && movable(o).length > 1 ? list('reorder', [{ id: 'reorder', title: 'Change the order', glyph: 'list', press: 'reorder' }]) : [])];
}
/** Those of them that can be put somewhere else, in the order they're in. */
export const movable = (o: Pick<Held, 'all' | 'may'>): Holding[] => o.all.filter((h) => h.item && o.may(h));
/** Where among all of them one goes that's been put down at that place among those that can be moved. */
export const placeIn = (o: Pick<Held, 'all' | 'may'>, place: number): number => { const at = movable(o)[place]; return at ? o.all.indexOf(at) : -1; };

function made(o: Held): Part[] {
  const mix = mixOf(o.all, o.mix, o.kinds); if (o.all.filter((h) => h.value !== null).length < 2 || !mix.rows.length) return []; const whole = mix.rows.reduce((n, r) => n + r.share, 0), rest = Math.max(0, 1 - whole), items = [...mix.rows.map((r, i) => ({ id: `${i}:${r.name}`, part: r.share, ...(SHARED[i] === undefined ? {} : { ink: SHARED[i] }), value: r.said, label: r.name })), ...(mix.rest ? [{ id: 'rest', part: rest, value: `${Math.round(rest * 100)}%`, label: mix.rest }] : [])];
  return [{ id: 'mix', k: 'deepSplit', title: 'What it’s made of', items: items.map((i) => ({ ...i, part: Math.floor(i.part * 1e4) / 1e4 })) }, { id: 'mixed', k: 'choose', label: 'Shared out', items: MIXES, on: o.mix }, ...quietly('finding', o.finding && 'Finding out what each one is')];
}
function watched(o: Held): Part[] {
  return list('watching', o.watching.map((h): Row => ({ id: `watch:${h.key}`, title: h.name, ...faceOf(h), detail: h.price === null ? h.fresh ? o.online ? 'Getting its price' : 'Its price comes when you’re online' : 'No price just now' : under(dayOf(h), h.symbol), ...(h.price === null ? {} : { end: priceSaid(h.price, h.quoted ?? 'GBP') }), href: o.href(h), ...(h.item && o.may(h) ? { left: { id: `own:${h.item.id}`, label: 'I’ve bought it', glyph: 'plus' } } : {}) })), { title: 'Watching', end: { id: 'follow', label: 'Follow something' } });
}
const DOORS: Row[] = [{ id: 'income', title: 'Dividends', detail: 'What they’ve paid you, and what may come', href: '/money/income' }, { id: 'ahead', title: 'Looking ahead', detail: 'Twenty years, on your own figures', href: '/money/ahead' }, { id: 'isa', title: 'ISA', detail: 'What you’ve paid in this year, and what’s left', href: '/money/isa' }];
/** The order they're in, and what can be added. */
const corner = (o: Held): Act[] => [...(o.all.length > 1 ? [{ id: 'order', label: `In order of: ${ORDERS[o.by]}`, glyph: 'list', acts: (Object.keys(ORDERS) as Order[]).map((by) => ({ id: `by:${by}`, label: ORDERS[by], on: by === o.by })) }] : []), ...(o.adds.length ? [{ id: 'add', label: 'Add', glyph: 'plus', acts: o.adds }] : [])];

export function heldPaper(o: Held): Page {
  const page = { title: 'Investments', look: 'plain' as const, up: UP, acts: corner(o) };
  if (!o.all.length && !o.watching.length && !o.sold.length) return { ...page, parts: [...o.notes, nothing('No investments yet', 'Add what you hold, and see what it’s worth. Or follow something without owning it.', [{ id: 'follow', label: 'Follow something' }, go('holding', 'Add an investment')])] };
  return { ...page, parts: [...o.notes, ...(o.all.length ? top(o) : []), ...each(o), ...made(o), ...list('facts', o.facts.map((f, i) => ({ id: `fact:${i}`, title: f, ...(/ISA/.test(f) ? { href: '/money/isa' } : {}) })), { title: 'Worth knowing' }), ...watched(o),
    ...list('sold', o.sold.map((s) => ({ id: `sold:${s.id}`, title: s.title, ...faced(s.id, s.title), detail: s.detail, ...(s.said ? { end: s.said } : {}), href: s.href })), { fold: `Sold, ${o.sold.length}` }), ...quietly('paid', !!o.sold.length && o.paid), ...list('doors', DOORS),
    ...quietly('foot', [o.credit, o.rates && `Exchange rates are from ${dateName(o.rates, o.today)}.`, o.all.some((h) => h.session === 'delayed') && 'Some prices are minutes behind.', ADVICE].filter(Boolean).join(' '))] };
}
