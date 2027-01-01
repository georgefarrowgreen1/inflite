// What's in a letter, read with care: the days it speaks of, and which of its lines an answer's from. Both are only InFlite's reading of somebody else's words, so where it isn't
// plain what they meant, nothing's said of it: a wrong day said with confidence is worse than none.
import type { Block } from '../../../native/parts-mind.ts';
import { dayAt } from '../../../parts/words.ts';
import { flat } from '../records.ts';
import { keywords } from '../read.ts';
import { readWhen, type Clock } from '../when.ts';
import { dated } from './change.ts';
import { told as clean } from './check.ts';
import { figuresIn, type Fig } from './figures.ts';
import { sentences } from './others.ts';

/* ---- the days it speaks of ---- */
const DAY = '(?:mon|tues|wednes|thurs|fri|satur|sun)day', MONTH = '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
const SPEAKS = new RegExp(`\\b(?:a week (?:on |from )?${DAY}|${DAY} (?:week|after next)|(?:(?:this|next|on|by|until) )?${DAY}|(?:day after )?tomorrow|tonight|today|in (?:a|an|one|two|three|four|\\d+) (?:days?|weeks?)(?:[’']? time)?|(?:the )?\\d{1,2}(?:st|nd|rd|th))\\b`, 'giu');
const PLAIN = new RegExp(`^(?:(?:this|next|on|by|until) )?${DAY}$`, 'i'), NTH = /^(?:the )?\d/i, SURE = /^(?:this|next|by|until) /i;
/** A date of its own comes with it, "Wednesday 3 February" or "Friday, 5 March", which says better than its name does which day it is. (a time isn't one: "Thursday 3pm", "Friday 14:00") */
const DATED = new RegExp(`^,? (?:the )?(?:\\d{1,2}(?:st|nd|rd|th)?\\b(?!\\s?(?:[:.]\\d\\d|am\\b|pm\\b|o[’']clock))|${MONTH}\\b)|^[/.]\\d`, 'i'), DATE_FIRST = new RegExp(`(?:\\b\\d{1,2}(?:st|nd|rd|th)?|\\b${MONTH}|/\\d{1,4}),? $`, 'i');
/** Not one day, but any of them, or the last of them. */
const ANY = /\b(?:an?|any|every|each|some|most|either|another|one|last|past|previous|usual(?:ly)?)(?: \p{L}+)? $/iu;
/** From one to another: a stretch, and often every week. */
const RANGE = new RegExp(`^ ?(?:to|[-–—]|through|till|until) ?${DAY}\\b`, 'i'), RANGED = new RegExp(`\\b${DAY}(?: \\d{1,2}(?:st|nd|rd|th)?)? ?(?:to|[-–—]|through|till|until) ?$`, 'i');
/** It's of something that's been: "good to meet you on Tuesday" is a Tuesday that's gone. */
const PAST = /\b(?:(?:good|nice|lovely|great|pleasure) (?:to (?:meet|see|speak|talk|catch|have)|meeting|seeing|speaking|talking|catching)|thanks|thank you|met|was|wasn[’']t|were|saw|had|came|went|did|didn[’']t|spoke|talked|called|rang|visited|sent|paid|took|left|told|said|asked|booked|bought|missed|enjoyed|been|yesterday|ago|last (?:week|month|night|time)|dated|of the \d+\w*)\b/i;
/** The days a letter speaks of, from the day it was written: "a week on Thursday" in one of a week ago is a day by now, and it isn't Thursday week. */
export function daysSaid(text: string, at: string, k: Clock): string[] {
  const then: Clock = { now: Date.parse(at), zone: k.zone, today: dayAt(k.zone, at) }, out = new Map<string, string>();
  for (const s of text.split('\n').flatMap((l) => sentences(l))) for (const m of s.matchAll(SPEAKS)) {
    const put = m[0], before = s.slice(0, m.index), after = s.slice(m.index + put.length), said = put.replace(/^(?:on|by|until|this) /i, ''), key = said.toLowerCase(); if (out.has(key)) continue;
    if (PLAIN.test(put)) { if (DATED.test(after) || DATE_FIRST.test(before) || ANY.test(before) || RANGE.test(after) || RANGED.test(before) || PAST.test(s) && !SURE.test(put)) continue; }
    // ("the 15th" is a day; "a 2nd visit", "the 1st floor" and "the 15th of March" aren't one of this month's)
    else if (NTH.test(put)) { const named = new RegExp(`\\b${DAY},? $`, 'i').test(before); if (!/^the /i.test(put) && !named && !/\b(?:on|by|until|before|from|after) $/i.test(before) || new RegExp(`^ (?:of |${MONTH}\\b)|^-|^ (?!(?:at|and|or|if|is|for|in|to|would|will|when|then|so|but|as|please|suits?|works?|because|with|instead|though)\\b)\\p{L}`, 'iu').test(after) || PAST.test(s) && !/\b(?:by|until|before) $/i.test(before)) continue; }
    const w = readWhen(said, then, { asks: true }); if (w.day && !w.wrong) out.set(key, `“${said}” there is ${dated(w.day, k.today)}`); if (out.size >= 4) return [...out.values()];
  }
  return [...out.values()];
}

