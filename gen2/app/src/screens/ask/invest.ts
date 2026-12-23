// What Ask says of someone's investments, dividends and ISAs: the figures Money's own pages have, worked out by the same sums, and never
// what to do about any of them. Asked that, it says it can't, and gives the figures. A name is only compared with what was typed. Pure.
import type { ItemOf } from '@inflite/contract';
import { cap, coins, count, dateName, dayAt, dayShort, listOf, money } from '../../parts/words.ts';
import { allowanceSaid, healthSaid, isaLeft, isaYears, own, pounds, roughly, taxed, taxYearOf, undatedOf, yearly, yieldSaid, type Payout } from '../money/earn.ts';
import { accountOf, gainOf, leftSaid, manySaid, percent, pricedSaid, sinceSaid, standing, todaySaid } from '../money/held.ts';
import { heldTotals, holdingsOf, isCash, soldOf, sumsSaid, watchingOf, type Holding } from '../money/sums.ts';
import { pooled, priceSaid } from '../money/trades.ts';
import { which, type Told } from './answers.ts';
import type { Ask, Intent } from './read.ts';
import { best, flat, onDay, owes, type Answer, type Income, type Money, type Records, type Used } from './records.ts';
import type { When } from './when.ts';

type Cash = ItemOf<'money'>;
const few = 8, HELD = { label: 'Open Investments', href: '/money/held' }, INCOME = { label: 'Open Dividends', href: '/money/income' }, ISA = { label: 'Open ISA', href: '/money/isa' }, NONE = 'No investments are here.';
const say = (text: string, used: Used[] = [], more: Partial<Answer> = {}): Answer => { const { detail, ...rest } = more; /* (the row for it goes there already) */ if (used.length === 1 && rest.next && used[0]!.href === rest.next.href) delete rest.next; return { say: text, used: used.slice(0, few), ...(detail ? { detail } : {}), ...rest }; };
/** Sentences, each with its own full stop, and none for what there's nothing to say of. */
const told = (...all: (string | false | null | undefined)[]) => all.filter(Boolean).map((s) => `${String(s).replace(/\.$/, '')}.`).join(' ');
const uncap = (s: string) => s.charAt(0).toLowerCase() + s.slice(1), pageOf = (h: Pick<Holding, 'item' | 'symbol'>) => h.item ? `/money/held/${encodeURIComponent(h.item.id)}` : `/money/company?symbol=${encodeURIComponent(h.symbol)}`;

/* ---- what they have ---- */
/** One thing they hold, follow or have sold. Bought in two places it's still one thing, and `parts` are both. */
interface One { name: string; symbol: string; is: 'held' | 'followed' | 'sold'; h: Holding; parts: Holding[]; /** what one cost them on average, in what it's sold in */ each: number | null; /** somebody else's, that they can see */ shared: boolean }
interface Have { m: Pick<Money, 'investments' | 'kept' | 'watching' | 'isa'>; held: Holding[]; ones: One[]; /** nobody to ask what anything's worth */ away: boolean }
const eachOf = (h: Holding) => { const d = h.item?.data; return d?.each !== undefined && (d.quoted ?? h.quoted) === h.quoted ? d.each : null; }, addUp = (all: number[]) => all.reduce((a, b) => a + b, 0);
const whole = (all: (number | null | undefined)[]) => all.every((x) => x !== null && x !== undefined) ? addUp(all as number[]) : null;
function together(is: One['is'], every: Holding[], me: string): One {
  const mine = every.filter((h) => !h.item || h.item.owner === me), parts = mine.length ? mine : every, [h] = parts as [Holding], units = addUp(parts.map((x) => x.units)), each = parts.map(eachOf), cost = whole(parts.map((x) => x.cost)), all = parts.length < 2 ? h : { ...h, units, value: whole(parts.map((x) => x.value)), back: whole(parts.map((x) => x.back)), ...(cost === null ? { cost: undefined } : { cost }) };
  return { name: h.name, symbol: h.symbol, is, h: all, parts, each: parts.length < 2 ? each[0]! : units && whole(each) !== null ? addUp(parts.map((x, i) => x.units * each[i]!)) / units : null, shared: !mine.length };
}
const invested = (i: Cash) => i.data.kind === 'holding' || i.data.kind === 'watch';
/** What Money says of it all; or, with no connection and nothing kept of that, what this device has written down, with no price for any of it. */
async function have(r: Records): Promise<Have> {
  let m: Have['m'], away = r.offline; try { m = await r.money(); } catch (e) { if (!r.offline && (e as { code?: string }).code !== 'offline') throw e; away = true; m = { investments: null, watching: [], isa: null, kept: (await r.things()).filter((i) => isCash(i) && (invested(i) || i.data.kind === 'isa')) }; }
  const held = holdingsOf(m, away), by = new Map<string, Holding[]>(), put = (h: Holding, is: One['is']) => { const k = `${is} ${h.symbol || flat(h.name)}`; by.set(k, [...by.get(k) ?? [], h]); }; for (const h of held) put(h, 'held'); for (const h of watchingOf(m)) put(h, 'followed');
  for (const i of soldOf(m)) put({ key: i.id, name: i.title, symbol: i.data.symbol ?? '', units: 0, currency: i.data.currency, value: null, day: null, at: null, item: i, live: true, price: null, quoted: i.data.quoted ?? i.data.currency, session: null, stale: false, back: null }, 'sold');
  const all = [...by].map(([k, hs]) => together(k.split(' ')[0] as One['is'], hs, r.account)), now = new Set(all.filter((o) => o.is === 'held').map((o) => o.symbol)); return { m, held, away, ones: all.filter((o) => o.is === 'held' || !o.symbol || !now.has(o.symbol)) };
}

