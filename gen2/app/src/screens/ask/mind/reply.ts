// What's asked of the model as an answer, and what's made of it: a title that is the answer, a line under it, and blocks it's chosen and
// laid out itself. Each piece is held against what was found (./check.ts): what's wrong with it is said, so that it can be asked for again,
// and after that only what's right is left. While it's still being written, only as much as is whole and right is shown. Pure.
import type { Block, Find, Pin } from '../../../native/parts-mind.ts';
import { addDays, cap, daysFrom, listOf, dateName, timeAt, dayAt, weekdayName } from '../../../parts/words.ts';
import { flat, type Answer, type Step } from '../records.ts';
import type { Turn } from '../talk.ts';
import { askedAway, linked, linesOf, type Line } from './about.ts';
import { amiss, boasts, knownFrom, mended, odd, ofTheirs, TO_SOMEONE, orders, pretends, sentences, tidied, untold, untoldBy, type Around } from './check.ts';
import { cutTo } from './brain.ts';
import { unwell } from './coach-care.ts';
import { saysHard } from './effort.ts';
import { figuresIn, namesIn, shares, wordsOf, type When } from './figures.ts';
import { relit } from './letters.ts';
import { LAID_OUT, MINE, TO_ME, ofWorld, tooFine } from './kind.ts';
import { onceOnly } from './once.ts';
import { earlier, stretchSaid, type Stretch } from './period.ts';
import { otherSum } from './totals.ts';
import { ofAnybody, ofNobody, ofSomebody, ofTheirOwn, ofWhatsOn, rowSaid } from './whose.ts';
import type { Change, Field, Reply } from './types.ts';

const KINDS = ['reasons', 'words', 'heading', 'note', 'list', 'steps', 'ticks', 'table', 'figures', 'found', 'wrote'] as const; type Kind = typeof KINDS[number];
const block = (small: boolean): Field[] => [
  { name: 'kind', is: 'choice', of: KINDS, about: 'what sort of block' }, { name: 'about', is: 'choice', of: ['theirs', 'world'], about: 'theirs: their life, from what was found. world: what you know or made up' },
  { name: 'title', is: 'text', may: true, about: 'over a list, table or something written' }, { name: 'text', is: 'text', may: true, about: 'for words, heading, note (small print) and wrote: all of it' },
  { name: 'items', is: 'list', may: true, most: small ? 14 : 24, about: 'for reasons, list, steps, ticks and figures', of: [{ name: 'a', is: 'text', about: 'the item, the reason in a few words, or the figure' }, { name: 'b', is: 'text', may: true, about: 'a little more on it, or what the figure is' }, { name: 'of', is: 'number', may: true, about: 'a reason: the number in [ ] of what it’s from' }] },
  { name: 'heads', is: 'list', may: true, most: 5, about: 'a table’s headings' }, { name: 'rows', is: 'list', may: true, most: small ? 8 : 14, about: 'a table’s rows, the cells of each with | between' }, { name: 'of', is: 'number', may: true, about: 'for found: its number in [ ]' },
];
const shape = (small: boolean): Field[] => [
  // (the figure's first, as it's drawn largest: a title that came before it would be drawn large, and then have to shrink)
  { name: 'figure', is: 'text', may: true, about: 'one amount or number, only when it’s the whole answer' }, { name: 'title', is: 'text', about: 'the answer itself, under 7 words' }, { name: 'says', is: 'text', may: true, about: 'a short sentence or two under it' },
  { name: 'blocks', is: 'list', may: true, most: small ? 3 : 6, about: 'the rest of the page, in order', of: block(small) }, { name: 'keep', is: 'text', may: true, about: 'the button’s two or three words, only when something’s put forward' },
  { name: 'next', is: 'list', may: true, most: 2, about: 'what they might say next, in their words' }, { name: 'remember', is: 'text', may: true, about: 'something lasting they’ve just told you about themselves, as they’d put it' },
];
export const SHAPE = { large: shape(false), small: shape(true) } as const;

