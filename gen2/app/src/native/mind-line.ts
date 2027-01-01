// The foot of Ask's page: what the one line says, what's in the one row over it, and what's been said so far. InFlite chooses all of it, by rules, and never the model. The app's own page (./mind-paper.ts) and
// the web's (screens/ask/minded.tsx) both have it from here, so they can't come to say different things. Pure.
import { dayAt, monthName, weekdayName } from '../parts/words.ts';
import { HOW } from '../screens/ask/next/on.ts'; import type { HowOn } from '../screens/ask/next/how-types.ts'; import { FINE } from '../screens/ask/next/how-words.ts';
import { asItWas, isStill } from '../screens/ask/mind/talk-back.ts'; import { isSpent, isStale } from '../screens/ask/mind/talk-fresh.ts'; import type { Sending } from '../screens/ask/mind/talk-types.ts'; import { daySaid } from '../screens/ask/mind/talk-words.ts'; import type { Minded } from '../screens/ask/mind/types.ts';
import { GOLD, LABEL, dayOfStep, goldOf, line, things, told, weekOf } from './mind-gold.ts';
import type { Act } from './paper.ts'; import type { Block, SaidSoFar, Saying, Slot } from './parts-mind.ts';

/** What the foot's made from. `of`: the page, and none is Ask's start; `talk`: all of the talk, the oldest first; `waits`: what's waiting for gold somewhere in it; `today`: as 2027-04-16. */
export interface FootSeen {
  of?: Minded; talk: readonly Minded[]; waits?: Minded; sending?: Sending | null; today: string; zone: string;
  /** the app has a camera, and their pictures, to look with */ eyes?: boolean; /** the first names of who they know, for who could be asked. Undefined: not known yet */ people?: readonly string[];
}
/** `says`: what pressing one of them says for them, by its id. The rest are known by name (../native/mind-paper.ts, `Press`). */
export interface Foot { line: Saying; slot?: Slot; next?: Act[]; says: Record<string, string> }

/* ---- what's on the page ---- */
/** What an answer's called once something's been put back (../screens/ask/mind/mind.ts), and the block that says who to ring (../screens/ask/mind/coach-care.ts): a test holds these to what's there. */
export const BACK = 'It’s all back as it was', CARE = 'care-now';
const blocksOf = (m: Minded): Block[] => { const own = m.change?.blocks ?? [], had = new Set(own.map((b) => b.id)), all = [...own, ...(m.reply?.blocks ?? []).filter((b) => !had.has(b.id))]; /* (once a message has gone, there's nothing to be put in it) */ return m.state === 'done' ? all.filter((b) => !/^(?:left|put)~/.test(b.id)) : all; }, pictureOf = (m: Minded) => m.picture ?? m.change?.picture;
/** It's still being thought about, whether or not there are words yet. */
export const isLooking = (m: Minded): boolean => m.state === 'look' || m.state === 'idle' && !m.reply;
export const isCare = (m: Minded): boolean => !!m.reply?.blocks.some((b) => b.id === CARE);
/** A page that's only there to be answered: it asks how they are, it's the one with the two equal ways, before either's pressed, or what they'd asked for waits on their being fine. */
const howIn = (m: Minded): HowOn | undefined => HOW.on && m.state === 'made' && !m.change && m.reply?.title !== BACK && (m.how?.asks || m.how?.rest || m.how?.wants && m.reply?.next.includes(FINE)) ? m.how : undefined;
/** What there is still to press gold for. (one kept, all but a message that was stopped, isn't among them: that's put forward again by its own name) */
const holds = (m: Minded | undefined): m is Minded & { change: NonNullable<Minded['change']> } => !!m?.change && m.state === 'made' && !isCare(m);
/** Its day has gone since it was put forward, so it can't be done now. (a ride that was yesterday, put in today, is only late) */
const isPast = (m: Minded, s: FootSeen): boolean => { const day = m.change?.day; return !!day && day < s.today && dayAt(s.zone, m.at) <= day; };
/** The page it was said on, where this is still about that. */
const beneath = (m: Minded, s: FootSeen): Minded | undefined => m.of && m.of !== m.id && m.sort !== 'on' && m.sort !== 'new' ? s.talk.find((x) => x.id === m.of) : undefined;
/** A message, and nothing else put forward with it. */
const onlyTells = (m: Minded): Extract<Block, { b: 'draft' }>[] => m.change && things(m.change).length ? [] : blocksOf(m).flatMap((b) => b.b === 'draft' ? [b] : []);

