// What someone fills in to add or change something, apart from how it looks: a draft, what's wrong with it, and what's sent.
// Days and times are as the person's own clocks have them until the last moment. Pure.
import type { Item, ItemData, NewItem } from '@inflite/contract';
import type { Patch } from '@inflite/client';
import { HOUR, MIN, addDays, dayAt, daysFrom, instantOn, isDay, timeAt, unitsOf, weekday } from './words.ts';

export const addKinds = ['event', 'todo', 'note', 'list', 'place', 'person', 'bill', 'trip'] as const;
export type AddKind = (typeof addKinds)[number];
/** What an address calls each of them (`/new/reminder`). */
const ALSO: Record<string, AddKind> = { task: 'todo', reminder: 'todo', 'to-do': 'todo', money: 'bill', birthday: 'person', document: 'note' };
export const kindOf = (t: string | undefined): AddKind | undefined => (addKinds as readonly string[]).includes(t ?? '') ? t as AddKind : ALSO[t ?? ''];
export type Repeat = NonNullable<ItemData['event']['repeat']>;
export interface Draft {
  kind: AddKind; title: string; space: string;
  /** the first day, or when it's due; and the last, when that's another */ day: string; until: string; from: string; to: string; allDay: boolean;
  /** the clocks it's kept on, for a repeat */ zone: string; repeat: Repeat | null; /** a copy of a repeat: the times it's left out */ except?: string[]; /** minutes before; a whole day counts back from nine that morning */ alerts: number[];
  /** event: ids of people */ people: string[]; /** event: times to vote on, instead of one */ vote: boolean; times: { id: string; day: string; from: string }[];
  /** where, in words */ place: string; notes: string; /** list: one on each line */ lines: string; sealed: boolean;
  /** place */ at: { lat: number; lon: number } | null; address: string;
  /** person */ business: boolean; email: string; phone: string; birthDay: string; birthMonth: string; birthYear: string;
  /** bill */ amount: string; currency: string; /** money coming in */ income: boolean; /** taken by itself each time */ auto: boolean;
}
export interface Around { zone: string; now: number }
/** What a field is called, for putting the cursor where something's wrong. */
export type Wrong = Partial<Record<'title' | 'day' | 'until' | 'from' | 'to' | 'times' | 'at' | 'email' | 'birthday' | 'amount' | 'last' | 'lines', string>>;

const EMPTY: Omit<Draft, 'kind' | 'zone'> = { title: '', space: 'me', day: '', until: '', from: '', to: '', allDay: false, repeat: null, alerts: [], people: [], vote: false, times: [], place: '', notes: '', lines: '', sealed: false, at: null, address: '', business: false, email: '', phone: '', birthDay: '', birthMonth: '', birthYear: '', amount: '', currency: 'GBP', income: false, auto: false };
/** The next whole hour, for today; nine o'clock on any other day. */
function sensible(day: string, { zone, now }: Around): [string, string] { if (day !== dayAt(zone, now)) return ['09:00', '10:00']; const t = Number(timeAt(zone, now + HOUR).slice(0, 2)), h = dayAt(zone, now + HOUR) === day ? t : 23; return [`${String(h).padStart(2, '0')}:00`, `${String((h + 1) % 24).padStart(2, '0')}:00`]; }
/** An empty one. `over` is what's known already: the day it was opened from, a name, a space. */
export function blank(kind: AddKind, a: Around, over: Partial<Draft> = {}): Draft {
  const today = dayAt(a.zone, a.now), day = over.day ?? (kind === 'event' || kind === 'trip' ? today : ''), [from, to] = kind === 'event' ? over.from ? [over.from, laterBy(over.from, 60)] : sensible(day, a) : ['', ''];
  return { ...EMPTY, kind, zone: a.zone, day, from, to, sealed: false, ...over };
}
const mins = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5)), clockOf = (m: number) => { const x = ((m % 1440) + 1440) % 1440; return `${String(Math.floor(x / 60)).padStart(2, '0')}:${String(x % 60).padStart(2, '0')}`; };
const laterBy = (t: string, m: number) => clockOf(mins(t) + m);
/** Another day or time to begin, with the end moved to keep it as long as it was. */
export function begins(d: Draft, to: { day?: string; from?: string }): Draft {
  const n = { ...d, ...to }; if (to.day && isDay(to.day) && isDay(d.day) && d.until) n.until = addDays(d.until, daysFrom(d.day, to.day)); if (to.from && d.from && d.to) n.to = laterBy(d.to, mins(to.from) - mins(d.from)); return n;
}
/** The day it ends on: one that ends earlier in the day than it began ends the next day. */
export const endDay = (d: Draft) => d.until && d.until > d.day ? d.until : !d.allDay && d.to && d.from && d.to <= d.from ? addDays(d.day, 1) : d.day;

