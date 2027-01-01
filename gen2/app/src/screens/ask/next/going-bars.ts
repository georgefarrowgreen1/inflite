// What's been trained, as bars, and the words under them that say what they are. The iPhone's page has the words of a picture for VoiceOver alone, so the
// same words are on the page too (`quiet`). What's done is solid, what was missed is a dotted outline (the app's own way of drawing one), and what isn't over is pale.
import type { Session } from '@inflite/contract';
import type { MindPicture } from '../../../native/parts-mind.ts';
import { addDays, count, dateName, lengthName, listOf, monthName, weekday } from '../../../parts/words.ts';
import { was } from '../mind/coach-back.ts';
import { round2 } from '../mind/coach-reads.ts';
import type { Facts } from './going-facts.ts';

type Bars = Extract<MindPicture, { p: 'bars' }>; const WEEK = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'], short = (day: string) => `${Number(day.slice(8))} ${monthName(day).slice(0, 3)}`, SMALL = .05, /** how wide its bars are in all on an iPhone, at most how wide one is with its gap, and how much a date needs */ WIDE = 345, BAR = 34, DATE = 42;
const tall = (minutes: number, top: number) => round2(minutes ? Math.min(1, Math.max(.1, minutes / top)) : SMALL);

/** The weeks (or the days, or the months) of a stretch. Null where there's nothing to compare. */
export function barsOf(f: Pick<Facts, 'spans' | 'each' | 'sport' | 'today'>): Bars | null {
  const { spans, each } = f, top = Math.max(...spans.map((s) => s.minutes), 0); if (!top || spans.length < 2) return null; const what = { ride: 'riding', run: 'running', swim: 'swimming', all: 'training' }[f.sport ?? 'all'], now = spans.find((s) => s.so), bar = Math.min(BAR, WIDE / spans.length), fits = (need: number) => Math.ceil(need / bar);
  // (the iPhone's bars are close together and a label isn't cut to its bar, so there's only room for some of the dates: from the first, and none that runs into the last one's)
  const label = (s: Facts['spans'][number], i: number): string | undefined => { if (s.so) return each === 'day' ? 'Today' : 'Now'; if (each === 'day' && spans.length <= 7) return WEEK[weekday(s.from) - 1]!; const need = each === 'month' ? 30 : DATE; return i % fits(need) || (now && spans.length - 1 - i < fits(each === 'day' ? need : need - 9)) ? undefined : each === 'month' ? monthName(s.from).slice(0, 3) : short(s.from); };
  const says = `Each bar is a ${each}’s ${what}. The tallest is ${lengthName(top)}${now?.minutes ? `, and the pale one is ${each === 'day' ? 'today' : `this ${each}`}, with ${lengthName(now.minutes)} so far` : now ? `, and nothing’s been done ${each === 'day' ? 'today' : `this ${each}`} yet` : ''}.`;
  return { p: 'bars', items: spans.map((s, i) => { const l = label(s, i); return { part: tall(s.minutes, top), ink: s.so || !s.minutes ? 'rest' : 'build', ...(l ? { label: l } : {}) }; }), says };
}

/** What they were away, ill, hurt or busy for, as Fitness has it. Null: that couldn't be read, so nobody can say that anything was missed. */
export type Breaks = readonly { kind: string; from: string; to?: string | undefined }[] | null;
/** One week from its Monday, by what was really done where it's done, and by the plan where it's still to come. `done`: how long was trained on each day there was anything. What wasn't done while they were ill or away isn't missed: it's said, and it has no bar. */
export function weekOf(from: string, today: string, sessions: readonly Session[], done: ReadonlyMap<string, number>, breaks: Breaks = []): Bars | null {
  const why = new Set<string>(); let off = 0;
  const days = Array.from({ length: 7 }, (_, i) => addDays(from, i)).map((d) => {
    const its = sessions.filter((s) => s.day === d && s.workout.kind !== 'Event'), did = done.get(d) ?? 0, plan = its.reduce((n, s) => n + s.is.minutes, 0), gone = !did && its.length > 0 && its.every((s) => was(s, today) === 'missed'), at = gone ? breaks?.find((b) => b.from <= d && (b.to ?? today) >= d) : undefined, by = did || its.filter((s) => was(s, today) === 'done').reduce((n, s) => n + s.is.minutes, 0);
    if (at) { off += its.length; why.add(at.kind); return { d, minutes: 0, is: 'none' as const }; } return { d, minutes: by || plan, is: by ? 'done' as const : gone ? 'missed' as const : its.length ? d === today ? 'today' as const : 'ahead' as const : 'none' as const };
  }), top = Math.max(...days.map((d) => d.minutes)); if (!top && !off) return null;
  const has = (is: string) => days.filter((d) => d.is === is).length, all = days.filter((d) => d.is === 'done').reduce((n, d) => n + d.minutes, 0);
  const kinds = [has('done') ? 'green is done' : '', has('today') ? 'blue is for today' : '', has('ahead') ? 'pale is still to come' : '', has('missed') ? breaks ? 'a dotted one was missed' : 'a dotted one wasn’t done' : ''].filter(Boolean);
  const first = has('done') ? `${lengthName(all)} done on ${count(has('done'), 'day')}` : today < from ? `${count(has('ahead'), 'day')} planned` : addDays(from, 6) < today ? 'nothing done' : 'nothing done yet', were = off ? ` ${count(off, 'session')} ${off === 1 ? 'was' : 'were'} planned while you were ${listOf([...why], 'or')}.` : '';
  return { p: 'bars', items: days.map(({ d, minutes, is }) => ({ part: tall(minutes, top), ink: is === 'done' ? 'build' : is === 'today' ? 'base' : 'rest', label: d === today ? 'Today' : WEEK[weekday(d) - 1]!, ...(is === 'missed' ? { missed: true as const } : {}) })), says: `${from <= today && addDays(from, 6) >= today ? 'This week' : `The week of ${dateName(from, today)}`}: ${first}.${were}${kinds.length ? ` Each bar is a day: ${listOf(kinds)}.` : ''}` };
}
