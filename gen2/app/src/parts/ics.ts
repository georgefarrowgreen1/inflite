// Files of calendars and contacts, on this device: an event written as an .ics to give to someone, and one that's been
// chosen made ready to be read (services/live/src/bring.ts reads it). Pure.
import type { Item } from '@inflite/contract';
import { plainOf } from './facts.ts';
import { DAY, MIN, addDays, dayAt, instantOn, timeAt, weekday } from './words.ts';

type Event = Extract<Item, { type: 'event' }>;
/* ---- one that's been chosen ---- */
/** As much as import.file takes, once pictures are out of it: in letters, and in bytes as it's sent. */
const MOST = 4 << 20, SENT = 5e6;
/** What isn't kept, and makes a file of a hundred people too big to send: photos, sounds, keys, and a letter's worth of HTML beside each event's own notes. */
const HEAVY = /^(?:[\w-]+\.)?(?:PHOTO|LOGO|SOUND|KEY|ATTACH|X-ALT-DESC|X-MS-[\w-]+)[;:].*(?:\r?\n[ \t].*)*\r?\n?/gim;
const ZIP = 'That’s a zip file. Open it first, then choose the calendar or contacts inside it.', OTHER = 'That isn’t a calendar or contacts. Choose a file that ends in .ics or .vcf.';
/** What's in it, or why it can't be brought in. The rest of what can be wrong is said by whoever reads it. */
export function chosen(bytes: Uint8Array): { text: string } | { wrong: string } {
  if (bytes[0] === 0x50 && bytes[1] === 0x4b) return { wrong: ZIP }; if (bytes.length > 100e6) return { wrong: 'That file’s too big to bring in. Save part of it at a time.' };
  const enc = bytes[0] === 0xff && bytes[1] === 0xfe ? 'utf-16le' : bytes[0] === 0xfe && bytes[1] === 0xff ? 'utf-16be' : ''; let s: string;
  if (enc) s = new TextDecoder(enc).decode(bytes); else try { s = new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { s = new TextDecoder('windows-1252').decode(bytes); }
  if (!/^[\ufeff\s]*BEGIN:(?:VCALENDAR|VCARD)\s/i.test(s)) return { wrong: OTHER }; const text = s.replace(HEAVY, '');
  return text.length > MOST || new TextEncoder().encode(JSON.stringify(text)).length > SENT ? { wrong: 'That file’s too big to bring in at once. Save part of it at a time.' } : { text };
}

/* ---- one to give to someone ---- */
/** An event can be given as a file unless it's sealed, which only its owner's devices can read, or still has no time. */
export const givable = (i: Item): i is Event => i.type === 'event' && !i.sealed && !!(i.starts || i.allDay) && !(i.data.poll && !i.data.poll.settled);
/** What it's called where it's saved: its own name, without what a file's name can't have. */
export const fileName = (title: string) => `${[...title.normalize('NFC').replace(/[\p{C}\\/:*?"<>|]+/gu, ' ').replace(/\s+/g, ' ')].slice(0, 80).join('').replace(/^[. ]+|[. ]+$/g, '') || 'Event'}.ics`;
const bare = (day: string) => day.replaceAll('-', ''), utc = (at: string | number) => new Date(at).toISOString().replace(/[-:]|\.\d+/g, ''), wall = (zone: string, at: string | number) => `${bare(dayAt(zone, at))}T${timeAt(zone, at).replace(':', '')}00`;
const esc = (s: string) => s.replace(/[\\;,]/g, '\\$&').replace(/\r\n?|\n/g, '\\n').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '');
/** Lines are at most 75 bytes, and go on after a space, never in the middle of a letter. */
function folded(line: string): string { let out = '', n = 0; for (const c of line) { const b = new TextEncoder().encode(c).length; if (n + b > 75) { out += '\r\n '; n = 1; } out += c; n += b; } return out; }
const DAYS = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'];
function rule(r: NonNullable<Event['data']['repeat']>, first: string, zone: string, allDay: boolean): string {
  const date = r.day ?? Number(first.slice(8)), feb = r.every === 'year' && first.slice(5, 7) === '02', out = [`FREQ=${{ day: 'DAILY', week: 'WEEKLY', month: 'MONTHLY', year: 'YEARLY' }[r.every]}`]; if ((r.interval ?? 1) > 1) out.push(`INTERVAL=${r.interval}`);
  if (r.every === 'week' && r.on?.length) out.push(`BYDAY=${r.on.map((d) => DAYS[d - 1]).join()}`);
  // (the 31st, or a short month's last day: as close as this way of writing it comes)
  if (date > 28 && (r.every === 'month' || feb)) out.push(...(feb ? ['BYMONTH=2'] : []), `BYMONTHDAY=${[28, 29, 30, 31].filter((d) => d <= Math.min(date, feb ? 29 : 31)).join()}`, 'BYSETPOS=-1');
  if (r.count) out.push(`COUNT=${r.count}`); else if (r.until) out.push(`UNTIL=${allDay ? bare(r.until) : utc(Date.parse(instantOn(zone, addDays(r.until, 1), '00:00')) - 1000)}`); return out.join(';');
}
/** When a zone's clocks change in a year. Whatever opens the file may not know the zone by name. */
function clocks(zone: string, year: number): string[] {
  const off = (t: number) => Math.round((Date.parse(`${dayAt(zone, t)}T${timeAt(zone, t)}Z`) - t) / MIN), sign = (m: number) => `${m < 0 ? '-' : '+'}${String(Math.floor(Math.abs(m) / 60)).padStart(2, '0')}${String(Math.abs(m) % 60).padStart(2, '0')}`, turns: number[] = [], from = Date.UTC(year, 0, 1);
  for (let t = from; t < Date.UTC(year + 1, 0, 1); t += DAY) if (off(t) !== off(t + DAY)) { let a = t, b = t + DAY; while (b - a > MIN) { const m = a + Math.floor((b - a) / MIN / 2) * MIN; if (off(m) === off(t)) a = m; else b = m; } turns.push(b); }
  const part = (kind: string, start: string, was: number, now: number, again?: string) => [`BEGIN:${kind}`, `DTSTART:${start}`, ...(again ? [`RRULE:${again}`] : []), `TZOFFSETFROM:${sign(was)}`, `TZOFFSETTO:${sign(now)}`, `END:${kind}`];
  const parts = turns.length !== 2 ? part('STANDARD', '19700101T000000', off(from), off(from)) : turns.flatMap((t) => {
    const was = off(t - MIN), now = off(t), w = new Date(t + was * MIN), day = w.toISOString().slice(0, 10), nth = addDays(day, 7).slice(0, 7) !== day.slice(0, 7) ? -1 : Math.ceil(w.getUTCDate() / 7);
    return part(now > was ? 'DAYLIGHT' : 'STANDARD', utc(+w).slice(0, 15), was, now, `FREQ=YEARLY;BYMONTH=${w.getUTCMonth() + 1};BYDAY=${nth}${DAYS[weekday(day) - 1]}`);
  });
  return ['BEGIN:VTIMEZONE', `TZID:${zone}`, ...parts, 'END:VTIMEZONE'];
}
/** What anyone's calendar can open. Who's in it, reminders and what it's linked to are the owner's, and aren't in it. */
export function icsOf(i: Event, a: { zone: string; now: number }): string {
  const zone = i.data.zone ?? a.zone, r = i.data.repeat, first = i.allDay ?? dayAt(zone, i.starts!), local = !!r && !i.allDay && zone !== 'UTC', notes = plainOf(i.data.notes);
  const at = (name: string, t: string) => i.allDay ? `${name};VALUE=DATE:${bare(t.slice(0, 10))}` : local ? `${name};TZID=${zone}:${wall(zone, t)}` : `${name}:${utc(t)}`;
  // (a time left out is known by its day, as everywhere in InFlite: others go by the clock, so it's said as the repeat has it now)
  const left = (x: string) => i.starts ? instantOn(zone, dayAt(zone, x), timeAt(zone, i.starts)) : Date.parse(x) % DAY ? dayAt(zone, x) : x;
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//InFlite//InFlite 2//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', ...(local ? clocks(zone, Number(first.slice(0, 4))) : []),
    'BEGIN:VEVENT', `UID:${i.id}@inflite.ai`, `DTSTAMP:${utc(a.now)}`, at('DTSTART', i.allDay ?? i.starts!), ...(i.allDay ? [at('DTEND', addDays(i.allDayUntil && i.allDayUntil > i.allDay ? i.allDayUntil : i.allDay, 1))] : i.ends ? [at('DTEND', i.ends)] : []),
    ...(r ? [`RRULE:${rule(r, first, zone, !!i.allDay)}`, ...(i.data.except ?? []).map((x) => at('EXDATE', left(x)))] : []), `SUMMARY:${esc(i.title.trim() || 'Event')}`, ...(i.data.location?.trim() ? [`LOCATION:${esc(i.data.location.trim())}`] : []), ...(notes ? [`DESCRIPTION:${esc(notes)}`] : []), 'END:VEVENT', 'END:VCALENDAR'].map(folded).join('\r\n') + '\r\n';
}
