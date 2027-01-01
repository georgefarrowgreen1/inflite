// Which kind of thing a question wants to be told: yes or no, a day, an hour, how long, how long there is to go, how old, where, who, or something else that only its words say. It's read from the little words that a question's made of and from nothing else, so that no phrasing is listed here, and none is to be.
// And which kinds each of InFlite's own lines tells, so that a page comes first only where it says what was asked for, and otherwise it's only what was found (./page.ts). Pure.
import { makerOf, type Line } from './lines.ts';
import type { DayIn } from './lines-day.ts';
import type { Way } from './sort.ts';

/** `when`: a day, and the hour where there is one. `left`: how long there is to go. `what`: one of some other sort, or some of them. */
export type Kind = 'yes' | 'when' | 'day' | 'time' | 'long' | 'left' | 'age' | 'where' | 'who' | 'what';
/** The helping words that a question to be told yes or no begins with. */
export const HELPS = '(?:is|are|am|was|were|do|does|did|have|has|had|can|could|will|would|should|shall|may|might|must)(?:n[’\']?t)?', NOW_LEFT = /\b(?:until|till?|before|to go|left)\b/i;
/** One for each thing that's asked, in the order they're asked in. None: nothing's asked by its form (“dentist?”), and whatever's known of it is what's wanted. */
export function kindsIn(said: string): Kind[] {
  const s = ` ${said.replace(/’/g, "'")} `, out: Kind[] = [], all = [...s.matchAll(/(?<![\p{L}'])(when|whereabouts|where|whose|who|how|what|which|why)(?![\p{L}])/giu)];
  for (const [n, m] of all.entries()) {
    const w = m[1]!.toLowerCase(), rest = s.slice(m.index + w.length, all[n + 1]?.index ?? s.length), next = /^(?:'s)?\s+(\p{L}+)(?:\s+(\p{L}+))?/iu.exec(rest), one = (next?.[1] ?? '').toLowerCase();
    // (“let me know when it starts, and who's coming” asks both, and “when I get back” in the middle of another asks nothing)
    if (w === 'when' && n > 0 && !/(?:\band|[,;&?])\s*$/i.test(s.slice(0, m.index))) continue;
    out.push(w === 'when' ? 'when' : w.startsWith('where') ? 'where' : w === 'who' || w === 'whose' ? 'who' : w === 'how' ? one === 'old' ? 'age' : one === 'long' ? NOW_LEFT.test(rest) ? 'left' : 'long' : /^(?:many|much)$/.test(one) ? /^(?:minute|hour|day|night|week|month|year)s?$/i.test(next?.[2] ?? '') ? NOW_LEFT.test(rest) ? 'left' : 'long' : NOW_LEFT.test(rest) && /\b(?:until|till?)\b/i.test(rest) ? 'left' : 'what' : 'what' : /^(?:time|hour)$/.test(one) ? 'time' : /^(?:day|date)$/.test(one) ? 'day' : one === 'age' ? 'age' : 'what');
  }
  if (out.length) return [...new Set(out)]; return new RegExp(`^\\W*(?:(?:so|and|but|or|also|then) )*${HELPS}\\s|[,;:.!?–—]\\s*(?:(?:so|and|but|or) )?${HELPS}\\s|(?<![\\p{L}'])${HELPS} (?:i|we|it|there)(?![\\p{L}])`, 'iu').test(s) ? ['yes'] : [];
}

/* ---- which sort goes with which ---- */
/** What each sort may be asked as. One that's picked for a question that doesn't ask for any of these was picked wrong, whoever by, and how it's put is gone by instead. */
const AS: Record<Exclude<Way, 'all'>, readonly Kind[]> = { when: ['when', 'day', 'time', 'yes'], where: ['where'], long: ['long', 'yes'], who: ['who', 'yes'], until: ['left', 'long'], leave: ['when', 'time', 'left', 'yes'], then: ['what', 'yes', 'when', 'time', 'who', 'where'], two: ['yes', 'when', 'day', 'time', 'long', 'left', 'age', 'where', 'who', 'what'], seen: ['when', 'day', 'time', 'where', 'who', 'what', 'yes', 'left'], age: ['age', 'when', 'day', 'left', 'yes', 'what'], day: ['what', 'yes', 'who', 'when', 'time', 'where', 'long', 'left'], free: ['yes', 'when', 'time', 'what', 'day', 'long', 'left'], todo: ['what', 'yes', 'when', 'day', 'who', 'left'], fits: ['yes', 'when', 'time', 'what', 'where'], next: ['what', 'when', 'time', 'day', 'yes', 'who', 'where', 'left'] };
export const goes = (w: Way, kinds: readonly Kind[]): boolean => w === 'all' || !kinds.length || kinds.some((k) => AS[w].includes(k));
/** What a page of one thing leads with, by what was asked for. None: when it is, as that's what most is asked of anything. */
export const leadOf = (kinds: readonly Kind[]): Way | undefined => kinds.map((k) => ({ where: 'where', long: 'long', left: 'until', who: 'who' } as Partial<Record<Kind, Way>>)[k]).find((x) => x && !kinds.some((k) => k === 'when' || k === 'day' || k === 'time'));

/* ---- what's in it that says more ---- */
/** The words that only hold a question together, whatever it's of: what goes before a name, who it is that's asking, the helping words, where and when something's put, and what anything at all does. They're the closed ones of the language: no more are ever made, and none is to be added so that a question's answered. Whatever isn't one of these says more than was read (“the best”, “early”, “before”). */
const HOLDING = new Set('a an the this that these those anything something nothing everything anyone anybody someone somebody everyone everybody my our your his her their its i we me us it there here any some and or but so also then to of on in at for with from by about do does did is are am was were be been being have has had having will would shall should can could may might must s re ve ll d m t not n got get go going come coming take takes need needs still yet already ever please when where whereabouts who whose whom how what which why day date time hour next again'.split(' ')), COUNTED = /^(?:long|old|many|much|last|lasts|until|till?|before|left|minutes?|hours?|days?|nights?|weeks?|months?|years?|age)$/;
/** What's in it besides. `rest`: what's left with the names, the days and the hours out of it. */
export function more(rest: string, kinds: readonly Kind[], two: boolean, names: readonly string[] = []): string[] { const count = kinds.some((k) => k === 'long' || k === 'left'), /* (how old somebody is next year isn't how old they are) */ aged = kinds.includes('age'); return (rest.toLowerCase().replace(/[’']/g, ' ').match(/[\p{L}\p{N}]+/gu) ?? []).filter((w) => !HOLDING.has(w) && !names.includes(w) && !(count && COUNTED.test(w)) && !(aged && /^(?:old|age)$/.test(w)) && !(two && /^(?:first|between|both|apart)$/.test(w))); }

/** All that what has hours does by them. Whatever else it's asked that something does, or they do about it (“open”, “park”, “pay”), is no more in its hours than in its name. */
export const BEGINS = /^(?:start|begin|finish|end)(?:s|n?ing|ed)?$/;
/** Of how long something's been going on for, and not of how long it is: “how long have I been at the match”. */
export const soFar = (said: string): boolean => /\bhow (?:long|many)\b[^.?!]*?(?:\b(?:have|has)\b|[’'](?:s|ve)\b)[^.?!]*\bbeen\b/i.test(said);

/* ---- what a line tells ---- */
const WHEN: readonly Kind[] = ['when', 'day', 'time'], DAY: readonly Kind[] = ['when', 'day'];
/** By its maker. What isn't here only says something beside what was asked, or that it isn't known. Of a thing that was asked about with a day, or that's to do, when it is says yes or no as well (`x`). */
export function tells(l: Line, x: DayIn): readonly Kind[] {
  const id = makerOf(l), t = x.it, when = (): readonly Kind[] => [...(t?.at || t?.todo ? WHEN : DAY), ...(x.ask.days || t?.todo || t?.now || t?.binned || t?.maybe || x.ask.which ? ['yes' as const] : []), /* (“what's the next open day”: with nothing else asked of it, when it is is what it is) */ ...(!x.ask.unsure ? ['what' as const] : [])];
  if (/^(?:itWhen|itWhenOnly|itIs)$/.test(id)) return t?.todo && !t.day && !t.done ? ['yes'] : when(); if (/^(?:itOff|itElse|itOpen|itDone|itBin|itMay)$/.test(id)) return id === 'itDone' ? ['yes', ...WHEN] : id === 'itOpen' ? ['yes'] : ['yes', ...WHEN];
  if (id === 'itWhere' || id === 'oneWhere') return t?.where ? ['where'] : []; if (id === 'itLong' || id === 'oneLong') return t?.long ?? x.of.lasts ? ['long'] : []; if (id === 'itWho' || id === 'oneWho') return t?.who.length ? ['who'] : []; if (id === 'itAlso') return [...(x.ask.parts?.includes('where') && t?.where ? ['where' as const] : []), ...(x.ask.parts?.includes('long') && (t?.long ?? x.of.lasts) ? ['long' as const] : []), ...(x.ask.parts?.includes('who') && t?.who.length ? ['who' as const] : [])];
  if (/^(?:day(?!Span)|next|uLate|uFirst|uNext|uThen|uWeek|uOn)/.test(id) || /^week(?!Not|Free)/.test(id)) return ['what', 'yes', ...(/^next(?!None)/.test(id) ? WHEN : [])]; if (/^(?:weekNot|weekFree|free|busy|fits)/.test(id)) return ['yes', ...(id.startsWith('free') ? WHEN : []), /* (what's on at an hour is whatever keeps them from being free then, or nothing) */ ...(x.ask.time ? ['what' as const] : [])];
  return ({ itSoFar: ['long'], itNoDay: WHEN, itRound: WHEN, bothMay: [...WHEN, 'yes', 'what', 'long', 'left'], bothWhen: ['when', 'day', 'what'], bothEnds: WHEN, daySpan: WHEN, itUntil: ['left', 'long'], itLeave: ['when', 'time'], itThen: ['what', 'yes'], whoSeen: DAY, whoSeenOnly: DAY, whoAt: ['time'], whoAge: ['age'], whoThen: ['age'], whoBorn: DAY, whoGap: ['left'], oneWhen: WHEN, oneDay: DAY, uWhen: WHEN, uSpan: WHEN, withAt: WHEN, withWas: WHEN, untilDays: ['left', 'long'], untilWeeks: ['left', 'long'], untilNow: ['left', 'long'], uDate: WHEN, uUntilAt: ['when', 'time'], leaveAt: ['when', 'time'], leaveBy: ['when', 'time'], uLeave: WHEN, /* (that it isn't known is the whole of the answer: nobody else can know it) */ uNowhere: ['when', 'time', 'left'], itNotThen: ['when', 'time', 'left'], ageWhen: DAY, ageNow: ['age', 'when', 'day'], ageToday: ['age', 'when', 'day'], ageDay: DAY, ageNext: ['who', 'when', 'day', 'what'], uToGo: ['left'], between: ['long', 'left'], bothGap: ['long', 'left'], bothFirst: ['what', 'when', 'day'], bothThen: ['long', 'left', 'when', 'day'], bothLap: ['yes'], bothDay: DAY, bothAt: ['when', 'time'], todoNone: ['what', 'yes'], todoLate: ['what', 'yes'], todoOne: ['what', 'yes'], todoCount: ['what', 'yes'] } as Record<string, readonly Kind[]>)[id] ?? [];
}
/** What's large, or the line under it, is of each kind that was asked for. */
export const answers = (kinds: readonly Kind[], title: Line, under: Line | undefined, x: DayIn): boolean => { const all = new Set([...tells(title, x), ...(under ? tells(under, x) : [])]); return kinds.every((k) => all.has(k)); };
