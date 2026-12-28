// Outlook's calendar and contacts, both ways, through Microsoft Graph v1.0. Calendars are read as a delta over a range
// of dates, contacts as a delta over a folder. Ids are asked for in the form that survives being moved.
import { connector, oauth, Refused, TryLater, type Api, type Change, type Found, type ItemOf, type Pull } from '@inflite/contract';
import { changed, dayAfter, firstDay, goneFrom, needEvent, placed, readTimeId, series, windowAt, zoneOf, type Ev, type Window } from './lib/events.ts';
import { json } from './lib/json.ts';
import type { Repeat } from './lib/repeat.ts';
import { clip, cursorOf, each, emailOf, hash, some } from './lib/text.ts';
import { DAY, addDays, instantAt, iso, wallAt, wallOf, weekday, zoneNamed } from './lib/time.ts';
import { birthdayFrom, changedPerson, nameParts, person } from './lib/vcard.ts';

const GRAPH = 'https://graph.microsoft.com/v1.0', NO = 'Outlook wouldn’t take that change.', headers = { prefer: 'IdType="ImmutableId", outlook.body-content-type="text", odata.maxpagesize=200' }, MARK = 'String {5d1f0c1e-7c1c-4b0b-9f0e-6a2f3c2b7a10} Name InFlite';
interface When { dateTime: string; timeZone?: string }
interface MEvent { id: string; '@removed'?: unknown; type?: 'singleInstance' | 'occurrence' | 'exception' | 'seriesMaster'; subject?: string; body?: { contentType?: string; content?: string }; location?: { displayName?: string }; start?: When; end?: When; isAllDay?: boolean; isCancelled?: boolean; isOrganizer?: boolean; originalStartTimeZone?: string; originalStart?: string; seriesMasterId?: string; recurrence?: Recurrence | null; exceptionOccurrences?: MEvent[]; cancelledOccurrences?: string[]; isReminderOn?: boolean; reminderMinutesBeforeStart?: number; lastModifiedDateTime?: string; responseStatus?: { response?: string } }
interface Recurrence { pattern: { type: string; interval: number; month?: number; dayOfMonth?: number; daysOfWeek?: string[]; firstDayOfWeek?: string; index?: string }; range: { type: string; startDate: string; endDate?: string; numberOfOccurrences?: number; recurrenceTimeZone?: string } }
interface MCalendar { id: string; name?: string; canEdit?: boolean }
interface Address { street?: string; city?: string; state?: string; postalCode?: string; countryOrRegion?: string }
interface MContact { id: string; '@removed'?: unknown; parentFolderId?: string; displayName?: string; companyName?: string; emailAddresses?: { address?: string; name?: string }[]; mobilePhone?: string | null; homePhones?: string[]; businessPhones?: string[]; birthday?: string | null; homeAddress?: Address; businessAddress?: Address; personalNotes?: string; lastModifiedDateTime?: string }
interface Page<T> { value?: T[]; '@odata.nextLink'?: string; '@odata.deltaLink'?: string }
interface Cursor { from?: number; list?: string; links?: Record<string, string>; masters?: Record<string, string>; kids?: Record<string, string[]>; people?: Record<string, string>; madeAt?: number; todo?: string[] }

const DAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'], SHORT = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'], INDEX: Record<string, number> = { first: 1, second: 2, third: 3, fourth: 4, last: -1 };
/** `may`: what's asked for may not be there, though it's listed. That's nothing to do with the rest, so there's nothing in it, and it's asked for again next time; but if this was a place it had got to, that place is lost. */
async function pages<T>(api: Api, url: string, may?: 'new' | 'known'): Promise<{ all: T[]; link?: string } | null> {
  const all: T[] = []; let next: string | undefined = url, link: string | undefined;
  while (next) { const r: { status: number; body: Page<T> } = await json<Page<T>>(api, next, { headers, take: may ? [404, 410] : [410] }); if (r.status === 404 && may === 'new') return { all: [], link: url }; if (r.status !== 200) return null; all.push(...r.body.value ?? []); link = r.body['@odata.deltaLink']; next = r.body['@odata.nextLink']; }
  return { all, link };
}
const calendars = async (api: Api) => (await pages<MCalendar>(api, `${GRAPH}/me/calendars?$top=100&$select=id,name,canEdit`))?.all ?? [];
const listed = (cals: MCalendar[]) => cals.map((c) => `${c.id}${c.canEdit === false ? '-' : ''}`).sort().join(' ');
const at = (w: When | undefined) => { if (!w) return undefined; const zone = zoneNamed(w.timeZone) ?? 'UTC', wall = Date.parse(`${w.dateTime.replace(/(\.\d{3})\d*$/, '$1').replace(/Z$/, '')}Z`); return Number.isNaN(wall) ? undefined : instantAt(zone, wall); };
/** Its pattern as a calendar file would say it. (A month without a 31st uses its last day, as Outlook does.) */
export function ruleFrom({ pattern: p, range: r }: Recurrence): string {
  const days = (p.daysOfWeek ?? []).map((d) => SHORT[DAYS.indexOf(d.toLowerCase())]).filter(Boolean).join(','), date = p.dayOfMonth ?? 1, dated = date > 28 ? `;BYMONTHDAY=${[28, 29, 30, 31].filter((d) => d <= date).join(',')};BYSETPOS=-1` : `;BYMONTHDAY=${date}`, nth = `;BYDAY=${days};BYSETPOS=${INDEX[p.index ?? 'first'] ?? 1}`;
  const what: Record<string, string> = { daily: 'FREQ=DAILY', weekly: `FREQ=WEEKLY;BYDAY=${days};WKST=${SHORT[DAYS.indexOf(p.firstDayOfWeek ?? 'sunday')] ?? 'SU'}`, absoluteMonthly: `FREQ=MONTHLY${dated}`, relativeMonthly: `FREQ=MONTHLY${nth}`, absoluteYearly: `FREQ=YEARLY;BYMONTH=${p.month}${dated}`, relativeYearly: `FREQ=YEARLY;BYMONTH=${p.month}${nth}` };
  return `${what[p.type] ?? 'FREQ=UNKNOWN'};INTERVAL=${p.interval}${r.type === 'endDate' && r.endDate ? `;UNTIL=${r.endDate.replaceAll('-', '')}` : r.type === 'numbered' ? `;COUNT=${r.numberOfOccurrences}` : ''}`;
}
export function patternOf(r: Repeat, first: string, zone: string): Recurrence {
  const date = r.day ?? Number(first.slice(8)), interval = r.interval;
  return { pattern: r.every === 'day' ? { type: 'daily', interval } : r.every === 'week' ? { type: 'weekly', interval, daysOfWeek: (r.on?.length ? r.on : [weekday(wallOf(first))]).map((d) => DAYS[d - 1]!), firstDayOfWeek: 'monday' } : r.every === 'month' ? { type: 'absoluteMonthly', interval, dayOfMonth: date } : { type: 'absoluteYearly', interval, month: Number(first.slice(5, 7)), dayOfMonth: date }, range: { startDate: first, recurrenceTimeZone: zone, ...(r.count ? { type: 'numbered', numberOfOccurrences: r.count } : r.until ? { type: 'endDate', endDate: r.until } : { type: 'noEnd' }) } };
}
function event(e: MEvent, c: MCalendar, home: string, master?: MEvent): Ev {
  const zone = zoneNamed(e.originalStartTimeZone) ?? zoneNamed(master?.originalStartTimeZone) ?? home, day = e.isAllDay && e.start ? e.start.dateTime.slice(0, 10) : undefined, was = e.originalStart ? Date.parse(e.originalStart) : NaN;
  return {
    id: e.id, title: e.subject, notes: e.body?.contentType === 'html' ? `<html>${e.body.content ?? ''}` : e.body?.content, location: e.location?.displayName, from: c.name, updated: e.lastModifiedDateTime, alerts: e.isReminderOn ? [e.reminderMinutesBeforeStart ?? 15] : [],
    ...(e.isCancelled || e.responseStatus?.response === 'declined' ? { cancelled: true } : {}), ...(c.canEdit === false || e.isOrganizer === false ? { readonly: true } : {}), ...(e.recurrence ? { rule: ruleFrom(e.recurrence) } : {}),
    ...(master && !Number.isNaN(was) ? { of: master.id, was: master.isAllDay ? `${e.originalStart!.slice(0, 10)}T00:00:00.000Z` : iso(was) } : {}),
    ...(day ? { allDay: day, allDayUntil: e.end ? addDays(e.end.dateTime.slice(0, 10), -1) : undefined } : { zone, starts: at(e.start), ends: at(e.end) }),
  };
}
/** A repeating event with the times that were moved or taken out of it. */
async function whole(api: Api, id: string, c: MCalendar): Promise<Ev[]> {
  const r = await json<MEvent>(api, `${GRAPH}/me/events/${encodeURIComponent(id)}?$expand=exceptionOccurrences&$select=id,type,subject,body,location,start,end,isAllDay,isCancelled,isOrganizer,originalStartTimeZone,recurrence,isReminderOn,reminderMinutesBeforeStart,lastModifiedDateTime,responseStatus,cancelledOccurrences`, { headers, take: [404] }); if (r.status === 404) return [];
  const m = r.body, e = event(m, c, zoneNamed(api.zone) ?? 'UTC'); if (e.cancelled || (e.starts === undefined && !e.allDay)) return [];
  // ("OID.<the repeat>.2026-12-24": that day's was taken out, whatever time of day it was)
  const wall = e.starts === undefined ? 0 : wallAt(e.zone!, e.starts), not = (m.cancelledOccurrences ?? []).flatMap((o) => { const day = /(\d{4}-\d\d-\d\d)$/.exec(o)?.[1]; return !day ? [] : [e.allDay ? day : iso(instantAt(e.zone!, wallOf(day) + wall % DAY))]; });
  return [{ ...e, not }, ...(m.exceptionOccurrences ?? []).map((x) => event(x, c, zoneNamed(api.zone) ?? 'UTC', m))];
}
interface News { items: Found[]; gone: string[]; link?: string }
async function news(api: Api, c: MCalendar, link: string, w: Window, masters: Record<string, string>, kids: Record<string, string[]>): Promise<News | null> {
  const r = await pages<MEvent>(api, link, link.includes('startDateTime=') ? 'new' : 'known'); if (!r) return null;
  const again = new Set<string>(), plain: Ev[] = [], gone: string[] = []; let lost = false;
  for (const e of r.all) {
    // (one that's only gone to another calendar, which has been read already, is there)
    if (e['@removed']) { if (masters[e.id] && masters[e.id] !== c.id) lost = true; else if (masters[e.id]) again.add(e.id); else { gone.push(e.id); lost = true; } } else if (e.type === 'seriesMaster') again.add(e.id); else if (e.seriesMasterId) again.add(e.seriesMasterId); else plain.push(event(e, c, zoneNamed(api.zone) ?? 'UTC'));
  }
  // (one time taken out of a repeat comes as an id nobody has seen, so every repeat in this calendar is looked at again)
  if (lost) for (const [id, cal] of Object.entries(masters)) if (cal === c.id) again.add(id);
  const s = series(plain, w), items = s.items, there = new Set(items.map((f) => f.ref)); for (const e of plain) if (!there.has(e.id)) gone.push(e.id);
  // (which times each is made of is kept in one row, which can only be so big: past that, one's here as its first few)
  const sized = (k: string[] | undefined) => k ? k.join().length : 0; let room = 900_000 - Object.values(kids).reduce((n, k) => n + sized(k), 0);
  for (const { id, evs } of await each([...again], 4, async (id) => ({ id, evs: await whole(api, id, c) }))) {
    const x = series(evs, w); room += sized(kids[id]); if (sized(x.kids[id]) > room) { const few = new Set([id, ...x.kids[id]!.slice(0, 5)]); x.items = x.items.filter((f) => few.has(f.ref)); x.kids[id] = x.kids[id]!.slice(0, 5); } room -= sized(x.kids[id]); const refs = new Set(x.items.map((f) => f.ref)); items.push(...x.items); gone.push(...goneFrom(kids, x.kids, [id])); if (!refs.has(id)) gone.push(id);
    if (evs.length) masters[id] = c.id; else delete masters[id]; if (x.kids[id]) kids[id] = x.kids[id]; else delete kids[id];
  }
  return { items, gone: [...new Set(gone)].filter((g) => !items.some((f) => f.ref === g)), link: r.link };
}
const start = (c: MCalendar, w: Window) => `${GRAPH}/me/calendars/${encodeURIComponent(c.id)}/calendarView/delta?startDateTime=${iso(w.from)}&endDateTime=${iso(w.to)}`;

