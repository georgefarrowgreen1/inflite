// A stand-in for whoever gives the prices, and for the bank that gives the rates: invented companies, a few real indexes, and answers shaped as theirs
// are, London's in pence. It isn't an area of 1.0's: it stands where the internet is, in core's tests and in the browser's.
//
//   const m = market();  m.answer(url)      { status, type, text }, or null when the address isn't one of theirs
//   m.moves('HVL.L', 5)                     5% up on where it is now, today. m.sells('HVL.L', 912) says what it sells for, in the source's own pence
//   m.goes(429)                             it goes wrong: 429, 503, 'half' an answer, or 'words' where its numbers were. m.goes() puts it right
//   m.asked                                 every address it was asked, in order
// `open`: as if every market opened four hours ago and shuts in four, whatever the time. Without it they keep their own hours.
const DAY = 864e5, HOUR = 36e5;
const LONDON = { ex: 'LSE', full: 'London', cur: 'GBp', zone: 'Europe/London', hours: [8, 16.5] }, NASDAQ = { ex: 'NMS', full: 'NASDAQ', cur: 'USD', zone: 'America/New_York', hours: [9.5, 16] }, NYSE = { ...NASDAQ, ex: 'NYQ', full: 'NYSE' };
/** `was` is its last close and `price` what it sells for now, as the source says them. `pays` is a year's dividends, as [the day of the year it goes ex, how much], and `splits` as [days ago, one became how many]. `grows` is how much a year it has gone up. */
export const COMPANIES = {
  'HVL.L': { ...LONDON, name: 'Harbour &amp; Vale plc', type: 'EQUITY', was: 877.4, price: 894, grows: .12, pays: [[66, 9.2], [248, 6.1]] },
  'TIDE.L': { ...LONDON, name: 'TIDEWATER ENGINEERING HOLDINGS PLC ORD SH', type: 'EQUITY', was: 141.2, price: 139.8, grows: .3, pays: [[110, 2.4]], splits: [[203, 10]] },
  'NLT.L': { ...LONDON, name: 'Northern Lights Investment Trust plc', type: 'EQUITY', was: 1012, price: 1024.5, grows: .08, pays: [[24, 6.8], [115, 6.8], [206, 6.8], [297, 7.1]] },
  // (a fund in London that's priced in pounds, not pence)
  'OAK.L': { ...LONDON, cur: 'GBP', name: 'Oakmere Global Shares UCITS ETF GBP (Dist)', type: 'ETF', was: 84.1, price: 84.62, grows: .09, pays: [[73, .31], [164, .42], [255, .3], [346, .28]] },
  // (it's been stopped from trading: there's no price to be had)
  'HUSH.L': { ...LONDON, name: 'Hushwing Records plc', type: 'EQUITY', was: null, price: null },
  KSTL: { ...NASDAQ, name: 'Kestrel Robotics, Inc.', type: 'EQUITY', was: 184.49, price: 188.92, grows: .4 },
  MPLW: { ...NYSE, name: 'Maplewood Foods Corporation', type: 'EQUITY', was: 61.3, price: 60.88, grows: .05, pays: [[40, .44], [131, .44], [222, .44], [313, .46]] },
  'FJR.DE': { ex: 'GER', full: 'XETRA', cur: 'EUR', zone: 'Europe/Berlin', hours: [9, 17.5], name: 'Fjordkraft Energie SE', type: 'EQUITY', was: 42.18, price: 42.9, grows: .07, pays: [[128, 1.35]] },
  '^FTSE': { ...LONDON, ex: 'FGI', full: 'FTSE Index', cur: 'GBP', name: 'FTSE 100', type: 'INDEX', was: 8360.7, price: 8412.6, grows: .06 }, '^GSPC': { ...NYSE, ex: 'SNP', full: 'SNP', name: 'S&P 500', type: 'INDEX', was: 6188.9, price: 6214.3, grows: .11 },
  'ISF.L': { ...LONDON, name: 'iShares Core FTSE 100 UCITS ETF GBP (Dist)', type: 'ETF', was: 846.2, price: 851.4, grows: .05, pays: [[73, 7.1], [164, 10.4], [255, 9.8], [346, 6.6]] }, 'VWRL.L': { ...LONDON, name: 'Vanguard FTSE All-World UCITS ETF', type: 'ETF', was: 11850, price: 11902, grows: .09, pays: [[73, 41.2], [164, 38.9], [255, 40.1], [346, 37.5]] }, SPY: { ...NYSE, ex: 'PCX', full: 'NYSEArca', name: 'SPDR S&P 500 ETF Trust', type: 'ETF', was: 617.4, price: 620.1, grows: .11, pays: [[79, 1.7], [170, 1.76], [261, 1.8], [352, 1.9]] },
  'BTC-USD': { ex: 'CCC', full: 'CCC', cur: 'USD', zone: 'UTC', name: 'Bitcoin USD', type: 'CRYPTOCURRENCY', was: 94770, price: 97420, grows: .35 },
};
/** So many of each to the euro, as the bank gives them. */
export const EURO = { USD: 1.0912, JPY: 164.65, CHF: .9612, GBP: .8436, SEK: 11.18, NOK: 11.72, DKK: 7.4604, CAD: 1.531, AUD: 1.668, HKD: 8.49, ZAR: 19.24, ILS: 3.94 };

