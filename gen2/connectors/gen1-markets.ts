// The first generation's Markets: what you hold, follow and have bought and sold, the cash you typed in and what's gone into
// your ISA, valued in pounds as Markets values them. All of it is read. How many, what they cost, balances and something new
// can be changed from here; the rest is changed there until it has moved. Leaving out how many there are or what they cost
// would clear it there, so both are always sent.
import { connector, Refused, SignedOut, TryLater, type Api, type Change, type Found, type ItemOf, type Tally } from '@inflite/contract';
import { ask } from './lib/gen1.ts';
import { differing, type Marks } from './lib/since.ts';
import { clip, cursorOf, each, hash, titled } from './lib/text.ts';
import { DAY, dayIn, isDay } from './lib/time.ts';

type Money = ItemOf<'money'>; type Data = Money['data']; type One = Extract<Found, { type: 'money' }>; type Trades = NonNullable<Data['trades']>; type Interest = NonNullable<Data['interest']>;
interface Holding { symbol: string; name?: string; /** none: it's followed, or was all sold */ qty: number; /** for one of them, in the currency it's priced in */ cost?: number | null; account?: string | null; since?: number | null; /** the move they want to hear of, per cent */ alert?: number | null; /** how many times it's been bought or sold: then how many there are is worked out from those */ buys?: number }
interface Buy { id: number; /** fewer than none for a sale */ qty: number; price: number | null; at: number }
interface Cash { id: string; name: string; amount: number; rate?: number; /** what's over the limit has another rate */ tier?: { limit: number; rate: number } | null; account?: string | null; payout?: { date: string; repeat: string; monthEnd?: boolean } | null; updated?: number }
interface Me { signedIn: boolean; holdings: Holding[]; cash?: Cash[]; quotes: Record<string, { price?: number; cur?: string; name?: string } | undefined>; rates: Record<string, number | undefined>; /** `said`: whether they've told it, this tax year. It forgets last year's */ isa?: { year: string; paid: number; said: boolean } }
/** What was known of one last time, for what isn't asked for again or can't be said just now: what it was worth, the currency it's sold in, what it said
 *  when its buys and sales were read, a mark of those, what it was held in, and since when it has had no price. */
interface Was { worth?: number; cur?: string; /** the price's, where they gave it none */ name?: string; said?: string; list?: string; held?: string; bare?: number }
const ACCOUNTS: Record<string, string> = { isa: 'ISA', sipp: 'SIPP', gia: 'General account' }, EVERY: Record<string, NonNullable<Interest['paid']>['every']> = { monthly: 'month', quarterly: 'quarter', yearly: 'year', once: 'once' };
const KINDS: Record<string, Data['kind']> = { holding: 'holding', cash: 'account', isa: 'isa' }, LONDON = 'Europe/London', HALF = 'the first generation’s Markets gave half an answer', at = 'markets:/api/markets/';
const POUNDS = (cur: string | undefined) => (cur ?? 'GBP') === 'GBP', number = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n), pence = (n: number | undefined) => Math.round((n ?? NaN) * 100);
const now = async (api: Api) => { const me = (await ask<Me>(api, `${at}me`)).body; if (!me.signedIn) throw new SignedOut(); if (!Array.isArray(me.holdings)) throw new TryLater(300, HALF); return me; };
const account = (a: string | null | undefined): Pick<Data, 'account' | 'held'> => a ? { account: ACCOUNTS[a] ?? clip(a, 100), ...(Object.hasOwn(ACCOUNTS, a) ? { held: a as Data['held'] } : {}) } : {};
/** `data`, and the names of what it has none of, to be cleared here too. */
const told = (data: Data, ...may: (keyof Data)[]) => { const clear = may.filter((k) => data[k] === undefined); return { data, ...(clear.length ? { clear } : {}) }; };

