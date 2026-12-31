// Today, as one page: which picture it has, the one thing that matters now and what can be done about it, and where everything else goes. Pure.
import type { GlyphName } from '@inflite/ui';
import { hrefOf, type Action, type Moment } from './kinds.ts';
import { over, type View } from './days.ts';
import { asks, comes, kindOfLine, nameIn } from './shows.ts';
import { HOUR, MIN, addDays, cap, count, dayAt, daysFrom, degrees, instantOn, lengthName, timeAt } from './words.ts';

import { hourNow, type Hour, type Weather } from './lake.ts';
export { LIGHT, hourNow, lightOf, sunOf, type Hour, type Light } from './lake.ts';

/* ---- everything on it, once each ---- */
/** `was` is over, by the clock. `next` has a time that's still to come, or is on. `todo` is what's to be done at no time, or was to be done at one that's gone by. `none` is on today and at no time of it. */
export interface Parts { was: Moment[]; next: Moment[]; todo: Moment[]; none: Moment[] }
const start = (m: Moment) => m.at ? Date.parse(m.at) : 0, end = (m: Moment) => Date.parse(m.until ?? m.at ?? '');
/** A to-do that was for a time is still for it for an hour, and after that it's only late. */
const missed = (m: Moment, now: number) => m.type === 'task' && m.slot === 'timed' && !m.past && start(m) + HOUR <= now;
/** What's late comes first, then what's for today or waits for an answer, then what has a day, then the rest. An answer kept from before says it only in words. */
const rank = (m: Moment, today: string) => m.slot === 'timed' ? .5 : m.due ? m.due < today ? 0 : m.due === today ? 1 : 1.5 : asks(m) ? 1 : /\bWas due\b/.test(m.detail ?? '') ? 0 : m.type !== 'task' || /\bDue\b/.test(m.detail ?? '') ? 1 : 2;
export function partsOf(all: Moment[], now: number, today: string): Parts {
  const ended = (m: Moment) => over(m, now) || (m.slot === 'all-day' && !!m.at && !!m.until && end(m) <= now), left = all.filter((m) => !ended(m));
  const todo = left.filter((m) => missed(m, now) || (m.slot === 'to-do' && !comes(m, today)) || (m.slot === 'all-day' && asks(m))), next = left.filter((m) => !todo.includes(m) && (m.slot === 'timed' || m.at));
  return { was: all.filter(ended), next: next.sort((a, b) => start(a) - start(b)), todo: todo.sort((a, b) => rank(a, today) - rank(b, today)), none: left.filter((m) => !todo.includes(m) && !next.includes(m)) };
}
/** Late: its day has gone, or its time has. */
export const isLate = (m: Moment, now: number, today: string) => missed(m, now) || (m.due ? m.due < today : m.slot === 'to-do' && /\bWas due\b/.test(m.detail ?? ''));
/** Whether there's anything more with a time today. (A pigeon that's to land, and a time that's being voted on, aren't somewhere to be) */
export const isPlan = (m: Moment) => !asks(m) && m.type !== 'message' && m.type !== 'person' && !(m.type === 'event' && m.id.includes('#'));
/** What's on for the whole of a day: a holiday, or the trip they're on. Nothing that's only to be remembered then, such as a birthday or a bill. */
export const allDayIn = (all: Moment[]): Moment | undefined => all.find((m) => m.slot === 'all-day' && (m.type === 'event' || m.type === 'trip' && !m.id.includes('#')) && isPlan(m));