/* ---- it isn't here ---- */
const MISSED = /\b(?:can[’']t|cannot|couldn[’']t) find\b|\b(?:I (?:don[’']t|can[’']t|couldn[’']t) (?:know|see(?: (?:it|that|this|them|anything|any of (?:it|that)))?)(?: (?:about|for|on)\b.*)?$)|\bnothing about\b|\bno sign of\b|^nothing here says\b|^nothing was found\b/i, NOT_IT = /\b(?:wrong|clash|reason|problem|trouble|harm|better|a time|a gap|room)\b/i;
const NO_MORE = /^(?:sorry,? )?(?:I (?:can[’']t|cannot|couldn[’']t|don[’']t) (?:find|see|know)(?: (?:it|that|this|them|anything|any of that|anything (?:about|on) (?:it|that|them)|anything for that))?|nothing here says|nothing was found(?: for that)?|no sign of (?:it|that))$/i;
/** It was looked for, and there's nothing: no page of an answer, and somewhere to go on from. */
export function isMissing(m: Minded): boolean {
  const t = m.reply?.title ?? ''; if (m.state !== 'made' || m.change || !m.reply || m.pic || m.first || pictureOf(m) || isCare(m)) return false; if (m.reply.blocks.some((b) => b.b !== 'words' && b.b !== 'finds' && b.b !== 'chips')) return false; const said = t.trim().replace(/[.!]+$/, ''); return (MISSED.test(said) || /^nothing on\b/i.test(said) && !m.day) && !NOT_IT.test(said);
}
/** Its title: “I can't find it”, where that's all that its own says. */
export const missingSaid = (m: Minded): string | undefined => isMissing(m) && NO_MORE.test(m.reply!.title.trim().replace(/[.!]+$/, '')) ? 'I can’t find it' : undefined;
/** Names in what they asked that might be somebody's: whether they are is for who they know to say. */
export const namesIn = (asked: string): string[] => [...new Set([...asked.matchAll(/(?<![\p{L}’'])\p{Lu}[\p{L}-]+/gu)].map((x) => x[0]))];

/* ---- what it's about ---- */
const DAY = /(?:\/day\/|[?&]day=)(\d{4}-\d\d-\d\d)\b/, OWN = /\b(recipe|poem|speech|letter|list)\b/i, COOKS = /\b(?:recipe|cook|cooking|bake|baking)\b/i, THING = /^\/(?:item|note|list|file)\//;
const WEEKDAY = /^(?:mon|tue|wed|thu|fri|sat|sun|today$|[mtwfs]$)/i, PHASE = new Set<unknown>(['base', 'race', 'taper', 'easier']);
/** Its first name, where what it's called is a name: somebody else may have written it, so it's one short word or nothing. */
const nameOf = (who: string): string | undefined => { const w = who.trim().split(/\s+/); return w.length <= 4 && /^\p{Lu}[\p{L}-]{1,13}$/u.test(w[0]!) ? w[0] : undefined; };
/** The day it's about, where there's only one it could be. `several`: what it would do is on more than one. */
function daysOf(m: Minded, s: FootSeen): { day?: string; several?: 'week' | 'far' } {
  const c = m.change, days = c ? [...new Set(things(c).flatMap((x) => dayOfStep(x, s.zone) ?? []))] : []; if (days.length > 1) return { several: new Set(days.map(weekOf)).size === 1 ? 'week' : 'far' }; const day = days[0] ?? m.day ?? c?.day; if (day) return { day };
  const rows = blocksOf(m).flatMap((b) => b.b === 'rows' ? b.items : []), of = (all: readonly { href?: string }[]) => [...new Set(all.flatMap((x) => DAY.exec(x.href ?? '')?.[1] ?? []))], [lit, any] = [of(rows.filter((r) => r.new)), of([...rows, ...m.finds])]; return lit.length === 1 ? { day: lit[0]! } : any.length === 1 ? { day: any[0]! } : {};
}
/** A trip's place, by its own short name. */
function tripOf(m: Minded): string | undefined {
  const t = m.change?.steps.map((x) => x.item as { type?: string; sealed?: boolean; data?: { place?: string } } | undefined).find((i) => i?.type === 'trip'); if (!t) return undefined; if (t.sealed) return 'the trip';
  const at = (t.data?.place ?? '').split(',')[0]!.trim(); return /^\p{Lu}[\p{L}’'-]*(?: \p{Lu}[\p{L}’'-]*)?$/u.test(at) && at.length <= 20 ? at : 'the trip';
}
/** What it read or wrote, where that's what the page is. */
function readOf(m: Minded, s: FootSeen): string | undefined {
  const blocks = blocksOf(m), from = blocks.flatMap((b) => b.b === 'source' ? [b] : []), made = blocks.find((b) => b.b === 'wrote' || b.b === 'list');
  if (from.length && !m.change) { const mail = (b: typeof from[number]) => b.glyph === 'mail' || /^\/mail\//.test(b.href ?? ''); if (from.every(mail)) { const who = new Set(from.map((b) => b.who)), name = who.size === 1 ? nameOf(from[0]!.who) : undefined; return name ? `${name}’s email` : who.size === 1 ? 'the email' : 'the emails'; } const at = from.length === 1 ? /^\/(note|list|file)\//.exec(from[0]!.href ?? '')?.[1] : undefined; return at ? `the ${at}` : undefined; }
  if (!made) return undefined; const asked = COOKS.test(m.asked) ? 'recipe' : OWN.exec(m.asked)?.[1]?.toLowerCase(); if (asked) return `the ${asked}`; /* (“make it shorter” says nothing of what it is, and the page it was said on does) */ const was = beneath(m, s), had = was && blocksOf(was).some((b) => b.b === 'wrote' || b.b === 'list') ? readOf(was, { ...s, talk: s.talk.filter((x) => x.id !== m.id) }) : undefined; return had ?? (made.b === 'wrote' ? 'the note' : 'the list');
}
/** What a page is about, for "Say more about …": the first of these that's sure. In InFlite's words, never the model's and never what somebody else has written. Undefined: there's nothing it could be called for certain, so it isn't. */
export function aboutOfPage(m: Minded | undefined, s: FootSeen): string | undefined { const x = m && named(m, s); return x && x.length <= LABEL && !/sealed/i.test(x) ? x : undefined; }
function named(m: Minded, s: FootSeen): string | undefined {
  if (isCare(m)) return undefined; const under = (): string | undefined => { const w = beneath(m, s); return w && named(w, { ...s, talk: s.talk.filter((x) => x.id !== m.id) }); };
  // (what's in front of them while it looks is the page they said it on, and what it finds meanwhile isn't an answer yet)
  if (isLooking(m)) { const w = m.of ? s.talk.find((x) => x.id === m.of) : undefined; return w && w.id !== m.id ? named(w, { ...s, talk: s.talk.filter((x) => x.id !== m.id) }) : m.pic ? 'the picture' : m.day ? daySaid(m.day, s.today) : undefined; }
  if (m.part && m.state === 'made' || m.unsent && m.state === 'done') return 'the rest'; const notes = onlyTells(m); if (notes.length) return notes.length > 1 ? 'the notes' : notes[0]!.via === 'mail' ? 'the email' : 'the note';
  const p = pictureOf(m); if (m.pic || p?.p === 'photo') return 'the picture'; const trip = tripOf(m); if (trip) return trip; const { day, several } = daysOf(m, s), bars = p?.p === 'bars' ? p.items : undefined; if (several === 'week' || bars?.length === 7 && bars.every((b) => WEEKDAY.test(b.label ?? ''))) return 'the week';
  if (/^\/fitness\b/.test(m.on) && (p?.p === 'line' || bars?.some((b) => PHASE.has(b.ink))) || m.change?.steps.some((x) => x.do === 'training' && (x.training as { what?: string } | undefined)?.what === 'plan')) return 'the plan';
  const reads = p?.p !== 'day' && !blocksOf(m).some((b) => b.b === 'rows') ? readOf(m, s) : undefined; if (reads) return reads; if (day) return daySaid(day, s.today);
  // (a thing's own name is said only where they called it that too, in the same small letters: so it's their word, it isn't a place or a person's name, and it's nothing that was sent to them)
  const found = blocksOf(m).flatMap((b) => b.b === 'finds' ? b.items : []), its = found.length ? found : m.finds, it = its.length === 1 ? its[0]! : undefined, name = it && THING.test(it.href ?? '') && !it.quote ? it.title.trim().toLowerCase() : ''; if (name && name.length <= 14 && /^[\p{L} ]+$/u.test(name) && !/^(?:my|the|a|an|our|your|i|it|no|nothing)\b/.test(name) && new RegExp(`(?<!\\p{L})${name}(?!\\p{L})`, 'u').test(m.asked)) return `the ${name}`;
  const bills = its.filter((f) => f.glyph === 'money' && THING.test(f.href ?? '')); if (bills.length === 1 && /\bbill\b/i.test(m.asked)) return 'the bill'; return under();
}

/* ---- the line ---- */
/** What it's asked them, where it's waiting to be told and there's nothing to keep meanwhile. */
function asksThem(m: Minded): string | undefined {
  if (m.state !== 'made' || !m.reply || m.change || m.first || isCare(m)) return undefined; const last = (t: string | undefined) => (t ?? '').trim().split(/(?<=[.!?…])\s+/).at(-1)!, asks = (t: string) => t.endsWith('?');
  // (one that ends in a quotation mark is somebody else's question, and not Ask's)
  return [last(m.reply.says), last(m.reply.title)].find(asks);
}
const AT = '^(?:(?:and|so|but|or|then|ok|sorry),? )?(?:(?:for|on|at|with|from|to|by) )?', ways = (is: string) => new RegExp(`${AT}(?:${is})\\b`, 'i');
const WAYS: [RegExp, string][] = [[/\bhow are you\b|\bstill (?:got (?:a|the) (?:cold|cough|fever|bug|headache)|feel\w*|unwell|ill|poorly|sore|hurt\w*)\b|\bhow (?:do|are|did) you feel\w*\b|\bare you feeling\b/i, 'how you are'], [ways('how (?:long|many (?:minutes|hours|days|nights|weeks))'), 'how long'], [ways('(?:which|what) (?:days|dates|nights|weekends)'), 'which days'], [ways('what time'), 'what time'], [ways('(?:which|what) (?:day|date|night|weekend)|when'), 'which day'], [ways('who(?:m|[’\']s)?'), 'who'], [ways('where(?:[’\']s)?'), 'where']];
/** They'd say how they are, if they said anything: it's asked them that, or there's only rest for them, so that “I’m fine” is never more than a word away. */
const saysHow = (m: Minded): boolean => { const how = howIn(m); return !!how && !isCare(m) && (!!how.asks || !!how.rest && m.reply!.next.length < 2 && !/\?$/.test(m.reply!.says ?? '')); };
/** “Say more about Saturday”, or “Or say which days” where Ask's asked them something. There's always something, and never the thing's name where it isn't known for certain. */
export function sayingOf(s: FootSeen): Saying {
  const { of: m } = s; if (!m) return { words: 'Ask anything' }; const about = aboutOfPage(m, s), its = about ? { about } : {}, more = 'Say more', or = (what: string): Saying => ({ words: `Or say ${what}`, less: [`Say ${what}`, more], ...its });
  if (saysHow(m)) return or('how you are'); if (isMissing(m)) return or('what you remember'); const q = howIn(m) ? '' : asksThem(m); if (q) return or(WAYS.find(([is]) => is.test(q))?.[1] ?? 'it your own way');
  return about ? { words: `Say more about ${about}`, less: [`More about ${about}`, more], about } : { words: more };
}

/* ---- the row over it ---- */
const short = (label: string) => [...label].length <= LABEL;
/** One or two, where both can be read: a long one goes by itself, and one that's too long for that isn't there. */
const pair = (all: readonly (Act | undefined)[]): Act[] => { const its = all.filter((a): a is Act => !!a && [...a.label].length <= GOLD), first = its[0]; if (!first) return []; const second = its.slice(1).find((a) => short(a.label) && a.id !== first.id && a.label !== first.label); return short(first.label) && second ? [first, second] : [first]; };
const nextOf = (m: Minded): string[] => [...new Set((m.state === 'done' && m.after ? m.after.next : m.reply?.next ?? []).map((x) => line(x)).filter(Boolean))];
/** Two ways that are equal are both there, whatever the day's called: “Rest on Saturday 9 January” is “Rest on Sat 9 January” on its button, and said in full. */
const restOn = (m: Minded, label: string): string => { const day = howIn(m)?.rest?.day; return !day || short(label) || !label.startsWith('Rest ') ? label : `Rest on ${weekdayName(day).slice(0, 3)} ${Number(day.slice(8))} ${monthName(day)}`; };
/** What they might say next, as it's written: what it says is all of it, so one that would have to be cut isn't there. */
function mights(m: Minded): Act[] {
  if (isCare(m) || isLooking(m) || !m.reply) return []; const its = nextOf(m).map((x, i): Act => ({ id: `next:${i}`, label: restOn(m, x) })).filter((a) => [...a.label].length <= GOLD && !(m.reply!.title === BACK && a.label === line(m.asked))), two = its.filter((a) => short(a.label)).slice(0, 2);
  return its[0] && !short(its[0].label) && two.length < 2 ? [its[0]] : two;
}
/** Where what it found is, if that's one place. */
function opens(m: Minded): Act | undefined {
  if (m.change || !m.reply) return undefined; const own = blocksOf(m), from = own.flatMap((b) => b.b === 'source' && b.href ? [b.href] : []), found = own.some((b) => b.b === 'source') ? from : (own.some((b) => b.b === 'finds') ? own.flatMap((b) => b.b === 'finds' ? b.items : []) : m.finds).map((f) => f.href ?? ''), at = new Set(found); if (at.size !== 1 || !own.some((b) => b.b === 'source') && found.length !== 1) return undefined;
  const href = [...at][0]!, is = /^\/(mail|note|list|file|item)\/[^/?#]+/.exec(href)?.[1]; return is ? { id: 'open', label: is === 'mail' ? 'Open the email' : is === 'item' ? 'Open it' : `Open the ${is}`, href } : undefined;
}
/** Somebody who might know, and a way to show it. Only somebody they know, who they named themselves. */
function elsewhere(m: Minded, s: FootSeen): Act[] {
  const names = namesIn(m.asked), know = s.people && new Set(s.people); if (names.length && !know) return []; const who = names.find((n) => know!.has(n)); return [...(who ? [{ id: 'next:ask', label: `Ask ${who}` }] : []), ...(s.eyes ? [{ id: 'eye:photos', label: 'I’ve got a photo' }] : [])];
}
/** “Back to Saturday”, where something's still waiting for gold on another page. */
function backTo(m: Minded | undefined, s: FootSeen): Act | undefined { const w = s.waits; if (!w || w.id === m?.id || !holds(w) || isPast(w, s)) return undefined; const x = aboutOfPage(w, s); /* (to one of the same day, its name says nothing) */ return { id: `was:${w.id}`, label: x && !(m?.reply && aboutOfPage(m, s) === x) ? `Back to ${x}` : 'Back to what’s waiting' }; }
/** One they've gone back to, with what it put forward on it again, where something said since has taken that over. It's there to be used after all, and never by itself: that isn't gold until it's put forward again. */
export const looksBack = (m: Minded, s: Pick<FootSeen, 'talk' | 'waits' | 'today'>): Minded => /* (what a question has put by is for its answer) */ !m.once || HOW.on && m.how?.asks || m.reply?.title === BACK ? m : asItWas(m, isStill(m, s.talk, s.waits, s.today));
/** They've gone back to this one, with others said since. */
const isEarlier = (m: Minded, s: FootSeen): boolean => s.talk.some((x) => x.id === m.id) && s.talk.at(-1)!.id !== m.id;
/** What gold says on this page. Undefined: there's nothing here for it. An earlier page's isn't gold while a later one's waits: there's only ever one that is. */
export function goldHere(m: Minded, s: Pick<FootSeen, 'talk' | 'waits' | 'today' | 'zone'>): string | undefined { return !holds(m) || m.once || isStale(m.wrong) || isSpent(m.wrong) || isPast(m, s) || isEarlier(m, s) && s.waits && s.waits.id !== m.id && holds(s.waits) ? undefined : m.part ? 'Try the rest' : goldOf(m.change, m.reply?.keep, s); }
/** What there is to press, or what it's doing. Undefined: nothing. */
export function slotOf(s: FootSeen): Slot | undefined {
  const { of: m, sending } = s, quiet = (...all: (Act | undefined)[]): Slot | undefined => { const items = pair(all); return items.length ? { s: 'quiet', items } : undefined; };
  // (whichever page they're at: it can be stopped for only ten seconds, so they never have to go and find it)
  if (sending) return { s: 'doing', words: sending.to ? `Sending to ${line(sending.to, 40)}` : 'Sending it', stop: 'stop', till: sending.till };
  if (!m) { const last = s.waits ?? s.talk.at(-1), x = last && aboutOfPage(last, s); return last ? quiet({ id: 'carry', label: x ? `Carry on with ${x}` : 'Carry on where you were' }) : undefined; }
  if (m.state === 'busy') return m.undo ? { s: 'doing', words: m.unsent ? 'One moment' : 'Putting it back' } : m.change ? { s: 'gold', id: 'keep', label: 'Keeping', going: true } : { s: 'doing', words: line(m.busy, 60) || 'One moment' };
  if (isLooking(m)) return { s: 'doing', words: line(m.busy, 60) || (m.reply ? 'Writing it down' : 'Having a think'), stop: 'stop' };
  const back = backTo(m, s), again = m.asked || m.pic; if (!m.reply) return quiet(again ? { id: 'again', label: 'Try again' } : undefined, back); if (isCare(m)) return undefined;
  // (one of these that they've gone back to would be answering something that's gone by)
  if (howIn(m)) return isEarlier(m, s) ? quiet(back) : quiet(...mights(m));
  const gold = goldHere(m, s); if (gold) return { s: 'gold', id: 'keep', label: gold };
  if (m.state === 'done') { const put = m.undo ? { id: 'undo', label: 'Put it back' } : undefined, to = m.unsent?.to, send = to && `Send it to ${to}`; return quiet(put, ...(to ? [{ id: 'keep', label: short(send!) ? send! : 'Send it now' }] : mights(m))); }
  if (holds(m) && isSpent(m.wrong)) return quiet(back, ...mights(m)); if (holds(m) && isStale(m.wrong)) return quiet(again ? { id: 'again', label: 'Ask again' } : undefined, back);
  if (m.reply.title === BACK) return quiet((m.once ? isStill(m, s.talk, s.waits, s.today) : again && (!m.sort || m.sort === 'new')) ? { id: 'again', label: 'Do it after all' } : undefined, back, ...mights(m)); if (holds(m) && !isPast(m, s)) return quiet({ id: 'use', label: 'Use this one' }, back);
  const own = isMissing(m) ? elsewhere(m, s) : [opens(m), ...mights(m)]; return quiet(back, ...own);
}
/** All of the foot. `next`: what they might say, over the keyboard until the first letter. */
export function footOf(s: FootSeen): Foot {
  const { of: m } = s, slot = slotOf(s), all = m ? nextOf(m) : [], might = m && m.state !== 'busy' && !(howIn(m) && isEarlier(m, s)) ? pair(mights(m)) : [], says: Record<string, string> = {}; for (const a of [...(slot?.s === 'quiet' ? slot.items : []), ...might]) if (a.id === 'next:ask') says[a.id] = `${a.label} about it`; else if (a.id.startsWith('next:')) says[a.id] = all[Number(a.id.slice(5))] ?? a.label;
  return { line: sayingOf(s), ...(slot ? { slot } : {}), ...(might.length ? { next: might } : {}), says };
}

/* ---- what's been said ---- */
const ROWS = 40, ASKED = 80, TITLE = 60;
/** What came of it, in a line: a message by its own first words, so that it can be told from the next one. */
function cameTo(m: Minded): string {
  if (!m.reply) return 'That didn’t work'; const note = onlyTells(m)[0], first = note && /^[\s\S]*?[.!?](?=\s|$)|^[\s\S]+/.exec(note.text.trim())?.[0]; return first ? line(first, TITLE).replace(/\.$/, '') : line(missingSaid(m) ?? (m.reply.title.trim() || m.reply.figure), TITLE) || 'That was stopped';
}
/** All that's been said, from the second thing on. What's still being thought about isn't among it yet. */
export function saidOf(s: FootSeen): SaidSoFar | undefined {
  const all = s.talk.filter((m) => !isLooking(m)), here = s.of && isLooking(s.of) ? s.of.of : s.of?.id; if (all.length < 2) return undefined; const x = aboutOfPage(all[0], s), title = x ? `${x.charAt(0).toUpperCase()}${x.slice(1)}` : 'This talk';
  const rows = all.slice(-ROWS).map((m): SaidSoFar['rows'][number] => { const waits = !!m.unsent || holds(m) && told(m.change).who.length > 0; return { id: `was:${m.id}`, asked: line(m.asked, ASKED) || (m.pic ? 'A picture' : line(m.pressed, ASKED) || 'What InFlite offered'), title: cameTo(m), ...(waits ? { mark: 'unsent' as const } : m.state === 'done' ? { mark: 'kept' as const } : {}), ...(m.id === here ? { on: true as const } : {}) }; });
  return { title, rows, fresh: { id: 'new', label: 'Start something new' } };
}