/** What they've bought and sold of one. */
async function tradesOf(api: Api, h: Holding): Promise<Trades> {
  const { buys } = (await ask<{ buys?: Buy[] }>(api, `${at}buys?s=${encodeURIComponent(h.symbol)}`)).body;
  // (another was put down between the two answers, or this one was cut short: nothing's taken away because of either)
  if (!Array.isArray(buys) || buys.length !== h.buys || !buys.every((b) => b && number(b.qty) && number(b.at) && (b.price === null || number(b.price)))) throw new TryLater(60, HALF);
  return buys.map((b) => ({ id: `g1-${b.id}`, on: dayIn(LONDON, b.at), units: b.qty, ...(b.price === null ? {} : { price: b.price }) }));
}
/** The move they want to hear of, if it's one that can be asked for here. */
const alertOf = (h: Holding) => number(h.alert) && h.alert >= .5 && h.alert <= 50 ? h.alert : undefined;
/** One that's held, followed or sold, as an item. `trades` left out: they weren't read this time, so what's here stays. */
function holdingOf(h: Holding, name: string | undefined, cur: string | undefined, worth: number, trades?: Trades): One {
  const owned = h.qty > 0, cost = owned && number(h.cost) ? h.cost : undefined, all = POUNDS(cur) && cur ? pence(h.qty * (cost ?? NaN)) : NaN, base = { type: 'money' as const, ref: `holding:${h.symbol}`, title: titled(h.name || name, h.symbol) };
  const about = { amount: worth, currency: 'GBP', symbol: h.symbol.slice(0, 20), ...(cur?.length === 3 ? { quoted: cur } : {}), ...(alertOf(h) === undefined ? {} : { alerts: [{ id: 'acc_me', pct: alertOf(h) }] }) };
  if (!owned && !h.buys) return { ...base, ...told({ kind: 'watch', ...about }, 'alerts', 'units', 'cost', 'each', 'trades', 'since', 'held') };
  // (what it cost in dollars isn't said in pounds: that's what one cost, in the currency it's sold in, for)
  return { ...base, ...told({ kind: 'holding', ...about, units: owned ? h.qty : 0, ...(cost === undefined ? {} : { each: cost }), ...(Number.isSafeInteger(all) ? { cost: all } : {}), ...(number(h.since) ? { since: dayIn(LONDON, h.since) } : {}), ...(trades ? { trades } : {}), ...account(h.account) }, 'alerts', 'each', 'since', 'held', ...(cost === undefined ? ['cost' as const] : [])) };
}
function interestOf(c: Cash): Interest | undefined {
  const p = c.payout, every = p ? EVERY[p.repeat] : undefined, limit = pence(c.tier?.limit), i: Interest = { rate: c.rate ?? 0, ...(c.tier && limit >= 1 ? { above: { limit, rate: c.tier.rate } } : {}), ...(p && every && isDay(p.date) ? { paid: { on: p.date, every, ...(p.monthEnd ? { end: true } : {}) } } : {}) };
  return i.rate || i.above || i.paid ? i : undefined;
}

/** What it all comes to there, by its own prices and rates: and those too, so that what's here is added up by the same ones. */
export interface There extends Tally { /** of everything it holds or follows; nought where it has no price */ quotes: Record<string, { price: number; currency: string }>; rates: Record<string, number>; /** what each is called */ names: Record<string, string>; /** everything it has, by ref */ refs: string[] }
async function tally({ api }: { api: Api }): Promise<There> {
  const me = await now(api); if (!Array.isArray(me.cash)) throw new TryLater(300, HALF); const each: Record<string, number> = {}, units: Record<string, number> = {}, quotes: There['quotes'] = {}, names: Record<string, string> = {}, refs: string[] = [], year = /^\d{4}\/\d\d$/.test(me.isa?.year ?? ''), t = { owned: 0, watching: 0, sold: 0, trades: 0, alerts: 0, worth: 0 };
  for (const h of me.holdings) {
    const q = me.quotes?.[h.symbol], currency = q?.cur?.length === 3 ? q.cur : 'GBP', price = number(q?.price) && q.price > 0 ? q.price : 0; quotes[h.symbol] = { price, currency }; names[h.symbol] = titled(h.name || q?.name, h.symbol); refs.push(`holding:${h.symbol}`);
    t.trades += h.buys ?? 0; if (alertOf(h) !== undefined) t.alerts++; if (!(h.qty > 0)) { if (h.buys) t.sold++; else t.watching++; continue; }
    t.owned++; units[h.symbol] = +h.qty.toFixed(6); if (number(h.cost)) each[h.symbol] = h.cost; const value = pence(+h.qty.toFixed(6) * price * (me.rates?.[currency] ?? 0)); if (Number.isSafeInteger(value)) t.worth += value;
  }
  const cash = { n: me.cash.length, pence: 0 }; for (const c of me.cash) { cash.pence += pence(c.amount) || 0; refs.push(`cash:${c.id}`); names[`cash:${c.id}`] = titled(c.name, 'Cash'); }
  const isa = me.isa?.said && year && Number.isSafeInteger(pence(me.isa.paid)) ? { year: me.isa.year, pence: pence(me.isa.paid) } : null; if (isa) refs.push(`isa:${isa.year}`);
  return { ...t, worth: t.worth + cash.pence, units, each, cash, isa, quotes, rates: Object.fromEntries(Object.entries({ GBP: 1, ...me.rates }).filter((r): r is [string, number] => number(r[1]) && r[1] > 0)), names, refs };
}

