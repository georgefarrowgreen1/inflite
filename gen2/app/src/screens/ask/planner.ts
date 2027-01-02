// Turning what was asked into steps that wait for a yes. It says each step as it would happen, looks first at what's
// already there, and asks when a name could be two people or two things. It changes nothing itself. Pure.
import type { Item, ItemOf, NewItem } from '@inflite/contract';
import { MIN, addDays, cap, count, dateName, dayAt, dayShort, daysFrom, daysName, instantOn, lengthName, listOf, money, repeatName, timeAt, weekdayName } from '../../parts/words.ts';
import { bodyOf, checksOf } from '../../parts/draft.ts';
import { detailOf } from '../../parts/kinds.ts';
import { hoursOn, reaches } from '../../parts/sky.ts';
import { whyNot } from '../../parts/rights.ts';
import { CallFailed } from '@inflite/client';
import { patched } from '@inflite/client/apply.ts';
import { gone, patchOf } from './leave-out.ts';
import { calledIn as goneIn, nameIn, type Gone } from '../../parts/bin.ts';
import { removedSaid } from '../../parts/removed.ts';
import { KEEPS, ONLY_KEPT, STAYS, UNSEEN, askedFor, backs, inBin, kindIn, lineIn, lookIn, named, restoreSaid, sharedIn, spacesOf, spanIn, usedGone, type Found } from './bin.ts';
import { calledBy, dryFrom, knownBy, listNamed, onePerson, plainly, saysOf, stillHere, stranger, type Told } from './answers.ts';
import { names, type Intent, type Meant as Wanting, type Part } from './read.ts';
import { tellApart, withName } from '../../parts/apart.ts';
import { AHEAD, PARTS, best, clockOf, daysFromThings, firstName, fits, flat, kindAsked, minutesOf, momentsOf, onDay, owes, peopleNamed, recordOf, soonest, taken, usedOf, type Answer, type Listed, type Placed, type Records, type Step } from './records.ts';
import type { Clock, When } from './when.ts';
import { isCash, owedAfter, paidPatch, type Cash } from '../money/sums.ts';
import { weekOf } from './when.ts';
import * as jobs from './jobs.ts';

export interface Proposal { title: string; steps: Step[]; /** what's worth knowing before saying yes */ notes: string[]; day?: string }
export type Planned = { plan: Proposal } | { no: Answer };
export interface Making extends Told { id: (type: Item['type']) => string; /** mail isn't theirs to use: a guest, or someone the owner hasn't turned it on for. Or it's locked on this iPhone */ noMail?: 'guest' | 'off' | 'locked' }
type Made = Omit<Step, 'id'>;
class Say extends Error { answer: Answer; constructor(answer: Answer) { super('say'); this.answer = answer; } }
const no = (say: string, used: Answer['used'] = [], more: Partial<Answer> = {}): never => { throw new Say({ say, used, ...more }); };
const uncap = (s: string) => /^(?:I\b|I’|[A-Z]{2})/.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1);

/* ---- how a step is said ---- */
/** The label before it: its time on the day being planned, and otherwise its day. */
const label = (day: string | undefined, time: string | undefined, on: string | undefined, c: Clock) => (!day ? 'To do' : day === on ? time ?? 'All day' : cap(dayShort(day, c.today))).slice(0, 60);
/** A day, as it stands whenever it's read: a plan may wait a week for its yes. */
const dated = (day: string, today: string) => `${weekdayName(day)} ${dateName(day, today)}`;
const at = (day: string | undefined, time: string | undefined, on: string | undefined) => time && day !== on ? ` at ${time}` : '';
const lengthOf = (i: { starts?: string; ends?: string; data: object }) => i.starts && i.ends ? (Date.parse(i.ends) - Date.parse(i.starts)) / MIN : (i.data as { minutes?: number }).minutes;
const about = (title: string) => /^(?:the|my|our|a|an|that|it)\b/i.test(title) ? `Remind you about ${uncap(title)}` : `Remind you to ${uncap(title)}`;
/** What making something is, in a sentence, and the label before it. `more` is why it's there. */
export function said(i: NewItem, c: Clock, on?: string, more = ''): Pick<Step, 'when' | 'say'> {
  const zone = (i.data as { zone?: string }).zone ?? c.zone, day = i.starts ? dayAt(zone, i.starts) : i.allDay, time = i.starts ? timeAt(zone, i.starts) : undefined, repeat = (i.data as { repeat?: Parameters<typeof repeatName>[0] }).repeat, often = repeat ? `, ${uncap(repeatName({ ...repeat, interval: repeat.interval ?? 1 }, day ?? c.today, c.today))}` : '', end = more ? ` ${more}` : '', clip = (s: string) => s.length > 300 ? `${s.slice(0, 299)}…` : s;
  switch (i.type) {
    case 'task': { const due = i.data.due, d = due && due.length > 10 ? dayAt(c.zone, due) : due, t = due && due.length > 10 ? timeAt(c.zone, due) : undefined; return { when: label(d, undefined, undefined, c), say: clip(d ? `${about(i.title)}${t ? ` at ${t}` : ''}${often}.${end}` : `${i.title}.${end}`) }; }
    case 'event': case 'activity': { const min = lengthOf(i as { starts?: string; ends?: string; data: object }); return { when: label(day, time, on, c), say: clip(`${i.title}${at(day, time, on)}${min && min !== 60 ? `, ${lengthName(min)}` : ''}${i.allDayUntil ? `, ${daysName(day!, i.allDayUntil, c.today)}` : day && !time && day !== on ? ', all day' : ''}${often}.${end}`) }; }
    case 'document': return i.data.kind === 'list' ? { when: 'List', say: clip(`${i.title}${i.data.checks?.length ? `: ${listOf(i.data.checks.map((x) => x.text))}` : ''}.`) } : { when: 'Note', say: clip(`“${i.title}”`) };
    case 'money': return { when: label(i.data.due, undefined, undefined, c), say: `${i.title}, ${money(Math.abs(i.data.amount), i.data.currency)}.` };
    case 'trip': return { when: 'Trip', say: `${i.title}, ${daysName(i.allDay!, i.allDayUntil ?? i.allDay!, c.today)}.` };
    default: return { when: 'Person', say: clip(`${i.title}.`) };
  }
}
/** A step as it's shown now. Its label is worked out from its own day each time, and once its time has gone it says so. `made` is when it was asked for, `on` the day the plan is for when what's above says so. */
export function shown(s: Step, c: Clock, o: { made: number; on?: string }): { when?: string; text: string; gone: boolean } {
  const over = gone(s, o.made, c), text = over ? `${s.say} The time for this has gone.` : s.say, i = s.item, p = s.patch, d = (i?.data ?? p?.data ?? {}) as { due?: string; zone?: string; except?: string[] }; if (!s.when) return { when: s.when, text, gone: over };
  const starts = s.do === 'move-session' ? String(s.args?.starts) : i?.starts ?? p?.starts ?? undefined, due = i ? d.due : p?.data && Object.keys(p.data).length === 1 ? d.due : undefined, off = !i && d.except?.at(-1); if (i?.type === 'trip') return { when: s.when, text, gone: over };
  const zone = d.zone ?? c.zone, day = starts ? dayAt(zone, starts) : i?.allDay ?? p?.allDay ?? (due && due.length > 10 ? dayAt(c.zone, due) : due) ?? (off ? /T00:00:00(?:\.000)?Z$/.test(off) ? off.slice(0, 10) : dayAt(c.zone, off) : undefined); if (!day) return { when: s.when, text, gone: over };
  // (written for a day its plan was named after, it has only its time. Without that day beside it, it says both)
  const time = /^\d\d:\d\d$|^All day$/.exec(s.when)?.[0], name = cap(dayShort(day, c.today)); return { when: !time ? name : day === o.on ? time : `${name}, ${time === 'All day' ? 'all day' : time}`, text, gone: over };
}
export const saidDraft = (names: string, text: string) => { const s = `to ${names}: “${text.replace(/\s+/g, ' ')}”`; return s.length > 300 ? `${s.slice(0, 298)}…”` : s; };
const add = (item: NewItem, c: Clock, on?: string, more?: string): Made => ({ do: 'create', ...said(item, c, on, more), item });