/* ---- contacts ---- */
const addressOf = (a: Address | undefined) => [a?.street, a?.city, a?.state, a?.postalCode, a?.countryOrRegion].map((x) => x?.replace(/\s*\n\s*/g, ', ').trim()).filter(Boolean).join(', ');
function contact(c: MContact): Found {
  const emails = some((c.emailAddresses ?? []).map((e) => emailOf(e.address)), 20), phones = some([c.mobilePhone, ...c.homePhones ?? [], ...c.businessPhones ?? []].map((p) => clip(p, 40)), 20), name = c.displayName?.trim() ?? '', org = c.companyName?.trim() ?? '';
  return person({ uid: '', name: name || org || emails[0] || phones[0] || 'No name', business: !!org && (!name || name === org), emails, phones, birthday: c.birthday ? birthdayFrom(c.birthday) : undefined, address: clip(addressOf(c.homeAddress) || addressOf(c.businessAddress), 500), notes: clip(c.personalNotes, 5000), group: false }, `person:${c.id}`, c.lastModifiedDateTime);
}
/** Where contacts are kept: the usual folder, known only by the contacts in it, and any others. */
async function folders(api: Api): Promise<string[]> {
  const usual = (await json<Page<MContact>>(api, `${GRAPH}/me/contacts?$top=1&$select=id,parentFolderId`, { headers })).body.value?.[0]?.parentFolderId, others = (await pages<{ id: string }>(api, `${GRAPH}/me/contactFolders?$top=100&$select=id`))?.all ?? [];
  return some([usual, ...others.map((f) => f.id)], 50);
}
async function people(api: Api, had: Record<string, string>): Promise<{ items: Found[]; gone: string[]; links: Record<string, string> } | null> {
  const items: Found[] = [], gone: string[] = [], links: Record<string, string> = {};
  for (const f of new Set([...Object.keys(had), ...await folders(api)])) {
    const r = await pages<MContact>(api, had[f] ?? `${GRAPH}/me/contactFolders/${encodeURIComponent(f)}/contacts/delta`, had[f]?.includes('token=') ? 'known' : 'new'); if (!r) return null; if (r.link) links[f] = r.link;
    for (const c of r.all) if (c['@removed']) gone.push(`person:${c.id}`); else items.push(contact(c));
  }
  // (one that only moved to another folder is gone from the first and new in the second)
  const here = new Set(items.map((i) => i.ref)); return { items, gone: gone.filter((g) => !here.has(g)), links };
}

