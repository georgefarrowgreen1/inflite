// Jobs that come to several steps: what's loose put into the week, what to pack for a trip, a bill made into something to do.
// Each is a plan like any other, every step of it seen, switched off or changed before anything's done.
import type { Item, ItemOf, NewItem } from '@inflite/contract';
import { addDays, cap, dayAt, dayShort, daysFrom, instantOn, listOf, money, timeAt, weekdayName } from '../../parts/words.ts';
import { checksOf } from '../../parts/draft.ts';
import { whyNot } from '../../parts/rights.ts';
import { hoursOn } from '../../parts/sky.ts';
import { spotOf } from './answers.ts';
import { USUAL, skySaid, slots } from './judge.ts';
import type { Sport } from './read.ts';
import { best, clockOf, flat, minutesOf, momentsOf, onDay, owes, usedOf, type Answer, type Records, type Step } from './records.ts';
import type { When } from './when.ts';

type Made = Omit<Step, 'id'>; type Got = { steps: Made[] } | { no: Answer };
/** What the planner does with an item already: a day for a to-do, a time for a session. */
export interface Hands { move(i: Item, day: string, time?: string): Promise<Made[]>; add(item: NewItem): Made; notes: string[] }
const none = (say: string, more: Partial<Answer> = {}): Got => ({ no: { say, used: [], ...more } }), MOST = 6;

/** What's late or has no day goes on the days with least on them, and a session that would be in the rain goes to when it's dry. */
export async function week(r: Records, w: When, h: Hands): Promise<Got> {
  const c = r.clock, from = w.day && w.day > c.today ? w.day : c.today, to = w.to && w.to > from ? w.to : addDays(from, 6), [all, spaces, days] = await Promise.all([r.things(), r.spaces(), r.days(from, to)]), steps: Made[] = [], dueOf = (i: ItemOf<'task'>) => i.data.due && (i.data.due.length > 10 ? dayAt(c.zone, i.data.due) : i.data.due), late = Number(timeAt(c.zone, c.now).slice(0, 2)) >= 18;
  if (to < c.today) return none('That week has been and gone.');
  const loose = all.filter((i): i is ItemOf<'task'> => i.type === 'task' && !i.data.done && !i.data.repeat && !i.sealed && !!i.title && !whyNot(i, spaces) && (!i.data.due || dueOf(i)! < c.today)).sort((a, b) => (dueOf(a) ?? '9') < (dueOf(b) ?? '9') ? -1 : 1), load = new Map(days.filter((d) => d.date >= c.today && !(late && d.date === c.today)).map((d) => [d.date, d.moments.filter((m) => m.type !== 'message' && !loose.some((x) => x.id === m.item)).reduce((n, m) => n + (m.slot === 'timed' ? m.at && m.until ? Math.min(4, (Date.parse(m.until) - Date.parse(m.at)) / 36e5) : 1 : .5), 0)]));
  for (const i of loose.slice(0, MOST)) { const day = [...load].sort((a, b) => (a[1] + daysFrom(from, a[0]) * (dueOf(i) ? .8 : .1)) - (b[1] + daysFrom(from, b[0]) * (dueOf(i) ? .8 : .1)))[0]?.[0]; if (!day) break; steps.push(...await h.move(i, day)); load.set(day, load.get(day)! + 1.5); }
  if (loose.length > MOST) h.notes.push(`There are ${loose.length - MOST} more to-dos without a day. Ask again once these are done.`);
  const out = all.filter((i): i is ItemOf<'activity'> => i.type === 'activity' && !!i.data.planned && !i.data.done && !!i.starts && Date.parse(i.starts) > c.now && ['ride', 'run', 'walk'].includes(i.data.sport) && !/\b(?:turbo|indoor|trainer|zwift|treadmill)\b/i.test(i.title) && !whyNot(i, spaces) && dayAt(c.zone, i.starts) >= from && dayAt(c.zone, i.starts) <= to), had = new Set(out.map((i) => dayAt(c.zone, i.starts!)));
  if (r.home) for (const i of out.slice(0, 5)) {
    const day = dayAt(c.zone, i.starts!), at = minutesOf(timeAt(c.zone, i.starts!)), minutes = i.data.minutes ?? USUAL[i.data.sport as Sport], f = await r.weather(r.home, day === c.today ? undefined : day).catch(() => null), wet = f && hoursOn(f, day).some((x) => x.rain && minutesOf(x.time) + 60 > at && minutesOf(x.time) < at + minutes); if (!wet) continue;
    const dry = (await slots(r, { sport: i.data.sport as Sport, minutes, from, to, not: i.id })).all.filter((s) => s.dry && !s.dark && (s.day === day || !had.has(s.day)) && (s.day > c.today || day === c.today)).sort((x, y) => y.good - Math.abs(daysFrom(day, y.day)) * 6 - (x.good - Math.abs(daysFrom(day, x.day)) * 6))[0]; if (!dry) { h.notes.push(`${i.title} is likely to be wet ${onDay(day, c.today)}, and there’s no dry gap to move it to.`); continue; }
    had.add(dry.day); had.delete(day); const [step] = await h.move(i, dry.day, clockOf(dry.from)); if (step) steps.push({ ...step, say: `${step.say.replace(/\.$/, '')}: it looks wet then, and this is ${skySaid(dry)}.`.slice(0, 300) });
  }
  const bills = all.filter((i): i is ItemOf<'money'> => i.type === 'money' && owes(i) && i.data.kind === 'bill' && !i.data.paid && !!i.data.due && i.data.due >= c.today && i.data.due <= to); if (bills.length) h.notes.push(`${listOf(bills.slice(0, 3).map((i) => `${i.title} is due ${onDay(i.data.due!, c.today)}`))}.`);
  const booked = momentsOf(days).filter((m) => m.slot === 'timed' && m.type !== 'message' && !m.past), busy = [...load].sort((a, b) => b[1] - a[1])[0], free = [...load].filter(([, n]) => n < .5).map(([d]) => d === c.today ? 'today' : weekdayName(d)); if (steps.length && free.length && free.length < 6) h.notes.push(`${cap(listOf(free))} ${free.length === 1 ? 'has' : 'have'} nothing booked.`);
  return steps.length ? { steps } : none(`Your week’s in good order: nothing’s late, and nothing’s without a day.${booked.length ? ` ${cap(dayShort(busy![0], c.today))} is the busiest.` : ''}`, { ...(h.notes.length ? { detail: h.notes.join(' ') } : {}), next: { label: 'Open the week', href: '/week' } });
}