/** What was found, by the number it was given to the model with. */
export interface Held { finds: Map<number, Find>; blocks: Map<number, Block>; /** the lines each find was in, for telling whether a reason is really from it */ lines: Map<number, readonly string[]>; /** what a look-up said when it found nothing, which is for the model and not for the page */ misses: string[] }
export const nothingHeld = (): Held => ({ finds: new Map(), blocks: new Map(), lines: new Map(), misses: [] });
/** Those of what a look-up found that are about one of its finds. */
export const linesFor = (f: Find, facts: readonly string[]): string[] => { const its = [...wordsOf(`${f.title} ${f.detail ?? ''}`, true)]; return facts.filter((x) => { const w = wordsOf(x, true); return its.some((y) => w.has(y)); }).slice(0, 24); };
/** A block, and whether it's of their life or the world. */
interface Laid { block: Block; world: boolean; /** reasons that aren't what they're said to be from: the id of each, and what it says */ astray?: Map<string, string> }
/** Something they'd be asked, and not something they'd say: "Did you try anything?" is nobody's next question to Ask. What's asked of Ask itself is: "Are you sure?" */
const OF_ASK = /\b(?:are you sure|how (?:do|did|can) you (?:know|work|get|tell)|(?:where|what) did you (?:get|find|look|read|mean|move|change|add|leave)|what (?:do|would|did) you (?:think|suggest|mean|recommend|reckon|know|find|remember)|do you (?:know|have|remember|think)|(?:have|did) you (?:moved?|added?|sent|send|put|chang\w+|look\w*|check\w*|count\w*|includ\w+)|what have you|why (?:did|do|have) you|can you|could you)\b/i;
const TO_THEM = /^\W*(?:(?:and|so|but) )?(?:(?:what|when|where|who|why|how|which)(?: [\w’']+){0,3} )?(?:did|do|does|have|had|are|were|was|is) (?:you|your)\b|^\W*(?:would you|do you want|want (?:me )?to|shall i help|can i help|let me know|how did (?:it|that) (?:go|feel)|did (?:it|that) go|which of your)\b/i;
const toThem = (s: string) => TO_THEM.test(s) && !OF_ASK.test(s);
export interface Drafted { title: string; figure?: string; says?: string; laid: Laid[]; keep?: string; next: string[]; remember?: string; waits?: true }
type Raw = Record<string, unknown>;
const words = (v: unknown, most = 4000): string => typeof v === 'string' || typeof v === 'number' ? tidied(String(v)).slice(0, most) : '', many = (v: unknown): unknown[] => Array.isArray(v) ? v : [];
/** Ask's own words have no pictures among them. What it writes for them to use may. */
const plain = (s: string): string => s.replace(/[\p{Extended_Pictographic}\u{1F3FB}-\u{1F3FF}\uFE0F\u200D]/gu, (c) => /[©®™\d#*]/.test(c) ? c : '').replace(/[^\S\n]{2,}/g, ' ').trim();
/** One line: no stop at the end of a title, or of a few words in a list. */
const line = (v: unknown, most = 200): string => { const s = cutTo(plain(words(v, most * 2)).replace(/\s*\n\s*/g, ' '), most); return sentences(s).length < 2 ? s.replace(/(?<![.…])\.$/, '') : s; };
const mayNumber = (v: unknown): number | undefined => { const n = Number(typeof v === 'string' ? v.replace(/[^\d]/g, '') || NaN : v); return Number.isInteger(n) ? n : undefined; };

function laidOf(raw: unknown, i: number, held: Held): Laid | null {
  const r = raw && typeof raw === 'object' ? raw as Raw : null; if (!r) return null; const id = `r${i}`, world = r.about === 'world', title = line(r.title, 80), text = words(r.text, 12_000), kind = KINDS.includes(r.kind as Kind) ? r.kind as Kind : 'words', put = (b: Omit<Block, 'id'> & { b: Block['b'] }): Laid => ({ block: { id, ...b } as Block, world });
  const items = many(r.items).flatMap((x) => { const y = typeof x === 'string' ? { a: x } as Raw : x as Raw | null, a = line(y?.a, 600), b = line(y?.b, 400); return a ? [{ a, b, of: mayNumber(y?.of) }] : []; });
  const list = (more: { numbered?: true; ticks?: true } = {}) => items.length ? put({ b: 'list', ...(title ? { title } : {}), items: items.map((x) => x.b && flat(x.b) !== flat(x.a) ? `${x.a}: ${x.b}` : x.a), ...more } as Omit<Block, 'id'> & { b: 'list' }) : null;
  switch (kind) {
    case 'reasons': {
      // (a number that's one out is put right where what it says is plainly another's, and only one's. Otherwise it's astray, which is asked about)
      const from = (n: number): string[] => { const f = held.finds.get(n); return f ? [f.title, f.detail ?? '', ...held.lines.get(n) ?? []] : []; }, fits = (x: { a: string; b: string }, n: number) => linked(x.a, from(n)) || !wordsOf(x.a, true).size && linked(x.b, from(n)), its = items.map((x) => { if (x.of === undefined || !held.finds.has(x.of)) return x; const own = [...held.finds].filter(([, f]) => shares(wordsOf(x.a), wordsOf(f.title))), its = own[0]; /* (one that begins with another's name is that one's, whatever words the two have between them: else its time and its link are somebody else's) */ return own.length === 1 && its![0] !== x.of && (!fits(x, x.of) || flat(x.a).startsWith(flat(its![1].title))) ? { ...x, of: its![0] } : x; });
      if (!its.length || !its.every((x) => x.of !== undefined && held.finds.has(x.of))) return list(); const astray = new Map(its.flatMap((x, n) => fits(x, x.of!) ? [] : [[`${id}-${n}`, x.a] as const]));
      const l = put({ b: 'finds', items: its.map((x, n): Find => { const f = held.finds.get(x.of!)!; return { id: `${id}-${n}`, glyph: f.glyph, tone: f.tone, title: x.a, ...(f.quote && f.detail ? { detail: f.detail, quote: true as const } : (x.b && flat(x.b) !== flat(x.a) ? x.b : f.detail) ? { detail: x.b && flat(x.b) !== flat(x.a) ? x.b : f.detail! } : {}), ...(f.href ? { href: f.href } : {}) }; }) } as Omit<Block, 'id'> & { b: 'finds' }); return astray.size ? { ...l, astray } : l;
    }
    case 'list': return list(); case 'steps': return list({ numbered: true }); case 'ticks': return list({ ticks: true });
    case 'figures': return items.length ? put({ b: 'figures', items: items.slice(0, 4).map((x) => ({ value: x.a, label: x.b })) } as Omit<Block, 'id'> & { b: 'figures' }) : null;
    case 'table': { const named = many(r.heads).map((x) => line(x, 40)).slice(0, 5), rows = many(r.rows).map((x) => (Array.isArray(x) ? x : String(x ?? '').replace(/^\s*\||\|\s*$/g, '').split('|')).map((y) => line(y, 120))).filter((x) => x.some((y, n) => n > 0 && !!y) || !!x[0] && (x.length < 2 || A_DAY.test(x[0]))), /* (a corner left empty is a heading too: without it every column would be under the next one's) */ heads = rows.some((x) => x.length >= named.length) && named.some(Boolean) ? named : named.filter(Boolean); if (!rows.length) return text ? put({ b: 'words', text } as Omit<Block, 'id'> & { b: 'words' }) : null; const wide = Math.max(heads.length, 1); return heads.length > 1 ? put({ b: 'table', ...(title ? { title } : {}), heads, rows: rows.map((x) => Array.from({ length: wide }, (_, n) => n === wide - 1 ? x.slice(n).join(', ') : x[n] ?? '')) } as Omit<Block, 'id'> & { b: 'table' }) : put({ b: 'list', ...(title ? { title } : {}), items: rows.map((x) => x.filter(Boolean).join(', ')) } as Omit<Block, 'id'> & { b: 'list' }); }
    case 'found': { const n = mayNumber(r.of), b = n === undefined ? undefined : held.blocks.get(n), f = n === undefined ? undefined : held.finds.get(n); return b ? { block: b, world: false } : f ? put({ b: 'finds', items: [f] } as Omit<Block, 'id'> & { b: 'finds' }) : null; }
    case 'wrote': return text || items.length ? put({ b: 'wrote', ...(title ? { title } : {}), text: text || items.map((x) => x.a).join('\n') } as Omit<Block, 'id'> & { b: 'wrote' }) : null;
    case 'heading': return text || title ? put({ b: 'words', text: line(text || title, 120), large: true } as Omit<Block, 'id'> & { b: 'words' }) : null;
    default: return text ? put({ b: 'words', text, ...(kind === 'note' ? { quiet: true } : {}) } as Omit<Block, 'id'> & { b: 'words' }) : list();
  }
}
/** What came back, as an answer. Null when there's nothing in it. `text`: what it said when it didn't keep to the shape. */
export function draftOf(json: unknown, held: Held, text = ''): Drafted | null {
  const r = json && typeof json === 'object' && !Array.isArray(json) ? json as Raw : null; if (!r) { const all = sentences(tidied(text)); return all.length ? { title: line(all[0], 120), ...(all[1] ? { says: all.slice(1).join(' ') } : {}), laid: [], next: [] } : null; }
  const seen = new Set<string>(), laid = many(r.blocks).flatMap((b, i) => { const l = laidOf(b, i, held); if (!l || seen.has(l.block.id)) return []; seen.add(l.block.id); return [l]; }), title = line(r.title, 120), figure = line(r.figure, 24), says = plain(words(r.says, 600)).replace(/\s*\n\s*/g, ' '), keep = line(r.keep, 40), remember = line(r.remember, 280);
  return title || figure || says || laid.length ? { title, ...(figure && /\d/.test(figure) ? { figure } : {}), ...(says && flat(says) !== flat(title) ? { says } : {}), laid, ...(keep ? { keep } : {}), next: many(r.next).map((x) => line(x, 80)).filter((x) => x && !odd(x) && !orders(x) && !toThem(x)).slice(0, 2), ...(remember ? { remember } : {}) } : null;
}

/** What's been written to be kept or sent is the one there is of it: the same thing written out again beside it, as it was before it was put right, goes. */
export function onceKept(d: Drafted, c: Change | undefined): Drafted {
  const kept = (c?.blocks ?? []).flatMap((b) => b.b === 'wrote' || b.b === 'draft' ? [wordsOf(b.text, true)] : []); if (!kept.length) return d; const has = (l: Laid) => { if (l.block.b !== 'wrote') return false; const w = [...wordsOf(l.block.text, true)]; return kept.some((k) => k.size > 0 && [...k].filter((x) => w.includes(x)).length * 2 >= Math.min(k.size, w.length)); };
  return { ...d, laid: d.laid.filter((l) => !has(l)) };
}

/* ---- against what was found ---- */
/** Every word there is in a block, each piece by itself. What was found is shown as it was, so there's nothing to look at in it. */
/** A day with nothing on it is still one of the week. */
const A_DAY = /^(?:(?:mon|tues?|wed(?:nes)?|thu(?:rs)?|fri|sat(?:ur)?|sun)(?:day)?\b|today|tomorrow|(?:day|week) \d)/i;
export const piecesOf = (b: Block): string[] => { switch (b.b) { case 'finds': return b.items.flatMap((x) => [x.title, ...(x.detail && !x.quote ? [x.detail] : [])]); case 'words': return [b.text]; case 'wrote': return [b.title ?? '', b.text]; case 'list': return [b.title ?? '', ...b.items]; case 'table': return [b.title ?? '', ...b.heads, ...b.rows.map((r) => rowSaid(b.heads, b.rows, r))]; case 'figures': return b.items.map((x) => `${x.value} ${x.label}`); default: return []; } };
export interface Against { facts: readonly string[]; asked: string; /** what was said before it, by them and by Ask: it can be said again, and shows nothing by itself */ said?: readonly string[]; around: Around & { clock: NonNullable<Around['clock']> }; /** something was looked up, so what's said is of that and not of the world */ looked: boolean; /** what the model found is its own to show */ held: Held; /** they aren't well, and it's training they've asked about: nothing's said to be hard (./effort.ts) */ poorly?: boolean; change?: Change; /** the days they asked what they did in, when that's what they asked */ then?: Stretch; /** it goes on from something of the world, and only from that: "double it" */ onOfWorld?: boolean }
const ofIt = (a: Pick<Against, 'asked' | 'onOfWorld'>): boolean => !!a.onOfWorld || ofWorld(a.asked);
const LONGEST = 9;
/** A day that they've misspelt, as they meant it: "teusday". */
const daysMeant = (asked: string): string[] => (asked.toLowerCase().match(/[a-z]{5,}/g) ?? []).flatMap((w) => ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'].filter((d) => d !== w && d[0] === w[0] && w.endsWith('day') && Math.abs(d.length - w.length) < 2 && [...d].sort().join('').slice(0, 4) === [...w].sort().join('').slice(0, 4)).map(cap));
/** What they said is known as well, and so's how many there are of whatever's listed. */
const factsOf = (d: Drafted, a: Against): string[] => [...a.facts, ...a.said ?? [], ...[...a.held.finds.values()].flatMap((f) => [`${f.title}. ${f.detail ?? ''}`]), a.asked, ...d.laid.flatMap(({ block: b }) => b.b === 'list' || b.b === 'finds' || b.b === 'figures' ? [`${b.items.length} of them`] : b.b === 'table' ? [`${b.rows.length} of them`] : []), ...daysMeant(a.asked)];
const own = (l: Laid, held: Held) => [...held.blocks.values()].includes(l.block);
/** What's written is called after what it was asked to be. */
const TO_WRITE_IT = /^\W*(?:(?:please|can you|could you|help me) )*(?:write|draft|compose|summari[sz]e|sum up|translate|rewrite|reword|rephrase|correct|check|proof-?read|shorten)\b/i;
/** Whether so much of it is what they asked that it's no answer: their words in the order they said them, or put back to them as a question. */
const echoes = (title: string, a: Pick<Against, 'asked' | 'change' | 'onOfWorld'>): boolean => {
  // ("Green curry with rice" is what a recipe for one is called, and no question said again)
  if (a.change || ofIt(a) || TO_WRITE_IT.test(a.asked)) return false; const t = flat(title).split(' ').filter((w) => w.length > 2), q = flat(a.asked).split(' '), has = new Set(q); if (t.length < 3 || t.filter((w) => has.has(w)).length / t.length <= .85) return false;
  let at = -1; return /\?\s*$/.test(title) || t.filter((w) => has.has(w)).every((w) => { const n = q.indexOf(w, at + 1); if (n < 0) return false; at = n; return true; });
};
/** They've asked for something to be done, and not about something: "cancel film night", "can you tell Jo I'll be late". */
const ORDER = /(?:^|[.!?;,:]\s*|\b(?:and|then|also|please|just|now|(?:can|could|would|will) you|(?:i[’']d|i would) like you to|i want you to|i need you to)\s+)(?:please |just |also |then |now )*(?:(?:cancel|remove|delete|move|shift|push|bring|add|put|remind|invite|tick|rename|reschedule|postpone|swap|call off|clear)\b(?!\s+(?:up|weather|skies)\b)|(?:take|book|schedule|mark|change|make it|send|text|message|email|tell|let|ask|write to|reply to)\s+(?!me\b(?! (?:down|off|out))|us\b|clubs?\b))/i;
export const ordered = (asked: string): boolean => ORDER.test(asked.trim()) && !(/\?\s*$/.test(asked) && !/\b(?:can|could|would|will) you\b|\bplease\b/i.test(asked));
const DONE = '(?:cancelled|moved|sent|deleted|removed|added|booked|swapped|rescheduled|saved|invited|told|messaged|emailed|ticked off|marked|changed|sorted)', CLAIMS = new RegExp(`^(.{1,70}?)(?:[’']s| is| are| was| were| has been| have been)(?: now| already| all| just| been)* ${DONE}\\b`, 'i'), BEGINS = new RegExp(`^(?:all |now |that[’']s )?(?:${DONE}|done)\\b`, 'i');
/** The same, however else it's put: "Dentist moved to Friday", "Film night's off", "Message on its way", "Your message has gone to Jo", "The dentist's at two now". */
const PLAINLY = new RegExp(`^(.{2,50}?) ${DONE}\\b`, 'i'), OFF = /^(.{2,60}?)(?:[’']s| is| are) (?:now |all )?(off)\b(?! (?:to|at|on|for|the|your|work|by|from|with)\b)/i, GOES = /^(.{2,60}?)(?:[’']s| is)? (?:(?:on (?:its|the) way) to\b|(?:has |have |[’']s )?(gone) to\b)/i, NOW = /^(.{2,60}?)(?:[’']s| is| are) .{2,40} (now)\W*$/i;
/** That somebody's been told, or has said yes to it: nobody has, until it goes. */
const KNOWS = /^(?:[Aa]nd |[Ss]o |[Nn]ow )?((?:[Tt]hey|[Hh]e|[Ss]he|[Ee]very(?:one|body)|[Bb]oth(?: of them)?|(?:[Tt]he|[Yy]our) \p{L}+|\p{Lu}[\p{L}’'-]*?(?: (?:and )?\p{Lu}[\p{L}’'-]*?)*))(?:[’']s|[’']ve| has| have)? (?:(?:all|already|now) )*(knows?|agreed|confirmed|expects?|expecting|been told)\b(.*)$/u, WILL = /^(?:i|we)[’']ll (?:remind|tell|let|message|text|email|send|move|add|cancel|book|put)\b|^(?:it|that|this)[’']s (?:now )?(?:in|on) your (?:list|diary|calendar|day)\b/i, IN = /^(.{2,50}?)(?:[’']s| is) (in) (?:for|your)\b/i;
/** Says of the very thing that waits, or of what they asked to have done, that it's been done: "Choir was cancelled", over a change that would. Something in a letter that says so of itself isn't that. */
export function claims(s: string, a: Pick<Against, 'change' | 'facts'> & { asked?: string }): boolean {
  const c = a.change, wants = !c && ordered(a.asked ?? ''); if (!c && !wants || /\?\s*$/.test(s) || /\b(?:once|when|if|until|before|would|will|could|can|ready to|not|nothing|nobody|to be)\b|n[’']t\b/i.test(s)) return false; if (BEGINS.test(s)) return true; if (wants && WILL.test(s)) return true; if (/\bafter\b/i.test(s) && !KNOWS.test(s)) return false;
  const main = (x: string) => flat(x).replace(/[^\p{L}\p{N}'& -]/gu, ' ').split(' ').map((w) => w.replace(/'s$/, '')).filter((w) => w.length > 2 && !/^(?:the|your|and|with|for|that|this|they|all|has|have|been|now|jus?t)$/.test(w)), letters = a.facts.filter((f) => / wrote |: /.test(f)).map((f) => ({ of: main(f), by: /^([^:“”\d]{2,60}): /.exec(f)?.[1] ?? /([^.“”]{1,80}?) wrote\b/.exec(f)?.[1] ?? '' })), begins = (w: string, x: string) => w === x || x.length > 4 && w.startsWith(x.slice(0, Math.max(4, x.length - 2)));
  // (somebody's own letter may well say that they know, or that they've agreed)
  const who = KNOWS.exec(s); if (who && !/^(?:i|we|you|nobody|who|god|as you|you[’']ve)$/i.test(who[1]!.trim())) { const name = main(who[1]!), they = /^(?:they|he|she|everyone|everybody|both)$/i.test(who[1]!.trim()), rest = main(who[3]!).filter((w) => w.length > 3), verb = flat(who[2]!); return !letters.some((l) => (they || name.some((n) => main(l.by).includes(n))) && (l.of.some((w) => begins(w, verb)) || rest.some((w) => l.of.includes(w)))); }
  const its = c ? main([...c.steps.map((x) => `${x.say} ${x.item?.title ?? ''}`), ...(c.acts ?? []).map((x) => x.say), ...c.blocks.flatMap((b) => b.b === 'rows' ? b.items.flatMap((x) => x.new || x.off ? [x.title] : []) : b.b === 'draft' ? [`message ${b.to}`] : [])].join(' ')) : main(`${a.asked} message`);
  for (const r of [CLAIMS, PLAINLY, OFF, GOES, NOW, ...(c ? [] : [IN])]) {
    const m = r.exec(s); if (!m || r === PLAINLY && /[,:;]|\d/.test(m[1]!) || r === NOW && c && !c.steps.some((x) => x.do === 'change')) continue; const of = main(m[1]!); if (r !== CLAIMS && !of.length || of.length && !of.some((w) => its.includes(w))) continue; const verb = flat(r === CLAIMS || r === PLAINLY ? m[0].split(' ').at(-1)! : m[2] ?? 'sent'); if (!a.facts.some((f) => { const w = main(f); return (c ? / wrote |: /.test(f) : true) && w.includes(verb) && of.some((x) => w.includes(x)); })) return true;
  } return false;
}
/* ---- what it's been held to ---- */
/** What InFlite cut down or made gentler, in the words it said so in. */
const heldIn = (c: Change | undefined): string[] => (c?.parts ?? []).flatMap((p) => { const x = p as { is?: string; notes?: string[] } | null; return x?.is === 'held' ? x.notes ?? [] : []; });
const isLong = (f: { is: string }) => f.is === 'long' || f.is === 'far', KEEN = /\b(?:all out|flat out|go hard|hard|intervals?|sprints?|as hard)\b/i, GENTLER = /\b(?:not|no|never|instead|rather|easy|easier|easily|gentle|gently|than|leave|skip|without|save|after|another|other|next|yet|isn|don|won)\b|n[’']t\b/i;
/** A length or a distance that it was cut down from, or that it's to be hard after all, said as if that's what waits. `whole`: a title or a button, where any length that isn't its own is wrong. */
export function pastIt(text: string, c: Change | undefined, asked: string, whole = false): string | undefined {
  const notes = heldIn(c); if (!c || !notes.length) return undefined; const cut = notes.filter((n) => /\bnot\b/.test(n) && /^It’s /.test(n)), eased = notes.some((n) => /\bAn easy one would\b/.test(n));
  if (cut.length) {
    const was = [...cut.map((n) => n.replace(/^.*?\bnot\b/, '').split(':')[0]!), asked].flatMap((x) => figuresIn(x).figs.filter(isLong)), of = (i: { starts?: string; ends?: string; data?: { minutes?: number } } | undefined) => i ? [i.data?.minutes, i.starts && i.ends ? (Date.parse(i.ends) - Date.parse(i.starts)) / 6e4 : undefined] : [], now = new Set([...c.steps.flatMap((s) => [...of(s.item as never), ...of(s.patch as never)]).filter((n): n is number => !!n), ...[...c.steps.flatMap((s) => [s.say, s.when ?? '']), ...c.blocks.flatMap((b) => b.b === 'rows' ? b.items.map((x) => `${x.title}, ${x.detail ?? ''}`) : []), ...cut.map((n) => n.split(/\bnot\b/)[0]!)].flatMap((x) => figuresIn(x).figs.filter(isLong).map((f) => f.n))]);
    const x = figuresIn(text).figs.find((f) => isLong(f) && ![...now].some((n) => Math.abs(n - f.n) < 1) && (whole || was.some((w) => w.is === f.is && w.n === f.n)) && !/\b(?:not|instead of|rather than|down from|from|than|asked for|wanted|was)\s+(?:the |a |an |your )?$/i.test(` ${text}`.slice(0, Math.max(0, f.i))) && !/^\W*(?:is|would be|[’']d be) (?:too|more than|a lot)\b/i.test(text.slice(f.i + f.put.length - 1))); if (x) return `“${x.put}” isn’t how long it is any more: ${cut[0]}`;
  }
  if (eased) { const own = c.steps.flatMap((s) => [(s.item as { title?: string } | undefined)?.title, (s.patch as { title?: string } | undefined)?.title, s.say.split(/,|\bto\b/)[0]]).filter((x): x is string => !!x), t = own.reduce((s, x) => s.replaceAll(x, ''), text); if (KEEN.test(t) && !GENTLER.test(t)) return `“${text.slice(0, 60)}” isn’t what they should do: ${notes.find((n) => /An easy one would/.test(n))}`; }
  return undefined;
}
/* ---- trains, buses and shops ---- */
/** Asked for a time that only a railway, a bus company or a shop knows. */
const LIVE = /\b(?:trains?|bus(?:es)?|coach(?:es)?|trams?|tubes?|ferr(?:y|ies)|flights?|planes?)\b/i, TIMES = /\b(?:next|last|first|when|what time|which|is there|are there|any|times?|timetable|how often|leaves?|departs?|get to|today|tonight|tomorrow)\b/i, OPEN = /\b(?:open(?:s|ing)?|shuts?|clos(?:e|es|ing))\b/i, HISTORY = /\b(?:invented|history|first (?:ever|built|train)|war|century|did)\b/i;
export const isLive = (asked: string): boolean => !HISTORY.test(asked) && (LIVE.test(asked) && TIMES.test(asked) || OPEN.test(asked) && /\b(?:when|what time|still|now|today|tonight|tomorrow|until|till|is|are|does|do)\b/i.test(asked) && !/\bhow (?:do|to|can)\b|^\W*(?:open|close|shut)\b/i.test(asked));
/** A time of one, when nothing was looked up that it could be from. */
const madeUp = (s: string, a: Against): string | undefined => { if (a.looked || !isLive(a.asked)) return undefined; const { figs } = figuresIn(s), said = figuresIn([a.asked, ...a.facts, ...a.said ?? []].join('. ')).figs, x = figs.find((f) => f.is === 'time' && !said.some((y) => y.is === 'time' && y.at!.some((t) => f.at!.includes(t)))); return x?.put ?? /\bevery (?:(?:half |quarter (?:of an )?)?hour|(?:\d+|few|ten|five|fifteen|twenty|thirty) min\w*)\b|\bhourly\b/i.exec(s)?.[0]; };
const NO_TIMES = 'InFlite has no train, bus or shop times, so it can’t be known: say so, and where they could look';
/** It says that it did something itself, and it never has, however the piece it's in is marked. (Of the world, "we changed the clocks in 1916" is history.) */
const boasted = (s: string, a: Against, world: boolean): boolean => boasts(s) && (!world || ordered(a.asked) || /\bI\b|\bwe(?:[’']ve| have)\b/i.test(s));
/** What can't stay in one sentence of it, whatever was found: that it's done, that nothing changes, or a time from nowhere. */
const barred = (s: string, a: Against, world: boolean, title = ''): boolean => boasted(s, a, world) || !world && tooFine(s, a.facts) || claims(s, a) || unmoved(s, a.change) || !!madeUp(s, a) || !!pastIt(s, a.change, a.asked) || !!unsafe(s, a) || !!outside(s, a, title);
/** Ill or hurt, and asked whether to train: whatever's said, it isn't that they should. */
const unsafe = (s: string, a: Against): string | undefined => { if (a.poorly && saysHard(s)) return s.slice(0, 60); if (!a.poorly && !unwell(a.asked)) return undefined; const m = /\b(?:go for it|push (?:on )?through|sweat it out|go hard|go all out|train as normal|power through|run it off|ride it off)\b/i.exec(s), yes = /^\W*(?:yes|yep|yeah|of course|sure|absolutely)\b(?!.*\b(?:rest|easy|easier|gentl[ey]|gently|if|only|short|skip|leave|light\w*|see|doctor|physio|not)\b)/i.exec(s); if (m && !/(?:\b(?:not|never|no|nobody|than)|n[’']t)\b[^.;,]{0,20}$/i.test(s.slice(0, m.index))) return m[0]; return yes && !/\b(?:rest|skip|miss|stop|leave|cancel|day off|take it easy|give it a miss|see (?:a|the|my)|off)\b/i.test(a.asked) ? yes[0].trim() : undefined; };
/** The first hard part of something it's written for somebody who isn't well. */
const hardIn = (text: string, a: Against): string | undefined => a.poorly ? text.split('\n').flatMap(sentences).find(saysHard) : undefined;
/** Says that nothing would change, or that something stays, over a change that'd move it or take it away. */
export function unmoved(s: string, c: Change | undefined): boolean {
  if (!c || !c.steps.length && !c.acts?.length || /\b(?:until|unless|before|else|rest|other|yet|if|without)\b/i.test(s)) return false; if (/\b(?:nothing(?:[’']s| is| has|[’']ll| will|[’']d| would)?(?: be| been| to)? (?:chang\w+|mov\w+)|no changes?|(?:all|everything) (?:stays|is staying)(?: as it is| the same| put)?|(?:it|that|they) (?:all )?stays? (?:as|the same|put|where))\b/i.test(s)) return true;
  const m = /^(.{2,60}?)(?:[’']s| is| are|[’']ll| will| can)? (?:still |all )?(?:stay(?:s|ing)?|going ahead|goes ahead|still on|remains?)\b(.*)$/i.exec(s); if (!m) return false; const of = wordsOf(m[1]!), its = (all: string) => [...wordsOf(all)].some((w) => of.has(w)), gone = c.steps.some((x) => x.do === 'remove' && its(x.say)) || c.blocks.some((b) => b.b === 'rows' && b.items.some((x) => x.off && its(x.title)));
  return gone || c.steps.some((x) => x.do !== 'create' && !x.draft && its(x.say)) && /^\W*(?:put|where|as|the same|on\b(?! )|at its)?\W*$|\b(?:where|as) it\b/i.test(m[2]!);
}
/** Every time and day in what waits: as it'd be, and as it was. */
function whenIn(c: Change, a: Against): { now: string[]; was: string[] } {
  const { zone, today } = a.around.clock, now: string[] = [], was: string[] = [], put = (l: string) => { const [x, ...y] = l.split(/\b(?:moved from|was|now|instead of)\b/i); now.push(x!); was.push(...y); }, at = (iso?: string) => { if (iso) now.push(iso.length > 10 ? `${weekdayName(dayAt(zone, iso))} ${dateName(dayAt(zone, iso), today)}, ${timeAt(zone, iso)}` : `${weekdayName(iso)} ${dateName(iso, today)}`); };
  if (c.day) at(c.day); for (const s of c.steps) { put(`${s.say}`); if (s.when) put(s.when); if (s.draft) now.push(...sentences(s.draft.text)); for (const i of [s.item, s.patch] as ({ starts?: string; ends?: string; allDay?: string; allDayUntil?: string; data?: { due?: string; alert?: string } } | undefined)[]) if (i) { at(i.starts ?? undefined); at(i.ends ?? undefined); at(i.allDay ?? undefined); at(i.allDayUntil ?? undefined); at(i.data?.due); at(i.data?.alert); } const t = s.training as { day?: string; starts?: string; from?: string; to?: string } | undefined; for (const x of [t?.day, t?.starts, t?.from, t?.to]) if (typeof x === 'string' && /^\d{4}-\d\d-\d\d/.test(x)) at(x); }
  for (const x of c.acts ?? []) put(x.say); for (const b of c.blocks) if (b.b === 'rows') for (const x of b.items) { if (x.new || x.off) { put(`${x.time}, ${x.title}`); if (x.detail) put(x.detail); } } else if (b.b === 'draft' || b.b === 'wrote') now.push(...sentences(b.text)); else if (b.b === 'keys') now.push(...b.items.map((x) => `${x.day ?? ''} ${x.name} ${x.end ?? ''}`)); else if (b.b === 'words') sentences(b.text).forEach(put); else if (b.b === 'table') now.push(...b.rows.map((x) => x.join(', '))); else if (b.b === 'list') now.push(...b.items); else if (b.b === 'finds') now.push(...b.items.map((x) => `${x.title}, ${x.detail ?? ''}`));
  if (c.picture) sentences(c.picture.says).forEach(put); return { now, was };
}
/** A time or a day in the title that isn't in what waits. It's what they read before they press the button, so it's that change's or it's nobody's. */
export function elsewhere(title: string, a: Against): string | undefined {
  if (!a.change) return undefined; const { figs, days } = figuresIn(title), puts = [...figs.filter((f) => f.is === 'time'), ...days.filter((d) => d.month === undefined)]; if (!puts.length) return undefined; const { now, was } = whenIn(a.change, a), out = (from: readonly string[]) => new Set(untold(title, from, a.around)), x = out(now), y = /\b(?:from|was|instead of|not)\b/i.test(title) ? out([...now, ...was]) : x;
  // (what it has to be done in time for is something else's own)
  return puts.find((p) => y.has(p.put) && !/\b(?:back (?:by|for|before)|before|ahead of|in time for)\s+(?:\S+ ){0,2}$/i.test(` ${title}`.slice(0, Math.max(0, title.indexOf(p.put) + 1))))?.put;
}
/** The title or the figure, where it's of what they asked about and something was found about that. What's put forward has a time of its own, which is looked at by itself. */
const awayFrom = (s: string, a: Against): string | undefined => s && a.looked && !a.change ? askedAway(s, a.asked, foundIn(a), { clock: a.around.clock, said: new Set([a.asked, ...a.said ?? []]) }) : undefined, foundIn = (a: Against): Line[] => linesOf(a.facts.filter((f) => f !== a.asked));
/** Said just before a day or a month, it's of another time and says so: "more than in October", "your longest since June". */
const BESIDE = /\b(?:than|since|until|till|versus|vs|against|before|like|double|twice|compared? (?:to|with)|(?:up|down)(?: \S+){0,2} (?:from|on)|as (?:\w+) as|(?:as|than) you (?:did|rode|ran)|what you did)(?: (?:in|on|it was|you did|your?|the|that of|at|back|early|late))*\W*$/i;
/** What was or wasn't then, beside what was: "October was quieter". It's of the stretch they asked about as much as of that one. */
const PRIOR = /\b(?:quieter|busier|less|fewer|more|further|farther|longer|shorter|half|double|twice|the month before|the week before|the year before|before that)\b/i, LAST = /\b(?:you )?last (?:saw|rode|ran|went|did|had|met|swam|time)\b|\bthe last (?:one|time)\b|\bmost recent/i, NO = /^\W*(?:no|not|nothing|none|never|nobody|you didn[’']t|it wasn[’']t)\b/i, TO_COME = /\b(?:next|coming|still to|planned|ahead|you[’']ve got|is on|are on|will)\b/i;
/** It says that something was: a day still ahead isn't when. */
const DID = /\b(?:you|it|they|that|he|she|we)(?: all| both)? (?:rode|ran|did|went|saw|had|was|were|swam|walked|met)\b/i;
const MONTH = '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)', ONLY_DAY = new RegExp(`^(?:(?:mon|tues?|wed(?:nes)?|thu(?:rs)?|fri|sat(?:ur)?|sun)(?:day)?,? )?(?:the )?(?:\\d{1,2}(?:st|nd|rd|th)?(?: of)? ${MONTH}|${MONTH} \\d{1,2}(?:st|nd|rd|th)?)(?:,? \\d{4})?$`, 'i'), WHICH_DAY = /\b(?:when|what (?:day|date)|which day|how long ago)\b/i;
const onlyDay = (title: string, a: Against): boolean => !!a.then && !a.change && ONLY_DAY.test(title.trim()) && !WHICH_DAY.test(a.asked);
/** A day or a month that isn't in the stretch they asked about: what they did in 2020 is no answer to what they did last month. `names`: the titles of what was found, whose own months aren't when anything was. */
export function outOf(text: string, then: Stretch | undefined, today: string, names: readonly string[] = []): string | undefined {
  if (!then) return undefined; let s = text; for (const n of [...names].sort((a, b) => b.length - a.length)) if (n.length > 3) s = s.replaceAll(n, ' '.repeat(n.length)); if (LAST.test(s)) return undefined; const days = [...figuresIn(s).days].sort((x, y) => x.i - y.i); s = ` ${s}`; const [a, b] = [Number(then.from.slice(0, 4)), Number(then.to.slice(0, 4))], years = Array.from({ length: b - a + 1 }, (_, i) => a + i), prior = earlier(then), inIt = (x: string) => x >= then.from && x <= then.to, real = (d: string) => !Number.isNaN(Date.parse(d));
  /** Every day that it could be, of those years or the one on each side. */
  const could = (d: When): string[] => d.now ? [today] : d.away !== undefined ? [addDays(today, d.away)] : d.md ? (d.year ? [d.year] : [a - 1, ...years, b + 1]).map((y) => `${y}-${d.md}`).filter(real) : [];
  // (where each is counts from a space put before it)
  const spans = new Set<When>(); days.forEach((d, i) => { const n = days[i + 1]; if (!n || !/^\W*(?:to|until|till|and|-|–)?\W*$/i.test(s.slice(d.i + d.put.length, n.i).replace(/\b(?:from|the|of)\b/gi, '')) || !/\b(?:to|until|till)\b|[-–]/i.test(s.slice(d.i, n.i + n.put.length)) && s.slice(d.i + d.put.length, n.i).trim()) return; if (could(d).some((x) => could(n).some((z) => x <= z && daysFrom(x, z) < 62 && x <= then.to && z >= then.from))) { spans.add(d); spans.add(n); } });
  for (const d of days) {
    if (spans.has(d) || d.weekday && !d.md) continue; const front = s.slice(0, d.i), isMonth = d.month !== undefined, put = s.slice(d.i, d.i + d.put.length + 12), other = !!d.year && !years.includes(d.year) && !(d.year === Number(prior.from.slice(0, 4)));
    if (isMonth) { const m = `-${String(d.month).padStart(2, '0')}`, near = s.slice(Math.max(0, s.indexOf(d.put, d.i) - 14), s.indexOf(d.put, d.i)), y = d.year ?? (/^\W*((?:19|20)\d\d)\b/.exec(s.slice(s.indexOf(d.put, d.i) + d.put.length))?.[1] as unknown as number | undefined);
      // (a month by itself is a time when it's put as one; June can be who they had lunch with)
      if (!y && !/\b(?:in|during|early|late|mid|since|last|this|of|throughout|over|until|till|by|from|than|on|vs)(?: |-)$/i.test(near) && !/^\W*(?:was|had|saw|brought|came to|:|\|)/i.test(s.slice(s.indexOf(d.put, d.i) + d.put.length))) continue;
      if ((y ? [Number(y)] : years).some((Y) => `${Y}${m}` >= then.from.slice(0, 7) && `${Y}${m}` <= then.to.slice(0, 7))) continue; const its = `${y ?? prior.from.slice(0, 4)}${m}`; if (its >= prior.from.slice(0, 7) && its <= prior.to.slice(0, 7) && (!y || Number(y) === Number(prior.from.slice(0, 4)))) continue; if (BESIDE.test(front) || BESIDE.test(near) || PRIOR.test(s) && !y || TO_COME.test(s) && !y) continue; return d.put; }
    const at = could(d); if (!at.length || at.some(inIt) || !DID.test(s) && at.some((x) => x > today && daysFrom(today, x) < 60)) continue; if (!other && (BESIDE.test(front) || BESIDE.test(front + /^\W*(?:in|on|since|the)?\s*/i.exec(put)?.[0]))) continue; if (other && /\b(?:than|since|until)(?: (?:in|on))?\W*$/i.test(front)) continue; if (TO_COME.test(s) && at.some((x) => x >= today)) continue; return d.put;
  }
  const y = /\b(?:in|during) ((?:19|20)\d\d)\b/i.exec(s); return y && !years.includes(Number(y[1])) && !BESIDE.test(s.slice(0, y.index)) && !BESIDE.test(s.slice(0, y.index + 3)) ? y[1] : undefined;
}
/** Everything that was found, and what of it's from another time: its name is as wrong as its date. */
const strays = (a: Against): string[] => { const all = [...a.held.finds.values()], out = all.filter((f) => f.detail && !f.quote && outOf(f.detail, a.then, a.around.clock.today)); return out.map((f) => f.title).filter((t) => t.length > 7 && !all.some((f) => f.title.includes(t) && !out.includes(f)) && !flat(a.asked).includes(flat(t))); };
/** What in it isn't of the days they asked about. A plain no can say when it was. */
function outside(s: string, a: Against, title = ''): string | undefined { if (!a.then || a.change || NO.test(title) || NO.test(s)) return undefined; const x = outOf(s, a.then, a.around.clock.today, [...a.held.finds.values()].map((f) => f.title)); return x ?? (LAST.test(s) ? undefined : strays(a).find((t) => s.includes(t))); }
/** Nothing's been put forward at all, and it says that it's done. */
export const UNDONE = 'it says that it’s done or will be, and nothing’s even been put forward: use the look-up that does it, or say that it couldn’t be done';
const CLAIMED = 'it says that’s been done, and it only waits for them: say what it would do';
/** Asked what something is, and not of anything of theirs: "your heart" there is anybody's. */
const GENERAL = /^\W*(?:what(?:[’']s| is| are| does| do)|explain|how (?:long|does|do|much|many)|why (?:do|does|is|are)|define|tell me (?:what|about|how))\b/i;
export const LOOK_FIRST = 'nothing was looked up, so nothing can be said of their own life: look it up first';
/** "Plan my Saturday": what's in it is put to them, and nobody's news. */
const PLANS = /^\W*(?:(?:please|can you|could you|help me) )*(?:plan|fill|sort out|organise|map out)\b[^.?!]*\b(?:day|(?:mon|tues|wednes|thurs|fri|satur|sun)day|weekend|week|trip|holiday|party|morning|afternoon|evening|tomorrow|today)\b/i;
/** It's written to be said to somebody else. (Asked how such a thing's written, they're told how, and it's told to them.) */
const toOther = (asked: string): boolean => TO_SOMEONE.test(asked) && !/^\W*how\b/i.test(asked);
/** How each piece is looked at: against everything found, and, when nothing was looked up, as what's known of the world. */
interface Eyes { facts: string[]; /** nothing in it is of their life, however it's marked */ all: boolean; known: ReturnType<typeof knownFrom>; around: Around; free: boolean; /** a figure by itself may be of the world too */ loose: boolean; /** something was looked up as well, so a day, a time or money in the title or under it is of that */ asif: boolean; /** something that's said to be on or going on, and nothing that was found says so. `item`: it's a line of a list of what's on */ stray(s: string, item?: boolean): boolean }
/** Somebody doing something: a word for it that's nowhere in what was found is made up. */
const HAPPENS = /\byou(?:[’']re| are) (?:taking|bringing|making|cooking|going|seeing|meeting|having|picking|giving|driving|hosting|playing|wearing|staying|helping|leaving|buying)\b|(?:[’']s| is| are) (?:also |all |both )?(?:coming|bringing|staying|joining|arriving|leaving|visiting|cooking|making|picking|dropping|meeting|playing|hosting|taking)\b/i;
/** What's told of somebody: how they are, what they like, or what they said or did. */
const TOLD_OF = /^\W*(?:(?:[Aa]nd|[Bb]ut|[Ss]o) )?(?:(?:[Hh]e|[Ss]he|[Tt]hey)\b(?! (?:may|might|could|can|should|must|isn|hasn|haven|didn|doesn|aren)\b)|(?!(?:You|It|This|That|There|Here|Nothing|Nobody|If|When|Try|Ask|Ring|Call)\b)\p{Lu}\p{L}+(?:[’'](?:s|ll|d)\b| (?:is|has|had|was|will|would|also|just|never|always|really|only|(?!(?:his|hers|its|this|yours|theirs|as|us|always)\b)\p{L}{2,}(?:[^s]s|ed)|said|told|went|came|got|left|gave|took|thinks?)\b))/u, PART_OF_DAY = /\b(?:in the (?:morning|afternoon|evening)|after (?:work|school|lunch|dinner)|at (?:lunchtime|night|teatime|noon|midday))\b/i;
function eyes(d: Drafted, a: Against): Eyes { const facts = factsOf(d, a), all = !a.change && ofIt(a), free = !a.looked || all && d.laid.length > 0 && d.laid.every((l) => l.world), folk = a.around.folk, theirs = !a.change && !all && ofTheirOwn(a.asked, folk), on = theirs && ofWhatsOn(a.asked), one_ = theirs && ofSomebody(a.asked, folk), its = on || one_ ? wordsOf(facts.join('\n'), true) : new Set<string>(), stray = (s: string, item = false) => { if (one_ && TOLD_OF.test(s) && !/\?\W*$/.test(s)) { const of = wordsOf(a.asked), w = [...wordsOf(s)].filter((x) => !of.has(x)), had = wordsOf(facts.filter((f) => f !== a.asked).join('\n'), true); if (w.length && !w.some((x) => had.has(x))) return true; } if (!on || !item && !HAPPENS.test(s) && !PART_OF_DAY.test(s) || figuresIn(s).figs.length) return false; const w = [...wordsOf(s)], not = w.filter((x) => !its.has(x)); return w.length > 0 && (HAPPENS.test(s) ? not.length * 2 >= w.length : not.length === w.length); }, open = !MINE.test(a.asked.replace(TO_ME, ' ')), general = free && open && GENERAL.test(a.asked); /* (asked what something is, with nothing of theirs in the question, it's of the world however it's marked) */ return { facts, all: !a.looked && (all || !a.change && !theirs && (!!general && !namesIn(a.asked).length || ofAnybody(a.asked, folk) || ofNobody(a.asked, folk))), known: knownFrom(facts, a.around), around: { ...a.around, asked: a.asked, said: new Set([a.asked, ...a.said ?? []]), ...(!a.change && !ordered(a.asked) ? { news: true } : {}), ...(general ? { general } : {}), ...(LAID_OUT.test(a.asked) ? { weekly: true } : {}), ...(theirs ? { theirs } : {}), ...(free && !theirs && !ordered(a.asked) ? { advice: true } : {}), ...(PLANS.test(a.asked) ? { plans: true } : {}) }, free, stray, asif: free && a.looked, loose: free && open && !namesIn(a.asked).length }; }
/** What's wrong with it, each as it's told to the model. Nothing: it can be shown. */
export function wrongIn(d: Drafted, a: Against): string[] {
  const { facts, known, around, free, loose, all, asif, stray } = eyes(d, a), to = toOther(a.asked), at = (text: string, world: boolean, before?: string, its = false, slip = false, written = false) => amiss(text, facts, { ...around, world, known, ...(its && to ? { to } : {}), ...(written ? { written } : {}), ...(slip ? { slip } : {}), ...(before ? { before } : {}) }), bad: string[] = [];
  if (!d.title) bad.push('it has no title'); else if (d.title.split(/\s+/).length > LONGEST || d.title.length > 64) bad.push('the title is too long: under 7 words'); if (d.title && echoes(d.title, a)) bad.push('the title only says their question again: say the answer'); const not = elsewhere(d.title, a); if (not) bad.push(`“${not}” in the title isn’t in what’s put forward: say the time or day it would be`); for (const s of [d.title, d.figure ?? '']) { const x = awayFrom(s, a); if (x) bad.push(x); }
  const sum = summedWrong(d, a); if (sum) bad.push(`that isn’t the total they asked for. InFlite’s own is: ${sum}`);
  if (a.then && !a.change) { if (onlyDay(d.title, a)) bad.push('the title is only a date, and they asked what they did: say what that was'); for (const s of [d.title, d.figure ?? '', ...sentences(d.says ?? ''), ...d.laid.filter((l) => !own(l, a.held) && l.block.b !== 'wrote').flatMap((l) => piecesOf(l.block))]) { const x = outside(s, a, d.title); if (x) { bad.push(`“${x}” isn’t in ${stretchSaid(a.then, around.clock!.today)}, which is what they asked about. Use what_they_did, and leave out anything from another time`); break; } } }
  bad.push(...at(d.title, free, undefined, false, asif), ...at(d.says ?? '', free, d.title, false, asif), ...at(d.figure ?? '', loose, undefined, false, asif)); for (const l of d.laid) if (!own(l, a.held)) { for (const p of piecesOf(l.block)) bad.push(...at(p, l.world || all || free && l.block.b === 'wrote', undefined, true, !l.world && all && l.block.b !== 'wrote', l.block.b === 'wrote' && !all && TO_ONE(a.asked))); for (const x of l.astray?.values() ?? []) bad.push(`the reason “${x}” isn’t what its number was found to say: give the number it’s from, or leave it out`); }
  // (with nothing looked up, there's nothing to say of their life at all)
  if (free) for (const s of [d.title, ...sentences(d.says ?? ''), ...d.laid.filter((l) => l.block.b === 'words' && !(to && l.world)).flatMap((l) => piecesOf(l.block))]) if (ofTheirs(s, around.general) && untoldBy(s, known, { ...around, world: true }).length) bad.push(LOOK_FIRST);
  const said = [d.title, ...sentences(d.says ?? ''), ...d.laid.filter((l) => l.block.b !== 'wrote' && !own(l, a.held)).flatMap((l) => piecesOf(l.block).flatMap(sentences))]; for (const s of said) if (stray(s)) bad.push(`“${s.slice(0, 80)}” isn’t in what was found`); for (const l of d.laid) if (l.block.b === 'list' && !own(l, a.held)) for (const x of l.block.items) if (stray(x, true)) bad.push(`“${x.slice(0, 80)}” isn’t in what was found`); for (const s of said) if (unmoved(s, a.change)) bad.push(`“${s.slice(0, 80)}” isn’t so: something would change, so say what`);
  for (const s of [...said, d.figure ?? '']) { const x = madeUp(s, a); if (x) { bad.push(`“${x}” is from nowhere. ${NO_TIMES}`); break; } }
  for (const [s, whole] of [[d.title, true], [d.keep ?? '', true], ...said.slice(1).map((s) => [s, false] as const)] as const) { const x = pastIt(s, a.change, a.asked, whole); if (x) bad.push(x); } if (said.some((s) => tooFine(s, a.facts))) bad.push('it isn’t fine today: rain was found, so say when'); for (const s of [...said, ...d.laid.flatMap((l) => l.block.b === 'wrote' && !own(l, a.held) && hardIn(l.block.text, a) || [])]) { const x = unsafe(s, a); if (x) bad.push(`“${x}” can’t be said to somebody who isn’t well: only an easy session, with no hard part in it, or a rest`); }
  const done = said.some((x) => claims(x, a)), mine = [d.title, ...sentences(d.says ?? '')].some(boasts) || d.laid.some((l) => l.block.b !== 'wrote' && !own(l, a.held) && piecesOf(l.block).flatMap(sentences).some((s) => boasted(s, a, l.world || all)));
  if (done && !a.change) bad.push(UNDONE); else if (done) bad.push(CLAIMED); else if (mine && !bad.some((b) => /been done/.test(b))) bad.push(a.change ? 'it says that something’s been done, and nothing is until they press the button' : UNDONE); return [...new Set(bad)].slice(0, 10);
}
/** What's under something it's written that has a name or a figure in it from nowhere. It's theirs to use, so it's shown whole, and never with a hole in it. */
function toCheck(text: string, e: Eyes, world: boolean): string { const all = [...new Set(untoldBy(text, e.known, { ...e.around, world }))].slice(0, 4).map((x) => x.trim()); return all.length ? `${listOf(all)} ${all.length === 1 ? 'isn’t' : 'aren’t'} from anything here, so check ${all.length === 1 ? 'it' : 'them'} first.` : 'Check the times and names in this first.'; }
/** What's left of a block once what's wrong with it has gone. None: nothing worth showing. */
function mendedBlock(l: Laid, fix: (s: string, world: boolean, before?: string, mine?: boolean, slip?: boolean) => string, held: Held, e: Eyes, away: (s: string) => boolean = () => false): Block[] {
  const b = l.block, w = l.world || e.all || e.free && b.b === 'wrote'; if (own(l, held)) return [b]; const slip = !l.world && e.all && b.b !== 'wrote', same = (s: string) => fix(s, w, undefined, false, slip) === s.trim(), one = (x: Block | null) => x ? [x] : [];
  switch (b.b) {
    case 'words': { const text = fix(b.text, w, undefined, false, slip); return one(text ? { ...b, text } : null); }
    case 'wrote': { if (odd(b.text) || !w && sentences(b.text).some((s) => pretends(s) && !e.facts.some((f) => f.includes(s)))) return []; const { title, ...rest } = b, it: Block = { ...rest, ...(title && same(title) ? { title } : {}) }; return !amiss(b.text, e.facts, { ...e.around, world: w, known: e.known, done: true, ...(TO_ONE(e.around.asked ?? '') && !e.all ? { written: true } : {}), ...(w && TO_SOMEONE.test(e.around.asked ?? '') ? { to: true } : {}) }).length ? [it] : [it, { id: `${b.id}-check`, b: 'words', text: toCheck(b.text, { ...e, around: { ...e.around, ...(TO_ONE(e.around.asked ?? '') && !e.all ? { written: true } : {}) } }, w), quiet: true }]; }
    case 'finds': { const items = b.items.flatMap((x) => { const { detail, ...rest } = x; return !same(x.title) || l.astray?.has(x.id) || !x.quote && away(`${x.title}, ${detail ?? ''}`) ? [] : [x.quote || !detail || same(detail) ? x : rest]; }); return one(items.length ? { ...b, items } : null); }
    case 'list': { const items = b.items.filter((x) => same(x) && !e.stray(x, true)), { title, ...rest } = b; return one(items.length ? { ...rest, ...(title && same(title) ? { title } : {}), items } : null); } case 'figures': { const items = b.items.filter((x) => same(`${x.value} ${x.label}`)); return one(items.length ? { ...b, items } : null); }
    case 'table': { const rows = b.rows.filter((r) => same(rowSaid(b.heads, b.rows, r))), { title, ...rest } = b; return one(rows.length && b.heads.every(same) ? { ...rest, ...(title && same(title) ? { title } : {}), rows } : null); } default: return [b];
  }
}
/** What they asked to have added up comes to something else. */
const summedWrong = (d: Drafted, a: Against): string | undefined => a.then && !a.then.each && !a.change ? otherSum(d, a.asked, a.facts) : undefined;
/** It with every sentence that isn't so taken out. `title` is '' when that went. */
export function righted(d: Drafted, a: Against): Drafted {
  // (it's InFlite's own sum, so that's what's shown where another was put)
  const sum = summedWrong(d, a); if (sum) { const { says: _, figure: __, ...rest } = d; d = { ...rest, title: sum }; }
  const e = eyes(d, a), { facts, known, around, free, loose, asif } = e, not = (x: string, world: boolean) => e.stray(x) || barred(x, a, world, d.title), fix = (s: string, world: boolean, before?: string, mine = false, slip = false) => { const t = mended(s, facts, { ...around, world, known, ...(slip ? { slip } : {}), ...(!mine && !before && toOther(a.asked) ? { to: true } : {}), ...(before ? { before } : {}) }), w = world && !mine; return sentences(t).some((x) => not(x, w)) ? t.split('\n').map((l) => sentences(l).filter((x) => !not(x, w)).join(' ')).filter(Boolean).join('\n') : t; }, whole = (s: string, world: boolean) => fix(s, world, undefined, true, asif) === s.trim() ? s : '';
  const title = elsewhere(d.title, a) || onlyDay(d.title, a) || awayFrom(d.title, a) || pastIt(d.title, a.change, a.asked, true) ? '' : whole(d.title, free), says = d.says && fix(d.says, free, d.title, true, asif), figure = d.figure && !awayFrom(d.figure, a) && !madeUp(d.figure, a) ? whole(d.figure, loose) : '', { says: _, figure: __, keep, ...rest } = d;
  return { ...rest, ...(keep && !pastIt(keep, a.change, a.asked, true) && !(a.poorly && saysHard(keep)) ? { keep } : {}), title, ...(says ? { says } : {}), ...(figure ? { figure } : {}), laid: d.laid.filter((l) => !(l.block.b === 'wrote' && !own(l, a.held) && hardIn(l.block.text, a))).flatMap((l) => mendedBlock(l, fix, a.held, e, (s) => !!outside(s, a, d.title)).map((block) => ({ block, world: l.world }))) };
}
/** A message, asked to be written to somebody by name. */
const TO_ONE = (asked: string): boolean => /\b(?:message|e-?mail|text|letter|note|reply|invitation)\b/i.test(asked) && namesIn(asked.replace(/^\W*\p{L}+/u, '')).length > 0;
/** Something short enough for the button, that starts with what it does. */
const buttoned = (s: string | undefined): string | undefined => s && s.length <= 24 && /^\p{Lu}/u.test(cap(s)) && !/[?;:]/.test(s) && !/,/.test(s.replace(/^yes, /i, '')) && !odd(s) ? cap(s) : undefined;
/** What's worth knowing before they say yes, in InFlite's own words, unless it's said in what's shown already. */
const NOTES = 'notes';
export function notesBlock(c: Change): Block | null { const has = flat(JSON.stringify(c.blocks)), left = [...new Set(c.notes ?? [])].filter((n) => !has.includes(flat(n))); return left.length ? { id: NOTES, b: 'words', text: left.join('\n'), quiet: true } : null; }
/** The page's blocks in their order: what would change first, then its own, then what it read if it hasn't shown that. */
export function replyFrom(d: Drafted, o: { change?: Change; held: Held; sources?: readonly Block[]; asked?: string; writing?: boolean }): Reply {
  const mine = d.laid.map((l) => l.block).filter((b) => !o.change?.blocks.some((x) => x.id === b.id)), keep = o.change && (buttoned(d.keep) ?? o.change.keep), at = o.change ? notesBlock(o.change) : null, shown = [...o.change?.blocks ?? [], ...(at ? [at] : []), ...mine], rest = (o.sources ?? []).filter((b) => !shown.some((x) => x.id === b.id)).flatMap((b): Block[] => { if (b.b !== 'finds') return [b]; const has = new Set(shown.flatMap((x) => x.b === 'finds' ? x.items.flatMap((i) => [i.id, ...(i.href ? [i.href] : [])]) : [])), items = b.items.filter((i) => !has.has(i.id) && !has.has(i.href ?? '')); return items.length ? [{ ...b, items }] : []; }).slice(-3);
  const said = [d.title, d.figure, d.says, ...mine.flatMap((b) => b.b === 'words' || b.b === 'wrote' ? [b.text] : b.b === 'figures' ? b.items.map((x) => x.value) : b.b === 'finds' ? b.items.map((x) => `${x.title}, ${x.detail ?? ''}`) : b.b === 'list' ? b.items : [])].filter(Boolean).join('. ');
  // (what's put forward and what was read are InFlite's own, and stay as they are)
  const ours = new Set([...o.change?.blocks ?? [], ...(at ? [at] : []), ...rest, ...o.held.blocks.values()].map((b) => b.id));
  return onceOnly({ title: d.title, ...(d.says ? { says: d.says } : {}), ...(d.figure ? { figure: d.figure } : {}), blocks: relit([...shown, ...rest], said), ...(keep ? { keep } : {}), next: d.next, ...(d.waits ? { waits: true as const } : {}), ...(d.remember ? { remember: d.remember } : {}) }, { ours, misses: o.held.misses, asked: o.asked ?? '', writing: !!o.writing, waits: !!o.change, found: [...o.held.finds.values()] });
}

/* ---- as it's written ---- */
/** What's there so far, read as it is: whole JSON, or JSON that stops in the middle. */
export function soFar(text: string): unknown {
  try { return JSON.parse(text); } catch { /* it's half of one */ } let out = '', inside = false, skip = false; const ends: string[] = []; for (const ch of text) { out += ch; if (skip) { skip = false; continue; } if (inside) { if (ch === '\\') skip = true; else if (ch === '"') inside = false; continue; } if (ch === '"') inside = true; else if (ch === '{') ends.push('}'); else if (ch === '[') ends.push(']'); else if (ch === '}' || ch === ']') ends.pop(); }
  if (skip) out = out.slice(0, -1); if (inside) out += '"'; const close = [...ends].reverse().join(''); for (const t of [out, `${out}null`, out.replace(/,?\s*"[^"]*"\s*:?\s*$/, ''), out.replace(/[,:]\s*$/, '')]) try { return JSON.parse(t + close); } catch { /* the next */ } return undefined;
}
/** (an apostrophe is in the middle of a word as often as it's at the end of what somebody said) */
const lastWord = (s: string) => /(?:[.!?…”)]|(?<![\p{L}\p{N}])’)$/u.test(s) ? s : s.replace(/\s*\S*$/, '');
/** As much of it as is whole and right. The word being written now isn't there until it's finished: half a time is another time. */
export function shownSoFar(text: string, a: Against): Reply | null {
  const raw = soFar(text); if (!raw || typeof raw !== 'object') return null; const r = { ...raw as Raw }, keys = Object.keys(r), last = keys.at(-1); const open = /"(title|says|figure)"\s*:\s*"(?:[^"\\]|\\.)*$/.exec(text)?.[1]; if (open && open === last) r[last] = last === 'figure' ? '' : lastWord(String(r[last] ?? ''));
  if (last === 'blocks') { const all = [...many(r.blocks)], b = all.pop() as Raw | undefined; if (b && typeof b === 'object') { const k = Object.keys(b).at(-1), v = k ? b[k] : undefined; if (k && b.kind && b.about) all.push({ ...b, [k]: k === 'text' || k === 'title' ? lastWord(String(v ?? '')) : Array.isArray(v) ? v.slice(0, -1) : v }); } r.blocks = all; }
  const d = draftOf(r, a.held); if (!d) return null; const now = righted(d, a); if (!now.title && !now.says && !now.figure && !now.laid.length) return null; const so = replyFrom({ ...now, next: [] }, { held: a.held, asked: a.asked, writing: true, ...(a.change ? { change: a.change } : {}) }); return open === 'title' ? { ...so, begun: true } : so;
}

/* ---- without a model ---- */
const rowsOf = (used: Answer['used']): Block[] => used.length ? [{ id: 'used', b: 'finds', items: used.slice(0, 6).map((u) => ({ id: u.id, glyph: /^\/mail/.test(u.href) ? 'mail' : /^\/(?:people)/.test(u.href) ? 'people' : /^\/money/.test(u.href) ? 'money' : /^\/fitness/.test(u.href) ? 'fitness' : /^\/weather/.test(u.href) ? 'cloud' : 'day', tone: /^\/weather/.test(u.href) ? 'rain' as const : /^\/fitness/.test(u.href) ? 'go' as const : /^\/(?:mail|money)/.test(u.href) ? 'sun' as const : 'calm' as const, title: u.title, ...(u.detail ? { detail: u.detail } : {}), href: u.href })) }] : [];
/** A plan's steps as lines of a day. */
const stepRows = (steps: readonly Step[]): Block[] => { const drafts = steps.filter((s) => s.draft), rest = steps.filter((s) => !s.draft); return [...(rest.length ? [{ id: 'steps', b: 'rows' as const, items: rest.map((s) => { const [title, ...more] = s.say.replace(/\.$/, '').split(/, /); return { id: s.id, time: s.when ?? '', title: title!, ...(more.length ? { detail: cap(more.join(', ')) } : {}), new: true as const, ...(s.do === 'remove' ? { off: true as const } : {}) }; }) }] : []), ...drafts.map((s): Block => ({ id: `draft-${s.id}`, b: 'draft', to: /^to (.+?): “/.exec(s.say)?.[1] ?? 'them', text: s.draft!.text, via: s.draft!.via }))]; };
/** As far as its last whole sentence: '' when there isn't one. */
const wholeOf = (s: string): string => /^[\s\S]*[.!?…”](?=\s|$)/.exec(s)?.[0].trim() ?? '';
/** What was written before it was stopped, without the half of a sentence it was in the middle of, and saying that it was. */
export function cutShort(r: Reply, change?: Change): Reply {
  const { says, begun: _, ...rest } = r, on = r.blocks.filter((b) => !change?.blocks.includes(b)), last = on.at(-1), said = says && (last ? says : wholeOf(says)), blocks = r.blocks.flatMap((b) => { if (b !== last || b.b !== 'words' && b.b !== 'wrote') return [b]; const text = b.b === 'words' && b.large ? b.text : wholeOf(b.text); return text ? [{ ...b, text }] : []; });
  return { ...rest, ...(said ? { says: said } : {}), blocks: [...blocks, { id: 'stopped', b: 'words', text: 'Stopped.', quiet: true }], ...(change ? { keep: r.keep ?? change.keep } : {}) };
}
/** What Ask's own rules came to (../talk.ts), as an answer on this page: these are set words, for when there's no model or it's failed. */
export function replyOfTurn(t: Turn): { reply: Reply; change?: Change } {
  const a = t.answer, o = t.offer, all = sentences(a?.say ?? ''), short = all[0] && all[0].length <= 60 ? all[0].replace(/\.$/, '') : '', rest = short ? all.slice(1).join(' ') : a?.say ?? '', change: Change | undefined = o && o.state === 'open' ? { steps: o.steps, blocks: stepRows(o.steps), keep: o.steps.some((s) => s.draft) && o.steps.length === 1 ? 'Keep the draft' : 'Keep it', ...(o.on ? { day: o.on } : {}), notes: o.notes } : undefined;
  const says = [rest, a?.detail, t.foot].filter(Boolean).join(' '), at = change && notesBlock(change), notes: Block[] = at ? [at] : [], next = [...(a?.choices ?? []).map((c) => c.as), ...(t.suggests ?? [])].slice(0, 2);
  return { reply: { title: short || o?.title || t.wrong || 'I couldn’t answer that', ...(says ? { says } : {}), blocks: [...change?.blocks ?? [], ...notes, ...rowsOf(a?.used ?? [])], ...(change ? { keep: change.keep } : {}), next }, ...(change ? { change } : {}) };
}
/** Its day as somewhere on the arc, for look-ups that have only times. */
export const pinAt = (id: string, time: string, glyph: string, more: Partial<Pin> = {}): Pin => ({ id, at: Math.round((Number(time.slice(0, 2)) + Number(time.slice(3, 5)) / 60) * 100) / 100, time, glyph, ...more });
