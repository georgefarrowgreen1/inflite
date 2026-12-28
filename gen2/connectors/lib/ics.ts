// Calendar files (RFC 5545): Google's and Outlook's links, iCloud, and any CalDAV server. Reads what a day needs;
// writes a change into the file as it was, so guests, alarms and anything else stay.
import type { Change } from '@inflite/contract';
import { changed, dayAfter, firstDay, onClock, readTimeId, timeId, zoneOf, type Ev, type EventItem } from './events.ts';
import { eachBlock, escapeText, parseBlocks, prop, props, put, unescapeText, writeBlock, type Block, type Prop } from './lines.ts';
import { enough, expand, ruleOf, tooMuch, type Work } from './repeat.ts';
import { DAY, HOUR, dayOf, instantAt, instantBy, isDay, iso, offsetAt, wallAt, wallOf, weekday, zoneNamed } from './time.ts';

/** A zone as the file has it: one this machine knows by name, or the file's own rules. */
interface Zone { name: string | null; at(wall: number): number }
const known = (name: string): Zone => ({ name, at: (w) => instantAt(name, w) });
const offsetOf = (s: string | undefined) => { const m = /^([+-])(\d\d)(\d\d)(\d\d)?$/.exec(s?.trim() ?? ''); return m ? (m[1] === '-' ? -1 : 1) * (Number(m[2]) * HOUR + Number(m[3]) * 6e4 + Number(m[4] ?? 0) * 1e3) : null; };
const LIKELY = ['Europe/London', 'Europe/Paris', 'Europe/Athens', 'Europe/Istanbul', 'UTC', 'America/New_York', 'America/Chicago', 'America/Denver', 'America/Phoenix', 'America/Los_Angeles', 'America/Sao_Paulo', 'Asia/Dubai', 'Asia/Kolkata', 'Asia/Shanghai', 'Asia/Tokyo', 'Australia/Sydney', 'Australia/Brisbane', 'Pacific/Auckland'];
function zoneFrom(b: Block, work: Work): Zone | null {
  const name = zoneNamed(prop(b, 'TZID')?.value) ?? zoneNamed(prop(b, 'X-LIC-LOCATION')?.value); if (name) return known(name);
  // (what makes a zone happens once, or once a year; a real one has a few dozen changes at most)
  const parts = b.blocks.filter((x) => x.name === 'STANDARD' || x.name === 'DAYLIGHT').slice(0, 100).flatMap((x) => { const start = wallFrom(prop(x, 'DTSTART')?.value), to = offsetOf(prop(x, 'TZOFFSETTO')?.value), from = offsetOf(prop(x, 'TZOFFSETFROM')?.value), rule = prop(x, 'RRULE')?.value; return start === null || to === null ? [] : [{ start, to, from: from ?? to, rule: rule && /(?:^|[;:])FREQ=YEARLY(?:;|$)/i.test(rule) && !/COUNT=/i.test(rule) ? rule : null }]; });
  if (!parts.length) return null;
  // when the clocks last changed before an instant says what they read then. (gone through once a year of it, and then looked up)
  type Turn = { at: number; to: number }; const starts = parts.map((p): Turn => ({ at: p.start - p.from, to: p.to })), first = parts.toSorted((a, b2) => a.start - b2.start)[0]!.from, years = new Map<number, Turn[]>(), near = new Map<number, Turn[]>();
  const changes = (y: number) => { let all = years.get(y); if (!all) years.set(y, all = parts.flatMap((p) => p.rule ? expand(p.rule, p.start, null, Date.UTC(y, 0, 1), Date.UTC(y + 1, 0, 1), work).map((w): Turn => ({ at: w - p.from, to: p.to })) : [])); return all; };
  // (clocks that change more often than any real ones do aren't a zone to go by)
  if (changes(new Date(Math.max(Date.now(), ...parts.map((p) => p.start))).getUTCFullYear() + 1).length > MOST.changes) return null;
  const around = (y: number) => { let all = near.get(y); if (!all) { all = [starts, changes(y - 1).slice(0, MOST.changes), changes(y).slice(0, MOST.changes), changes(y + 1).slice(0, MOST.changes)].flat(); if ((work.left -= all.length) < 0) throw tooMuch(); near.set(y, all = all.sort((a, b2) => a.at - b2.at)); } return all; };
  const offset = (at: number) => { const all = around(new Date(at).getUTCFullYear()); let lo = 0, hi = all.length; while (lo < hi) { const m = (lo + hi) >> 1; if (all[m]!.at <= at) lo = m + 1; else hi = m; } return lo ? all[lo - 1]!.to : first; };
  // (named after a zone whose clocks agree all this year, so a repeat keeps its time of day)
  const y = new Date().getUTCFullYear(), months = Array.from({ length: 24 }, (_, i) => Date.UTC(y, 0, 15 + i * 15)), like = LIKELY.find((z) => months.every((m) => offsetAt(z, m) === offset(m))) ?? null;
  return like ? known(like) : { name: null, at: (w) => instantBy(offset, w) };
}
/** "20261221T090000" as a wall, or null. */
function wallFrom(v: string | undefined): number | null {
  const m = /^(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d)(\d\d)?Z?)?$/.exec(v?.trim() ?? ''); if (!m || !isDay(`${m[1]}-${m[2]}-${m[3]}`)) return null;
  const h = Number(m[4] ?? 0), n = Number(m[5] ?? 0), s = Number(m[6] ?? 0); return h > 23 || n > 59 || s > 60 ? null : Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), h, n, s);
}
type When = { day: string } | { at: number; zone: string | null };
export function durationOf(v: string | undefined): number | null {
  const m = /^([+-])?P(?:(\d{1,4})W)?(?:(\d{1,5})D)?(?:T(?:(\d{1,6})H)?(?:(\d{1,8})M)?(?:(\d{1,9})S)?)?$/.exec(v?.trim() ?? ''); if (!m || /[PT]$/.test(v!.trim())) return null;
  return (m[1] === '-' ? -1 : 1) * (Number(m[2] ?? 0) * 7 * DAY + Number(m[3] ?? 0) * DAY + Number(m[4] ?? 0) * HOUR + Number(m[5] ?? 0) * 6e4 + Number(m[6] ?? 0) * 1e3);
}