/* ---- when and what ---- */
const MEALS: Record<string, [string, number]> = { breakfast: ['08:30', 60], brunch: ['11:00', 90], lunch: ['13:00', 90], dinner: ['19:00', 120], supper: ['19:00', 120], drinks: ['18:00', 120] };
const mealIn = (s: string) => MEALS[/\b(breakfast|brunch|lunch|dinner|supper|drinks)\b/i.exec(s)?.[1]?.toLowerCase() ?? ''];
const PART_AT = { morning: '09:00', afternoon: '14:00', evening: '19:00' } as const;
/** The first day a repeat falls that's still to come, and a day for one that was given only a time or a length. */
function dayOf(w: When, c: Clock, time?: string): string | undefined { if (!w.day) return w.repeat ? !time || Date.parse(instantOn(c.zone, c.today, time)) > c.now ? c.today : addDays(c.today, 1) : undefined; if (w.repeat && time && w.day === c.today && Date.parse(instantOn(c.zone, c.today, time)) <= c.now) { const { every, interval, on } = w.repeat; let d = addDays(c.today, 1); if (every === 'week' && on?.length) while (!on.includes((new Date(`${d}T12:00:00Z`).getUTCDay() + 6) % 7 + 1)) d = addDays(d, 1); else d = addDays(c.today, every === 'week' ? 7 * interval : 1); return d; } return w.day; }
const later = (starts: string, minutes: number) => new Date(Date.parse(starts) + minutes * MIN).toISOString();
const SAY_TIME = 'No time was said, so it’s down for the whole day.';
/** What it would sit on top of, in a sentence. */
async function clash(r: Records, day: string, from: number, minutes: number, title: string, except: (string | undefined)[] = []): Promise<string | undefined> { const c = r.clock, [d] = await r.days(day, day), hit = taken(day, d?.moments ?? [], c.zone).filter((b) => !except.includes(b.item) && b.from < from + minutes && b.to > from); return hit.length ? `${title} overlaps ${listOf(hit.slice(0, 3).map((b) => `${b.title} at ${clockOf(b.from)}`))}.` : undefined; }
async function whoIs(r: Records, names: string[], m: Making): Promise<Listed[]> { const out: Listed[] = []; for (const n of names) { const { all, no } = await calledBy(r, n, n, m.typed); if (no) throw new Say(no); if (all[0]) out.push(all[0]); } return out; }
const idOf = (p: Listed, all: Item[]) => recordOf(p, all)?.id ?? p.id;
const placeCalled = (where: string | undefined, all: Item[]) => where ? all.find((i): i is ItemOf<'place'> => i.type === 'place' && flat(i.title) === flat(where)) : undefined;

/* ---- finding the thing meant ---- */
interface Meant { item: Item; day?: string; moment?: Placed }
/** The one thing someone means, soonest first when it happens more than once. Two that fit as well are asked about. */
async function meant(r: Records, q: string, m: Making, o: { when?: When; types?: Item['type'][]; open?: boolean } = {}): Promise<Meant> {
  const c = r.clock, w = o.when, all = (await r.things()).filter((i) => i.title && (!o.types || o.types.includes(i.type) && owes(i)) && !(o.open && 'done' in i.data && i.data.done) && !(o.open && 'paid' in i.data && i.data.paid)), kind = kindAsked(q), from = w?.day ?? c.today, to = w?.to ?? (w?.day ? from : addDays(from, AHEAD)), by = new Map(all.map((i) => [i.id, i]));
  const hits = momentsOf(await r.days(from, to)).filter((x) => x.item && by.has(x.item)), named = kind ? hits.filter((x) => kind(by.get(x.item!)!)) : best(q, hits, (x) => x.title), upcoming = w?.day ? named : soonest(named), seen = new Map<string, Placed>(); for (const x of upcoming) if (!seen.has(x.item!)) seen.set(x.item!, x);
  const rest = w?.day ? [] : (kind ? all.filter((i) => kind(i) && !(i.type === 'activity' && !i.data.planned)) : best(q, all, (i) => i.title)).filter((i) => !seen.has(i.id) && !(i.type === 'activity' && !i.data.planned) && !(i.starts && Date.parse(i.starts) < c.now && !(i.data as { repeat?: unknown }).repeat)), first = [...seen.values()].map((x): Meant => ({ item: by.get(x.item!)!, day: x.day, moment: x })), found = [...first, ...rest.map((item): Meant => ({ item }))], score = (x: Meant) => kind ? 1 : fits(q, x.item.title), top = Math.max(0, ...found.map(score)), close = found.filter((x) => score(x) >= top - .05);
  // ("the Sunday ride" is more likely a name than a day when nothing's on that Sunday)
  if (!close.length && w?.day && !w.to) { const day = flat(weekdayName(w.day)), called = all.filter((i) => flat(i.title).split(' ').includes(day) && fits(q, i.title) > 0); if (called.length === 1) return { item: called[0]! }; }
  if (!close.length) return no(w?.day ? `There’s no ${q} ${w.to ? w.name ?? 'then' : onDay(w.day, c.today)}.` : `Nothing called “${q}” was found, so there’s nothing to change.`);
  // (several of the same name is the soonest of them; several names is a question)
  const names = new Set(close.map((x) => flat(x.item.title))); if (names.size > 1 || (close.length > 1 && !close[0]!.moment)) return no(`More than one thing could be “${q}”. Which did you mean?`, [], { choices: close.slice(0, 6).map((x) => ({ label: x.item.title, detail: x.day ? cap(`${dayShort(x.day, c.today)}${x.moment?.at ? ` at ${timeAt(c.zone, x.moment.at)}` : ''}`) : detailOf(x.item, c.zone, c.now), as: m.typed.replace(new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replaceAll("'", "['’]"), 'i'), () => x.item.title) })) });
  return close[0]!;
}
async function may(r: Records, i: Item) { const why = whyNot(i, await r.spaces()); if (why) no(`${i.title} can’t be changed here. ${why}`, [usedOf(i, r.clock)]); }

