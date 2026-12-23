// The older Markets' part of the stand-in: what three invented people hold, follow and have sold, their savings and ISA, and what
// they're told of it, answered in its shapes (functions/api/markets and functions/_markets.js there). Prices are made up, and
// change only when somebody does something there later. Maya has something of every kind, Tom a little, and Ada less.
import { json, signedOut } from './index.mjs';

const DAY = 864e5, AT = '/api/markets/', NOTIFY = '/api/account/today/notify', MOST = 60, CASH = 12, ACCOUNTS = ['isa', 'sipp', 'gia'], INDICES = ['^FTSE', '^GSPC', 'BTC-USD'];
export const ways = { buy: 'has a buy added as it answers', bare: 'has no prices', usual: 'can’t read what Markets tells them, and gives the usual answer in its place' };
/** What there is to hold: what it's called there, what it's sold in, and for how much. */
const SOLD = {
  AAPL: ['Apple Inc.', 'USD', 232.4], NVDA: ['NVIDIA Corporation', 'USD', 141.2], MSFT: ['Microsoft Corporation', 'USD', 431.6], 'RR.L': ['Rolls-Royce Holdings plc', 'GBP', 6.94], 'MNG.L': ['M&G plc', 'GBP', 2.13], 'TSCO.L': ['Tesco PLC', 'GBP', 3.72], 'VWRL.L': ['Vanguard FTSE All-World', 'GBP', 114.35],
  'VUSA.L': ['Vanguard S&P 500', 'GBP', 87.61], 'NESN.SW': ['Nestlé S.A.', 'CHF', 77.24], '^FTSE': ['FTSE 100', 'GBP', 8262], '^GSPC': ['S&P 500', 'USD', 5974], 'BTC-USD': ['Bitcoin', 'USD', 98120],
};
const RATES = { GBP: 1, USD: .79, CHF: .885, EUR: .83 };
const no = (error, status = 400) => json({ error }, status), six = (n) => +n.toFixed(6), num = (v) => v === undefined || v === null || v === '' ? null : Number(v);
const day = (t) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London' }).format(t), year = (t) => { const [y, m, d] = day(t).split('-').map(Number), from = m > 4 || (m === 4 && d >= 6) ? y : y - 1; return `${from}/${String((from + 1) % 100).padStart(2, '0')}`; };
const nobody = () => ({ holdings: [], buys: [], cash: [], isa: null, off: false, wrap: true, on: 0 }), of = (s, who) => s.get(who) ?? nobody();
const quoteOf = (s, symbol) => { const q = SOLD[symbol]; return q ? { symbol, name: q[0], cur: q[1], price: +(q[2] * (s.get('moved') ?? 1)).toFixed(4) } : null; };
const quotes = (s, all, bare) => bare ? {} : Object.fromEntries(all.flatMap((x) => { const q = quoteOf(s, x); return q ? [[x, q]] : []; }));

