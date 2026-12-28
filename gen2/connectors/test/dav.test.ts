import test from 'node:test'; import assert from 'node:assert/strict';
import { type Change, type Item, type ItemOf } from '@inflite/contract';
import icloud from '../icloud.ts';
import { basic } from '../lib/text.ts';
import { fake, held, item, later, refuses, signedOut, sync, type Asked } from './fake.ts';

/** A small CalDAV and CardDAV server, over the hosts and redirects iCloud has. */
function server(o: { tokens?: boolean; prefix?: string } = {}) {
  const files = new Map<string, { text: string; tag: string }>(), log: { n: number; path: string }[] = []; let n = 0, forgets = false, rights = '<D:privilege><D:write/></D:privilege>', name = 'Home';
  const x = (s: string, status = 207) => new Response(`<?xml version="1.0"?><multistatus xmlns="DAV:">${s}</multistatus>`, { status }), esc = (s: string) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;'), resp = (href: string, prop: string) => `<response><href>${href}</href><propstat><prop>${prop}</prop><status>HTTP/1.1 200 OK</status></propstat><propstat><prop><nope/></prop><status>HTTP/1.1 404 Not Found</status></propstat></response>`;
  const put = (path: string, text: string | null) => { log.push({ n: ++n, path }); if (text === null) files.delete(path); else files.set(path, { text, tag: `"${n}"` }); return `"${n}"`; };
  const token = () => o.tokens === false ? '' : `<sync-token>tok:${n}</sync-token>`, CAL = '/1234/calendars/home/', CARDS = '/1234/carddavhome/card/';
  const world = (a: Asked) => {
    const u = new URL(a.url), p = u.pathname, depth = a.headers.get('depth'); if (a.headers.get('authorization') !== basic('ada@home.example', 'abcd')) return 401;
    if (a.method === 'PROPFIND' && p === '/') return x(resp('/', '<current-user-principal><href>/1234/principal/</href></current-user-principal>'));
    if (a.method === 'PROPFIND' && p === '/1234/principal/') return x(resp(p, /calendar-home-set/.test(a.body) ? '<c:calendar-home-set xmlns:c="urn:ietf:params:xml:ns:caldav"><href>https://p42-caldav.icloud.com:443/1234/calendars/</href></c:calendar-home-set>' : '<c:addressbook-home-set xmlns:c="x"><href>https://p42-contacts.icloud.com/1234/carddavhome/</href></c:addressbook-home-set>'));
    if (a.method === 'PROPFIND' && p === '/1234/calendars/') return x(resp(p, '<resourcetype><collection/></resourcetype>') + resp(CAL, `<resourcetype><collection/><c:calendar xmlns:c="x"/></resourcetype><displayname>${name}</displayname>${token()}<current-user-privilege-set>${rights}</current-user-privilege-set><c:supported-calendar-component-set xmlns:c="x"><c:comp name="VEVENT"/></c:supported-calendar-component-set>`) + resp('/1234/calendars/tasks/', '<resourcetype><c:calendar xmlns:c="x"/></resourcetype><c:supported-calendar-component-set xmlns:c="x"><c:comp name="VTODO"/></c:supported-calendar-component-set>'));
    if (a.method === 'PROPFIND' && p === '/1234/carddavhome/') return x(resp(CARDS, `<resourcetype><c:addressbook xmlns:c="x"/></resourcetype>${token()}`));
    const base = p.startsWith(CAL) ? CAL : CARDS, here = () => [...files].filter(([k]) => k.startsWith(base));
    if (a.method === 'REPORT' && /sync-collection/.test(a.body)) {
      const from = Number(/tok:(\d+)/.exec(a.body)?.[1]); if (forgets) return x('<valid-sync-token/>', 403); assert.equal(depth, '0'); const since = new Set(log.filter((l) => l.n > from && l.path.startsWith(base)).map((l) => l.path));
      return x([...since].map((k) => files.has(k) ? resp(k, `<getetag>${files.get(k)!.tag}</getetag>`) : `<response><href>${k}</href><status>HTTP/1.1 404 Not Found</status></response>`).join('') + token());
    }
    if ((a.method === 'REPORT' && /calendar-query/.test(a.body)) || (a.method === 'PROPFIND' && p === CARDS)) return x(here().map(([k, f]) => resp(k, `<getetag>${f.tag}</getetag>`)).join(''));
    if (a.method === 'REPORT') return x([...a.body.matchAll(/<d:href>([^<]+)</g)].flatMap(([, k]) => { const f = files.get(k!); return f ? [resp(k!, `<getetag>${f.tag}</getetag><c:${base === CAL ? 'calendar' : 'address'}-data xmlns:c="x">${esc(f.text)}</c:${base === CAL ? 'calendar' : 'address'}-data>`)] : []; }).join(''));
    const f = files.get(p); if (a.method === 'GET') return f ? new Response(f.text, { headers: { etag: f.tag } }) : 404;
    if (a.method === 'PUT') { if (a.headers.get('if-none-match') === '*' ? f : a.headers.get('if-match') !== f?.tag) return 412; return new Response(null, { status: 201, headers: { etag: put(p, a.body) } }); }
    if (a.method === 'DELETE') { if (!f) return 404; if (a.headers.get('if-match') !== f.tag) return 412; put(p, null); return 204; }
    return 404;
  };
  return { files, put, world, forget: (v: boolean) => { forgets = v; }, readonly: () => { rights = '<D:privilege><D:read/></D:privilege>'; }, rename: (s: string) => { name = s; } };
}
const FIELDS = { email: 'ada@home.example', password: 'abcd' }, CAL = '/1234/calendars/home/', at = (uid: string, ...l: string[]) => ['BEGIN:VCALENDAR', 'BEGIN:VEVENT', `UID:${uid}`, ...l, 'END:VEVENT', 'END:VCALENDAR'].join('\r\n'), one = (uid: string, title: string, start = '20261224T190000Z') => at(uid, `DTSTART:${start}`, `SUMMARY:${title}`);
const change = (before: Item, o: object): Change => ({ did: 'changed', before, item: { ...before, ...o } as Item });

