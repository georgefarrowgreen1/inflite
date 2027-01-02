// Where it goes, for the app to draw: what's left until payday and what's been taken off it, what it went on in its six colours, a cost to try, the year, and what's ahead; and one colour by itself, a day at a time. Every figure is the
// sums' own (@inflite/purse), and every word the web's (../screens/money/said.ts). Where InFlite isn't sure of one it isn't here. Pure.
import { triedSaid, type TriedSaid, alsoSaid, aheadSaid, asAt, besideSaid, bySaid, dayNear, dueSaid, endOf, headSaid, inBefore, monthKept, nth, offerSaid, paydaySaid, putting, ruleSaid, sortSaid, upSaid, yearSaid } from '../screens/money/said.ts';
import { tried, type Pay, type Purse, type Sort } from '@inflite/purse';
import { addDays, cap, dateName, dayShort, money } from '../parts/words.ts';
import { under } from '../screens/money/sums.ts';
import { list, quietly } from './bits.ts';
import { UP, goneRow, sortHref, type Around } from './money-inner.ts';
import type { Page } from './page-bits.ts';
import type { Act, Part, Row } from './paper.ts';
import type { Deep, DeepStop } from './parts-deep.ts';
import type { PurseWent } from './parts-purse.ts';
import { OFFER, shares, stripOf } from './purse-paper.ts';

/** So many of a long list before the rest's asked for, and then that many more each time. */
export const FEW = 6, MANY = 60;
const go = (id: string, label: string): Act => ({ id, label, kind: 'go' }), nothing = (title: string, text: string, acts: Act[]): Part => ({ id: 'none', k: 'deepSay', title, text, ...(acts.length ? { acts } : {}) }), three = (n: number) => Math.round(n * 1000) / 1000;
/** What it went on, in the colours Library has for them. Null: fewer than two, which says nothing. */
export function wentPart(p: Purse): PurseWent | null {
  const strip = stripOf(p.sorts), part = strip && shares(strip.map((s) => s.out)); return strip && part && { title: `What it went on, ${p.span.name}`, items: strip.map((s, i) => ({ id: s.id, label: s.label, value: money(s.out, p.currency), part: part[i]!, ...(s.ink === null ? {} : { ink: s.ink }), href: s.id === 'other' ? '/money/spent' : sortHref(s.id) })) };
}
const payRow = (x: Pay, currency: string, today: string): Row => goneRow({ id: x.id, title: x.title || 'A payment', detail: under(cap(dayShort(x.on, today)), x.amount > 0 && 'Money back', x.twice && 'Written down too'), amount: money(x.amount, currency, { sign: x.amount > 0 }) });

export interface SpentIn extends Around { /** undefined: it's being added up. Null: not all of it is here yet */ purse: Purse | null | undefined; today: string; online: boolean; /** bills, subscriptions and accounts, by what they're called */ named: readonly { id: string; title: string }[];
  /** a cost they've typed: the words of it, and what it came to (null: it isn't an amount yet) */ cost: { typed: string; amount: number | null }; /** how many of what isn't sorted are shown */ shown: number; /** what the payment the offer's about came to, and whether it can't be changed here */ offered?: { amount?: number; fixed: boolean } }