/* ---- where an answer's from ---- */
type Lines = Extract<Block, { b: 'source' }>['lines'];
const COST = /£|€|\$|\b(?:costs?|prices?|how much|quoted?|charg(?:e|es|ed|ing)|pay|paid|owed?|owing|total|bills?|invoices?|fees?|deposit|all in|cheap(?:er)?|expensive)\b/i, SUM = /[£€$]\s?\d/;
/** Long lines are cut to the sentences that are the reason they're here, or to their start. */
const short = (l: string, why: (s: string) => boolean): string => { if (l.length <= 240) return l; const its = sentences(l).filter(why).join(' '), cut = its && its.length < l.length ? its : l; return cut.length > 240 ? `${cut.slice(0, 239).replace(/\s+\S*$/, '')}…` : cut; };
/** The lines of a letter that have to do with what was asked, lit, with those beside them: enough to see where it came from. What something costs is where its amounts are, whatever words they used. `on`: those the answer's from, where that's known already (../next/letter.ts). */
export function litLines(text: string, want: string, asked: string, most = 5, on: readonly string[] = []): Lines {
  const all = clean(text).split('\n').map((l) => l.trim()).filter(Boolean), words = keywords(want).map(flat).filter((w) => w.length > 2), n = (l: string) => { const f = flat(l); return words.filter((w) => f.includes(w)).length; }, top = Math.max(0, ...all.map(n)), sums = COST.test(asked) && all.some((l) => SUM.test(l)), is = (l: string) => on.length ? on.includes(l) : sums ? SUM.test(l) : top > 0 && n(l) === top;
  const first = all.findIndex(is), from = first < 0 ? 0 : Math.max(0, Math.min(first - 1, all.length - most)); let some = all.slice(from, from + most); const later = all.slice(from + most).filter(is); if (later.length) some = [...some.filter(is), ...later].slice(0, most);
  return some.map((l) => ({ text: short(l, on.length ? (s) => on.includes(s) : sums ? (s) => SUM.test(s) : (s) => n(s) > 0), ...(is(l) ? { lit: true as const } : {}) }));
}
const TOLD = new Set<Fig['is']>(['money', 'time', 'far', 'long', 'share']), keyOf = (f: Fig) => `${f.is}${f.is === 'time' ? f.n % 720 : f.n}`;
/** Those of the amounts that make this one: £1,840 and £120 are where £1,960 is from. The fewest of them, and none when it's more than can be known. */
function made(of: number, from: readonly number[]): readonly number[] {
  if (from.includes(of)) return [of]; const all = from.slice(0, 10); let best: number[] = []; for (let bits = 3; bits < 1 << all.length; bits++) { const its = all.filter((_, i) => bits & 1 << i); if (its.length > 1 && its.reduce((n, x) => n + x, 0) === of && (!best.length || its.length < best.length)) best = its; } return best;
}
/** What was read, with the lines that the answer's figures are on lit, now that there's an answer. One that says none of theirs is left as it was. */
export function relit(blocks: readonly Block[], said: string): Block[] {
  const mine = (b: Block): b is Extract<Block, { b: 'source' }> => b.b === 'source' && b.glyph === 'mail'; if (!blocks.some(mine)) return [...blocks];
  const has = figuresIn(said), of = new Map<string, ReturnType<typeof figuresIn>>(); for (const b of blocks) if (mine(b)) for (const l of b.lines) of.set(l.text, figuresIn(l.text));
  const sums = [...new Set([...of.values()].flatMap((x) => x.figs.filter((f) => f.is === 'money').map((f) => f.n)))], used = new Set(has.figs.filter((f) => TOLD.has(f.is)).flatMap((f) => f.is === 'money' ? made(f.n, sums).map((n) => `money${n}`) : [keyOf(f)])), on = (l: string) => of.get(l)!.figs.some((f) => used.has(keyOf(f))); if (![...of.keys()].some(on)) return [...blocks];
  return blocks.map((b) => mine(b) && b.lines.some((l) => on(l.text)) ? { ...b, lines: b.lines.map((l) => ({ text: l.text, ...(on(l.text) ? { lit: true as const } : {}) })) } : b);
}