/* ---- by name ---- */
const EXTRA = new Set('share shares stock stocks holding holdings investment investments price plc ltd inc group position stake unit units the my our'.split(' ')), wordsIn = (s: string) => flat(s).split(' ').filter(Boolean), codeOf = (symbol: string) => symbol.split(/[.=-]/)[0]!;
/** Whether it could be this one: every word of it, or its symbol. `sure`: nothing else says it's an investment, so it has to start as the name does. */
function called(q: string, o: Pick<One, 'name' | 'symbol'>, sure: boolean): boolean {
  const code = /\(([^()]+)\)\s*$/.exec(q)?.[1]; if (code && flat(code) === flat(o.symbol)) return true; if (o.symbol && (flat(q) === flat(o.symbol) || q === codeOf(o.symbol) || !sure && flat(q) === flat(codeOf(o.symbol)))) return true;
  const has = wordsIn(o.name), asked = wordsIn(q).filter((w) => has.includes(w) || !EXTRA.has(w)); if (!asked.length) return false; if (asked.every((w) => has.includes(w))) return !sure || asked.includes(has[0] === 'the' && has[1] ? has[1] : has[0]!); const run = asked.join(''); return run.length > 5 && has.some((_, i) => has.slice(0, i + 1).join('') === run);
}
/** One whose whole name is in what was typed, though the rest of it is ordinary words: "how are my Best Buy shares". */
const within = (typed: string, all: One[]) => all.filter((o) => { const n = flat(o.name); return n.length > 1 && n !== flat(typed) && ` ${flat(typed)} `.includes(` ${n} `) && (n.includes(' ') || typed.includes(o.name)); }).sort((a, b) => b.name.length - a.name.length)[0];
function find(q: string | undefined, all: One[], t: Told): { one?: One; no?: Answer } {
  if (!q) { const one = within(t.typed, all); return one ? { one } : {}; } let hits = all.filter((o) => called(q, o, false)); if (!hits.length) hits = best(q, all, (o) => o.name); const same = hits.filter((o) => flat(o.name) === flat(q)), code = /\(([^()]+)\)\s*$/.exec(q)?.[1], coded = code ? hits.filter((o) => flat(o.symbol) === flat(code)) : []; if (coded.length || same.length) hits = coded.length ? coded : same;
  if (hits.length === 1) return { one: hits[0]! }; const inside = hits.length ? undefined : within(t.typed, all); if (inside) return { one: inside }; if (!hits.length) return { no: say(`You don’t hold or follow ${cap(q)}.`, [], { next: HELD }) }; const names = new Map<string, number>(); for (const o of hits) names.set(flat(o.name), (names.get(flat(o.name)) ?? 0) + 1);
  return { no: which(q, t.typed, hits.map((o) => ({ name: names.get(flat(o.name))! > 1 && o.symbol ? `${o.name} (${o.symbol})` : o.name, detail: { held: 'You hold it', followed: 'You follow it', sold: 'You’ve sold it' }[o.is] }))) };
}
/** Two asked about at once, "Rolls-Royce or Kestrel": which of them to choose is asked of them all. */
const twoIn = (q: string) => { const two = q.split(/ (?:or|and) /i); return two.length < 2 ? [] : two.map((x) => x.replace(/^more (?:of )?/i, '')); };
/** What was meant, now that there's their own list to look in: `or`, if the name in it is something they've invested in, and otherwise what
 *  it was. A person, or a bill of that name, comes first. */
export async function settle(i: Intent, or: Ask | null, r: Records): Promise<Intent> {
  if (!or) return i; const person = async (q: string) => (await r.people()).some((p) => p.kind !== 'business' && (flat(p.name) === flat(q) || flat(p.name).split(' ')[0] === flat(q))); if (or.about === 'isa') return await person('Isa') ? i : or;
  const { q } = or, cash = (await r.things()).filter(isCash); if (!q || !cash.some(invested) || (i.kind === 'ask' && i.about === 'cost' && best(q, cash.filter(owes), (x) => x.title).length)) return i; // (a name is told from what's here if Money can't answer just now, so nothing else that's asked waits on it)
  const names = await have(r).then((d) => d.ones, () => cash.filter(invested).map((x) => ({ name: x.title, symbol: x.data.symbol ?? '' }))); const is = (x: string) => names.some((o) => called(x, o, true)); return is(q) ? await person(q) ? i : or : or.about === 'advice' && twoIn(q).some(is) || or.about === 'held' && twoIn(q).length > 1 && twoIn(q).every(is) ? or : i;
}

