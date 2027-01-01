// The rest of what only reads: letters in full, money, and sums. And what they've asked it to remember, which is a change like any other: it
// waits for a yes, and can be undone. InFlite does every sum here, from amounts that were written down, and says what it added up.
import type { Item, ItemOf } from '@inflite/contract';
import type { Block, Find } from '../../../native/parts-mind.ts';
import { load } from '../../../load.ts';
import { hrefOf } from '../../../parts/kinds.ts';
import { cap, coins, count, dayAt, dayShort, daysFrom, listOf, money as put, unitsOf } from '../../../parts/words.ts';
import { calledBy } from '../answers.ts';
import { best, fits, flat, recordOf, type Letter, type Records } from '../records.ts';
import { keywords } from '../read.ts';
import { ask, called, dated, key, mailIsTheirs } from './change.ts';
import { knownFrom, quoted, told as clean, untoldBy } from './check.ts'; import { LEFT_OUT, toldOf } from './others.ts';
import { clockOf, dayIn, find, oneIn, soon, told, wordIn } from './coach-reads.ts';
import { daysSaid, litLines } from './letters.ts';
import { none } from './looks-read.ts';
import { askedPast, settled } from './period.ts';
import type { Change, Ctx, Found, Look } from './types.ts';

const recs = (c: Ctx) => c.r as Records;

