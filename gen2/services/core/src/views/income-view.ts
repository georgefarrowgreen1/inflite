// What someone's investments have paid them, and may: what's coming, who pays, and the tax year. All of it is worked out from what
// they held, in pounds at today's rate: what a broker paid them, and when, is on the broker's own statement.
import { Refused, type AnswerOf, type ItemOf } from '@inflite/contract';
import type { Handlers } from '@inflite/server';
import type { Ctx, Env } from '../env.ts';
import { pricesFor, type Prices } from '../prices/index.ts';
import { toItem, visible, type Row } from '../store.ts';
import { coming, growthOf, health, marked, paidTo, taxYear, taxYearOf } from './income.ts';
import { dividendAllowance } from './isa.ts';
import { dayAt } from './when.ts';

type Answer = AnswerOf<'money.income'>;
/** How long it waits for what isn't kept, all told, in ms. The rest is got all the same, for next time. */
const WAIT = 6000, SYMBOL = /^[A-Z0-9^][A-Z0-9.\-=^]{0,19}$/, whole = (n: number) => Math.round(+n.toPrecision(14)) || 0, to2 = (n: number) => Math.round(n * 100) / 100;
/** More than one dividend could come to, in pence: ten billion pounds. */
const MOST = 1e12;
/** How many of a currency's smallest coin make one of it. */
const minor = (currency: string) => { try { return 10 ** (new Intl.NumberFormat('en-GB', { style: 'currency', currency }).resolvedOptions().maximumFractionDigits ?? 2); } catch { return 100; } };

/** `asked` is a tax year: then only what was paid in it, or may be, is given. Without one it's everything since each was bought, and `year`
 *  is this one. `left` names what isn't in any of it, as nobody could say what it pays, and `undated` what has paid them something that isn't
 *  counted, as nothing says when they bought it. */