/* ---- in words ---- */
const today = (h: Holding, r: Records) => { const on = h.at ? onDay(dayAt(r.clock.zone, h.at), r.clock.today) : 'today'; return h.day === null ? '' : h.day ? `${h.day > 0 ? 'up' : 'down'} ${percent(h.day)} ${on}` : `no change ${on}`; };
const coin = (symbol: string) => /^[A-Z\d]+-(?:USD|GBP|EUR)$/.test(symbol), priceOf = (h: Holding) => `${priceSaid(h.price!, h.quoted ?? h.currency)}${coin(h.symbol) ? '' : ' a share'}`, worthOf = (h: Holding) => coins(h.value!, h.currency), isMany = (h: Holding) => h.units === 1 || coin(h.symbol) ? ['is', 'was'] : ['are', 'were'];
const wasIt = (h: Holding) => h.stale ? 1 : 0, priced = (h: Holding, r: Records) => h.price === null ? null : pricedSaid(h.at, h.stale, r.clock.now, r.clock.zone, true), NOPRICE = 'No price just now', UNSAID = 'It isn’t written down what it cost';
const gain = (o: Pick<One, 'h' | 'each'>) => gainOf(o.h, o.each), paidBack = (h: Holding) => h.back ? `${coins(h.back, h.currency)} of dividends so far` : null;
/** How far one has gone since it was bought, per cent. */
const far = (o: One) => { const { h, each } = o; return each && h.price !== null ? (h.price / each - 1) * 100 : h.cost && h.value !== null ? (h.value / h.cost - 1) * 100 : null; };
const row = (h: Holding, r: Records, detail?: string): Used => ({ id: h.item?.id ?? h.key, title: h.name, detail: detail ?? (h.value === null ? h.price === null ? NOPRICE : [priceSaid(h.price, h.quoted ?? h.currency), today(h, r)].filter(Boolean).join(', ') : [worthOf(h), today(h, r)].filter(Boolean).join(', ')), href: pageOf(h) });
const rows = (o: One, r: Records) => o.parts.map((h) => row(h, r, o.is === 'sold' ? 'Sold' : undefined)), page = (o: One) => ({ label: `Open ${o.name}`.slice(0, 60), href: pageOf(o.parts[0]!) });
/** Ask has today and since it was bought. How it went over a month is a line on a page. */
const longer = (w: When, r: Records, where: string) => w.day && (w.to || w.day !== r.clock.today) ? `Ask only knows today, and since you bought. ${where} has how it went over a week, a month or a year` : null;