export default connector({
  id: 'gen1-markets', name: 'InFlite Money', kind: 'inflite', gives: 'What you hold, and what it’s worth', label: 'Money',
  signIn: { how: 'none' }, reads: ['money'], writes: ['money'], hosts: [], every: 30,
  async pull({ since, api }) {
    const me = await now(api), { marks: had = {}, was = {} } = cursorOf<{ marks: Marks; was: Record<string, Was> }>(since), today = dayIn(LONDON, +api.now), kept: Marks = {}, is: Record<string, Was> = {}, items: Found[] = [];
    /** It's as it was: neither read nor gone. */
    const keep = (ref: string, w?: Was) => { if (had[ref]) kept[ref] = had[ref]; if (w) is[ref] = w; };
    // (its mark covers its buys and sales whether or not they were read, so reading them again and finding the same is no news. What
    // its account is called goes only when it's taken out of one there: somebody may have written their own here)
    const add = async (f: One, w: Was) => { const { trades: _, ...data } = f.data, updated = await hash(JSON.stringify([{ ...f, data }, w.list]), 12); is[f.ref] = w; items.push({ ...f, updated, ...(was[f.ref]?.held && !w.held ? { clear: [...f.clear ?? [], 'account'] } : {}) }); };
    const all = me.holdings.flatMap((h) => {
      const ref = `holding:${h.symbol}`, w = was[ref], q = me.quotes?.[h.symbol], cur = q ? q.cur ?? 'GBP' : w?.cur, value = h.qty > 0 ? pence(h.qty * (q?.price ?? NaN) * (me.rates?.[cur ?? 'GBP'] ?? NaN)) : 0;
      let worth = Number.isSafeInteger(value) ? value : w?.worth; const bare = w?.bare ?? +api.now;
      // (one with no price just now isn't worth nothing, and hasn't been sold: it's left as it was. After a day of that the rest of it
      // comes without one: something that's no longer traded is still theirs)
      if (worth === undefined) { if (+api.now - bare < DAY) { keep(ref, { ...w, bare }); return []; } worth = 0; }
      const said = `${h.qty} ${h.cost ?? ''} ${h.buys} ${today}`;
      const name = h.name ? undefined : q?.name ?? w?.name; return [{ h, cur, worth, name, w: { ...(h.qty > 0 ? { worth } : {}), cur, name, ...(h.buys ? { said, ...(w?.said === said ? { list: w.list } : {}) } : {}), held: h.qty > 0 || h.buys ? account(h.account).held : undefined } as Was }];
    });
    // (asked for when it says something else, and once a day whatever it says: one taken off and put back on its right day comes to the same)
    const lists = await each(all, 6, async ({ h, w }) => h.buys ? w.list ? undefined : await tradesOf(api, h) : []);
    for (const [i, { h, cur, worth, name, w }] of all.entries()) { const trades = lists[i]; if (trades?.length) w.list = await hash(JSON.stringify(trades), 12); await add(holdingOf(h, name, cur, worth, trades), w); }
    for (const c of me.cash ?? []) { const ref = `cash:${c.id}`, amount = pence(c.amount), interest = interestOf(c); if (!Number.isSafeInteger(amount)) { keep(ref, was[ref]); continue; } await add({ type: 'money', ref, title: titled(c.name, 'Cash'), ...told({ kind: 'account', amount, currency: 'GBP', ...account(c.account), ...(interest ? { interest } : {}) }, 'held', 'interest') }, { held: account(c.account).held }); }
    const isa = me.isa, year = /^(\d{4})\/\d\d$/.exec(isa?.year ?? '')?.[1], paid = pence(isa?.paid);
    if (isa?.said && year && Number.isSafeInteger(paid)) await add({ type: 'money', ref: `isa:${isa.year}`, title: `Paid into your ISA, ${isa.year} so far`, allDay: `${year}-04-06`, data: { kind: 'isa', amount: paid, currency: 'GBP' } }, {});
    // (it forgets what went in last year. Here it stays)
    for (const ref of Object.keys(had)) if (!is[ref] && (ref.startsWith('isa:') ? isa?.said !== false || ref !== `isa:${isa.year}` : ref.startsWith('cash:') && !me.cash)) keep(ref, was[ref]);
    const d = await differing(had, items); return { items: d.items, gone: d.gone.filter((r) => !kept[r]), cursor: JSON.stringify({ marks: { ...d.marks, ...kept }, was: is }) };
  },
  tally,
  async push({ change: c, api }) {
    // (one that's going may be only its ref: nothing else is left of what was taken away from here. And one put back while word of that
    // was on its way is new to core, but may still be there under the ref it had)
    const i = c.item as Money, ref = i.ref ?? (c.did === 'made' ? c.before?.ref : undefined) ?? '', kind = c.did === 'removed' && KINDS[ref.split(':')[0]!] || i.data.kind; if (i.type !== 'money' || !['holding', 'watch', 'account', 'isa'].includes(kind) || (kind === 'isa' && c.did === 'made' && !c.before)) throw new Refused('cannot', 'That’s kept in InFlite only.');
    // (with nothing before it, it has come back from living here: what can be said there is, and the rest was set aside. What an account's
    // called goes by what it's held in, where they've said: any other name would last only until it's next read)
    const was = c.did === 'changed' ? c.before as Money | undefined : undefined, all = (x: Money) => [x.title, x.allDay, x.data], differ = (x: unknown, y: unknown) => JSON.stringify(x ?? null) !== JSON.stringify(y ?? null);
    if (kind === 'isa' ? c.did === 'removed' || (was && differ(all(was), all(i))) : was && [...THERE, ...(was.data.held ? ['account' as const] : [])].some((k) => differ(was.data[k], i.data[k]))) throw new Refused('cannot', LATER);
    // (of this year's it can be told what has gone in, once it's back there. It keeps no other)
    if (kind === 'isa') { const { isa } = await now(api); if (c.did === 'changed' && !was && isa && ref === `isa:${isa.year}` && pence(isa.paid) !== i.data.amount) await ask(api, `${at}isa`, { method: 'PUT', body: { paid: i.data.amount / 100 } }); return { ref }; }
    return kind === 'account' ? { ref: await cash(api, c, i, ref.replace(/^cash:/, '')) } : { ref: await holding(api, c, i, ref.replace(/^holding:/, '')) };
  },
});