/* ---- buys and sales, as it counts them ---- */
const byDay = (all) => all.toSorted((a, b) => a.at - b.at || a.id - b.id), listOf = (me, symbol) => byDay(me.buys.filter((b) => b.symbol === symbol));
function pooled(all) {
  let qty = 0, total = 0, known = true, sure = true, made = 0, sold = false;
  for (const b of all) { if (b.qty > 0) { qty += b.qty; if (b.price === null) known = false; else total += b.qty * b.price; continue; } const out = Math.min(qty, -b.qty), avg = qty ? total / qty : 0; sold = true; if (known && b.price !== null) made += out * (b.price - avg); else sure = false; total -= out * avg; qty -= out; if (qty <= 1e-9) { qty = 0; total = 0; known = true; } }
  return { qty: six(qty), cost: known && qty > 0 ? +(total / qty).toPrecision(10) : null, made: sold && sure ? +made.toFixed(2) : null };
}
const missing = (all) => { let had = 0, n = 0; for (const b of all) { if (-b.qty > had + 1e-9) n += -b.qty - had; had = Math.max(0, had + b.qty); } return n; };
const buysOf = (me, symbol) => { const all = listOf(me, symbol); return { symbol, buys: all.map(({ id, qty, price, at }) => ({ id, qty, price, at })), ...pooled(all) }; };
function repool(me, symbol) { const p = pooled(listOf(me, symbol)), h = me.holdings.find((x) => x.symbol === symbol); if (h) Object.assign(h, { qty: p.qty, cost: p.cost }); return buysOf(me, symbol); }
/** One more, by the next number there is. The first of something that already says how many keeps those as where it started. */
function buy(s, me, symbol, qty, price, at) {
  const h = me.holdings.find((x) => x.symbol === symbol), had = listOf(me, symbol), id = () => { const n = (s.get('last') ?? 0) + 1; s.put('last', n); return n; };
  const start = !had.length && h.qty > 0 ? [{ id: id(), symbol, qty: h.qty, price: h.cost, at: qty < 0 ? Math.min(h.since ?? h.added, at) : h.since ?? h.added }] : [], one = { id: id(), symbol, qty, price, at };
  if (missing(byDay([...had, ...start, one])) > missing(had) + 1e-9) return false; me.buys.push(...start, one); repool(me, symbol); return true;
}
const heldOf = (me) => me.holdings.map((h) => ({ ...h, buys: me.buys.filter((b) => b.symbol === h.symbol).length }));
const isaOf = (s, me) => { const y = year(s.now()), now = me.isa?.year === y; return { year: y, paid: now ? me.isa.paid : 0, said: now, allowance: 20000 }; };
/** What the account's own page says of each app. Only this one's is anybody's here, and whether the older Mail tells them, which is all there is of it on staging. */
const told = (s, me) => ({ markets: s.wrong('usual') ? { on: 0, off: false, alerts: [] } : { on: me.on, off: me.off, wrap: me.wrap, alerts: me.holdings.filter((h) => h.alert !== null).map(({ symbol, name, alert }) => ({ symbol, name, pct: alert })) }, mail: { inflite: me.mail ?? true } });