/** Less in one day. Only what's theirs alone can wait: a to-do that isn't a bill, and a session. Whatever has a time or somebody else in it stays, and is named. */
export async function ease(r: Records, w: When, h: Hands): Promise<Got> {
  const c = r.clock, day = w.day && w.day > c.today ? w.day : c.today, to = addDays(day, 6), on = onDay(day, c.today), [all, spaces, days] = await Promise.all([r.things(), r.spaces(), r.days(day, to)]), its = momentsOf(days.filter((d) => d.date === day)).filter((m) => m.type !== 'message' && !m.past), ids = new Set(its.map((m) => m.item));
  const can = all.filter((i): i is ItemOf<'task'> | ItemOf<'activity'> => ids.has(i.id) && !i.sealed && !!i.title && !whyNot(i, spaces) && (i.type === 'task' && !i.data.done && !i.data.repeat || i.type === 'activity' && !!i.data.planned && !i.data.done)), sport = new Set(days.filter((d) => d.moments.some((m) => m.type === 'activity')).map((d) => d.date)), load = new Map(days.filter((d) => d.date > day).map((d) => [d.date, d.moments.filter((m) => m.type !== 'message').length])), steps: Made[] = [];
  for (const i of can.slice(0, MOST)) { const to = [...load].filter(([d]) => i.type === 'task' || !sport.has(d)).sort((a, b) => a[1] + daysFrom(day, a[0]) * .3 - (b[1] + daysFrom(day, b[0]) * .3))[0]?.[0]; if (!to) continue; const got = await h.move(i, to); if (!got.length) continue; steps.push(...got); load.set(to, load.get(to)! + 1); if (i.type === 'activity') sport.add(to); }
  const moved = new Set(steps.map((s) => s.target)), stay = [...new Set(its.filter((m) => !moved.has(m.item) && !m.sealed && m.title).map((m) => m.title))], left = stay.length ? `${cap(listOf(stay.slice(0, 4)))} ${stay.length === 1 ? 'stays' : 'stay'} where ${stay.length === 1 ? 'it is' : 'they are'}.` : ''; if (steps.length) { if (left) h.notes.push(left); return { steps }; }
  return none(its.length ? `Nothing ${on} can wait by itself: only you know whether ${listOf(stay.slice(0, 3)) || 'what’s there'} could.` : `There’s nothing ${on} to take out.`, { used: its.flatMap((m) => all.find((i) => i.id === m.item) ?? []).slice(0, 4).map((i) => usedOf(i, c)) });
}

