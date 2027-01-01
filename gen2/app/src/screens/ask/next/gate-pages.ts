// The pages that the gate gives in place of something: a rest or an easy one, one that has to wait, the easy one itself, and the question. Every word of them is set (./how-words.ts), and every figure's from InFlite's own sums. Pure.
import type { Session, Workout } from '@inflite/contract';
import type { Block, MindPicture } from '../../../native/parts-mind.ts';
import { drawnOf, type Used } from '../../../parts/fit/workout.ts';
import { lengthName } from '../../../parts/words.ts';
import { hurtOf, illOf } from '../../fitness/season-words.ts';
import { partOf } from '../mind/coach-care.ts';
import { figures, named, quiet, round2 } from '../mind/coach-reads.ts';
import type { Reply } from '../mind/types.ts';
import { NOT_BEST } from '../mind/well.ts';
import { allIn, easyOne, sizeOf, stops } from './gate-sums.ts';
import { CANT_LOOK, EASY, FINE, NOT_CHANGED, NOTHING, THE_EASY, YES, askHow, easyTitle, easyWhy, howSaid, restSaid, told_, until_, waitTitle } from './how-words.ts';
import type { HowOn, HowYouAre, Weighed } from './how-types.ts';

/** When it should be looked at, as Fitness says it for the same thing (../../fitness/season-words.ts). */
export function careSaid(is: HowYouAre | null, today: string): string | undefined {
  if (is?.is === 'ill') return illOf(is.part === 'cold' && !is.worse ? 'cold' : 'chest', today, today).care; if (is?.is !== 'hurt') return undefined;
  return hurtOf(is.part ? partOf(is.part).part : 'other', !is.worse ? 'some' : is.sports?.length ? 'moves' : 'stops', today, { run: true, swim: true }).care;
}
export const careBlocks = (is: HowYouAre | null, today: string, small = true): Block[] => { const text = careSaid(is, today); return text ? [{ id: 'care-after', b: 'words', text, ...(small ? { quiet: true as const } : {}) }] : []; };
/** The line, where it's known for certain, and by more than the lists. */
export const lineOf = (is: HowYouAre | null, today: string): Pick<HowOn, 'line'> => { const x = howSaid(told_(is), today); return x ? { line: x } : {}; };

