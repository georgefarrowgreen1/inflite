// What someone's writing, or was sent, that InFlite can help with: a plan with a day to it, times to be found, something promised, and whether they're
// free. It's read here, on this device, as it's written: no words go anywhere for it. Pure. It says nothing sooner than it guesses.
import type { GlyphName } from '@inflite/ui';
import { readWhen, type Clock, type When } from '../screens/ask/when.ts';
import { addDays, dateName, instantOn, isDay } from './words.ts';

/** `outdoors`: worth knowing whether it'll be dry. `at`: when it usually is, to find times near. */
export interface Doing { title: string; glyph: GlyphName; outdoors?: true; minutes: number; at: string }
export interface Slot { starts: string; ends?: string }
export type Spot = { kind: 'plan'; doing: Doing; day: string; until?: string; time?: string; starts?: string; ends?: string; place?: string }
  | { kind: 'times'; doing: Doing; from: string; to: string; /** "next week" */ name: string; place?: string }
  | { kind: 'todo'; title: string; day: string; due: string };

const HOUR = 36e5, does = (title: string, glyph: GlyphName, minutes: number, at: string, outdoors?: true): Doing => ({ title, glyph, minutes, at, ...(outdoors && { outdoors }) });
// (the first of these that's in the words is what it is, so what says more comes before what says less)
const DOING: [RegExp, Doing][] = [
  [/\b(?:bike rides?|rides?|cycl(?:e|ing)|spin)\b/i, does('Ride', 'bike', 120, '09:30', true)], [/\bpark ?run\b/i, does('Parkrun', 'shoes', 60, '09:00', true)], [/\b(?:go(?:ing)? (?:for )?a? ?run(?:ning)?|for a run|a run|jog(?:ging)?|trail run)\b/i, does('Run', 'shoes', 60, '09:30', true)],
  [/\b(?:hik(?:e|ing))\b/i, does('Hike', 'shoes', 180, '10:00', true)], [/\b(?:walks?|stroll)\b/i, does('Walk', 'shoes', 90, '10:30', true)], [/\bswim(?:ming)?\b/i, does('Swim', 'waves', 60, '10:00')], [/\b(?:picnic)\b/i, does('Picnic', 'sun', 120, '12:30', true)], [/\b(?:barbecue|bbq)\b/i, does('Barbecue', 'sun', 180, '13:00', true)],
  [/\bbreakfast\b/i, does('Breakfast', 'calendar', 60, '09:00')], [/\bbrunch\b/i, does('Brunch', 'calendar', 90, '11:00')], [/\blunch\b/i, does('Lunch', 'calendar', 90, '12:30')], [/\b(?:dinner|supper)\b/i, does('Dinner', 'calendar', 120, '19:00')], [/\b(?:afternoon tea)\b/i, does('Afternoon tea', 'calendar', 90, '15:30')],
  [/\bcoffee\b/i, does('Coffee', 'calendar', 60, '10:30')], [/\b(?:drinks?|pint|pub)\b/i, does('Drinks', 'calendar', 120, '19:00')], [/\b(?:film|cinema|movie)\b/i, does('Film', 'calendar', 150, '19:00')], [/\b(?:concert|gig)\b/i, does('Concert', 'calendar', 150, '19:30')], [/\b(?:theatre|play at)\b/i, does('Theatre', 'calendar', 150, '19:30')],
  [/\bbirthday\b/i, does('Birthday', 'calendar', 180, '18:00')], [/\bparty\b/i, does('Party', 'calendar', 180, '19:00')], [/\b(?:phone |video |quick )?(?:call|ring|chat on the phone)\b/i, does('Call', 'calendar', 30, '10:00')], [/\b(?:rehearsal|practice)\b/i, does('Practice', 'calendar', 90, '18:30')], [/\bgym\b/i, does('Gym', 'fitness', 60, '18:00')], [/\b(?:match|game)\b/i, does('Match', 'calendar', 120, '14:00')],
  [/\bcatch(?:[- ]?up|ing up)\b/i, does('Catch-up', 'calendar', 60, '10:30')], [/\bmeeting\b/i, does('Meeting', 'calendar', 60, '10:00')],
];
const MEET = does('Meeting up', 'calendar', 60, '10:30');
export const doingIn = (text: string): Doing | null => { let best: Doing | null = null, at = Infinity; for (const [rx, d] of DOING) { const m = rx.exec(text); if (m && m.index < at) { at = m.index; best = d; } } return best; };