async function first(api: Api, c: Cursor, cals: MCalendar[]): Promise<Pull> {
  const w = windowAt(api.now, c.from), [next, ...rest] = c.todo ?? [...cals.map((x) => x.id), 'people'], cal = cals.find((x) => x.id === next), masters = { ...c.masters }, kids = { ...c.kids }, out: Cursor = { ...c, from: w.from, list: listed(cals), madeAt: c.madeAt ?? +api.now, todo: rest, masters, kids };
  let items: Found[] = [];
  if (next === 'people') { const p = await people(api, {}); if (!p) throw new TryLater(300, 'it lost its place'); items = p.items; out.people = p.links; } else if (cal) { const r = await news(api, cal, start(cal, w), w, masters, kids); if (!r) throw new TryLater(300, 'it lost its place'); items = r.items; out.links = { ...c.links, ...(r.link ? { [cal.id]: r.link } : {}) }; }
  if (!rest.length) delete out.todo; return { items, cursor: JSON.stringify(out), whole: true, ...(rest.length ? { more: true } : {}) };
}

/* ---- changes ---- */
const url = (id: string) => `${GRAPH}/me/events/${encodeURIComponent(id)}`;
/** One time of a repeat, by when it would have been. */
async function instance(api: Api, master: string, was: string, allDay: boolean): Promise<string | null> {
  const t = Date.parse(was), r = await json<Page<MEvent>>(api, `${url(master)}/instances?startDateTime=${iso(t - (allDay ? DAY : 6e4))}&endDateTime=${iso(t + (allDay ? 2 * DAY : 6e4))}&$select=id,start,isAllDay`, { headers, take: [404] });
  return r.body.value?.find((e) => allDay ? e.start?.dateTime.slice(0, 10) === was.slice(0, 10) : at(e.start) === t)?.id ?? null;
}
const marked = async (id: string) => ({ singleValueExtendedProperties: [{ id: MARK, value: await hash(id) }] });
/** What was made for this item before, if word of it never came back. */
const already = async (api: Api, what: 'events' | 'contacts', id: string) => (await json<Page<{ id: string }>>(api, `${GRAPH}/me/${what}?$select=id&$filter=${encodeURIComponent(`singleValueExtendedProperties/Any(ep: ep/id eq '${MARK}' and ep/value eq '${await hash(id)}')`)}`, { headers })).body.value?.[0]?.id;
async function pushEvent(api: Api, c: Change): Promise<{ ref: string; updated?: string } | void> {
  const i = c.item as ItemOf<'event'>, one = readTimeId(i.ref ?? ''); let id = i.ref ? one.was ? await instance(api, one.id, one.was, one.allDay) : i.ref : null;
  if (c.did === 'removed') { if (id) await json(api, url(id), { method: 'DELETE', headers, take: [404, 410], no: NO }); return { ref: i.ref ?? '' }; }
  if (c.did === 'made' && !placed(i)) return; needEvent(i);
  const what = changed(c), d = i.data, zone = zoneNamed(zoneOf(i, api.zone)) ?? 'UTC', body: Record<string, unknown> = {};
  if (what.has('title')) body.subject = i.title; if (what.has('location')) body.location = { displayName: d.location ?? '' }; if (what.has('notes')) body.body = { contentType: 'text', content: d.notes ?? '' };
  // (a repeat needs its clock's own zone, or it slips an hour when the clocks change)
  const local = (t: string) => ({ dateTime: iso(wallAt(zone, Date.parse(t))).slice(0, 23), timeZone: zone });
  if (what.has('time')) Object.assign(body, i.allDay ? { isAllDay: true, start: { dateTime: `${i.allDay}T00:00:00.000`, timeZone: zone }, end: { dateTime: `${dayAfter(i)}T00:00:00.000`, timeZone: zone } } : { isAllDay: false, start: local(i.starts!), end: local(i.ends ?? i.starts!) });
  if (what.has('alerts') && (c.did === 'changed' || d.alerts)) Object.assign(body, d.alerts?.length ? { isReminderOn: true, reminderMinutesBeforeStart: Math.min(...d.alerts) } : { isReminderOn: false });
  if (!one.was && (what.has('repeat') || (what.has('time') && d.repeat))) { if (d.repeat || c.did === 'changed') body.recurrence = d.repeat ? patternOf(d.repeat, firstDay(i, zone), zone) : null; }
  const times = (x: ItemOf<'event'> | undefined) => new Set((x?.data.except ?? []).map((e) => iso(Date.parse(e)))), now = times(i), was = c.did === 'changed' ? times(c.before as ItemOf<'event'> | undefined) : new Set<string>();
  if ([...was].some((e) => !now.has(e)) && !what.has('repeat') && !what.has('time')) throw new Refused('cannot', 'Outlook can’t put back one time of a repeat. Add it as an event of its own.');
  let e: MEvent;
  if (c.did === 'made') id = await already(api, 'events', i.id) ?? null; else if (!id) throw new Refused('not_found', 'That event isn’t in Outlook any more.');
  if (!id) { e = (await json<MEvent>(api, `${GRAPH}/me/events`, { method: 'POST', body: { ...body, transactionId: await hash(i.id), ...await marked(i.id) }, headers, no: NO })).body; id = e.id; }
  else e = Object.keys(body).length ? (await json<MEvent>(api, url(id), { method: 'PATCH', body, headers, no: NO })).body : (await json<MEvent>(api, `${url(id)}?$select=id,lastModifiedDateTime`, { headers, no: NO })).body;
  if (!one.was) for (const x of now) if (!was.has(x) || what.has('time')) { const k = await instance(api, id, x, !!i.allDay); if (k) await json(api, url(k), { method: 'DELETE', headers, take: [404, 410], no: NO }); }
  return { ref: id, updated: e.lastModifiedDateTime };
}
async function pushPerson(api: Api, c: Change): Promise<{ ref: string; updated?: string } | void> {
  const i = c.item as ItemOf<'person'>, d = i.data, no = 'Outlook wouldn’t take that change to a contact.', of = (id: string) => `${GRAPH}/me/contacts/${encodeURIComponent(id)}`; let id = i.ref?.replace(/^person:/, '');
  if (c.did === 'removed') { if (id) await json(api, of(id), { method: 'DELETE', headers, take: [404], no }); return { ref: i.ref ?? '' }; }
  if (c.did === 'made') id = await already(api, 'contacts', i.id);
  const what = changedPerson(c), n = nameParts(i.title), now = id ? (await json<MContact>(api, of(id), { headers, no: 'They aren’t in Outlook any more.' })).body : null, body: Record<string, unknown> = {}, b = /^(\d{4}|--)-?(\d\d-\d\d)$/.exec(d.birthday ?? '');
  if (what.has('title')) Object.assign(body, { displayName: i.title }, d.kind === 'business' ? { companyName: i.title, givenName: '', surname: '' } : { givenName: n.given, surname: n.family });
  if (what.has('emails')) { if (d.emails.length > 3) throw new Refused('cannot', 'Outlook holds three email addresses for someone. Take one away first.'); body.emailAddresses = d.emails.map((address) => now?.emailAddresses?.find((x) => emailOf(x.address) === address) ?? { address, name: i.title }); }
  if (what.has('phones')) {
    // (each stays where it was kept; a new one takes the first empty place)
    const want = new Set(d.phones), keep = (p: string | null | undefined) => { const v = clip(p, 40); return v && want.delete(v) ? p! : ''; }, mobile = keep(now?.mobilePhone), home = (now?.homePhones ?? []).map(keep).filter(Boolean), work = (now?.businessPhones ?? []).map(keep).filter(Boolean), slots = { mobile, home, work };
    for (const p of want) { if (!slots.mobile) slots.mobile = p; else if (slots.home.length < 2) slots.home.push(p); else if (slots.work.length < 2) slots.work.push(p); else throw new Refused('cannot', 'Outlook holds five numbers for someone. Take one away first.'); }
    Object.assign(body, { mobilePhone: slots.mobile || null, homePhones: slots.home, businessPhones: slots.work });
  }
  if (what.has('birthday')) body.birthday = b ? `${b[1] === '--' ? '1604' : b[1]}-${b[2]}T11:59:00Z` : null;
  if (what.has('address')) { body.homeAddress = d.address ? { street: d.address } : {}; if (!d.address && addressOf(now?.businessAddress)) body.businessAddress = {}; } if (what.has('notes')) body.personalNotes = d.notes ?? '';
  const r = id ? await json<MContact>(api, of(id), { method: 'PATCH', body, headers, no }) : await json<MContact>(api, `${GRAPH}/me/contacts`, { method: 'POST', body: { ...body, ...await marked(i.id) }, headers, no }); return { ref: `person:${r.body.id}`, updated: r.body.lastModifiedDateTime };
}

