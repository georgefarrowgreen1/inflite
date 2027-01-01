// How they are, kept out of whatever goes anywhere: to somebody, to InFlite's own servers, or into something that's kept there. It goes by the same lists that read what they say (./how-lists.ts), a piece of a sentence at a time, and by what's kept. Nothing's added to them. Pure, but for what's kept.
import { doesSomething } from '../mind/asked-for.ts';
import { careFor, trains } from '../mind/coach-care.ts';
import { suited } from '../mind/looks.ts';
import { keywords } from '../read.ts';
import { allOf, held } from './how-keep.ts';
import { byWords } from './how-lists.ts';
import { flat } from './how-read.ts';
import { NOT_AT_BEST } from './how-words.ts';
import { HOW } from './on.ts';

/** Between two pieces that each say something: "I can't ride on Saturday, as I've got a cold". */
const JOINS = /(\s*[;,–—]\s+(?:(?:so|and|but|as|because|since|though)\s+)?|\s+(?:so|and|but|as|because|since|though|while)\s+(?=(?:i|we|it|my|you|your|this)\b))/i, ENDS = /(?<=[.!?…])\s+/;
/** The same, said to them, as they'd have said it themselves: "you're not well". */
const asThey = (s: string): string => s.replace(/\byou(['’])re\b/gi, 'I$1m').replace(/\byou are\b/gi, 'I am').replace(/\byou(['’](?:ve|ll|d))\b/gi, 'I$1').replace(/\byour\b/gi, 'my').replace(/\byou\b/gi, 'I');
/** Whether one piece says how they are: by the lists, or by words of theirs that something's kept of. */
function tells(s: string): boolean { const w = byWords(s, '2000-01-01'); return w.how !== 'no' || w.fine && !!w.over || !!careFor(s) || allOf(held.peek()).some((x) => x.by === 'model' && x.quote.length > 3 && flat(s).includes(flat(x.quote))); }
/** What whatever writes for them has been told of them (`NOT_AT_BEST`), said of themselves. */
const TOLD = new Set(keywords(NOT_AT_BEST).filter((w) => w.length > 3 && w !== 'train')), echoes = (s: string, asked: ReadonlySet<string>): boolean => /^\W*(?:just |only )?(?:i|i['’]\w+|my)\b/i.test(s) && keywords(s).some((w) => TOLD.has(w) && !asked.has(w));
/** Whether what they've asked to have done or said says it itself: then it's theirs to say. */
const asksIt = (asked: string): boolean => asked.split(ENDS).flatMap((s) => doesSomething(s) ? s.split(JOINS).filter((x) => x && doesSomething(x)) : []).some(tells);

/** The pieces of something that's to go to somebody that say how they are, where they never asked to have it said. `say`: what they've asked to have said, where that's known. */
export function howIn(asked: string, say: string): (text: string) => string[] {
  if (!HOW.on || (say ? say.split(JOINS).some(tells) : asksIt(asked))) return () => []; const has = new Set(keywords(`${asked} ${say}`));
  return (text) => text.split(ENDS).flatMap((s) => s.split(JOINS).filter((x) => x?.trim() && !/^\W*you\b/i.test(x) && (tells(x) || echoes(x, has))).map((x) => x.trim()));
}
/** Something written for them to keep, with how they are left out of it: what's kept is on InFlite's servers, and that never is. They can always put it there themselves. */
export function leftAlone(text: string, asked: string): string {
  if (!HOW.on || asksIt(asked)) return text; const is = (x: string) => tells(asThey(x)) || tells(x) || /^\W*(?:as |so )?you(?:['’]re| are)\b/i.test(x) && keywords(x).some((w) => TOLD.has(w) && w !== 'easy' && w !== 'hour');
  return text.split('\n').map((l) => l.split(ENDS).flatMap((s) => { const all = s.split(JOINS); if (!all.some((x, i) => i % 2 === 0 && is(x))) return [s]; const left = all.filter((x, i) => i % 2 === 0 && x.trim() && !is(x)).map((x) => x.trim().replace(/[.!?…]+$/, '')); return left.length ? [`${left.map((x, i) => i ? x : x.charAt(0).toUpperCase() + x.slice(1)).join(', ')}.`] : []; }).join(' ')).join('\n').replace(/\n{3,}/g, '\n\n').trim();
}
/** Whether it begins by asking for something, once any "please" or "can you" has gone: "Add physio for my knee" does, and "There's a cough I can't shift" doesn't. */
const asksFor = (s: string): boolean => doesSomething(s.trim().replace(/^\W*(?:(?:please|just|then|also|and|so|can you|could you|will you|would you|(?:can|could|shall) we|i (?:need|want) (?:you )?to|i['’]d like (?:you )?to)[ ,]+)*/i, '').split(/\s+/)[0] ?? '');
/** Its pieces. What's asked for after "so", "and" or "but" is one of its own: "I've a fever so move the dentist to three". */
const pieces = (s: string): string[] => s.split(JOINS).filter((x, i) => i % 2 === 0 && x?.trim()).flatMap((x) => x.split(/(\s+(?:so|and|but|then)\s+)/i).reduce<string[]>((all, y, i, its) => i % 2 ? all : i && !asksFor(y) ? [...all.slice(0, -1), `${all.at(-1)}${its[i - 1]}${y}`] : [...all, y], [])).map((x) => x.trim());
/** What something that says how they are is joined on by, and what never ends a request. */
const ON = new Set('as because since with despite after for so and but while though when if given from'.split(' ')), SMALL = new Set('my this a an the i i’m i\'m of to in on at due owing'.split(' ')), plain = (w: string): string => w.toLowerCase().replace(/[^\p{L}'’]/gu, '');
/** One piece without the part of it that says how they are, by where that begins and ends: what comes before it, as far as what joins it on, and otherwise what's asked for after it. "Make me an easy hour with this cold" is "Make me an easy hour". Nothing of it's left where that can't be told. */
function besides(s: string): string {
  const w = s.trim().split(/\s+/), to = w.findIndex((_, i) => tells(w.slice(0, i + 1).join(' '))) + 1; let from = to - 1; while (from > 0 && !tells(w.slice(from, to).join(' '))) from--;
  const at = w.slice(0, from + 1).findLastIndex((x) => ON.has(plain(x))), head = w.slice(0, at > 0 ? at : from); while (head.length && (ON.has(plain(head.at(-1)!)) || SMALL.has(plain(head.at(-1)!)))) head.pop(); const fits = (x: string[]) => x.length > 2 && doesSomething(x.join(' ')) && !tells(x.join(' ')); if (fits(head)) return head.join(' ').replace(/[,;:–—]+$/, '');
  const then = w.findIndex((x, i) => i >= to && asksFor(x)), tail = then < 0 ? [] : w.slice(then); return fits(tail) ? tail.join(' ') : '';
}
/** One piece that asks for something, for that to be done by it: whole, but for why it's to be done where that says how they are. */
function asItIs(x: string): string {
  if (suited(x)[0]?.name === 'write_message') return x; if (trains(x) || careFor(x)) return besides(x); const why = x.search(/\s+(?:as|because|since|with|despite)\s/i), head = why > 0 ? x.slice(0, why) : x; return why > 0 && tells(x.slice(why)) && !tells(head) && asksFor(head) ? head : x;
}
/** What they've said, as it may go to InFlite's servers: what they asked for, and nothing of how they are. Empty: there's nothing else in it. Where they've said how they are, whatever else they said of themselves in the same breath goes with it, as it may be more of the same. `done`: it's what's to be done by it, so something that they'd have put down is as they said it ("Add physio for my knee"), and what they'd have said to somebody is theirs to say ("Tell Ben I'm ill"). */
export function without(asked: string, done = false): string {
  if (!HOW.on) return asked; const all = asked.split(ENDS); if (!all.some((s) => tells(s) || pieces(s).some(tells))) return all.join(' ').trim(); const own = (x: string) => /^\W*(?:i|i['’]\w+|my|me|not|still|feel\w*)\b/i.test(x) && !asksFor(x) && !/^\W*i(?:['’]d)? (?:need|want|like|must|have to|should|could)\b/i.test(x), big = (x: string) => x.charAt(0).toUpperCase() + x.slice(1), cut = (x: string) => done && asksFor(x) ? asItIs(x) : besides(x);
  return all.flatMap((s) => { const its = pieces(s), said = its.some(tells); if (!said && !tells(s)) return own(s) ? [] : [s]; const end = /[.!?…]+$/.exec(s)?.[0] ?? '', left = (said ? its : [s]).flatMap((x) => tells(x) ? [cut(x)] : own(x) ? [] : [x]).map((x) => x.replace(/[.!?…]+$/, '').trim()).filter((x) => x.replace(/\W/g, '')); return left.length ? [`${big(left.join(', '))}${end}`] : []; }).join(' ').trim();
}
