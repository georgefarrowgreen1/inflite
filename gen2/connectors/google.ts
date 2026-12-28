// Google Calendar and Contacts, both ways. Calendars are read with sync tokens (Calendar API v3), contacts with theirs
// (People API v1), so after the first time only what changed is asked for.
import { connector, oauth, Refused, TryLater, type Api, type Change, type Found, type ItemOf, type Pull } from '@inflite/contract';
import { changed, dayAfter, firstDay, goneFrom, needEvent, onClock, placed, series, windowAt, zoneOf, type Ev, type Window } from './lib/events.ts';
import { readIcs } from './lib/ics.ts';
import { json } from './lib/json.ts';
import { ruleOf } from './lib/repeat.ts';
import { clip, cursorOf, each, emailOf, hash, some } from './lib/text.ts';
import { DAY, addDays, iso, isDay, zoneNamed } from './lib/time.ts';
import { changedPerson, nameParts, person, type Card } from './lib/vcard.ts';

const CAL = 'https://www.googleapis.com/calendar/v3', PEOPLE = 'https://people.googleapis.com/v1', NO = 'Google Calendar wouldn’t take that change.';
interface When { date?: string; dateTime?: string; timeZone?: string }
interface GEvent { id: string; status?: string; summary?: string; description?: string; location?: string; start?: When; end?: When; recurrence?: string[]; recurringEventId?: string; originalStartTime?: When; iCalUID?: string; updated?: string; eventType?: string; organizer?: { self?: boolean }; guestsCanModify?: boolean; attendees?: { self?: boolean; responseStatus?: string }[]; reminders?: { useDefault?: boolean; overrides?: { method: string; minutes: number }[] } }
interface GCalendar { id: string; summary?: string; summaryOverride?: string; primary?: boolean; selected?: boolean; deleted?: boolean; accessRole?: string; timeZone?: string; defaultReminders?: { method: string; minutes: number }[] }
interface GPerson { resourceName: string; etag?: string; metadata?: { deleted?: boolean; sources?: { type?: string; updateTime?: string }[] }; names?: { displayName?: string; unstructuredName?: string }[]; emailAddresses?: { value?: string; [k: string]: unknown }[]; phoneNumbers?: { value?: string; [k: string]: unknown }[]; birthdays?: { date?: { year?: number; month?: number; day?: number } }[]; addresses?: { formattedValue?: string }[]; biographies?: { value?: string }[]; organizations?: { name?: string }[]; clientData?: { key?: string; value?: string }[] }
interface Page<T> { items?: T[]; nextPageToken?: string; nextSyncToken?: string }
interface Calendar { key: string; id: string; name: string; readonly: boolean; zone: string; alerts: number[] }
interface Cursor { from?: number; /** when everything was last read */ at?: number; /** the calendars it was made for */ list?: string; tokens?: Record<string, string>; kids?: Record<string, string[]>; people?: string; peopleAt?: number; /** a first reading, a calendar at a time: those still to come */ todo?: string[] }