export async function answers(request, s) {
  const url = new URL(request.url), path = url.pathname, how = request.method; if (path !== NOTIFY && !path.startsWith(AT)) return null; const p = s.who(request), ask = `${how} ${path.slice(AT.length)}`;
  if (!p) return ask === 'GET me' ? json({ signedIn: false }) : signedOut();
  const me = of(s, p.who), keep = (body) => { s.put(p.who, me); return json(body); }, symbol = (url.searchParams.get('s') ?? '').toUpperCase(), b = how === 'PUT' || how === 'POST' || how === 'PATCH' ? await request.json().catch(() => null) : null; if (b === null && (how === 'PUT' || how === 'POST' || how === 'PATCH')) return no('Bad request.');
  if (path === NOTIFY) {
    if (how === 'GET') return json(told(s, me)); if (how !== 'PATCH') return no('Not found.', 404); const m = b.markets ?? {}, mail = b.mail?.inflite; if ([m.alerts, m.wrap, mail].some((v) => v !== undefined && typeof v !== 'boolean')) return no('Choose on or off.');
    if (m.alerts !== undefined) me.off = !m.alerts; if (m.wrap !== undefined) me.wrap = m.wrap; if (mail !== undefined) me.mail = mail; s.put(p.who, me); return json(told(s, me));
  }
  switch (ask) {
    case 'GET me': {
      if (me.holdings.length && s.wrong('buy')) { buy(s, me, me.holdings[0].symbol, 1, quoteOf(s, me.holdings[0].symbol).price, s.now()); s.put(p.who, me); }
      return json({ signedIn: true, id: p.id, name: p.name, handle: p.handle, photoAt: null, holdings: heldOf(me), cash: me.cash, quotes: quotes(s, [...INDICES, ...me.holdings.map((h) => h.symbol)], s.wrong('bare')), rates: RATES, indices: INDICES, alertsOff: me.off, wrap: me.wrap, isa: isaOf(s, me), at: s.now() });
    }
    case 'GET quotes': return json({ quotes: quotes(s, symbol.split(',').slice(0, 64)), rates: RATES, at: s.now() });
    case 'GET alerts': return json(told(s, me).markets);
    case 'GET buys': return json(buysOf(me, symbol));
    case 'PUT holding': {
      const symbol = String(b.symbol ?? '').toUpperCase(), qty = num(b.qty) ?? 0, cost = num(b.cost), since = b.since === undefined ? undefined : num(b.since), account = b.account === undefined ? undefined : b.account || null, h = me.holdings.find((x) => x.symbol === symbol);
      if (!Number.isFinite(qty) || qty < 0) return no('How many you own should be a number.'); if (cost !== null && !(cost >= 0)) return no('What you paid should be a number.'); if (account && !ACCOUNTS.includes(account)) return no('That isn’t an account.');
      if (!h) { const q = quoteOf(s, symbol); if (!q) return no('Couldn’t find that one.', 404); if (me.holdings.length >= MOST) return no(`You can follow up to ${MOST}.`); me.holdings.push({ symbol, name: String(b.name ?? '').trim().slice(0, 60) || q.name, qty, cost, added: s.now(), account: account ?? null, since: since ?? null, alert: null }); }
      else if (listOf(me, symbol).length) { if (account !== undefined) h.account = account; } else Object.assign(h, { qty, cost }, account === undefined ? {} : { account }, since === undefined ? {} : { since });
      return keep({ holdings: heldOf(me) });
    }
    case 'DELETE holding': me.holdings = me.holdings.filter((h) => h.symbol !== symbol); me.buys = me.buys.filter((x) => x.symbol !== symbol); return keep({ holdings: heldOf(me) });
    case 'PUT alert': { const h = me.holdings.find((x) => x.symbol === b.symbol), pct = Number(b.pct ?? 3); if (!h) return no('Add it to your list first.', 404); if (b.on && !(pct >= .5 && pct <= 50)) return no('Choose a move between 0.5% and 50%.'); h.alert = b.on ? pct : null; return keep({ holdings: heldOf(me) }); }
    case 'POST buy': {
      const n = Number(b.qty), price = num(b.price), at = Number(b.at) || s.now(), symbol = String(b.symbol ?? '').toUpperCase(); if (!(n > 0)) return no('How many should be a number.'); if (!me.holdings.some((h) => h.symbol === symbol)) return no('Add it to your list first.', 404);
      return buy(s, me, symbol, b.sold ? -n : n, price, at) ? keep({ ...buysOf(me, symbol), holdings: heldOf(me) }) : no('That leaves too few for what you sold.');
    }
    case 'DELETE buy': { const id = Number(url.searchParams.get('id')), one = me.buys.find((x) => x.id === id); if (!one) return no('That one’s gone already.', 404); const was = listOf(me, one.symbol); if (missing(was.filter((x) => x !== one)) > missing(was) + 1e-9) return no('A sale needs these. Take that sale off first.'); me.buys = me.buys.filter((x) => x !== one); return keep({ ...repool(me, one.symbol), holdings: heldOf(me) }); }
    case 'GET cash': return json({ cash: me.cash });
    case 'PUT cash': {
      const { id, name, amount, rate = 0, tier = null, payout = null, account = null } = b, was = me.cash.find((c) => c.id === id), now = { id, name, amount, rate, tier, payout, account }; if (typeof id !== 'string' || !(amount >= 0)) return no('That isn’t an amount.');
      if (was && Object.keys(now).every((k) => JSON.stringify(was[k]) === JSON.stringify(now[k]))) return json({ cash: me.cash }); if (was ? b.updated !== was.updated : b.updated != null) return no('This cash holding changed on another device. Reopen it before saving.', 409);
      if (was) Object.assign(was, now, { updated: Math.max(s.now(), was.updated + 1) }); else if (me.cash.length >= CASH) return no(`You can keep up to ${CASH} cash holdings.`); else me.cash.push({ ...now, added: s.now(), updated: s.now() }); return keep({ cash: me.cash });
    }
    case 'DELETE cash': { const id = url.searchParams.get('id'); if (!me.cash.some((c) => c.id === id)) return no('That cash holding wasn’t found.', 404); me.cash = me.cash.filter((c) => c.id !== id); return keep({ cash: me.cash }); }
    case 'PUT isa': { const paid = Number(b.paid); if (!(paid >= 0)) return no('What you’ve paid in should be a number.'); me.isa = { year: year(s.now()), paid: Math.round(paid * 100) / 100 }; return keep({ isa: isaOf(s, me) }); }
    case 'PUT wrap': me.wrap = !!b.on; return keep({ on: me.wrap });
    default: return no('Not found.', 404);
  }
}

