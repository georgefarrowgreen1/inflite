// The diary in the stand-in, as 1.0 has it: calendar, notes and people (its functions/_organise400.js), reminders (_system350.js),
// calendars followed or brought from a file (_life410.js), and what Today may do by itself (_todayacts.js). Also where a followed
// calendar is kept, which only InFlite 2 may ask (_gen2.js). Every save says the version it's of, and has an id that makes it happen once.
// A person's things are kept by who they are: `rec/maya/notes/<id>`, `act/maya/<id>`, `cal/maya/<id>`, `rules/maya`. How many
// answers someone gets in a minute is 1.0's number, unless a test in a hurry puts another in `pace`.
import { idOf } from './files.mjs';
import { json, signedOut } from './index.mjs';

const API = '/api/account/today/', TZ = 'Europe/London', MIN = 6e4, DAY = 864e5, PAGE = 100, HEX = /^[a-f0-9]{32}$/, ID = /^[\w-]{32}$/, ODD = /[\0-\x08\x0b\x0c\x0e-\x1f\x7f\u202a-\u202e\u2066-\u2069]/, KINDS = ['calendar', 'notes', 'people'], MINE = ['maya', 'tom', 'ada'];
/** An answer that's a refusal, in 1.0's words. */
class No extends Error { constructor(status, words, field) { super(words); this.status = status; this.field = field; } }
const no = (status, words, field) => { throw new No(status, words, field); };
/** Thirty-two letters that are always the same for the same words: an id, or a mark of what was asked. */
export function hexOf(words) { const h = [2166136261, 3266489917, 668265263, 374761393], by = [16777619, 2654435761, 1597334677, 3812015801]; for (let i = 0; i < words.length; i++) for (let k = 0; k < 4; k++) { h[k] = Math.imul(h[k] ^ words.charCodeAt(i), by[k]) >>> 0; h[k] ^= h[k] >>> 15; } return h.map((x) => (x >>> 0).toString(16).padStart(8, '0')).join(''); }