const page = (o: Around, parts: Part[]): Page => ({ title: 'Where it goes', look: 'plain', up: { href: '/money/payments', label: 'In and out' }, parts: [...o.notes, ...parts] });
/** It's added up on this phone, from every payment there is. */
export const adding = (o: Around, title = 'Where it goes'): Page => ({ ...page(o, [{ id: 'adding', k: 'say', text: 'Adding it up', quiet: true }]), title, waiting: true });
export function spentPaper(o: SpentIn): Page {
  const { purse: p, today, guest } = o, reads = o.online && !guest; if (p === undefined) return adding(o); if (!p) return page(o, [nothing('Not all of it is here yet', 'This is added up on this phone, from every payment. It’s here once they all are.', [{ id: 'see', label: 'See what’s gone in and out', href: '/money/payments' }])]);
  if (!p.sorts && !p.loose.length && !p.in && !p.out) return page(o, [nothing('Nothing’s gone in or out', guest ? 'Payments you write down are added up here: what’s left, and what it went on.' : 'A statement from your bank fills this in: what’s left, and what it went on.', guest ? [] : [go('statement', 'Read a statement')])]);
  const of = (n: number) => money(n, p.currency), x = headSaid(p, today), past = !!asAt(p), t = o.cost.amount && o.cost.amount > 0 && p.rate ? tried(p, o.cost.amount) : null, words: TriedSaid | null = t && triedSaid(p, t, today), went = wentPart(p);
  // (what's put by this time; or what was before, for one that goes now)
  const put = !past && p.aside > 0 ? { title: p.by?.each === p.aside ? `Put by for ${p.by.title}` : 'Put by for bills to come', detail: 'From this payday' } : !past && p.aside < 0 && endOf(p) !== (p.have?.amount ?? Infinity) - p.due.reduce((n, d) => n + d.amount, 0) ? { title: 'Already put by', detail: 'From the paydays before, so it’s added back' } : null;
  const off: Row[] = [...(!past && p.payday && p.span.is === 'pay' ? p.due.map((d, i): Row => ({ id: `off:${i}:${d.id}`, title: d.title, detail: dueSaid(d, today), end: of(d.amount), ...(d.is === 'regular' ? {} : { press: `open:${d.id}` }) })) : []), ...(put ? [{ id: 'aside', title: put.title, detail: put.detail, end: money(Math.abs(p.aside), p.currency, { sign: p.aside < 0 }) }] : [])];
  const f = p.offer, asked = f && !(f.is === 'statement' && !reads) && !(f.is === 'moved' && o.offered?.fixed) ? offerSaid(p, f, today, o.offered?.amount) : null, [yes, no] = f ? OFFER[f.is] : ['', undefined], gold = !words;
  const offer: Part[] = f && asked ? [{ id: 'offer', k: 'deepSay', title: asked.text, ...(asked.then ? { text: asked.then } : {}), small: true, acts: [{ ...go(yes, asked.yes), ...(gold ? {} : { kind: 'plain' as const }) }, ...(no && asked.no ? [{ id: no, label: asked.no }] : [])] }] : [];
  const ups = Object.entries(p.up).flatMap(([id, u]) => { const i = o.named.find((n) => n.id === id); return i && !p.ahead.some((a) => a.id === id) ? [{ id: `up:${id}`, title: i.title, detail: upSaid(u, p.currency), end: of(u.now), press: `open:${id}` }] : []; }), by = p.by && (putting(p.by) || f?.is !== 'by') ? p.by : null;
  const ahead: Row[] = [...p.ahead.slice(0, 5).map((a) => ({ id: `ahead:${a.id}`, title: a.title, detail: under(aheadSaid(a, today), p.up[a.id] && upSaid(p.up[a.id]!, p.currency)), end: of(a.amount), press: `open:${a.id}` })), ...ups, ...(by ? [{ id: 'by', title: bySaid(by, p.currency), acts: [putting(by) ? { id: 'by:stop', label: 'Stop' } : { id: 'by:do', label: 'Do that' }] }] : [])], y = p.year, kept = y && yearSaid(p, y);
  return page(o, [{ id: 'top', k: 'purseTop', value: x.value, text: x.says }, ...quietly('also', alsoSaid(p, today)),
    ...list('seen', p.behind > 3 && (f?.is !== 'statement' || !reads) ? [{ id: 'seen', title: `Up to date to ${dateName(p.seen, today)}`, detail: 'A newer statement shows what’s left a day', ...(reads ? { press: 'statement' } : {}) }] : []), ...(went ? [{ id: 'went', k: 'purseWent', ...went } satisfies Part] : []),
    ...list('sorts', (p.sorts ?? []).map((s) => ({ id: `sort:${s.id}`, title: s.id === 'other' ? 'Everything else' : s.label, ...(besideSaid(p, s) ? { detail: cap(besideSaid(p, s)) } : {}), end: of(s.out), href: s.id === 'other' ? '/money/spent/other' : sortHref(s.id) })), went ? {} : { title: `What it went on, ${p.span.name}` }), ...offer,
    ...list('off', off, { title: `Still to go before ${dayNear(p.payday?.next ?? p.span.to, today)}` }),
    ...list('loose', p.loose.slice(0, o.shown).map((l) => payRow(l, p.currency, today)), { title: 'Not sorted yet', ...(p.loose.length > o.shown ? { end: { id: 'more', label: o.shown === FEW ? `All ${p.loose.length}` : 'Show more' } } : {}) }), ...quietly('loose:why', !p.sorts && p.loose.length > 0 && 'Sort a few payments to see where it goes.'),
    ...(p.rate ? [{ id: 'cost', k: 'input', label: 'If you spent', kind: 'text', keys: 'decimal', value: o.cost.typed, holds: '£120', ...(o.cost.typed.trim() && o.cost.amount === null ? { error: 'Write it as a number, like 42.10.' } : {}) } satisfies Part] : []),
    ...(words ? [{ id: 'tried', k: 'deepSay', title: `${words.value} ${words.says}`, text: [words.title, words.then, words.note].filter(Boolean).join(' '), small: true, acts: [...(words.remind ? [go('cost:remind', 'Remind me then')] : []), { id: 'cost:no', label: 'Never mind' }] } satisfies Part] : []),
    ...(y && kept ? [{ id: 'year', k: 'deepSay', title: `${kept.value} ${kept.says}`, small: true } satisfies Part, ...list('months', [...y.months].reverse().map((m) => ({ id: `month:${m.id}`, title: m.name, detail: monthKept(p, y, m) })), { title: 'The year', fold: 'What was left of each month' })] : []), ...list('ahead', ahead, { title: 'Coming up' }),
    ...list('payday', f?.is === 'payday' ? [] : [{ id: 'payday', title: p.payday ? 'Payday' : 'When are you paid?', detail: p.payday ? `${paydaySaid(p.payday, today)}. ${cap(ruleSaid(p.payday))}` : 'So that InFlite can say what’s left a day', glyph: 'calendar', press: 'payday' }])]);
}