const ASKS = /\b(?:fancy|shall we|let[’']?s|how about|what about|why don[’']?t we|(?:do )?(?:you )?want to|(?:would|do) you (?:like|want|fancy)|are you (?:still )?(?:up|free|around|about|on|good)|up for|can (?:we|you)|could (?:we|you)|join (?:me|us)|come (?:to|over|round|along|with|for)|meet(?:ing)?\b|see you|invit(?:e|ed|ing)|works? for (?:you|me|us)|suits? you|pencil|I[’']?m having|we[’']?re having|say)\b/i;
const NOT = /\b(?:can[’']?t|cannot|won[’']?t|unable|unfortunately|instead of|cancel(?:led)?|called off|not free|busy|was|were|went|saw|had|did|last)\b/i;
const PAST = /\b(?:saw|went|had|was|were|did|met|sent|got|came|last)\b/i;
/** A line's sentences, with what they've quoted left out. */
const sentences = (text: string) => text.replace(/\r\n?/g, '\n').split('\n').filter((l) => !/^\s*>/.test(l)).flatMap((l) => l.match(/[^.!?]+(?:\.(?=\d)[^.!?]+)*[.!?]*/g) ?? []).map((s) => s.trim()).filter(Boolean).slice(-40);
const STOP = /^(?:mon|tues?|wed(?:nes)?|thu(?:rs?)?|fri|sat(?:ur)?|sun)(?:days?)?\b|^(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?|christmas|easter|new year)\b/i, WORD = `[\\p{Lu}\\d][\\p{L}\\d’'&-]*`;
/** Somewhere with a name: "at The Old Mill, Marsh Lane". One that only sounds like somewhere isn't said. */
export function placeIn(text: string): string | undefined {
  for (const m of text.matchAll(new RegExp(`\\b(?:at|in|to|from|outside) ((?:[Tt]he )?${WORD}(?:(?: (?:of|the|and|on|upon|in))* ${WORD})*(?:, (?:[Tt]he )?${WORD}(?: ${WORD})*)?)`, 'gu'))) { const p = m[1]!.trim(); if (!STOP.test(p.replace(/^the /i, '')) && !/^\d+(?:st|nd|rd|th|pm|am)?$/i.test(p) && /\p{Lu}/u.test(p)) return p.slice(0, 120); } return undefined;
}
const read = (s: string, c: Clock): When => { if (s.length > 600) return { rest: s }; try { return readWhen(s, c, { asks: true }); } catch { return { rest: s }; } };
/** A day that was said, that's still to come, and not one only guessed at. */
const said = (w: When, c: Clock) => !!w.day && isDay(w.day) && (!w.to || isDay(w.to)) && !w.assumed && !w.wrong && !w.repeat && w.day >= c.today && w.day <= addDays(c.today, 366);
const spelt = (day: string, c: Clock) => `on ${dateName(day, c.today)}`;