export function seed(s) {
  const now = s.now(), ago = (n) => now - n * DAY, one = (symbol, qty, cost, o = {}) => ({ symbol, name: SOLD[symbol][0], qty, cost, added: ago(300), account: null, since: null, alert: null, ...o }), cash = (n, name, amount, o = {}) => ({ id: `${String(n).repeat(8)}-0000-4000-8000-000000000000`, name, amount, rate: 0, tier: null, payout: null, account: null, added: ago(200), updated: ago(30), ...o });
  const maya = { ...nobody(), on: 1, isa: { year: year(now), paid: 4250 }, holdings: [one('RR.L', 120, 5.12, { account: 'isa', since: ago(400), alert: 3 }), one('AAPL', 0, null, { account: 'gia', alert: 5 }), one('NESN.SW', 14, 88.5, { account: 'sipp' }), one('MNG.L', 0, null), one('VWRL.L', 0, null)],
    cash: [cash(1, 'Ada & Maya’s savings', 6200.55, { rate: 4.1, tier: { limit: 5000, rate: 1.5 }, payout: { date: `${day(now).slice(0, 7)}-28`, repeat: 'monthly', monthEnd: true } }), cash(2, 'Premium Bonds', 1500)] };
  for (const [symbol, qty, price, n] of [['AAPL', 10, 171.25, 700], ['AAPL', 6, 189.3, 420], ['AAPL', -4, 221.1, 90], ['MNG.L', 500, 1.98, 600], ['MNG.L', -500, 2.24, 60]]) buy(s, maya, symbol, qty, price, ago(n));
  s.put('maya', maya); s.put('tom', { ...nobody(), wrap: false, holdings: [one('VUSA.L', 31.4567, 71.02, { since: ago(500) }), one('MSFT', 0, null, { alert: 4 })] }); s.put('ada', { ...nobody(), off: true, holdings: [one('NVDA', 0, null)], cash: [cash(3, 'Café float', 320.4)] });
  return 'five things and two savings accounts for Maya, two things for Tom, and one of each for Ada';
}
/** Prices move, Maya buys more of two things, takes one off her list and adds another, and Ada's balance changes. */
export function later(s) {
  s.put('moved', +((s.get('moved') ?? 1) * 1.03).toFixed(6)); const maya = of(s, 'maya'), ada = of(s, 'ada'), has = (symbol) => maya.holdings.some((h) => h.symbol === symbol); for (const symbol of ['RR.L', 'AAPL']) if (has(symbol)) buy(s, maya, symbol, 5, quoteOf(s, symbol).price, s.now());
  if (has('VWRL.L')) maya.holdings = maya.holdings.filter((h) => h.symbol !== 'VWRL.L'); if (!has('TSCO.L')) maya.holdings.push({ symbol: 'TSCO.L', name: SOLD['TSCO.L'][0], qty: 40, cost: 3.1, added: s.now(), account: 'isa', since: null, alert: null }); s.put('maya', maya);
  if (ada.cash[0]) { Object.assign(ada.cash[0], { amount: +(ada.cash[0].amount + 25).toFixed(2), updated: Math.max(s.now(), ada.cash[0].updated + 1) }); s.put('ada', ada); } return 'prices up 3%, two buys, one gone and one new for Maya, and £25 more for Ada';
}
export const holds = (s) => Object.fromEntries([['Maya', 'maya'], ['Tom', 'tom'], ['Ada', 'ada']].flatMap(([name, who]) => { const me = of(s, who); return [[`${name}’s investments`, me.holdings.length], [`${name}’s buys and sales`, me.buys.length], [`${name}’s savings`, `£${me.cash.reduce((n, c) => n + c.amount, 0).toFixed(2)}`]]; }));