/* ---- days and their prices ---- */
const zoned = (zone, at) => { const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(at).map((x) => [x.type, x.value])); return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second); };
/** The moment it's this many hours past midnight there, on the day (a midnight in UTC). */
const at = (zone, day, hours) => { const wall = day + hours * HOUR, guess = wall - (zoned(zone, wall) - wall); return wall - (zoned(zone, guess) - guess); };
const dayIn = (zone, t) => { const w = zoned(zone, t); return w - w % DAY; }, works = (q, day) => q.type === 'CRYPTOCURRENCY' || q.type === 'CURRENCY' || ![0, 6].includes(new Date(day).getUTCDay());
/** A number from 0 to 1 that's always the same for the same thing. */
const chance = (s) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); h = Math.imul(h ^ h >>> 15, 2246822507); return ((h ^ h >>> 13) >>> 0) / 4294967296; };
/** What it closed at, on a day before today: the same whichever chart it's in. */
const closeOn = (symbol, q, day, today) => { const back = (today - day) / DAY, sway = Math.sin(back / 23 + chance(symbol) * 6) * .03 + (chance(symbol + day) - .5) * .016; return +(q.was * (1 + q.grows) ** (-(back - 1) / 365) * (1 + sway * Math.min(1, (back - 1) / 5))).toFixed(4); };

