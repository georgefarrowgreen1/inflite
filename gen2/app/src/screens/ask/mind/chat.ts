// Somebody only being friendly: "Hey", "Thanks", "How are you?". Nothing's looked up for it and nothing's laid out: they're answered as
// a friend would, in a line or two. A hello has what's left of today with it, from their own diary, and never anything older. Where the
// model can't, or says something that isn't so, InFlite's own words are there.
import type { Block } from '../../../native/parts-mind.ts';
import { dayAt, timeAt } from '../../../parts/words.ts';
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
  [new RegExp(`^(?:${HELLO}${YOU} )?(?:how(?:'s| is| are) (?:you|things|life|it going|you doing|you getting on|tricks)(?: (?:doing|today|going|getting on|then))?|are you (?:ok|okay|well|alright|there|awake)|you (?:ok|okay|alright|there|awake)|what's up|sup|how have you been)$`), 'how'],
  [/^(?:ok |okay |great |perfect |lovely |brilliant |no )*(?:thanks|thank you|thankyou|thx|ta|cheers|much appreciated|you're a star)(?: (?:so much|very much|a lot|loads|again|ask|mate|a million|for (?:that|this|your help|the help|everything)))*$/, 'thanks'],
  [/^(?:ok|okay|cool|nice|nice one|great|good|perfect|lovely|brilliant|wow|ha|haha+|lol|fair enough|good to know|got it|sounds good|i see|right|that's (?:great|good|perfect|lovely|brilliant|better|it|all)|that is (?:great|good|perfect|all))(?: (?:ask|mate|then|that))?$/, 'well'],
  [/^(?:(?:i'm|i am)(?: feeling)?|feeling|i feel) (?:so |really |a bit |very |just |quite )*(?:bored|happy|great|good|fine|ok|okay|excited|lonely|fed up|grumpy|nervous|stressed|sad|down)(?: (?:today|now|right now|this morning|tonight))?$/, 'mood'], [/^(?:talk to me|keep me company|tell me something(?: (?:nice|good|interesting|fun))?|say something(?: (?:nice|funny))?|cheer me up)$/, 'mood'],
];
/** Which it is, or null when they've asked for something. */
export function talkOf(asked: string): Talk | null { const t = bare(asked); return !t || t.length > 60 ? null : SAYS.find(([r]) => r.test(t))?.[1] ?? smallIn(t); }

const SHAPE: Field[] = [{ name: 'title', is: 'text', about: 'what you say back, as you’d say it aloud, under 7 words' }, { name: 'says', is: 'text', may: true, about: 'one short sentence more' }, { name: 'next', is: 'list', may: true, most: 1, about: 'one thing they might well ask you now, in their words' }];
/** What's still to come today, soonest first. */
const left = (all: Placed[], r: Records) => all.filter((m) => m.type !== 'message' && m.type !== 'money' && !m.sealed && !m.past && (m.slot === 'all-day' || m.slot === 'timed' && !!m.at && Date.parse(m.at) > r.clock.now && dayAt(r.clock.zone, m.at) === r.clock.today)).sort((a, b) => (a.at ?? '9').localeCompare(b.at ?? '9'));

export async function chatted(q: Question, of: Talk): Promise<Thought> {
  const { r, brain, signal } = q, k = r.clock, meets = of === 'hello' || of === 'how' || of === 'mood', name = null;
  const [days, sky] = meets ? await Promise.all([soon(r.days(k.today, k.today)), skyOn(r, k.today).catch(() => null)]) : [null, null], ahead = days ? left(momentsOf(days), r) : [], first = ahead.find((m) => m.slot === 'timed'), finds = ahead.slice(0, 3).map((m) => findOf(m, k));
  const lines = meets && days ? [...(ahead.length ? ahead.slice(0, 4).map((m) => lineOf(m, k)) : ['Nothing else is on today.']), ...(sky?.said ? [`${sky.said}, today`] : [])] : [], blocks: Block[] = finds.length ? [{ id: 'today', b: 'finds', items: finds }] : [], out = (t: { title: string; says?: string; next?: string[] }): Thought => ({ reply: { title: t.title, ...(t.says ? { says: t.says } : {}), blocks, next: t.next ?? [] }, finds: [], ...(lines.length ? { facts: lines } : {}), ...(q.change ? { change: q.change } : {}) });
  const a: Against = { facts: [...lines, ...q.known], asked: q.asked, around: { clock: k }, looked: true, held: nothingHeld() }, plain = () => out({ title: of === 'thanks' ? 'Any time' : of === 'mood' ? 'I’m here' : of === 'who' ? 'I’m Ask, in your InFlite' : of === 'how' ? 'All well here' : smallSaid(of, k, name).replace(/\.$/, ''), ...(of === 'who' ? { says: 'I can look things up in it, write things for you, and help you plan.' } : meets && days ? { says: first ? `Next is ${called(first.title)} at ${timeAt(k.zone, first.at!)}.` : ahead.length ? `Today there’s ${called(ahead[0]!.title)}.` : 'Nothing else is on today.' } : {}) });
  for (let i = 0, wrong: { said: string; why: string[] } | undefined; i < 2; i++) {
    const got = await brain.run({ instructions: CHATTING, text: textFor({ asked: q.asked, clock: k, on: '', known: q.known, before: q.before, found: lines, ...(wrong ? { wrong } : {}), most: Math.min(3600, Math.floor(brain.room * 1.2)) }), shape: SHAPE, loose: true, most: 160, signal }).catch(() => null); if (signal.aborted) return { finds: [], stopped: true }; if (!got) break;
    const d = draftOf(got.json, nothingHeld(), got.text); if (!d) break; const said = `${d.title}. ${d.says ?? ''}`, why = [...wrongIn({ ...d, laid: [] }, a), ...(bareSame(d.title, q.asked) && !d.says ? ['that only says what they said: say something back'] : [])];
    if (!why.length) return out({ title: tidied(d.title), ...(d.says ? { says: d.says } : {}), next: d.next.slice(0, 1) }); wrong = { said, why }; if (i) { const x = righted({ ...d, laid: [] }, a), ok = x.title; if (ok) return out({ title: x.title, ...(x.says ? { says: x.says } : {}) }); }
  }
  return plain();
}
const bareSame = (a: string, b: string) => bare(a) === bare(b);