/* ---- repeats ---- */
export type Often = 'no' | 'day' | 'weekdays' | 'week' | 'fortnight' | 'month' | 'year' | 'own';
/** The choice a repeat stands for. 'own': something else, kept as it is until another's chosen. */
export function oftenOf(r: Repeat | null, day: string): Often {
  if (!r) return 'no'; const n = r.interval ?? 1, on = [...new Set(r.on ?? [])].sort().join(), plain = !on || (isDay(day) && on === String(weekday(day))); if (r.count) return 'own';
  return r.every === 'week' ? n === 1 && on === '1,2,3,4,5' ? 'weekdays' : plain && n === 1 ? 'week' : plain && n === 2 ? 'fortnight' : 'own' : n === 1 ? r.every : 'own';
}
export function repeatOf(o: Often, was: Repeat | null): Repeat | null {
  if (o === 'own') return was; if (o === 'no') return null; const until = was?.until ? { until: was.until } : {};
  return o === 'weekdays' ? { every: 'week', interval: 1, on: [1, 2, 3, 4, 5], ...until } : o === 'fortnight' ? { every: 'week', interval: 2, ...until } : { every: o, interval: 1, ...until };
}

/** A bill or a to-do for a day of the month or the year, put to another: how it repeats if it's for that one from now on, rather than for its own again next time. Null when
 *  there's nothing to ask, as when its own day would come round before the one it's moved from is over: core has it on its new day then anyway (`ownDay`, services/core/src/store.ts). */
export function fromNowOn(was: Draft, d: Draft): Repeat | null {
  const r = d.repeat; if (d.kind !== 'bill' && d.kind !== 'todo' || !r?.day || r.day !== was.repeat?.day || !isDay(d.day) || !isDay(was.day) || d.day === was.day) return null;
  const n = Number(d.day.slice(8)), month = d.day.slice(0, 7), then = was.day.slice(0, 7), last = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)), 0)).getUTCDate(), own = Math.min(r.day, last);
  if (n === own || r.every === 'year' && month.slice(5) !== then.slice(5) || d.day < was.day && (own > n || month < then)) return null; const { day: _, ...on } = r; return on;
}

/* ---- money as it's typed ---- */
/** "10k", "42p" and "12 or 30": the figures by themselves would be another amount. A space is only between thousands. */
const UNSURE = /\d\s*(?:[kmpc]|bn|thousand|million|billion|pence|cents?)\b|\d\s*[^\d\s.,]+\s*\d|\d\s+(?!\d{3}(?!\d))\d/i;
/** "42.10", "1,250", "£42" as a currency's small units; null when it isn't an amount. */
export function amountOf(typed: string, currency: string): number | null {
  const s = typed.replace(/[^\d.,]/g, ''), units = unitsOf(currency), m = /^(\d{1,3}(?:,\d{3})+|\d+)?(?:\.(\d*))?$/.exec(s); if (!m || !/\d/.test(s) || /[-−]/.test(typed) || UNSURE.test(typed)) return null;
  const more = m[2] ?? '', places = Math.log10(units); if (more.length > places) return null; const n = Number((m[1] ?? '0').replaceAll(',', '')) * units + Number(more.padEnd(places, '0') || 0); return Number.isSafeInteger(n) ? n : null;
}
const typedOf = (minor: number, currency: string) => { const units = unitsOf(currency), v = Math.abs(minor) / units; return !minor ? '' : v.toFixed(Number.isInteger(v) ? 0 : Math.log10(units)); };