for (const tokens of [true, false]) test(`everything, then only what changed (${tokens ? 'sync tokens' : 'etags'})`, async () => {
  const s = server({ tokens }); s.put(`${CAL}a.ics`, one('a', 'Dinner &amp; <b>')); s.put(`${CAL}b.ics`, one('b', 'Film')); s.put(`${CAL}c.ics`, at('c', 'DTSTART:20261201T190000Z', 'RRULE:FREQ=MONTHLY;BYDAY=1TU', 'SUMMARY:Club')); s.put('/1234/carddavhome/card/m.vcf', 'BEGIN:VCARD\r\nVERSION:3.0\r\nFN:Maya\r\nUID:m\r\nEND:VCARD');
  const api = fake({ web: s.world, fields: FIELDS }); assert.equal(await icloud.who!({ api }), 'ada@home.example'); const first = await sync(icloud, api);
  assert.ok(first.titles.includes('Dinner &amp; <b>') && first.titles.includes('Maya')); const clubs = first.titles.filter((t) => t === 'Club').length; assert.ok(clubs > 10); assert.equal(first.items.get(`${CAL}a.ics`)!.from, 'Home');
  api.asked.length = 0; const same = await sync(icloud, api, first); assert.deepEqual([same.fresh.length, same.gone.length, api.asked.filter((a) => /multiget/.test(a.body)).length], [0, 0, 0]);
  s.put(`${CAL}a.ics`, one('a', 'Supper')); s.put(`${CAL}b.ics`, null); s.put(`${CAL}c.ics`, at('c', 'DTSTART:20261201T190000Z', 'RRULE:FREQ=MONTHLY;BYDAY=1TU;COUNT=2', 'SUMMARY:Club')); s.put(`${CAL}d.ics`, one('d', 'New'));
  const then = await sync(icloud, api, same); assert.deepEqual(then.titles, ['Club', 'Club', 'Maya', 'New', 'Supper']); assert.equal(then.gone.filter((g) => same.items.has(g)).length, clubs - 2 + 1);
  s.put(`${CAL}c.ics`, null); assert.deepEqual((await sync(icloud, api, then)).titles, ['Maya', 'New', 'Supper']);
});
test('a token it has forgotten, or a calendar renamed, means reading it all again', async () => {
  const s = server(); s.put(`${CAL}a.ics`, one('a', 'A')); s.put(`${CAL}b.ics`, one('b', 'B')); const api = fake({ web: s.world, fields: FIELDS }), had = await sync(icloud, api);
  s.put(`${CAL}b.ics`, null); s.forget(true); const next = await sync(icloud, api, had); assert.deepEqual([next.titles, next.gone], [['A'], [`${CAL}b.ics`]]); s.forget(false); s.rename('Family'); assert.equal((await sync(icloud, api, next)).items.get(`${CAL}a.ics`)!.from, 'Family');
});
test('a change is written over the version that was read, however often someone else gets in first', async () => {
  const s = server(); s.put(`${CAL}a.ics`, one('a', 'Dinner')); let races = 2; const world = (a: Asked) => { if (a.method === 'PUT' && races-- > 0) s.put(`${CAL}a.ics`, one('a', 'Dinner').replace('SUMMARY', 'LOCATION:Bath\r\nSUMMARY')); return s.world(a); };
  const api = fake({ web: world, fields: FIELDS }), f = (await sync(icloud, api)).items.get(`${CAL}a.ics`)!, r = await icloud.push!({ api, change: change(held(f), { title: 'Supper' }) });
  assert.equal((r as { ref: string }).ref, `${CAL}a.ics`); assert.match(s.files.get(`${CAL}a.ics`)!.text, /LOCATION:Bath\r\n[\s\S]*SUMMARY:Supper/); assert.equal((r as { updated: string }).updated, s.files.get(`${CAL}a.ics`)!.tag);
  races = 99; await assert.rejects(async () => icloud.push!({ api, change: change(held(f), { title: 'X' }) }), later);
});
test('made twice, it’s made once; removed twice, it’s removed once', async () => {
  const s = server(), api = fake({ web: s.world, fields: FIELDS }), i = item('event', { title: 'Picnic', starts: '2026-12-26T12:00:00.000Z' }), a = await icloud.push!({ api, change: { did: 'made', item: i } }), b = await icloud.push!({ api, change: { did: 'made', item: { ...i, title: 'Picnic!' } } });
  assert.deepEqual((a as { ref: string }).ref, (b as { ref: string }).ref); assert.equal(s.files.size, 1); assert.match([...s.files.values()][0]!.text, /SUMMARY:Picnic!/); const ref = (a as { ref: string }).ref, pulled = await sync(icloud, api); assert.deepEqual([...pulled.items.keys()], [ref]);
  for (let k = 0; k < 2; k++) await icloud.push!({ api, change: { did: 'removed', item: { ...i, ref } } }); assert.equal(s.files.size, 0);
  // (deleted there while it was edited here: the edit is kept, as a new one)
  const again = await icloud.push!({ api, change: change({ ...i, ref } as Item, { title: 'Still on' }) }); assert.equal(s.files.size, 1); assert.ok((again as { ref: string }).ref);
  const p = await icloud.push!({ api, change: { did: 'made', item: item('person', { id: 'itm_2', title: 'Tom Lee', data: { emails: ['tom@home.example'] } }) } }); assert.match((p as { ref: string }).ref, /carddavhome\/card\/.*\.vcf$/);
});
test('one time of a repeat is taken out and moved there', async () => {
  const s = server(); s.put(`${CAL}w.ics`, at('w', 'DTSTART:20261207T190000Z', 'RRULE:FREQ=WEEKLY', 'SUMMARY:Choir')); const api = fake({ web: s.world, fields: FIELDS }), f = (await sync(icloud, api)).items.get(`${CAL}w.ics`)!, b = held(f) as ItemOf<'event'>;
  await icloud.push!({ api, change: change(b, { data: { ...b.data, except: ['2026-12-14T19:00:00.000Z'] } }) }); assert.deepEqual(((await sync(icloud, api)).items.get(`${CAL}w.ics`)! as { data: { except: string[] } }).data.except, ['2026-12-14T19:00:00.000Z']);
});
test('signed out, down, private, and not a calendar', async () => {
  const s = server(); await assert.rejects(async () => icloud.who!({ api: fake({ web: s.world, fields: { ...FIELDS, password: 'no' } }) }), signedOut); await assert.rejects(async () => icloud.pull!({ since: null, api: fake({ web: () => 502, fields: FIELDS }) }), (e) => later(e) || refuses()(e));
  await assert.rejects(async () => icloud.who!({ api: fake({ web: () => '<html>hello</html>', fields: { ...FIELDS, server: 'https://x.example/' } }) }), refuses(/couldn’t find a calendar/));
  // (a password is never sent on to somewhere else)
  const api = fake({ fields: { ...FIELDS, server: 'https://dav.x.example/' }, web: () => new Response(null, { status: 302, headers: { location: 'https://evil.example/' } }) }); await assert.rejects(async () => icloud.who!({ api }), refuses(/somewhere else/)); assert.ok(api.asked.every((a) => new URL(a.url).hostname === 'dav.x.example'));
  s.readonly(); s.put(`${CAL}a.ics`, one('a', 'A')); assert.equal((await sync(icloud, fake({ web: s.world, fields: FIELDS }))).items.get(`${CAL}a.ics`)!.readonly, true); await assert.rejects(async () => icloud.push!({ api: fake({ web: s.world, fields: FIELDS }), change: { did: 'made', item: item('event', { allDay: '2026-12-25' }) } }), refuses(/no calendar there that takes/));
});
test('signed in to another server, nothing goes to the one before, least of all the new password', async () => {
  const s = server(); s.put(`${CAL}a.ics`, one('a', 'Dinner')); const first = await sync(icloud, fake({ web: s.world, fields: FIELDS })), asked: string[] = [];
  await sync(icloud, fake({ web: (a: Asked) => { asked.push(new URL(a.url).hostname); return 401; }, fields: { ...FIELDS, password: 'new', server: 'https://dav.marsh.example/' } }), first).catch(() => {}); assert.deepEqual([...new Set(asked)], ['dav.marsh.example']);
});
