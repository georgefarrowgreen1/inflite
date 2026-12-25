import test from 'node:test'; import assert from 'node:assert/strict';
import type { Change, Found, Item, ItemOf } from '@inflite/contract';
import google from '../google.ts'; import drive from '../google-drive.ts';
import { expand } from '../lib/repeat.ts';
import { wallAt } from '../lib/time.ts';
import { fake, held, item, later, refuses, signedOut, sync, type Asked } from './fake.ts';

type E = Record<string, any>; const stampOf = (t: number) => new Date(t).toISOString().replace(/[-:]|\.\d+/g, '');
/** Calendar and People as Google answers them: sync tokens that run out, repeats whose single times are events of their own. */
function world() {
  const cals: E[] = [{ id: 'ada@home.example', summary: 'Ada', primary: true, accessRole: 'owner', timeZone: 'Europe/London', defaultReminders: [{ method: 'popup', minutes: 10 }, { method: 'email', minutes: 60 }] }, { id: 'fam#1@group.example', summary: 'Family', selected: true, accessRole: 'reader' }, { id: 'hidden', accessRole: 'owner' }];
  const events = new Map<string, E>(), folk = new Map<string, E>(); let n = 0, old = 0, race = 0; const key = (cal: string, id: string) => `${cal === 'ada@home.example' ? 'primary' : cal}|${id}`, bump = () => new Date(1.79e12 + ++n * 1000).toISOString();
  const set = (cal: string, e: E) => { const k = key(cal, e.id), had = events.get(k), v: E = { status: 'confirmed', iCalUID: `${e.recurringEventId ?? e.id}@google.example`, organizer: { self: true }, reminders: { useDefault: true }, ...had, ...e, updated: bump(), n }; for (const x of ['start', 'end']) if (v[x]) v[x] = Object.fromEntries(Object.entries(v[x]).filter(([, y]) => y !== null)); events.set(k, v); return v; };
  const no = (status: number, message = 'no') => Response.json({ error: { code: status, message } }, { status });
  const answer = (a: Asked) => {
    const u = new URL(a.url), q = u.searchParams, page = <T>(all: T[], name: string, token: object) => { const at = Number(q.get('pageToken') ?? 0), size = 3; return { [name]: all.slice(at, at + size), ...(all.length > at + size ? { nextPageToken: String(at + size) } : token) }; };
    if (u.hostname === 'people.googleapis.com') {
      if (u.pathname.endsWith('/connections')) { const since = q.get('syncToken'); if (since && Number(since) < old) return no(400, 'EXPIRED_SYNC_TOKEN'); const all = [...folk.values()].filter((p) => since ? p.n > Number(since) : !p.metadata.deleted); return page(all, 'connections', q.get('requestSyncToken') ? { nextSyncToken: String(n) } : {}); }
      const ref = /\/v1\/(people\/[^:?]+)/.exec(u.pathname)?.[1], had = folk.get(ref ?? ''), b = a.body ? a.json() : {};
      const save = (r: string, v: E) => { const p: E = { ...folk.get(r), ...v, resourceName: r, etag: `e${n + 1}`, metadata: { sources: [{ type: 'CONTACT', updateTime: bump() }] }, n }; if (v.names) p.names = v.names.map((x: E) => ({ ...x, displayName: x.displayName ?? [x.givenName, x.familyName].filter(Boolean).join(' ') })); folk.set(r, p); return p; };
      if (u.pathname.endsWith(':createContact')) return save(`people/c${n}`, b); if (!had || had.metadata.deleted) return no(404); if (a.method === 'GET') return had; if (a.method === 'DELETE') { had.metadata = { deleted: true }; had.n = ++n; return {}; }
      if (race-- > 0) save(ref!, {}); assert.ok(q.get('updatePersonFields')!.split(',').every((f) => f in b)); return b.etag === folk.get(ref!)!.etag ? save(ref!, Object.fromEntries(q.get('updatePersonFields')!.split(',').map((f) => [f, b[f]]))) : no(400, 'stale');
    }
    if (u.pathname.endsWith('/calendarList')) return { items: cals };
    const [, cal, id] = /\/calendars\/([^/]+)\/events(?:\/([^/]+))?$/.exec(u.pathname)!.map((x) => x && decodeURIComponent(x)), c = cal === 'primary' ? 'ada@home.example' : cal!;
    if (id) {
      let e = events.get(key(c, id)); const m = /^(.*)_(\d{8}(?:T\d{6}Z)?)$/.exec(id), master = m && events.get(key(c, m[1]!));
      if (!e && master) { const d = m[2]!, t = Date.parse(`${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}T${d.length > 8 ? `${d.slice(9, 11)}:${d.slice(11, 13)}:${d.slice(13, 15)}` : '00:00:00'}Z`), first = Date.parse(master.start.dateTime ?? master.start.date); const wall = (x: number) => wallAt('Europe/London', x); if (!expand(master.recurrence[0].slice(6), wall(first), 'Europe/London', wall(t), wall(t) + 1).length) return no(404); e = { id, recurringEventId: master.id, summary: master.summary, originalStartTime: { dateTime: new Date(t).toISOString() }, start: { dateTime: new Date(t).toISOString() }, end: { dateTime: new Date(t + 36e5).toISOString() } }; }
      if (!e) return no(404); if (a.method === 'GET') return e; if (a.method === 'DELETE') { if (e.status === 'cancelled') return no(410); set(c, { ...e, status: 'cancelled' }); if (e.recurringEventId) set(c, { id: e.recurringEventId }); return new Response(null, { status: 204 }); }
      const v = set(c, { ...e, ...a.json() }); if (e.recurringEventId) set(c, { id: e.recurringEventId }); if (v.recurrence === null) delete v.recurrence; return v;
    }
    if (a.method === 'POST') { const b = a.json(); assert.match(b.id, /^[a-v0-9]{5,1024}$/); return events.has(key(c, b.id)) ? no(409, 'duplicate') : set(c, b); }
    const mine = [...events].filter(([k]) => k.startsWith(`${key(c, '')}`)).map(([, e]) => e), uid = q.get('iCalUID'); if (uid) return page(mine.filter((e) => e.iCalUID === uid), 'items', {});
    const since = q.get('syncToken'); if (since && Number(since) < old) return no(410, 'gone'); if (since) assert.equal(q.get('timeMin'), null, 'a sync token goes alone'); return page(since ? mine.filter((e) => e.n > Number(since)) : mine.filter((e) => e.status !== 'cancelled'), 'items', { nextSyncToken: String(n) });
  };
  return { cals, events, folk, set, answer, forget: () => { old = ++n; }, races: (k: number) => { race = k; }, person: (r: string, v: E) => { folk.set(r, { etag: `e${++n}`, metadata: { sources: [{ type: 'CONTACT', updateTime: bump() }] }, ...v, resourceName: r, n }); } };
}
const ME = 'ada@home.example', on = (t: string, zone = 'Europe/London') => ({ dateTime: t, timeZone: zone }), change = (f: Found, o: object, data: object = {}): Change => { const before = held(f); return { did: 'changed', before, item: { ...before, ...o, data: { ...before.data, ...data } } as Item }; };
const push = (api: ReturnType<typeof fake>, c: Change) => google.push!({ api, change: c }) as Promise<{ ref: string; updated?: string }>, ev = (f: Found | undefined) => f as Extract<Found, { type: 'event' }>;
function filled() {
  const g = world(); g.set(ME, { id: 'a1', summary: 'Dinner', description: 'Bring<br>wine', location: 'Bath', start: on('2026-12-24T19:00:00Z'), end: on('2026-12-24T21:00:00Z') }); g.set(ME, { id: 'day', summary: 'Holiday', start: { date: '2026-12-25' }, end: { date: '2026-12-28' }, reminders: { useDefault: false } });
  g.set(ME, { id: 'club', summary: 'Club', start: on('2026-10-05T08:00:00Z'), end: on('2026-10-05T09:00:00Z'), recurrence: ['RRULE:FREQ=WEEKLY', 'EXDATE;TZID=Europe/London:20261012T090000'] }); g.set(ME, { id: 'club_20261102T090000Z', recurringEventId: 'club', originalStartTime: on('2026-11-02T09:00:00Z'), start: on('2026-11-03T09:00:00Z'), end: on('2026-11-03T10:00:00Z'), summary: 'Club, moved', iCalUID: 'club@google.example' });
  g.set(ME, { id: 'odd', summary: 'Second Tuesday', start: on('2026-12-08T19:00:00Z'), end: on('2026-12-08T20:00:00Z'), recurrence: ['RRULE:FREQ=MONTHLY;BYDAY=2TU'] }); g.set(ME, { id: 'no', summary: 'Declined', start: on('2026-12-24T19:00:00Z'), end: on('2026-12-24T21:00:00Z'), attendees: [{ self: true, responseStatus: 'declined' }] }); g.set('fam#1@group.example', { id: 'f1', summary: 'Panto', start: on('2026-12-27T14:00:00Z'), end: on('2026-12-27T16:00:00Z') });
  g.person('people/c1', { names: [{ displayName: 'Maya Lee' }], emailAddresses: [{ value: 'Maya@home.example', type: 'home' }, { value: 'maya@work.example', type: 'work' }], birthdays: [{ date: { month: 4, day: 2 } }] }); return g;
}
test('Google: calendars and contacts, then only what changed', async () => {
  const g = filled(), api = fake({ web: g.answer }); assert.equal(await google.who!({ api }), ME); const a = await sync(google, api); assert.equal(a.pages, 3);
  const dinner = ev(a.items.get('primary/a1')); assert.deepEqual([dinner.starts, dinner.data.notes, dinner.data.alerts, dinner.from, dinner.readonly], ['2026-12-24T19:00:00.000Z', 'Bring\nwine', [10], 'Ada', undefined]); assert.deepEqual([ev(a.items.get('primary/day')).allDayUntil, ev(a.items.get('primary/day')).data.alerts], ['2026-12-27', []]);
  const club = ev(a.items.get('primary/club')); assert.deepEqual([club.data.repeat, club.data.except], [{ every: 'week', interval: 1 }, ['2026-10-12T08:00:00.000Z', '2026-11-02T09:00:00.000Z']]); assert.equal(a.items.get('primary/club_20261102T090000Z')!.title, 'Club, moved'); assert.ok(a.items.has('primary/odd_20270112T190000Z')); assert.equal(a.titles.includes('Declined'), false);
  assert.equal(a.items.get('fam%231%40group.example/f1')!.readonly, true); assert.deepEqual((a.items.get('people/c1')!.data as ItemOf<'person'>['data']).birthday, '--04-02');
  const same = await sync(google, api, a); assert.deepEqual([same.fresh.length, same.gone.length], [0, 0]);
  g.set(ME, { id: 'a1', status: 'cancelled' }); g.set(ME, { id: 'club_20261102T090000Z', status: 'cancelled' }); g.set(ME, { id: 'odd', recurrence: ['RRULE:FREQ=MONTHLY;BYDAY=2TU;COUNT=2'] }); g.person('people/c2', { names: [{ displayName: 'Tom' }] }); g.folk.get('people/c1')!.metadata = { deleted: true }; g.folk.get('people/c1')!.n = 1e6;
  const b = await sync(google, api, same); assert.ok(!b.items.has('primary/a1') && !b.items.has('primary/club_20261102T090000Z') && !b.items.has('people/c1') && b.items.has('people/c2')); assert.ok(ev(b.items.get('primary/club')).data.except!.includes('2026-11-02T09:00:00.000Z')); assert.deepEqual([...b.items.keys()].filter((k) => k.includes('/odd')), ['primary/odd_20261208T190000Z', 'primary/odd_20270112T190000Z']);
});
test('Google: a token that has run out, or a calendar hidden, means reading it all again', async () => {
  const g = filled(), api = fake({ web: g.answer }), a = await sync(google, api); g.events.delete(`primary|a1`); g.forget(); const b = await sync(google, api, a); assert.deepEqual(b.gone, ['primary/a1']); assert.ok(b.items.has('people/c1')); g.cals[1]!.selected = false; assert.deepEqual((await sync(google, api, b)).gone, ['fam%231%40group.example/f1']);
});
test('Google: what was too far off to show comes once it’s near, and a repeat InFlite can’t keep never runs out', async () => {
  const g = filled(), when = { now: '2026-12-21T09:00:00Z' }, api = fake({ web: g.answer }); g.set(ME, { id: 'wed', summary: 'Wedding', start: on('2028-05-20T12:00:00Z'), end: on('2028-05-20T20:00:00Z') }); let a = await sync(google, api); assert.ok(!a.items.has('primary/wed'), 'further off than a calendar is read');
  for (when.now of ['2027-01-15T09:00:00Z', '2027-06-20T09:00:00Z', '2028-02-01T09:00:00Z']) a = await sync(google, fake({ web: g.answer, now: when.now }), a);
  assert.ok(a.items.has('primary/wed')); assert.ok(a.items.has('primary/odd_20280314T190000Z')); assert.ok(a.items.has('primary/a1') && a.items.has('primary/odd_20261208T190000Z'), 'and what’s past stays');
  const asked = fake({ web: g.answer, now: '2028-02-02T09:00:00Z' }); await sync(google, asked, a); assert.ok(asked.asked.every((x) => !/timeMin/.test(x.url)), 'and the next day only what’s new is asked for');
});
test('Google: a calendar that’s listed but isn’t there doesn’t stop the rest', async () => {
  const g = filled(); g.cals.push({ id: 'weeks#v.example', summary: 'Week numbers', selected: true, accessRole: 'reader' }); let missing = true; const web = (x: Asked) => missing && x.url.includes('weeks%23v') ? 404 : g.answer(x), a = await sync(google, fake({ web })); assert.ok(a.items.has('primary/a1') && a.items.has('people/c1'));
  g.set(ME, { id: 'a1', summary: 'Supper' }); const api = fake({ web }), b = await sync(google, api, a); assert.equal(b.items.get('primary/a1')!.title, 'Supper'); assert.ok(api.asked.every((x) => !/timeMin/.test(x.url)), 'nor is everything read again each time'); assert.deepEqual(b.gone, []);
  missing = false; g.set('weeks#v.example', { id: 'w1', summary: 'Week 5', start: { date: '2027-02-01' }, end: { date: '2027-02-02' } }); assert.ok((await sync(google, fake({ web }), b)).items.has('weeks%23v.example/w1'), 'and it’s looked for again');
  missing = true; const gone = await sync(google, fake({ web }), await sync(google, fake({ web: g.answer }))); assert.deepEqual([gone.gone, gone.items.has('primary/a1')], [['weeks%23v.example/w1'], true]);
});
test('Google: a repeat they’ve said no to, but for one time they’re going to', async () => {
  const g = filled(), me = (responseStatus: string) => [{ self: true, responseStatus }], one = (id: string, day: string, says: string) => g.set(ME, { id: `talk_${day.replaceAll('-', '')}T100000Z`, recurringEventId: 'talk', iCalUID: 'talk@google.example', summary: 'Talk', originalStartTime: on(`${day}T10:00:00Z`), start: on(`${day}T10:00:00Z`), end: on(`${day}T11:00:00Z`), attendees: me(says) });
  g.set(ME, { id: 'talk', summary: 'Talk', start: on('2026-12-02T10:00:00Z'), end: on('2026-12-02T11:00:00Z'), recurrence: ['RRULE:FREQ=WEEKLY'], attendees: me('declined') }); one('talk', '2026-12-23', 'accepted'); one('talk', '2026-12-30', 'declined');
  const talks = (x: { items: Map<string, Found> }) => [...x.items.keys()].filter((k) => k.includes('talk')), a = await sync(google, fake({ web: g.answer })); assert.deepEqual(talks(a), ['primary/talk_20261223T100000Z']);
  one('talk', '2026-12-30', 'accepted'); const b = await sync(google, fake({ web: g.answer }), a); assert.deepEqual(talks(b).sort(), ['primary/talk_20261223T100000Z', 'primary/talk_20261230T100000Z']); one('talk', '2026-12-23', 'declined'); assert.deepEqual(talks(await sync(google, fake({ web: g.answer }), b)), ['primary/talk_20261230T100000Z']);
});
test('Google: made once, changed only where it changed, and what comes back is the same', async () => {
  const g = filled(), api = fake({ web: g.answer }), i = item('event', { title: 'Picnic', starts: '2027-06-30T11:00:00.000Z', ends: '2027-06-30T13:00:00.000Z', data: { repeat: { every: 'month', interval: 1, day: 31 }, location: 'Park' } }), a = await push(api, { did: 'made', item: i }), b = await push(api, { did: 'made', item: i }); assert.equal(a.ref, b.ref); assert.equal([...g.events.values()].filter((e) => e.summary === 'Picnic').length, 1);
  const all = await sync(google, api), f = all.items.get(a.ref)!; assert.equal(f.updated, b.updated); await push(api, change(all.items.get('primary/a1')!, { title: 'Supper' })); assert.deepEqual(api.asked.at(-1)!.json(), { summary: 'Supper' }); await push(api, change(all.items.get('primary/day')!, { allDayUntil: undefined })); assert.deepEqual(g.events.get('primary|day')!.end, { date: '2026-12-26' });
  await push(api, change(all.items.get('primary/day')!, { allDay: undefined, allDayUntil: undefined, starts: '2026-12-25T10:00:00.000Z' })); assert.deepEqual(Object.keys(g.events.get('primary|day')!.start), ['dateTime', 'timeZone']); for (let k = 0; k < 2; k++) await push(api, { did: 'removed', item: held(f) }); assert.equal(g.events.get(`primary|${a.ref.slice(8)}`)!.status, 'cancelled');
  await assert.rejects(push(fake({ web: () => Response.json({ error: { errors: [{ reason: 'forbidden' }] } }, { status: 403 }) }), change(all.items.get('primary/a1')!, { title: 'x' })), refuses(/wouldn’t take/));
});
test('Google: one time of a repeat taken out and put back; the whole of it at another time', async () => {
  const g = filled(), api = fake({ web: g.answer }), a = await sync(google, api), club = ev(a.items.get('primary/club')), out = [...club.data.except!, '2026-12-28T09:00:00.000Z']; await push(api, change(club, {}, { except: out })); assert.equal(g.events.get('primary|club_20261228T090000Z')!.status, 'cancelled');
  const b = await sync(google, api, a), now = ev(b.items.get('primary/club')); assert.deepEqual(now.data.except, out); await push(api, change(now, {}, { except: club.data.except })); assert.equal(g.events.get('primary|club_20261228T090000Z')!.status, 'confirmed');
  await push(api, change(club, { starts: '2026-10-05T17:00:00.000Z', ends: '2026-10-05T18:00:00.000Z' })); assert.deepEqual(g.events.get('primary|club')!.recurrence, ['RRULE:FREQ=WEEKLY', 'EXDATE:20261012T170000Z', 'EXDATE:20261102T180000Z']);
});
test('Google contacts: made once, labels kept, and someone else’s change not lost', async () => {
  const g = filled(), api = fake({ web: g.answer }), i = item('person', { title: 'Tom Lee', data: { emails: ['tom@home.example'], birthday: '1990-04-02' } }), a = await push(api, { did: 'made', item: i }), b = await push(api, { did: 'made', item: i }); assert.equal(a.ref, b.ref); assert.equal([...g.folk.values()].filter((p) => p.names?.[0]?.displayName === 'Tom Lee').length, 1);
  const maya = (await sync(google, api)).items.get('people/c1')!; g.races(1); await push(api, change(maya, {}, { emails: ['maya@work.example', 'm@new.example'] })); assert.deepEqual(g.folk.get('people/c1')!.emailAddresses, [{ value: 'maya@work.example', type: 'work' }, { value: 'm@new.example' }]); assert.equal(g.folk.get('people/c1')!.names[0].displayName, 'Maya Lee'); for (let k = 0; k < 2; k++) await push(api, { did: 'removed', item: held(maya) });
});
test('Google: signed out, too fast, down, and nonsense', async () => {
  const says = (status: number, body: object | string = {}) => sync(google, fake({ web: () => typeof body === 'string' ? new Response(body, { status }) : Response.json(body, { status }) })); await assert.rejects(says(401), signedOut); await assert.rejects(says(403, { error: { errors: [{ reason: 'rateLimitExceeded' }] } }), later); await assert.rejects(says(403, { error: { message: 'Request had insufficient authentication scopes.' } }), signedOut); await assert.rejects(says(500), later); await assert.rejects(says(200, '<html>'), later);
});

