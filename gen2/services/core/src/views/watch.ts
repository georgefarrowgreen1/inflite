// Price alerts, and the evening summary: what someone is due to be told now, and when to look again. Nothing is remembered here: a note
// has the same id however often it's asked for, and live, which asks, tells each of them once. Nor does this say whether now's a good
// time, or whether they want to hear of money at all: that's for live's notices. What the first InFlite still keeps, it still tells of.
import type { AnswerOf, ItemOf } from '@inflite/contract';
import { iso, type Handlers } from '@inflite/server';
import type { Env } from '../env.ts';
import { partsHere } from '../homes.ts';
import { alertsOf, type Alert } from '../own-alerts.ts';
import { pricesFor, type Chart, type Kept, type Quote, type Rates } from '../prices/index.ts';
import { isOpen, nextOpen } from '../prices/session.ts';
import { toItem, visible, type Row } from '../store.ts';
import { planOf } from './plan.ts';
import { clip, listOf, money } from './say.ts';
import { DAY, HOUR, MIN, addDays, dayAt, instantOn, startOf, timeAt, weekday, zoneOr } from './when.ts';
import { asSaid, minorOf, moved, pence, sold, symbolOf, thingOf, tradedToday, valued, type Known, type Thing } from './worth.ts';

type Note = AnswerOf<'money.watch'>['notes'][number]; export type What = 'pct' | 'above' | 'below';
const LONDON = 'Europe/London', EVENING = '16:35';
/** how often to look while a market's open; how long after it opens the first look is; how long after it shuts its closing price can still come; how old a price may be, and how long after its market shuts it's still news; how late a price can be that they were looking at as they set one */
const LOOK = 10 * MIN, OPENED = 5 * MIN, SETTLES = 45 * MIN, NEWS = 6 * HOUR, LATE = 20 * MIN;
/** Bought and sold at any hour, so there's no waiting for it to shut. */
const always = (q: Quote) => q.kind === 'crypto' || q.kind === 'currency';
/** When the market its price is from shuts, or shut. Null when nothing says: the hours it has may be the next day's already. */
const shutsAt = (q: Quote) => q.hours && !always(q) && !(q.time !== null && q.time < q.hours.from) ? q.hours.to : null;
/** When it shuts by the hours it usually keeps, if by those it has opened in the last day: for when nothing says so of today. */
const usualEnd = (q: Quote, now: number) => { if (!q.hours || always(q)) return null; const from = nextOpen(q, now - DAY)!; return from > now ? null : from + q.hours.to - q.hours.from; };
/** Whether it has shut and its last price is in: there's an auction after the bell, and what comes free is late. After a while, what there is will do. */
const settled = (q: Quote, now: number) => { const shut = shutsAt(q); return shut === null ? q.time === null || now >= q.time + SETTLES : now >= shut && (now >= shut + SETTLES || (q.time !== null && q.time >= shut)); };

/* ---- alerts ---- */
/** Until when a price is still worth telling. */
const newsUntil = (q: Quote) => (shutsAt(q) ?? q.time ?? 0) + NEWS;
/** Which of what they asked for today's price has done. Above and below go by the day's highest and lowest, so one that came back between two looks
 *  still counts, and by the last close, so that one that's been there for days isn't told of again. Never from a price that's old. */
