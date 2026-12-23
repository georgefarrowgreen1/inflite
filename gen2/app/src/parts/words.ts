// The words for days, times, lengths, distances and money, the same on every screen and the same as core's own.
// Pure: each is told the zone and what today is, and never asks the machine. `useNow()` in ./now.ts gives both. Only the units
// someone reads are known here, so that every figure follows them.
import { signal } from '@preact/signals';
import type { Item, ItemData, UnitsKept } from '@inflite/contract';

/** How numbers are written. InFlite speaks British English wherever it is. */
export const LOCALE = 'en-GB';
export const DAY = 864e5, HOUR = 36e5, MIN = 60e3;
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'], MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/* ---- clocks. A "wall" is a clock's reading written as if it were UTC, so that sums on it are sums on the calendar ---- */
const clocks = new Map<string, Intl.DateTimeFormat | null>();
function clock(zone: string) { let f = clocks.get(zone); if (f === undefined) { try { f = new Intl.DateTimeFormat('en-GB', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' }); } catch { f = null; } clocks.set(zone, f); } return f; }
/** The first of these this browser knows, or London. */
export const zoneOr = (...zones: (string | null | undefined)[]) => zones.find((z) => z && clock(z)) ?? 'Europe/London';
const ms = (at: string | number) => typeof at === 'number' ? at : Date.parse(at);
function offset(zone: string, at: number) { const p: Record<string, string> = {}, t = Math.floor(at / 1000) * 1000; for (const x of clock(zoneOr(zone))!.formatToParts(t)) p[x.type] = x.value; return Date.UTC(Number(p.year), Number(p.month) - 1, Number(p.day), Number(p.hour), Number(p.minute), Number(p.second)) - t; }
const wall = (zone: string, at: string | number) => { const t = ms(at); return new Date(t + offset(zone, t)); };
/** The day an instant falls on there: "2026-12-26". */
export const dayAt = (zone: string, at: string | number) => wall(zone, at).toISOString().slice(0, 10);
/** What the clocks read there: "09:00". */
export const timeAt = (zone: string, at: string | number) => wall(zone, at).toISOString().slice(11, 16);
/** The instant those clocks read this. Where they read it twice, the first time; where they skip it, as long after as was skipped. */
export function instantOn(zone: string, day: string, time: string): string {
  const w = Date.parse(`${day}T${time}:00Z`), before = offset(zone, w - DAY), after = offset(zone, w + DAY), a = w - before, b = w - after;
  return new Date(before === after || offset(zone, a) === before || offset(zone, b) !== after ? a : b).toISOString();
}

/* ---- days ---- */
const start = (day: string) => Date.parse(`${day}T00:00:00Z`);
export const isDay = (s: string) => /^\d{4}-\d\d-\d\d$/.test(s) && !Number.isNaN(start(s)) && new Date(start(s)).toISOString().slice(0, 10) === s;
export const addDays = (day: string, n: number) => new Date(start(day) + n * DAY).toISOString().slice(0, 10);
export const daysFrom = (a: string, b: string) => Math.round((start(b) - start(a)) / DAY);
/** Monday is 1, Sunday is 7. */
export const weekday = (day: string) => (new Date(start(day)).getUTCDay() + 6) % 7 + 1;
export const weekdayName = (day: string) => DAYS[weekday(day) - 1]!;
export const monthName = (day: string) => MONTHS[Number(day.slice(5, 7)) - 1]!;
/** "26 December", with the year once it's too far off to be sure which is meant. */
export const dateName = (day: string, today: string) => `${Number(day.slice(8))} ${monthName(day)}${day.slice(0, 4) === today.slice(0, 4) || Math.abs(daysFrom(today, day)) < 180 ? '' : ` ${day.slice(0, 4)}`}`;
/** A heading: "Today", "Tomorrow", "Yesterday", "Saturday 26 December". */
export function dayName(day: string, today: string): string { const n = daysFrom(today, day); return n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : n === -1 ? 'Yesterday' : `${weekdayName(day)} ${dateName(day, today)}`; }
/** Any of these further on in a sentence: "today", "tomorrow, 09:00", "just now". Thursday, Tuesday and December keep their capitals. */
export const within = (s: string) => s.replace(/^(?:Today|Tomorrow|Yesterday|Just)\b/, (w) => w.toLowerCase());
/** In a sentence: "today", "tomorrow", "Thursday", "28 December". */
export function dayShort(day: string, today: string): string { const n = daysFrom(today, day); return n === 0 ? 'today' : n === 1 ? 'tomorrow' : n === -1 ? 'yesterday' : n > 1 && n < 7 ? weekdayName(day) : dateName(day, today); }
/** "18 to 20 December", "30 December to 2 January" */
export function daysName(from: string, to: string, today: string): string { const b = dateName(to, today); return from >= to ? dateName(from, today) : from.slice(0, 7) === to.slice(0, 7) ? `${Number(from.slice(8))} to ${b}` : `${dateName(from, today)} to ${b}`; }
/** When something is, whole: "Saturday 26 December, 09:00 to 12:00". Empty when it has no time. */
export function whenName(x: Pick<Item, 'starts' | 'ends' | 'allDay' | 'allDayUntil'>, zone: string, today: string): string {
  if (x.allDay) return x.allDayUntil && x.allDayUntil > x.allDay ? daysName(x.allDay, x.allDayUntil, today) : dayName(x.allDay, today); if (!x.starts) return '';
  const day = dayAt(zone, x.starts), from = `${dayName(day, today)}, ${timeAt(zone, x.starts)}`; if (!x.ends || ms(x.ends) <= ms(x.starts)) return from;
  const last = dayAt(zone, x.ends); return last === day ? `${from} to ${timeAt(zone, x.ends)}` : `${from} to ${timeAt(zone, x.ends)} ${last === addDays(day, 1) ? 'the next day' : `on ${dateName(last, today)}`}`;
}
/** How long ago, for a change or a message: "Just now", "5 min ago", "14:20", "Yesterday", "12 December". */
export function ago(at: string | number, now: number, zone: string): string {
  const past = now - ms(at), day = dayAt(zone, at), today = dayAt(zone, now); if (past >= -MIN && past < MIN) return 'Just now'; if (past > 0 && past < HOUR) return `${Math.floor(past / MIN)} min ago`;
  return day === today ? timeAt(zone, at) : cap(dayShort(day, today));
}

/* ---- names ---- */
/** What someone's called among `all`, as in a chat: their first name, or their whole name when somebody else there has the same first one. (In a space, names.ts tells them apart.) */
export function calledIn(all: { account: string; name: string }[], account: string): string | undefined {
  const name = all.find((m) => m.account === account)?.name; if (!name) return undefined; const first = (n: string) => n.split(' ')[0]!; return all.some((m) => m.account !== account && sameName(first(m.name)) === sameName(first(name))) ? name : first(name);
}
/** A name as it's matched, never as it's shown: capitals, accents, apostrophes and dashes make no difference. (The accounts themselves are matched the same way, in services/identity/src/store.ts.) */
export function sameName(s: string): string {
  const low = s.normalize('NFC').replace(/\s+/g, ' ').trim().toLocaleLowerCase('en');
  return low.replace(/['’‘‛ʼʹʻ`´′＇]/g, '').replace(/[\p{Pd}−]/gu, ' ').normalize('NFD').replace(/[\u0300-\u036f]/g, '').normalize('NFC').replace(/[ßæœøłđðþı]/g, (c) => PLAINLY[c]!).replace(/\s+/g, ' ').trim() || low;
}
const PLAINLY: Record<string, string> = { ß: 'ss', æ: 'ae', œ: 'oe', ø: 'o', ł: 'l', đ: 'd', ð: 'd', þ: 'th', ı: 'i' };

/* ---- amounts ---- */
export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** "1 change", "2 changes" */
export const count = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString(LOCALE)} ${n === 1 ? one : many}`;
/** "Maya, Tom and Ada" */
export const listOf = (all: string[], and = 'and') => all.length < 2 ? all[0] ?? '' : `${all.slice(0, -1).join(', ')} ${and} ${all[all.length - 1]}`;
/** "75 min", "3 hours", "2 h 30 min" */
export function lengthName(minutes: number): string { const m = Math.round(minutes), h = Math.floor(m / 60), over = m % 60; return m === 60 ? '1 hour' : m < 120 && over || m === 0 ? `${m} min` : !over ? count(h, 'hour') : `${h} h ${over} min`; }
/** How many of a currency's small units make one: 100 pence, 1 yen. */
export function unitsOf(currency: string): number { try { return 10 ** (new Intl.NumberFormat(LOCALE, { style: 'currency', currency }).resolvedOptions().maximumFractionDigits ?? 2); } catch { return 100; } }
/** "£42.10", "£12". Without a sign, unless `sign`: the words beside it say which way it went. */
export function money(minor: number, currency: string, o: { sign?: boolean } = {}): string {
  const v = Math.abs(minor) / unitsOf(currency), way = !o.sign || !minor ? '' : minor < 0 ? '−' : '+';
  try { const digits = Math.log10(unitsOf(currency)); return way + new Intl.NumberFormat(LOCALE, { style: 'currency', currency, currencyDisplay: 'narrowSymbol', minimumFractionDigits: Number.isInteger(v) ? 0 : digits, maximumFractionDigits: digits }).format(v); } catch { return `${way}${v.toFixed(2)} ${currency.slice(0, 3)}`; }
}
/** The same, with less than a pound in pence, as people say it: "29p", "£3.40". */
export const coins = (minor: number, currency: string): string => currency === 'GBP' && minor && Math.abs(minor) < 100 ? `${Math.abs(minor)}p` : money(minor, currency);
/** "3 KB", "1.2 MB" */
export function sizeName(bytes: number): string { const u = ['bytes', 'KB', 'MB', 'GB']; let n = bytes, i = 0; while (n >= 1000 && i < 3) { n /= 1000; i++; } return !i ? count(n, 'byte') : `${n < 10 ? n.toFixed(1).replace(/\.0$/, '') : Math.round(n)} ${u[i]}`; }

/* ---- figures in the units someone reads. What's kept, sent and worked out is metric (°C, km/h, mm, metres, hPa), and only the words are changed ---- */
export type Units = UnitsKept;
/** The usual ones, for anyone who's never chosen. */
export const METRIC: Units = { temp: 'c', speed: 'kmh', rain: 'mm', distance: 'km', pressure: 'hpa' };
/** What they've chosen, or METRIC itself until they have (./chosen-units.ts sees to it). Everything below says its figure in these unless it's given others, so a screen that shows one follows them. */
export const units = signal<Units>(METRIC);
const KINDS: { [K in keyof Units]: readonly Units[K][] } = { temp: ['c', 'f'], speed: ['kmh', 'mph', 'ms', 'kn'], rain: ['mm', 'in'], distance: ['km', 'mi'], pressure: ['hpa', 'inhg', 'mmhg'] };
/** What a device kept, with the usual for anything it can't make sense of. Before there was one for distance, it went with the wind's. */
export function unitsFrom(kept: string | null): Units {
  let x: Partial<Units> = {}; try { x = JSON.parse(kept ?? '{}') as Partial<Units> ?? {}; } catch { /* the usual, then */ }
  const pick = <K extends keyof Units>(k: K, or: Units[K]): Units[K] => KINDS[k].includes(x[k] as Units[K]) ? x[k] as Units[K] : or; return { temp: pick('temp', 'c'), speed: pick('speed', 'kmh'), rain: pick('rain', 'mm'), distance: pick('distance', x.speed === 'mph' ? 'mi' : 'km'), pressure: pick('pressure', 'hpa') };
}
const FAST: Record<Units['speed'], [number, string]> = { kmh: [1, 'km/h'], mph: [.621371, 'mph'], ms: [1 / 3.6, 'm/s'], kn: [.539957, 'knots'] };
const LONG = { km: { metres: 1000, one: 'km', many: 'kilometres', fast: 'km/h' }, mi: { metres: 1609.344, one: 'mile', many: 'miles', fast: 'mph' } };
/** What a long way is counted in: how many metres one is, what it's called, and how fast something goes in it. */
export const longWay = (u: Units = units.value) => LONG[u.distance];
export const inTemp = (c: number, u: Units = units.value) => u.temp === 'f' ? c * 1.8 + 32 : c, inSpeed = (kmh: number, u: Units = units.value) => kmh * FAST[u.speed][0], inHeight = (metres: number, u: Units = units.value) => u.distance === 'mi' ? metres / .3048 : metres;
/** "12°", "−3°" */
export const degrees = (c: number, u?: Units) => { const n = Math.round(inTemp(c, u)); return `${n < 0 ? '−' : ''}${Math.abs(n)}°`; };
/** The wind: "14 km/h", "9 mph" */
export const speed = (kmh: number, u?: Units) => `${Math.round(inSpeed(kmh, u))} ${FAST[(u ?? units.value).speed][1]}`;
/** "48 km", "9.5 km", "30 miles" */
export function distance(metres: number, u?: Units): string { const { metres: per, one, many } = longWay(u), n = metres / per, s = n < 9.95 ? n.toFixed(1).replace(/\.0$/, '') : Math.round(n).toLocaleString(LOCALE); return `${s} ${one === 'km' || s === '1' ? one : many}`; }
/** "610 m", or "2,001 ft" with miles. */
export const height = (metres: number, u: Units = units.value) => `${Math.round(inHeight(metres, u)).toLocaleString(LOCALE)} ${u.distance === 'mi' ? 'ft' : 'm'}`;

/* ---- repeats and reminders ---- */
type Repeat = NonNullable<ItemData['event']['repeat']>;
const ORDINAL = (n: number) => `${n}${n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;
/** "Every Tuesday and Thursday until 3 March", "Every 2 weeks", "Every month on the 31st, or the last day" */
export function repeatName(r: Repeat, first: string, today: string): string {
  const n = r.interval ?? 1, every = (one: string) => n === 1 ? `Every ${one}` : `Every ${n} ${one}s`, day = r.day ?? Number(first.slice(8)), on = [...new Set(r.on ?? [])].sort((a, b) => a - b);
  const which = r.every === 'week' ? n === 1 ? on.length === 7 ? 'Every day' : on.join() === '1,2,3,4,5' ? 'Every weekday' : `Every ${listOf((on.length ? on : [weekday(first)]).map((d) => DAYS[d - 1]!))}` : `${every('week')}${on.length ? ` on ${listOf(on.map((d) => DAYS[d - 1]!))}` : ''}`
    : r.every === 'month' ? `${every('month')} on the ${ORDINAL(day)}${day > 28 ? ', or the last day' : ''}` : r.every === 'year' ? `${every('year')} on ${day} ${monthName(first)}` : every('day');
  return `${which}${r.until ? ` until ${dateName(r.until, today)}` : r.count ? `, ${count(r.count, 'time')}` : ''}`;
}
/** Minutes before something: "At the time", "10 minutes before", "The day before" */
export const beforeName = (min: number) => min === 0 ? 'At the time' : min === 1440 ? 'The day before' : min % 10080 === 0 ? `${count(min / 10080, 'week')} before` : min % 1440 === 0 ? `${count(min / 1440, 'day')} before` : min % 60 === 0 ? `${count(min / 60, 'hour')} before` : `${count(min, 'minute')} before`;
/** A birthday, kept as "1990-03-04" or "--03-04": "4 March" */
export function birthdayName(b: string): string { const m = /^(?:\d{4}|--)-?(\d\d)-(\d\d)$/.exec(b); return m ? `${Number(m[2])} ${MONTHS[Number(m[1]) - 1] ?? ''}`.trim() : ''; }