const q = (o: Record<string, string | number | boolean | undefined>) => new URLSearchParams(Object.entries(o).flatMap(([k, v]) => v === undefined ? [] : [[k, String(v)]])).toString();
async function calendars(api: Api): Promise<Calendar[]> {
  const all: GCalendar[] = []; let pageToken: string | undefined;
  do { const { body } = await json<Page<GCalendar>>(api, `${CAL}/users/me/calendarList?${q({ maxResults: 250, pageToken })}`); all.push(...body.items ?? []); pageToken = body.nextPageToken; } while (pageToken);
  return all.filter((c) => !c.deleted && (c.primary || c.selected) && c.accessRole !== 'freeBusyReader').map((c) => ({ key: c.primary ? 'primary' : encodeURIComponent(c.id), id: c.id, name: c.summaryOverride ?? c.summary ?? 'Calendar', readonly: c.accessRole === 'reader', zone: zoneNamed(c.timeZone) ?? api.zone, alerts: popups(c.defaultReminders) }));
}
const popups = (all: { method: string; minutes: number }[] | undefined) => (all ?? []).filter((x) => x.method === 'popup').map((x) => x.minutes);
const at = (c: Calendar | string, rest = '') => `${CAL}/calendars/${typeof c === 'string' ? c : c.key}/events${rest}`;
const wasOf = (w: When | undefined) => w?.date ? `${w.date}T00:00:00.000Z` : w?.dateTime ? iso(Date.parse(w.dateTime)) : undefined;
/** (their list of repeats is lines of a calendar file, so it's read as one) */
function ruled(e: GEvent, zone: string): Pick<Ev, 'rule' | 'also' | 'not'> {
  if (!e.recurrence?.length || !e.start) return {}; const start = e.start.date ? `DTSTART;VALUE=DATE:${e.start.date.replaceAll('-', '')}` : `DTSTART:${iso(Date.parse(e.start.dateTime!)).replace(/[-:]|\.\d+/g, '')}`;
  const x = readIcs(`BEGIN:VCALENDAR\nBEGIN:VEVENT\nUID:x\n${start}\n${e.recurrence.map((l) => l.replace(/[\r\n]+/g, ' ')).join('\n')}\nEND:VEVENT\nEND:VCALENDAR`, zone).events[0]; return { rule: x?.rule, also: x?.also, not: x?.not };
}
function event(e: GEvent, c: Calendar): Ev {
  const zone = zoneNamed(e.start?.timeZone) ?? c.zone, out = e.status === 'cancelled' || e.attendees?.some((a) => a.self && a.responseStatus === 'declined') || ['workingLocation', 'birthday'].includes(e.eventType ?? '');
  return {
    id: `${c.key}/${e.id}`, title: e.summary, notes: e.description, location: e.location, zone, from: c.name, updated: e.updated, ...(out ? { cancelled: true } : {}), ...ruled(e, zone), alerts: e.reminders?.useDefault ? c.alerts : popups(e.reminders?.overrides),
    ...(c.readonly || (e.organizer && !e.organizer.self && !e.guestsCanModify) ? { readonly: true } : {}), ...(e.recurringEventId ? { of: `${c.key}/${e.recurringEventId}`, was: wasOf(e.originalStartTime) } : {}),
    ...(e.start?.date ? { zone: undefined, allDay: e.start.date, allDayUntil: e.end?.date ? addDays(e.end.date, -1) : undefined } : e.start?.dateTime ? { starts: Date.parse(e.start.dateTime), ends: e.end?.dateTime ? Date.parse(e.end.dateTime) : undefined } : {}),
  };
}
/** Items from a calendar's events. One time of a repeat is known here as Google knows it, `id_20261221T090000Z`. */
function items(all: GEvent[], c: Calendar, w: Window) {
  const evs = all.map((e) => event(e, c)), no = new Set(evs.filter((e) => !e.of && e.cancelled).map((e) => e.id)), yes = new Map<string, string>();
  // (a repeat they've said no to, but for a time or two: each of those is an event of its own)
  for (const e of evs) if (e.of && !e.cancelled && no.has(e.of)) { yes.set(e.id, e.of); delete e.of; delete e.was; }
  const s = series(evs, w), as = (r: string) => r.replace(/#(?=[^#]*$)/, '_');
  for (const { ref } of s.items) { const of = yes.get(ref); if (of) (s.kids[of] ??= []).push(ref); }
  // (what's remembered of them is kept in one row, which can only be so big)
  let left = 600_000; return { items: s.items.filter((f) => f.ref.length <= 400).map((f) => ({ ...f, ref: as(f.ref) })) as Found[], kids: Object.fromEntries(Object.entries(s.kids).map(([k, v]) => [k, v.filter((r) => r.length <= 400).slice(0, 2000).map(as)] as const).filter(([k, v]) => (left -= k.length + v.join().length) >= 0)) };
}
/** Google lists some calendars that aren't there when they're asked for ("Week numbers", one that's been taken away). It's nothing to do with the rest of them, so it has nothing in it until it answers. */
const NONE = 'none', missing = async (api: Api, c: Calendar) => (await json(api, at(c, '?maxResults=1'), { take: [404] })).status === 404;
async function list(api: Api, c: Calendar, ask: Record<string, string | undefined>): Promise<{ all: GEvent[]; token?: string } | null> {
  const all: GEvent[] = []; let pageToken: string | undefined, token: string | undefined;
  do {
    // (410: the token is too old to know what changed)
    const r = await json<Page<GEvent>>(api, at(c, `?${q({ maxResults: 2500, ...ask, pageToken })}`), { take: c.key === 'primary' ? [410] : [404, 410] }); if (r.status === 404 && !ask.syncToken) return { all: [], token: NONE }; if (r.status !== 200) return null;
    all.push(...r.body.items ?? []); pageToken = r.body.nextPageToken; token = r.body.nextSyncToken;
  } while (pageToken);
  return { all, token };
}
/** What changed in one calendar. A repeat is read again whole, moved times and all, whichever part of it changed. */
async function news(api: Api, c: Calendar, token: string, kids: Record<string, string[]>, w: Window): Promise<{ items: Found[]; gone: string[]; token: string } | null> {
  const r = await list(api, c, { syncToken: token }); if (!r) return null;
  const plain: GEvent[] = [], repeats = new Set<string>(), gone: string[] = [];
  for (const e of r.all) { if (e.recurringEventId) repeats.add(e.recurringEventId); else if (e.recurrence || kids[`${c.key}/${e.id}`]) repeats.add(e.id); else plain.push(e); }
  const s = items(plain, c, w), had = new Set(s.items.map((f) => f.ref)); for (const e of plain) if (!had.has(`${c.key}/${e.id}`)) gone.push(`${c.key}/${e.id}`);
  for (const got of await each([...repeats], 4, async (id) => {
    const m = await json<GEvent>(api, at(c, `/${encodeURIComponent(id)}`), { take: [404, 410] }), uid = m.status === 200 && m.body.status !== 'cancelled' ? m.body.iCalUID : undefined;
    return { id, all: uid ? (await list(api, c, { iCalUID: uid, showDeleted: 'true' }))?.all.filter((e) => e.id === id || e.recurringEventId === id) ?? [] : [] };
  })) {
    const key = `${c.key}/${got.id}`, x = items(got.all, c, w), refs = new Set(x.items.map((f) => f.ref)); s.items.push(...x.items);
    gone.push(...goneFrom(kids, x.kids, [key]).filter((g) => !refs.has(g))); if (!refs.has(key)) gone.push(key); if (x.kids[key]) kids[key] = x.kids[key]; else delete kids[key];
  }
  return { items: s.items, gone: [...new Set(gone)], token: r.token ?? token };
}

/* ---- contacts ---- */
const FIELDS = 'names,emailAddresses,phoneNumbers,birthdays,addresses,biographies,organizations,metadata', WEEK = 6 * DAY;
const two = (n: number) => String(n).padStart(2, '0');
function contact(p: GPerson): Found {
  const b = p.birthdays?.find((x) => x.date?.month && x.date.day)?.date, day = b ? `2000-${two(b.month!)}-${two(b.day!)}` : '', emails = some((p.emailAddresses ?? []).map((e) => emailOf(e.value)), 20), phones = some((p.phoneNumbers ?? []).map((n) => clip(n.value, 40)), 20), name = p.names?.[0]?.displayName ?? '', org = p.organizations?.[0]?.name ?? '';
  const card: Card = { uid: '', name: name || org || emails[0] || phones[0] || 'No name', business: !name && !!org, emails, phones, birthday: isDay(day) ? `${b!.year ? String(b!.year).padStart(4, '0') : '--'}-${day.slice(5)}`.replace('---', '--') : undefined, address: clip(p.addresses?.[0]?.formattedValue?.replace(/\s*\n\s*/g, ', '), 500), notes: clip(p.biographies?.[0]?.value, 5000), group: false };
  return person(card, p.resourceName, p.metadata?.sources?.find((s) => s.type === 'CONTACT')?.updateTime);
}
async function connections(api: Api, ask: Record<string, string | undefined>, fields = FIELDS): Promise<{ all: GPerson[]; token?: string } | null> {
  const all: GPerson[] = []; let pageToken: string | undefined, token: string | undefined;
  do {
    const r = await json<{ connections?: GPerson[]; nextPageToken?: string; nextSyncToken?: string }>(api, `${PEOPLE}/people/me/connections?${q({ personFields: fields, pageSize: 1000, ...ask, pageToken })}`, { take: [400, 410] });
    if (r.status === 410 || (r.status === 400 && ask.syncToken)) return null; if (r.status === 400) throw Object.assign(new Error('answered 400'), { status: 400 });
    all.push(...r.body.connections ?? []); pageToken = r.body.nextPageToken; token = r.body.nextSyncToken;
  } while (pageToken);
  return { all, token };
}
const everyone = async (api: Api) => (await connections(api, { requestSyncToken: 'true' }))!;

/* ---- the first reading, a calendar at a time, then only what's new ---- */
async function first(api: Api, c: Cursor, cals: Calendar[]): Promise<Pull> {
  const w = windowAt(api.now, c.from), todo = c.todo ?? [...cals.map((x) => x.key), 'people'], [next, ...rest] = todo, cal = cals.find((x) => x.key === next), out: Cursor = { ...c, from: w.from, at: c.at ?? +api.now, list: listed(cals), todo: rest };
  let found: Found[] = [];
  if (next === 'people') { const p = await everyone(api); found = p.all.filter((x) => !x.metadata?.deleted).map(contact); Object.assign(out, { people: p.token, peopleAt: +api.now }); }
  else if (cal) { const r = await list(api, cal, { timeMin: iso(w.from) }); if (!r) throw new TryLater(300, 'it lost its place'); const x = items(r.all, cal, w); found = x.items; out.kids = { ...c.kids, ...x.kids }; out.tokens = { ...c.tokens, ...(r.token ? { [cal.key]: r.token } : {}) }; }
  if (!rest.length) delete out.todo; return { items: found, cursor: JSON.stringify(out), whole: true, ...(rest.length ? { more: true } : {}) };
}
const listed = (cals: Calendar[]) => cals.map((c) => `${c.key}${c.readonly ? '-' : ''}`).sort().join(' ');
const afresh = (from: number | undefined, api: Api): Cursor => ({ from: windowAt(api.now, from).from });

/* ---- changes ---- */
const whenOf = (i: ItemOf<'event'>, zone: string) => { const tz = zoneNamed(zoneOf(i, zone)) ?? 'UTC', on = (t: string) => ({ dateTime: iso(Date.parse(t)), timeZone: tz, date: null }); return i.allDay ? { start: { date: i.allDay, dateTime: null, timeZone: null }, end: { date: dayAfter(i), dateTime: null, timeZone: null } } : { start: on(i.starts!), end: on(i.ends ?? i.starts!) }; };
async function pushEvent(api: Api, c: Change): Promise<{ ref: string; updated?: string } | void> {
  const i = c.item as ItemOf<'event'>, cut = i.ref?.lastIndexOf('/') ?? -1, cal = i.ref?.slice(0, cut) ?? 'primary';
  if (c.did === 'removed') { if (i.ref) await json(api, at(cal, `/${encodeURIComponent(i.ref.slice(cut + 1))}`), { method: 'DELETE', take: [404, 410], no: NO }); return { ref: i.ref ?? '' }; }
  if (c.did === 'made' && !placed(i)) return; needEvent(i);
  const what = changed(c), d = i.data, zone = zoneNamed(zoneOf(i, api.zone)) ?? 'UTC', body: Record<string, unknown> = {};
  if (what.has('title')) body.summary = i.title; if (what.has('location')) body.location = d.location ?? ''; if (what.has('notes')) body.description = d.notes ?? ''; if (what.has('time')) Object.assign(body, whenOf(i, api.zone));
  if (what.has('alerts') && (c.did === 'changed' || d.alerts)) body.reminders = { useDefault: false, overrides: (d.alerts ?? []).map((minutes) => ({ method: 'popup', minutes })) };
  const rule = d.repeat ? `RRULE:${ruleOf(d.repeat, firstDay(i, zone), zone, !!i.allDay)}` : null, except = (x: ItemOf<'event'> | undefined) => (x?.data.except ?? []).map((e) => iso(Date.parse(e)));
  const skip = (e: string) => i.allDay ? `EXDATE;VALUE=DATE:${e.slice(0, 10).replaceAll('-', '')}` : `EXDATE:${e.replace(/[-:]|\.\d+/g, '')}`;
  if (c.did === 'made') {
    if (rule) body.recurrence = [rule, ...except(i).map(skip)];
    // (its id is ours to choose, so asking twice finds the one that's there)
    const id = await hash(i.id), r = await json<GEvent>(api, at('primary'), { method: 'POST', body: { id, ...body }, take: [409], no: NO });
    const e = r.status === 409 ? (await json<GEvent>(api, at('primary', `/${id}`), { method: 'PATCH', body: { ...body, status: 'confirmed' }, no: NO })).body : r.body; return { ref: `primary/${id}`, updated: e.updated };
  }
  const id = i.ref!.slice(cut + 1), here = at(cal, `/${encodeURIComponent(id)}`);
  if (what.has('repeat')) { const now = (await json<GEvent>(api, here, { no: 'That event isn’t in Google Calendar any more.' })).body; body.recurrence = rule ? [rule, ...(now.recurrence ?? []).filter((l) => !/^RRULE/i.test(l))] : null; }
  // (at a new time of day, what was left out of it is said again: Google forgets single times that no longer line up)
  if (what.has('time') && rule) body.recurrence = [rule, ...except(i).map((e) => skip(i.allDay ? e : onClock(i, zone, e)))];
  let done: GEvent | null = Object.keys(body).length ? (await json<GEvent>(api, here, { method: 'PATCH', body, no: NO })).body : null;
  if (what.has('except') && !what.has('time')) {
    // (one time taken out of a repeat is that time cancelled, and put back by the opposite)
    const was = new Set(except(c.before as ItemOf<'event'> | undefined)), now = new Set(except(i)), one = (e: string) => at(cal, `/${encodeURIComponent(`${id}_${i.allDay ? e.slice(0, 10).replaceAll('-', '') : e.replace(/[-:]|\.\d+/g, '')}`)}`);
    for (const e of now) if (!was.has(e)) await json(api, one(e), { method: 'DELETE', take: [404, 410], no: NO });
    for (const e of was) if (!now.has(e)) await json(api, one(e), { method: 'PATCH', body: { status: 'confirmed' }, take: [404, 410], no: NO });
    done = (await json<GEvent>(api, here, { no: NO })).body;
  }
  return { ref: i.ref!, updated: done?.updated };
}
async function pushPerson(api: Api, c: Change): Promise<{ ref: string; updated?: string } | void> {
  const i = c.item as ItemOf<'person'>, d = i.data, no = 'Google Contacts wouldn’t take that change.', stamp = (p: GPerson) => p.metadata?.sources?.find((s) => s.type === 'CONTACT')?.updateTime;
  if (c.did === 'removed') { if (i.ref) await json(api, `${PEOPLE}/${i.ref}:deleteContact`, { method: 'DELETE', take: [404], no }); return { ref: i.ref ?? '' }; }
  const what = changedPerson(c), n = nameParts(i.title), b = /^(\d{4}|--)-?(\d\d)-(\d\d)$/.exec(d.birthday ?? '');
  const body = (now: GPerson | null) => ({
    ...(what.has('title') ? d.kind === 'business' ? { organizations: [{ name: i.title }], names: [] } : { names: [{ givenName: n.given, familyName: n.family }] } : {}),
    // (what's still there keeps its label: "Work", "Mum's")
    ...(what.has('emails') ? { emailAddresses: d.emails.map((v) => now?.emailAddresses?.find((x) => emailOf(x.value) === v) ?? { value: v }) } : {}), ...(what.has('phones') ? { phoneNumbers: d.phones.map((v) => now?.phoneNumbers?.find((x) => clip(x.value, 40) === v) ?? { value: v }) } : {}),
    ...(what.has('birthday') ? { birthdays: b ? [{ date: { ...(b[1] === '--' ? {} : { year: Number(b[1]) }), month: Number(b[2]), day: Number(b[3]) } }] : [] } : {}), ...(what.has('address') ? { addresses: d.address ? [{ formattedValue: d.address, streetAddress: d.address }] : [] } : {}), ...(what.has('notes') ? { biographies: d.notes ? [{ value: d.notes, contentType: 'TEXT_PLAIN' }] : [] } : {}),
  });
  if (c.did === 'made') {
    // (Google gives a contact its id, so ours goes in with it, to be found by if this is asked twice)
    const mark = await hash(i.id), had = (await connections(api, {}, 'clientData'))!.all.find((p) => p.clientData?.some((x) => x.key === 'inflite' && x.value === mark));
    if (!had) { const p = (await json<GPerson>(api, `${PEOPLE}/people:createContact?personFields=${FIELDS}`, { method: 'POST', body: { ...body(null), clientData: [{ key: 'inflite', value: mark }] }, no })).body; return { ref: p.resourceName, updated: stamp(p) }; }
    c = { ...c, item: { ...i, ref: had.resourceName } };
  }
  const ref = c.item.ref!;
  for (let go = 0; go < 3; go++) {
    const now = (await json<GPerson>(api, `${PEOPLE}/${ref}?personFields=${FIELDS}`, { no: 'They aren’t in Google Contacts any more.' })).body, next = body(now), fields = Object.keys(next); if (!fields.length) return { ref, updated: stamp(now) };
    // (400: someone changed them since they were read)
    const r = await json<GPerson>(api, `${PEOPLE}/${ref}:updateContact?updatePersonFields=${fields.join(',')}&personFields=${FIELDS}`, { method: 'PATCH', body: { resourceName: ref, etag: now.etag, metadata: now.metadata, ...next }, take: go < 2 ? [400] : [], no }); if (r.status === 200) return { ref, updated: stamp(r.body) };
  }
  throw new TryLater(60, 'it keeps changing');
}

export default connector({
  id: 'google', name: 'Google', kind: 'calendar', gives: 'Google Calendar and Contacts', label: 'Google Calendar',
  // (Google looks into any app that asks for this much, which takes weeks: GOOGLE_WIDE is set once it has)
  needs: 'GOOGLE_WIDE',
  signIn: oauth({ authorize: 'https://accounts.google.com/o/oauth2/v2/auth', token: 'https://oauth2.googleapis.com/token', revoke: 'https://oauth2.googleapis.com/revoke', scopes: ['https://www.googleapis.com/auth/calendar.events', 'https://www.googleapis.com/auth/calendar.calendarlist.readonly', 'https://www.googleapis.com/auth/contacts'], id: 'GOOGLE_ID', secret: 'GOOGLE_SECRET', extra: { access_type: 'offline', prompt: 'consent' } }),
  reads: ['event', 'person'], writes: ['event', 'person'], hosts: ['www.googleapis.com', 'people.googleapis.com'], every: 10,
  async who({ api }) { const me = (await calendars(api)).find((c) => c.key === 'primary'); if (!me) throw new Refused('cannot', 'That Google account has no calendar.'); return me.id; },
  async pull({ since, api }) {
    const c = cursorOf<Cursor>(since), cals = await calendars(api);
    // (a calendar shown or hidden there changes what there is to have, so it's all read again)
    if (c.todo && c.list === listed(cals)) return first(api, c, cals);
    // (and once a month, for what was too far off to be read last time and has come nearer without anyone changing it)
    if (!c.tokens || c.todo || c.list !== listed(cals) || +api.now - (c.at ?? 0) > 30 * DAY) return first(api, afresh(c.from, api), cals);
    const w = windowAt(api.now, c.from), kids = { ...c.kids }, tokens: Record<string, string> = {}, out: Found[] = [], gone: string[] = [];
    for (const cal of cals) { const token = c.tokens[cal.key]; if (token === NONE && await missing(api, cal)) { tokens[cal.key] = NONE; continue; } const r = token && token !== NONE ? await news(api, cal, token, kids, w) : null; if (!r) return first(api, afresh(c.from, api), cals); out.push(...r.items); gone.push(...r.gone); tokens[cal.key] = r.token; }
    let { people, peopleAt } = c; const p = people ? await connections(api, { syncToken: people, requestSyncToken: 'true' }) : null; if (!p) return first(api, afresh(c.from, api), cals);
    for (const x of p.all) if (x.metadata?.deleted) gone.push(x.resourceName); else out.push(contact(x)); people = p.token ?? people;
    // (a contacts token only lasts a week from the last time everyone was read)
    if (+api.now - (peopleAt ?? 0) > WEEK) { const all = await everyone(api); out.push(...all.all.filter((x) => !x.metadata?.deleted).map(contact)); people = all.token; peopleAt = +api.now; }
    return { items: [...new Map(out.map((f) => [f.ref, f])).values()], gone, cursor: JSON.stringify({ ...c, tokens, kids, people, peopleAt }) };
  },
  async push({ change, api }) { return change.item.type === 'event' ? pushEvent(api, change) : change.item.type === 'person' ? pushPerson(api, change) : undefined; },
});