/** A plan, or times to be found, in what they've written: the last thing they came to. `context` is what's been said already: the subject. */
export function spotPlan(text: string, c: Clock, context = ''): Extract<Spot, { kind: 'plan' | 'times' }> | null {
  const all = sentences(text), doing = doingIn(all.join(' ')) ?? doingIn(context); let out: Extract<Spot, { kind: 'plan' | 'times' }> | null = null; const seen: { w: When; asked: boolean }[] = [];
  for (const s of all) {
    if (NOT.test(s)) continue; const day = seen.at(-1), its = doingIn(s), asks = ASKS.test(s) || (/\?\s*$/.test(s) && !!its); let w = read(s, c); if (w.wrong) continue;
    const some = /\b(?:some ?time|some ?day|any ?time|any day|one day|when (?:are|would|could|can|do|suits?|works?|is good)|what day|which day|a time)\b/i.test(s), what = its ?? doing;
    if (some && (asks || /\?\s*$/.test(s)) && !(w.day && !w.to && !w.assumed && w.time)) { const range = said(w, c) && w.to ? w : said(w, c) ? { ...w, to: w.day } : { day: addDays(c.today, 1), to: addDays(c.today, 7), name: 'this week' }; if (what || ASKS.test(s) || /\byou\b/i.test(s)) { out = { kind: 'times', doing: what ?? MEET, from: range.day! < c.today ? c.today : range.day!, to: range.to!, name: 'name' in range && range.name || spelt(range.day!, c), ...where(s) }; continue; } }
    // (a stretch of days that isn't a question of which isn't anything to put in a day yet)
    if (said(w, c) && w.to && w.name) continue;
    if (!said(w, c)) { if (!day || !w.time || !(asks || day.asked)) continue; w = { ...read(`${s.replace(/[.!?]+$/, '')} ${spelt(day.w.day!, c)}`, c), rest: w.rest }; if (!said(w, c)) continue; }
    else seen.push({ w, asked: asks || !!day?.asked });
    if (!asks && !seen.at(-1)?.asked) continue; if (!what && !w.time && !/\b(?:free|around|meet|see you)\b/i.test(s)) continue;
    const is = what ?? MEET, starts = w.at ?? (w.time ? instantOn(c.zone, w.day!, w.time) : undefined); if (starts && Date.parse(starts) <= c.now) continue;
    const ends = starts && w.until ? instantOn(c.zone, w.until <= w.time! ? addDays(w.day!, 1) : w.day!, w.until) : starts && w.minutes ? new Date(Date.parse(starts) + w.minutes * 6e4).toISOString() : undefined;
    out = { kind: 'plan', doing: is, day: w.day!, ...(w.to && !w.time ? { until: w.to } : {}), ...(w.time ? { time: w.time } : {}), ...(starts ? { starts } : {}), ...(ends ? { ends } : {}), ...where(all.join(' ')) };
  } return out;
}
const where = (s: string): { place?: string } => { const place = placeIn(s); return place ? { place } : {}; };