/* ---- one of them ---- */
const madeSaid = (o: One) => { const p = o.parts.length === 1 && o.h.item?.data.trades?.length ? pooled(o.h.item.data.trades).made : null, q = o.h.quoted ?? o.h.currency; return p === null ? '' : p ? p > 0 ? `made ${priceSaid(p, q)}` : `made a loss of ${priceSaid(p, q)}` : 'came out even'; };
const soldSaid = (o: One) => { const made = madeSaid(o); return o.shared ? `All of ${o.name} that was shared with you has been sold${made ? `. It ${made}` : ''}.` : `You’ve sold all of ${o.name}${made ? `, and ${made}` : ''}.`; }, sinceIt = (o: One) => o.shared ? 'since it was bought' : 'since you bought it';
/** When some of one was last sold. */
function whenSold(o: One, r: Records): string { const on = o.parts.flatMap((h) => h.item?.data.trades ?? []).filter((t) => (t.units ?? 0) < 0).map((t) => t.on).sort().at(-1), day = on && dateName(on, r.clock.today); if (o.is === 'sold') return day ? `${o.shared ? 'The last' : 'You sold the last'} of ${o.name} ${o.shared ? 'was sold ' : ''}on ${day}.` : `It isn’t written down when ${o.name} was sold.`; return day ? `${o.shared ? `Some ${o.name} was last sold` : `You last sold some ${o.name}`} on ${day}.` : `No ${o.name} is down as sold.`; }
function about(a: Ask, o: One, r: Records): Answer {
  const { h, name } = o, c = r.clock, n = wasIt(h), used = rows(o, r), next = page(o), it = (text: string, ...detail: Parameters<typeof told>) => say(text, used, { next, detail: told(...detail) }); if (a.field === 'news') return say(`What’s been written about ${name} is on its page.`, [], { next }); if (a.field === 'alert' && o.is !== 'sold') return say('Ask can’t set a price alert yet. Set it on its page.', [], { next }); if (o.is !== 'followed' && a.field === 'sold') return it(whenSold(o, r), o.is === 'sold' ? soldSaid(o) : `${o.shared ? 'There are' : 'You have'} ${manySaid(h.units, h.symbol)} still`); if (o.is === 'sold' && a.field !== 'bought') return it(soldSaid(o));
  const many = manySaid(h.units, h.symbol), account = o.parts.length > 1 ? `In ${count(o.parts.length, 'part')}` : accountOf(h.item?.data), at = priced(h, r), shift = today(h, r), was = ['is', 'was'][n]!, cost = h.price === null ? '' : `${name} ${was} ${priceOf(h)}${shift && `, ${shift}`}.`, mine = o.shared ? `The ${many} shared with you` : `Your ${many}`, g = gain(o), since = g && (g.by ? `${uncap(g.said)}, ${sinceIt(o)}` : `worth what ${o.shared ? 'was' : 'you'} paid for it`);
  if (o.is === 'followed') return it(h.price === null ? `You follow ${name}. There’s no price for it just now.` : `You follow ${name}. It’s ${priceOf(h)}${shift && `, ${shift}`}.`, at, ['since', 'many', 'bought', 'did', 'worth', 'sold'].includes(a.field!) && 'You don’t hold any of it', longer(a.when, r, 'Its page'));
  switch (a.field) {
    case 'many': return it(`${o.shared ? `The ${many} of ${name} here ${isMany(h)[0]} shared with you` : `You have ${many} of ${name}`}.${account ? ` ${account}.` : ''}`, h.value !== null && `Worth ${worthOf(h)}`, at);
    case 'bought': case 'did': {
      const trades = o.parts.flatMap((x) => x.item?.data.trades ?? []).filter((t) => t.id !== 'start' && (t.units ?? 0) > 0).sort((x, y) => x.on < y.on ? -1 : 1), had = o.parts.map((x) => x.item?.data.trades?.find((t) => t.id === 'start')?.on ?? x.item?.data.since).filter((x): x is string => !!x).sort()[0], first = trades[0]?.on, last = trades.at(-1)?.on, day = (x: string) => dateName(x, c.today), all = o.each !== null && h.quoted ? priceSaid(o.each * h.units, h.quoted) : '';
      if (a.field === 'did') return o.each !== null && h.quoted ? it(`${o.shared ? `${name} cost ${priceSaid(o.each, h.quoted)} each on average` : `You paid ${priceSaid(o.each, h.quoted)} each on average for ${name}`}, ${all} in all.`, since && `It’s ${since}`, at) : h.cost !== undefined ? it(o.shared ? `${name} cost ${money(h.cost, h.currency)}.` : `You paid ${money(h.cost, h.currency)} for ${name}.`, since && `It’s ${since}`, at) : it(`It isn’t written down what ${o.shared ? `${name} cost` : `you paid for ${name}`}.`, !o.shared && 'Add it on its page');
      if (o.shared) return it(had || first ? `${name} was first bought on ${day([had, first].filter((x): x is string => !!x).sort()[0]!)}.` : `It isn’t written down when ${name} was bought.`); return it(had ? `You’ve had ${name} since ${day(had)}${last && last !== had ? `, and last bought some on ${day(last)}` : ''}.` : first ? first === last ? `You bought ${name} on ${day(first)}.` : `You first bought ${name} on ${day(first)}, and last on ${day(last!)}.` : `It isn’t written down when you bought ${name}.`, had || first ? null : 'Add it on its page, and what it’s paid you can be worked out', o.is === 'sold' ? soldSaid(o) : o.each !== null && h.quoted ? `${priceSaid(o.each, h.quoted)} each on average` : null);
    }
    case 'since': case 'best': case 'worst': return h.price === null && h.value === null ? it(`There’s no price for ${name} just now, so there’s no saying what it’s made.`) : !since ? it(`It isn’t written down what ${name} cost, so there’s no saying what it’s made.`, h.value !== null && `It’s worth ${worthOf(h)}`, at) : it(`${name} is ${since}.${g.also ? ` ${g.also}.` : ''}`, longer(a.when, r, 'Its page'), paidBack(h), at);
  }
  if (h.price === null) return h.value === null ? it(`There’s no price for ${name} just now. ${o.shared ? `${cap(many)} ${isMany(h)[0]} shared with you` : `You have ${many}`}.`, r.offline && h.symbol && 'Its price comes when you’re online', account) : it(`${mine} of ${name} ${isMany(h)[0]} worth ${worthOf(h)}${h.at && !h.symbol ? `, as you wrote down ${onDay(dayAt(c.zone, h.at), c.today)}` : ''}.`, since && `It’s ${since}`, account);
  switch (a.field) {
    case 'worth': return it(h.value === null ? cost : `${mine} of ${name} ${isMany(h)[n]} worth ${worthOf(h)}.`, h.value === null ? null : `${priceOf(h)}${shift && `, ${shift}`}`, since && `It’s ${since}`, at);
    case 'price': return it(cost, at);
    case 'today': case 'moved': return it(shift ? `${name} ${was} ${shift}, at ${priceOf(h)}.${a.field === 'moved' ? ' Ask can’t say why a price moves.' : ''}` : `${cost} Nobody says how far it’s moved today.`, a.field === 'moved' && 'What’s been written about it is on its page', at, longer(a.when, r, 'Its page'));
    default: return it(`${cost}${h.value === null ? o.shared ? '' : ` You have ${many}.` : ` ${mine} ${isMany(h)[n]} worth ${worthOf(h)}.`}`, longer(a.when, r, 'Its page'), g && (g.by ? `${g.said}, ${sinceIt(o)}` : `It’s worth what ${o.shared ? 'was' : 'you'} paid`), paidBack(h), account, at);
  }
}