/* ---- the one thing that matters now ---- */
export type Do = { does: 'finish' | 'longer' | 'later' | 'tick' | 'move' | 'leave' | 'ride' | 'record' | 'way' | 'join' | 'message' | 'tomorrow' | 'add' | 'connect' | 'open'; label: string };
export interface Now { is: 'on' | 'go' | 'soon' | 'ride' | 'task' | 'free' | 'over' | 'none' | 'new'; /** what it's about */ m?: Moment; title: string; says: string; /** how much of it has gone, 0 to 1 */ gone?: number; go?: Do; or?: Do }
export interface Around { now: number; today: string; zone: string; weather?: Weather | null; /** the day after */ tomorrow?: View; /** what's on tomorrow is still being asked for, or isn't known */ unsure?: boolean; /** Astra's here, for riding indoors */ astra?: boolean; /** whether somebody can be sent a message, and what they're called */ reach?: (who: string) => string | undefined; /** nothing at all, this week or next */ new_?: boolean; connects?: boolean }
/** "25 minutes", "1 hour", "1 hour 20 min" */
export const spell = (min: number) => min < 60 ? count(min, 'minute') : min % 60 && min < 120 ? `1 hour ${min % 60} min` : lengthName(min);
const SOON = 30, LONG = 14 * HOUR, minutes = (ms: number) => Math.max(0, Math.round(ms / MIN));
/** Its name by itself: a session's has how long it is after it. */
const called = (m: Moment) => nameIn(m), begins = (m: Moment, zone: string) => timeAt(zone, m.at!);
const link = (m: Moment) => /https:\/\/[^\s<>"]+/.exec(m.where ?? '')?.[0];
export const joinAt = link;
const outings = { ride: 'ride', run: 'run', walk: 'walk' } as const, sortOf = (m: Moment) => m.session && m.session.sport in outings ? outings[m.session.sport as keyof typeof outings] : undefined;
/** Who can be told about it, by the first of them that can. */
const tell = (m: Moment, a: Around): Do | undefined => { const name = m.with?.map((p) => a.reach?.(p.id) && p.name).find(Boolean); return name ? { does: 'message', label: `Message ${name}` } : undefined; };
const way = (m: Moment): Do | undefined => link(m) ? { does: 'join', label: 'Join' } : m.where ? { does: 'way', label: 'Directions' } : undefined;
/** The next thing with a time after `from`, that isn't this one. */
const after = (p: Parts, now: number, not?: Moment) => p.next.find((m) => m !== not && isPlan(m) && m.slot === 'timed' && start(m) > now);
/** Whether nothing else begins, or is on, until then. (With a quarter of an hour to spare for what isn't only sat at) */
const clear = (p: Parts, m: Moment, from: number, to: number) => !p.next.some((x) => x !== m && isPlan(x) && x.slot === 'timed' && x.type !== 'task' && start(x) < to && end(x) > from);
const offer = (m: Moment) => m.actions.find((x) => x.kind === 'move');
export const offered = (p: Parts) => p.next.find((m) => m.slot === 'timed' && !!offer(m));

export function nowOf(p: Parts, a: Around): Now {
  const { now, zone } = a, timed = p.next.filter((m) => m.slot === 'timed' && isPlan(m)), going = timed.find((m) => m.leave && Date.parse(m.leave) - SOON * MIN <= now && now < start(m)), h = hourNow(a.weather, now), wet = !!h && (h.rain || h.sky === 'rain' || h.sky === 'storm');
  // it's time to go
  if (going) {
    const leave = Date.parse(going.leave!), late = leave < now; return { is: 'go', m: going, title: called(going), says: `${late ? `Starts at ${begins(going, zone)}.` : leave - now < MIN ? 'Leave now.' : `Leave by ${timeAt(zone, leave)}.`}${wet ? ' It’s raining, so take a coat.' : ''}`, go: way(going), or: tell(going, a) };
  }
  // something's on, or was to be done by now: whichever began last
  const on = timed.filter((m) => start(m) <= now && (m.type === 'task' || end(m) - start(m) <= LONG)).at(-1), then = after(p, now, on);
  if (on?.type === 'task') return task(on, a);
  if (on?.session) { const sort = sortOf(on); return { is: 'ride', m: on, title: called(on), says: `Planned for ${begins(on, zone)}${on.until ? ` to ${timeAt(zone, on.until)}` : ''}.`, ...(sort || on.session.indoor ? { go: start_(on, a) } : { go: { does: 'open', label: 'Open it' } }) }; }
  if (on) {
    const to = end(on), left = minutes(to - now), own = on.yours && !on.with?.length && !on.where, room = own && clear(p, on, to, to + 10 * MIN), clash = then && start(then) < to;
    const says = clash ? `Until ${timeAt(zone, to)}. ${called(then)} is at ${begins(then, zone)}.` : `${cap(spell(left))} left, ${then ? `then ${called(then)} at ${begins(then, zone)}` : 'and nothing after'}.`;
    return { is: 'on', m: on, title: called(on), says, gone: Math.min(1, Math.max(0, (now - start(on)) / (to - start(on) || 1))), ...(own ? { go: { does: 'finish', label: 'Done' }, ...(room ? { or: { does: 'longer', label: '10 more minutes' } } : {}) } : { go: link(on) ? way(on) : undefined, or: tell(on, a) }) };
  }
  // the next thing's nearly here
  const next = then, away = next ? minutes(start(next) - now) : Infinity;
  if (next && away <= SOON) {
    if (next.type === 'task') return task(next, a); const at = away < 1 ? 'Starting now.' : `In ${spell(away)}.`;
    if (next.session) { const long = next.until ? minutes(end(next) - start(next)) : 0, sort = sortOf(next), to = start(next) + 15 * MIN, room = next.yours && dayAt(zone, to) === a.today && clear(p, next, to, to + long * MIN + 15 * MIN); return { is: 'ride', m: next, title: called(next), says: `${at}${long ? ` ${cap(lengthName(long))}, ${sort && !next.session.indoor ? 'back' : 'done'} by ${timeAt(zone, next.until!)}.` : ''}`, ...(sort || next.session.indoor ? { go: start_(next, a) } : { go: { does: 'open', label: 'Open it' } }), ...(room ? { or: { does: 'later', label: '15 minutes later' } } : {}) }; }
    return { is: 'soon', m: next, title: called(next), says: at, go: way(next), or: tell(next, a) };
  }
  const could = offered(p), move = could && offer(could);
  if (next) {
    const free = `Free until ${begins(next, zone)}`, sort = could && sortOf(could); if (could && move) { const to = move.label.replace(/^Move to /, ''), rain = /\b(rain|snow)(?: from (\d\d:\d\d))?/i.exec(could.detail ?? ''), name = sort ? `your ${sort}` : `“${called(could)}”`; return { is: 'free', m: could, title: free, says: rain ? `${cap(rain[1]!.toLowerCase())}’s due ${rain[2] ? `from ${rain[2]}` : 'then'}, so ${name} could move to ${to} and stay dry.` : `${cap(name)} could move to ${to}, clear of everything else.`, go: { does: 'move', label: sort ? `Move the ${sort}` : 'Move it' }, or: { does: 'leave', label: 'Leave it' } }; }
    return { is: 'free', title: free, says: `Then ${called(next)}${away < 120 ? `, in ${spell(away)}` : ''}.` };
  }
  if (a.new_) return { is: 'new', title: 'Your day starts here', says: `Add an event or a to-do${a.connects ? ', or connect a calendar you already use and it’ll be here too' : ''}.`, go: { does: 'add', label: 'Add something' }, ...(a.connects ? { or: { does: 'connect', label: 'Connect a calendar' } } : {}) };
  // nothing more has a time
  const must = p.todo.filter((m) => rank(m, a.today) <= 1).length, still = must ? `${count(p.todo.length, 'thing')} still to do.` : '', evening = now >= Date.parse(instantOn(zone, a.today, '18:00'));
  // but what's on today at no set time is still what it's for: a session first, for as long as there's time for it, and then what lasts all day
  const any = p.none.filter((m) => isPlan(m) && m.type !== 'money'), sessions = any.filter((m) => m.session), left = minutes(Date.parse(instantOn(zone, addDays(a.today, 1), '00:00')) - now), could_ = sessions.find((m) => (lasts(m) ?? 0) <= left), whole = any.find((m) => !m.session);
  if (could_) return untimed(could_, a, evening);
  if (whole && !evening) return { is: 'none', m: whole, title: called(whole), says: ['All day today.', still, skySaid(a.weather)].filter(Boolean).join(' '), go: way(whole), or: tell(whole, a) };
  if (p.was.some((m) => isPlan(m) && (m.slot === 'timed' || !!m.at) && m.type !== 'money') || evening) {
    const ahead = tomorrowSaid(a), title = evening && !must && !sessions.length ? 'That’s everything today' : 'Nothing more planned'; return { is: 'over', title, says: [still, ahead].filter(Boolean).join(' ') || 'The rest of the day’s free.', ...(evening ? {} : { go: { does: 'add', label: 'Add something' } }), or: { does: 'tomorrow', label: 'See tomorrow' } };
  }
  return { is: 'none', title: 'Nothing planned', says: [still, skySaid(a.weather)].filter(Boolean).join(' ') || 'The day’s free.', go: { does: 'add', label: 'Add something' } };
}
const start_ = (m: Moment, a: Around): Do => ({ does: m.session!.indoor && m.session!.sport === 'ride' && a.astra ? 'ride' : 'record', label: m.session!.sport === 'ride' ? 'Ride' : 'Start' });
/** How long a session is, from what core puts after its name: "75 min", "3 hours", "2 h 30". Minutes, or nothing when it isn't said. */
const lasts = (m: Moment): number | undefined => { const said = / ?, ([^,]*\d[^,]*)$/.exec(m.title)?.[1]; if (!said) return; const h = /(\d+(?:\.\d+)?)\s*(?:h\b|hours?)/.exec(said), min = /(\d+)\s*min/.exec(said) ?? /h(?:ours?)?\s*(\d+)\b/.exec(said); return h || min ? Number(h?.[1] ?? 0) * 60 + Number(min?.[1] ?? 0) : undefined; };
/** A session that's for today, whenever suits. What the weather means for it is in core's own words, where it has said. */
function untimed(m: Moment, a: Around, evening: boolean): Now {
  const { detail } = saysOf(m), long = saysOf({ ...m, detail: undefined }).detail, when = evening ? 'if there’s still time today' : 'at any time today', sky = m.session!.indoor ? '' : /^(Dry|Rain|Snow|Expect)\b/.test(m.detail ?? '') ? `${m.detail!.replace(/\.$/, '')}.` : skySaid(a.weather);
  return { is: 'ride', m, title: called(m), says: [`${long && detail ? `${cap(long)}, ${when}` : cap(when)}.`, sky].filter(Boolean).join(' '), go: sortOf(m) || m.session!.indoor && m.session!.sport === 'ride' ? start_(m, a) : { does: 'open', label: 'Open it' } };
}
function task(m: Moment, a: Around): Now {
  const away = minutes(start(m) - a.now), gone = start(m) <= a.now; return { is: 'task', m, title: m.title, says: gone ? `It was for ${begins(m, a.zone)}.` : `To do at ${begins(m, a.zone)}, in ${spell(away)}.`, ...(m.actions.some((x) => x.kind === 'done') ? { go: { does: 'tick', label: 'Done' }, ...(m.yours ? { or: { does: 'later', label: '15 minutes later' } } : {}) } : { go: { does: 'open', label: 'Open it' } }) };
}
/** "Dry all day, up to 17°." In core's own words, with the high as they read it. */
const skySaid = (w: Weather | null | undefined) => { if (!w?.say) return ''; const [first] = w.say.split(/(?<=\.)\s/); return w.day ? `${first!.replace(/\.$/, '')}, up to ${degrees(w.day.high)}.` : first!; };
/** What tomorrow begins with. */
export function tomorrowSaid(a: Pick<Around, 'tomorrow' | 'zone' | 'unsure'>): string {
  if (!a.tomorrow || a.unsure) return ''; const first = a.tomorrow.moments.find((m) => m.slot === 'timed' && isPlan(m)); if (first) return `Tomorrow starts at ${begins(first, a.zone)} with ${called(first)}.`;
  return a.tomorrow.moments.length ? '' : 'Nothing’s planned tomorrow.';
}

/* ---- what its buttons change ---- */
/** When something that's finished ends: this minute, but never before it began. */
export const finishedAt = (m: Moment, now: number) => new Date(Math.max(start(m) + MIN, Math.floor(now / MIN) * MIN)).toISOString();
export const by = (iso: string, min: number) => new Date(Date.parse(iso) + min * MIN).toISOString();
/** A quarter of an hour on from its time, or from now when that's gone. */
export const laterThan = (iso: string, now: number) => new Date(Math.max(Date.parse(iso), Math.floor(now / MIN) * MIN) + 15 * MIN).toISOString();
/** What a button on the picture does, where that's a change: the same action as it would be anywhere else, so it has the same way back. */
export function actionOf(x: Do, m: Moment | undefined, a: Pick<Around, 'now' | 'today' | 'zone'>): Action | undefined {
  if (!m?.item) return; const id = m.item, change = (kind: Action['kind'], label: string, body: object): Action => ({ kind, label, route: 'items.change', params: { id }, body: { version: m.yours, ...body } }), at = (iso: string) => timeAt(a.zone, iso);
  switch (x.does) {
    case 'finish': return change('done', x.label, { ends: finishedAt(m, a.now) }); case 'longer': { const to = by(m.until!, 10); return change('move', `Move the end to ${at(to)}`, { ends: to }); }
    case 'later': { const to = laterThan(m.at!, a.now), day = dayAt(a.zone, to) === a.today ? '' : ' tomorrow'; return change('move', `Move to ${at(to)}${day}`, m.type === 'task' ? { data: { due: to } } : { starts: to, ...(m.until ? { ends: by(to, (Date.parse(m.until) - Date.parse(m.at!)) / 60e3) } : {}) }); }
    case 'tick': return m.actions.find((y) => y.kind === 'done'); case 'move': return m.actions.find((y) => y.kind === 'move'); case 'leave': { const y = m.actions.find((z) => z.kind === 'move'); return y && { kind: 'dismiss', label: x.label, route: 'plans.dismiss', params: y.params }; }
  }
}
/** And where it leads, where it's somewhere in InFlite. `write`: where somebody's written to. */
export function placeOf(x: Do, m: Moment | undefined, today: string, write: (id: string) => string): string | undefined {
  switch (x.does) { case 'ride': return `/astra/ride?session=${m!.item}`; case 'record': return `/fitness/record?session=${m!.item}`; case 'open': return hrefOf(m!); case 'tomorrow': return `/day/${addDays(today, 1)}`; case 'connect': return '/settings/connections'; case 'message': return write(m!.with!.find((p) => x.label.endsWith(p.name))!.id); }
}
/** Where a map with the way there is: Apple's own on its devices. It's only gone to when it's pressed. */
export const wayTo = (where: string) => /iPhone|iPad|Macintosh/.test(navigator.userAgent) ? `https://maps.apple.com/?daddr=${encodeURIComponent(where)}` : `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(where)}`;
/** The buttons a line has: what waits for an answer has its own, and `first`, the next thing, has all of them but what the picture's offering already. (Done and Paid are its tick) */
export const buttonsOf = (m: Moment, is: Now, first?: string): Action[] => m.actions.filter((a) => a.kind !== 'done' && a.kind !== 'pay' && !(a.kind === 'move' && is.go?.does === 'move' && is.m?.id === m.id) && (m.id === first || a.kind === 'vote' || a.kind === 'approve' || a.kind === 'dismiss'));

/* ---- the weather and the days to come ---- */
/** "Rain from 17:00", for over its bars: core's sentence, without how warm it'll be. */
export const rainSaid = (say: string) => { const s = say.split(/(?<=\.)\s/)[0]!.replace(/\.$/, ''), dry = /^Dry until (\d\d:\d\d), then (rain|snow)$/.exec(s); return dry ? `${cap(dry[2]!)} from ${dry[1]}` : s; };
/** The next twelve hours, each as tall as it's wet: 0 to 1. Nothing when none of them is. */
export function barsOf(hours: Hour[]): { time: string; tall: number; rain: boolean }[] { const some = hours.slice(0, 12), most = Math.max(2, ...some.map((h) => h.mm)); return some.some((h) => h.rain) ? some.map((h) => ({ time: h.time.slice(0, 2), rain: h.rain, tall: h.rain ? Math.max(.2, h.mm / most) : 0 })) : []; }
/** The three days after this one. */
export const comingUp = <T extends View>(days: T[], today: string): T[] => days.filter((d) => d.date > today && d.date <= addDays(today, 3));
/** One of those days, in a line: what has a time first, as that's what it's planned round. "Dentist 09:15, Yoga 18:00". Times that are being voted on are one thing. Nothing for one with nothing on it. */
export function comingSaid(d: View): string {
  const all = new Map<string, { name: string; times: string[] }>(), sorted = [...d.moments.filter((m) => m.slot === 'timed'), ...d.moments.filter((m) => m.slot !== 'timed')];
  for (const m of sorted) { const vote = m.type === 'event' && m.id.includes('#') && m.item, key = vote || m.id, x = all.get(key) ?? { name: nameIn(m).replace(vote ? /\?$/ : /(?!)/, ''), times: [] }; if (m.slot === 'timed') x.times.push(timeAt(d.zone, m.at!)); all.set(key, x); }
  const said = [...all.values()].map((x) => [x.name, x.times.join(' or ')].filter(Boolean).join(' ')), few = said.length > 3 ? 2 : said.length; return [...said.slice(0, few), ...(said.length > few ? [`and ${said.length - few} more`] : [])].join(', ').replace(/, and/, ' and');
}
/** What stands beside it, where it isn't a person. */
export const glyphOf = (m: Moment): GlyphName => m.type === 'activity' ? m.session?.sport === 'ride' ? 'bike' : m.session?.sport === 'run' ? 'shoes' : 'fitness' : m.type === 'trip' ? 'trip' : m.type === 'money' ? 'money' : m.type === 'message' ? 'bird' : m.type === 'task' ? 'check' : m.where && !joinAt(m) ? 'pin' : m.slot === 'all-day' ? 'day' : 'clock';
/** What a line of it says. How long a session is goes with what else is said of it: "Endurance ride", "75 min, expect rain". */
export function saysOf(m: Moment): { title: string; detail?: string } { const long = m.session && / ?, ([^,]*\d[^,]*)$/.exec(m.title)?.[1]; return !long ? { title: m.title, detail: m.detail } : { title: nameIn(m), detail: m.detail ? `${long}, ${/^[A-Z][a-z]* /.test(m.detail) || /^[A-Z][a-z]*$/.test(m.detail) ? m.detail[0]!.toLowerCase() + m.detail.slice(1) : m.detail}` : long }; }
export const kindIn = (m: Moment) => kindOfLine(m) ?? 'whole';