export function market({ now = Date.now, open = false } = {}) {
  let all = structuredClone(COMPANIES), wrong = null, times = Infinity; const asked = [];
  const pair = (s) => { const [, a, b] = /^([A-Z]{3})([A-Z]{3})=X$/.exec(s) ?? [], n = (c) => c === 'EUR' ? 1 : EURO[c]; if (!a || !n(a) || !n(b)) return null; const price = +(n(b) / n(a)).toFixed(6); return { ex: 'CCY', full: 'CCY', cur: b, zone: 'Europe/London', name: `${a}/${b}`, type: 'CURRENCY', was: +(price * 1.0004).toFixed(6), price, grows: .01 }; };
  const of = (s) => Object.hasOwn(all, s) ? all[s] : pair(s);
  /** The day its market last opened, and when it opened and shut that day. */
  function session(q) { const t = now(); if (open) return { from: t - 4 * HOUR, to: t + 4 * HOUR, day: dayIn(q.zone, t) }; if (!q.hours) { const day = dayIn(q.zone, t); return { from: at(q.zone, day, 0), to: at(q.zone, day, 24), day }; }
    let day = dayIn(q.zone, t); while (!works(q, day) || at(q.zone, day, q.hours[0]) > t) day -= DAY; return { from: at(q.zone, day, q.hours[0]), to: at(q.zone, day, q.hours[1]), day }; }
  function chart(symbol, range, events) {
    const q = of(symbol); if (!q) return null; const t = now(), s = session(q), last = Math.min(t, s.to), points = [], days = (n, step = 1) => { for (let d = s.day - n * DAY; d < s.day; d += DAY) if (works(q, d) && (step === 1 || new Date(d).getUTCDay() === 1)) points.push([at(q.zone, d, q.hours?.[0] ?? 0), closeOn(symbol, q, d, s.day)]); };
    if (q.price !== null) {
      if (range === '1d') for (let x = s.from; x <= last; x += 3e5) { const f = (x - s.from) / Math.max(1, last - s.from); points.push([x, +(q.was + (q.price - q.was) * f + (chance(symbol + x) - .5) * q.was * .002 * Math.min(1, (1 - f) * 4)).toFixed(4)]); }
      else if (range === '5d') { for (let d = s.day - 8 * DAY; d < s.day; d += DAY) if (works(q, d)) for (let h = q.hours?.[0] ?? 0; h < (q.hours?.[1] ?? 24); h += .5) points.push([at(q.zone, d, h), +(closeOn(symbol, q, d, s.day) * (1 + (chance(symbol + d + h) - .5) * .006)).toFixed(4)]); }
      else days({ '1mo': 30, '1y': 365, '5y': 1826, max: 3650 }[range] ?? 30, range === '5y' || range === 'max' ? 7 : 1);
      if (range !== '1d') points.push([last, q.price]);
    }
    const first = points[0], paid = {}, split = {}, y = new Date(t).getUTCFullYear();
    if (events) { for (let n = 0; n < 10; n++) for (const [d, a] of q.pays ?? []) { const day = Date.UTC(y - n, 0, d); if (day <= s.day) { const on = at(q.zone, day, q.hours[0]) / 1000; paid[on] = { amount: +(a * .95 ** n).toFixed(4), date: on }; } } for (const [ago, n] of q.splits ?? []) { const on = at(q.zone, s.day - ago * DAY, q.hours[0]) / 1000; split[on] = { date: on, numerator: n, denominator: 1, splitRatio: `${n}:1` }; } }
    const year = q.price === null ? null : [Math.max(q.price, q.was) * 1.04, Math.min(q.price, q.was / (1 + q.grows)) * .97], long = q.name;
    return { chart: { result: [{ meta: { currency: q.cur, symbol, exchangeName: q.ex, fullExchangeName: q.full, instrumentType: q.type, exchangeTimezoneName: q.zone, longName: long, shortName: long, regularMarketTime: Math.floor(last / 1000), regularMarketPrice: q.price ?? undefined,
      chartPreviousClose: range === '1d' ? q.was : first && +(first[1] * .996).toFixed(4), ...range === '1d' ? { previousClose: q.was } : {}, regularMarketDayHigh: q.price === null ? undefined : Math.max(q.price, q.was) * 1.004, regularMarketDayLow: q.price === null ? undefined : Math.min(q.price, q.was) * .996, fiftyTwoWeekHigh: year?.[0], fiftyTwoWeekLow: year?.[1],
      currentTradingPeriod: { regular: { start: Math.floor(s.from / 1000), end: Math.floor(s.to / 1000) } }, range }, timestamp: points.map((p) => Math.floor(p[0] / 1000)), ...events ? { events: { ...Object.keys(paid).length ? { dividends: paid } : {}, ...Object.keys(split).length ? { splits: split } : {} } } : {}, indicators: { quote: [{ close: points.map((p) => p[1]) }] } }], error: null } };
  }
  function search(words, quotes, news) {
    const w = words.toLowerCase(), plain = (q) => q.name.replaceAll('&amp;', '&'), hits = Object.entries(all).filter(([s, q]) => s.toLowerCase().includes(w) || plain(q).toLowerCase().includes(w)), t = Math.floor(now() / 1000);
    return { quotes: quotes ? hits.slice(0, quotes).map(([symbol, q]) => ({ symbol, longname: q.name, shortname: q.name, exchange: q.ex, exchDisp: q.full, quoteType: q.type })) : [],
      news: news ? hits.slice(0, 3).flatMap(([symbol, q], i) => [{ title: `${plain(q)} says its year went as it hoped`, publisher: 'The Example Ledger', link: `https://ledger.example/${encodeURIComponent(symbol)}/year`, providerPublishTime: t - 3600 * (i + 2), relatedTickers: [symbol] }, { title: `What ${plain(q)} has been building`, publisher: 'Invented Weekly', link: `https://weekly.example/${encodeURIComponent(symbol)}/building`, providerPublishTime: t - 86400 * (i + 1), relatedTickers: [symbol, '^FTSE'] }]).slice(0, news) : [] };
  }
  /** The bank's list: Friday's, at a weekend, and the day before's until four in the afternoon. */
  function rates() { let day = dayIn('Europe/Berlin', now() - 16 * HOUR); while ([0, 6].includes(new Date(day).getUTCDay())) day -= DAY;
    return `<?xml version="1.0" encoding="UTF-8"?>\n<gesmes:Envelope xmlns:gesmes="http://www.gesmes.org/xml/2002-08-01" xmlns="http://www.ecb.int/vocabulary/2002-08-01/eurofxref">\n<gesmes:subject>Reference rates</gesmes:subject>\n<Cube>\n<Cube time='${new Date(day).toISOString().slice(0, 10)}'>\n${Object.entries(EURO).map(([c, n]) => `<Cube currency='${c}' rate='${n}'/>`).join('\n')}\n</Cube>\n</Cube>\n</gesmes:Envelope>`; }
  const json = (body, status = 200) => { let text = JSON.stringify(body); if (wrong === 'words') text = text.replace(/:(-?\d+(\.\d+)?)(?=[,}])/g, ':"$1"').replace(/\[(-?\d[^\]]*)\]/g, (_, n) => `[${n.split(',').map((x) => `"${x}"`).join(',')}]`); return { status, type: 'application/json', text: wrong === 'half' ? text.slice(0, text.length >> 1) : text }; };
  return {
    asked, moves(symbol, percent) { all[symbol].price = +(all[symbol].price * (1 + percent / 100)).toFixed(4); }, sells(symbol, price) { all[symbol].price = price; }, goes(way = null, n = Infinity) { wrong = way; times = n; }, again() { all = structuredClone(COMPANIES); wrong = null; asked.length = 0; },
    answer(url) {
      const u = new URL(url), bank = u.pathname.endsWith('/eurofxref-daily.xml'), path = decodeURIComponent(u.pathname), symbol = /^\/v8\/finance\/chart\/([^/]+)$/.exec(path)?.[1], find = path === '/v1/finance/search'; if (!bank && !symbol && !find) return null;
      asked.push(u.href); if (wrong && times-- <= 0) wrong = null; if (wrong === 429 || wrong === 503) return { status: wrong, type: 'text/plain', text: wrong === 429 ? 'Too Many Requests' : 'Service Unavailable' };
      if (bank) { const x = rates(); return { status: 200, type: 'text/xml', text: wrong === 'half' ? x.slice(0, 200) : x }; } if (find) return json(search(u.searchParams.get('q') ?? '', Number(u.searchParams.get('quotesCount')), Number(u.searchParams.get('newsCount'))));
      const c = chart(symbol, u.searchParams.get('range') ?? '1d', u.searchParams.has('events')); return c ? json(c) : json({ chart: { result: null, error: { code: 'Not Found', description: 'No data found, symbol may be delisted' } } }, 404);
    },
  };
}