/* ---- days and clocks ---- */
const clocks = new Map(), clock = (zone) => clocks.get(zone) ?? clocks.set(zone, new Intl.DateTimeFormat('en-GB', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' })).get(zone);
/** What the clock on the wall says there, as though it were UTC; and the moment it says that. */
const wall = (zone, t) => { const p = Object.fromEntries(clock(zone).formatToParts(t).map((x) => [x.type, Number(x.value)])); return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second); };
const moment = (zone, w) => { let t = w; for (let i = 0; i < 4; i++) { const n = w - (wall(zone, t) - t); if (n === t) break; t = n; } return t; };
const dayOf = (w) => new Date(w).toISOString().slice(0, 10), start = (day) => Date.parse(`${day}T00:00:00Z`), plus = (day, n) => dayOf(start(day) + n * DAY);
/** When a reminder that repeats comes round next: the same time on the clock, and the last day of a month that's too short. */
function next(at, { frequency, timezone: zone, anchorDay }, now) {
  const w = wall(zone, at), d = new Date(w), months = { monthly: 1, yearly: 12 }[frequency], after = Math.max(now, at), near = wall(zone, after) - DAY;
  for (let n = 1; ; n++) {
    const y = d.getUTCFullYear(), m = d.getUTCMonth() + n * months, to = months ? Date.UTC(y, m, Math.min(anchorDay ?? d.getUTCDate(), new Date(Date.UTC(y, m + 1, 0)).getUTCDate())) + w % DAY : w + n * (frequency === 'weekly' ? 7 : 1) * DAY;
    if (to > near) { const t = moment(zone, to); if (t > after) return t; }
  }
}

/* ---- calendar, notes and people ---- */
const recAt = (who, kind, id = '') => `rec/${who}/${kind}/${id}`, actAt = (who, id = '') => `act/${who}/${id}`, calAt = (who, id = '') => `cal/${who}/${id}`, all = (state, from) => state.list(from).map(([, v]) => v), here = (r) => r && !r.deleted ? r : null;
const only = (v, may) => { if (!v || typeof v !== 'object' || Array.isArray(v) || Object.keys(v).some((k) => !may.includes(k))) no(400, 'Check the fields in this item.'); }, str = (v, most, what, need) => { if (typeof v !== 'string' || v.length > most || ODD.test(v)) no(400, `Check ${what}.`); if (need && !v.trim()) no(400, `Enter ${what}.`); return v; };
const hex = (v) => typeof v === 'string' && HEX.test(v) ? v : no(400, 'That reference is invalid.'), kindOf = (v) => KINDS.includes(v) ? v : no(400, 'Choose an InFlite app.'), zoneOf = (v) => { try { clock(str(v, 80, 'the time zone', true)); return v; } catch (e) { if (e instanceof No) throw e; return no(400, 'Choose a valid time zone.'); } };
const date = (v) => typeof v === 'string' && /^\d{4}-\d\d-\d\d$/.test(v) && Number.isFinite(start(v)) && dayOf(start(v)) === v ? v : no(400, 'Choose a valid date.'), stamp = (v) => Number.isSafeInteger(v) && v >= 0 && v <= start('2100-01-01') ? v : no(400, 'Choose a valid time.');
function linked(state, who, links) {
  if (!Array.isArray(links) || links.length > 12) no(400, 'Link up to twelve items.'); const out = new Map();
  for (const l of links) {
    only(l, ['app', 'id', 'item']); if (![...KINDS, 'files', 'fitness', 'weather', 'markets', 'chats', 'mail'].includes(l.app)) no(400, 'That source is invalid.'); const r = { app: l.app }; for (const k of ['id', 'item']) if (l[k] != null) { r[k] = str(l[k], 66, 'the source', true); if (!/^[\w-]+$/.test(r[k])) no(400, 'That source is invalid.'); }
    if (!['fitness', 'weather', 'markets'].includes(r.app) && !r.id) no(400, 'Choose a source item.'); if (KINDS.includes(r.app) && !here(state.get(recAt(who, r.app, hex(r.id))))) no(404, 'That linked item is no longer available.');
    // (whether there's such a file is another area's to know)
    if (r.app === 'files' && !ID.test(r.id)) no(400, 'That file reference is invalid.'); out.set(JSON.stringify(r), r);
  } return [...out.values()];
}
const FIELDS = { calendar: ['description', 'start', 'end', 'allDay', 'startDate', 'endDate', 'timezone'], notes: ['text', 'checklist'], people: ['email', 'phone', 'organisation', 'details'] };
/** What's sent, as it would keep it. */
function kept(state, who, kind, v) {
  only(v, ['title', 'links', ...FIELDS[kind]]); const title = str(v.title, 160, kind === 'people' ? 'a name' : 'a title', true).trim(), links = linked(state, who, v.links ?? []);
  if (kind === 'notes') {
    const list = v.checklist ?? []; if (!Array.isArray(list) || list.length > 200) no(400, 'Use up to 200 checklist items.'); for (const x of list) { only(x, ['id', 'text', 'done']); if (typeof x.done !== 'boolean') no(400, 'Check the checklist.'); hex(x.id); str(x.text, 500, 'the checklist item'); }
    if (new Set(list.map((x) => x.id)).size !== list.length) no(400, 'Check the checklist.'); return { title, text: str(v.text ?? '', 64000, 'the note'), checklist: list, links };
  }
  if (kind === 'people') {
    const email = str(v.email ?? '', 254, 'the email address').trim(), phone = str(v.phone ?? '', 40, 'the phone number').trim(); if (email && !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email) || phone && !/^[+\d ()#.*-]+$/.test(phone)) no(400, 'Check the contact details.');
    return { title, email, phone, organisation: str(v.organisation ?? '', 160, 'the organisation'), details: str(v.details ?? '', 4000, 'the contact notes'), links };
  }
  if (typeof v.allDay !== 'boolean') no(400, 'Choose an event type.'); const e = { title, description: str(v.description ?? '', 4000, 'the description'), allDay: v.allDay, timezone: zoneOf(v.timezone), links };
  if (v.allDay) { e.startDate = date(v.startDate); e.endDate = date(v.endDate); if (e.endDate <= e.startDate || start(e.endDate) - start(e.startDate) > 366 * DAY) no(400, 'The end date must follow the start date, within a year.'); }
  else { e.start = stamp(v.start); e.end = stamp(v.end); if (e.end <= e.start || e.end - e.start > 31 * DAY) no(400, 'The end time must follow the start time, within 31 days.'); } return e;
}
function save(state, who, b) {
  only(b, ['kind', 'id', 'version', 'operationId', 'value', 'deleted']); const kind = kindOf(b.kind), at = recAt(who, kind, hex(b.id)), op = `op/${who}/${hex(b.operationId)}`, v = b.version; if (!Number.isSafeInteger(v) || v < 0 || typeof b.deleted !== 'boolean') no(400, 'Refresh to check the version.');
  const was = state.get(at), prior = state.get(op), mark = hexOf(JSON.stringify(b)), GONE = 'This item was deleted. Save your work as a new copy.'; if (prior && prior.mark !== mark) no(409, 'This save was used for another change.'); if (was?.deleted && !b.deleted) no(410, GONE); if (prior) return { record: prior.record };
  if ((was?.version ?? 0) !== v || !was && b.deleted) no(409, 'This item changed on another device. Review it before saving.');
  const value = b.deleted ? { title: '', links: [] } : kept(state, who, kind, b.value), now = state.now(); if (!was && all(state, recAt(who, kind)).filter(here).length >= 2000 || was?.deleted) no(409, 'This item changed or your app is full. Review before saving.');
  const record = { id: b.id, kind, ...value, version: v + 1, deleted: b.deleted, createdAt: was?.createdAt ?? now, updatedAt: now }; state.put(at, record); state.put(op, { mark, record }); return { record };
}
/** A list says enough to choose from, and leaves out whatever may be long. */
function brief({ description: _, details: __, text, checklist, ...r }) { return r.kind === 'notes' ? { ...r, preview: text.slice(0, 180), checkCount: checklist.length, doneCount: checklist.filter((c) => c.done).length } : r; }
const newest = (key) => (a, b) => b[key] - a[key] || (a.id < b.id ? 1 : -1);
/** What comes after a cursor, a page of it, and the next one. */
function paged(rows, key, cursor, most, id, words) { const m = cursor ? id.exec(cursor) ?? no(400, words) : null, from = m ? rows.filter((r) => r[key] < Number(m[1]) || r[key] === Number(m[1]) && r.id < m[2]) : rows, page = from.slice(0, most); return { page, cursor: from.length > most ? `${page.at(-1)[key]}:${page.at(-1).id}` : null }; }
function list(state, who, b) {
  only(b, ['kind', 'cursor', 'q', 'limit', 'fromDate', 'toDate', 'from', 'to', 'related', 'projection']); const kind = kindOf(b.kind), most = b.limit ?? 60; if (!Number.isSafeInteger(most) || most < 1 || most > 100) no(400, 'Check the page size.');
  const more = ['q', 'fromDate', 'related', 'projection'].filter((k) => b[k] !== undefined && b[k] !== ''); if (more.length) { state.note(`Only everything of a kind can be listed here, not by ${more.join(' or ')}`); no(400, 'Choose a valid list projection.'); }
  const rows = all(state, recAt(who, kind)).filter(here).sort(newest('updatedAt')), { page, cursor } = paged(rows, 'updatedAt', b.cursor, most, /^(\d{1,16}):([a-f0-9]{32})$/, 'Refresh the list.');
  if (state.wrong('empty')) return { records: [], cursor: null }; if (rows.length && state.wrong('change')) { const r = rows.at(-1); state.put(recAt(who, kind, r.id), { ...r, version: r.version + 1, updatedAt: state.now() }); } return { records: page.map(brief), cursor };
}
function record(state, who, q) {
  const r = here(state.get(recAt(who, kindOf(q.get('kind')), hex(q.get('id'))))); if (!r || state.wrong('empty')) no(404, 'This item is no longer available.');
  return { record: { ...r, linkedLabels: r.links.map((l) => { if (!KINDS.includes(l.app)) return l.app === 'files' ? { ...l, title: 'A file' } : l; const x = here(state.get(recAt(who, l.app, l.id))); return { ...l, ...x ? { title: x.title } : { unavailable: true } }; }) } };
}

/* ---- calendars from elsewhere ---- */
// (one's events are { uid, title, day, … }: `days` of it, or `at` so many minutes past midnight for `mins`; and `weeks`, how many weeks running)
const shown = (c) => ({ id: c.id, name: c.name, version: c.version, updatedAt: c.modified, syncedAt: c.synced, provider: c.url ? new URL(c.url).hostname === 'calendar.google.com' ? 'Google Calendar' : 'Outlook' : 'Imported calendar', readOnly: true, timezone: c.timezone });
const cals = (state, who) => all(state, calAt(who)).sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : a.id < b.id ? -1 : 1), calendars = (state, who) => ({ calendars: cals(state, who).map(shown) });
const local = (day, at) => day.replaceAll('-', '') + (at === undefined ? '' : `T${new Date(at * MIN).toISOString().slice(11, 19).replaceAll(':', '')}`);
function within(c, from, to) {
  const out = []; for (const e of c.events) for (let i = 0; i < (e.weeks ?? 1); i++) {
    const day = plus(e.day, 7 * i), timed = e.at !== undefined, a = timed ? moment(c.timezone, start(day) + e.at * MIN) : start(day), b = a + (timed ? e.mins * MIN : (e.days ?? 1) * DAY); if (a >= to || b <= from) continue;
    out.push({ uid: `${e.uid}:${local(day, e.at)}`, title: e.title, description: e.description ?? '', allDay: !timed, timezone: c.timezone, ...timed ? { start: a, end: b } : { startDate: day, endDate: dayOf(b) }, links: [] }); if (out.length > 1000) no(400, 'Choose a smaller calendar or date range.');
  } return out;
}
function events(state, who, { from, to }) {
  if (!Number.isSafeInteger(from) || !Number.isSafeInteger(to) || to <= from || to - from > 367 * DAY) no(400, 'Choose a calendar range within a year.');
  const every = cals(state, who), out = every.flatMap((c) => within(c, from, to).map((e) => ({ ...e, id: hexOf(`${c.id}:${e.uid}`), calendarId: c.id, calendarName: c.name, readOnly: true, source: { app: 'calendar-feed', id: c.id }, label: `${c.name} · read only`, syncedAt: c.synced })));
  // (all of them together stop at a thousand, and it doesn't say so)
  return { events: out.slice(0, 1000), warnings: [], calendars: every.map(shown) };
}
function refresh(state, who, b) {
  const c = state.get(calAt(who, hex(b.id))); if (!c) no(404, 'That calendar is no longer connected.'); if (!c.url) no(400, 'Import a new file to update this calendar.'); if (c.version !== b.version) no(409, 'This calendar changed. Refresh before updating.');
  if (state.now() - c.synced >= MIN) { paced(state, who, 'feed', 20); state.put(calAt(who, c.id), { ...c, synced: state.now() }); } return calendars(state, who);
}
/** A calendar as the file it would be, for what answers at its address in a test, and for the real 1.0. */
export function icsOf(c) {
  const text = (s) => s.replace(/[\\;,]/g, '\\$&').replaceAll('\n', '\\n'), one = (e) => { const day = (n) => plus(e.day, n), when = e.at === undefined ? [`DTSTART;VALUE=DATE:${local(e.day)}`, `DTEND;VALUE=DATE:${local(day(e.days ?? 1))}`] : [`DTSTART;TZID=${c.timezone}:${local(e.day, e.at)}`, `DURATION:PT${e.mins}M`]; return ['BEGIN:VEVENT', `UID:${e.uid}`, `SUMMARY:${text(e.title)}`, ...e.description ? [`DESCRIPTION:${text(e.description)}`] : [], ...when, ...e.weeks ? [`RRULE:FREQ=WEEKLY;COUNT=${e.weeks}`] : [], 'END:VEVENT']; };
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Invented//EN', `X-WR-CALNAME:${text(c.name)}`, ...c.events.flatMap(one), 'END:VCALENDAR', ''].join('\r\n');
}

/* ---- reminders ---- */
const said = ({ op: _, mark: __, ...a }) => a, words = (v, most, what) => str(v, most, what).trim(), opOf = (v) => typeof v === 'string' && /^[\w-]{16,80}$/.test(v) ? v : no(400, 'Try that action again.'), dueOf = (v, now) => v == null || v === '' ? null : Number.isSafeInteger(v) && v >= 0 && v <= now + 3660 * DAY ? v : no(400, 'Choose a valid reminder date.');
function rule(r, due) {
  if (r == null) return null; if (typeof r !== 'object' || Object.keys(r).some((k) => !['frequency', 'timezone', 'anchorDay'].includes(k)) || !['daily', 'weekly', 'monthly', 'yearly'].includes(r.frequency) || due === null) no(400, 'Choose a date and a valid repeat schedule.'); zoneOf(r.timezone); if (!['monthly', 'yearly'].includes(r.frequency)) return { frequency: r.frequency, timezone: r.timezone };
  const anchorDay = r.anchorDay ?? new Date(wall(r.timezone, due)).getUTCDate(); return Number.isInteger(anchorDay) && anchorDay >= 1 && anchorDay <= 31 ? { frequency: r.frequency, timezone: r.timezone, anchorDay } : no(400, 'Choose a valid repeat day.');
}
const sourceOf = (l) => { if (l == null) return null; const [r] = Object.keys(l).every((k) => ['app', 'id', 'item'].includes(k)) && [...KINDS, 'files', 'fitness', 'weather', 'markets', 'chats', 'mail'].includes(l.app) ? [l] : []; return r ?? no(400, 'That source is invalid.'); };
const filesOf = (all) => Array.isArray(all) && all.length <= 5 && all.every((f) => ID.test(f?.id ?? '') && Number.isSafeInteger(f.version)) ? all.map(({ id, version }) => ({ id, version })) : no(400, 'Attach up to five Drive files.');
const acts = (state, who) => all(state, actAt(who)), open = (state, who) => acts(state, who).filter((a) => a.status === 'open').length;
function make(state, who, b) {
  const now = state.now(), title = words(b?.title, 160, 'the title') || no(400, 'Give the reminder a title.'), dueAt = dueOf(b.dueAt, now), a = { title, notes: words(b.notes ?? '', 2000, 'the notes'), dueAt, notify: b.notify === true, source: sourceOf(b.source), files: filesOf(b.files ?? []), recurrence: rule(b.recurrence, dueAt) }, op = opOf(b.operationId), mark = hexOf(JSON.stringify(a));
  const prior = acts(state, who).find((x) => x.op === op); if (prior) { if (prior.mark !== mark) no(409, 'That action was used for a different reminder.'); if (prior.status === 'deleted') no(410, 'That reminder was deleted. Create a new one.'); return { action: said(prior) }; }
  if (open(state, who) >= 500) no(409, 'Your reminder list changed or is full. Refresh and try again.'); const one = { id: hexOf(`${who} made ${op}`), ...a, status: 'open', version: 1, createdAt: now, updatedAt: now, completedAt: null, repetitions: 0, op, mark }; state.put(actAt(who, one.id), one); return { action: said(one) };
}
function change(state, who, b) {
  const id = ID.test(b?.id ?? '') ? b.id : no(400, 'That reference is invalid.'), op = `did/${who}/${opOf(b.operationId)}`, now = state.now(), was = state.get(actAt(who, id)), prior = state.get(op), mark = hexOf(JSON.stringify(b)); if (!Number.isSafeInteger(b.version) || b.version < 1) no(400, 'Refresh to check the current version.');
  // (asked again with the same one, it says how it is now, whoever changed it since)
  if (prior) { if (prior.id !== id || prior.mark !== mark) no(409, 'That save was used for a different change.'); return was ? { action: said(was) } : no(410, 'That reminder is no longer retained.'); }
  if (!was || was.status === 'deleted') no(404, 'That reminder is no longer available.'); if (was.version !== b.version) no(409, 'This reminder changed on another device. Refresh to review it.');
  const has = (k) => b[k] !== undefined, a = { ...was, ...has('title') ? { title: words(b.title, 160, 'the title') || no(400, 'Give the reminder a title.') } : {}, ...has('notes') ? { notes: words(b.notes, 2000, 'the notes') } : {}, ...has('dueAt') ? { dueAt: dueOf(b.dueAt, now) } : {}, ...has('notify') ? { notify: b.notify === true } : {}, ...has('files') ? { files: filesOf(b.files) } : {} };
  if (has('status')) a.status = ['open', 'done', 'deleted'].includes(b.status) ? b.status : no(400, 'Check the reminder state.'); a.recurrence = rule(has('recurrence') ? b.recurrence : was.recurrence, a.dueAt);
  if (a.status === 'done' && was.status === 'open' && a.recurrence) Object.assign(a, { dueAt: next(a.dueAt, a.recurrence, now), status: 'open', repetitions: was.repetitions + 1 }); if (a.status === 'open' && was.status !== 'open' && open(state, who) >= 500) no(409, 'This reminder changed while saving. Refresh to review it.');
  Object.assign(a, { version: was.version + 1, updatedAt: now, completedAt: a.status === 'done' ? was.completedAt ?? now : null }); state.put(actAt(who, id), a); state.put(op, { id, mark }); return { action: said(a) };
}
function reminders(state, who, q) {
  const status = q.get('status') ?? 'open'; if (!['open', 'done', 'all'].includes(status)) no(400, 'That reminder search is invalid.'); if (q.get('q') || q.get('view')) { state.note('Reminders can’t be searched here'); no(400, 'That reminder search is invalid.'); }
  const every = acts(state, who).filter((a) => a.status !== 'deleted').sort(newest('createdAt')), rows = status === 'all' ? every : every.filter((a) => a.status === status), n = (s) => every.filter((a) => a.status === s).length, { page, cursor } = paged(rows, 'createdAt', q.get('cursor'), PAGE, /^(\d{1,16}):([\w-]{32})$/, 'Refresh the reminder list.'), counts = { open: n('open'), done: n('done') };
  if (state.wrong('empty')) return { actions: [], counts: { open: 0, done: 0 }, cursor: null, more: false }; if (every.length && state.wrong('change')) { const a = every.at(-1); state.put(actAt(who, a.id), { ...a, version: a.version + 1, updatedAt: state.now() }); }
  return { actions: (!cursor && state.wrong('short') ? page.slice(0, -1) : page).map(said), counts, cursor, more: cursor !== null };
}
function reminder(state, who, id) { const a = state.get(actAt(who, ID.test(id ?? '') ? id : no(400, 'That reference is invalid.'))); if (!a || a.status === 'deleted' || state.wrong('empty')) no(404, 'That reminder is no longer available.'); return { action: { ...said(a), attachments: a.files.map((f) => ({ ...f, name: 'A file', kind: 'file', changed: false })) } }; }

/* ---- what Today does by itself ---- */
const RULES = { moveRide: 'Move a ride around a clash', addRide: 'Add a ride from habit', holdRide: 'Hold messages while you ride' }, SOON = { later: 'Deliver when a friend is free', arrange: 'Arrange group rides' }, RECORD = { done: 0, kept: 0, undone: 0, ignored: 0, held: 0 };
const line = (id, r) => id === 'holdRide' ? `Held ${r.held}` : `${id === 'moveRide' ? 'Moved' : 'Added'} ${r.done} · kept ${r.kept}${r.undone ? ` · undone ${r.undone}` : ''}`, rulesOf = (state, who) => state.get(`rules/${who}`) ?? {}, ruleOf = (state, who, id) => ({ level: 'do', by: 'auto', record: RECORD, ...rulesOf(state, who)[id] });
const rules = (state, who) => ({ rules: [...Object.entries(RULES).map(([id, name]) => { const { level, by, record: r } = ruleOf(state, who, id); return { rule: id, name, level, setBy: by, record: r, line: line(id, r) }; }), ...Object.entries(SOON).map(([id, name]) => ({ rule: id, name, level: 'do', setBy: 'auto', record: RECORD, line: 'Coming in a later version', soon: true }))] });
function setRule(state, who, b) {
  if (Object.hasOwn(SOON, b?.rule)) no(400, 'That rule comes in a later version.'); if (!Object.hasOwn(RULES, b?.rule) || !['do', 'suggest', 'quiet'].includes(b.level)) no(400, 'Choose Do, Suggest or Quiet.');
  const r = { ...ruleOf(state, who, b.rule), level: b.level, by: 'you' }; state.put(`rules/${who}`, { ...rulesOf(state, who), [b.rule]: r }); return { rule: b.rule, level: b.level, setBy: 'you', line: line(b.rule, r.record) };
}

/* ---- what it answers ---- */
/** So many answers for someone in a minute, and then none until the next. Reminders are counted by themselves. */
function paced(state, who, what, most = state.get('pace') ?? 240) { const at = `paced/${what}/${who}`, minute = Math.floor(state.now() / MIN), had = state.get(at), n = had?.minute === minute ? had.n + 1 : 1; state.put(at, { minute, n }); if (n > most) no(429, 'Too many tries. Try again in a minute.'); }
const ASKED = {
  'POST organise/list': (s, who, b) => list(s, who, b), 'GET organise/record': (s, who, _, q) => record(s, who, q), 'PUT organise/record': save, 'GET organise/calendars': calendars, 'POST organise/calendar-events': events, 'POST organise/calendar-refresh': refresh,
  'GET system/actions': (s, who, _, q) => reminders(s, who, q), 'GET system/action': (s, who, _, q) => reminder(s, who, q.get('id')), 'POST system/actions': make, 'PATCH system/action': change,
  'DELETE system/action': (s, who, _, q) => change(s, who, { id: q.get('id'), version: Number(q.get('version')), operationId: q.get('operation'), status: 'deleted' }), 'GET rules': rules, 'PUT rules': setRule,
};
/** @type {import('./index.mjs').Area['answers']} */
export async function answers(request, state) {
  const { pathname: path, searchParams: q } = new URL(request.url), { method } = request, says = (e) => { if (e instanceof No) return json({ error: e.message, ...e.field ? { field: e.field } : {} }, e.status); throw e; };
  // (asked by InFlite 2 itself, with the key the two share, which has been looked at already)
  if (path === '/api/account/gen2/calendars' && method === 'POST') { if (state.wrong('links')) return json({ error: 'Not found.' }, 404); const { id } = await request.json(), p = state.people().find((x) => x.id === id); return p ? json({ calendars: cals(state, p.who).map((c) => ({ id: c.id, name: c.name, url: c.url || null, timezone: c.timezone })) }) : json({ error: 'That account isn’t here any more.', field: 'account' }, 404); }
  const f = path.startsWith(API) ? ASKED[`${method} ${path.slice(API.length)}`] : undefined; if (!f) return null; const p = state.who(request), ruled = path === `${API}rules`;
  if (!p) return signedOut(); if (request.headers.get('origin') !== 'https://inflite.ai') return json({ error: 'That request did not come from InFlite.' }, 403); if (!ruled && request.headers.get('x-inflite-owner') !== p.id) return json({ error: 'Your account changed. Refresh before continuing.', field: 'session' }, 401);
  try { if (!ruled) paced(state, p.who, path.startsWith(`${API}system/`) ? 'system' : 'organise'); let b; if (method !== 'GET' && method !== 'DELETE') try { b = await request.json(); } catch { no(400, 'Bad request.'); } return json(f(state, p.who, b, q)); } catch (e) { return says(e); }
}
export const ways = { change: 'has something changed just after it has said what there is', empty: 'says there’s nothing there', short: 'leaves out a reminder it has counted', links: 'doesn’t know where a calendar is kept' };

/* ---- what somebody does there ---- */
const BARE = { calendar: { description: '', allDay: false, timezone: TZ, links: [] }, notes: { text: '', checklist: [], links: [] }, people: { email: '', phone: '', organisation: '', details: '', links: [] } };
/** Everything one of them can do there, each as 1.0 would leave it. A thing is named by a word, which is also what its id comes from. */
export function hands(state, who) {
  const id = (word) => hexOf(`${who} ${word}`), now = () => state.now(), get = (kind, word) => state.get(recAt(who, kind, id(word))), put = (r) => { state.put(recAt(who, r.kind, r.id), r); return r; }, action = (word) => state.get(actAt(who, id(word)));
  return {
    id, get, action, all: (kind) => all(state, recAt(who, kind)).filter(here), acts: () => acts(state, who).filter((a) => a.status !== 'deleted').map(said), calendars: () => cals(state, who),
    make: (kind, word, title, value = {}, o = {}) => put({ id: id(word), kind, title, ...BARE[kind], ...value, version: 1, deleted: false, createdAt: now(), updatedAt: now(), ...o }),
    edit: (kind, word, value) => { const r = get(kind, word); return put({ ...r, ...value, version: r.version + 1, updatedAt: now() }); }, remove: (kind, word) => { const { id, kind: k, version, createdAt } = get(kind, word); put({ id, kind: k, title: '', links: [], version: version + 1, deleted: true, createdAt, updatedAt: now() }); },
    remind: (word, title, o = {}) => { const a = { id: id(word), title, notes: '', dueAt: null, notify: false, status: 'open', source: null, files: [], version: 1, createdAt: now(), updatedAt: now(), completedAt: null, recurrence: null, repetitions: 0, op: `op-${id(word)}`, mark: '', ...o }; state.put(actAt(who, a.id), a); return said(a); },
    change: (word, o) => change(state, who, { id: id(word), version: action(word).version, operationId: `by-hand-${hexOf(`${word} ${action(word).version} ${JSON.stringify(o)}`)}`, ...o }).action,
    calendar: (word, name, events, o = {}) => { const c = { id: id(word), name, url: '', timezone: TZ, version: 1, modified: now(), synced: now(), events, ...o }; state.put(calAt(who, c.id), c); return c; }, rule: (rule, level) => setRule(state, who, { rule, level }),
  };
}

/* ---- the invented diary ---- */
// (these two are real, public, and the same for everyone, so that staging has something to read at an address. The other's address is nobody's)
const HOLIDAYS = 'https://www.gov.uk/bank-holidays/', NOWHERE = 'https://calendar.google.com/calendar/ical/nobody/private-0123456789abcdef/basic.ics';
const FIRST = ['Rowan', 'Isla', 'Mina', 'Owen', 'Priya', 'Lena', 'Sam', 'Noor', 'Ellis', 'Ivy'], LAST = ['Ash', 'Marsh', 'Vale', 'Thorne'], EVENTS = ['Choir', 'Lunch with Isla', 'Dentist', 'Design review', 'Swimming', 'Parents’ evening', 'Haircut', 'Book club', 'Call with Owen', 'Gas safety check'], NOTES = ['Recipe: lemon tart', 'Books to read', 'Packing', 'Garden plan', 'Meter readings', 'Gift ideas', 'Paint colours', 'Bike service'], TODO = ['Water the plants', 'Call the bank', 'Return the drill', 'Post the parcel', 'Book the train', 'Order oats', 'Read the meter', 'Reply to Noor'];
const LONG = 'The whole family’s long weekend by the sea, with everybody bringing something to eat, the good blankets, both of the tents, and a list of who is sleeping where, room by room'.slice(0, 159) + '…';
/** The Sunday the clocks next change in the UK: the last of March or of October. */
function clocksChange(today) { for (let y = Number(today.slice(0, 4)); ; y++) for (const m of ['03', '10']) { const last = `${y}-${m}-31`, d = plus(last, -new Date(start(last)).getUTCDay()); if (d > today) return d; } }
/** @type {import('./index.mjs').Area['seed']} */
export function seed(state) {
  const now = state.now(), today = dayOf(wall(TZ, now)), day = (n) => plus(today, n), at = (n, h, m = 0, zone = TZ) => moment(zone, start(day(n)) + (h * 60 + m) * MIN), ago = (days) => ({ createdAt: now - days * DAY - 36e5, updatedAt: now - days * DAY }), timed = (from, mins, o = {}) => ({ start: from, end: from + mins * MIN, ...o }), whole = (from, to, o = {}) => ({ allDay: true, startDate: from, endDate: to, ...o });
  const m = hands(state, 'maya'), link = (app, word) => ({ app, id: m.id(word) }), check = (word, text, done = false) => ({ id: m.id(word), text, done }), year = Number(today.slice(0, 4)), change = clocksChange(today);

  // Maya's: 40 people. (Two are the same person; one is linked to all that one may be; one was filled in by InFlite 2, which puts what there's no place for on lines at the end)
  m.make('people', 'rowan', 'Rowan Ash', { email: 'rowan@home.example', phone: '+44 20 7946 0101', organisation: 'Mill Lane Surgery', details: 'Prefers a call after four.' }, ago(300)); m.make('people', 'rowan-2', 'Rowan Ash', { email: 'rowan@home.example', details: 'Met at the allotments.' }, ago(20));
  m.make('people', 'extra', 'Ivy Thorne', { email: 'ivy@home.example', phone: '+44 20 7946 0102', details: 'Vegetarian.\n\nEmail: ivy@work.example\nPhone: +44 117 496 0456\nBirthday: 2 April\nAddress: 4 Mill Lane, Lewes' }, ago(90)); m.make('people', 'surgery', 'Mill Lane Surgery', { phone: '+44 117 496 0457', organisation: 'Mill Lane Surgery' }, ago(90)); m.make('people', 'zoe', 'Zoë Ødegård 李', {}, ago(3));
  for (let i = 0; i < 34; i++) m.make('people', `p${i}`, `${FIRST[i % 10]} ${LAST[(i / 10 | 0)]}${i % 3 ? '' : '-Reed'}`, { email: i % 4 ? `person${i}@home.example` : '', phone: i % 3 ? '' : `+44 20 7946 0${200 + i}`, details: i % 5 ? '' : 'From the choir.' }, ago(30 + (i / 5 | 0)));

  // 260 events: what's been and what's to come, one a year long, two over the clocks changing, one in another place's day
  m.make('calendar', 'plan-day', 'Design review with Ivy', timed(at(2, 10), 45, { description: 'Bring the second round.\n\nWhere: 50 Frith Street', links: [link('people', 'extra')] }), ago(5)); m.make('calendar', 'long', LONG, whole(day(40), day(43)), ago(9)); m.make('calendar', 'visit', 'Family visiting', whole(day(3), day(6)), ago(8)); m.make('calendar', 'year', 'Tom’s year away', whole(day(-100), day(266)), ago(100));
  m.make('calendar', 'night', 'Night shift', timed(moment(TZ, start(plus(change, -1)) + 22 * 60 * MIN), 600), ago(12)); m.make('calendar', 'over', 'Camping while the clocks change', whole(plus(change, -2), plus(change, 2)), ago(12)); m.make('calendar', 'away', 'Call with the Wellington office', timed(at(6, 9, 0, 'Pacific/Auckland'), 30, { timezone: 'Pacific/Auckland' }), ago(2)); m.make('calendar', 'midnight', 'Fireworks', timed(at(9, 23, 30), 60), ago(2)); m.make('calendar', 'sail', 'Sailing the coast', timed(at(60, 8), 31 * 1440), ago(1)); m.make('calendar', 'minute', 'Doors open', timed(at(1, 19), 1), ago(1));
  for (let i = 0; i < 250; i++) m.make('calendar', `e${i}`, EVENTS[i % 10], i % 25 ? timed(at(i * 2 - 380, 8 + i % 12, i % 2 * 30), 30 + i % 4 * 30) : whole(day(i * 2 - 380), day(i * 2 - 379)), ago(400 - i));

  // 180 notes: 30 KB of words, a list as long as a list may be, one with nothing in it, and one linked to every kind of thing there is
  const PAGES = 'The kitchen faces north, so the light comes from the yard. Measure twice, and write it down where Tom can see it.\n'; m.make('notes', 'long-note', 'Everything about the kitchen', { text: PAGES.repeat(272).slice(0, 30_720) }, ago(11)); m.make('notes', 'two-hundred', 'The whole move, room by room', { checklist: Array.from({ length: 200 }, (_, i) => check(`c${i}`, `Box ${i + 1}: ${['books', 'pans', 'coats', 'tools'][i % 4]}`, i % 3 === 0)) }, ago(7)); m.make('notes', 'bare', 'Nothing in this yet', {}, ago(1));
  m.make('notes', 'linked', 'Ivy’s visit', { text: 'She arrives at four.', links: [link('calendar', 'visit'), link('notes', 'bare'), link('people', 'extra'), { app: 'files', id: idOf('maya', 'lease') }, { app: 'fitness', id: 'r-the-long-loop' }, { app: 'weather' }, { app: 'markets', id: 'oats' }, { app: 'chats', id: 'tom' }, { app: 'mail', id: 'letter-from-ivy' }] }, ago(4)); m.make('notes', 'odd', '<b>Café</b> & “crème” 🍰', { text: '1 < 2 & 3 > 2\n\n\t- a dash\n  two spaces, and a line that ends in one \n', checklist: [check('odd-1', 'Crème fraîche & chives', true)] }, ago(2)); m.make('notes', 'private', 'Where the spare key is', { text: 'Under the third pot from the left.' }, ago(6));
  for (let i = 0; i < 174; i++) m.make('notes', `n${i}`, `${NOTES[i % 8]}${i < 8 ? '' : ` ${(i / 8 | 0) + 1}`}`, i % 3 ? { text: `${NOTES[i % 8]}: the ${i + 1}th of them.\nKeep this one.` } : { checklist: ['Oats', 'Coffee', 'Lemons'].map((t, k) => check(`n${i}-${k}`, t, k === 0)) }, ago(20 + (i / 5 | 0)));
  m.make('people', 'twelve', 'Owen Vale-Reed', { email: 'owen@home.example', links: [link('notes', 'linked'), link('calendar', 'plan-day'), link('people', 'rowan'), ...Array.from({ length: 9 }, (_, i) => link(i % 2 ? 'notes' : 'calendar', `${i % 2 ? 'n' : 'e'}${i}`))] }, ago(3));

  // 520 reminders, most of them done; and one that's been begun this moment, with nothing in it yet
  const repeats = (frequency, anchorDay) => ({ frequency, timezone: TZ, ...anchorDay ? { anchorDay } : {} }), month = Date.UTC(year, new Date(start(today)).getUTCMonth() + 1, 0), last = dayOf(month) > today ? dayOf(month) : dayOf(Date.UTC(year, new Date(start(today)).getUTCMonth() + 2, 0));
  m.remind('rent', 'Pay the rent', { dueAt: moment(TZ, start(last) + 9 * 60 * MIN), notify: true, recurrence: repeats('monthly', 31), repetitions: 14, version: 15, ...ago(420) }); m.remind('yesterday', 'Renew the passport', { dueAt: at(-1, 18), notify: true, ...ago(8) }); m.remind('someday', 'Find the spare keys', ago(40)); m.remind('a-day', 'Buy a birthday card', { dueAt: at(5, 9) + 1000, ...ago(3) }); m.remind('bins', 'Put the bins out', { dueAt: at(3, 19), notify: true, recurrence: repeats('weekly'), repetitions: 30, version: 31, ...ago(220) });
  m.remind('tablets', 'Take the tablets', { dueAt: at(1, 8), notify: true, recurrence: repeats('daily'), ...ago(2) }); m.remind('tax', 'Car tax', { dueAt: at(90, 9), recurrence: repeats('yearly', new Date(start(day(90))).getUTCDate()), ...ago(200) }); m.remind('from-note', 'Send Ivy the measurements', { dueAt: at(1, 9), notify: true, notes: 'All four walls.', source: link('notes', 'long-note'), files: [{ id: idOf('maya', 'lease'), version: 2 }], ...ago(1) }); m.remind('from-chat', 'Ask Tom about Saturday', { dueAt: at(2, 12), source: { app: 'chats', id: 'tom' }, ...ago(1) }); m.remind('wordy', 'Read this before the meeting', { notes: 'Every line of this matters. '.repeat(71).trim(), ...ago(6) }); m.remind('stopped', 'Feed next door’s cat', { status: 'done', completedAt: now - 9 * DAY, dueAt: at(-9, 8), recurrence: repeats('daily'), version: 6, ...ago(9) }); m.remind('begun', 'New reminder');
  for (let i = 0; i < 508; i++) { const live = i % 5 === 0, due = live ? at(i / 5 + 1, 7 + i % 12) : at(-(i % 300) - 2, 9); m.remind(`t${i}`, TODO[i % 8], { dueAt: i % 7 ? due : null, notify: live && i % 2 === 0 && !!(i % 7), ...live ? {} : { status: 'done', completedAt: due, version: 2 }, ...ago(10 + (i / 4 | 0)) }); }

  // five calendars. Two are really at their addresses, and one isn't; one from a file has that one's name; the other has all that was six years ago
  const few = (nation, all) => [year, year + 1].flatMap((y) => all.map(([d, title]) => ({ uid: `${nation}-${y}-${d}`, title, day: `${y}-${d}` }))), week = (uid, title, from, at, weeks, mins = 90) => ({ uid, title, day: from, at, mins, weeks });
  m.calendar('england', 'Bank holidays', few('england', [['01-01', 'New Year’s Day'], ['12-25', 'Christmas Day'], ['12-26', 'Boxing Day']]), { url: `${HOLIDAYS}england-and-wales.ics`, ...{ modified: now - 90 * DAY } }); m.calendar('scotland', 'Bank holidays in Scotland', few('scotland', [['01-01', 'New Year’s Day'], ['01-02', '2nd January'], ['11-30', 'St Andrew’s Day'], ['12-25', 'Christmas Day']]), { url: `${HOLIDAYS}scotland.ics` });
  m.calendar('club', 'Club fixtures', [week('away', 'Netball', day(-60), 1140, 30), { uid: 'final', title: 'The final', day: day(80), at: 840, mins: 120, description: 'Kit bags by two.' }], { url: NOWHERE });
  m.calendar('club-file', 'Club fixtures', [week('spring', 'Spring league', day(-120), 1110, 12), { uid: 'dinner', title: 'Club dinner', day: day(30), at: 1170, mins: 180 }], { modified: now - 130 * DAY, synced: now - 130 * DAY }); m.calendar('old-job', 'The old job', [week('standup', 'Monday meeting', day(-6 * 365), 570, 40, 30), { uid: 'leaving', title: 'Leaving lunch', day: day(-6 * 365 + 290), at: 750, mins: 90 }, { uid: 'pension', title: 'Pension starts', day: day(3 * 365), days: 1 }], { modified: now - 900 * DAY, synced: now - 900 * DAY });
  state.put('rules/maya', { moveRide: { level: 'suggest', by: 'auto', record: { ...RECORD, done: 3, kept: 2, undone: 1 } }, addRide: { level: 'suggest', by: 'you', record: { ...RECORD, ignored: 1 } }, holdRide: { level: 'suggest', by: 'auto', record: { ...RECORD, held: 14 } } });

  // Tom's: an ordinary one, and quick to move. Ada's: some of each, for someone who has disconnected one of them and paused another
  const t = hands(state, 'tom'); t.make('people', 'maya', 'Maya Lind', { email: 'maya@home.example' }, ago(60)); t.make('people', 'cycles', 'Harbour Cycles', { phone: '+44 20 7946 0123', organisation: 'Harbour Cycles' }, ago(50));
  t.make('notes', 'alps', 'Alps trip', { text: 'Three passes, four days.\nCheck the hut bookings before March.', checklist: [{ id: t.id('train'), text: 'Book the train', done: true }, { id: t.id('pads'), text: 'New brake pads', done: false }], links: [{ app: 'people', id: t.id('cycles') }, { app: 'fitness' }] }, ago(6)); t.make('notes', 'shopping', 'Shopping', { checklist: ['Oats', 'Coffee', 'Lemons'].map((text, i) => ({ id: t.id(`s${i}`), text, done: i === 0 })) }, ago(1));
  t.make('calendar', 'standup', 'Team stand-up', timed(at(1, 10), 15), ago(4)); t.make('calendar', 'ride', 'Ride with Maya', timed(at(5, 9), 150, { description: 'Nine at the bridge.', links: [{ app: 'people', id: t.id('maya') }] }), ago(4)); t.make('calendar', 'paid', 'Pay day', whole(day(8), day(9)), ago(4));
  t.remind('puncture', 'Buy inner tubes', { dueAt: at(1, 17), notify: true, ...ago(2) }); t.remind('wash', 'Wash the bike', { dueAt: at(4, 10), notify: true, recurrence: repeats('weekly'), ...ago(30) }); t.remind('map', 'Print the map', { status: 'done', completedAt: now - DAY, version: 2, ...ago(3) });
  const a = hands(state, 'ada'); for (const [i, name] of ['Mina Vale', 'Sam Marsh', 'Noor Thorne'].entries()) a.make('people', `a${i}`, name, { email: `ada.friend${i}@home.example` }, ago(20 + i)); for (const [i, title] of ['Walks by the sea', 'Recipe: soda bread', 'Books lent out', 'The boiler'].entries()) a.make('notes', `b${i}`, title, { text: `${title}.\n` }, ago(10 + i)); a.make('calendar', 'tide', 'Low tide walk', timed(at(3, 7), 90), ago(2)); a.make('calendar', 'market', 'Market day', whole(day(2), day(3)), ago(2)); a.remind('boiler', 'Boiler service', { dueAt: at(12, 9), notify: true, ...ago(5) });
  return 'forty people, 260 events, 180 notes, 520 reminders and five calendars for Maya; a small one for Tom; and one for Ada to disconnect Notes from, and pause People';
}
/** A phone that was asleep: five things changed, three added and two removed. */
export function later(state) {
  const m = hands(state, 'maya'), now = state.now(), soon = (days, h) => moment(TZ, start(dayOf(wall(TZ, now) + days * DAY)) + h * 60 * MIN); m.edit('notes', 'odd', { text: 'Now with raspberries.\n' }); m.edit('people', 'rowan', { phone: '+44 20 7946 0199' }); m.edit('calendar', 'plan-day', { start: soon(4, 15), end: soon(4, 16) }); m.change('someday', { status: 'done' }); m.change('bins', { status: 'done' });
  m.make('notes', 'late-note', 'Written on the train', { text: 'The phone had no signal until York.' }); m.make('calendar', 'late-event', 'Coffee with Noor', { start: soon(7, 11), end: soon(7, 12) }); m.remind('late-reminder', 'Charge the lights', { dueAt: soon(2, 20), notify: true }); m.remove('calendar', 'midnight'); m.remove('notes', 'n3'); return 'Maya changes a note, a phone number, an event and two reminders, adds a note, an event and a reminder, and removes an event and a note';
}
export function holds(state) {
  const being = (a) => a.version === 1 && a.title === 'New reminder' && !a.notes && a.dueAt === null && state.now() - a.createdAt <= DAY;
  return Object.fromEntries(MINE.flatMap((who) => {
    const h = hands(state, who), of = `${who[0].toUpperCase()}${who.slice(1)}’s`, rows = h.acts(), begun = rows.filter(being).length, files = h.calendars().filter((c) => !c.url).length, n = h.calendars().length;
    return [[`${of} people`, h.all('people').length], [`${of} events`, h.all('calendar').length], [`${of} notes`, h.all('notes').length], [`${of} reminders`, rows.length - begun], ...begun ? [[`${of} reminder that’s only begun`, begun]] : [], [`${of} reminders still to ring`, rows.filter((a) => a.status === 'open' && a.notify).length], ...n ? [[`${of} calendars`, `${n - files} by link, ${files} from a file`]] : [], ...who === 'maya' ? [[`${of} rides are moved`, { do: 'by itself', suggest: 'if she says so', quiet: 'never' }[ruleOf(state, who, 'moveRide').level]]] : []];
  }));
}

/* ---- the same, in the real 1.0 ---- */
/** One of them's whole diary as rows of 1.0's own tables, for tools/gen1.mjs and the tests that have the real one beside them: `user` is whose it's to be. By its routes it would take five minutes, and nothing could be older than today. */
export function rowsOf(state, who, user) {
  const q = (v) => v === null || v === undefined ? 'NULL' : typeof v === 'number' ? String(v) : `'${String(v).replaceAll('\'', '\'\'')}'`, into = (table, row) => `INSERT OR REPLACE INTO ${table} (${Object.keys(row).join(', ')}) VALUES (${Object.values(row).map(q).join(', ')});`, h = hands(state, who);
  return [
    ...KINDS.flatMap((kind) => h.all(kind)).map(({ id, kind, title, version, deleted: _, createdAt, updatedAt, ...payload }) => into('ifl_records', { user_id: user, kind, id, title, payload: JSON.stringify(payload), version, created: createdAt, modified: updatedAt })),
    ...acts(state, who).flatMap((a) => [into('ifl_actions', { user_id: user, id: a.id, title: a.title, notes: a.notes, due_at: a.dueAt, notify: a.notify ? 1 : 0, status: a.status, source: a.source && JSON.stringify(a.source), files: JSON.stringify(a.files), version: a.version, created: a.createdAt, modified: a.updatedAt, completed: a.completedAt, operation_id: a.op, signature: a.mark }), ...a.recurrence ? [into('ifl_action_repeats', { user_id: user, action_id: a.id, rule: JSON.stringify(a.recurrence), completed: a.repetitions })] : []]),
    ...h.calendars().map((c) => into('ifl_calendars', { user_id: user, id: c.id, name: c.name, url: c.url, contents: icsOf(c), version: c.version, modified: c.modified, synced: c.synced, timezone: c.timezone })),
    ...Object.entries(rulesOf(state, who)).map(([rule, r]) => into('td_rules', { user_id: user, rule, level: r.level, set_by: r.by, ...r.record, level_at: state.now() })),
  ];
}
