// What the app's Money says once its sums are sure (../parts/purse.ts): the figure and the line under it, from one pay to the next, and what can be gone into from there: a colour, a cost tried, the year, and the one
// thing that's offered or asked. Nothing's added up here but what the strip puts together as Other: every figure is the sums' own, put into words the app can show as they are. Pure.
import type { ItemData } from '@inflite/contract';
import { costsFor, tried as triedOf, type Due as Owed, type Offer, type Pay, type Purse, type Sort, type Tried } from '../parts/purse.ts';
import { addDays, cap, dateName, dayShort, daysFrom, listOf, money, monthName, weekdayName, within } from '../parts/words.ts';
import type { Act } from './paper.ts';
import type { Due } from './parts-rooms.ts';
import type { ShelfMoney, ShelfPurse, ShelfSort, ShelfTry, ShelfYear } from './parts-shelf.ts';
import { clip } from './rooms-paper.ts';
import type { MoneyIn } from './shelf-paper.ts';

/** A bill or a subscription as it's kept: what it's called, and whether it's split. */
export interface Bill { id: string; title: string; data: Pick<ItemData['money'], 'amount' | 'currency' | 'due' | 'split'> }
export interface PurseOf {
  purse: Purse; today: string; /** every bill and subscription there is, whenever it's due */ bills: Bill[]; guest: boolean; online: boolean; /** some of what went out this time was written down by hand, and isn't a bank's word for it */ byHand?: boolean;
  /** the sums a cost is tried with: the package's own, but where a test has some made up */ cost?: { costsFor(p: Purse): number[]; tried(p: Purse, cost: number): Tried | null };
}
/** The fixed name of every reminder Money makes: it's seen on a locked phone, and by whoever can see their to-dos, so it says nothing of what it's for. */
export const LOOK = 'Have a look in Money';
const TITLE = 120, SAID = 140, BILLS = 6, TOP = 3, ROWS = 6, LATE = 4, FEW = 3, AHEAD = 5, UPS = 2, SPENT = '/money/spent';
const WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'], said = (n: number) => WORDS[n] ?? String(n), sum = (l: number[]) => l.reduce((n, x) => n + x, 0), three = (n: number) => Math.round(n * 1000) / 1000;
const SUMS: NonNullable<PurseOf['cost']> = { costsFor, tried: triedOf };
const itemHref = (id: string) => `/item/${encodeURIComponent(id)}`, go = (id: string, label: string): Act => ({ id, label, kind: 'go' }), act = (id: string, label: string): Act => ({ id, label });
/** “the 31st”, for a day that's near enough for that to be only one; “24 January” after that. */
export const theDay = (day: string, today: string): string => { const n = Number(day.slice(8)), end = n > 10 && n < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'; return Math.abs(daysFrom(today, day)) < 28 ? `the ${n}${end}` : dateName(day, today); };
/** “tomorrow”, “Thursday”, “the 31st”. */
const dayNear = (day: string, today: string) => { const n = daysFrom(today, day); return n < 7 && n > -2 ? dayShort(day, today) : theDay(day, today); }, onDay = (day: string, today: string) => { const s = dayNear(day, today); return /^(?:today|tomorrow|yesterday)$/.test(s) ? s : `on ${s}`; };
/** So much a day: to the nearest pound, and under ten of them to the penny. */
export const aDay = (n: number, currency: string): string => money(n >= 1000 ? Math.round(n / 100) * 100 : n, currency);
/** In thousandths, and all of them come to a thousand: what's lost by leaving off the rest goes to whichever lost most. */
export function shares(all: readonly number[]): number[] {
  const whole = sum([...all]), of = all.map((x) => x * 1000 / whole), low = of.map(Math.floor), short = 1000 - sum(low); for (const [, i] of of.map((x, i) => [x - low[i]!, i] as const).sort((a, b) => b[0] - a[0] || a[1] - b[1]).slice(0, short)) low[i]!++; return low.map((n) => n / 1000);
}

/* ---- the figure, and the line under it ---- */
/** When payday is, or the first day after this time. */
const nextOf = (p: Purse) => p.payday?.next ?? addDays(p.span.to, 1);
/** Payments stop short of today, or the pay's day has come and it isn't here: it's all as it was at the end of that day. */
const asAt = (p: Purse): string | undefined => p.behind >= LATE || p.span.waits ? [p.seen, p.span.to].sort()[0]! : undefined;
/** What's left once all that's known to be still to leave has: the least that either the payments or the accounts say. */
const endOf = (p: Purse) => (p.have && !p.have.under ? Math.min(p.left, p.have.amount) : p.left) - sum(p.due.map((d) => d.amount)) - p.aside, byBalance = (p: Purse) => !!p.have && !p.have.under && p.have.amount < p.left;
/** What's due before then in another currency, and what else usually comes in: said after the rest, and never added in. One of each. */
function alsoSaid(p: Purse, today: string): string { const all = p.also.flatMap((x) => { const on = onDay(x.on, today); return [[x.is, x.is === 'currency' ? `${money(Math.abs(x.amount), x.currency)} ${on}` : `${money(Math.abs(x.amount), x.currency)} usually comes ${on}`]] as const; }), one = (is: string) => all.find((x) => x[0] === is)?.[1]; return listOf([one('currency'), one('income')].filter((s): s is string => !!s)); }
/** Under the figure. `bills`: there are some in Money at all. */
function saysOf(p: Purse, today: string, bills: boolean): string {
  const cash = (n: number) => money(n, p.currency), at = asAt(p), until = nextOf(p), pays = p.span.is === 'pay', owed = sum(p.due.map((d) => d.amount));
  if (p.left < 0) return at ? `more out than in by ${dateName(at, today)}` : pays ? `more out than in since ${theDay(p.span.from, today)}` : 'more out than in'; if (at) return `left on ${dateName(at, today)}`; if (!pays) return 'left this month';
  if (p.have?.under) return `left, but ${clip(p.have.under.account, 40) || 'an account'} is ${cash(p.have.under.amount)} overdrawn`;
  const less = (word: string) => listOf([...(owed || bills ? [word] : []), ...(p.aside ? [`${cash(p.aside)} put by`] : [])]), also = alsoSaid(p, today), often = p.due.find((d) => d.is === 'regular'), and = also ? `, and ${also}` : '';
  if (!p.rate) return endOf(p) < 0 ? `left, with ${listOf([...(owed ? [`${cash(owed)} of bills`] : []), ...(p.aside ? [`${cash(p.aside)} to put by`] : [])])} before ${dayNear(until, today)}${byBalance(p) ? `, and ${cash(p.have!.amount)} in your accounts` : ''}` : `left until ${dayNear(until, today)}${and}`;
  const after = less('bills'), after_ = after ? ` after ${after}` : '', by = byBalance(p) ? ', going by your balance' : '';
  if (p.rate.days <= FEW) return after || by ? `${cash(p.rate.free)}${after_}, until ${dayNear(until, today)}${by}${and}` : `left until ${dayNear(until, today)}${and}`;
  return `about ${aDay(p.rate.day, p.currency)} a day${after_}${often ? `, and ${cash(often.amount)} that usually goes ${onDay(often.on, today)}` : ''}${by}${and}`;
}
/** The line: what was left at the end of each day, and where what's still to leave leaves it. Between the least and the most of all of those, and nothing. */
function lineOf(p: Purse) { const last = endOf(p), all = [...p.days.map((d) => d.left), last, 0], low = Math.min(...all), tall = Math.max(...all) - low || 1, of = (n: number) => three((n - low) / tall); return { of, last: of(last), ...(low < 0 ? { zero: of(0) } : {}), /* how far down a cost takes the end of it: under nothing where it's more than there is */ to: (n: number) => Math.max(-1, of(n)) }; }

/* ---- bills ---- */
/** Everything still to leave before the next pay, what's late first and then what's due by tomorrow. Those in another currency, and those with no day, are as they were. */
function billsOf(o: PurseOf): { bills: Due[]; soon?: MoneyIn['soon'] } {
  const { purse: p, today } = o, by = new Map(o.bills.map((b) => [b.id, b])), soon = addDays(today, 1), { from, to, long } = p.span, cash = (n: number) => money(n, p.currency), had = new Set(p.due.map((d) => d.id));
  const when = (d: Owed) => { const up = p.up[d.id], its = by.get(d.id), whole = its && Math.abs(its.data.amount); return [d.is === 'late' ? 'Late' : d.is === 'ticked' ? 'Marked paid' : d.is === 'taken' || d.is === 'regular' && d.on < today ? 'Not seen yet' : d.is === 'regular' ? `Usually ${dayNear(d.on, today)}` : cap(dayShort(d.on, today)), (its?.data.split?.length ?? 0) > 1 && whole && d.amount < whole ? 'your share' : '', up ? `up ${cash(up.by)} since ${monthName(up.since)}` : ''].filter(Boolean).join(', '); };
  const own = p.due.map((d) => ({ d, rank: d.is === 'late' ? 0 : d.is === 'due' && d.on <= soon ? 1 : 2, on: d.on, row: { id: `bill:${d.id}`, title: clip(d.title, TITLE) || 'Something to pay', when: when(d), amount: cash(d.amount), href: d.is === 'regular' ? SPENT : itemHref(d.id), ...(d.on >= today && d.on >= from && d.on <= to && long > 1 ? { at: three(daysFrom(from, d.on) / (long - 1)) } : {}), ...(d.is === 'late' ? { late: true as const } : {}) } satisfies Due }));
  const rest = o.bills.filter((b) => { const { due, currency, amount } = b.data, end = addDays(today, 30); return amount < 0 && !had.has(b.id) && (!due || (currency !== p.currency ? due <= end : due > to && due >= today && due <= (p.span.is === 'month' ? end : soon))); })
    .map((b) => { const { due, amount, currency } = b.data, late = !!due && due < today; return { d: { is: late ? 'late' as const : 'due' as const, title: b.title }, rank: late ? 0 : due && due <= soon ? 1 : 2, on: due ?? '9', row: { id: `bill:${b.id}`, title: clip(b.title, TITLE) || 'Something to pay', when: !due ? 'No day on it' : late ? 'Late' : cap(dayShort(due, today)), amount: money(-amount, currency), href: itemHref(b.id), ...(late ? { late: true as const } : {}) } satisfies Due }; });
  const all = [...own, ...rest].sort((a, b) => a.rank - b.rank || a.on.localeCompare(b.on)), first = all[0]; return { bills: all.slice(0, BILLS).map((x) => x.row), ...(first && first.rank < 2 ? { soon: { title: first.row.title, when: first.rank === 0 ? 'late' as const : first.on === today ? 'today' as const : 'tomorrow' as const } } : {}) };
}

/* ---- the strip, and each colour of it ---- */
/** The three that most went on, and the rest of all that went as Other, in grey. Null: fewer than two, which says nothing. */
export function stripOf(sorts: readonly Sort[] | null): (Sort & { /** there's a sort of its own in it */ many?: true })[] | null {
  if (!sorts) return null; const all = sorts.filter((s) => s.out > 0), own = all.filter((s) => s.id !== 'other').toSorted((a, b) => b.out - a.out), rest = [...own.slice(TOP), ...all.filter((s) => s.id === 'other')], strip = [...own.slice(0, TOP), ...(rest.length ? [together(rest)] : [])]; return strip.length < 2 ? null : strip;
}
function together(all: Sort[]): Sort & { many?: true } {
  const long = Math.max(...all.map((s) => s.days.length)), was = all.every((s) => s.was) ? all.map((s) => s.was!) : [], most = Math.max(0, ...was.map((w) => w.days.length)), on = (l: number[], i: number) => l[Math.min(i, l.length - 1)] ?? 0;
  return { id: 'other', label: 'Other', ink: null, out: sum(all.map((s) => s.out)), count: sum(all.map((s) => s.count)), days: Array.from({ length: long }, (_, i) => sum(all.map((s) => on(s.days, i)))), ...(most ? { was: { name: was[0]!.name, days: Array.from({ length: most }, (_, i) => sum(was.map((w) => on(w.days, i)))) } } : {}), pays: all.flatMap((s) => s.pays).sort((a, b) => b.on.localeCompare(a.on)), ...(all.some((s) => s.id !== 'other') ? { many: true as const } : {}) };
}
/** What it went on, in the middle of a line. */
const onWhat = (s: Sort) => s.id === 'other' ? 'on everything else' : s.id === 'cash' ? 'taken out in cash' : `on ${/^[A-Z][a-z]/.test(s.label) ? s.label.charAt(0).toLowerCase() + s.label.slice(1) : s.label}`;
function sortOne(s: Sort & { many?: true }, o: PurseOf): ShelfSort {
  const { purse: p, today } = o, cash = (n: number) => money(n, p.currency), top = Math.max(1, ...s.days, ...(s.was?.days ?? [])), high = (l: number[]) => l.map((n) => three(Math.max(0, n) / top)), at = p.behind >= LATE ? dateName(p.seen, today) : '', b = s.id === 'other' ? undefined : s.beside;
  const much = b && Math.abs(b.by), same = b && much! <= Math.max(500, Math.round((s.out - b.by) / 20)), than = !b ? '' : b.than === 'usual' ? `usual${at ? ' by then' : ''}` : `by ${at ? 'then' : 'now'} in ${s.was?.name ?? 'the time before'}`;
  const says = `${onWhat(s)}${at ? ` by ${at}` : ''}${!b ? '' : same ? `, about the same as ${than}` : `, ${cash(much!)} ${b.by < 0 ? 'less' : 'more'} than ${than}`}`, value = cash(s.out), pays = s.pays.slice(0, ROWS), when = (x: Pay) => cap(dayShort(x.on, today));
  const note = s.id === 'cash' && o.byHand ? 'What you’ve written down as spent counts too.' : s.id === 'other' ? s.many ? undefined : 'Nobody’s sorted these. Tap one to say what it was for.' : pays.some((x) => x.by === 'name') ? 'Some are sorted from their names. Tap one to change it.' : undefined;
  return {
    id: s.id, ...(s.ink === null ? {} : { ink: s.ink }), value, says: clip(says, SAID), about: clip(`${value} ${says}`, SAID), days: high(s.days), at: s.days.map((n, i) => `${cash(n)} by ${dateName(addDays(p.span.from, i), today)}`), ...(s.was ? { was: high(s.was.days), wasName: clip(s.was.name, 40) } : {}),
    rows: pays.map((x) => x.amount > 0 ? { id: x.id, title: 'Money back', when: `${clip(x.title, 60)}, ${within(when(x))}`, amount: cash(x.amount) } : { id: x.id, title: clip(x.title, TITLE) || 'A payment', when: when(x), amount: cash(x.amount) }),
    ...(s.many ? { more: { title: 'All of where it went', href: SPENT } } : s.pays.length > ROWS ? { more: { title: `All ${s.pays.length.toLocaleString('en-GB')}`, href: s.id === 'other' ? SPENT : `${SPENT}/${encodeURIComponent(s.id)}` } } : {}), ...(note ? { note } : {}),
  };
}

/* ---- trying a cost ---- */
/** A day to put it on: “Today”, “Tomorrow”, “Sunday 27th”. */
const dayFor = (day: string, today: string) => daysFrom(today, day) < 2 ? cap(dayShort(day, today)) : `${weekdayName(day)} ${theDay(day, day).slice(4)}`;
function tryOf(o: PurseOf, to: (n: number) => number): ShelfTry | undefined {
  const { purse: p, today } = o, { rate } = p; if (!rate || p.span.is !== 'pay' || !p.payday) return; const cash = (n: number) => money(n, p.currency), sums = o.cost ?? SUMS, steps = sums.costsFor(p).slice(0, 30).flatMap((n) => { const t = sums.tried(p, n); return t ? [t] : []; }); if (!steps.length) return;
  const { next } = p.payday, few = rate.days <= FEW, pay = `payday ${onDay(next, today)}`, usual = p.usual === null ? '' : ` ${aDay(Math.round(p.usual / 100) * 100, p.currency)} a day is usual.`, also = p.also.map((x) => x.is === 'currency' ? ` ${money(Math.abs(x.amount), x.currency)} is due ${onDay(x.on, today)} as well.` : ` ${money(Math.abs(x.amount), x.currency)} usually comes ${onDay(x.on, today)}.`).slice(0, 2).join('');
  const said = (t: (typeof steps)[number]) => { const free = rate.free - t.cost; if (free < 0) return `That’s ${cash(-free)} more than there is after bills.${t.is === 'plain' ? also : ''}`; return t.is === 'easy' ? `Comfortable.${usual}` : t.is === 'just' ? `Just about.${usual}` : t.is === 'tight' ? `That’s tight.${usual}` : few ? `That leaves ${cash(free)} until ${pay}.${also}` : `That leaves ${aDay(t.day, p.currency)} a day until ${dayNear(next, today)}.${also}`; };
  const third = steps.findLastIndex((t) => t.cost <= rate.free / 3);
  return {
    act: 'Try a cost', days: Array.from({ length: Math.min(50, rate.days) }, (_, i) => dayFor(addDays(today, i), today)), from: Math.max(0, third),
    costs: steps.map((t) => ({ cost: cash(t.cost), day: few ? cash(Math.max(0, rate.free - t.cost)) : aDay(Math.max(0, t.day), p.currency), says: `${few ? `until ${dayNear(next, today)}` : 'a day'}, if you spend ${cash(t.cost)}`, is: t.is, end: to(rate.free - t.cost), title: said(t), ...(t.wait ? { wait: true as const } : {}) })),
    wait: `Wait until ${pay} and it’s easy.`, or: `Payday’s ${dayNear(next, today)}.`, ...(p.have ? {} : { note: `This goes by what’s come in and gone out since ${theDay(p.span.from, today)}. There’s no balance to check it with.` }), acts: [go('try:remind', 'Remind me then'), act('try:no', 'Never mind')],
  };
}

/* ---- the year, and what's ahead ---- */
/** “Put £115 by from each of the next three paydays and Bike insurance would be covered.” */
const putSaid = (p: Purse, by: NonNullable<Purse['by']>) => `Put ${money(by.each, p.currency)} by from ${by.on.length === 1 ? 'the next payday' : `each of the next ${said(by.on.length)} paydays`} and ${clip(by.title, 60)} would be covered.`;
/** And how far it's got, once there are reminders. */
function doingSaid(p: Purse, by: NonNullable<Purse['by']>): string { const all = by.on.length, left = all - by.done; return `${money(by.each, p.currency)} from ${all === 1 ? 'payday' : 'each payday'} for ${clip(by.title, 60)}. ${left <= 0 ? all === 1 ? 'It’s done.' : `All ${said(all)} done.` : !by.done ? `${cap(said(left))} to go.` : `${cap(said(by.done))} done, ${said(left)} to go.`}`; }
/** Somebody who's only a guest isn't asked to put anything by; what they've already said they would is still there to be stopped. */
const byOf = ({ purse: p, guest }: PurseOf): ShelfYear['by'] => !p.by ? undefined : p.by.tasks.length ? { text: doingSaid(p, p.by), acts: [act('by:stop', 'Stop')] } : guest ? undefined : { text: putSaid(p, p.by), acts: [go('by:do', 'Do that'), act('by:no', 'Not now')] };
function aheadOf(o: PurseOf): NonNullable<ShelfYear['ahead']> {
  const { purse: p, today } = o, up = (id: string) => { const u = p.up[id]; return u && `up ${money(u.by, p.currency)} since ${monthName(u.since)}`; }, title = (id: string) => o.bills.find((b) => b.id === id)?.title || p.due.find((d) => d.id === id)?.title, soon = new Set(p.ahead.map((a) => a.id));
  const ups = Object.entries(p.up).flatMap(([id, u]) => { const name = title(id); return soon.has(id) || !name ? [] : [{ id: `up:${id}`, title: clip(name, TITLE), says: cap(up(id)!), amount: money(u.now, p.currency), href: itemHref(id) }]; }).slice(0, UPS);
  return [...p.ahead.slice(0, AHEAD - ups.length).map((a) => ({ id: `ahead:${a.id}`, title: clip(a.title, TITLE), says: [dateName(a.on, today), a.is === 'yearly' ? 'once a year' : '', up(a.id)].filter(Boolean).join(', '), amount: money(a.amount, p.currency), href: itemHref(a.id) })), ...ups];
}
function yearOf(o: PurseOf): ShelfYear | undefined {
  const { purse: p, today } = o, y = p.year; if (!y) return; const cash = (n: number) => money(Math.abs(n), p.currency), months = y.months.slice(-12), now = Math.max(0, months.findIndex((m) => m.going)), whole = months.flatMap((m) => m.kept === null || m.partly || m.going ? [] : [m.kept]), high = Math.max(0, ...whole), low = Math.min(0, ...whole), tall = Math.max(high, -low) || 1, at = asAt(p);
  const way = (n: number) => n < 0 ? 'more out than in' : y.sure ? 'kept' : 'more in than out', here = months[now]!, first = months.find((m) => m.id === y.from), since = y.from === `${here.id.slice(0, 4)}-01` ? 'this year so far' : `since ${first?.name ?? monthName(`${y.from}-01`)}`, says = `${way(y.kept)} ${since}`, ahead = aheadOf(o), by = byOf(o);
  return {
    value: cash(y.kept), says, about: `${cash(y.kept)} ${says}`, now, row: { title: 'The year', text: `${cash(y.kept)} ${way(y.kept)} so far` }, back: / to /.test(p.span.name) ? 'Back to now' : `Back to ${p.span.name}`,
    months: months.map((m) => ({ id: m.id, short: m.name.charAt(0), part: m.kept === null ? null : three(Math.min(high, Math.max(low, m.kept)) / tall) || 0, title: m.going ? `${m.name}, not over yet` : m.name, text: m.kept === null ? 'Nothing seen' : m.going ? m.kept < 0 ? `${cash(m.kept)} more out than in so far` : at ? `${cash(m.kept)} left on ${dateName(at, today)}` : `${cash(m.kept)} left so far` : m.partly ? 'Not all of it was seen, so it isn’t counted' : `${cash(m.kept)} ${way(m.kept)}`, ...(m.going ? { going: true as const } : {}), ...(m.partly ? { partly: true as const } : {}) })),
    ...(ahead.length ? { ahead } : {}), ...(by ? { by } : {}),
  };
}

/* ---- the one thing that's offered or asked ---- */
/** What each offer says, and what's pressed for it. Undefined: there's none, or it's one they can't do anything about from here. */
export function offerSaid(o: PurseOf): (NonNullable<ShelfPurse['offer']> & { is: Offer['is'] }) | undefined {
  const { purse: p, today, guest, online } = o, f = p.offer; if (!f || guest) return; const cash = (n: number) => money(Math.abs(n), p.currency), is = f.is;
  switch (f.is) {
    case 'today': {
      // (what it would leave is only said where this pay's here to go by: till then nobody knows what there'll be)
      const t = f.cost === undefined || !p.rate || p.rate.days <= FEW ? null : (o.cost ?? SUMS).tried(p, f.cost), by = f.by && `Put ${cash(f.by.each)} by ${p.by?.on.includes(today) ? 'today ' : ''}for ${clip(f.by.title, 60)}.`, cost = f.cost === undefined ? undefined : `You thought about ${cash(f.cost)}.`, leaves = t && t.is !== 'over' ? `It would leave about ${aDay(t.day, p.currency)} a day.` : undefined, acts = [go('today:done', 'Done')];
      return by ? { is, text: by, ...(cost ? { then: [cost, leaves].filter(Boolean).join(' ') } : {}), acts } : cost ? { is, text: cost, ...(leaves ? { then: leaves } : {}), acts } : { is, text: 'You asked to be reminded to look here.', acts };
    }
    case 'statement': return !online ? undefined : { is, text: `Your ${f.account ? `${clip(f.account, 60)} ` : ''}statement goes up to ${dateName(f.to, today)}.`, then: 'A newer one would bring this up to date.', acts: [go('statement', 'Read a statement'), act('statement:no', 'Not now')] };
    case 'came': return { is, text: `Has your pay come from ${clip(f.income.title, 60)}?`, acts: [go('came', 'It came'), act('came:no', 'Not now')] };
    case 'payday': return f.found.length > 1 ? { is, text: 'Which of these is your pay?', then: listOf(f.found.slice(0, 3).map((x) => clip(x.title, 40)), 'or'), acts: [go('payday', 'Tell InFlite'), act('payday:no', 'Not now')] } : { is, text: 'When are you paid?', then: 'It’s how InFlite knows what’s left a day.', acts: [go('payday', 'Tell InFlite'), act('payday:no', 'Not now')] };
    case 'by': { const by = byOf(o); return by && { is, ...by }; }
    case 'moved': return { is, text: `${cash(f.amount)} goes to ${clip(f.payee, 60)} regularly.`, then: 'Is that moved to your own savings, or spent?', acts: [go('moved:yes', 'Moved'), act('moved:no', 'Spent')] };
    case 'yearly': return { is, text: `You paid ${clip(f.title, 60)} on ${dateName(f.on, today)}.`, then: 'Is that once a year?', acts: [go('yearly:yes', 'Yes'), act('yearly:no', 'No')] };
  }
}
/** The quiet lines after it, four at most: how far it's been seen, where it goes, what's next of what's a good way off, and payday. */
function rowsOf(o: PurseOf, strip: boolean, offer: Offer['is'] | undefined): NonNullable<ShelfPurse['rows']> {
  const { purse: p, today } = o, next = p.ahead[0], pay = p.payday;
  return [
    ...(p.behind >= LATE && offer !== 'statement' ? [{ id: 'seen', title: `Up to date to ${dateName(p.seen, today)}`, text: pay ? 'A newer statement shows what’s left a day' : 'A newer statement has the rest', ...(o.guest || !o.online ? {} : { act: act('statement', 'Read a statement') }) }] : []),
    ...(!strip && p.loose.length ? [{ id: 'where', title: 'Where it goes', text: 'Sort a few payments to see it in colours', href: SPENT }] : []),
    ...(next ? [{ id: 'ahead', title: 'Coming up', text: `${clip(next.title, 60)}, ${dateName(next.on, today)}`, amount: money(next.amount, p.currency), href: itemHref(next.id) }] : []),
    ...(pay ? [{ id: 'payday', title: 'Payday', text: p.span.waits ? `Not seen yet, from ${clip(pay.title, 60)}` : `${dateName(pay.next, today)}, from ${clip(pay.title, 60)}`, act: act('payday', 'Change it') }] : []),
  ];
}

/* ---- all of it ---- */
/** Money with its sums, for an app that can go into them. `was`: as it was without (the calendar month, or what's to pay in the next thirty days), which is still what's said where there's nothing of this time to say. Null: nothing at all. */
export function withPurse(was: MoneyIn | null, o: PurseOf): MoneyIn | null {
  const { purse: p, today } = o, here = p.days.length > 0 && (p.in > 0 || p.out > 0), offer = offerSaid(o), year = yearOf(o), had = was?.month, { is: _, ...asks } = offer ?? { is: 0 };
  const more = (strip: boolean, its: Partial<ShelfPurse>): ShelfPurse => { const rows = rowsOf(o, strip, offer?.is); return { dates: [], ...its, ...(year ? { year } : {}), ...(offer ? { offer: asks as NonNullable<ShelfPurse['offer']> } : {}), ...(rows.length ? { rows } : {}) }; };
  if (!here) return was && { ...was, more: more(!!had?.spent, { dates: (had?.days ?? []).map((d) => d.label.replace(/, .*/, '')) }) };
  const cash = (n: number) => money(n, p.currency), value = cash(Math.abs(p.left)), says = saysOf(p, today, o.bills.length > 0), line = lineOf(p), drawn = p.days.length > 1, due = billsOf(o), strip = stripOf(p.sorts), parts = strip && shares(strip.map((s) => s.out)), cost = tryOf(o, line.to), dates = p.days.map((d) => dateName(d.on, today));
  const spent: ShelfMoney['spent'] = strip ? strip.map((s, i) => ({ id: s.id, label: clip(s.label, 40), value: cash(s.out), part: parts![i]!, ...(s.ink === null ? {} : { ink: s.ink }) })) : undefined;
  return {
    value, over: p.left < 0, says, unit: p.left < 0 ? 'over' : 'left', about: p.left < 0 || /^left\b/.test(says) ? `${value} ${says}` : `${value} left, ${says}`, long: p.span.long, ...due, month: null,
    days: !drawn ? [] : p.days.map((d, i) => { const left = `${d.left < 0 ? '−' : ''}${cash(d.left)} left`, { most } = d; return { label: most ? `${dates[i]}, ${left}` : dates[i]!, value: most ? `${clip(most.title, 60)} ${cash(most.amount)}` : left, part: line.of(d.left) }; }), ...(drawn ? { last: line.last, ...(line.zero === undefined ? {} : { zero: line.zero }) } : {}),
    ...(spent ? { spent } : {}), more: more(!!strip, { dates: drawn ? dates : [], ...(strip ? { sorts: strip.map((s) => sortOne(s, o)) } : {}), ...(cost ? { try: cost } : {}) }),
  };
}
