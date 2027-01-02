// A good way off: bills that come seldom, those that have gone up, and putting a little by for one from each payday.
import type { Bill } from './due.ts';
import type { Facts, P } from './facts.ts';
import { paydaysOf, type Pays } from './payday.ts';
import { daysBefore } from './rounds.ts';
import { slice, type Spans } from './spans.ts';
import type { Ahead, Purse, PurseIn } from './types.ts';
import { nextDay, shortOf } from './when.ts';
import { num, str } from './working.ts';

/** What every reminder of Money's is called, and all that it ever says: a to-do is seen on a locked phone. */
export const LOOK = 'Have a look in Money';
/** The next day of a bill from today on. A subscription moves itself on. */
export const waitsOn = (b: Bill, today: string): string | null => { const d = b.x.data; return b.waits && b.waits < today && d.kind === 'subscription' ? d.repeat ? nextDay(d.repeat, d.due!, str(num(today) - 1), shortOf(b.x)) : null : b.waits; };
export function aheadOf(f: Facts, bills: Bill[], currency: string): Ahead[] {
  const today = str(f.today); return bills.flatMap((b): Ahead[] => {
    const d = b.x.data, r = d.repeat, n = r?.interval ?? 1, on = waitsOn(b, today); if (!on || !b.next || d.amount > 0 || d.currency !== currency) return []; const away = num(on) - f.today, is = !r ? 'once' : r.every === 'year' || (r.every === 'month' && n >= 12) ? 'yearly' : (r.every === 'month' && n >= 3) || (r.every === 'week' && n >= 13) ? 'seldom' : null;
    return is && away > 30 && away <= 180 ? [{ id: b.x.id, title: b.x.title, amount: b.next, on, is }] : [];
  }).sort((a, b) => a.on < b.on ? -1 : a.on > b.on ? 1 : a.title !== b.title ? a.title < b.title ? -1 : 1 : a.id < b.id ? -1 : 1);
}
/** Those that came to more the last time, after twice running at the same. One that's different every time says nothing. */
export function upOf(f: Facts, bills: Bill[]): Purse['up'] {
  const up: Purse['up'] = {}; for (const b of bills) { if (b.x.data.amount > 0) continue; const its = b.its.map((p) => ({ on: p.on, day: p.day, n: -p.amount })), now = its[0]; if (!now) continue; let k = 1; while (its[k]?.n === now.n) k++; const was = its[k], first = its[k - 1]!; if (was && its[k + 1]?.n === was.n && now.n - was.n >= Math.max(50, was.n / 100) && f.today - first.day <= 100) up[b.x.id] = { by: now.n - was.n, since: was.on, now: now.n }; } return up;
}
const upTo = (amount: number, parts: number) => { const each = amount / parts, step = each < 2000 ? 100 : 500; return Math.ceil(each / step) * step; };

/** What's being put by for one bill: the reminders there are, and what they come to. */
export interface Putting { b: Bill; /** the day of it they're for */ on: string; each: number; tasks: PurseIn['tasks']; /** the days of them: two made for one day, on two devices at once, are one */ days: { on: string; done: boolean }[]; paid: boolean }
/** Every bill there are reminders of ours for. All of them count, ticked or not, so that what's put by each time never changes. */
export function puttingBy(bills: Bill[], tasks: PurseIn['tasks'], currency: string): Putting[] {
  const ours = tasks.filter((t) => t.title === LOOK && t.due); return ours.length ? bills.flatMap((b): Putting[] => {
    const all = ours.filter((t) => t.links.includes(b.x.id)).sort((x, y) => x.due! < y.due! ? -1 : x.due! > y.due! ? 1 : x.id < y.id ? -1 : 1), last = all.at(-1)?.due?.slice(0, 10), d = b.x.data; if (!last || !b.next || d.amount > 0 || d.currency !== currency || !(b.waits || b.paidOn)) return []; let on = b.waits ?? d.due ?? b.paidOn!;
    // (once it's paid it has moved on, and they were for the day before)
    if (b.waits && d.repeat) for (const x of daysBefore(d.repeat, b.waits, shortOf(b.x))) { if (x < last) break; on = x; } const since = str(num(on) - 400), its = all.filter((t) => t.due!.slice(0, 10) > since && t.due!.slice(0, 10) <= on); const days = [...new Set(its.map((t) => t.due!.slice(0, 10)))].map((x) => ({ on: x, done: its.some((t) => t.done && t.due!.slice(0, 10) === x) })); return its.length ? [{ b, on, each: upTo(b.next, days.length), tasks: its, days, paid: !b.waits || on < b.waits }] : [];
  }).sort((x, y) => x.on < y.on || (x.on === y.on && x.b.x.id < y.b.x.id) ? -1 : 1) : [];
}
/** What to take off what's free for it: this payday's part; or, in the span the bill itself is in, less than nothing by what's been put by already, as the bill is in the sums whole. Neither, where it's been seen to go to another account, or to come back from one. */
export function asideOf(f: Facts, { now, last }: Spans, all: Putting[], savings: (p: P) => boolean): number {
  const from = str(now.from), to = str(now.to), moved = all.length ? slice(f.all, now.from, last).filter((p) => f.isMoved(p)) : []; return all.reduce((n, { b, on, each, days, paid }) => {
    const gone = b.its.some((p) => p.day >= now.from && p.day <= last && (p.pays?.on === on || Math.abs(p.day - num(on)) <= 21)); if ((on >= from && on <= to) || (paid && gone)) { const had = Math.min(b.next, each * days.filter((t) => t.done && t.on < from).length); return !had || moved.some((p) => p.amount >= Math.min(each, had) && !savings(p)) ? n : n - had; }
    return paid || !days.some((t) => t.on >= from && t.on <= to) || moved.some((p) => -p.amount >= each) ? n : n + Math.min(b.next, each);
  }, 0);
}
/** What it would take, from each payday before it: an offer, where nothing's being put by for it yet. */
export function byFor(f: Facts, pays: Pays[], bill: { id: string; title: string; amount: number; on: string }): Purse['by'] { const on = paydaysOf(pays, f.today, num(bill.on) - 1); return on.length && on.length <= 12 ? { id: bill.id, title: bill.title, each: upTo(bill.amount, on.length), on: on.map(str), tasks: [], done: 0 } : null; }