/* ---- from an item, and back ---- */
const KINDS: Partial<Record<Item['type'], AddKind>> = { event: 'event', task: 'todo', place: 'place', person: 'person', money: 'bill', trip: 'trip' };
/** Which sheet changes it, or null: a file, a message and a ride aren't made by hand. */
export const addKindOf = (i: Item): AddKind | null => i.type === 'document' ? i.data.kind === 'note' || i.data.kind === 'list' ? i.data.kind : null : i.type === 'money' ? ['bill', 'subscription'].includes(i.data.kind) ? 'bill' : null : KINDS[i.type] ?? null;
const several = (s: string) => s.split(/[\n,;]+/).map((x) => x.trim()).filter(Boolean);
/** Nine in the morning stands for a day with no time. */
const dueAt = (d: Draft) => instantOn(d.zone, d.day, d.from || '09:00');
export function draftOf(i: Item, a: Around): Draft {
  const kind = addKindOf(i); if (!kind) throw new Error('This isn’t something that’s changed here.'); const { zone } = a, d: Draft = { ...EMPTY, kind, zone, title: i.title, space: i.space, sealed: i.sealed };
  const last = (from: string, to: string) => to > from ? to : '';
  if (i.type === 'event' || i.type === 'trip') {
    d.notes = i.data.notes ?? ''; if (i.allDay) { d.allDay = true; d.day = i.allDay; d.until = last(i.allDay, i.allDayUntil ?? ''); }
    else if (i.starts) { d.day = dayAt(zone, i.starts); d.from = timeAt(zone, i.starts); if (i.ends) { d.to = timeAt(zone, i.ends); const on = dayAt(zone, i.ends); d.until = on > d.day && !(on === addDays(d.day, 1) && d.to <= d.from) ? on : ''; } }
  }
  switch (i.type) {
    case 'event': Object.assign(d, { place: i.data.location ?? '', repeat: i.data.repeat ?? null, alerts: i.data.alerts ?? [], people: i.data.people ?? [], vote: !!i.data.poll && !i.data.poll.settled, times: (i.data.poll?.options ?? []).map((o) => ({ id: o.id, day: dayAt(zone, o.starts), from: timeAt(zone, o.starts) })) } satisfies Partial<Draft>); break;
    case 'trip': d.place = i.data.place ?? ''; d.allDay = true; if (i.starts) { d.from = d.to = ''; d.until = last(d.day, i.ends ? dayAt(zone, i.ends) : ''); } break;
    case 'task': { const { due, alert } = i.data; d.notes = i.data.notes ?? ''; d.repeat = i.data.repeat ?? null; if (due) { d.day = due.length > 10 ? dayAt(zone, due) : due; d.from = due.length > 10 ? timeAt(zone, due) : ''; if (alert) d.alerts = [Math.max(0, Math.round((Date.parse(dueAt(d)) - Date.parse(alert)) / MIN))]; } break; }
    case 'place': d.at = { lat: i.data.lat, lon: i.data.lon }; d.address = i.data.address ?? ''; break;
    case 'person': { const b = /^(\d{4}|--)-?(\d\d)-(\d\d)$/.exec(i.data.birthday ?? ''); Object.assign(d, { business: i.data.kind === 'business', email: i.data.emails.join(', '), phone: i.data.phones.join(', '), address: i.data.address ?? '', notes: i.data.notes ?? '', ...(b ? { birthYear: b[1] === '--' ? '' : b[1], birthMonth: String(Number(b[2])), birthDay: String(Number(b[3])) } : {}) }); break; }
    case 'money': Object.assign(d, { amount: typedOf(i.data.amount, i.data.currency), currency: i.data.currency, income: i.data.amount > 0, auto: i.data.kind === 'subscription', day: i.data.due ?? '', repeat: i.data.repeat ?? null } satisfies Partial<Draft>); break;
  }
  return d;
}
const birthday = (d: Draft): string | undefined => { const day = Number(d.birthDay), month = Number(d.birthMonth); if (!day || !month) return undefined; return `${d.birthYear ? `${d.birthYear.padStart(4, '0')}-` : '--'}${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`; };
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
/** What's wrong, by the field it's in. Empty when it can be saved. */
export function check(d: Draft): Wrong {
  const w: Wrong = {}, dated = d.kind === 'event' && !d.vote || d.kind === 'trip', needs: Record<AddKind, string> = { event: 'Say what it is.', todo: 'Say what there is to do.', note: 'Give it a title.', list: 'Give it a name.', place: 'Give it a name.', person: 'What’s their name?', bill: 'Say who it’s to.', trip: 'Where are you going?' };
  if (!d.title.trim()) w.title = needs[d.kind]; else if (d.title.length > 500) w.title = 'That’s too long for a name.';
  if (d.day ? !isDay(d.day) : dated) w.day = 'Choose a day.';
  if (dated && !w.day) { if (d.until && (!isDay(d.until) || d.until < d.day)) w.until = 'The last day is before the first.'; if (d.kind === 'event' && !d.allDay) { if (!d.from) w.from = 'Choose a time, or make it all day.'; else if (d.until === d.day && d.to && d.to < d.from) w.to = 'It ends before it starts.'; } }
  if (d.kind === 'todo' && d.from && !d.day) w.day = 'A time needs a day.'; if (d.repeat && !d.day && !d.vote && d.kind !== 'event') w.day = 'Choose when it starts.'; if (d.repeat?.until && d.day && d.repeat.until < d.day) w.last = 'It stops before it starts.';
  if (d.vote) { const good = d.times.filter((t) => isDay(t.day) && t.from), once = new Set(good.map((t) => t.day + t.from)); if (good.length < 2 || good.length < d.times.length) w.times = 'Give at least two times, each with a day.'; else if (once.size < good.length) w.times = 'Two of those times are the same.'; }
  if (d.kind === 'place' && !d.at) w.at = 'Find it on the map first, so that InFlite knows where it is.';
  if (d.kind === 'person') { if (several(d.email).some((e) => !EMAIL.test(e))) w.email = 'That isn’t an email address.'; const day = Number(d.birthDay), month = Number(d.birthMonth), year = Number(d.birthYear || 2000); if ((d.birthDay || d.birthMonth || d.birthYear) && !(day && month && (d.birthYear === '' || year > 1000) && new Date(Date.UTC(year, month - 1, day)).getUTCDate() === day)) w.birthday = 'That isn’t a day. Leave the year out if you don’t know it.'; }
  if (d.kind === 'bill') { const n = amountOf(d.amount, d.currency); if (d.amount.trim() && n === null) w.amount = 'Write it as a number, like 42.10.'; else if (!n) w.amount = 'How much is it?'; if (d.auto && !d.day) w.day = 'When’s it next taken?'; }
  return w;
}
/** The notes and lists people type, as safe HTML. */
const escaped = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
export const bodyOf = (text: string) => text.trim().split(/\n{2,}/).filter((p) => p.trim()).map((p) => `<p>${escaped(p.trim()).replace(/\n/g, '<br>')}</p>`).join('');
export const checksOf = (lines: string, id: () => string) => lines.split('\n').map((l) => l.trim().slice(0, 500)).filter(Boolean).slice(0, 500).map((text) => ({ id: id(), text, done: false }));
let made = 0; const own = () => `c${Date.now().toString(36)}${(++made).toString(36)}`;