/* ---- one colour ---- */
/** What had gone on it by the end of each day, over the same of the time before. */
function runOf(p: Purse, s: Sort, today: string): Deep | null {
  const was = s.was?.days, on = s.days.length - 1, n = Math.max(s.days.length, was?.length ?? 0), of = (v: number) => money(v, p.currency), top = Math.max(0, ...s.days, ...(was ?? [])); if (on < 1 || !top) return null;
  const high = (v: number | undefined) => v === undefined ? null : three(Math.max(0, v) / top), name = s.id === 'other' ? 'everything else' : s.label, then = s.was ? inBefore(s.was.name) : '';
  const stops = Array.from({ length: n }, (_, i): DeepStop => { const day = addDays(p.span.from, i), a = s.days[i], b = was?.[i], is = i <= on || day <= p.span.to ? cap(dateName(day, today)) : `Day ${i + 1}`; return { id: `d${i}`, at: three(i / (n - 1)), values: was ? [high(a), high(b)] : [high(a)], top: is, figs: [a === undefined ? '' : of(a), ...(was ? [b === undefined ? '' : of(b)] : [])], title: a === undefined ? `${of(b ?? 0)} by then ${then}` : `${of(a)} by ${i <= on ? dateName(day, today) : is}`, ...(a !== undefined && b !== undefined ? { text: `${of(b)} by then ${then}.` } : {}), said: [`${is}.`, a !== undefined && of(a), b !== undefined && `${of(b)} by then ${then}`].filter(Boolean).join(' ') }; });
  const at = [0, .5, 1].map((k) => Math.round(k * (n - 1))), last = stops[on]!; return { mark: 'curve', name: `What had gone on ${name}, day by day`, inks: was ? [.6, null] : [.6], stops, rest: last.id, axis: [...new Set(at)].map((i) => ({ at: three(i / (n - 1)), label: nth(addDays(p.span.from, i)).slice(4) })), figs: [{ id: 'now', label: cap(p.span.name), ink: .6 }, ...(s.was ? [{ id: 'was', label: cap(s.was.name) }] : [])], title: last.title!, ...(last.text ? { text: last.text } : {}), tall: 240, scale: { low: 0, high: Math.max(.01, top / 100), unit: p.currency } };
}
export function sortPaper(o: Around & { purse: Purse; id: string; today: string; shown: number }): Page {
  const { purse: p, id, today, shown } = o, s = p.sorts?.find((x) => x.id === id) ?? null, up = { href: '/money/spent', label: 'Where it goes' }; if (!s) return { title: 'Where it goes', look: 'plain', up, parts: [...o.notes, nothing('Nothing on this', `Nothing’s gone on it in ${p.span.name}.`, [{ id: 'see', label: 'See where it goes', href: '/money/spent' }])] };
  const x = sortSaid(p, s, today), run = runOf(p, s, today); return { title: s.id === 'other' ? 'Everything else' : s.label, look: 'plain', up, parts: [...o.notes, { id: 'top', k: 'purseTop', value: x.value, text: x.says }, ...(run ? [{ id: 'run', k: 'deep', ...run } satisfies Part] : []),
    ...list('pays', s.pays.slice(0, shown).map((y) => payRow(y, p.currency, today)), { title: s.pays.length === 1 ? 'The one payment' : `All ${s.pays.length}`, ...(s.pays.length > shown ? { end: { id: 'more', label: 'Show more' } } : {}) }),
    ...quietly('by', s.pays.some((y) => y.by === 'name') ? 'Some are sorted from their names. Press one to change it.' : s.id === 'other' && 'Press one to say what it was for.'), ...quietly('cash', s.id === 'cash' && 'What you’ve written down as spent counts too.')] };
}