/* ---- all of them ---- */
/** What the pages say at the top: what it's all worth, how that's moved and what it's made. What's in two currencies has only the first. */
function whatAll({ m, held, away }: Have, r: Records) {
  const c = r.clock, inv = m.investments, { sums } = heldTotals(held), alone = !!inv && sums.length === 1 && sums[0]!.currency === inv.currency && sums[0]!.amount === inv.value, { old, late } = inv ? standing(inv, held, c.now) : { old: false, late: false }, live = !!inv?.priced && held.some((h) => h.price !== null || h.live && h.value !== null), at = live ? `${pricedSaid(inv.priced, old, c.now, c.zone)}${late ? '. Some are still on their way' : ''}` : null;
  return { total: sums.length ? sumsSaid(sums) : null, move: alone && live && (inv.change || !old && !away) ? todaySaid(inv.change, inv.value, inv.currency, inv.priced, c.now, c.zone) : null, since: alone ? sinceSaid(inv) : null, at, left: leftSaid(held.filter((h) => h.value === null && !h.fresh).map((h) => h.name)) };
}
function without(d: Have): string { const n = (is: One['is']) => d.ones.filter((o) => o.is === is).length, follow = n('followed'), sold = n('sold'); return !follow && !sold ? NONE : `You don’t hold any investments now.${follow || sold ? ` You ${[follow && `follow ${follow}`, sold && `have sold ${sold}`].filter(Boolean).join(', and ')}.` : ''}`; }
const seeAll = (n: number) => n > few ? { ...HELD, label: `See all ${n} in Investments` } : HELD;
function every(a: Ask, d: Have, r: Records): Answer {
  const ones = d.ones.filter((o) => o.is === 'held'), of = (is: One['is']) => d.ones.filter((o) => o.is === is), next = seeAll(d.held.length), used = d.held.map((h) => row(h, r));
  if (a.field === 'following') { const all = of('followed'); return all.length ? say(`You follow ${some(all.map((o) => o.name))}.`, all.flatMap((o) => rows(o, r)), { next }) : say('You aren’t following anything you don’t hold.', [], { next: HELD }); } if (a.field === 'sold') { const all = of('sold'); return all.length ? say(`You’ve sold all of ${some(all.map((o) => o.name))}.`, all.map((o) => row(o.h, r, cap(madeSaid(o)) || 'Sold')), { next }) : say('Nothing is down as sold.', [], { next: HELD }); }
  if (!ones.length) return say(without(d), of('followed').flatMap((o) => rows(o, r)), { next: HELD }); const w = whatAll(d, r), full = (text: string, ...detail: Parameters<typeof told>) => say(text, used, { next, detail: told(...detail) });
  if (a.field === 'many') return full(`You hold ${count(ones.length, 'investment')}: ${some(ones.map((o) => o.name), 7)}.`, w.total && `Worth ${w.total}`, w.at);
  if (!w.total) return full(`You hold ${count(ones.length, 'investment')}, and there’s no price for ${ones.length > 1 ? 'any of them' : 'it'} here just now.`, d.away && 'Prices come when you’re online');
  const moving = ones.filter((o) => o.h.day), most = moving.sort((x, y) => Math.abs(y.h.day!) - Math.abs(x.h.day!))[0], mover = most && ones.length > 1 ? `${most.name} moved most, ${most.h.day! > 0 ? 'up' : 'down'} ${percent(most.h.day!)}` : null;
  switch (a.field) {
    case 'today': case 'moved': return full(told(w.move ?? (mover ? null : 'Nothing has moved that Ask knows of'), mover), longer(a.when, r, 'Investments'), a.field === 'moved' && 'Ask can’t say why prices move. What’s been written about each is on its page', w.at, w.left);
    case 'since': return full(told(w.since ?? 'It isn’t written down what all of these cost, so there’s no saying what they’ve made between them'), longer(a.when, r, 'Investments'), `They’re worth ${w.total}`, w.at, w.left);
    case 'biggest': { const top = ones.filter((o) => o.h.value !== null).sort((x, y) => y.h.value! - x.h.value!)[0]!; return full(`${top.name} is the biggest, ${worthOf(top.h)}${w.total === worthOf(top.h) ? '' : ` of the ${w.total} that has a price`}.`, w.at); }
    case 'best': case 'worst': { const yours = ones.filter((o) => !o.shared), of = yours.length ? yours : ones, by = of.flatMap((o) => { const n = far(o); return n === null ? [] : [{ o, n }]; }).sort((x, y) => a.field === 'best' ? y.n - x.n : x.n - y.n), top = by[0]; return top ? say(`${top.o.name} has done ${a.field} ${sinceIt(top.o)}, ${Math.abs(top.n) < .05 ? 'level' : `${top.n > 0 ? 'up' : 'down'} ${percent(top.n)}`}.`, by.map(({ o }) => row(o.h, r, gain(o)?.said)), { next, detail: told(longer(a.when, r, 'Investments'), by.length < of.length && `It isn’t known for ${count(of.length - by.length, 'other')}`, w.at) }) : full('It isn’t written down what any of these cost, so there’s no saying which has done best.', w.at); }
    default: return full(told(`Your investments ${d.held.some((h) => h.stale) && w.at?.includes('aren’t answering') ? 'were' : 'are'} worth ${w.total}`, w.move, w.since), longer(a.when, r, 'Investments'), w.at, w.left);
  }
}
const some = (names: string[], most = 4) => listOf(names.length > most ? [...names.slice(0, most - 1), count(names.length - most + 1, 'other')] : names);