const WILL = /\bI(?:[’']ll| will| can| shall)\s+(?:also |then |just |definitely |try (?:to|and) |make sure (?:to|I) )?((?:send|forward|bring|call|ring|phone|book|order|check|find|look (?:into|up|at)|ask|email|get|buy|pick up|drop|share|print|write|fix|sort|pay|transfer|post|reply|let|finish|draft|prepare|update|text|message|return|collect|make)\b[^.!?;]*)/i;
/** Something they've said they'll do, with a day to it. `name`: who they're writing to, by their first name. */
export function spotPromise(text: string, c: Clock, name?: string): Extract<Spot, { kind: 'todo' }> | null {
  let out: Extract<Spot, { kind: 'todo' }> | null = null;
  for (const s of sentences(text)) {
    const m = WILL.exec(s); if (!m || PAST.test(m[1]!) && !/\bget\b/i.test(m[1]!)) continue; const w = read(m[1]!, c); if (!said(w, c) || w.to) continue;
    let t = w.rest.replace(/\b(?:,? (?:but|and|if|when|once|so|because|as) .*)$/i, '').replace(/\b(?:and|but)$/i, '').trim(); if (t.split(/\s+/).length < 2 && !/^(?:call|ring|phone|email|text|message|reply)$/i.test(t)) continue;
    const who = name ?? 'them'; t = t.replace(/\byour\b/gi, name && !/\byou\b/i.test(t) ? `${name}’s` : 'their').replace(/\byou\b/gi, who); if (name && !t.includes(name) && /^(?:send|forward|bring|share|drop|post|reply|return)\b/i.test(t)) t += ` to ${name}`; if (name && /^(?:call|ring|phone|email|text|message)$/i.test(t)) t += ` ${name}`;
    out = { kind: 'todo', title: (t[0]!.toUpperCase() + t.slice(1)).slice(0, 160), day: w.day!, due: w.time ? instantOn(c.zone, w.day!, w.time) : w.day! };
  } return out;
}

export type Asked = { kind: 'free'; day: string; time?: string; part?: When['part']; starts?: string } | { kind: 'when'; from: string; to: string; name: string; doing: Doing };
/** Whether a letter asks if they're free: on a day, or when they would be. `c` is as it was when it was written. */
export function askedFree(text: string, c: Clock): Asked | null {
  for (const s of sentences(text).reverse()) {
    if (!/\?/.test(s) || NOT.test(s)) continue; const w = read(s, c), free = /\b(?:free|around|about|available|in|up to|doing|busy|make|do|suits?|works?|come|join|fancy|up for|like to|want to)\b/i.test(s) && /\b(?:you|your|fancy)\b/i.test(s); if (!free) continue;
    if (/\b(?:when|what time|what day|which day|some ?time|some ?day|any ?time|any day|one day)\b/i.test(s) && !(w.day && !w.to && !w.assumed && w.time)) { const r = said(w, c) ? { from: w.day!, to: w.to ?? w.day!, name: w.name ?? spelt(w.day!, c) } : { from: addDays(c.today, 1), to: addDays(c.today, 7), name: 'this week' }; return { kind: 'when', ...r, doing: doingIn(s) ?? doingIn(text) ?? MEET }; }
    if (!said(w, c) || w.to) continue; return { kind: 'free', day: w.day!, ...(w.time ? { time: w.time, starts: instantOn(c.zone, w.day!, w.time) } : {}), ...(w.part ? { part: w.part } : {}) };
  } return null;
}

/** Times to offer: near when it usually is, on as many different days as there are, and only when they're free for all of it. */
export function threeTimes(gaps: { start: string; end: string }[], doing: Doing, zone: string, now: number, dayAt: (zone: string, at: string) => string, n = 3): Slot[] {
  const long = doing.minutes * 6e4, near = new Map<string, { at: number; off: number }[]>();
  for (const g of gaps) { const day = dayAt(zone, g.start), best = Date.parse(instantOn(zone, day, doing.at)), to = Date.parse(g.end) - long; for (let t = Math.ceil(Date.parse(g.start) / 18e5) * 18e5; t <= to; t += 18e5) if (t > now + 2 * HOUR) near.set(day, [...near.get(day) ?? [], { at: t, off: Math.abs(t - best) }]); }
  const days = [...near].sort(([a], [b]) => a < b ? -1 : 1).map(([day, all]) => ({ day, all: all.sort((a, b) => a.off - b.off || a.at - b.at) })), out: number[] = [];
  // (spread through the days there are, those close to its usual time first, and a second time on a day only when there aren't enough days)
  const good = days.filter((d) => d.all[0]!.off <= 2 * HOUR), from = good.length >= 2 ? good : days, step = Math.max(1, (from.length - 1) / (n - 1)); for (let i = 0; i < Math.min(n, from.length); i++) out.push(from[Math.round(i * step)]!.all[0]!.at);
  for (const d of days) for (const x of d.all) if (out.length < n && out.every((t) => Math.abs(t - x.at) >= 2 * HOUR)) out.push(x.at);
  return [...new Set(out)].sort((a, b) => a - b).map((t) => ({ starts: new Date(t).toISOString(), ends: new Date(t + long).toISOString() }));
}
/** What's known about their day, said under what's offered: free, or what it lands on. `busy`: what's in it, with times. */
export function clash(starts: string, minutes: number, things: { title: string; starts?: string; ends?: string }[]): string | null {
  const from = Date.parse(starts), to = from + minutes * 6e4, hit = things.find((t) => t.starts && Date.parse(t.starts) < to && (t.ends ? Date.parse(t.ends) : Date.parse(t.starts) + HOUR) > from); return hit ? hit.title : null;
}
/** "dry until two", "dry all day", "rain from 11:00": over the hours something outdoors would be. Nothing when there's no forecast for them. */
export function dryFor(hours: { at: string; mm?: number; chance?: number }[], starts: string, minutes: number, clock: (at: string) => string): string | null {
  const from = Date.parse(starts), wet = (h: { mm?: number; chance?: number }) => (h.mm ?? 0) >= .2 || (h.chance ?? 0) >= 60, on = hours.filter((h) => Date.parse(h.at) + HOUR > from).sort((a, b) => a.at < b.at ? -1 : 1); if (!on.length || Date.parse(on[0]!.at) > from) return null;
  const first = on.find(wet); if (!first) return 'dry'; const at = Date.parse(first.at); if (at <= from) return 'rain then'; return at < from + minutes * 6e4 ? `rain from ${clock(first.at)}` : `dry until ${clock(first.at)}`;
}