/* ---- changing them there ---- */
/** Until it moves, these are the older one's to say. */
const THERE = ['trades', 'interest', 'alerts', 'held', 'since'] as const, LATER = 'You can change that here once your investments have moved. For now, change it in the older InFlite.';
const minor = (cur: string) => { try { return 10 ** (new Intl.NumberFormat('en-GB', { style: 'currency', currency: cur }).resolvedOptions().maximumFractionDigits ?? 2); } catch { return 100; } };
async function holding(api: Api, c: Change, i: Money, had: string): Promise<string> {
  const symbol = (i.data.symbol ?? had).trim().toUpperCase();
  if (c.did === 'removed') {
    // (nothing before it: it wasn't removed by anyone, only kept here from now on. What they bought and sold there isn't lost for that)
    if (!c.before && (await now(api)).holdings.find((h) => h.symbol === (had || symbol))?.buys) throw new Refused('cannot', 'The older InFlite still has what you’ve bought and sold of this. If you don’t want it there, remove it there.');
    await ask(api, `${at}holding?s=${encodeURIComponent(had || symbol)}`, { method: 'DELETE', take: [404] }); return `holding:${had || symbol}`;
  }
  if (had && symbol !== had) throw new Refused('cannot', 'That’s a different investment. Remove this one and add the other.');
  const me = await now(api), was = me.holdings.find((h) => h.symbol === symbol), d = i.data, made = c.did === 'made', before = (c.before as Money | undefined)?.data, sure = !!before || made, trades = d.trades?.length ?? 0, alert = d.alerts?.[0];
  // (what's the same here as it was is left as it is there, where it may have moved on since it was read)
  const b = was && !made ? before : undefined, units = d.kind === 'watch' && b?.kind !== 'watch' ? 0 : was && b && d.units === b.units ? was.qty : d.units ?? was?.qty ?? 0;
  if (made && was && (was.qty > 0 || was.buys)) {
    // (sent twice, or put back before it had gone: it's the same one. Anything else would be written over what they have)
    if (had && JSON.stringify(before) === JSON.stringify(d)) return `holding:${symbol}`;
    if (Math.abs(was.qty - units) > 1e-6 || (was.buys ?? 0) !== trades) throw new Refused('cannot', 'You already have this in the older InFlite, so this one is kept only in InFlite. To change how many you have, change the one that’s there.');
    if (trades) return `holding:${symbol}`;
  } else if (made && (trades || (alert && (alert.above ?? alert.below) !== undefined))) throw new Refused('cannot', 'The older InFlite can’t be given buys, sales or an alert at a price from here, so this is kept only in InFlite.');
  else if (!was && before && (trades || alert)) throw new Refused('cannot', 'This isn’t in the older InFlite any more, so it can’t be changed there.');
  // (one that's there keeps the name it has there, and would soon put it back here without a word)
  if (was && b && i.title !== c.before!.title && i.title !== was.name && JSON.stringify(b) === JSON.stringify(d)) throw new Refused('cannot', 'The older InFlite keeps its own name for this. You can change it here once your investments have moved.');
  // (what one cost, or what as many as they were looking at did: whichever they changed, or took off)
  // (and with some again after there were none, what one cost is said again: it was let go of there with the last of them)
  const paid = d.each !== undefined && d.each !== b?.each ? { one: d.each, in: d.quoted ?? d.currency } : d.cost !== undefined && d.cost !== b?.cost && (d.units ?? units) > 0 ? { one: +(d.cost / (d.units ?? units) / minor(d.currency)).toFixed(8), in: d.currency } : d.each !== undefined && was?.qty === 0 && units > 0 ? { one: d.each, in: d.quoted ?? d.currency } : null, off = !paid && !!b && (['each', 'cost'] as const).some((k) => b[k] !== undefined && d[k] === undefined);
  // (what it cost when they last had some isn't what it costs now, and with none left it's nothing to say)
  let cost = off || (was?.qty ?? 0) > 0 !== units > 0 ? null : was?.cost ?? null;
  if (paid && paid.one !== cost) {
    // (kept there in the currency it's sold in, which it says of something new only when asked)
    const quotes = was ? me.quotes : (await ask<Pick<Me, 'quotes'>>(api, `${at}quotes?s=${encodeURIComponent(symbol)}`)).body.quotes, cur = quotes?.[symbol]?.cur ?? d.quoted ?? 'GBP';
    if (cur === paid.in || !paid.one) cost = paid.one; else if (sure) throw new Refused('cannot', `What it cost is kept in the currency it’s sold in, so it can’t be written down in ${POUNDS(paid.in) ? 'pounds' : paid.in}.`);
  }
  const fresh = made || !was ? { ...(d.held ? { account: d.held } : {}), ...(d.since ? { since: Date.parse(`${d.since}T12:00:00Z`) } : {}) } : {};
  const { holdings } = (await ask<{ holdings: Holding[] }>(api, `${at}holding`, { method: 'PUT', body: { symbol, name: i.title.slice(0, 60), qty: units, cost, ...fresh } })).body, is = holdings.find((h) => h.symbol === symbol);
  if (was?.buys && is && sure) for (const [no, what] of [[units !== was.qty && Math.abs(is.qty - units) > 1e-6, 'How many you have is'], [cost !== (was.cost ?? null) && cost !== (is.cost ?? null), 'What it cost is']] as const) if (no) throw new Refused('cannot', `${what} worked out from what you’ve bought and sold, so it can’t be written over.`);
  if (made && alert?.pct) await ask(api, `${at}alert`, { method: 'PUT', body: { symbol, on: true, pct: alert.pct } });
  return `holding:${symbol}`;
}
async function cash(api: Api, c: Change, i: Money, had: string): Promise<string> {
  // (its id comes from the item's, so one that was sent twice is there once)
  const h = await hash(i.id), id = had || `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`; if (c.did === 'removed') { await ask(api, `${at}cash?id=${id}`, { method: 'DELETE', take: [404] }); return `cash:${id}`; }
  if (i.data.currency !== 'GBP') throw new Refused('cannot', 'Balances there are in pounds.'); if (i.data.amount < 0) throw new Refused('cannot', 'A balance there can’t be less than nothing.');
  const was = (await now(api)).cash?.find((x) => x.id === id), b = c.before as Money | undefined, { interest: n, held } = i.data;
  // (as with a holding: what's the same here as it was is left as it is there)
  const name = was && b?.title === i.title ? was.name : i.title.slice(0, 60), amount = was && b?.data.amount === i.data.amount ? was.amount : i.data.amount / 100;
  const its = was ? { rate: was.rate ?? 0, tier: was.tier ?? null, payout: was.payout ?? null, account: was.account ?? null, updated: was.updated } : { rate: n?.rate ?? 0, tier: n?.above ? { limit: n.above.limit / 100, rate: n.above.rate } : null, payout: n?.paid ? { date: n.paid.on, repeat: Object.keys(EVERY).find((k) => EVERY[k] === n.paid!.every), monthEnd: !!n.paid.end } : null, account: held ?? null };
  // (changed there since it was looked at: looked at again)
  if ((await ask(api, `${at}cash`, { method: 'PUT', body: { id, name, amount, ...its }, take: [409] })).status === 409) throw new TryLater(5, 'it changed there'); return `cash:${id}`;
}
