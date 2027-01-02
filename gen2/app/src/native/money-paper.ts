// What's on the front of Money, in the app's own page for it (money.tsx): what the web's says (../screens/money/front.tsx), in the same order. Every amount in it
// has been put into words by the web's own sums before it gets here, so nothing's added up twice. Pure.
import { list, onward, quietly } from './bits.ts';
import { faced } from './money-alike.ts';
import type { Act, Paper, Part, Row } from './paper.ts';

/** A bill, a subscription or a payment on its line. `pay`: what says it's paid, or has come. */
export interface Due { id: string; title: string; detail: string; amount: string; late: boolean; pay?: string }
export interface Had { id: string; name: string; detail: string; value: string; /** one of their own accounts, whose sheet it has */ item?: string; /** whose face it has, where that isn't its own id */ its?: string; href: string }
export interface MoneyIn {
  /** it draws every page (`whole()`): what was the web's own page is a sheet over this one */ opens?: boolean; /** a line of it opens its own sheet, over whichever page it's on (from 14) */ lines?: boolean;
  at: string; whole: { value: string; land?: { name: string; value?: string; said?: string }; water?: { name: string; value?: string; detail?: string }; but: string | null; label: string; ridge?: { day: string; said: string; value: number }[] } | null;
  asked: { id: string; title: string; ask: string }[]; due: Due[]; /** how many are shown until they ask for the rest */ few: number; every: boolean; toPay: string; between: { id: string; title: string; detail: string }[];
  month: { name: string; said: string; /** what's come in less what's gone out, as they'd see it, and whether more has gone out */ left?: string; over?: boolean; /** what that figure is, where it isn't the calendar month's: “Left until payday” */ label?: string; in: { value: string; part: number }; out: { value: string; part: number }; none: boolean; latest: { id: string; title: string; detail: string; amount: string }[] } | null; round: string; had: Had[]; /** how many investments there are, when they aren't all here */ more: number;
  earns: { value: string; name: string; parts: { name: string; value: string; share: number }[] } | null; glances: { id: string; href: string; value: string; name: string }[]; empty: { title: string; detail: string } | null; coming: { title: string; says: string } | null; guest: boolean; notes: Part[]; /** the app has the glass look: one figure large, the month's shape under it, and what can be added in the corner */ glassy?: boolean;
  /** it's the app that was built from the ground up, which has a line to slide along. */ flow?: boolean; /** what was left at the end of each day of this month so far */ days?: Day[];
  /** (once Money's sums are sure) what it went on, and a cost to try, has a page of its own: what that says. And when they're next paid, for an app that can press it */ sums?: { says: string; payday?: string };
}
export interface Day { day: string; said: string; value: number }
/** The line to slide along, from its lowest to its highest, or none where there'd be only a point. `now`: what the last of it is, as it's said elsewhere on the page. */
export function trackOf(title: string, says: string, days: Day[], now?: string): Extract<Part, { k: 'track' }>[] {
  if (days.length < 2) return []; const all = days.map((d) => d.value), low = Math.min(...all), tall = Math.max(...all) - low;
  return [{ id: 'track', k: 'track', title, says, items: days.map((d, i) => ({ label: d.day, value: now && i === days.length - 1 ? now : d.said, part: tall ? Math.round((d.value - low) / tall * 1000) / 1000 : .5 })) }];
}
/** What's left at the end of each day of the month so far, from what's come in and gone out on each. None where any of it has no day, or it wouldn't come to what the page says is left. */
export function leftBy(all: { day: string | undefined; amount: number }[], today: string, left: number): { on: string; value: number }[] {
  const month = today.slice(0, 7), its = all.filter((x) => x.day?.startsWith(month) && x.day <= today), n = Number(today.slice(8)); let at = 0;
  const days = Array.from({ length: n }, (_, i) => { const on = `${month}-${String(i + 1).padStart(2, '0')}`; for (const x of its) if (x.day === on) at += x.amount; return { on, value: at }; }); return at === left ? days : [];
}
/** A stretch of time as its page says it: what came in, what went out, and what was left at the end of each day so far. */
export interface Time { name: string; /** what the large figure is, where it isn't the calendar month's */ label?: string; left: number; in: number; out: number; currency: string; days: { on: string; left: number }[] }
/** The calendar month. `by`: as InFlite says it, a day at a time and all of it; of the payments there are it can only be told till there are more of them than are sent, which is sixty. */
export function monthFor(m: { currency: string; x: { in: number; out: number }; all: readonly { allDay?: string; data: { amount: number; currency: string } }[] }, by: readonly { on: string; in: number; out: number }[] | undefined, today: string, name: string): Time {
  const left = m.x.in - m.x.out, all = by ? by.map((d) => ({ day: d.on, amount: d.in - d.out })) : m.all.filter((i) => i.data.currency === m.currency).map((i) => ({ day: i.allDay, amount: i.data.amount })); return { name, left, in: m.x.in, out: m.x.out, currency: m.currency, days: leftBy(all, today, left).map((d) => ({ on: d.on, left: d.value })) };
}
/** What can be added to Money, from any page of it. */
export const addsOf = (guest: boolean): Act[] => [{ id: 'add:bill', label: 'A bill', glyph: 'money' }, { id: 'add:subscription', label: 'A subscription', glyph: 'repeat' }, { id: 'add:payment', label: 'A payment', glyph: 'plus' }, { id: 'add:account', label: 'An account', glyph: 'library' }, { id: 'add:holding', label: 'An investment', glyph: 'money' }, ...(guest ? [] : [{ id: 'statement', label: 'Payments from a statement', glyph: 'file' }])];
const itemHref = (id: string) => `/item/${encodeURIComponent(id)}`, itsOwn = (id: string, lines?: boolean) => lines ? { press: `open:${id}` } : { href: itemHref(id) }, face = (id: string, name: string, lines?: boolean) => lines ? faced(id, name) : {};
export function moneyPaper(o: MoneyIn): Omit<Paper, 'at'> {
  const w = o.whole, ridge = w?.ridge ?? [], shown = o.every || o.due.length <= o.few + 1 ? o.due : o.due.slice(0, o.few), m = o.month;
  const adds = addsOf(o.guest);
  const shape: Part[] = m && !m.none ? [{ id: 'month', k: 'bars', title: `In and out: ${m.name}. ${m.said}`, rows: [{ name: 'In', ...m.in }, { name: 'Out', ...m.out }] }] : [], g = o.glassy, sides = [w?.land, w?.water].flatMap((x) => x?.value ? [`${x.name} ${x.value}`] : []);
  // (all they have, where that's known; the month, where it isn't)
  const large: Part[] = !g ? [] : w ? [{ id: 'whole', k: 'figures', items: [{ label: 'Altogether', value: w.value, ...(sides.length ? { detail: sides.join(' · ') } : {}) }] }] : m?.left && !m.none ? [{ id: 'whole', k: 'figures', items: [{ label: m.label ?? (m.over ? `More out than in, ${m.name}` : `Left in ${m.name}`), value: m.left.replace(/^[−-]/, '') }] }] : [];
  // (what the investments have been worth, or else what was left on each day of this month: one line to slide along, and the page's one large figure is what it says now)
  const says = (t: string, d: Day[]) => `${t}. ${d[0]!.day}: ${d[0]!.said}. ${d.at(-1)!.day}: ${d.at(-1)!.said}.`, held = !!o.flow && ridge.length > 1, plain = (v?: string) => v && /^£[\d,.]+$/.test(v) ? v : undefined, only = held && !w!.water && !!plain(w!.value), days = o.flow && !held && m && !m.none ? o.days ?? [] : [];
  const track = held ? trackOf(only ? 'Altogether' : w!.land?.name ?? 'Investments', says(w!.label, ridge), ridge, plain(only ? w!.value : w!.land?.value)) : days.length > 1 ? trackOf(m!.label ?? 'Left this month', says(m!.label ?? `Left in ${m!.name}`, days), days) : [];
  const but = w ? quietly('whole:but', [w.land?.said, w.water?.detail && `${w.water.name}: ${w.water.detail}`, w.but].filter(Boolean).join('\n')) : [], GLYPHS: Record<string, string> = { bills: 'money', subscriptions: 'repeat', payments: 'list', held: 'up', accounts: 'library' };
  return { title: 'Money', look: 'strip', ...(g ? { acts: [{ id: 'add', label: 'Add', glyph: 'plus', acts: adds }] } : {}), parts: [...o.notes, ...(o.coming ? list('coming', [{ id: 'coming', title: o.coming.title, detail: o.coming.says, glyph: 'cloud', href: '/settings/bring' }]) : []), ...(o.empty ? list('none', [{ id: 'none', title: o.empty.title, detail: o.empty.detail }]) : []),
    ...(g ? [...(track.length && (only || !w) ? [] : large), ...(held ? [...track, ...but] : [...but, ...track])] : w ? [{ id: 'whole', k: 'figures', items: [{ label: 'Altogether', value: w.value }, ...(w.land?.value ? [{ label: w.land.name, value: w.land.value }] : []), ...(w.water?.value ? [{ label: w.water.name, value: w.water.value }] : [])] } satisfies Part, ...but] : []),
    ...(ridge.length > 1 && !track.length ? [{ id: 'ridge', k: 'line', title: w!.label, points: ridge.map((p) => p.value), says: `${w!.label}. ${ridge[0]!.day}: ${ridge[0]!.said}. ${ridge.at(-1)!.day}: ${ridge.at(-1)!.said}.`, ends: [ridge[0]!.day, ridge.at(-1)!.day] } satisfies Part] : []), ...(g ? shape : []),
    ...list('asked', o.asked.map((a) => ({ id: `asked:${a.id}`, title: a.title, detail: a.ask, acts: [{ id: `balance:${a.id}`, label: 'Change the balance' }] }))),
    ...list('due', shown.map((d): Row => ({ id: `due:${d.id}`, title: d.title, ...face(d.id, d.title, o.lines), detail: d.detail, end: d.amount, ...(d.late ? { tone: 'late' } : {}), ...itsOwn(d.id, o.lines), ...(d.pay ? { acts: [{ id: `pay:${d.id}`, label: d.pay }] } : {}) })), { title: 'Coming up', ...(o.due.length > o.few + 1 ? { end: { id: 'every', label: o.every ? 'Show fewer' : `All ${o.due.length}` } } : {}) }), ...quietly('due:all', o.toPay && o.due.length > 1 ? `${o.toPay} to pay` : ''),
    ...list('between', o.between.map((b) => ({ id: `between:${b.id}`, title: b.title, detail: b.detail, acts: [{ id: `see:${b.id}`, label: 'See what it’s for' }] })), { title: 'Between you' }),
    ...(m ? [...(g ? [] : shape), ...list('latest', m.latest.map((p) => ({ id: `paid:${p.id}`, title: p.title, ...face(p.id, p.title, o.lines), ...(p.detail ? { detail: p.detail } : {}), end: p.amount, ...itsOwn(p.id, o.lines) })), { title: m.none ? 'In and out' : 'Latest', end: { id: 'payments', label: 'See all', href: '/money/payments' } })] : []),
    ...(o.sums ? list('sums', [{ id: 'spent', title: 'Where it goes', detail: o.sums.says, glyph: 'list', href: '/money/spent' }, ...(o.sums.payday ? [{ id: 'payday', title: 'Payday', detail: o.sums.payday, glyph: 'calendar', press: 'payday' }] : [])]) : []),
    ...(o.round ? list('round', [{ id: 'round', title: o.round, glyph: 'repeat', ...onward(o.at, 'round', o.opens) }]) : []),
    ...list('had', [...o.had.map((h) => ({ id: `had:${h.id}`, title: h.name, ...face(h.its ?? h.id, h.name, o.lines), ...(h.detail ? { detail: h.detail } : {}), end: h.value, ...(h.item ? itsOwn(h.item, o.lines) : { href: h.href }) })), ...(o.more ? [{ id: 'had:all', title: `All ${o.more} of your investments`, href: '/money/held' }] : [])], { title: 'What you have' }),
    ...(o.earns ? [{ id: 'earns', k: 'bars', title: `${o.earns.value} ${o.earns.name}`, rows: o.earns.parts.map((p) => ({ name: p.name, value: p.value, part: p.share })) } satisfies Part] : []), ...list('glances', o.glances.map((g) => ({ id: `glance:${g.id}`, title: g.value, detail: g.name, href: g.href }))),
    ...(g ? [] : [{ id: 'add', k: 'acts', acts: adds } satisfies Part]),
    ...list('rest', [['bills', 'Bills'], ['subscriptions', 'Subscriptions'], ['payments', 'In and out'], ['held', 'Investments'], ['accounts', 'Accounts']].map(([id, title]) => ({ id: `part:${id}`, title: title!, ...(g ? { glyph: GLYPHS[id!]! } : {}), href: `/money/${id}` })).concat([{ id: 'part:bin', title: 'Bin', ...(g ? { glyph: 'bin' } : {}), href: '/bin?kind=money' }]), { title: 'Everything in Money' })] };
}
