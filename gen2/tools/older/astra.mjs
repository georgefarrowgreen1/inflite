// The older Astra's part of the stand-in, as it answers in functions/_astra-setup.js, _astra-road.js and _fit-social.js: Maya has a garage
// that's been changed three times, a road of her own and times on four courses, Tom one time that she can see, and Ada a garage it can't
// read. `page()` is the rest of it: what a device keeps for itself, to be put there from a page, as no server can.
import { validSetup } from '@inflite/astra/rules/identity.js';
import { astraCourses } from '@inflite/astra/rules/courses.js';
import { valid } from '@inflite/astra/rules/road.js';
import { json } from './index.mjs';

const HOUR = 36e5, DAY = 24 * HOUR, /** what each person may ask of a board in a minute */ PACE = 40, FIT = '/api/fitness/', LISTED = 50;
export const ways = { someone: 'answers as somebody else', torn: 'gives a time with the end of it missing', crowded: 'has fifty faster on every board', roadless: 'has nowhere to keep a road' };
const no = (status, error, more = {}) => json({ error, ...more }, status), GONE = 'Your account changed. Refresh Fitness before continuing.';

/* ---- what's there: garage/<who>, road/<who>, time/<course>/<who>, and events ---- */
/** A whole garage. `bike` is what it weighs, which is enough to tell one from another. */
export const garage = (bike = 7.4) => ({ kit: [2, 1, 0, 1, 3, 0, 1, 0], style: { hair: 1, primary: '#c8f04b' }, psi: 70, bike, position: 'hoods', slots: [{ kit: [0, 0, 0, 0, 0, 0, 0, 0], style: {}, psi: 0 }, null, null] });
/** A road from where it starts: metres east, up and south, never where that is. */
export const road = (n = 400) => ({ line: Array.from({ length: n }, (_, i) => [i * 12, Math.round(400 + 300 * (1 - Math.cos(i / n * Math.PI))) / 10, Math.round(900 * Math.sin(i / 40)) / 10 + 0]), flat: false, surface: 'Asphalt' });
/** A whole run of a course: [tenths of a second, metres], a little slower uphill. */
export const run = (course, secs) => { const n = 60, m = astraCourses[course]; return { seconds: secs, trace: Array.from({ length: n + 1 }, (_, i) => [Math.round(secs * 10 * i / n), i === n ? m : Math.round(m * (i / n + .02 * Math.sin(i / n * 2 * Math.PI)))]) }; };
export const setGarage = (s, who, setup) => { const revision = (s.get(`garage/${who}`)?.revision ?? 0) + 1; s.put(`garage/${who}`, { revision, setup }); return revision; };
export const setRoad = (s, who, is) => { const revision = (s.get(`road/${who}`)?.revision ?? 0) + 1; s.put(`road/${who}`, { revision, road: is }); return revision; };
export const setTime = (s, who, course, secs, scope = 'friends', made = s.now()) => s.put(`time/${course}/${who}`, { ...run(course, secs), scope, made });
export const dropTime = (s, who, course) => s.delete(`time/${course}/${who}`);