/* ---- each kind of thing asked ---- */
type Doing = { r: Records; m: Making; on?: string; around: boolean; notes: string[] };
async function session({ r, on, around, notes }: Doing, p: Extract<Part, { do: 'session' }>): Promise<Made[]> {
  const c = r.clock, w = p.when, day = (w.assumed ? undefined : dayOf(w, c, w.time)) ?? on ?? w.day; if (!day) return no('Which day?'); const all = await r.things(), long = /\blong\b/i.test(p.title), usual = long ? { ride: 180, run: 90, walk: 180 }[p.sport as string] ?? 90 : 60;
  // (when a day's planned round a ride, it's the ride this week's plan already has)
  const week = weekOf(day), onOf = (i: Item) => i.starts ? dayAt(c.zone, i.starts) : i.allDay ?? '', mine = around ? all.filter((i): i is ItemOf<'activity'> => i.type === 'activity' && i.data.planned && i.data.sport === p.sport && !i.data.done && (i.starts ? Date.parse(i.starts) > c.now : onOf(i) >= c.today) && onOf(i) >= week && onOf(i) <= addDays(week, 6)) : [], have = mine.find((i) => onOf(i) === day && (!long || /\blong\b/i.test(i.title))) ?? best(p.title, mine, (i) => i.title)[0], minutes = w.minutes ?? have?.data.minutes ?? usual;
  const f = r.home && p.sport !== 'strength' ? await r.weather(r.home, day === c.today ? undefined : day).catch(() => null) : null, hours = f ? hoursOn(f, day) : [], known = !f || !hours.length ? 0 : reaches(f, day) ? 1440 : minutesOf(hours[hours.length - 1]!.time) + 60;
  let time = w.time ?? (w.part ? PART_AT[w.part] : undefined) ?? (have?.starts && onOf(have) === day ? timeAt(c.zone, have.starts) : undefined); if (!time) { const [d] = await r.days(day, day), busy = taken(day, d?.moments ?? [], c.zone), now = day === c.today ? minutesOf(timeAt(c.zone, c.now)) + 30 : 0, ok = (t: number) => t >= now && !busy.some((b) => b.from < t + minutes && b.to > t && b.item !== have?.id), dry = (t: number) => !hours.some((h) => h.rain && minutesOf(h.time) >= t && minutesOf(h.time) < t + minutes); const slots = [540, 600, 660, 480, 720, 780, 840, 420]; time = clockOf(slots.find((t) => ok(t) && dry(t) && Math.min(t + minutes, 1440) <= known) ?? slots.find((t) => ok(t) && dry(t)) ?? slots.find(ok) ?? 540); }
  const starts = instantOn(c.zone, day, time), ends = Date.parse(starts) + minutes * 6e4, next = addDays(day, 1), midnight = Date.parse(instantOn(c.zone, next, '00:00'));
  // (one that goes on past midnight is out in the next day's weather as well)
  const night = f && ends > midnight ? await r.weather(r.home!, next).catch(() => null) : null, late = night?.hours.find((h) => h.rain && Date.parse(h.at) >= midnight && Date.parse(h.at) < ends);
  const dry = f ? dryFrom(f, day, time) : null, days = f?.days.find((d) => d.date === day), sky = late && !dry?.until ? dry ? `Dry until ${late.time}.` : `It’s likely to rain from ${late.time}.` : dry ? dry.until && dry.until <= time ? 'It’s likely to rain.' : dry.until ? `Dry until ${dry.until}.` : hours[0]!.time === '00:00' && !hours.some((h) => h.rain) ? 'Dry all day.' : 'Dry for the rest of the day.' : days && time >= '06:00' && minutesOf(time) + minutes <= 1320 ? `${saysOf(days, hours, false)}.` : '', crash = await clash(r, day, minutesOf(time), minutes, p.title, [have?.id]); if (crash) notes.push(crash);
  if (have) { if (have.starts && Date.parse(have.starts) === Date.parse(starts)) { notes.push(`${have.title} is already down for ${time}${day === on ? '' : ` ${onDay(day, c.today)}`}, so that stays as it is.`); return []; } await may(r, have); const was = onOf(have), from = was !== day ? dated(was, c.today) : have.starts ? timeAt(c.zone, have.starts) : ''; return [{ do: 'move-session', when: label(day, time, on, c), say: `${have.title}${at(day, time, on)}, ${lengthName(minutes)}${from && `, moved from ${from}`}. ${sky}`.trim(), target: have.id, args: { starts } }]; }
  return [add({ type: 'activity', title: p.title, starts, data: { sport: p.sport, planned: true, minutes } }, c, on, sky)];
}
async function event(d: Doing, p: Extract<Part, { do: 'event' | 'meal' }>): Promise<Made[]> {
  const { r, m, on, notes } = d, title = plainly(p.title, p.who);
  const c = r.clock, w = p.when, meal = mealIn(p.title), all = await r.things(), blocked = p.title === 'Blocked out' && !!w.part && !w.time, time = w.time ?? (w.part ? blocked ? PARTS[w.part][0] : PART_AT[w.part] : w.to ? undefined : meal?.[0]), day = w.assumed && on ? on : dayOf(w, c, time) ?? on; if (!day) return no(`Which day is ${title}?`); const who = await whoIs(r, p.who, m), place = placeCalled(p.where, all), minutes = w.minutes ?? (blocked ? 300 : meal?.[1]) ?? 60;
  if (!w.time && time && !blocked && !(p.do === 'meal' && d.around)) notes.push(`No time was said for ${title}, so it’s down for ${time}.`); if (!time && !w.to && !w.repeat) notes.push(`${title}: ${uncap(SAY_TIME)}`); if (w.note) notes.push(w.note);
  const there = momentsOf(await r.days(day, day)).find((x) => flat(x.title) === flat(title) && (!time || !x.at || timeAt(c.zone, x.at) === time)); if (there) { notes.push(`${there.title} is already in your calendar ${onDay(day, c.today)}${there.at ? ` at ${timeAt(c.zone, there.at)}` : ''}.`); return []; }
  if (time && !w.repeat) { const crash = await clash(r, day, minutesOf(time), minutes, title); if (crash) notes.push(crash); } const starts = time && instantOn(c.zone, day, time);
  return [add({ type: 'event', title, ...(starts ? { starts, ends: later(starts, minutes) } : { allDay: day, ...(w.to && w.to > day ? { allDayUntil: w.to } : {}) }), ...(place ? { links: [place.id] } : {}), data: { zone: c.zone, ...(p.where ? { location: p.where } : {}), ...(who.length ? { people: who.map((x) => idOf(x, all)) } : {}), ...(w.repeat ? { repeat: w.repeat } : {}) } }, c, on)];
}
/** Dinner while a day is being planned: ask who it's with, and remember the table. With nobody to ask, it's just put down. */
async function mealPlan(d: Doing, p: Extract<Part, { do: 'meal' }>): Promise<Made[]> {
  const { r, m, on, notes } = d, c = r.clock, day = d.on!, meal = /\b(breakfast|brunch|lunch|dinner|supper|drinks)\b/i.exec(p.title)![1]!.toLowerCase(), time = p.when.time ?? (p.when.part ? PART_AT[p.when.part] : MEALS[meal]![0]), all = await r.things();
  const there = momentsOf(await r.days(day, day)).find((x) => x.type === 'event' && new RegExp(`\\b${meal}\\b`, 'i').test(x.title)); if (there) { notes.push(`${there.title} is already in your calendar${there.at ? ` at ${timeAt(c.zone, there.at)}` : ''}, so there’s nothing to add for ${meal}.`); return []; }
  const house = (await r.spaces()).filter((s) => s.kind === 'household').flatMap((s) => s.members.filter((x) => x.account !== r.account)), others = [...new Map(house.map((x) => [x.account, x.name])).entries()], listed = await r.people(), asked = p.who.length ? await whoIs(r, p.who, m) : others.length === 1 ? listed.filter((x) => x.account === others[0]![0]) : [], one = asked[0], mail = one && recordOf(one, all)?.data.emails[0];
  if (!one || !mail || m.noMail) { if (one && !mail) notes.push(`${firstName(one.name)}’s email address isn’t in People, so there’s no message to write.`); return event({ ...d, notes }, { ...p, when: { ...p.when, day, time } }); }
  const table = !/^(?:home|ours|mine|theirs|my place|our place|the garden)$/i.test(p.where ?? '') && !/[’']s$/.test(p.where ?? ''), had = all.find((i): i is ItemOf<'task'> => i.type === 'task' && !i.data.done && /\bbook a table\b/i.test(i.title)), before = addDays(day, -4), due = before > c.today ? before : addDays(c.today, daysFrom(c.today, day) > 1 ? 1 : 0), out: Made[] = [], people = asked.length + 1;
  if (table && meal !== 'breakfast') if (had) notes.push(`“${had.title}” is already on your list.`); else out.push(add({ type: 'task', title: `Book a table${p.where ? ` at ${p.where.replace(/^The (?=[a-z])/, 'the ')}` : ''} for ${['', 'one', 'two', 'three', 'four', 'five', 'six'][people] ?? people}`, data: { due } }, c, on));
  const hour = spokenTime(time), text = `${cap(meal)}${p.where ? ` at ${p.where.replace(/^The (?=[a-z])/, 'the ')}` : ''} at ${hour} on ${daysFrom(c.today, day) > 0 && daysFrom(c.today, day) < 7 ? weekdayName(day) : dated(day, c.today)}?`; out.push(draftTo([{ name: one.name, mail }], text, `${cap(meal)} on ${dateName(day, c.today)}`)); return out;
}
/** "seven", "half past seven": how someone would write it to a friend. */
export function spokenTime(t: string): string { const N = ['twelve', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven'], h = Number(t.slice(0, 2)), m = t.slice(3); return m === '00' ? N[h % 12]! : m === '30' ? `half past ${N[h % 12]!}` : t; }
const draftTo = (to: { name: string; mail: string }[], text: string, subject: string): Made => ({ do: 'draft', when: 'Draft', say: saidDraft(listOf(to.map((x) => firstName(x.name))), text), draft: { to: to.map((x) => x.mail), subject, text, via: 'mail' } });
async function message(d: Doing, p: Extract<Part, { do: 'message' }>): Promise<Made[]> {
  const { r, m } = d, all = await r.things(), to: { name: string; mail: string }[] = []; if (m.noMail === 'locked') throw new CallFailed('cannot', 'Mail is locked.'); if (m.noMail) return no(`${m.noMail === 'guest' ? 'Guests don’t have InFlite mail' : 'You don’t have Mail here'}, so there’s nowhere to keep a draft. You can still write to people in People.`, [], { next: { label: 'Open People', href: '/people' } });
  for (const n of p.to) { const got = await onePerson(r, n, m); if ('no' in got) throw new Say(got.no); const { who } = got, mail = recordOf(who, all)?.data.emails[0]; if (!mail) return no(`${who.name}’s email address isn’t in People, so there’s no draft to write.${who.account ? ' You can write to them in Chat.' : ''}`, [{ id: who.id, title: who.name, href: `/people/${encodeURIComponent(who.id)}` }]); to.push({ name: who.name, mail }); }
  const out = [draftTo(to, p.text, p.subject)]; return p.invite ? [...await event(d, { do: 'event', title: `${p.invite.title} with ${listOf(to.map((x) => firstName(x.name)))}`, who: p.to, when: p.invite.when }), ...out] : out;
}
const swap = (i: Item, patch: object, when: string, say: string): Made => ({ do: 'change', when, say, target: i.id, patch: { version: i.version, ...patch } });
async function move({ r, m, on, notes }: Doing, p: Extract<Part, { do: 'move' }>): Promise<Made[]> {
  const c = r.clock, w = p.when; if (/^(?:everything|all|it|that|them|it all)$/i.test(p.q)) return no('Say which thing to move. Ask moves things one by one, so that you can see each of them first.'); const got = await meant(r, p.q, m, { when: p.from, types: ['event', 'activity', 'task', 'trip', 'money'], open: true }), { item: i } = got; await may(r, i); if (i.type === 'activity' && (!i.data.planned || i.data.done)) return no(`${i.title} has been done, so there’s nothing to move.`, [usedOf(i, c)]);
  const due = i.type === 'task' || i.type === 'money' ? i.data.due : undefined, from = got.moment?.at && i.type !== 'task' ? got.moment.at : i.starts ?? (due && due.length > 10 ? due : undefined), late = i.type === 'task' && due && (due.length > 10 ? dayAt(c.zone, due) : due) < c.today, /* (what's late is in today's list, and still wasn't for today) */ day0 = (late ? undefined : got.day) ?? (from ? dayAt(c.zone, from) : i.allDay ?? due), time0 = from && timeAt(c.zone, from); if (!day0 && !w.day) return no(`${i.title} has no day yet. Say which one.`);
  let day = (w.assumed ? day0 : w.day) ?? day0 ?? c.today, time = w.time ?? (w.part ? PART_AT[w.part] : time0); if (p.by !== undefined) { const n = new Date(Date.parse(from ?? instantOn(c.zone, day0!, '12:00')) + p.by * MIN); day = Math.abs(p.by) % 1440 === 0 ? addDays(day0!, p.by / 1440) : dayAt(c.zone, +n); time = from ? Math.abs(p.by) % 1440 === 0 ? time0 : timeAt(c.zone, +n) : undefined; } else if (w.guessed && time && time < '12:00' && time0 && time0 >= '12:00') time = clockOf(minutesOf(time) + 720);
  if (day < c.today) return no(`${cap(dayShort(day, c.today))} has gone already.`); if (w.note) notes.push(w.note); if (day === day0 && time === time0) return no(`${i.title} is already ${onDay(day, c.today)}${time ? ` at ${time}` : ''}.`, [usedOf(i, c)]);
  const starts = time ? instantOn(c.zone, day, time) : undefined, back = `, moved from ${day0 === day && time0 ? time0 : day0 ? dated(day0, c.today) : 'no day'}`, when = label(day, time, on, c), say = `${i.title}${at(day, time, on)}${back}.`; if (time && time !== time0 && timeAt(c.zone, starts!) !== time) return no('The clocks change that night, and there’s no such time.');
  const min = got.moment?.until && got.moment.at ? (Date.parse(got.moment.until) - Date.parse(got.moment.at)) / MIN : lengthOf(i) ?? 60; if (starts && i.type !== 'task' && i.type !== 'money') { const crash = await clash(r, day, minutesOf(time!), min, i.title, [i.id]); if (crash) notes.push(crash); }
  if (i.type === 'activity') return starts ? [{ do: 'move-session', when, say, target: i.id, args: { starts } }] : [swap(i, { allDay: day }, when, say)]; if (i.type === 'task') return [swap(i, { data: { due: starts && (w.time || time0) ? starts : day } }, when, say)]; if (i.type === 'money') return [swap(i, { data: { due: day } }, cap(dayShort(day, c.today)), `${i.title}, due then instead of ${dated(day0!, c.today)}.`)];
  if (i.type === 'event' && i.data.repeat) { const out = from ?? `${day0}T00:00:00.000Z`, { repeat: _, except: __, poll: ___, ...data } = i.data; return [{ do: 'create', when, say: `${i.title}${at(day, time, on)}, just this once${back}.`, item: { type: 'event', title: i.title, space: i.space, links: i.links, ...(starts ? { starts, ends: later(starts, min) } : { allDay: day }), data: { ...data, series: i.id } } as NewItem }, swap(i, { data: { except: [...i.data.except ?? [], out] } }, cap(dayShort(day0!, c.today)), `Take ${i.title} off, this time only.`)]; }
  if (starts) return [swap(i, { starts, ends: i.ends ? later(starts, min) : null, ...(i.allDay ? { allDay: null, allDayUntil: null } : {}) }, when, say)]; const last = i.allDay && i.allDayUntil ? addDays(day, daysFrom(i.allDay, i.allDayUntil)) : null; return [swap(i, { allDay: day, allDayUntil: last }, when, say)];
}
async function cancel({ r, m }: Doing, p: Extract<Part, { do: 'cancel' }>): Promise<Made[]> {
  const c = r.clock; if (/^(?:everything|all|all of (?:it|them)|it all|it|that|them)$/i.test(p.q)) return no('Say which thing to remove. Ask only removes things one by one, so that you can see each of them first.'); const every = /^(?:all(?: of)?|every)\s+(?:the |my )?/i, q = p.q.replace(every, ''), got = await meant(r, q || p.q, m, { when: p.when.day ? p.when : undefined, open: true }), { item: i } = got; await may(r, i); const when = got.day ? dated(got.day, c.today) : 'Remove';
  if (i.type === 'event' && i.data.repeat && !every.test(p.q)) { if (!p.when.day) return no(`${i.title} repeats. Take off just one, or all of them?`, [], { choices: [...(got.day ? [{ label: `Just ${dayShort(got.day, c.today)}`, as: `cancel ${i.title} on ${got.day}` }] : []), { label: 'All of them', as: `cancel all ${i.title}` }] }); return [swap(i, { data: { except: [...i.data.except ?? [], got.moment?.at ?? `${got.day}T00:00:00.000Z`] } }, when, `Take ${i.title} off, this time only.`)]; }
  // (what they've invested in goes with more than its name, as its own page says)
  if (i.type === 'money' && (i.data.kind === 'holding' || i.data.kind === 'watch')) return [{ do: 'remove', when, say: i.data.kind === 'watch' ? `Stop following ${i.title}, with any alert on it.` : `Remove ${i.title} from your investments, with what you’ve bought and sold of it.`, target: i.id }];
  return [{ do: 'remove', when, say: `Remove ${i.title}${got.moment?.at ? ` at ${timeAt(c.zone, got.moment.at)}` : ''}${every.test(p.q) && i.type === 'event' && i.data.repeat ? ', every time it repeats' : ''}.`, target: i.id }];
}
/** Marking a bill paid, as Day does it: what the others owe for a shared one is put down, and one that comes round moves on to its next day. */
async function paid(r: Records, i: Cash): Promise<Made> {
  const c = r.clock, data = paidPatch(i, r.account, c.today, c.now), people = i.data.split?.length ? (await r.spaces()).flatMap((s) => s.members) : [], known = people.length ? await r.people() : [], called = tellApart(people, known, c.zone), name = (a: string) => a === r.account ? 'you' : called.get(a) ?? 'someone';
  const owes = owedAfter(i, r.account, c.today).slice(i.data.owed?.length ?? 0).map((o) => withName(name(o.who), `${o.who === r.account ? 'owe' : 'owes'} ${withName(name(o.to), money(o.amount, i.data.currency))}`)), next = data.due;
  return swap(i, { data }, 'Paid', `${i.title}, ${money(Math.abs(i.data.amount), i.data.currency)}, marked as paid on ${dated(c.today, c.today)}.${owes.length ? ` ${cap(listOf(owes))} for it.` : ''}${next ? ` It’s next due on ${dated(next, c.today)}.` : ''}`.slice(0, 300));
}
async function done({ r, m }: Doing, p: Extract<Part, { do: 'done' }>): Promise<Made[]> {
  const c = r.clock, now = new Date(c.now).toISOString(), all = await r.things(), one = (types: Item['type'][]) => meant(r, p.q, m, { types, open: true });
  if (p.paid || best(p.q, all.filter((i) => i.type === 'money' && owes(i) && !i.data.paid), (i) => i.title).length && !best(p.q, all.filter((i) => i.type === 'task' && !i.data.done), (i) => i.title).length) { const { item: i } = await one(['money']); if (!isCash(i)) return []; await may(r, { ...i, readonly: i.readonly && !!i.data.repeat } as Item); return [await paid(r, i)]; }
  if (!best(p.q, all.filter((i) => i.type === 'task' && !i.data.done), (i) => i.title).length) for (const l of all) if (l.type === 'document' && l.data.checks && !l.sealed) { const x = l.data.checks.find((k) => !k.done && fits(p.q, k.text) > 0); if (x) { await may(r, l); return [swap(l, { data: { checks: l.data.checks.map((k) => k.id === x.id ? { ...k, done: true } : k) } }, 'Done', `Tick off ${x.text} on ${l.title}.`)]; } }
  const { item: i } = await one(['task']); await may(r, i); return [swap(i, { data: { done: now } }, 'Done', `Tick off “${i.title}”.`)];
}
/** Putting something back from the Bin. Several with one name are asked about, each by when it went; and what's asked for whole is all of it. */
async function restore({ r, m, notes }: Doing, p: Extract<Part, { do: 'restore' }>, more: boolean): Promise<Made[]> {
  const c = r.clock, open = { next: { label: 'Open the Bin', href: '/bin' } }; const want: Wanting = { ...p.meant, ...(p.meant.by ? { by: knownBy(p.meant.by, m.facts) } : {}) }, spaces = await spacesOf(r);
  const then = spanIn(want.when, c), old = !!want.when.day && (want.when.to ?? want.when.day) < addDays(c.today, -KEEPS), name = want.q ? `“${want.q}”` : '', again = (as: string) => { const at = m.typed.search(RegExp(p.text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/['"]/g, '[\'’‘"“”]').replace(/ /g, '\\s+'), 'i')); return at < 0 || !more ? as : `${m.typed.slice(0, at)}${as}${m.typed.slice(at + p.text.length)}`; };
  // (when it went and who by, as it'd be said again)
  const went = want.by || then ? ` that ${!want.by ? 'was' : want.by === 'me' ? 'I' : want.by} deleted ${then}`.trimEnd() : '', looked = await lookIn(r, want); if (!looked) return no(UNSEEN, [], open); let got: Found = looked, all = got.hits; const each = !all.length && !want.exact && !want.said ? names(want.q) : [];
  if (each.length > 1) { all = []; for (const q of each) { const x = await inBin(r, { ...want, q }); if (!x.hits.length || x.close) { notes.push(`Nothing called “${q}” is in the Bin${then ? ` from ${then.replace(/^on /, '')}` : ''}.`); continue; } if (x.hits.length > 1 && !x.many && !p.all) return whichOne(q, x.hits, { rest: each.filter((y) => y !== q).map((y) => ` and put back ${y}${went}`).join('') }); all.push(...x.hits.filter((g) => !all.includes(g))); } got = { hits: all, close: false, many: true, more: false }; if (!all.length) notes.length = 0; }
  function whichOne(q: string, hits: Gone[], { close = false, why, rest = '' }: { /** none has the name itself */ close?: boolean; /** what's said, when they aren't quite what was asked for */ why?: string; /** what else was asked for in the same words, to be asked for again with it */ rest?: string } = {}): never {
    const few = hits.slice(0, 6), called = new Set(hits.map(nameIn)).size === 1; return no(why ?? (close ? `Nothing in the Bin is called “${q}”, but ${hits.length === 1 ? 'this mentions' : 'these mention'} it.` : `${count(hits.length, 'thing')} in the Bin ${called && q ? `${hits.length === 2 ? 'are both' : 'are all'} called “${nameIn(hits[0]!)}”` : q ? `could be “${q}”` : 'could be that'}. Which did you mean?`), [], { choices: [/* (each button says what tells it from the others: their one name is in the question) */ ...few.map((g) => ({ ...(called && q && !close && !why ? { label: lineIn(g, c, spaces) } : { label: nameIn(g), detail: lineIn(g, c, spaces) }), as: again(askedFor(g, c, spaces) + rest) })), ...(!close && !why && hits.length <= 20 && !want.exact ? [{ label: hits.length === 2 ? 'Both of them' : `All ${hits.length} of them`, as: again(`Put back everything called “${q}”${got.whole ? '' : went}${rest}`) }] : [])], ...(hits.length > 6 ? open : {}) });
  }
  if (!all.length) {
    const unknown = stranger(want.by); if (unknown) throw new Say(unknown);
    // (there, but it didn't go when they thought, or it was somebody else)
    const any = want.q && !want.exact && went ? await inBin(r, { q: want.q, when: { rest: '' } }) : null; if (any?.hits.length && !any.close) return whichOne(want.q, any.hits, { why: `Nothing called ${name}${want.by ? ` that ${want.by === 'me' ? 'you' : want.by} removed` : ''} is in the Bin${then ? ` from ${then.replace(/^on /, '')}` : ''}, but ${any.hits.length === 1 ? 'this is' : `${any.hits.length} like it are`}.` });
    const live = want.exact || !want.q ? null : await stillHere(r, want.said ?? want.q) ?? await stillHere(r, want.q); if (live) return no(live.say, live.used, { detail: live.detail }); return no(old ? `What’s removed is only kept for ${KEEPS} days, so anything from then has gone for good.` : want.q ? `Nothing called ${name} is in the Bin${then ? ` from ${then.replace(/^on /, '')}` : ''}.` : `${want.by && want.by !== 'me' ? `Nothing that ${want.by} removed` : 'Nothing'} is in the Bin${then ? ` from ${then.replace(/^on /, '')}` : ''}.`, [], { ...(old ? {} : { detail: r.offline ? ONLY_KEPT : STAYS }), ...open }); }
  if (p.last) all = all.slice(0, p.last); else if (got.close) { if (all.length > 1) return whichOne(want.q, all, { close: true }); notes.push(`Nothing in the Bin is called ${name}, but this mentions it.`); }
  // (two that nothing here tells apart are put back together, and either can be switched off)
  else if (all.length > 1 && !got.many && !p.all && new Set(all.map((g) => askedFor(g, c, spaces))).size > 1) return whichOne(got.whole ? want.said! : want.q, all);
  const may = all.filter((g) => g.of === 'letter' || !whyNot({ ...g.row, readonly: false } as unknown as Item, spaces)), shut = all.filter((g) => !may.includes(g)); if (shut.length) { const g = shut[0]!, why = whyNot({ ...(g as Extract<Gone, { of: 'thing' }>).row, readonly: false } as unknown as Item, spaces), said = `${shut.length === 1 ? `${goneIn(g)} can’t` : `${count(shut.length, 'thing')} can’t`} be put back from here. ${why}`; if (!may.length) return no(said, shut.slice(0, 6).map((x) => usedGone(x, c, spaces)), open); notes.push(said); }
  if (may.length > 20 || got.more && p.all) return no(`That’s ${got.more ? 'more than ' : ''}${count(may.length, 'thing')}, and a plan can have 20. The Bin can put back as many as you choose.`, [], open);
  // (what was removed here and hasn't been sent comes back with no connection. The rest waits for one)
  const wait = r.offline ? may.filter((g) => g.of === 'letter' || !g.here) : []; if (wait.length) notes.push(wait.length === may.length ? `Putting ${may.length === 1 ? 'it' : 'them'} back needs a connection, so approve this once you’re online.` : `${wait.length < 3 ? cap(listOf(wait.map(named))) : `${wait.length} of these`} can’t be put back until you’re online.`);
  return may.map((g): Made => ({ do: 'restore', when: kindIn(g), say: restoreSaid(g, c, spaces), target: g.row.id, gone: g, space: sharedIn(g, spaces) }));
}
let made = 0; const check = () => `k${Date.now().toString(36)}${(++made).toString(36)}`;
async function put({ r, m, notes }: Doing, p: Extract<Part, { do: 'put' }>): Promise<Made[]> {
  const all = listNamed(p.list, await r.things()), spaces = await r.spaces(), i = all.length > 1 && fits(p.list, all[0]!.title.replace(/\s+list$/i, '')) < 1 ? no('Which list?', [], { choices: all.slice(0, 6).map((x) => ({ label: x.title, as: m.typed.replace(new RegExp(p.list.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'), () => x.title.replace(/\s+list$/i, '')) })) }) : all[0];
  if (!i) { const title = `${cap(p.list)}${/^(?:shopping|packing)$/i.test(p.list) ? ' list' : ''}`; notes.push(`There’s no ${uncap(title)}${/list$/i.test(title) ? '' : ' list'} yet, so this makes one.`); return [add({ type: 'document', title, data: { kind: 'list', checks: checksOf(p.what.join('\n'), check) } }, r.clock)]; }
  await may(r, i); const checks = i.data.checks ?? [], had = p.what.filter((x) => checks.some((k) => !k.done && flat(k.text) === flat(x))), fresh = p.what.filter((x) => !had.includes(x)); if (had.length) notes.push(`${listOf(had)} ${had.length === 1 ? 'is' : 'are'} on ${i.title} already.`); if (!fresh.length) return []; if (checks.length + fresh.length > 500) return no(`${i.title} is full.`);
  const shared = spaces.find((s) => s.id === i.space); return [swap(i, { data: { checks: [...checks, ...checksOf(fresh.join('\n'), check)] } }, 'List', `Add ${listOf(fresh.map(uncap))} to ${i.title}${shared && shared.kind !== 'private' ? `, shared in ${shared.name}` : ''}.`.slice(0, 300))];
}
async function step(d: Doing, p: Part, more = false): Promise<Made[]> {
  const { r, m, on } = d, c = r.clock, w = 'when' in p ? p.when : { rest: '' };
  switch (p.do) {
    case 'session': return session(d, p); case 'meal': return mealPlan(d, p); case 'event': return event(d, p); case 'message': return message(d, p); case 'move': return move(d, p); case 'cancel': return cancel(d, p); case 'done': return done(d, p); case 'put': return put(d, p); case 'restore': return restore(d, p, more); case 'week': case 'ease': case 'pack': case 'owed': return job(d, p);
    case 'remind': { const time = w.time ?? (w.part ? PART_AT[w.part] : undefined), day = dayOf(w, c, time) ?? on, due = day && time ? instantOn(c.zone, day, time) : day; if (day && day < c.today) return no(`${cap(dayShort(day, c.today))} has gone already.`); if (w.note) d.notes.push(w.note); if (!due && /\bremind/i.test(m.typed)) d.notes.push('No day was said, so it’s a to-do and nothing will remind you. Say when and it will.'); return [add({ type: 'task', title: p.title, data: { ...(due ? { due } : {}), ...(due && time ? { alert: due } : {}), ...(w.repeat && due ? { repeat: w.repeat } : {}) } }, c, on)]; }
    case 'note': { const [first = '', ...rest] = p.text.split('\n'), title = first.length > 60 ? `${first.slice(0, 59)}…` : first, body = title === first ? rest.join('\n').trim() : p.text; d.notes.push('A note made here isn’t sealed. To seal one, write it in Library.'); return [add({ type: 'document', title, data: { kind: 'note', ...(body ? { body: bodyOf(body) } : {}) } }, c)]; }
    case 'list': return [add({ type: 'document', title: p.title, data: { kind: 'list', checks: checksOf(p.lines.join('\n'), check) } }, c)];
    case 'bill': return [add({ type: 'money', title: p.title, data: { kind: 'bill', amount: -p.amount, currency: p.currency, payee: p.title, ...(w.day ? { due: w.day } : {}), ...(w.repeat ? { repeat: w.repeat } : {}) } }, c)];
    case 'trip': return [add({ type: 'trip', title: p.title, allDay: w.day!, ...(w.to ? { allDayUntil: w.to } : {}), data: { place: p.place, parts: [] } }, c)];
    case 'birthday': { const hit = await whoIs(r, [p.who], m), i = hit[0] && recordOf(hit[0], await r.things()), birthday = `--${w.day!.slice(5)}`, say = `${dateName(w.day!, w.day!)}`; if (i) { await may(r, i); return [swap(i, { data: { birthday } }, 'Birthday', `${i.title}’s birthday is ${say}.`)]; } const name = hit[0]?.name ?? cap(p.who); return [{ do: 'create', when: 'Birthday', say: `Add ${name} to People, with a birthday on ${say}.`, item: { type: 'person', title: name, data: { kind: 'person', birthday, emails: [], phones: [], ...(hit[0]?.account ? { account: hit[0].account } : {}) } } }]; }
    case 'rename': { const { item: i } = await meant(r, p.q, m); await may(r, i); if (i.type === 'money' && !owes(i) && i.source === 'gen1-markets') return no(`${i.title} gets its name from the older InFlite, so it can’t be renamed until your investments have moved.`, [usedOf(i, c)]); return [swap(i, { title: p.title }, 'Rename', `“${i.title}” becomes “${p.title}”.`)]; }
  }
}
/** What a job can do with what's there: the very item it means, whatever else is called the same. */
function handsOf(d: Doing): jobs.Hands {
  const only = (i: Item): Records => ({ ...d.r, things: async () => (await d.r.things()).filter((x) => x.id === i.id || x.type !== i.type || flat(x.title) !== flat(i.title)) });
  return { notes: d.notes, add: (item) => add(item, d.r.clock), move: async (i, day, time) => { try { return await move({ ...d, r: only(i) }, { do: 'move', q: i.title, when: { rest: '', day, ...(time ? { time } : {}) } }); } catch (e) { if (e instanceof Say) return []; throw e; } } };
}
async function job(d: Doing, p: Extract<Part, { do: 'week' | 'ease' | 'pack' | 'owed' }>): Promise<Made[]> { const h = handsOf(d), got = p.do === 'week' ? await jobs.week(d.r, p.when, h) : p.do === 'ease' ? await jobs.ease(d.r, p.when, h) : p.do === 'pack' ? await jobs.pack(d.r, p.q, h, check) : await jobs.owed(d.r, p.q, h); if ('no' in got) { d.notes.length = 0; throw new Say(got.no); } return got.steps; }
const letters = 'abcdefghijklmnopqrst';
/** What a plan's called afterwards, in the history and beside whatever it made. */
export const nameFor = (steps: Step[], day: string | undefined, c: Clock) => day ? `Plan for ${dated(day, c.today)}` : steps.length === 1 ? cap(steps[0]!.do === 'draft' ? `A message ${steps[0]!.say.split(':')[0]}` : steps[0]!.say.replace(/\.$/, '')).slice(0, 200) : `${count(steps.length, 'change')} you asked for`;

/** What Ask reads, once the parts so far are done: two things asked of one list, of one repeat or of one day follow on from each other. */
function following(r: Records, out: Made[]): Records {
  const ids = new Set(out.flatMap((s) => s.target ?? [])); if (!ids.size) return r;
  const things = async () => { const by = new Map<string, Item | null>(); return (await r.things()).flatMap((i) => { for (const s of out) if (s.target === i.id) { const was = by.get(i.id) === undefined ? i : by.get(i.id), p = patchOf(s as Step); by.set(i.id, s.do === 'remove' || !was ? null : { ...(p ? patched(was, p) : was), version: was.version + 1 } as Item); } const now = by.get(i.id); return now === undefined ? [i] : now ? [now] : []; }); };
  return { ...r, things, days: async (from, to) => {
    const [days, all] = await Promise.all([r.days(from, to), things()]), again = new Map(daysFromThings(all.filter((i) => ids.has(i.id)), from, to, r.clock).map((d) => [d.date, d.moments]));
    return days.map((d) => ({ ...d, moments: [...d.moments.filter((m) => !m.item || !ids.has(m.item)), ...again.get(d.date) ?? []] }));
  } };
}
/** In their order, with those on one thing in the order they were asked for: each was written for what the one before it leaves. */
function inTurn(sorted: Made[], asked: Made[]): Made[] { const next = new Map<string, Made[]>(); for (const s of asked) if (s.target) next.set(s.target, [...next.get(s.target) ?? [], s]); return sorted.map((s) => s.target ? next.get(s.target)!.shift()! : s); }
/** Everything asked for, as steps. What can't be done is said: on its own when nothing can, and beside the plan otherwise. */
export async function propose(ask: Extract<Intent, { kind: 'plan' }>, r: Records, m: Making): Promise<Planned> {
  const c = r.clock, on = ask.day?.day, notes: string[] = [], out: Made[] = [], bad: Answer[] = [];
  for (const p of ask.parts) try {
    // (what's being put back isn't here to be changed yet, and a second one of the same name isn't what was meant)
    const q = p.do === 'put' ? p.list : p.do === 'move' || p.do === 'cancel' || p.do === 'done' || p.do === 'rename' ? p.q : '', back = q ? out.find((s) => s.gone && fits(q, nameIn(s.gone)) > 0) : undefined; if (back && !(await r.things()).some((i) => i.title && fits(q, i.title) >= fits(q, nameIn(back.gone!)))) return no(`${goneIn(back.gone!)} isn’t back yet. Approve this first, then ask for the rest.`);
    const got = await step({ r: following(r, out), m, on, around: !!ask.day, notes }, p, ask.parts.length > 1); out.push(...got.filter((s) => !s.gone || !out.some((x) => x.target === s.target)));
  } catch (e) { if (!(e instanceof Say)) throw e; if (e.answer.choices) return { no: e.answer }; bad.push(e.answer); }
  if (!out.length) return { no: bad[0] ? { ...bad[0], ...(notes.length ? { detail: notes.join(' ') } : {}) } : { ...(notes.length === 1 ? { say: notes[0]! } : { say: 'There’s nothing to change.', detail: notes.join(' ') }), used: [], ...(on ? { next: { label: `Open ${dayShort(on, c.today)}`, href: `/day/${on}` } } : {}) } };
  if (out.length > 20) return { no: { say: 'That’s more than 20 changes. Ask for some of them at a time.', used: [] } };
  // (on a day being planned, in the order it'll happen; then what's before it, then what's written)
  const place = (s: Made) => s.do === 'draft' ? 2 : on && s.when && /^\d\d:\d\d$/.test(s.when) ? 0 : 1; const inOrder = on ? inTurn([...out].sort((a, b) => place(a) - place(b) || (place(a) === 0 ? (a.when! < b.when! ? -1 : 1) : 0)), out) : out;
  const steps = inOrder.map((s, i): Step => ({ ...s, id: letters[i]!, ...(s.item && !s.item.id ? { item: { ...s.item, id: m.id(s.item.type) } } : {}) })); return { plan: { title: nameFor(steps, on, c), steps, notes: [...notes, ...bad.map((b) => b.say)], ...(on ? { day: on } : {}) } };
}

/* ---- changing a plan before it's approved ---- */
/** What someone can put right in a step: its words, its day and time, or what a message says. */
export interface Edits { title?: string; day?: string; time?: string; text?: string }
export function editable(s: Step, c: Clock): Edits {
  if (s.draft) return { text: s.draft.text }; if (s.do === 'move-session') { const t = String(s.args?.starts ?? ''); return { day: dayAt(c.zone, t), time: timeAt(c.zone, t) }; } const i = s.do === 'create' ? s.item : undefined; if (!i) return {};
  if (i.type === 'event' || i.type === 'activity') return { title: i.title, ...(i.starts ? { day: dayAt(c.zone, i.starts), time: timeAt(c.zone, i.starts) } : { day: i.allDay }) }; if (i.type === 'task') { const d = i.data.due; return { title: i.title, day: d ? d.length > 10 ? dayAt(c.zone, d) : d : '', ...(d && d.length > 10 ? { time: timeAt(c.zone, d) } : {}) }; } return { title: i.title };
}
export function edited(s: Step, e: Edits, c: Clock, on?: string): Step {
  const had = editable(s, c), title = e.title?.trim() || had.title, day = e.day ?? had.day, time = e.time ?? had.time;
  if (s.draft) { const text = e.text?.trim() || s.draft.text; return { ...s, draft: { ...s.draft, text }, say: saidDraft(s.say.replace(/^to /, '').split(': “')[0]!, text) }; }
  if (s.do === 'move-session' && day && time) { const name = s.say.split(/, | at \d/)[0]!, long = /, \d[^,.]*/.exec(s.say)?.[0] ?? ''; return { ...s, args: { ...s.args, starts: instantOn(c.zone, day, time) }, when: label(day, time, on, c), say: `${name}${at(day, time, on)}${long}.` }; }
  const i = s.item; if (s.do !== 'create' || !i || !title) return s; const base = { ...i, title } as NewItem;
  if ((base.type === 'event' || base.type === 'activity') && day) { const min = lengthOf(i as { starts?: string; ends?: string; data: object }) ?? 60, starts = time ? instantOn(c.zone, day, time) : undefined, next = { ...base, starts, ends: starts && base.type === 'event' ? later(starts, min) : undefined, allDay: starts ? undefined : day, allDayUntil: !starts && i.allDay && i.allDayUntil ? addDays(day, daysFrom(i.allDay, i.allDayUntil)) : undefined }, item = JSON.parse(JSON.stringify(next)) as NewItem; return { ...s, item, ...said(item, c, on) }; }
  if (base.type === 'task') { const due = day ? time ? instantOn(c.zone, day, time) : day : undefined, item = JSON.parse(JSON.stringify({ ...base, data: { ...base.data, due, alert: time ? due : undefined } })) as NewItem; return { ...s, item, ...said(item, c, on) }; }
  return { ...s, item: base, ...said(base, c, on) };
}
/** The same, with what's been switched off still off. Being talked about switches a part back on. */
export function revised(o: { steps: Step[]; off: string[]; on?: string }, p: Part, c: Clock): { steps: Step[]; off: string[] } | null {
  const on = o.steps.filter((s) => !o.off.includes(s.id)), had = revise(on, p, c, o.on), all = had ? null : revise(o.steps, p, c, o.on); if (!had && !all) return null; const now = new Map((had ?? all!).map((s) => [s.id, s]));
  const steps = o.steps.flatMap((s) => now.get(s.id) ?? (had && o.off.includes(s.id) ? s : [])); return { steps, off: o.off.filter((id) => steps.some((s) => s.id === id && o.steps.includes(s))) };
}
/** "Make the ride 10am" or "drop the reminder", about the plan that's waiting: its steps as they'd be, or null when it isn't about them. */
export function revise(steps: Step[], p: Part, c: Clock, on?: string): Step[] | null {
  if (p.do !== 'move' && p.do !== 'cancel') return null; const name = (s: Step) => `${s.item?.title ?? ''} ${s.say} ${s.do === 'draft' ? 'message draft email' : ''} ${s.item?.type === 'task' ? 'reminder to-do' : ''} ${s.item?.type ?? ''}`, hit = steps.filter((s) => fits(p.q, name(s)) > 0); if (hit.length !== 1) return null;
  if (p.do === 'cancel') return p.when.day ? null : steps.filter((s) => s !== hit[0]); const was = editable(hit[0]!, c), w = p.when; if (!was.day && was.title === undefined) return null; let time = w.time; if (time && w.guessed && time < '12:00' && was.time && was.time >= '12:00') time = clockOf(minutesOf(time) + 720);
  if (p.by !== undefined && was.day && was.time) { const n = new Date(Date.parse(instantOn(c.zone, was.day, was.time)) + p.by * MIN).toISOString(); return steps.map((s) => s === hit[0] ? edited(s, { day: dayAt(c.zone, n), time: timeAt(c.zone, n) }, c, on) : s); } if (!time && !w.day) return null; return steps.map((s) => s === hit[0] ? edited(s, { ...(w.day && !w.assumed ? { day: w.day } : {}), ...(time ? { time } : {}) }, c, on) : s);
}

/* ---- afterwards ---- */
const NUMBERS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'], THE: Record<string, string> = { ride: 'the ride', run: 'the run', swim: 'the swim', walk: 'the walk', strength: 'the session', other: 'the session' };
export const toWhom = (s: Step) => /^to (.+?): “/.exec(s.say)?.[1] ?? 'them';
const ours = (who: string) => /[^s]$/.test(who) ? `${who}’s` : `${who}’`;
/** What came of a plan, and where to look at it. `done` are the steps that were. */
export function receiptOf(done: Step[], c: Clock, plan: string, on?: string): { title: string; text: string; go?: { label: string; href: string } } {
  const inDay: string[] = [], { said, go: there } = backs(done, c), sent: string[] = []; let reminders = 0, first: string | undefined, go: { label: string; href: string } | undefined = there; const seen = (day?: string) => { if (day && (!first || day < first)) first = day; }, opens = (label: string, href: string) => { go ??= { label, href }; };
  for (const s of done) {
    const i = s.item; if (s.do === 'restore') continue; if (s.do === 'draft') { sent.push(toWhom(s)); continue; } if (s.do === 'move-session') { inDay.push(s.say.split(/, | at \d/)[0]!); seen(dayAt(c.zone, String(s.args?.starts))); continue; } if (s.do === 'training') { const t = s.training; if (t?.what === 'session') { inDay.push(typeof t.workout === 'string' ? 'the session' : `“${t.workout.name}”`); seen(t.day); } else if (t?.what === 'went') said.push('How it went is kept.'); else { const now = t?.what === 'number' ? 'Your numbers are changed.' : t?.what === 'goal' || t?.what === 'let-go' && t.of === 'goal' ? 'Your goals are changed.' : t?.what === 'race' || t?.what === 'let-go' ? 'Your races are changed, and your plan’s been made again.' : 'Your plan’s been made again.'; if (!said.includes(now)) said.push(now); opens('Open Fitness', '/fitness'); } continue; } if (!i) { const gone = s.do === 'remove' && /^Remove (?:“(.+)”|(.+?)(?: at \d\d:\d\d)?)(?: from .+?, for everyone in it|, every time it repeats)?\.$/.exec(s.say); const day = s.do === 'settle' && /^Settle (“.+”) on /.exec(s.say); if (day) { said.push(`${day[1]} is in everyone’s day.`); seen(dayAt(c.zone, String(s.args?.starts))); continue; } said.push(gone ? removedSaid(`“${gone[1] ?? gone[2]}”`) : s.say); const p = s.patch; seen(p?.starts ? dayAt(c.zone, p.starts) : p?.allDay ?? undefined); if (s.do === 'change' && s.target) opens('Open it', `/item/${s.target}`); continue; }
    if (i.type === 'activity') { inDay.push(THE[i.data.sport ?? 'other']!); seen(i.starts && dayAt(c.zone, i.starts)); } else if (i.type === 'event') { inDay.push(i.title); seen(i.starts ? dayAt(c.zone, i.starts) : i.allDay); } else if (i.type === 'task') { if (i.data.due) { reminders++; seen(i.data.due.length > 10 ? dayAt(c.zone, i.data.due) : i.data.due); } else { inDay.push(`“${i.title}”`); seen(c.today); } }
    else if (i.type === 'document') { said.push(`${i.data.kind === 'note' ? 'The note' : i.title} is in Library.`); opens('Open it', `/${i.data.kind === 'note' ? 'note' : 'list'}/${i.id}`); } else if (i.type === 'money') { said.push(`${i.title} is in Money${i.data.due ? ' and your calendar' : ''}.`); opens('Open Money', '/money'); } else if (i.type === 'trip') { said.push(`${i.title} is in Library.`); opens('Open the trip', `/trip/${i.id}`); } else { said.push(`${i.title} is in People.`); opens('Open People', '/people'); }
  }
  if (reminders) inDay.push(reminders === 1 ? 'the reminder' : `the ${reminders} reminders`); const texts = [...(inDay.length ? [`${cap(listOf(inDay))} ${inDay.length > 1 || reminders > 1 ? 'are' : 'is'} in your calendar.`] : []), ...said, ...(sent.length ? [sent.length === 1 ? `${cap(ours(sent[0]!))} message is a draft until you send it.` : `The messages to ${listOf(sent)} are drafts until you send them.`] : [])], n = done.length, day = on ?? first;
  if (inDay.length || (day && !go)) go = { label: 'See the day', href: day && day !== c.today ? `/day/${day}` : '/' }; const letter = done.find((s) => s.do === 'draft'); if (!go && letter) go = { label: 'Read the draft', href: `/mail/${plan}_${letter.id}` };
  return { title: `Done. ${n === 1 ? 'One thing' : `${NUMBERS[n] ?? n} things`} changed.`, text: texts.join(' '), ...(go ? { go } : {}) };
}
/** Who put a plan forward, for one that's opened from somewhere else. */
/** What's said under that: what it did, that it's been put back, and what of it wasn't done. `left`: how many parts. */
export function doneSaid(o: { state: string; steps: { do: string }[]; here: boolean }, text: string, left: number, online: boolean): string {
  if (o.state === 'undone') return !o.steps.some((s) => s.do === 'restore') ? 'Everything it did has been put back.' : o.steps.every((s) => s.do === 'restore') ? 'What it put back is in the Bin again.' : 'Everything it did has been undone.';
  return `${o.here && !online && o.steps.some((s) => s.do !== 'restore') ? 'It’s kept on this device until you’re online. ' : ''}${text}${left > 0 ? ` ${left === 1 ? 'One part wasn’t' : `${left} parts weren’t`} done.` : ''}`;
}
export function proposedBy(p: { by: string; from?: { name: string }; asked?: string }): string { return p.by === 'rule' ? 'Suggested by one of your rules.' : p.by === 'app' ? `Asked for by ${p.from?.name ?? 'an app you’ve let in'}${p.asked ? `: “${p.asked}”` : ''}.` : p.asked ? `You asked: “${p.asked}”` : 'You asked for this.'; }