export function due(a: Alert, { value: q, stale }: Kept<Quote>, now: number): What[] {
  const { price, before, time } = q; if (stale || price === null || before === null || time === null || !tradedToday(q, now) || now - time >= NEWS || now >= newsUntil(q)) return [];
  const high = Math.max(price, q.day?.high ?? price), low = Math.min(price, q.day?.low ?? price);
  return [...a.pct !== undefined && Math.abs(moved(q, now) ?? 0) >= a.pct ? ['pct' as const] : [], ...a.above !== undefined && before <= a.above && high > a.above ? ['above' as const] : [], ...a.below !== undefined && before >= a.below && low < a.below ? ['below' as const] : []];
}
/** Whether it has gone past since then, by the day's chart. They could see where it was as they set it, and where it had been before that isn't what they asked. */
export function passedSince(c: Chart, what: 'above' | 'below', level: number, since: number): boolean {
  let was = false; for (const p of [...c.points, ...c.price !== null && c.time !== null ? [{ at: c.time, price: c.price }] : []]) { const is = what === 'above' ? p.price > level : p.price < level; if (is && !was && p.at > since) return true; was = is; } return false;
}
/** When this one was last set, if that was since `from`. */
async function setSince(db: D1Database, item: string, account: string, what: What, from: number): Promise<number | null> {
  const { results } = await db.prepare("SELECT at, before, after FROM journal WHERE item = ?1 AND at >= ?2 AND did IN ('made', 'changed') AND after IS NOT NULL ORDER BY at DESC, version DESC LIMIT 100").bind(item, from).all<{ at: number; before: string | null; after: string }>();
  const said = (row: string | null) => row === null ? undefined : alertsOf(JSON.parse(row) as Row).find((a) => a.id === account)?.[what]; return results.find((r) => said(r.before) !== said(r.after))?.at ?? null;
}
/** A price, to the penny, and as the screens say it: in pence under a pound, and in its first few figures under a cent. What they asked for is said as they gave it, and one that would read as that when it's past it has what comes after. */
function priced(n: number, { kind, currency }: Quote, past?: number): string {
  // (an index is in points, whatever money its market's in)
  const points = kind === 'index' || currency === 'XXX'; if (currency === 'GBP' && !points && n < 1) return `${(n * 100).toLocaleString('en-GB', { maximumSignificantDigits: 5 })}p`;
  const most = Math.round(Math.log10(minorOf(currency))), fine = n < 1 || (past !== undefined && n.toFixed(most) === past.toFixed(most)), digits = n < .01 ? { maximumSignificantDigits: 4 } : { minimumFractionDigits: past === n && Number.isInteger(n) ? 0 : most, maximumFractionDigits: fine ? Math.max(most, 4) : most };
  return points ? n.toLocaleString('en-GB', digits) : n.toLocaleString('en-GB', { style: 'currency', currency, currencyDisplay: 'narrowSymbol', ...digits });
}
/** What's said of one. */
export function noteOf(i: Pick<ItemOf<'money'>, 'id' | 'title'>, a: Alert, what: What, q: Quote, zone: string): Note {
  const level = a[what]!, price = q.price!, name = clip(i.title, 80), by = (price / q.before! - 1) * 100, at = `at ${timeAt(zone, q.time!)}`, way = by < 0 ? 'down' : 'up', per = (n: number) => `${+Math.abs(n).toFixed(1)}%`;
  // (it's named by what it's about, so the same asked of one thing in two places is said once. The day is its market's, and with what they asked for in it, one that's changed is another)
  const it = { id: `price:${q.symbol}:${what}:${level}:${dayAt(zoneOr(q.zone), q.time!)}`, url: `/money/held/${i.id}`, until: iso(newsUntil(q)) }; if (what === 'pct') return { ...it, title: `${name} is ${way} ${per(by)}`, body: `${priced(price, q)} ${at}. You asked to hear about ${level}% or more.` };
  const said = priced(level, q, level), above = what === 'above'; if (above ? price > level : price < level) return { ...it, title: `${name} is ${what} ${said}`, body: `${priced(price, q, level)} ${at}${per(by) === '0%' ? '' : `, ${way} ${per(by)} today`}.` };
  return { ...it, title: `${name} went ${what} ${said}`, body: `It’s been as ${above ? 'high' : 'low'} as ${priced(above ? q.day!.high : q.day!.low, q, level)} today, and was ${priced(price, q, level)} ${at}.` };
}
/** When to look at one again: often while it's changing, and until its closing price is in; then not before it next opens. */
export function lookAgain(k: Kept<Quote> | null | undefined, now: number): number {
  if (k === null) return now + DAY; if (!k || k.stale || isOpen(k.value, now)) return now + LOOK; const q = k.value, { hours } = q; if (!hours) return now + 3 * LOOK; if (now >= hours.to && !settled(q, now)) return now + LOOK;
  // (by its usual hours it ought to be open: today's haven't come yet, or it's a holiday there)
  return (usualEnd(q, now) ?? 0) > now ? now + 3 * LOOK : nextOpen(q, now)! + OPENED;
}