/* ---- never advice ---- */
async function advice(a: Ask, d: Have, r: Records, t: Told): Promise<Answer> {
  if (a.field === 'isa') { const i = isaSaid({ ...a, field: 'what' }, d, r); return { ...i, say: 'I can’t advise. Here’s where your ISA stands.', detail: [i.say, i.detail].filter(Boolean).join(' ') }; }
  const sides = twoIn(t.typed.replace(/[?.!\s]+$/, '')), end = sides.length ? d.ones.filter((o) => called(sides.at(-1)!, o, false)) : [], two = end.length > 0 && d.ones.some((o) => !end.includes(o) && sides.slice(0, -1).some((x) => ` ${flat(x)} `.includes(` ${wordsIn(o.name)[0]} `))), { one: named, no } = two ? {} as ReturnType<typeof find> : find(a.q && !d.ones.some((o) => called(a.q!, o, false)) ? twoIn(a.q).find((q) => d.ones.some((o) => called(q, o, false))) ?? a.q : a.q, d.ones, t); if (no) return no.choices ? no : { ...no, say: `I can’t advise. ${no.say}` }; const mine = d.ones.filter((o) => o.is === 'held'), one = named ?? (mine.length === 1 ? mine[0] : undefined), CAN = 'I can’t advise', DONE = 'Here’s what it’s done since you bought it.';
  if (!one) { if (!mine.length) { const none = without(d); return say(none === NONE ? `${CAN}, and no investments are here.` : `${CAN}. You don’t hold any investments now.`, [], { next: HELD }); } const w = whatAll(d, r), known = mine.some((o) => gain(o)); return say(!w.total ? `${CAN}, and there’s no price for any of them just now.` : known ? `${CAN}. Here’s what they’ve done since you bought them.` : `${CAN}. It isn’t written down what they cost, so here’s what they’re worth.`, mine.map((o) => row(o.h, r, o.h.price === null && o.h.value === null ? undefined : gain(o)?.said ?? UNSAID)), { next: seeAll(mine.length), detail: told(w.total && `They’re worth ${w.total}`, w.total && (w.since ?? (known && 'It isn’t written down what all of these cost')), w.at) }); }
  const { h } = one, g = gain(one), used = rows(one, r), next = page(one), at = priced(h, r), it = (text: string, ...detail: Parameters<typeof told>) => say(`${CAN}${text}`, used, { next, detail: told(...detail) });
  if (one.is === 'sold') return it(`. Here’s what it did ${one.shared ? 'before it was sold' : 'while you had it'}.`, madeSaid(one) ? soldSaid(one) : 'It isn’t written down what it cost or went for'); if (h.price === null && h.value === null) return it(', and there’s no price for it just now.'); if (one.is === 'followed') return it('. You follow it and don’t hold it, so here’s its price.', [priceOf(h), today(h, r)].filter(Boolean).join(', '), at);
  const now = h.price === null ? `It’s worth ${worthOf(h)}` : h.value === null ? priceOf(h) : `${manySaid(h.units, h.symbol)} at ${priceSaid(h.price, h.quoted ?? h.currency)} ${isMany(h)[wasIt(h)]} worth ${worthOf(h)}`; return g ? it(`. ${one.shared ? 'Here’s what it’s done since it was bought.' : DONE}`, g.said, g.also, paidBack(h), now, at) : it('. It isn’t written down what it cost, so here’s what it’s worth.', now, today(h, r) && cap(today(h, r)), paidBack(h), at);
}
function trade(a: Ask, d: Have, t: Told): Answer {
  if (a.field === 'isa') return a.busy ? say('Ask can’t write that down yet. Add it in ISA, and what’s left is worked out again.', [], { next: ISA }) : say('InFlite never moves money. Once you’ve paid it in, add it in ISA.', [], { next: ISA });
  const { one } = find(a.q, d.ones, t), next = one ? page(one) : HELD, there = one ? 'on its page' : 'in Investments'; if (a.busy) return say(`Ask can’t write that down yet. Add it ${there}, and what it’s made stays right.`, [], { next });
  const what = t.typed.trim().replace(/[.!?]+$/, ''); return say(`InFlite never buys or sells anything. Once you’ve done it, ${one ? 'write it down on its page' : 'add it in Investments'}.`, [], { next, choices: [{ label: 'Remind me instead', detail: cap(what), as: `Remind me to ${uncap(what)}` }] });
}