const set = (s: string) => new Set(s.split(' ')), ABOUT = { VCALENDAR: set('X-WR-CALNAME NAME X-WR-TIMEZONE'), VTIMEZONE: set('TZID X-LIC-LOCATION'), STANDARD: set('DTSTART TZOFFSETTO TZOFFSETFROM RRULE'), DAYLIGHT: set('DTSTART TZOFFSETTO TZOFFSETFROM RRULE') };
const EVENTS = { VEVENT: set('UID DTSTART DTEND DURATION SUMMARY DESCRIPTION LOCATION RECURRENCE-ID STATUS RRULE RDATE EXDATE LAST-MODIFIED DTSTAMP SEQUENCE'), VALARM: set('TRIGGER') };
/** As much as is ever read of one file: its events, the times in them, the zones they're in, how often in a year one of those changes its clocks, and the dates listed in one repeat. */
const MOST = { events: 100_000, times: 500_000, zones: 100, changes: 12, dates: 5000 };
/** Every event in a file. `zone` is the person's, for times that don't say where they are. */
export function readIcs(text: string, zone: string): { events: Ev[]; name?: string; /** events that couldn't be read */ missed: number } {
  const events: Ev[] = [], blocks: Block[][] = [], work = enough(); let missed = 0, times = 0;
  const cals = eachBlock(text, ABOUT, (b, n) => { if (b.name === 'VTIMEZONE' && (blocks[n] ??= []).length < 1000) blocks[n]!.push(b); }), name = cals.map((c) => unescapeText(prop(c, 'X-WR-CALNAME')?.value ?? prop(c, 'NAME')?.value ?? '').trim()).find(Boolean);
  const readers = cals.map((cal, n) => {
    const here = known(zoneNamed(prop(cal, 'X-WR-TIMEZONE')?.value) ?? zone), zones = new Map<string, Zone>();
    // (worked out the first time something's in it: a file can have far more than it uses)
    const zoneIn = (id: string | undefined): Zone => {
      if (!id) return here; let z = zones.get(id); if (z || zones.size >= MOST.zones) return z ?? here;
      const named = zoneNamed(id), b = named ? null : blocks[n]?.findLast((x) => prop(x, 'TZID')?.value === id); z = (named ? known(named) : b && zoneFrom(b, work)) || here; zones.set(id, z); return z;
    };
    const when = (p: Prop | undefined, value = p?.value): When | null => {
      const v = value?.trim() ?? '', wall = wallFrom(v); if (!p || wall === null) return null;
      if (p.params.VALUE === 'DATE' || !v.includes('T')) return { day: dayOf(wall) };
      if (v.endsWith('Z')) return { at: wall, zone: 'UTC' };
      if (++times > MOST.times) throw tooMuch(); const z = zoneIn(p.params.TZID); return { at: z.at(wall), zone: z.name };
    };
    const list = (b: Block, k: string) => props(b, k).flatMap((p) => p.value.split(',', MOST.dates).map((v) => [p, v.split('/')[0]!] as const)).slice(0, MOST.dates).flatMap(([p, v]) => { const w = when(p, v); return w ? ['day' in w ? w.day : iso(w.at)] : []; });
    return (b: Block) => {
      const start = when(prop(b, 'DTSTART')), end = when(prop(b, 'DTEND')), uid = prop(b, 'UID')?.value.trim().slice(0, 300), long = durationOf(prop(b, 'DURATION')?.value), txt = (k: string) => { const v = prop(b, k)?.value; return v === undefined ? undefined : unescapeText(v); };
      const rid = when(prop(b, 'RECURRENCE-ID')), was = rid ? 'day' in rid ? `${rid.day}T00:00:00.000Z` : iso(rid.at) : undefined, cancelled = prop(b, 'STATUS')?.value.trim().toUpperCase() === 'CANCELLED';
      if (!uid || (!start && !(cancelled && was))) { missed++; return; }
      const e: Ev = { id: was ? timeId(uid, was, !!rid && 'day' in rid) : uid, ...(was ? { of: uid, was } : {}), ...(cancelled ? { cancelled } : {}), title: txt('SUMMARY'), notes: txt('DESCRIPTION') ?? '', location: txt('LOCATION') ?? '' };
      if (start && 'day' in start) { e.allDay = start.day; const until = end && 'day' in end ? wallOf(end.day) - DAY : long && long >= DAY ? wallOf(start.day) + long - DAY : null; if (until !== null && until > wallOf(start.day)) e.allDayUntil = dayOf(until); }
      else if (start) { e.starts = start.at; if (start.zone) e.zone = start.zone; const ends = end && 'at' in end ? end.at : long !== null ? start.at + long : null; if (ends !== null && ends > start.at) e.ends = ends; }
      const rule = prop(b, 'RRULE')?.value.trim(); if (rule && !was) e.rule = rule;
      const also = list(b, 'RDATE'), not = list(b, 'EXDATE'); if (also.length && !was) e.also = also; if (not.length) e.not = not;
      const alarms = b.blocks.filter((x) => x.name === 'VALARM').flatMap((x) => { const t = prop(x, 'TRIGGER'), d = t && t.params.RELATED !== 'END' && t.params.VALUE !== 'DATE-TIME' ? durationOf(t.value) : null; return d !== null && d <= 0 ? [Math.round(-d / 6e4)] : []; }); e.alerts = alarms;
      const stamp = prop(b, 'LAST-MODIFIED')?.value ?? prop(b, 'DTSTAMP')?.value; if (stamp) e.updated = `${stamp.trim()}.${prop(b, 'SEQUENCE')?.value ?? 0}`;
      if (events.push(e) > MOST.events) throw tooMuch();
    };
  });
  eachBlock(text, EVENTS, (b, n) => { if (b.name === 'VEVENT') readers[n]!(b); });
  // (the same event twice, as some exports have it: the later one stands)
  return { events: [...new Map(events.map((e) => [e.id, e])).values()], ...(name ? { name } : {}), missed };
}