/* ---- the evening ---- */
/** Whether it's come: London's weekdays, once its own market has shut. */
const isEvening = (now: number) => { const day = dayAt(LONDON, now); return weekday(day) <= 5 && now >= instantOn(LONDON, day, EVENING); };
/** The next one after now. */
function nextEvening(now: number): number { for (let day = dayAt(LONDON, now); ; day = addDays(day, 1)) { const at = instantOn(LONDON, day, EVENING); if (weekday(day) <= 5 && at > now) return at; } }
/** What a summary says to someone who hasn't said it may say how much: anyone can read a notice on a locked phone, so it's nothing of how they did, not even which way. */
const PLAIN = { title: 'Your investments today are ready to see', body: 'Open Money for how the day went.' };
/** How the day went, once every market they hold something in that traded today has shut and its last prices are in; and when to look again. `amounts`: they've said it may say how much. */
export function evening(held: readonly Thing[], quotes: Known<Quote>, rates: Kept<Rates>, now: number, amounts = false): { note: Note | null; next: number } {
  const day = dayAt(LONDON, now), from = instantOn(LONDON, day, EVENING), over = startOf(LONDON, addDays(day, 1)), wait = (at: number) => ({ note: null, next: at < over ? at : nextEvening(now) }); if (!isEvening(now)) return { note: null, next: nextEvening(now) };
  // (an old price is no price, and nor is one with no rate to put it in pounds. One that has stopped coming holds up the rest until an hour after its market shuts, and then it's left out, and named)
  const symbols = [...new Set(held.map((t) => symbolOf(t.data)!))], behind = symbols.some((s) => { const k = quotes.get(s); return k === undefined || (k !== null && (k.stale || (k.value.currency !== 'GBP' && !rates.value.per[k.value.currency]))); }), good = new Map([...quotes].filter(([, k]) => k && !k.stale)), all = symbols.flatMap((s) => good.get(s)?.value ?? []), late = symbols.flatMap((s) => { const k = quotes.get(s); return k?.stale ? usualEnd(k.value, now) ?? [] : []; }), today = all.filter((q) => tradedToday(q, now)), markets = today.filter((q) => !always(q)), shuts = Math.max(from, ...late, ...markets.map((q) => shutsAt(q) ?? 0));
  if (late.some((at) => at > now) || markets.some((q) => !settled(q, now))) return wait(Math.max(now, shuts) + OPENED); if (behind && (!today.length || now < shuts + HOUR)) return wait(now + LOOK);
  // (a holiday, wherever it is they hold: there's nothing to say. What's sold at any hour only counts by itself when it's all there is)
  if (!today.length || (!markets.length && !all.every(always))) return { note: null, next: nextEvening(now) };
  const w = valued(held, good, rates, now); if (w.lines.every((l) => l.value === null)) return wait(now + LOOK);
  const sign = Math.sign(w.change), most = w.lines.reduce((a, b) => b.made * sign > a.made * sign ? b : a), left = w.lines.filter((l) => l.value === null).map((l) => clip(l.thing.title, 60)), little = Math.abs(w.change) < minorOf(w.currency), some = Math.abs(w.change) >= 10 * minorOf(w.currency) ? pence(Math.round(w.change / minorOf(w.currency)), minorOf(w.currency))! : w.change;
  const note = { id: `evening:${day}`, url: '/money/held', until: iso(over) }, next = nextEvening(now); if (!amounts) return { note: { ...note, ...PLAIN }, next };
  const body = [!little && w.lines.length > 1 && most.made * sign > Math.abs(w.change) / 2 && `${clip(most.thing.title, 80)} did most of it.`, left.length > 0 && `This leaves out ${left.length > 3 ? `${left.length} that` : `${listOf(left)}, which`} InFlite couldn’t price.`].filter(Boolean).join(' ');
  return { note: { ...note, title: little ? 'Your investments have barely moved today' : `Your investments are ${sign < 0 ? 'down' : 'up'} ${money(some, w.currency)} today`, body }, next };
}