/** What to take, from how long it is, how they're getting there and what the sky's doing. */
export async function pack(r: Records, q: string | undefined, h: Hands, id: () => string): Promise<Got> {
  const c = r.clock, all = await r.things(), trips = all.filter((i): i is ItemOf<'trip'> => i.type === 'trip' && (i.allDayUntil ?? i.allDay ?? '9') >= c.today).sort((a, b) => (a.allDay ?? '9') < (b.allDay ?? '9') ? -1 : 1), trip = q ? best(q, trips, (i) => `${i.title} ${i.data.place ?? ''}`)[0] : trips[0], place = trip?.data.place ?? (q ? cap(q) : ''), title = place ? `Packing for ${place}` : 'Packing', had = all.find((i) => i.type === 'document' && i.data.kind === 'list' && flat(i.title) === flat(title)); if (had) return { no: { say: `${had.title} is there already.`, used: [usedOf(had, c)] } };
  const days = trip?.allDay ? daysFrom(trip.allDay, trip.allDayUntil ?? trip.allDay) + 1 : 0, nights = Math.max(0, days - 1), parts = trip?.data.parts ?? [], flies = parts.some((p) => p.kind === 'flight'), clothes = days > 1 ? `Clothes for ${days} days` : 'Clothes', lines = [clothes, ...(nights ? ['Nightwear', 'Wash bag'] : []), 'Phone charger', 'Any medicines', ...(flies ? ['Passport', 'Boarding passes', 'Plug adaptor'] : parts.length ? ['Tickets'] : []), 'Keys and cards'];
  if (trip?.allDay && daysFrom(c.today, trip.allDay) < 10 && place) { const spot = await spotOf(r, place).catch(() => null), f = spot && await r.weather(spot, trip.allDay <= c.today ? undefined : trip.allDay).catch(() => null), its = f?.days.filter((d) => d.date >= trip.allDay! && d.date <= (trip.allDayUntil ?? trip.allDay!)) ?? []; if (its.length) { if (its.some((d) => d.mm >= 1 || (d.chance ?? 0) >= 50)) lines.push('Waterproof'); if (its.some((d) => d.low < 8)) lines.push('Warm coat'); if (its.some((d) => d.high > 21)) lines.push('Sun cream', 'Sunglasses'); h.notes.push('What to wear is from the forecast there.'); } } else if (trip) h.notes.push('It’s too soon for a forecast there, so add what the weather needs nearer the time.');
  if (!trip) h.notes.push(place ? `There’s no trip to ${place} in your diary, so these are the usual things.` : 'There’s no trip in your diary, so these are the usual things.');
  return { steps: [h.add({ type: 'document', title, ...(trip ? { links: [trip.id] } : {}), data: { kind: 'list', checks: checksOf(lines.join('\n'), id) } })] };
}

/** "Pay the water bill", on the day it's due, with a word that morning. */
export async function owed(r: Records, q: string, h: Hands): Promise<Got> {
  const c = r.clock, bills = (await r.things()).filter((i): i is ItemOf<'money'> => i.type === 'money' && owes(i) && !i.data.paid && !!i.title && !!i.data.due), i = best(q, bills, (x) => x.title)[0] ?? best(q.replace(/\s*bill$/i, ''), bills, (x) => x.title)[0]; if (!i) return none(`No bill called “${q}” with a date on it was found.`, { next: { label: 'Open Money', href: '/money' }, none: true });
  const day = i.data.due! < c.today ? c.today : i.data.due!, now = timeAt(c.zone, c.now), at = day > c.today || now < '09:00' ? '09:00' : now < '18:00' ? '18:00' : '', due = at ? instantOn(c.zone, day, at) : day; if (i.data.due! < c.today) h.notes.push(`It was due ${onDay(i.data.due!, c.today)}.`);
  return { steps: [h.add({ type: 'task', title: `Pay ${/^(?:the|my|our) /i.test(i.title) ? i.title : `the ${/^[A-Z]{2}|\s\p{Lu}/u.test(i.title) ? i.title : i.title.charAt(0).toLowerCase() + i.title.slice(1)}`}, ${money(Math.abs(i.data.amount), i.data.currency)}`, links: [i.id], data: { due, ...(at ? { alert: due } : {}) } })] };
}