/* ---- what they've paid ---- */
const LATER = 'The money itself comes a few weeks later', sumOf = (all: Payout[]) => addUp(all.map((p) => p.amount));
async function dividends(a: Ask, d: Have, r: Records, t: Told): Promise<Answer> {
  const c = r.clock, w = a.when, { one, no } = find(a.q, d.ones, t); if (no) return no; if (!d.ones.some((o) => o.is !== 'followed')) return say(d.ones.length ? 'No dividends yet. You don’t hold any investments.' : `No dividends yet. ${NONE}`, [], { next: HELD });
  if (one?.is === 'followed') return say(`You follow ${one.name} and don’t hold it, so it pays you nothing.`, rows(one, r), { next: page(one) }); if (one?.shared) return say(`${one.name} is shared with you, so what it pays isn’t counted as yours.`, rows(one, r), { next: page(one) });
  if (a.field === 'allowance') return allowance(a, d, r); const x = await r.income(), ids = one && new Set(one.parts.flatMap((h) => h.item?.id ?? [])), its = <T extends { item: string; own: boolean }>(all: readonly T[]) => own(all).filter((p) => !ids || ids.has(p.item)), got = its(x.got), coming = its(x.coming).filter((p) => p.on >= c.today).sort((p, q) => p.on < q.on ? -1 : 1), payers = its(x.payers).filter((p) => p.year > 0).sort((p, q) => q.year - p.year), undated = undatedOf(d.m, x, r.account), stale = x.stale && 'Some prices haven’t come yet, so this may change';
  const next = INCOME, unknown = !one ? [undated.length > 0 && `Not counted: ${some(undated.map((i) => i.title))}, as nothing says when you bought ${undated.length > 1 ? 'them' : 'it'}`, x.left.length > 0 && `Nobody could say what ${some(x.left)} ${x.left.length > 1 ? 'pay' : 'pays'}`] : [], page_ = one && page(one);
  if (one && !got.length && !coming.length && x.left.includes(one.name)) return say(`Nobody could say what ${one.name} pays.`, rows(one, r), { next: page_ }); const name = one?.name ?? 'Your investments', has = one ? 'has' : 'have';
  const line = (p: Payout) => ({ id: `${p.item}-${p.on}`, title: one ? cap(dateName(p.on, c.today)) : p.title, href: `/money/held/${encodeURIComponent(p.item)}` }), quoted = (p: Payout) => d.held.find((h) => h.item?.id === p.item)?.quoted ?? d.m.kept.filter(isCash).find((i) => i.id === p.item)?.data.quoted, due = (all: Payout[]) => all.map((p) => ({ ...line(p), detail: `About ${roughly(p.amount)}, ex-dividend about ${dateName(p.on, c.today)}` }));
  /* a year of them, and which pay */
  if (a.field === 'yield' || a.field === 'payers' || a.field === 'year') {
    if (!payers.length) return say(one ? `${one.name} isn’t known to pay dividends.` : 'None of what you hold is known to pay dividends.', one ? rows(one, r) : [], { next, detail: told(...unknown, stale) }); const list = payers.map((p) => ({ id: p.item, title: p.title, detail: `About ${roughly(p.year)} a year`, href: `/money/held/${encodeURIComponent(p.item)}` })), top = payers[0]!, year = yearly(payers), old = 'From what each paid last year. None of it is promised';
    if (a.field === 'payers') return say(`${top.title} pays the most, about ${roughly(top.year)} a year.`, list, { next, detail: told(old, ...unknown, stale) }); const yields = one && payers.length === 1 ? yieldSaid(top) : ''; if (a.field === 'yield' && yields) return say(`${one!.name} pays ${uncap(yields)}.`, list, { next: page_, detail: told(healthSaid(top.health), 'From what it paid last year. None of it is promised', stale) });
    return say(one ? `${one.name} would pay you about ${roughly(year)} in a year, if it pays what it did last year.` : `They’d pay you about ${roughly(year)} in a year, if each pays what it did last year.`, list, { next, detail: told(one && yields, one && payers.length === 1 && healthSaid(top.health), ...unknown, stale) });
  }
  /* to come */
  const from = w.day, to = w.to ?? w.day, within = <T extends Payout>(all: T[]) => from ? all.filter((p) => p.on >= from && p.on <= to!) : all, when = from ? w.name ?? onDay(from, c.today) : '', soon = within(coming), EXPECT = 'Expected from what was paid last year. None of it is promised';
  if (a.field === 'next' && !from) return coming[0] ? say(`Next is ${coming[0].title}: about ${roughly(coming[0].amount)}, going ex-dividend about ${dateName(coming[0].on, c.today)}.`, due(coming), { next, detail: told(EXPECT, LATER, stale) }) : say(`No dividends are expected${one ? ` from ${one.name}` : ''}.`, one ? rows(one, r) : [], { next, detail: told(...unknown, stale) });
  if (from && from > c.today) return soon.length ? say(`About ${roughly(sumOf(soon))} is expected${one ? ` from ${one.name}` : ''} ${when}, over ${count(soon.length, 'payment')}.`.replace(', over 1 payment.', ', in one payment.'), due(soon), { next, detail: told(EXPECT, LATER, ...unknown, stale) }) : say(`No dividends are expected${one ? ` from ${one.name}` : ''} ${when}.`, [], { next, detail: told(...unknown, stale) });
  /* what has been */
  const all = within(got).sort((p, q) => p.on < q.on ? 1 : -1), over = !!to && to < c.today, more = from && soon.length ? `About ${roughly(sumOf(soon))} more is expected by ${dateName(to!, c.today)}` : null; if (one && !got.length && one.parts.some((h) => undated.some((i) => i.id === h.item?.id))) return say(`${one.name} has paid dividends, but it isn’t written down when you bought it, so there’s no saying what you got.`, rows(one, r), { next: page_, detail: 'Add it on its page and it’s worked out.' });
  if (!all.length) return say(`${name} ${over ? 'paid' : `${has} paid`} you nothing ${over ? when : `so far${when && ` ${when}`}`}.`, one ? rows(one, r) : [], { next, detail: told(more, !more && coming[0] && `Next is ${one ? 'about' : `${coming[0].title}: about`} ${roughly(coming[0].amount)}, about ${dateName(coming[0].on, c.today)}`, ...unknown, stale) });
  const by = new Map<string, Payout[]>(); for (const p of all) by.set(p.item, [...by.get(p.item) ?? [], p]); const used = one ? all.map((p) => { const q = quoted(p); return { ...line(p), detail: `${pounds(p.amount)}. ${q ? `${priceSaid(p.each, q)} a share, on` : 'On'} ${p.units.toLocaleString('en-GB', { maximumFractionDigits: 4 })}` }; }) : [...by.values()].sort((p, q) => sumOf(q) - sumOf(p)).map((ps) => ({ id: ps[0]!.item, title: ps[0]!.title, detail: pounds(sumOf(ps)), href: `/money/held/${encodeURIComponent(ps[0]!.item)}` }));
  return say(`${name} ${over ? 'paid' : `${has} paid`} you ${pounds(sumOf(all))} ${over ? when : `so far${when && ` ${when}`}`}, ${all.length === 1 ? 'in one payment' : `over ${count(all.length, 'payment')}`}.`, used, { next: used.length > few ? { ...next, label: `See all ${used.length} in Dividends` } : next, detail: told('Worked out from what you held as each went ex-dividend', LATER, more, ...unknown, stale) });
}
async function allowance(a: Ask, d: Have, r: Records): Promise<Answer> {
  const c = r.clock, now = taxYearOf(dayAt('Europe/London', c.now)), start = yearOf(a.when, now.start), x: Income = await r.income(start), y = taxed(x, start), s = allowanceSaid(y.outside, x.year.allowance, y.name), un = y.unsaid;
  return say(`${pounds(y.outside)} ${s.of}.`, own(y.got).filter((p) => !p.held || p.held === 'gia').slice().reverse().map((p) => ({ id: `${p.item}-${p.on}`, title: p.title, detail: `${pounds(p.amount)}, ${dateName(p.on, c.today)}`, href: `/money/held/${encodeURIComponent(p.item)}` })), { next: { ...INCOME, href: `/money/income/tax/${start}` }, detail: told(s.more, y.due > 0 && `About ${roughly(y.due)} more is expected by ${dateName(y.to, c.today)}`, y.inside > 0 && `${pounds(y.inside)} more was paid inside an ISA or a pension, which doesn’t count`, un.length > 0 && `${some(un)} ${un.length > 1 ? 'don’t say what they’re held in, so they’re' : 'doesn’t say what it’s held in, so it’s'} counted here`) });
}
/** The tax year someone means: "last year", of tax, is the one before this. */
const yearOf = (w: When, now: number) => !w.day ? now : w.name === 'this year' ? now : w.name === 'last year' ? now - 1 : w.name === 'next year' ? now + 1 : taxYearOf(w.day).start;

