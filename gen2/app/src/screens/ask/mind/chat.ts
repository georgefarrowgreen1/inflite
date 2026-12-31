// Somebody only being friendly: "Hey", "Thanks", "How are you?". Nothing's looked up for it and nothing's laid out: they're answered as
// a friend would, in a line or two. A hello has what's left of today with it, from their own diary, and never anything older. Where the
// model can't, or says something that isn't so, InFlite's own words are there.
import type { Block } from '../../../native/parts-mind.ts';
import { addDays, dayAt, dayShort, timeAt } from '../../../parts/words.ts';
import { cutTo } from './brain.ts';
import { momentsOf, type Placed, type Records } from '../records.ts';
import { smallIn, smallSaid, type Small } from '../small.ts';
import { tidied } from './check.ts';
import { called, skyOn } from './change.ts';
import { soon } from './coach-reads.ts';
import { findOf, lineOf } from './looks-day.ts';
import { draftOf, nothingHeld, righted, wrongIn, type Against } from './reply.ts';
import type { Field } from './types.ts';
import type { Question, Thought } from './thinking.ts';
import { CHATTING, textFor } from './words.ts';

export type Talk = Small | 'thanks' | 'mood';
/** What's said to anybody, with nothing asked in it. */
const bare = (s: string) => s.replace(/\p{Extended_Pictographic}|\uFE0F|\u200D/gu, '').toLowerCase().replace(/[’‘]/g, "'").replace(/[.!?,…]+/g, ' ').replace(/\s+/g, ' ').trim(), HELLO = '(?:hi+|hello+|hey+|heya|hiya|yo|ey up|alright|morning|afternoon|evening|good (?:morning|afternoon|evening)|happy (?:new year|christmas|birthday)|merry christmas)', YOU = '(?: (?:there|ask|inflite|mate|again|you|to you|both|all|everyone))*';
const SAYS: readonly (readonly [RegExp, Talk])[] = [
  [new RegExp(`^${HELLO}(?: ${HELLO})?${YOU}(?: (?:just )?(?:checking in|saying (?:hi|hello)))?$`), 'hello'], [/^(?:just )?(?:checking in|saying (?:hi|hello))$/, 'hello'],
  [new RegExp(`^(?:${HELLO}${YOU} )?(?:how(?:'s| is| are) (?:you|things|life|it going|you doing|you getting on|tricks)(?: (?:doing|today|going|getting on|then))?|are you (?:ok|okay|well|alright|there|awake)|you (?:ok|okay|alright|there|awake)|what's up|sup|how have you been|what(?:'s| is) (?:next|new|happening|on|planned|coming up)(?: today| tomorrow)? (?:for|with) you(?: (?:today|tomorrow|then|next))?|what (?:are you|have you been) (?:doing|up to)(?: (?:today|tomorrow|tonight|now|later|next|then|this week|at the weekend))?|what are your plans(?: (?:for )?(?:today|tomorrow|tonight|later|the weekend|the week|next week|new year))?|how was your (?:day|night|week|weekend|morning|christmas|new year))$`), 'how'],
  [/^(?:ok |okay |great |perfect |lovely |brilliant |no )*(?:thanks|thank you|thankyou|thx|ta|cheers|much appreciated|you're a star)(?: (?:so much|very much|a lot|loads|again|ask|mate|a million|for (?:that|this|your help|the help|everything)))*$/, 'thanks'],
  [/^(?:ok|okay|cool|nice|nice one|great|good|perfect|lovely|brilliant|wow|ha|haha+|lol|fair enough|good to know|got it|sounds good|i see|right|that's (?:great|good|perfect|lovely|brilliant|better|it|all)|that is (?:great|good|perfect|all))(?: (?:ask|mate|then|that))?$/, 'well'],
  [/^(?:(?:i'm|i am)(?: feeling)?|feeling|i feel) (?:so |really |a bit |very |just |quite )*(?:bored|happy|great|good|fine|ok|okay|excited|lonely|fed up|grumpy|nervous|stressed|sad|down)(?: (?:today|now|right now|this morning|tonight))?$/, 'mood'], [/^(?:talk to me|keep me company|tell me something(?: (?:nice|good|interesting|fun))?|say something(?: (?:nice|funny))?|cheer me up)$/, 'mood'],
];
/** Which it is, or null when they've asked for something. */
export function talkOf(asked: string): Talk | null { const t = bare(asked); return !t || t.length > 60 ? null : SAYS.find(([r]) => r.test(t))?.[1] ?? smallIn(t); }

/** "What's next?" is of their own diary, and there's one right answer to it, so it's read off and never thought up. */
const NEXT = /^(?:so |ok |okay |right |hey |and )*what(?:'s| is| have i got| do i have)(?: on| up| coming)?(?: up)? next(?: (?:for me|today|then|on my (?:calendar|diary)|in my (?:calendar|diary)))*$|^what(?:'s| is) coming up(?: (?:for me|today|next))*$/;
export const asksNext = (asked: string): boolean => NEXT.test(bare(asked));
export async function nextUp(q: Question): Promise<Thought | null> {
  const { r } = q, k = r.clock, days = await soon(r.days(k.today, addDays(k.today, 7))); if (!days) return null;
  // (what's for the whole of a day is next as much as anything with a time. Today's comes after what has one, as that can't wait)
  const seen = new Set<string>(), whole = (m: Placed) => m.slot === 'all-day', all = momentsOf(days).filter((m) => (whole(m) || m.slot === 'timed' && !!m.at && Date.parse(m.at) > k.now) && !m.past && !m.sealed && m.type !== 'message' && m.type !== 'money').sort((a, b) => a.day < b.day ? -1 : a.day > b.day ? 1 : whole(a) !== whole(b) ? whole(a) === (a.day === k.today) ? 1 : -1 : (a.at ?? '').localeCompare(b.at ?? '')).filter((m) => { const id = m.item && whole(m) ? m.item : m.id; return !seen.has(id) && !!seen.add(id); }), [first, then] = all;
  if (!first) return { reply: { title: 'Nothing’s on this week', says: 'There’s nothing in your diary for the next seven days.', blocks: [], next: [] }, finds: [] };
  const at = (m: Placed) => { const on = dayShort(m.day, k.today).replace(/^T(?=o)/, 't'); return whole(m) ? `, ${on}` : ` at ${timeAt(k.zone, m.at!)}${m.day === k.today ? '' : `, ${on}`}`; };
  return { reply: { title: `${cutTo(called(first.title), 48)}${at(first)}`, ...(then ? { says: `After that it’s ${called(then.title)}${at(then)}.` } : {}), blocks: [{ id: 'next', b: 'finds', items: all.slice(0, 3).map((m) => findOf(m, k)) }], next: [] }, finds: [], facts: all.slice(0, 3).map((m) => lineOf(m, k)) };
}

const SHAPE: Field[] = [{ name: 'title', is: 'text', about: 'what you say back, as you’d say it aloud, under 7 words' }, { name: 'says', is: 'text', may: true, about: 'one short sentence more' }, { name: 'next', is: 'list', may: true, most: 1, about: 'one thing they might well ask you now, in their words' }];
/** What's still to come today, soonest first. */
const left = (all: Placed[], r: Records) => all.filter((m) => m.type !== 'message' && m.type !== 'money' && !m.sealed && !m.past && (m.slot === 'all-day' || m.slot === 'timed' && !!m.at && Date.parse(m.at) > r.clock.now && dayAt(r.clock.zone, m.at) === r.clock.today)).sort((a, b) => (a.at ?? '9').localeCompare(b.at ?? '9'));

export async function chatted(q: Question, of: Talk): Promise<Thought> {
  const { r, brain, signal } = q, k = r.clock, meets = of === 'hello' || of === 'how' || of === 'mood', name = null;
  const [days, sky] = meets ? await Promise.all([soon(r.days(k.today, k.today)), skyOn(r, k.today).catch(() => null)]) : [null, null], ahead = days ? left(momentsOf(days), r) : [], first = ahead.find((m) => m.slot === 'timed'), finds = ahead.slice(0, 3).map((m) => findOf(m, k));
  const lines = meets && days ? [...(ahead.length ? ahead.slice(0, 4).map((m) => lineOf(m, k)) : ['Nothing else is on today.']), ...(sky?.said ? [`${sky.said}, today`] : [])] : [], blocks: Block[] = finds.length ? [{ id: 'today', b: 'finds', items: finds }] : [], out = (t: { title: string; says?: string; next?: string[] }): Thought => ({ reply: { title: t.title, ...(t.says ? { says: t.says } : {}), blocks, next: t.next ?? [] }, finds: [], ...(lines.length ? { facts: lines } : {}) });
  const a: Against = { facts: [...lines, ...q.known], asked: q.asked, around: { clock: k }, looked: true, held: nothingHeld() }, plain = () => out({ title: of === 'thanks' ? 'Any time' : of === 'mood' ? 'I’m here' : of === 'who' ? 'I’m Ask, in your InFlite' : of === 'how' ? 'All well here' : smallSaid(of, k, name).replace(/\.$/, ''), ...(of === 'who' ? { says: 'I can look things up in it, write things for you, and help you plan.' } : meets && days ? { says: first ? `Next is ${called(first.title)} at ${timeAt(k.zone, first.at!)}.` : ahead.length ? `Today there’s ${called(ahead[0]!.title)}.` : 'Nothing else is on today.' } : {}) });
  for (let i = 0, wrong: { said: string; why: string[] } | undefined; i < 2; i++) {
    const got = await brain.run({ instructions: CHATTING, text: textFor({ asked: q.asked, clock: k, on: '', known: q.known, before: q.before, found: lines, ...(wrong ? { wrong } : {}), most: Math.min(3600, Math.floor(brain.room * 1.2)) }), shape: SHAPE, loose: true, most: 160, signal }).catch(() => null); if (signal.aborted) return { finds: [], stopped: true }; if (!got) break;
    const d = draftOf(got.json, nothingHeld(), got.text); if (!d) break; const said = `${d.title}. ${d.says ?? ''}`, why = [...wrongIn({ ...d, laid: [] }, a), ...(bareSame(d.title, q.asked) && !d.says ? ['that only says what they said: say something back'] : [])];
    if (!why.length) return out({ title: tidied(d.title), ...(d.says ? { says: d.says } : {}), next: d.next.slice(0, 1) }); wrong = { said, why }; if (i) { const x = righted({ ...d, laid: [] }, a), ok = x.title; if (ok) return out({ title: x.title, ...(x.says ? { says: x.says } : {}) }); }
  }
  return plain();
}
const bareSame = (a: string, b: string) => bare(a) === bare(b);