test('Drive: only the files picked, then what changed, and nothing wider asked for', async () => {
  assert.deepEqual(drive.signIn.how === 'oauth' && drive.signIn.scopes, ['https://www.googleapis.com/auth/drive.file']); assert.equal(drive.writes, undefined);
  const files: E[] = Array.from({ length: 5 }, (_, i) => ({ id: `f${i}`, name: `File ${i}`, mimeType: i ? 'application/pdf' : 'application/vnd.google-apps.folder', size: i ? '1234' : undefined, version: '1' })), changes: E[] = []; let dead = false;
  const api = fake({ web: (a) => { const u = new URL(a.url), at = Number(u.searchParams.get('pageToken') ?? 0); if (u.pathname.endsWith('/startPageToken')) return { startPageToken: String(changes.length) }; if (u.pathname.endsWith('/changes')) return dead ? 400 : { changes: changes.slice(at, at + 2), ...(changes.length > at + 2 ? { nextPageToken: String(at + 2) } : { newStartPageToken: String(changes.length) }) }; return { files: files.slice(at, at + 2), ...(files.length > at + 2 ? { nextPageToken: String(at + 2) } : {}) }; } });
  const a = await sync(drive, api); assert.equal(a.items.size, 5); assert.deepEqual(a.items.get('f0')!.data, { kind: 'folder', outside: 'https://drive.google.com/open?id=f0' }); assert.deepEqual(a.items.get('f1')!.data, { kind: 'file', mime: 'application/pdf', size: 1234, outside: 'https://drive.google.com/open?id=f1' });
  changes.push({ fileId: 'f1', removed: true }, { fileId: 'f2', file: { ...files[2], name: 'Renamed', version: '2' } }, { fileId: 'f3', file: { ...files[3], trashed: true } }); const b = await sync(drive, api, a); assert.deepEqual([b.gone, b.items.get('f2')!.title, b.items.size], [['f1', 'f3'], 'Renamed', 3]); dead = true; files.splice(0, 4); assert.deepEqual([...(await sync(drive, api, b)).items.keys()], ['f4']);
});