export async function incomeOf(c: Pick<Ctx, 'env' | 'actor' | 'now'>, prices: () => Prices, asked?: number): Promise<Answer & { left: string[]; undated: string[] }> {
  const db = c.env.DB, me = c.actor.account, today = dayAt('Europe/London', +c.now), { start, name, from, to } = asked === undefined ? taxYearOf(today) : taxYear(asked), spaces = JSON.stringify(await visible(db, c.actor));
  const rows = await db.prepare("SELECT * FROM items WHERE deleted IS NULL AND type = 'money' AND space IN (SELECT value FROM json_each(?1)) AND json_extract(data, '$.kind') = 'holding' ORDER BY title, id").bind(spaces).all<Row>();
  // (their own first, then what's shared with them, and what's all sold after what isn't: only so many are asked about at once. One that's all sold still
  // paid them while they had it. With nothing but nought and a symbol it's been sold too, and there's nothing to say of it)
  const all = rows.results.map((r) => toItem(r, c.actor) as ItemOf<'money'>).map((i) => ({ i, d: i.data, symbol: (i.data.symbol ?? '').trim().toUpperCase() })).filter((x) => x.d.units !== 0 || x.d.trades?.length || !x.symbol).sort((a, b) => Number(a.i.owner !== me) - Number(b.i.owner !== me) || Number(!a.d.units) - Number(!b.d.units));
  const counted = (x: (typeof all)[number]) => SYMBOL.test(x.symbol) && ((x.d.units ?? 0) > 0 || !!x.d.trades?.length);
  const got: Answer['got'] = [], next: Answer['coming'] = [], payers: Answer['payers'] = [], left = new Set<string>(), undated = new Set<string>(), year = { inside: 0, outside: 0 }; let stale = false, silent = false;
  const symbols = [...new Set(all.filter(counted).map((x) => x.symbol))];
  if (symbols.length) {
    const ask = prices(), until = Date.now() + WAIT, [histories, quotes] = await Promise.all([ask.histories(symbols, 'held', WAIT), ask.quotes(symbols, 'held', WAIT)]);
    const sold = (x: (typeof all)[number]) => quotes.get(x.symbol)?.value.currency ?? x.d.quoted, abroad = [...new Set(all.flatMap((x) => [sold(x), x.d.quoted, x.d.currency]))].filter((s) => s !== undefined && s !== 'GBP') as string[];
    const rates = abroad.length ? await ask.rates(abroad, Math.max(0, until - Date.now())) : null, rate = (currency: string) => currency === 'GBP' ? 1 : rates?.value.per[currency];
    for (const x of all) {
      const { i, d } = x, units = d.units ?? 0, h = counted(x) ? histories.get(x.symbol) : null, sells = quotes.get(x.symbol), q = sells?.value; silent ||= h === undefined; stale ||= h === undefined || !!h?.stale;
      if (!h) { left.add(i.title); continue; } if (!h.value.divs.length) continue; stale ||= sells === undefined || !!sells?.stale;
      const currency = sold(x), pounds = currency && rate(currency); if (!pounds) { const quiet = currency ? rates!.stale : sells === undefined; left.add(i.title); silent ||= quiet; stale ||= quiet; continue; } if (currency !== 'GBP') stale ||= rates!.stale;
      const divs = marked(h.value.divs), one = { item: i.id, title: i.title }, held = d.held ? { held: d.held } : {}, pence = (n: number) => whole(n * pounds * 100);
      const paid = paidTo(d, h.value, today), been = paid ?? [], due = units > 0 ? coming(divs, today) : []; if ([...been.map((g) => g.amount), ...due.map((p) => p.amount * units)].some((n) => !(pence(n) <= MOST))) { left.add(i.title); continue; }
      if (!paid && divs[0]!.on <= today) undated.add(i.title); for (const g of been) got.push({ ...one, on: g.on, each: g.each, units: g.units, amount: pence(g.amount), ...held, special: g.special });
      if (!due.length) continue; const each = due.reduce((n, p) => n + p.amount, 0), may = due.map((p) => ({ ...one, on: p.on, each: p.amount, units, amount: pence(p.amount * units), ...held, special: false, sure: false as const })); next.push(...may);
      // (with buys, what it cost is theirs alone to say: what was written before them was for fewer)
      const spent = d.each !== undefined ? d.each * units * (rate(d.quoted ?? currency) ?? 0) : d.cost !== undefined && !d.trades?.length && rate(d.currency) ? d.cost / minor(d.currency) * rate(d.currency)! : 0;
      // (a year is what's coming, added up as it's shown, or the two would be a penny apart)
      payers.push({ ...one, year: may.reduce((n, p) => n + p.amount, 0), yield: q?.price ? to2(each / q.price * 100) : null, onCost: spent > 0 ? to2(each * units * pounds / spent * 100) : null, health: health(divs, today) });
    }
    // (nothing isn't said to be nought when it's only that nobody's answering)
    if (!got.length && !payers.length && silent) throw new Refused('source_down', 'Prices aren’t answering. Try again in a few minutes.');
  } else for (const x of all) left.add(x.i.title);
  // (what's shared with them is in what they see, but tax is one person's: only what's their own counts towards that)
  const mine = new Set(all.filter((x) => x.i.owner === me).map((x) => x.i.id)), within = (p: { on: string }) => p.on >= from && p.on <= to; for (const g of got) if (within(g) && mine.has(g.item)) year[g.held === 'isa' || g.held === 'sipp' ? 'inside' : 'outside'] += g.amount;
  const years = [...new Set(got.map((g) => taxYearOf(g.on).start))].sort((a, b) => b - a), by = (way: 1 | -1) => (a: { on: string; title: string }, b: { on: string; title: string }) => a.on < b.on ? -way : a.on > b.on ? way : a.title < b.title ? -1 : a.title > b.title ? 1 : 0, only = <T extends { on: string }>(xs: T[]) => asked === undefined ? xs : xs.filter(within);
  return { got: only(got).sort(by(-1)), coming: only(next).sort(by(1)), payers: payers.sort((a, b) => b.year - a.year), year: { name, from, to, ...year, allowance: dividendAllowance(start) }, years, growth: growthOf(payers.map((p) => ({ year: p.year, growth: p.health?.growth ?? null }))), stale, left: [...left], undated: [...undated] };
}
export const incomeViews: Pick<Handlers<'core', Env>, 'money.income'> = { 'money.income': (c) => incomeOf(c, () => pricesFor(c), c.query.year) };