/* ---- answering ---- */
const ID = { maya: 'p1', tom: 'p2', ada: 'p3' }, NAME = { maya: 'Maya', tom: 'Tom', ada: 'Ada' }, idOf = (who) => ID[who] ?? who;
export async function answers(request, s) {
  const { pathname } = new URL(request.url), at = pathname.startsWith(FIT) ? pathname.slice(FIT.length) : null, { method } = request; if (!['astra-setup', 'astra-road', 'astra'].includes(at)) return null;
  const p = s.who(request); if (!p || request.headers.get('x-inflite-route-owner') !== p.id || s.wrong('someone')) return no(401, GONE, { field: 'session' }); const { who } = p;
  if (at !== 'astra') {
    const isRoad = at === 'astra-road', what = isRoad ? 'road' : 'setup', key = `${isRoad ? 'road' : 'garage'}/${who}`, now = s.get(key) ?? { revision: 0, [what]: null }; if (isRoad && s.wrong('roadless')) return no(500, 'Something went wrong. Please try again.');
    if (method === 'GET') return now.unread ? no(503, `Your Astra ${what} is unavailable.`) : json(now); if (method !== 'POST') return no(405, 'Not allowed.');
    const b = await request.json().catch(() => null), fits = isRoad ? b?.road === null || valid(b?.road) : validSetup(b?.setup); if (!Number.isSafeInteger(b?.revision) || !fits) return no(400, isRoad ? 'Choose a valid projected Astra road.' : 'Check your Astra setup and try again.');
    if (b.revision !== now.revision) return no(409, 'Your setup changed on another device.', now); const next = { revision: now.revision + 1, [what]: b[what] }; s.put(key, next); return json(next);
  }
  const lately = (s.get(`asked/${who}`) ?? []).filter((t) => t > s.now() - 6e4); if (lately.length >= PACE) return no(429, 'Too many tries. Try again in a minute.'); s.put(`asked/${who}`, [...lately, s.now()]);
  const b = await request.json().catch(() => ({})), { course } = b, mine = s.get(`joined/${who}`); if (!mine) return no(403, 'Join Fitness + in Groups to use live events.'); if (!Object.hasOwn(astraCourses, course ?? '')) return no(400, 'Choose a course.');
  const all = s.list(`time/${course}/`).map(([k, t]) => ({ who: k.split('/')[2], ...t })), seen = [...all.filter((t) => t.who === who || t.scope === 'public' || s.get(`joined/${t.who}`)), ...(s.wrong('crowded') ? Array.from({ length: LISTED }, (_, i) => ({ who: `x${i}`, seconds: 60 + i, made: s.now() - DAY, scope: 'public', trace: [] })) : [])].sort((a, z) => a.seconds - z.seconds || a.made - z.made);
  switch (b.op) {
    case 'board': return json({ times: seen.slice(0, LISTED).map((t) => ({ id: idOf(t.who), name: NAME[t.who] ?? 'Someone fast', seconds: t.seconds, made: t.made, scope: t.scope, mine: t.who === who ? 1 : 0 })) });
    case 'ghost': { const t = seen.find((x) => idOf(x.who) === b.id); if (!t) return no(404, 'That isn’t here any more.'); return json({ label: NAME[t.who] ?? 'Someone fast', trace: s.wrong('torn') ? t.trace.slice(0, -6) : t.trace, seconds: t.seconds }); }
    case 'share': { const end = b.trace?.at(-1)?.[0]; if (!['friends', 'public'].includes(b.scope) || !Number.isInteger(end)) return no(400, 'Choose an audience and a complete ride.'); s.put(`time/${course}/${who}`, { seconds: end / 10, trace: b.trace, scope: b.scope, made: s.now() }); return json({}); }
    case 'remove': dropTime(s, who, course); return json({});
    default: s.note(`Astra was asked to ${String(b.op).slice(0, 20)}, which it can’t do here`); return no(400, 'That can’t be done here.');
  }
}