/* ---- ISAs ---- */
function isaSaid(a: Ask, d: Have, r: Records): Answer {
  const c = r.clock, today_ = dayAt('Europe/London', c.now), now = taxYearOf(today_).start, start = yearOf(a.when, now), kept = d.m.kept.filter(isCash), y = isaYears(kept, r.account, today_).find((x) => x.start === start), used = (y?.all ?? []).map((i): Used => ({ id: i.id, title: i.title, detail: `${pounds(i.data.amount)}, ${dayShort(i.allDay!, c.today)}`, href: '/money/isa' }));
  const inside = d.ones.filter((o) => o.is === 'held').flatMap((o) => o.shared ? [] : o.parts.filter((h) => h.item?.data.held === 'isa')), { sums } = heldTotals(inside), worth = sums.length ? `What you hold in an ISA is worth ${sumsSaid(sums)}` : null, held = inside.map((h) => row(h, r)), when = start === now ? 'this tax year' : start === now - 1 ? 'last tax year' : `in ${taxYearOf(`${start}-06-01`).name}`;
  if (a.field === 'worth') return say(worth ? `${worth}.` : 'Nothing you hold is down as in an ISA.', held, { next: worth ? HELD : ISA, detail: told(leftSaid(inside.filter((h) => h.value === null).map((h) => h.name)), !!y?.paid && `${pounds(y.paid)} paid in ${when}`, whatAll(d, r).at) });
  if (!y?.paid) return say(`Nothing is down as paid into an ISA ${when}.`, start === now ? held : [], { next: ISA, detail: told(start === now && worth) }); const parts = [[y.cash, 'cash'], [y.shares, 'stocks and shares'], [y.unsaid, 'not said which']].filter(([n]) => n) as [number, string][], split = parts.length > 1 ? listOf(parts.map(([n, s]) => `${pounds(n)} ${s}`)) : parts[0]![1] === 'not said which' ? null : `All of it ${parts[0]![1]}`;
  if (start !== now) return say(`${pounds(y.paid)} paid into ISAs ${when}.`, used, { next: ISA, detail: told(split) }); const known = d.m.isa?.from === y.from ? d.m.isa.allowance : null, left = isaLeft(y.paid, known, y.to, c.today), over = known === null ? 0 : y.paid - known;
  return say(`${pounds(y.paid)} paid into ISAs this tax year. ${known === null ? left.more : over > 0 ? `That’s ${pounds(over)} more than the allowance.` : !over ? `That’s all of the allowance until ${dateName(y.to, c.today)}.` : `${left.figure} ${left.of}.`}`, [...used, ...held], { next: ISA, detail: told(split, known !== null && over >= 0 && left.more, worth) });
}

/** Answers one question about what someone's invested. */
export async function invest(a: Ask, r: Records, t: Told): Promise<Answer> {
  const d = await have(r); if (a.about === 'advice') return advice(a, d, r, t); if (a.about === 'trade') return trade(a, d, t); if (a.about === 'isa') return isaSaid(a, d, r); if (a.about === 'dividends') return dividends(a, d, r, t);
  const both = a.about === 'held' && a.q && !d.ones.some((o) => called(a.q!, o, false)) ? twoIn(a.q).map((q) => find(q, d.ones, t)) : [], unsure = both.find((x) => x.no?.choices)?.no; if (unsure) return unsure; if (both.length && both.every((x) => x.one)) { const all = both.map(({ one }) => ({ o: one!, x: about(a, one!, r) })); return say(all.map(({ x }) => x.say).join(' '), all.flatMap(({ x }) => x.used), { next: HELD, detail: told(...new Set(all.map(({ o }) => o.is === 'sold' ? null : priced(o.h, r)))) }); }
  const { one, no } = find(a.q, d.ones, t); return no ?? (one ? about(a, one, r) : every(a, d, r));
}
