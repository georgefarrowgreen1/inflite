// What the gold button says. It's the one thing on a page of Ask's that changes or sends anything, so it says what it does: "Put it in at eight, and email Ada". The mind may word it, where its words are
// short, begin with something to do, and are true of what pressing it does. Otherwise it's InFlite's own, worked out from the change itself. Pure.
import { addDays, dayAt, lengthName, listOf, timeAt, weekday, weekdayName } from '../parts/words.ts';
import { daySaid, hourSaid } from '../screens/ask/mind/talk-words.ts';
import type { Change } from '../screens/ask/mind/types.ts';
import { upTo } from './bits.ts';

/** One line of it, cut where there's no more room. */
export const line = (s: string | undefined, most = 300): string => { const t = (s ?? '').replace(/\s+/g, ' ').trim(); return t.length > most ? `${upTo(t, most - 1).trimEnd()}…` : t; };
/** Letters at the most: beside the orb, as it was in the foot from before, and over the line, where it has the whole width. */
export const LABEL = 24, GOLD = 40;

/* ---- the mind's own words for it ---- */
const DOING = /^(?:yes[, ]+)?(?:please )?(?:keep|add|send|move|swap|start|begin|change|put|make|save|remove|delete|cancel|clear|take|tick|mark|write|remind|invite|reply|answer|tell|ask|message|do|set|plan|share|skip|rest|ease|shorten|cut|finish|book|bring|switch|drop|turn|use|have|give|leave|go|meet|try|update|rename|pack|fix|join|say|accept|decline|let|pause|carry|repeat|fit|train|ride|run|stick|undo|restore|spread|split|push|pull|hold|get|buy|ring|call|pick|choose|pin)\b/i;
const SENDS = /\b(?:send|tell|reply|answer|message|invite|ask|write to|email|text|let \S+ know|say)\b/i, TAKES = /\b(?:remove|delete|cancel|clear|take|drop|bin|skip|get rid)\b/i, NEVER = /\b(?:pay|buy|order|book|ring|call)\b/i;
/** Whether keeping it tells somebody something. */
export const sends = (c: Pick<Change, 'steps' | 'blocks' | 'acts'>): boolean => c.steps.some((s) => s.do === 'draft' || s.do === 'rsvp' || s.do === 'settle') || c.blocks.some((b) => b.b === 'draft') || !!c.acts?.some((a) => SENDS.test(a.say));
const takes = (c: Pick<Change, 'steps' | 'acts'>): boolean => c.steps.length > 0 && !c.acts?.length && c.steps.every((s) => s.do === 'remove');
type Of = Pick<Change, 'steps' | 'blocks' | 'acts' | 'keep'>;
/** The mind's, if they may be said of it. Null: they mayn't. */
function theirs(said: string | undefined, c: Of, own: string, most: number): string | null {
  const s = line(said, 200).replace(/[.!…\s]+$/, ''), t = `${s.charAt(0).toUpperCase()}${s.slice(1)}`; if (!t || [...t].length > most || !DOING.test(t) || /[?;\n]|:(?!\d)/.test(t)) return null;
  return SENDS.test(t) !== sends(c) || TAKES.test(t) !== takes(c) && (takes(c) || /\b(?:remove|delete|cancel)\b/i.test(t) && !c.steps.some((x) => x.do === 'remove' || x.do === 'rsvp')) || NEVER.test(t) && !NEVER.test(own) ? null : t;
}
/** What it says in the foot from before: the mind's own words for it, and otherwise the change's own. */
export function labelOf(said: string | undefined, c: Of): string { const own = line(c.keep, 40) || 'Keep it'; return theirs(said, c, own, LABEL - 1) ?? own; }