/** What's sent to make it. `id` names it now; a sealed note is locked by whoever sends it (see add.tsx). Check it first. */
export function newItemOf(d: Draft): NewItem {
  const title = d.title.trim(), base = { title, space: d.space }, text = (s: string) => s.trim() || undefined, repeat = d.repeat ?? undefined;
  switch (d.kind) {
    case 'event': {
      const data = { zone: d.zone, location: text(d.place), notes: text(d.notes), repeat: d.vote ? undefined : repeat, ...(!d.vote && repeat && d.except?.length ? { except: d.except } : {}), alerts: d.alerts.length ? [...new Set(d.alerts)].sort((a, b) => a - b) : undefined, people: d.people.length ? d.people : undefined };
      if (d.vote) return { type: 'event', ...base, data: { ...data, poll: { options: d.times.map((t) => ({ id: t.id, starts: instantOn(d.zone, t.day, t.from) })) } } };
      if (d.allDay) return { type: 'event', ...base, allDay: d.day, ...(d.until > d.day ? { allDayUntil: d.until } : {}), data };
      return { type: 'event', ...base, starts: instantOn(d.zone, d.day, d.from), ...(d.to ? { ends: instantOn(d.zone, endDay(d), d.to) } : {}), data };
    }
    case 'todo': { const base2 = d.day ? dueAt(d) : ''; return { type: 'task', ...base, data: { due: d.day ? d.from ? base2 : d.day : undefined, notes: text(d.notes), repeat: d.day ? repeat : undefined, alert: d.day && d.alerts.length ? new Date(Date.parse(base2) - d.alerts[0]! * MIN).toISOString() : undefined } }; }
    case 'note': return { type: 'document', ...base, data: { kind: 'note', body: bodyOf(d.notes) || undefined } };
    case 'list': { const checks = checksOf(d.lines, own); return { type: 'document', ...base, data: { kind: 'list', checks } }; }
    case 'place': return { type: 'place', ...base, data: { ...d.at!, address: text(d.address), saved: true } };
    case 'person': return { type: 'person', ...base, data: { kind: d.business ? 'business' : 'person', emails: several(d.email), phones: several(d.phone), birthday: birthday(d), address: text(d.address), notes: text(d.notes) } };
    case 'bill': { const n = amountOf(d.amount, d.currency) ?? 0; return { type: 'money', ...base, data: { kind: d.auto ? 'subscription' : 'bill', amount: d.income ? n : -n, currency: d.currency, due: d.day || undefined, payee: title, repeat: d.day ? repeat : undefined } }; }
    case 'trip': return { type: 'trip', ...base, allDay: d.day, ...(d.until > d.day ? { allDayUntil: d.until } : {}), data: { place: text(d.place), notes: text(d.notes), parts: [] } };
  }
}
const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
/** Only what's different from how it was, so that nothing this sheet doesn't show is touched. Null: nothing is. */
export function patchOf(was: Draft, now: Draft): Patch | null {
  const a = newItemOf(was) as Record<string, unknown>, b = newItemOf(now) as Record<string, unknown>, p: Record<string, unknown> = {}, data: Record<string, unknown> = {};
  for (const k of ['title', 'space', 'starts', 'ends', 'allDay', 'allDayUntil']) if (!same(a[k], b[k])) p[k] = b[k] ?? null;
  // (moving when it starts would move its end by itself: the end is said as well)
  if ('starts' in p && b.starts && !('ends' in p)) p.ends = b.ends ?? null; if ('allDay' in p && b.allDay && !('allDayUntil' in p)) p.allDayUntil = b.allDayUntil ?? null;
  // (what a note or a list holds is its own screen's to change)
  if (now.kind !== 'note' && now.kind !== 'list') { const x = a.data as Record<string, unknown>, y = b.data as Record<string, unknown>; for (const k of new Set([...Object.keys(x), ...Object.keys(y)])) if (!same(x[k], y[k])) data[k] = y[k] ?? null; }
  if (Object.keys(data).length) p.data = data; return Object.keys(p).length ? p as Patch : null;
}
/** The reminders offered, in minutes before. */
export const REMIND = { timed: [0, 10, 30, 60, 120, 1440], day: [0, 1440, 10080] } as const;
/** One time of a repeating event, on its own: what `on` (a day where it happens) looks like before it's changed, and what takes it out of the rest. */
export function onlyThis(i: Extract<Item, { type: 'event' }>, on: string, a: Around): { item: Extract<Item, { type: 'event' }>; except: string[] } {
  const zone = i.data.zone ?? a.zone, { repeat: _, except = [], poll: __, ...data } = i.data; let n = { ...i, data: { ...data, series: i.id } }, out: string;
  if (i.starts) { const starts = instantOn(zone, on, timeAt(zone, i.starts)), later = Date.parse(starts) - Date.parse(i.starts), by = (t: string) => new Date(Date.parse(t) + later).toISOString(); n = { ...n, starts, ...(i.ends ? { ends: by(i.ends) } : {}), data: { ...n.data, ...(data.leave ? { leave: by(data.leave) } : {}) } }; out = starts; }
  else { n = { ...n, allDay: on, ...(i.allDayUntil && i.allDay ? { allDayUntil: addDays(on, daysFrom(i.allDay, i.allDayUntil)) } : {}) }; out = `${on}T00:00:00.000Z`; }
  return { item: n, except: [...except, out] };
}
/** The new event that stands for that one time once it's been changed. */
export function ownItemOf(i: Extract<Item, { type: 'event' }>, was: Draft, now: Draft): NewItem {
  const p = patchOf(was, now), x = newItemOf(now) as Extract<NewItem, { type: 'event' }>, data = Object.fromEntries(Object.entries({ ...i.data, ...p?.data }).filter(([, v]) => v !== null && v !== undefined)) as ItemData['event'];
  return { ...x, links: i.links, data };
}