/** Whether it's one the first InFlite has, and tells of itself: until their investments have moved. */
export const olders = (me: string, here: ReadonlySet<string>) => (i: ItemOf<'money'>): boolean => i.source === 'gen1-markets' && i.owner === me && !here.has('gen1-markets');
/** What they hold, so not what's followed or all sold: what an evening is about. */
export const holds = (i: ItemOf<'money'>): boolean => i.data.kind === 'holding' && !sold(i.data);

/** With whatever gives the prices: the one there is, or one a test makes up. */
export const watchWith = (from: typeof pricesFor): Pick<Handlers<'core', Env>, 'money.watch'> => ({
  async 'money.watch'(c) {
    const db = c.env.DB, me = c.actor.account, now = +c.now, zone = zoneOr(c.actor.zone), [{ results }, plan, here] = await Promise.all([visible(db, c.actor).then((spaces) => db.prepare("SELECT * FROM items WHERE deleted IS NULL AND type = 'money' AND space IN (SELECT value FROM json_each(?1)) AND json_extract(data, '$.kind') IN ('holding', 'watch') ORDER BY owner <> ?2, title, id").bind(JSON.stringify(spaces), me).all<Row>()), planOf(db, me), partsHere(db, me)]);
    const all = results.map((r) => toItem(r, c.actor) as ItemOf<'money'>), there = olders(me, here);
    const asked = all.flatMap((i) => { const alert = i.data.alerts?.find((a) => a.id === me), symbol = symbolOf(i.data); return alert && symbol && !there(i) && !thingOf(i, zone).given ? [{ i, alert, symbol }] : []; });
    const holdings = all.filter(holds), held = plan.evening && !holdings.some(there) ? holdings.map((i) => thingOf(i, zone)).filter((t) => !asSaid(t)) : [], tonight = held.length > 0 && isEvening(now);
    const want = [...new Set([...asked.map((x) => x.symbol), ...tonight ? held.map((t) => symbolOf(t.data)!) : []])], prices = want.length ? from(c) : null, quotes: Known<Quote> = prices ? await prices.quotes(want) : new Map(), notes: Note[] = [], next: number[] = [];
    for (const { i, alert, symbol } of asked) {
      const k = quotes.get(symbol); next.push(lookAgain(k, now)); if (!k) continue;
      for (const what of due(alert, k, now)) {
        const n = noteOf(i, alert, what, k.value, zone); if (notes.some((x) => x.id === n.id)) continue;
        if (what !== 'pct') { const since = await setSince(db, i.id, me, what, startOf(zoneOr(k.value.zone), dayAt(zoneOr(k.value.zone), now))); if (since !== null) { const chart = await prices!.chart(symbol, 'day').catch(() => null); if (!chart?.value || !passedSince(chart.value, what, alert[what]!, since - LATE)) continue; } }
        notes.push(n);
      }
    }
    if (tonight) { const abroad = [...new Set([...quotes.values()].flatMap((k) => k && k.value.currency !== 'GBP' ? [k.value.currency] : []))], e = evening(held, quotes, await prices!.rates(abroad), now, !!plan.amounts); if (e.note) notes.push(e.note); next.push(e.next); } else if (held.length) next.push(nextEvening(now));
    // (one that was told with amounts may be waiting for quiet hours to end: what they've said since goes for that too, whether or not there's a price just now to make another by)
    return { notes, ...(!plan.evening ? { evening: null } : plan.amounts ? {} : { evening: PLAIN }), next: next.length ? iso(Math.min(...next)) : null };
  },
});
export const watchViews = watchWith(pricesFor);