/* ---- what it does, as InFlite would say it ---- */
type Step = Change['steps'][number]; type Bits = { starts?: string; allDay?: string; type?: string; data?: Record<string, unknown> };
export interface On { today: string; zone: string }
const bits = (s: Step): Bits => (s.do === 'move-session' ? s.args ?? {} : s.do === 'training' ? { starts: (s.training as Bits | undefined)?.starts, allDay: (s.training as { day?: string } | undefined)?.day } : s.item ?? s.patch ?? {}) as Bits;
/** The day a step puts something on, where it puts it anywhere. */
export const dayOfStep = (s: Step, zone: string): string | undefined => { const { starts, allDay } = bits(s); return starts ? dayAt(zone, starts) : allDay; };
/** What it does to each thing. One of a run that's moved this once is a new thing and a gap in the old, and that's one move. */
export function things(c: Pick<Change, 'steps'>): Step[] {
  const by = new Map<string, Step>(), once = new Set(c.steps.flatMap((s) => { const of = s.do === 'create' && bits(s).data?.series; return typeof of === 'string' ? [of] : []; }));
  for (const s of c.steps) { if (s.do === 'draft' || s.do === 'change' && s.target && once.has(s.target) && !bits(s).starts) continue; const id = s.do === 'training' ? s.id : s.item?.id ?? s.target ?? s.id, had = by.get(id); by.set(id, had?.do === 'create' || had && !bits(s).starts ? had : s); } return [...by.values()];
}
interface Told { who: string[]; mail: boolean }
/** Who it writes to, once it's kept, and whether that's all by email. A draft that's only put with the others in Mail isn't sent to anybody. */
export function told(c: Pick<Change, 'blocks' | 'acts'>): Told {
  const its = (c.acts ?? []).flatMap((a): { to: string; via: 'chat' | 'mail' }[] => { const id = /^act~(.+)$/.exec((a as { id?: string }).id ?? '')?.[1], b = id && c.blocks.find((x) => x.b === 'draft' && x.id === `draft~${id}`); return b && b.b === 'draft' ? [b] : id ? [{ to: '', via: 'chat' }] : []; });
  return { who: [...new Set(its.flatMap((b) => b.to.split(/, | and /)).map((x) => x.trim()))], mail: its.length > 0 && its.every((b) => b.via === 'mail') };
}
const COUNT = ['', 'one person', 'two people', 'three people', 'four people', 'five people', 'six people'];
/** “Ben”, “Ben and Ada”, “three people”. */
export const whoSaid = (who: readonly string[]): string => who.some((x) => !x) ? 'them' : who.length < 3 ? listOf([...who]) : COUNT[who.length] ?? `${who.length} people`;

