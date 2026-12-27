// What was written here about investments that the older InFlite can't hold, for someone who has gone back to it: in words, and as
// rows for a spreadsheet. It's drawn by ../settings/moved-aside.tsx. Nothing here reads anything.
import type { AnswerOf } from '@inflite/contract';
import { cap, dateName, listOf } from '../../parts/words.ts';
import { many, tradeSaid } from './trades.ts';

export type Aside = AnswerOf<'moves.aside'>['items'][number];
const FIELDS = { interest: 'its interest', held: 'what it’s held in', since: 'when you bought it', alerts: 'its price alerts' } as const, KINDS = [['added', ''], ['changed', ', changed here'], ['removed', ', taken off here']] as const;
const byDay = (x: Aside, kind: typeof KINDS[number][0]) => x[kind].toSorted((a, b) => a.on < b.on ? -1 : a.on > b.on ? 1 : 0);
/** (What it's sold in isn't always known: a number that may be dollars is never called pounds.) One line each: "Bought 10 at £9.14 on 3 December". */
export const linesOf = (x: Aside, today: string): string[] => [...KINDS.flatMap(([kind, after]) => byDay(x, kind).map((t) => `${tradeSaid(t, x.quoted ?? '')} on ${dateName(t.on, today)}${after}`)), ...x.fields.length ? [cap(`${listOf(x.fields.map((f) => FIELDS[f]))}, as you have ${x.fields.length > 1 || x.fields[0] === 'alerts' ? 'them' : 'it'} here`)] : []];
export const sheetOf = (all: readonly Aside[]): (string | number | null)[][] => [['Date', 'Investment', 'What', 'How many', 'Price each', 'Sold in', 'Since the move'], ...all.flatMap((x) => [...KINDS.flatMap(([kind]) => byDay(x, kind).map((t) => {
  const n = t.units ?? 0, split = t.times !== undefined; return [t.on, x.title, split ? `Split, each one becoming ${many(t.times!)}` : n < 0 ? 'Sold' : 'Bought', split ? null : Math.abs(n), t.price ?? null, x.quoted ?? null, kind === 'added' ? 'Written here' : kind === 'changed' ? 'Changed here' : 'Taken off here'];
})), ...x.fields.length ? [[null, x.title, cap(listOf(x.fields.map((f) => FIELDS[f]))), null, null, x.quoted ?? null, 'Changed here']] : []])];
