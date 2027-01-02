// This tax year's ISA, for the app to draw from 14 on (../screens/money/isa.tsx): what's gone in, a step for each day something was, up to the allowance. It's what they've written down, in the web page's own sums (../screens/money/earn.ts):
// nothing's asked of a provider, and nothing says what they may do. Pure.
import { cap, count, dateName, dayShort, daysFrom, monthName } from '../parts/words.ts';
import { ISA, isaKind, isaLeft, pounds, type IsaYear } from '../screens/money/earn.ts';
import { under, type Cash } from '../screens/money/sums.ts';
import { list, quietly } from './bits.ts';
import { INK, dayFoot, shareOf, tell } from './deep-bits.ts';
import { INVESTED, inPounds, veiled } from './held-bits.ts';
import type { Page } from './page-bits.ts';
import type { Part, Row } from './paper.ts';
import type { Deep, DeepStop } from './parts-deep.ts';

export interface Isa { hidden: boolean; /** this tax year, then those before it */ years: [IsaYear, ...IsaYear[]]; allowance: number | null; /** in London */ today: string; /** where one's from, if that's anywhere else */ from: (i: Cash) => string | undefined; notes: Part[] }
/** The year so far: as much as had gone in by each day. */
function steps(y: IsaYear, allowance: number | null, today: string, lead: Deep['lead'], title: string, text: string | undefined): Deep {
  const long = daysFrom(y.from, y.to), at = (d: string) => Math.round(Math.min(1, Math.max(0, daysFrom(y.from, d) / long)) * 1e4) / 1e4, by = new Map<string, number>(); for (const i of y.all) by.set(i.allDay!, (by.get(i.allDay!) ?? 0) + Math.max(0, i.data.amount));
  const days = [...new Set([y.from, ...by.keys(), today])].sort(), most = Math.max(allowance ?? 0, y.paid, 1) * 1.06; let all = 0;
  const stops = days.map((d): DeepStop => { const put = by.get(d) ?? 0; all += put; return { id: d, at: at(d), values: [shareOf(all, most)], top: pounds(all), foot: dayFoot(d), figs: [], title: d === today && !put ? 'So far' : put ? `${pounds(put)} paid in` : 'The tax year began', text: cap(dayShort(d, today)), said: `${dateName(d, today)}. ${put ? `${pounds(put)} paid in, ` : ''}${pounds(all)} so far` }; }), rest = stops.find((s) => s.id === today)!; delete rest.title; delete rest.text;
  // (months of the tax year, a few of them)
  const months = [6, 9, 12, 3].map((m) => `${m < 4 ? y.start + 1 : y.start}-${String(m).padStart(2, '0')}-01`);
  return { mark: 'steps', name: `Paid into your ISA, ${y.name}`, inks: [INK.easy], stops, rest: rest.id, axis: months.map((d) => ({ at: at(d), label: monthName(d).slice(0, 3) })), ...(lead ? { lead } : {}), figs: [], tall: 240, title, ...(text ? { text } : {}), ...(allowance ? { band: { low: shareOf(allowance, most), high: shareOf(allowance, most), label: pounds(allowance) } } : {}), scale: inPounds(0, most) };
}
export function isaPaper(o: Isa): Page {
  const [year, ...before] = o.years, left = isaLeft(year.paid, o.allowance, year.to, o.today), page = { title: 'ISA', look: 'plain' as const, up: INVESTED }, add: Part = { id: 'add', k: 'acts', acts: [{ id: 'add', label: 'Add a payment in', glyph: 'plus', kind: 'go' }] };
  const row = (i: Cash): Row => { const detail = under(i.source === 'gen1-markets' ? null : cap(dayShort(i.allDay!, o.today)), o.from(i)); return { id: `isa:${i.id}`, title: isaKind(i), ...(detail ? { detail } : {}), end: pounds(i.data.amount), press: `isa:${i.id}` }; }, sorts = ([['cash', ISA.cash, year.cash, INK.easy], ['shares', ISA.shares, year.shares, INK.middle], ['unsaid', 'Not said which', year.unsaid, undefined]] as const).filter(([, , n]) => n > 0), of = o.allowance ?? year.paid;
  return veiled({ ...page, parts: [...o.notes, ...(!year.all.length ? [tell('none', `Nothing paid in yet, ${year.name}`, { text: 'Say what you’ve paid in this tax year, to any ISA.' })] : [
    { id: 'isa', k: 'deep', ...steps(year, o.allowance, o.today, { value: left.figure, text: left.of }, left.more ? left.more.replace(/\.$/, '') : o.allowance ? `${pounds(year.paid)} of ${pounds(o.allowance)} paid in` : `${pounds(year.paid)} paid in, ${year.name}`, `${count(year.all.length, 'payment')} in ${year.name}`) } satisfies Part,
    ...(sorts.length ? [{ id: 'sorts', k: 'deepSplit' as const, title: `Paid in, ${year.name}`, end: pounds(year.paid), items: sorts.map(([id, label, n, ink]) => ({ id, part: Math.floor(n / Math.max(of, year.paid, 1) * 1e4) / 1e4, ...(ink === undefined ? {} : { ink }), value: pounds(n), label })) }] : []),
    ...list('paid', year.all.map(row), { title: 'What you’ve paid in' })]), ...before.map((y): Part => ({ id: `year:${y.start}`, k: 'list', fold: `${y.name}: ${pounds(y.paid)} paid in`, rows: y.all.map(row) })),
    ...quietly('but', (year.all.length > 0 || before.length > 0) && 'This is what you’ve written down, for all your ISAs together. Check with your provider if you’ve taken money out and put it back.'), add] }, o.hidden);
}