/* ---- letters ---- */
/** What they wrote this time, without the letter it answers underneath, and without what goes at the foot of every one. */
export const ownWords = (text: string): string => { const lines = text.replace(/\r\n?/g, '\n').split('\n'), end = lines.findIndex((l, i) => i > 0 && (/^\s*(?:On .{6,120} wrote:|-{2,}\s*(?:Original|Forwarded) message|From: .+@.+)/i.test(l) || /^--\s*$/.test(l))); return (end > 0 ? lines.slice(0, end) : lines).filter((l) => !/^\s*>/.test(l)).join('\n').trim(); };
const SIGN: Record<string, string> = { '£': 'GBP', '€': 'EUR', $: 'USD' };
export interface Amount { minor: number; currency: string; line: string }
/** Every amount in a letter, and the line it's on. */
export function amountsIn(text: string): Amount[] { return text.split('\n').flatMap((line) => [...line.matchAll(/([£€$])\s?(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{2}))?(?![\d,]*\d)\s?(k\b)?/gi)].map((m): Amount => ({ minor: Math.round((Number(m[2]!.replaceAll(',', '')) + Number(m[3] ?? 0) / 100) * (m[4] ? 1000 : 1) * 100), currency: SIGN[m[1]!]!, line: line.trim() }))); }
const TOTAL = /\b(?:total|amount due|balance|to pay|paid|payment of|received|invoice for|comes to|altogether|sum of)\b/i, PART = /\b(?:sub ?total|vat|deposit|discount|per (?:hour|day|month|week|person)|each|p\/h|was|saving|off)\b/i;
/** The one amount a letter's about: where it says what the whole of it comes to, or else the largest. */
export function amountOf(text: string): Amount | null { const all = amountsIn(text).filter((a) => a.minor > 0); if (!all.length) return null; const whole = all.filter((a) => TOTAL.test(a.line) && !PART.test(a.line)), of = whole.length ? whole : all.filter((a) => !PART.test(a.line)); return (of.length ? of : all).reduce((x, y) => y.minor > x.minor ? y : x); }
const REF = /\b(?:invoice|inv|ref(?:erence)?|order|quote|job|no)\b[\s.:#-]*(?:no\.?|number)?[\s.:#-]*([A-Z]{0,5}-?\d[\w/-]{2,})/i;
const MOST = 8;
const read_mail: Look = {
  name: 'read_mail', about: 'Reads their letters in full, by who wrote them or words in them, newest first. Use it for what somebody said, asked, quoted or promised, and references, times or prices in an email. With add_up it totals the amounts: how much a business has charged.',
  takes: [{ name: 'who', about: 'who wrote it', is: 'text', may: true }, { name: 'words', about: 'one or two words in it', is: 'text', may: true }, { name: 'since', about: 'nothing before this day', is: 'text', may: true }, { name: 'add_up', about: 'true to total the amount in each', is: 'yes', may: true }],
  busy: (a) => a.add_up === true ? `Adding up what ${wordIn(a, 'who').slice(0, 30) || 'they'} sent` : `Reading ${wordIn(a, 'who') ? `what ${wordIn(a, 'who').slice(0, 30)} wrote` : 'your mail'}`,
  async run(a, c) {
    const r = recs(c), k = clockOf(c), who = wordIn(a, 'who'), words = wordIn(a, 'words') || (who ? '' : keywords(c.asked).slice(0, 2).join(' ')), since = dayIn(wordIn(a, 'since'), k, true), sum = a.add_up === true; if (r.offline) return none('There’s no connection, so mail can’t be read just now.'); if (!await mailIsTheirs(c)) return none('They don’t have Mail in InFlite, so there are no letters to read.');
    const { all } = who ? await calledBy(r, who, who, c.asked) : { all: [] }, address = all.length === 1 ? recordOf(all[0]!, await r.things())?.data.emails[0] : undefined, from = who ? address ? { person: address } : { q: `from:${/\s/.test(who) ? `"${who.replaceAll('"', '')}"` : who}` } : {}; let rows = await r.mail({ ...from, ...(words || from.q ? { q: [from.q, words].filter(Boolean).join(' ') } : {}) });
    // (the words asked for may not be the ones they wrote: anything from them is nearer than nothing)
    if (!rows.length && who && words) rows = await r.mail({ ...from }); if (!rows.length && who) rows = await like(r, who); let guess = ''; if (!rows.length && who) { const q = keywords(c.asked).filter((w) => w.length > 2 && !flat(who).includes(flat(w)))[0] ?? words; rows = q ? await r.mail({ q }) : []; if (rows.length) guess = `Nobody called ${called(who)} was found, so these are the letters that say “${called(q)}”, whoever they’re from`; } rows = rows.filter((x) => !since || dayAt(k.zone, x.at) >= since).slice(0, sum ? 12 : MOST);
    if (!rows.length) return none(`No letters ${who ? `from ${called(who)} ` : ''}${words ? `about ${called(words)} ` : ''}were found.`);
    const want = `${words} ${c.asked}`, near = sum ? rows : [...rows].sort((x, y) => fitsLetter(y, want) - fitsLetter(x, want)).slice(0, 3), opened = (await Promise.all(near.map((x) => soon(ask(c, 'mail.thread', { params: { id: x.id } })).then((t) => t ? { row: x, all: t.messages } : null)))).filter((x) => x !== null), when = (at: string) => dated(dayAt(k.zone, at), k.today); if (!opened.length) return none('Those letters couldn’t be opened just now.');
    const wary = opened.some((o) => o.row.wary || o.row.labels.includes('Unverified')) ? 'InFlite couldn’t prove who sent one of these. Say so, and to check with them another way before acting on it.' : null, link = (x: Letter) => `/mail/${encodeURIComponent(x.id)}`;
    if (sum) return added(opened.flatMap((o) => o.all.filter((m) => !who || m.from.address === o.row.address || flat(`${m.from.name} ${m.from.address}`).includes(flat(who).split(' ')[0]!)).map((m) => ({ row: o.row, id: m.id, at: m.at, from: m.from.name || m.from.address, text: clean(ownWords(m.text)) }))).filter((m) => !since || dayAt(k.zone, m.at) >= since).sort((x, y) => x.at < y.at ? -1 : 1), who, k, link, wary);
    const each = Math.floor(960 / opened.length), last = opened.map((o) => ({ row: o.row, all: o.all.filter((m) => m.text.trim()).slice(-3) })), lines: string[] = [], facts: string[] = [], blocks: Block[] = [], finds: Find[] = [];
    for (const { row, all: its } of last) { const some = its.slice(-(opened.length > 1 ? 1 : 3)); for (const m of some) { const name = called(m.from.name || m.from.address), text = ownWords(m.text), { text: plain, cut } = toldOf(text), days = daysSaid(plain, m.at, k); lines.push(`${when(m.at)}, “${called(row.subject || 'No subject').replace(/[“”]/g, '’')}”. ${quoted(text, name, Math.floor((each - days.join(', ').length) / some.length) - (cut ? LEFT_OUT.length : 0))}${cut ? ` ${LEFT_OUT}` : ''}${days.length ? ` (${days.join(', ')})` : ''}`); facts.push(...days.map((d) => `${name}: ${d}`), `${name}, ${when(m.at)}, ${called(row.subject)}`, ...plain.split('\n').filter(Boolean).map((l) => `${name}: ${l}`), ...m.files.map((f) => `${name} sent ${called(f.name)}`)); const day = dayShort(dayAt(k.zone, m.at), k.today), lit = litLines(ownWords(m.text), want, c.asked); if (lit.length) blocks.push({ id: `src-${m.id}`, b: 'source', who: m.from.name || m.from.address, glyph: 'mail', when: cap(day), href: link(row), lines: cut ? [...lit, { text: `${LEFT_OUT.charAt(1).toUpperCase()}${LEFT_OUT.slice(2, -1).replace(';', '.').replace(' open', ' Open')}.` }] : lit }); }
      const m = its.at(-1); if (!m) continue; finds.push(find(row.id, 'mail', 'sun', row.subject || 'No subject', `${m.from.name || m.from.address}, ${dayShort(dayAt(k.zone, m.at), k.today)}`, link(row))); }
    return { ...told([wary, guess, ...lines, rows.length > opened.length && `${rows.length} letters were found, and these are the ${opened.length} nearest to it`], { facts, finds }), blocks: blocks.slice(0, 3) };
  },
};
/** Whoever wrote that sounds like it: "the plumber" is Hollin Plumbing, and "the dentist" is Alder Dental. */
async function like(r: Records, who: string): Promise<Letter[]> { const want = flat(who).split(' ').filter((w) => w.length > 3 && !/^(?:from|that|people|person|company)$/.test(w)).map((w) => w.slice(0, Math.min(5, Math.max(4, w.length - 2)))); if (!want.length) return []; const is = (s: string) => flat(s).split(/[ @.]/).some((w) => want.some((x) => w.startsWith(x))), known = (await r.people()).filter((p) => is(p.name)), all = await r.things(), got = (await Promise.all(known.slice(0, 3).map((p) => { const at = recordOf(p, all)?.data.emails[0]; return at ? r.mail({ person: at }) : r.mail({ q: `from:"${p.name.replaceAll('"', '')}"` }); }))).flat(); return got.length ? got : (await Promise.all([r.mail({}), ...want.slice(0, 2).map((q) => r.mail({ q }))])).flat().filter((x, i, a) => a.findIndex((y) => y.id === x.id) === i && is(`${x.from} ${x.address}`)); }
const fitsLetter = (x: Letter, want: string) => keywords(want).filter((w) => w.length > 2 && flat(`${x.subject} ${x.preview} ${x.from}`).includes(flat(w))).length;
/** What letters come to, one amount from each. The same amount said again, in one conversation or by the same number, is only counted once. */
function added(all: { row: Letter; id: string; at: string; from: string; text: string }[], who: string, k: ReturnType<typeof clockOf>, link: (x: Letter) => string, wary: string | null): Found {
  const by = new Map<string, { m: (typeof all)[number]; a: Amount; again: number }>(); for (const m of all) { const a = amountOf(m.text); if (!a) continue; const ref = REF.exec(`${m.row.subject}\n${m.text}`)?.[1]?.toLowerCase(), had = [...by.entries()].find(([key, x]) => x.a.minor === a.minor && x.a.currency === a.currency && (x.m.row.id === m.row.id || !!ref && key === ref)); if (had) had[1].again++; else by.set(ref && !by.has(ref) ? ref : m.id, { m, a, again: 0 }); }
  const its = [...by.values()], names = [...new Set(its.map((x) => x.a.currency))]; if (!its.length) return none(`None of the letters ${who ? `from ${called(who)} ` : ''}has an amount in it.`); const say = (n: number, of: string) => put(n, of), totals = names.map((of) => { const some = its.filter((x) => x.a.currency === of); return { of, some, n: some.reduce((n, x) => n + x.a.minor, 0) }; }), again = its.reduce((n, x) => n + x.again, 0), name = (x: (typeof its)[number]) => called(x.m.from);
  const lines = its.map((x) => `${say(x.a.minor, x.a.currency)}, ${name(x)}, ${dated(dayAt(k.zone, x.m.at), k.today)}, ${called(x.m.row.subject || 'No subject')}. ${quoted(x.a.line, 'It', 120)}`), sums = totals.map((t) => t.some.length > 1 ? `Added up, the ${t.some.length} amounts come to ${say(t.n, t.of)}: ${t.some.map((x) => say(x.a.minor, x.a.currency)).join(' + ')} = ${say(t.n, t.of)}` : `There’s one amount, ${say(t.n, t.of)}`);
  return { ...told([wary, ...sums, again ? `${count(again, 'letter')} said an amount again, and ${again === 1 ? 'it’s' : 'they’re'} counted once` : null, 'These are amounts in letters. Whether each was paid isn’t known unless it says so', ...lines], { finds: its.slice(-5).map((x) => find(x.m.id, 'mail', 'sun', x.m.row.subject || 'No subject', `${say(x.a.minor, x.a.currency)}, ${dayShort(dayAt(k.zone, x.m.at), k.today)}`, link(x.m.row))), facts: its.map((x) => `${name(x)}: ${clean(x.a.line)}`) }),
    blocks: its.slice(-3).map((x): Block => ({ id: `src-${x.m.id}`, b: 'source', who: x.m.from, glyph: 'mail', when: cap(dayShort(dayAt(k.zone, x.m.at), k.today)), href: link(x.m.row), lines: litAt(x.m.text, x.a.line) })) };
}
/** The line the amount's on, lit, with one either side. */
const litAt = (text: string, line: string): { text: string; lit?: true }[] => { const all = clean(text).split('\n').map((l) => l.trim()).filter(Boolean), put = clean(line), i = all.findIndex((l) => l === put); return i < 0 ? [{ text: put.slice(0, 240), lit: true }] : all.slice(Math.max(0, i - 1), i + 2).map((l) => ({ text: l.slice(0, 240), ...(l === put ? { lit: true as const } : {}) })); };

/* ---- money ---- */
const WHAT = ['bills', 'subscriptions', 'spending', 'balances', 'investments'] as const;
type Cash = ItemOf<'money'>;
const isCash = (i: Item): i is Cash => i.type === 'money' && !i.sealed;
/** What some come to: each currency by itself, as they can't be added. */
const totalled = (all: { minor: number; currency: string }[]): string => { const by = new Map<string, number>(); for (const x of all) by.set(x.currency, (by.get(x.currency) ?? 0) + x.minor); return listOf([...by].map(([of, n]) => put(Math.abs(n), of))); };
/** How much of it goes in a month, for something that comes round. */
const monthly = (i: Cash): number => { const r = i.data.repeat, n = Math.abs(i.data.amount); if (!r) return 0; const every = r.interval ?? 1; return Math.round(r.every === 'year' ? n / 12 / every : r.every === 'week' ? n * 52 / 12 / every : r.every === 'day' ? n * 365 / 12 / every : n / every); };
const money: Look = {
  name: 'money', about: 'Their money, added up for you: bills to pay and when, subscriptions, what’s been spent since a day and on what, balances, investments. For what a business charged in letters, use read_mail.',
  takes: [{ name: 'what', about: 'which', is: 'choice', of: WHAT }, { name: 'name', about: 'only this one, or this shop', is: 'text', may: true }, { name: 'since', about: 'for spending: from this day, or a stretch: last month. This month if left out', is: 'text', may: true }, { name: 'to', about: 'up to this day', is: 'text', may: true }], busy: () => 'Looking through your money',
  async run(a, c) {
    const r = recs(c), k = clockOf(c), what = oneIn(a, 'what', WHAT) ?? 'bills', q = wordIn(a, 'name'), m = await soon(r.money()); if (!m) return none('Their money can’t be read just now.'); const name = (i: Cash) => called(i.title || i.data.payee || 'Something'), of = (i: Cash) => coins(Math.abs(i.data.amount), i.data.currency), row = (i: Cash, detail: string) => find(i.id, 'money', 'sun', i.title || i.data.payee || 'Something', detail, hrefOf(i)), pick = (all: Item[]) => { const cash = all.filter(isCash); return q ? best(q, cash, (i) => `${i.title} ${i.data.payee ?? ''} ${i.data.category ?? ''}`) : cash; }, missing = `Nothing ${q ? `called ${called(q)} ` : ''}is written down there.`;
    if (what === 'balances') { const its = m.accounts.filter((x) => !q || fits(q, x.name) > 0); return its.length ? told([...its.map((x) => `${called(x.name)} has ${put(x.balance, x.currency)}, as it was on ${dated(dayAt(k.zone, x.asOf), k.today)}`), its.length > 1 && `Together, ${totalled(its.map((x) => ({ minor: x.balance, currency: x.currency })))}`], { finds: its.slice(0, 4).map((x, i) => find(`acc-${i}`, 'money', 'sun', x.name, put(x.balance, x.currency), '/money')) }) : none(missing); }
    if (what === 'investments') { const v = m.investments; if (!v) return none('No investments are written down.'); const its = v.holdings.filter((h) => !q || fits(q, `${h.name} ${h.symbol ?? ''}`) > 0).slice(0, 8); return told([`All of it is worth ${put(v.value, v.currency)}, ${v.change < 0 ? 'down' : 'up'} ${put(Math.abs(v.change), v.currency)} today`, ...its.map((h) => h.value === null ? null : `${called(h.name)} is worth ${put(h.value, v.currency)}`), 'InFlite doesn’t give advice on what to buy or sell'], { finds: [find('invested', 'money', 'sun', 'Investments', put(v.value, v.currency), '/money')] }); }
    if (what === 'spending') { const asks = askedPast(c.asked, c.before, k), x = settled(wordIn(a, 'since'), wordIn(a, 'to'), asks, k, dayIn), only = x && !asks && !wordIn(a, 'to') && (x.from === x.to || /\bsince\b/i.test(c.asked)), from = x?.from ?? `${k.today.slice(0, 7)}-01`, to = x && !only && x.to < k.today ? x.to : k.today, its = pick(await r.things()).filter((i) => i.data.kind === 'payment' && i.data.paid && i.data.amount < 0 && dayAt(k.zone, i.data.paid) >= from && dayAt(k.zone, i.data.paid) <= to).sort((x, y) => x.data.amount - y.data.amount), span = `${dated(from, k.today)} to ${dated(to, k.today)}`; if (!its.length) return none(`No payments ${q ? `to ${called(q)} ` : ''}are written down, ${span}.`);
      const sorts = new Map<string, Cash[]>(); for (const i of its) { const s = i.data.category ?? ''; if (s) sorts.set(s, [...sorts.get(s) ?? [], i]); } const cash = (all: Cash[]) => totalled(all.map((i) => ({ minor: i.data.amount, currency: i.data.currency })));
      return told([`Spent${q ? ` at ${called(q)}` : ''}, ${span}: ${cash(its)} in ${count(its.length, 'payment')}`, ...(x?.each ?? []).map((p) => { const then = its.filter((i) => { const d = dayAt(k.zone, i.data.paid!); return d >= p.from && d <= p.to; }); return `${cap(p.said)}: ${then.length ? cash(then) : 'nothing'}`; }), ...[...sorts].slice(0, 6).map(([s, all]) => `${cap(called(s))}: ${cash(all)}`), ...its.slice(0, 10).map((i) => `${name(i)}, ${of(i)}, ${dated(dayAt(k.zone, i.data.paid!), k.today)}`), 'Only payments InFlite knows about are counted'], { finds: its.slice(0, 5).map((i) => row(i, `${of(i)}, ${dayShort(dayAt(k.zone, i.data.paid!), k.today)}`)) }); }
    const its = (what === 'subscriptions' ? pick(m.subscriptions) : pick(m.due).filter((i) => !i.data.paid)).sort((x, y) => (x.data.due ?? '9') < (y.data.due ?? '9') ? -1 : 1); if (!its.length) return none(what === 'bills' ? q ? missing : 'No bills are waiting to be paid.' : missing); const late = its.filter((i) => i.data.due && i.data.due < k.today), sum = totalled(its.map((i) => ({ minor: i.data.amount, currency: i.data.currency }))), month = its.filter((i) => i.data.repeat);
    const line = (i: Cash) => { const due = i.data.due, n = due ? daysFrom(k.today, due) : 0; return `${name(i)}, ${of(i)}${due ? `, due ${dated(due, k.today)}, ${n < 0 ? `${count(-n, 'day')} late` : n === 0 ? 'today' : `in ${count(n, 'day')}`}` : ''}`; };
    return told([its.length > 1 ? `${count(its.length, what === 'bills' ? 'bill' : 'subscription')}, ${sum} together${late.length ? `, ${late.length} late` : ''}` : null, what === 'subscriptions' && month.length ? `That’s about ${totalled(month.map((i) => ({ minor: monthly(i), currency: i.data.currency })))} a month` : null, ...its.slice(0, 12).map(line), 'InFlite can’t pay anyone'], { finds: its.slice(0, 5).map((i) => row(i, `${of(i)}${i.data.due ? `, ${dayShort(i.data.due, k.today)}` : ''}`)) });
  },
};

/* ---- sums ---- */
/** A sum as it's written: + − × ÷, brackets and "15% of". Null when it isn't one. */
export function worked(sum: string): number | null {
  const s = sum.replace(/[£€$,\s]/g, '').replace(/[×x]/gi, '*').replace(/÷/g, '/').replace(/−|–/g, '-').replace(/%of/gi, '%*').replace(/=+\??$/, ''); let i = 0; if (!s || s.length > 200 || /[^\d.()+\-*/%]/.test(s)) return null; const fail = () => { throw new Error('sum'); };
  const one = (): number => { if (s[i] === '-') { i++; return -one(); } let n: number; if (s[i] === '(') { i++; n = plus(); if (s[i++] !== ')') fail(); } else { const m = /^\d+(?:\.\d+)?/.exec(s.slice(i)); if (!m) return fail(); i += m[0].length; n = Number(m[0]); } if (s[i] === '%') { i++; n /= 100; } return n; };
  const times = (): number => { let n = one(); while (s[i] === '*' || s[i] === '/') { const by = s[i++], x = one(); n = by === '*' ? n * x : n / x; } return n; }, plus = (): number => { let n = times(); while (s[i] === '+' || s[i] === '-') n += s[i++] === '+' ? times() : -times(); return n; };
  try { const n = plus(); return i === s.length && Number.isFinite(n) ? Math.round(n * 1e4) / 1e4 : null; } catch { return null; }
}
const work_out: Look = {
  name: 'work_out', about: 'Does a sum, or counts the days between two dates. Always use it rather than doing one yourself.',
  takes: [{ name: 'sum', about: 'such as 12.50 * 4 or 15% of 240', is: 'text', may: true }, { name: 'from', about: 'or the first day', is: 'text', may: true }, { name: 'to', about: 'and the last', is: 'text', may: true }], busy: () => 'Working it out',
  async run(a, c) {
    const k = clockOf(c), from = dayIn(wordIn(a, 'from'), k), to = dayIn(wordIn(a, 'to'), k); if (from && to || to && !wordIn(a, 'sum')) { const at = from ?? k.today, n = Math.abs(daysFrom(at, to!)), weeks = Math.floor(n / 7); return told([`From ${dated(at, k.today)} to ${dated(to!, k.today)} is ${count(n, 'day')}${weeks > 1 ? `, which is ${count(weeks, 'week')}${n % 7 ? ` and ${count(n % 7, 'day')}` : ''}` : ''}`]); }
    const sum = wordIn(a, 'sum'), n = worked(sum); if (n === null) return none('That isn’t a sum that can be worked out. Write it with numbers and + - * / only.');
    // (what goes in has to have been found, or said by them, before what comes out is theirs. A sum of the world's own numbers is only that, and the months in a year are nobody's)
    const had = c.facts ?? [], money = /[£€$]/.exec(sum)?.[0] ?? '', of = Object.entries(SIGN).find(([s]) => s === money)?.[1], said = of ? put(Math.round(n * unitsOf(of)), of) : n.toLocaleString('en-GB', { maximumFractionDigits: 2 }), year = sum.replace(/([*×x/÷])\s*(?:12|52|7|365|366|24|60|100|30|31)(?![\d.])/gi, '$1'), theirs = !untoldBy((/\d/.test(year) ? year : sum).replace(/[*/×÷+()-]/g, ' , '), knownFrom([...had, c.asked, ...c.before.map((b) => b.asked)])).length, line = `${called(sum)} = ${said}`; return { text: theirs ? line : `${line}. Some of what went in wasn’t found, so this can’t be said of their own life, only of the world`, facts: theirs ? [line, said] : [] };
  },
};

/* ---- what they've told it ---- */
/** Its part of a change, so that what's put right by hand is what's kept. */
export interface Kept { is: 'memory'; do: 'keep' | 'forget'; text: string }
const memory = () => load(() => import('../memory.ts'));
export const MEMORY = 'memory~';
export function remembering(text: string, id: string = key()): Change {
  const fact = text.replace(/\s+/g, ' ').trim().slice(0, 280); return { steps: [], keep: 'Remember it', blocks: [{ id: `${MEMORY}${id}`, b: 'wrote', title: 'To remember', text: fact }], notes: ['Only this device has it, locked with your account key. It’s in What Ask remembers.'], parts: [{ is: 'memory', do: 'keep', text: fact } satisfies Kept],
    acts: [{ say: `Remember “${fact}”`, trains: 'no', async go() { const m = await memory(), why = await m.remember(fact); if (why) throw new Error(why); return { undo: async () => { const now = await m.recall(); if (now.state === 'open') await m.forget(now.rows.filter((x) => flat(x.text) === flat(fact)).map((x) => x.id)); } }; } }] };
}
const forgetting = (texts: string[]): Change => ({ steps: [], keep: 'Forget it', blocks: [{ id: `forget~${key()}`, b: 'list', title: 'To forget', items: texts }], parts: texts.map((text) => ({ is: 'memory', do: 'forget', text } satisfies Kept)), acts: [{ say: `Forget ${listOf(texts.map((t) => `“${t}”`))}`, trains: 'no', async go() { const m = await memory(), now = await m.recall(); if (now.state !== 'open') throw new Error(now.why ?? 'What Ask remembers is locked on this device. Open it first.'); await m.forget(now.rows.filter((x) => texts.includes(x.text)).map((x) => x.id)); return { undo: async () => { for (const t of texts) await m.remember(t); } }; } }] });
const remember: Look = {
  name: 'remember', about: 'Puts forward something lasting to remember about them, only when they ask you to: “remember I’m vegetarian”. For something to do on a day, add it instead.', takes: [{ name: 'fact', about: 'what to remember, as they’d say it: I’m vegetarian', is: 'text' }], busy: () => 'Noting that down',
  async run(a, c) { const fact = wordIn(a, 'fact'); if (!fact) return none('There’s nothing there to remember.'); if (c.known.some((x) => flat(x) === flat(fact))) return none(`They’ve told you that already: ${clean(fact)}`); if (untoldBy(fact, knownFrom([c.asked, ...c.before.map((b) => b.asked)], { clock: clockOf(c) })).length) return none('That has something in it they haven’t said. Only what they’ve said themselves can be remembered.'); return { text: `Ready to be remembered, once they say yes: ${clean(fact)}`, facts: [fact], change: remembering(fact) }; },
};
const forget: Look = {
  name: 'forget', about: 'Puts forward forgetting something they once told you to remember. Only when they ask.', takes: [{ name: 'about', about: 'a word or two of it', is: 'text' }], busy: () => 'Looking through what you’ve told me',
  async run(a, c) { const q = wordIn(a, 'about'), hit = c.known.filter((x) => fits(q, x) > 0).slice(0, 5); return hit.length ? { text: `Ready to be forgotten, once they say yes:\n${hit.map((x) => clean(x)).join('\n')}`, facts: [...hit], change: forgetting(hit) } : none(`Nothing about “${called(q)}” is remembered.`); },
};
export const OWN: readonly Look[] = [read_mail, money, work_out, remember, forget];