/** Words that would do for anything at all, so they say nothing of this. */
const VAGUE = /^(?:yes|ok(?:ay)?)?[, ]*(?:(?:keep|do|save|use|add|send|make|change|put|go ahead|confirm)(?: (?:it|this|that|them|these|those|both|all)(?: (?:all|in|of (?:it|them)))?)?)?(?: and (?:send|tell)\b.*)?$|^(?:yes, )?(?:keep|save) (?:it|this|that)\b/i;
export const isVague = (label: string): boolean => VAGUE.test(label.trim());
/** “Sunday”, “today”, “on 23 April”: where a day goes after "Put it in". */
const onDay = (day: string, today: string): string => { const d = daySaid(day, today); return /^\d/.test(d) ? `on ${d}` : d; };
function one(s: Step, c: Of & Pick<Change, 'from'>, { today, zone }: On): string | null {
  const { starts, allDay, type, data } = bits(s), at = starts ? hourSaid(minutes(timeAt(zone, starts))) : ''; switch (s.do) {
    case 'remove': return 'Take it out'; case 'restore': return 'Put it back'; case 'rsvp': return s.args?.yes === false ? 'Say no to that' : 'Say yes to that'; case 'settle': return starts || s.args?.starts ? `Tell them it’s ${hourSaid(minutes(timeAt(zone, String(starts ?? s.args?.starts))))}` : 'Tell them which it is';
    case 'create': switch (type) { case 'event': case 'activity': if (data?.series && at) return `Move it to ${at}`; return at ? `Put it in at ${at}` : allDay ? `Put it in ${onDay(allDay, today)}` : null; case 'task': return 'Put it on your list'; case 'document': return 'Keep in Library'; default: return null; }
    case 'change': case 'move-session': {
      if (data?.done === true) return 'Tick it off'; if (data?.paid) return 'Mark it paid'; const to = dayOfStep(s, zone); if (!to) return typeof data?.minutes === 'number' && data.minutes > 0 ? `Make it ${lengthName(data.minutes)}` : null;
      const was = c.from?.find((i) => i.id === s.target), day = was && (was.starts ? dayAt(zone, was.starts) : was.allDay), moves = day !== undefined && day !== to || !at, d = daySaid(to, today); return moves ? was?.starts && at && timeAt(zone, was.starts) !== timeAt(zone, starts!) ? `Move it to ${d} at ${at}` : `Move it to ${d}` : `Move it to ${at}`;
    } default: return null;
  }
}
const minutes = (t: string): number => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
/** InFlite's own words for all of it. */
function does(c: Of & Pick<Change, 'from'>, on: On): string {
  const its = things(c), { who, mail } = told(c), acts = (c.acts ?? []).filter((a) => !(a as { id?: string }).id?.startsWith('act~')), drafts = c.steps.filter((s) => s.do === 'draft').length, n = its.length + acts.length + drafts, own = isVague(c.keep) || [...c.keep].length > GOLD ? null : line(c.keep, GOLD);
  const say = who.length ? whoSaid(who) : ''; if (!n) return say ? `Send to ${say}` : own ?? 'Do this'; const gone = its.length === n && its.every((s) => s.do === 'remove');
  const first = n === 1 ? its[0] ? one(its[0], c, on) ?? own ?? 'Do this' : own ?? (drafts ? 'Keep the draft' : 'Do this') : gone ? n === 2 ? 'Take both out' : 'Take these out' : !say && its.length < n && own ? own : n === 2 ? 'Do both' : 'Do these'; if (!say) return first;
  const and = (a: string, to: string) => `${a}, and ${mail ? 'email' : 'tell'} ${to}`; return [and(first, say), and(first, COUNT[who.length] ?? `${who.length} people`), and(n === 1 ? 'Do this' : n === 2 ? 'Do both' : 'Do these', say)].find((x) => [...x].length <= GOLD) ?? 'Do these, and send them';
}
const WORDED = ['twelve', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven'], DAYED = /\b(mon|tues|wednes|thurs|fri|satur|sun)day\b/gi;
const HOURED = new RegExp(`\\b(\\d{1,2})[:.](\\d{2})\\b|\\b(?:at|to|for|until|till|by) (midday|noon|midnight|${WORDED.join('|')}|\\d{1,2})(?=\\s*(?:[ap]m\\b|$|,| (?:and|on|instead|o[’']clock)\\b))`, 'gi');
/** Whether an hour or a day that's said is one the change is for. Said wrong on the one thing that does it, it would be the worst place to be wrong. What isn't known isn't held against it. */
function isSo(t: string, c: Pick<Change, 'steps' | 'day'>, { zone }: On): boolean {
  const starts = c.steps.flatMap((s) => { const b = bits(s) as Bits & { ends?: string }; return [b.starts, b.ends].flatMap((x) => x ? [minutes(timeAt(zone, x)) % 720] : []); }), days = [...c.steps.map((s) => dayOfStep(s, zone)), c.day].filter((d) => d !== undefined).map((d) => weekdayName(d).toLowerCase());
  if (starts.length) for (const m of t.matchAll(HOURED)) { const w = m[3]?.toLowerCase(), at = m[1] ? Number(m[1]) * 60 + Number(m[2]) : w === 'midday' || w === 'noon' || w === 'midnight' ? 0 : (/^\d/.test(w!) ? Number(w) : WORDED.indexOf(w!)) * 60; if (!starts.includes(at % 720)) return false; }
  return !days.length || [...t.matchAll(DAYED)].every((m) => days.includes(m[0].toLowerCase()));
}
/** A session of theirs taken out so that they can rest, by InFlite's own words for it: “Take it out” would say nothing of why. */
const rests = (c: Change): boolean => c.steps.length === 1 && takes(c) && /^Rest (?:on |today$|tomorrow$)/.test(c.keep);
/** What it says over the line: the mind's own words, where they say what this is and are so, and otherwise what it does. */
export function goldOf(c: Change, said: string | undefined, on: On): string {
  if (rests(c)) return line(c.keep, GOLD);
  const own = does(c, on), t = theirs(said, c, line(c.keep, 40), GOLD), sent = told(c).who.length > 0 || c.steps.some((s) => s.do === 'rsvp' || s.do === 'settle') || !!c.acts?.some((a) => SENDS.test(a.say));
  // (a draft that's only put with the others isn't sent, whatever it's called)
  return t && !isVague(t) && isSo(t, c, on) && !(SENDS.test(t) && !sent && !/\bdraft\b/i.test(t)) ? t : own;
}
/** The first day of the week one's in, to tell whether two are in the same. */
export const weekOf = (day: string): string => addDays(day, 1 - weekday(day));