export default connector({
  id: 'outlook', name: 'Outlook', kind: 'calendar', gives: 'Outlook’s calendar and contacts', label: 'Outlook',
  signIn: oauth({ authorize: 'https://login.microsoftonline.com/common/oauth2/v2.0/authorize', token: 'https://login.microsoftonline.com/common/oauth2/v2.0/token', scopes: ['offline_access', 'User.Read', 'Calendars.ReadWrite', 'Contacts.ReadWrite'], id: 'MICROSOFT_ID', secret: 'MICROSOFT_SECRET', extra: { prompt: 'select_account' } }),
  reads: ['event', 'person'], writes: ['event', 'person'], hosts: ['graph.microsoft.com'], every: 10,
  async who({ api }) { const { body: me } = await json<{ mail?: string | null; userPrincipalName?: string }>(api, `${GRAPH}/me?$select=mail,userPrincipalName`); return me.mail || me.userPrincipalName || 'Outlook'; },
  async pull({ since, api }) {
    const c = cursorOf<Cursor>(since), cals = await calendars(api), again: Cursor = { from: windowAt(api.now, c.from).from };
    if (c.todo && c.list === listed(cals)) return first(api, c, cals);
    // (its range of dates is fixed when it starts, so once a month it starts again further on)
    if (!c.links || c.todo || c.list !== listed(cals) || +api.now - (c.madeAt ?? 0) > 30 * DAY) return first(api, again, cals);
    const w = windowAt(new Date(c.madeAt!), c.from), masters = { ...c.masters }, kids = { ...c.kids }, links: Record<string, string> = {}, items: Found[] = [], gone: string[] = [];
    for (const cal of cals) { const link = c.links[cal.id], r = link ? await news(api, cal, link, w, masters, kids) : null; if (!r) return first(api, again, cals); items.push(...r.items); gone.push(...r.gone); links[cal.id] = r.link ?? link!; }
    const p = await people(api, c.people ?? {}); if (!p) return first(api, again, cals);
    const all = new Map([...items, ...p.items].map((f) => [f.ref, f]));
    return { items: [...all.values()], gone: [...gone, ...p.gone].filter((g) => !all.has(g)), cursor: JSON.stringify({ ...c, links, masters, kids, people: { ...c.people, ...p.links } }) };
  },
  async push({ change, api }) { return change.item.type === 'event' ? pushEvent(api, change) : change.item.type === 'person' ? pushPerson(api, change) : undefined; },
});