/** An easy one as it's drawn: low, and all of a kind. */
export function easyDrawn(at: string, w: Workout, n: Used): { blocks: Block[]; picture: MindPicture } {
  const all = drawnOf(w, n), long = all.reduce((t, s) => t + s.minutes, 0) || 1, is = sizeOf(w, n), minutes = lengthName(is?.minutes ?? long), one = (s: (typeof all)[number]) => round2(Math.max(.05, (s.from + s.to) / 2));
  return { blocks: [{ id: `${at}-blocks`, b: 'blocks', items: all.map((s) => ({ wide: round2(s.minutes / long), high: one(s), zone: s.level })), says: `Its parts, from the first few minutes to the last, ${minutes} in all, and all of it easy.` }, figures(`${at}-figures`, [{ value: minutes, label: 'long' }, ...(is ? [{ value: String(is.load), label: 'load' }] : [])])], picture: { p: 'bars', items: all.map((s) => ({ part: one(s), ink: s.level })), says: `${w.name}, ${minutes}: an easy one.` } };
}
const five = (n: number) => Math.round(n / 5) * 5;
/** The same with what it's like, for the page that only offers it. */
export function easyShown(w: Workout, n: Used): Block[] { const minutes = sizeOf(w, n)?.minutes ?? 60, long = minutes === 60 ? 'One hour' : `${minutes} minutes`; return [{ id: 'easy-long', b: 'words', text: `${long}, so easy you could chat all the way`, large: true }, easyDrawn('easy', w, n).blocks[0]!, ...(w.sport === 'ride' && n.ftp ? [{ id: 'easy-watts', b: 'words' as const, text: `About ${five(.55 * n.ftp)} watts, on the flat` }] : [])]; }
/** Rest, or go gently: a session that's in their plan, and the two equal ways. `day`: the day it's for now, which is another where they'd asked to move it. */
export function restPage(o: { how: Weighed; session: Pick<Session, 'id' | 'day' | 'sport' | 'workout' | 'is'>; numbers: Used; today: string; day?: string; wants?: string }): { reply: Reply; how: HowOn; day: string } {
  const { session: s, today } = o, { is } = o.how, day = o.day ?? s.day, easy = stops(o.how, s.sport) ? null : easyOne(s.sport, s.is.minutes), minutes = easy ? sizeOf(easy, o.numbers)?.minutes ?? 60 : s.is.minutes, name = named(s.workout.name), mine = told_(is), says = is && is.is !== 'expecting' ? `“${name}” can wait ${until_(mine)}.` : 'Easy is plenty for now.';
  return { day, reply: { title: easy ? 'Rest, or go gently' : 'Rest for now', says, blocks: easy ? [...easyShown(easy, o.numbers), ...careBlocks(is, today)] : careBlocks(is, today, false), next: [restSaid({ day }, today), ...(easy ? [EASY] : mayBeFine(o.how) ? [FINE] : [])] }, how: { ...lineOf(is, today), rest: { session: s.id, day, sport: s.sport, minutes, name }, ...(o.wants ? { wants: o.wants } : {}) } };
}
/** Whether they can say there and then that they're fine: not where something that stops everything is known for certain, and not of a baby on the way. What only the lists made of their words may always be wrong. */
const mayBeFine = (w: Weighed): boolean => { const all = allIn(w).filter((x) => x.is !== 'expecting' && x.by !== 'fitness'); return all.length ? all.every((x) => !x.worse || !told_(x)) : !w.is; };
/** One that there's no easy one of, or that nothing's to be done of at all: it waits. */
export function waitPage(o: { how: Weighed; today: string; wants?: string; blind?: boolean }): { reply: Reply; how: HowOn } {
  const { is } = o.how; return { reply: { title: waitTitle(is?.is === 'expecting' ? is.hush || is.asks ? null : is : told_(is)), says: o.blind ? CANT_LOOK : NOTHING, blocks: careBlocks(is, o.today), next: o.wants && mayBeFine(o.how) ? [FINE] : [] }, how: { ...lineOf(is, o.today), ...(o.wants ? { wants: o.wants } : {}) } };
}
/** The question by itself. Its answer is asked for by its two buttons, or in their own words. */
export function asksPage(w: Weighed, wants: string, today: string, easy?: Block[], o: { says?: string; still?: true } = {}): { reply: Reply; how: HowOn } | null {
  if (!w.is || w.is.is === 'well') return null; const was = o.still || w.is.since < today || !!w.is.still; return { reply: { title: askHow(w.is, was), says: o.says ?? (easy?.length ? THE_EASY : NOT_CHANGED), blocks: easy ?? [], next: [YES, FINE] }, how: { asks: { is: { ...w.is, /* (what they said stays where it's locked) */ quote: '' }, wants } } };
}
export const BEST: readonly string[] = Object.values(NOT_BEST);
/** What a session made easy says of why (../mind/coach-session.ts). */
export const isWhy = (b: Block): boolean => b.b === 'words' && BEST.some((x) => b.text.startsWith(x));
/** One they asked for, as an easy one: it's called by what it is, and it says why once. */
export function easyPage(o: { how: Weighed; minutes: number; day?: string; today: string; blocks: readonly Block[]; keep: string; more?: readonly Block[] }): Reply {
  return { title: easyTitle(o.minutes, o.day, o.today), says: easyWhy(told_(o.how.is)), blocks: [...o.blocks.filter((b) => !isWhy(b)), ...(o.more ?? []), ...careBlocks(o.how.is, o.today).filter((b) => !(o.more ?? []).some((x) => x.id === b.id))], keep: o.keep, next: [] };
}
export const noteOf = (i: number, text: string): Block => quiet(`gate-note${i}`, text);