/* ---- writing ---- */
const stamp = (at: number) => iso(at).replace(/[-:]|\.\d+/g, ''), wallStamp = (wall: number) => stamp(wall).slice(0, 15), bare = (day: string) => day.replaceAll('-', '');
const prop1 = (name: string, value: string, params: Record<string, string> = {}): Prop => ({ name, params, value });
const signed = (ms: number) => { const m = Math.round(Math.abs(ms) / 6e4); return `${ms < 0 ? '-' : '+'}${String(Math.floor(m / 60)).padStart(2, '0')}${String(m % 60).padStart(2, '0')}`; };
/** A zone's rules for the year something starts, which a calendar server asks for beside its name. */
export function zoneBlock(zone: string, year: number): Block {
  const from = Date.UTC(year, 0, 1), out: Block = { name: 'VTIMEZONE', props: [prop1('TZID', zone)], blocks: [] }, changes: { at: number; before: number; after: number }[] = [];
  for (let t = from; t < Date.UTC(year + 1, 0, 1); t += DAY) if (offsetAt(zone, t) !== offsetAt(zone, t + DAY)) { let a = t, b = t + DAY; while (b - a > 1000) { const m = Math.floor((a + b) / 2000) * 1000; if (offsetAt(zone, m) === offsetAt(zone, t)) a = m; else b = m; } changes.push({ at: b, before: offsetAt(zone, t), after: offsetAt(zone, b) }); }
  if (changes.length !== 2) { const o = signed(offsetAt(zone, from)); out.blocks.push({ name: 'STANDARD', props: [prop1('DTSTART', '19700101T000000'), prop1('TZOFFSETFROM', o), prop1('TZOFFSETTO', o)], blocks: [] }); return out; }
  for (const c of changes) {
    const wall = c.at + c.before, d = new Date(wall), length = new Date(Date.UTC(year, d.getUTCMonth() + 1, 0)).getUTCDate(), nth = d.getUTCDate() + 7 > length ? -1 : Math.ceil(d.getUTCDate() / 7);
    out.blocks.push({ name: c.after > c.before ? 'DAYLIGHT' : 'STANDARD', props: [prop1('DTSTART', wallStamp(wall)), prop1('RRULE', `FREQ=YEARLY;BYMONTH=${d.getUTCMonth() + 1};BYDAY=${nth}${['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'][weekday(wall) - 1]}`), prop1('TZOFFSETFROM', signed(c.before)), prop1('TZOFFSETTO', signed(c.after))], blocks: [] });
  }
  return out;
}
/** A change, written into the file it came from (or a new one). Null: this was all the file had, so the file goes. */
export function writeIcs(file: string | null, uid: string, c: Change, zone: string, now: Date): string | null {
  const cal = (file ? parseBlocks(file).find((b) => b.name === 'VCALENDAR') : null) ?? { name: 'VCALENDAR', props: [prop1('VERSION', '2.0'), prop1('PRODID', '-//InFlite//InFlite 2//EN'), prop1('CALSCALE', 'GREGORIAN')], blocks: [] };
  const one = readTimeId(uid), timed = !!one.was, mine = cal.blocks.filter((b) => b.name === 'VEVENT' && prop(b, 'UID')?.value.trim() === one.id), master = mine.find((b) => !prop(b, 'RECURRENCE-ID'));
  const itself = (b: Block) => { const p = prop(b, 'RECURRENCE-ID'); return !!p && readIcs(writeBlock({ ...cal, blocks: [...cal.blocks.filter((x) => x.name === 'VTIMEZONE'), b] }), zone).events[0]?.id === uid; };
  let event = timed ? mine.find(itself) : master; const others = () => cal.blocks.some((b) => b.name === 'VEVENT');
  const touch = (b: Block) => { put(b, 'DTSTAMP', stamp(+now)); put(b, 'LAST-MODIFIED', stamp(+now)); put(b, 'SEQUENCE', String(Number(prop(b, 'SEQUENCE')?.value ?? 0) + 1)); };
  const masterStart = master && prop(master, 'DTSTART'), atMaster = (was: string): Prop => one.allDay ? prop1('RECURRENCE-ID', bare(was.slice(0, 10)), { VALUE: 'DATE' }) : masterStart?.params.TZID && zoneNamed(masterStart.params.TZID) ? prop1('RECURRENCE-ID', wallStamp(wallAt(zoneNamed(masterStart.params.TZID)!, Date.parse(was))), { TZID: masterStart.params.TZID }) : prop1('RECURRENCE-ID', stamp(Date.parse(was)));
  if (c.did === 'removed') {
    if (!timed) cal.blocks = cal.blocks.filter((b) => !mine.includes(b));
    else { cal.blocks = cal.blocks.filter((b) => b !== event); if (master && one.was) { master.props.push({ ...atMaster(one.was), name: 'EXDATE' }); touch(master); } }
    return others() ? `${writeBlock(cal)}\r\n` : null;
  }
  const item = c.item as EventItem, what = event ? changed(c) : changed({ ...c, did: 'made' });
  if (!event) {
    event = { name: 'VEVENT', props: [prop1('UID', one.id)], blocks: [] };
    if (timed && master) event = { name: 'VEVENT', props: [...master.props.filter((p) => !['RRULE', 'RDATE', 'EXDATE', 'RECURRENCE-ID'].includes(p.name)), atMaster(one.was!)], blocks: master.blocks };
    cal.blocks.push(event);
  }
  if (what.has('title')) put(event, 'SUMMARY', escapeText(item.title));
  if (what.has('location')) put(event, 'LOCATION', item.data.location ? escapeText(item.data.location) : null);
  if (what.has('notes')) { put(event, 'DESCRIPTION', item.data.notes ? escapeText(item.data.notes) : null); put(event, 'X-ALT-DESC', null); }
  const tz = zoneNamed(zoneOf(item, zone)) ?? 'UTC', local = tz !== 'UTC';
  const clock = (at: string): [string, Record<string, string>] => local ? [wallStamp(wallAt(tz, Date.parse(at))), { TZID: tz }] : [stamp(Date.parse(at)), {}];
  if (what.has('time')) {
    put(event, 'DURATION', null);
    if (item.allDay) { put(event, 'DTSTART', bare(item.allDay), { VALUE: 'DATE' }); put(event, 'DTEND', bare(dayAfter(item)), { VALUE: 'DATE' }); }
    else { put(event, 'DTSTART', ...clock(item.starts!)); if (item.ends) put(event, 'DTEND', ...clock(item.ends)); else put(event, 'DTEND', null); }
    if (local && !item.allDay && !cal.blocks.some((b) => b.name === 'VTIMEZONE' && prop(b, 'TZID')?.value === tz)) cal.blocks.unshift(zoneBlock(tz, Number(firstDay(item, zone).slice(0, 4))));
  }
  if (!timed) {
    if (what.has('repeat') || (what.has('time') && item.data.repeat)) { put(event, 'RRULE', item.data.repeat ? ruleOf(item.data.repeat, firstDay(item, zone), tz, !!item.allDay) : null); if (!item.data.repeat) put(event, 'RDATE', null); }
    if (what.has('except') || (what.has('time') && item.data.repeat)) {
      // (times that were moved have an event of their own in the file, which already says so)
      const moved = new Set(mine.filter((b) => b !== event).flatMap((b) => { const w = readIcs(writeBlock({ ...cal, blocks: [...cal.blocks.filter((x) => x.name === 'VTIMEZONE'), b] }), zone).events[0]?.was; return w ? [w] : []; }));
      put(event, 'EXDATE', null);
      for (const x of item.data.except ?? []) if (!moved.has(iso(Date.parse(x)))) event.props.push(item.allDay ? prop1('EXDATE', bare(x.slice(0, 10)), { VALUE: 'DATE' }) : prop1('EXDATE', ...clock(onClock(item, tz, x))));
      if (what.has('time') && !item.allDay) for (const b of mine) { const p = prop(b, 'RECURRENCE-ID'), w = p && p.params.VALUE !== 'DATE' ? readIcs(writeBlock({ ...cal, blocks: [...cal.blocks.filter((x) => x.name === 'VTIMEZONE'), b] }), zone).events[0]?.was : null; if (w) put(b, 'RECURRENCE-ID', ...clock(onClock(item, tz, w))); }
    }
  }
  if (what.has('alerts') && (item.data.alerts || c.did === 'changed')) { event.blocks = event.blocks.filter((b) => b.name !== 'VALARM'); for (const n of item.data.alerts ?? []) event.blocks.push({ name: 'VALARM', props: [prop1('ACTION', 'DISPLAY'), prop1('DESCRIPTION', escapeText(item.title)), prop1('TRIGGER', n ? `-PT${n}M` : 'PT0S')], blocks: [] }); }
  touch(event); return `${writeBlock(cal)}\r\n`;
}
