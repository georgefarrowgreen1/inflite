// What's on the front of Money, in the app's own page for it (money.tsx): what the web's says (../screens/money/front.tsx), in the same order. Every amount in it
// has been put into words by the web's own sums before it gets here, so nothing's added up twice. Pure.
import { list, quietly, wholeOf } from './bits.ts';
import type { Act, Paper, Part, Row } from './paper.ts';

/** A bill, a subscription or a payment on its line. `pay`: what says it's paid, or has come. */
export interface Due { id: string; title: string; detail: string; amount: string; late: boolean; pay?: string }
export interface Had { id: string; name: string; detail: string; value: string; href: string }
export interface MoneyIn {
  at: string; whole: { value: string; land?: { name: string; value?: string; said?: string }; water?: { name: string; value?: string; detail?: string }; but: string | null; label: string; ridge?: { day: string; said: string; value: number }[] } | null;
  asked: { id: string; title: string; ask: string }[]; due: Due[]; /** how many are shown until they ask for the rest */ few: number; every: boolean; toPay: string; between: { id: string; title: string; detail: string }[];
  month: { name: string; said: string; in: { value: string; part: number }; out: { value: string; part: number }; none: boolean; latest: { id: string; title: string; detail: string; amount: string }[] } | null; round: string; had: Had[]; /** how many investments there are, when they aren't all here */ more: number;
  earns: { value: string; name: string; parts: { name: string; value: string; share: number }[] } | null; glances: { id: string; href: string; value: string; name: string }[]; empty: { title: string; detail: string } | null; coming: { title: string; says: string } | null; guest: boolean; notes: Part[];
}
const itemHref = (id: string) => `/item/${encodeURIComponent(id)}`;
export function moneyPaper(o: MoneyIn): Omit<Paper, 'at'> {
  const w = o.whole, ridge = w?.ridge ?? [], shown = o.every || o.due.length <= o.few + 1 ? o.due : o.due.slice(0, o.few), m = o.month;
  const adds: Act[] = [{ id: 'add:bill', label: 'A bill', glyph: 'money' }, { id: 'add:subscription', label: 'A subscription', glyph: 'repeat' }, { id: 'add:payment', label: 'A payment', glyph: 'plus' }, { id: 'add:account', label: 'An account', glyph: 'library' }, { id: 'add:holding', label: 'An investment', glyph: 'money' }, ...(o.guest ? [] : [{ id: 'statement', label: 'Payments from a statement', glyph: 'file' }])];
  return { title: 'Money', look: 'strip', parts: [...o.notes, ...(o.coming ? list('coming', [{ id: 'coming', title: o.coming.title, detail: o.coming.says, glyph: 'cloud', href: '/settings/bring' }]) : []), ...(o.empty ? list('none', [{ id: 'none', title: o.empty.title, detail: o.empty.detail }]) : []),
    ...(w ? [{ id: 'whole', k: 'figures', items: [{ label: 'Altogether', value: w.value }, ...(w.land?.value ? [{ label: w.land.name, value: w.land.value }] : []), ...(w.water?.value ? [{ label: w.water.name, value: w.water.value }] : [])] } satisfies Part, ...quietly('whole:but', [w.land?.said, w.water?.detail && `${w.water.name}: ${w.water.detail}`, w.but].filter(Boolean).join('\n'))] : []),
    ...(ridge.length > 1 ? [{ id: 'ridge', k: 'line', title: w!.label, points: ridge.map((p) => p.value), says: `${w!.label}. ${ridge[0]!.day}: ${ridge[0]!.said}. ${ridge.at(-1)!.day}: ${ridge.at(-1)!.said}.`, ends: [ridge[0]!.day, ridge.at(-1)!.day] } satisfies Part] : []),
    ...list('asked', o.asked.map((a) => ({ id: `asked:${a.id}`, title: a.title, detail: a.ask, acts: [{ id: `balance:${a.id}`, label: 'Change the balance' }] }))),
    ...list('due', shown.map((d): Row => ({ id: `due:${d.id}`, title: d.title, detail: d.detail, end: d.amount, ...(d.late ? { tone: 'late' } : {}), href: itemHref(d.id), ...(d.pay ? { acts: [{ id: `pay:${d.id}`, label: d.pay }] } : {}) })), { title: 'Coming up', ...(o.due.length > o.few + 1 ? { end: { id: 'every', label: o.every ? 'Show fewer' : `All ${o.due.length}` } } : {}) }), ...quietly('due:all', o.toPay && o.due.length > 1 ? `${o.toPay} to pay` : ''),
    ...list('between', o.between.map((b) => ({ id: `between:${b.id}`, title: b.title, detail: b.detail, acts: [{ id: `see:${b.id}`, label: 'See what it’s for' }] })), { title: 'Between you' }),
    ...(m ? [...(m.none ? [] : [{ id: 'month', k: 'bars', title: `In and out: ${m.name}. ${m.said}`, rows: [{ name: 'In', ...m.in }, { name: 'Out', ...m.out }] } satisfies Part]), ...list('latest', m.latest.map((p) => ({ id: `paid:${p.id}`, title: p.title, ...(p.detail ? { detail: p.detail } : {}), end: p.amount, href: itemHref(p.id) })), { title: m.none ? 'In and out' : 'Latest', end: { id: 'payments', label: 'See all', href: '/money/payments' } })] : []),
    ...(o.round ? list('round', [{ id: 'round', title: o.round, glyph: 'repeat', href: wholeOf(o.at) }]) : []),
    ...list('had', [...o.had.map((h) => ({ id: `had:${h.id}`, title: h.name, ...(h.detail ? { detail: h.detail } : {}), end: h.value, href: h.href })), ...(o.more ? [{ id: 'had:all', title: `All ${o.more} of your investments`, href: '/money/held' }] : [])], { title: 'What you have' }),
    ...(o.earns ? [{ id: 'earns', k: 'bars', title: `${o.earns.value} ${o.earns.name}`, rows: o.earns.parts.map((p) => ({ name: p.name, value: p.value, part: p.share })) } satisfies Part] : []), ...list('glances', o.glances.map((g) => ({ id: `glance:${g.id}`, title: g.value, detail: g.name, href: g.href }))),
    { id: 'add', k: 'acts', acts: adds },
    ...list('rest', [['bills', 'Bills'], ['subscriptions', 'Subscriptions'], ['payments', 'In and out'], ['held', 'Investments'], ['accounts', 'Accounts']].map(([id, title]) => ({ id: `part:${id}`, title: title!, href: `/money/${id}` })).concat([{ id: 'part:bin', title: 'Bin', href: '/bin?kind=money' }]), { title: 'Everything in Money' })] };
}