/* ---- filling it ---- */
export function seed(s) {
  const now = s.now(); for (const who of ['maya', 'tom']) s.put(`joined/${who}`, true);
  s.put('garage/maya', { revision: 3, setup: garage() }); s.put('garage/ada', { revision: 2, unread: true }); s.put('road/maya', { revision: 1, road: road() });
  setTime(s, 'maya', 'lake', 2412.6, 'friends', now - 40 * DAY); setTime(s, 'maya', 'summit4', 2951, 'friends', now - 22 * DAY); setTime(s, 'maya', 'moor', 4020.3, 'friends', now - 9 * DAY); setTime(s, 'maya', 'riviera', 2480, 'public', now - 3 * DAY); setTime(s, 'tom', 'lake', 2390, 'friends', now - 12 * DAY);
  // (neither comes across: whoever's holding it makes it again)
  s.put('events', [{ title: 'Sunday on the lake', course: 'lake', start: now + 4 * DAY }, { title: 'Last week’s hill', course: 'summit4', start: now - 6 * DAY }]);
  return 'for Maya a garage at its third change, a road of her own and times on four courses, one of them for anyone to see; one time for Tom, whose garage is empty; and a garage for Ada that can’t be read. There’s an event still to come and one that’s over, and neither comes across. For what a device keeps, say page.';
}
/** What Astra for Mac would do while it still uses this one. */
export function later(s) { setGarage(s, 'maya', garage(6.9)); setTime(s, 'maya', 'lake', 2371.2); return 'Maya’s bike is lighter, and she’s quicker round the lake, both from her Mac.'; }
export const holds = (s) => ({ 'Maya’s garage, how often it’s been changed': s.get('garage/maya')?.revision ?? 0, 'Maya’s road, how often it’s been changed': s.get('road/maya')?.revision ?? 0, 'Maya’s times': s.list('time/').filter(([k]) => k.endsWith('/maya')).length, 'Tom’s times': s.list('time/').filter(([k]) => k.endsWith('/tom')).length, 'Events': s.get('events')?.length ?? 0 });

/* ---- what a device keeps ---- */
/** Runs in the page, so it leans on nothing outside itself. The older pages' own database: what's theirs by the end of each key, a paused ride, and somebody else's. */
async function fill(now) {
  const r = await fetch('/api/fitness/me'), me = r.ok ? await r.json() : {}; if (!me.id) return 'Nobody’s signed in to the older InFlite here.';
  const db = await new Promise((yes, not) => { const o = indexedDB.open('fitness', 1); o.onupgradeneeded = () => o.result.createObjectStore('files'); o.onsuccess = () => yes(o.result); o.onerror = () => not(o.error); }), n = 900, start = now - 3 * 36e5, t = Array.from({ length: n }, (_, i) => i), none = t.map(() => null);
  const book = (rides) => ({ records: {}, roads: ['lake', 'moor'], peaks: ['summit4'], weeks: {}, distance: rides * 31000, gain: rides * 420, rides }), ride = { indoor: true, start, world: true, distance: n * 9, laps: [], s: { t, pwr: t.map((i) => 180 + i % 20), hr: t.map(() => 141), cad: t.map(() => 88), spd: t.map(() => 9), dist: t.map((i) => i * 9), lat: none, lon: none, ele: none } };
  const all = [[['astra', me.id], book(46)], [['alpine-kit', me.id], { kit: [2, 1, 0, 1, 3, 0, 1, 0], style: { hair: 1 }, psi: 70, bike: 7.4, position: 'hoods', slots: [null, null, null] }], [['astra-preferences', me.id], { last: { route: 'lake', dir: 1, name: 'Lake', at: now - 864e5 }, favorites: [{ route: 'moor', dir: 1, name: 'Moor' }], onboarded: true }], [['rider', me.id], { height: 171 }], [['sensors', me.id], []], [['astra-recent', me.id], ['lake']],
    [['ride-in-progress', me.id], { ride, workout: null, steps: [], scale: 1, ftp: 245, wheelMM: 2100, name: 'Round the lake' }], [['astra', 'somebody-else'], book(900)], [['alpine-kit', 'somebody-else'], { bike: 12 }], [['ride-in-progress', 'somebody-else'], { ride: { ...ride, start: start - 864e5 }, name: 'Not yours' }]];
  await new Promise((yes, not) => { const x = db.transaction('files', 'readwrite'); for (const [k, v] of all) x.objectStore('files').put(v, k); x.oncomplete = yes; x.onabort = () => not(x.error); }); db.close(); return 'Put there: 46 rides in the career, a bike, a ride paused round the lake, and somebody else’s, which should never be read.';
}
/** To paste in a page of staging's, signed in as Maya. */
export const page = () => `(${fill})(Date.now()).then(console.log)`;
