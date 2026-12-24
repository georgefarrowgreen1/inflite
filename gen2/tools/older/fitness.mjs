// The older Fitness's part of the stand-in: six years of Maya's rides, a year of Tom's and none of Ada's, answered in its own shapes
// (functions/api/fitness there), with the plan, the nights, the outings and the two things InFlite 2 may set. A ride's kept as
// how to make it (./rides.mjs), and its file is made when it's asked for: the same bytes each time.
import { crc32, session } from '@inflite/fit';
import { json, signedOut } from './index.mjs';
import { clock, dayOf, keyOf, fileOf, sumOf, unusual, years } from './rides.mjs';
import { planned, plannedFor, replanned, routes } from './routes.mjs';

const MIN = 60e3, HOUR = 60 * MIN, DAY = 24 * HOUR, FIRST = 400, PAGE = 1000, FIT = '/api/fitness/', TODAY = '/api/account/today/', TYPE = { fit: 'application/octet-stream' };
export const ways = { first: 'spoils a byte of each file the first time it’s read', second: 'spoils a byte of each file the second time it’s read', moves: 'has a ride renamed between two pages of the list', someone: 'answers as somebody else', gap: 'gives a planned route with a stretch of it missing' };

/* ---- what's kept: act/<who>/<id>, and one of each of the rest for each person ---- */
const no = (status, error, more = {}) => json({ error, ...more }, status), GONE = () => no(404, 'That activity isn’t here any more.');
const mine = (s, who) => s.list(`act/${who}/`).map(([, a]) => a).sort((a, b) => b.start - a.start || (a.id < b.id ? 1 : -1));
const row = ({ how: _, at: __, reads: ___, ...a }) => a, numbers = (who, t, now) => who === 'maya' ? { ftp: t < now - 900 * DAY ? 218 : t < now - 200 * DAY ? 231 : 245, lthr: 168, runPace: 292, css: 112 } : { ftp: 268, lthr: 172 };
/** Puts one there, as sending its file does. Answers its row. */
export async function add(s, who, o, my = numbers(who, o.start, s.now())) {
  const { also: _, ...how } = o, b = o.gz || o.cut ? await fileOf(how) : null, size = b ? b.length : sizeOf(how) ?? (await fileOf(how)).length; sizes.set(kindOf(how), size);
  const a = { id: o.id, start: o.start, sport: o.sport ?? 'ride', indoor: !!o.indoor, name: o.name ?? 'Ride', device: o.device ?? 'Garmin Edge 840', file: `${o.id}.${o.kind ?? 'fit'}`, type: o.kind ?? 'fit', size, sum: sumOf(how, my), gz: !!o.gz, how, at: s.now() }; s.put(`act/${who}/${o.id}`, a); return a;
}
// (a file's as long whenever it was ridden, but for what it's called, so that not every one of thousands has to be made to know)
const sizes = new Map(), kindOf = ({ id: _, start: __, ...o }) => JSON.stringify(o), sizeOf = (o) => o.gz || o.cut ? undefined : sizes.get(kindOf(o));
/** Changes one there, as someone using it would: its name, or any of its row. */
export const alter = (s, who, id, o) => { const a = s.get(`act/${who}/${id}`); if (a) s.put(`act/${who}/${id}`, { ...a, ...o, at: s.now() }); return a; };
export const remove = (s, who, id) => s.delete(`act/${who}/${id}`);

/* ---- what Garmin and Strava have given it, waiting to be read: wait/<service>/<who>/<id> ---- */
// (it only fetches them. A page of its own reads each one and keeps it, so for somebody who never opens it they stay here. Fifty are named at a time, the oldest first)
const NAMED = 50, waits = (s, who, id) => s.list(`wait/${id}/${who}/`).map(([, w]) => w).sort((a, b) => a.start - b.start);
/** A service has one more: `g123` is Garmin's 123, and `s123` Strava's. */
export const wait = (s, who, o) => { const id = o.id.slice(1), by = o.id[0] === 'g' ? 'garmin' : 'strava'; s.put(`wait/${by}/${who}/${id}`, { id, start: o.start, name: o.name ?? 'Ride', ...(by === 'strava' ? { sport: o.sport ?? 'ride', indoor: !!o.indoor, device: o.device ?? 'Garmin Edge 840' } : {}), how: { sport: 'ride', ...o, ...(by === 'strava' ? { kind: 'tcx', gz: true } : {}) } }); };
/** A zip with one file in it, as Garmin gives them. */
export function zipped(name, b) {
  const n = new TextEncoder().encode(name), v = (at, ...all) => { const out = new Uint8Array(at), d = new DataView(out.buffer); for (const [i, x, two] of all) if (two) d.setUint16(i, x, true); else d.setUint32(i, x, true); return out; }, c = crc32(b), l = b.length;
  const head = v(30, [0, 0x04034b50], [4, 20, 1], [14, c], [18, l], [22, l], [26, n.length, 1]), list = v(46, [0, 0x02014b50], [4, 20, 1], [6, 20, 1], [16, c], [20, l], [24, l], [28, n.length, 1]), end = v(22, [0, 0x06054b50], [8, 1, 1], [10, 1, 1], [12, 46 + n.length], [16, 30 + n.length + l]);
  const out = new Uint8Array(30 + n.length + l + 46 + n.length + 22); let at = 0; for (const x of [head, n, b, list, n, end]) { out.set(x, at); at += x.length; } return out;
}

/* ---- the week ---- */
const WEEK = ['rh:threshold:60:3', 'rh:endurance:45', 'rh:sweet:60:3', null, 'rh:endurance:120', 'rh:tempo:75:2', null];
/** What it says of a day: a session, an event, or nothing. */
function card(s, who, day, now) {
  const me = s.get(`me/${who}`)?.data, n = Math.round((Date.parse(`${day}T12:00:00Z`) - Date.parse(`${dayOf(now)}T12:00:00Z`)) / DAY), key = keyOf(now, n), base = { state: 'empty', day, tz: 'Europe/London' }; if (!me?.rhythm || n < 0 || n > 6) return base;
  const e = me.rhythm.event; if (e && dayOf(e.date) === day) return { ...base, state: 'ok', kind: 'event', event: { name: e.name } };
  const id = me.swaps[key] === undefined ? WEEK[n] : me.swaps[key], w = id && (session(id) ?? me.workouts.find((x) => x.id === id)); if (!w) return { ...base, state: 'ok', kind: 'rest' };
  const secs = w.steps.flatMap((x) => x.repeat ? Array(x.repeat).fill(x.steps).flat() : [x]).reduce((t, x) => t + (x.secs ?? 60), 0); return { ...base, state: 'ok', kind: 'session', session: { id, sport: w.sport, name: w.name, kind: w.kind, secs, tss: Math.round(secs / 60), why: 'Steady work that builds the week.' } };
}

/* ---- answering ---- */
export async function answers(request, s) {
  const { pathname: path, searchParams: q } = new URL(request.url), { method } = request, at = path.startsWith(FIT) ? path.slice(FIT.length) : null, is = (m, p) => method === m && at === p, today = path.startsWith(TODAY) ? path.slice(TODAY.length) : null;
  if (today !== null && !['notify', 'rules', 'cards'].includes(today) || at === null && today === null) return null;
  const p = s.who(request); if (!p) return signedOut(); const { who } = p, now = s.now(), owner = request.headers.get('x-inflite-route-owner'), body = async () => request.json().catch(() => ({}));
  if (owner && owner !== p.id) return no(409, 'Another account is signed in now.', { field: 'owner' });
  const rides = () => mine(s, who), page = (all, most) => ({ acts: all.slice(0, most).map(row), more: all.length > most });

  const brings = (id) => { const { [id]: well } = s.get(`well/${who}`) ?? {}, new_ = waits(s, who, id).slice(0, NAMED).map(({ how: _, ...w }) => w); return well || new_.length ? { on: true, ...(id === 'health' ? {} : { ok: true, waiting: new_ }), ...(id === 'strava' ? { ready: true } : { well: well ?? [] }) } : { on: false, ...(id === 'strava' ? { ready: true } : {}) }; };
  const fresh = /^(garmin|strava)\/new\/(\d{1,20})$/.exec(at ?? '');
  if (fresh && method === 'GET') { const w = s.get(`wait/${fresh[1]}/${who}/${fresh[2]}`); if (!w) return no(404, 'That activity isn’t waiting any more.'); const b = await fileOf(w.how); return new Response(fresh[1] === 'garmin' ? zipped(`${w.id}_ACTIVITY.fit`, b) : b, { headers: { 'content-type': 'application/octet-stream', 'cache-control': 'no-store' } }); }
  if (is('POST', 'acts')) {
    if (!(Number(request.headers.get('content-length')) > 0)) return no(411, 'Bad request.'); const f = await request.formData(), m = JSON.parse(f.get('meta')), file = f.get('file'), [, by, id] = /^([gs])(\d+)/.exec(m.id) ?? [], k = `wait/${by === 'g' ? 'garmin' : 'strava'}/${who}/${id}`, w = s.get(k), already = rides().some((a) => a.id === m.id || Math.abs(a.start - m.start) < MIN);
    if (!w || typeof file === 'string') return no(400, 'Bad request.'); if (!already) s.put(`act/${who}/${m.id}`, { id: m.id, start: m.start, sport: m.sport, indoor: !!m.indoor, name: m.name, device: m.device, file: m.file, type: m.type, size: file.size, sum: m.sum, gz: true, how: { ...w.how, kind: m.type, gz: true }, at: now }); s.delete(k); return json(already ? { kept: false, already: true } : { kept: true });
  }
  if (method === 'GET' && ['garmin', 'health', 'strava'].includes(at)) return json(brings(at));
  if (is('GET', 'me')) {
    const since = Number(q.get('since')), all = rides(), me = s.get(`me/${who}`) ?? { ver: 0, data: null }, listed = since ? { acts: all.filter((a) => a.at > since).map(row), ids: all.map((a) => a.id), since } : page(all, FIRST); if (!listed.more) delete listed.more;
    return json({ signedIn: true, id: s.wrong('someone') ? '99999999-0000-4000-8000-000000000000' : p.id, name: p.name, handle: p.handle, ver: me.ver, data: me.data, ...listed, at: now - 2000, garmin: brings('garmin'), health: brings('health'), strava: brings('strava'),
      offers: s.get(`offers/${who}`) ?? [], ...(q.get('today') === '1' ? { offersToday: true } : {}), times: s.get(`times/${who}`) ?? [] });
  }
  if (is('GET', 'me/older')) {
    const start = Number(q.get('start')), id = q.get('id') ?? '', all = rides(), left = all.filter((a) => a.start < start || a.start === start && a.id < id), r = page(left, PAGE);
    if (s.wrong('moves') && all[0]) alter(s, who, all[0].id, { name: 'Renamed as it was read' }); return json(r);
  }
  if (is('PUT', 'me')) { const b = await body(), me = s.get(`me/${who}`) ?? { ver: 0, data: null }; if (b.base !== me.ver) return no(409, 'That changed somewhere else.', me); s.put(`me/${who}`, { ver: me.ver + 1, data: b.data }); return json({ ver: me.ver + 1, data: b.data }); }
  if (at === 'time' && (method === 'PUT' || method === 'DELETE')) { const b = await body(), left = (s.get(`times/${who}`) ?? []).filter((t) => t.day !== b.day); s.put(`times/${who}`, method === 'PUT' ? [...left, { day: b.day, start: b.start, stop: b.stop, source: 'you' }] : left); return json({ ok: true }); }
  const one = /^acts\/([\w-]{1,40})(\/review)?$/.exec(at ?? '');
  if (one && method === 'GET') {
    const a = s.get(`act/${who}/${one[1]}`); if (!a) return GONE(); if (one[2]) return json(s.get(`review/${who}/${a.id}`) ?? { ver: 0, review: null });
    const k = `reads/${who}/${a.id}`, n = s.get(k) ?? 0, b = await fileOf(a.how); s.put(k, n + 1); if (n % 2 === 0 ? s.wrong('first') : s.wrong('second')) b[b.length >> 1] ^= 0x55;
    return new Response(b, { headers: { 'content-type': TYPE[a.type] ?? 'application/xml', 'content-length': String(b.length), 'cache-control': 'private, no-store' } });
  }
  if (at?.startsWith('routes/')) return routes(request, s, who);
  if (is('GET', 'rhythm2')) return json({ records: s.get(`rhythm/${who}`) ?? [] });
  if (is('POST', 'time-trial/library')) {
    const all = s.get(`library/${who}`); if (!all) return no(403, 'Time trial pacing is available to the site admin.'); const b = await body(), key = JSON.stringify(b.key);
    if (b.op === 'list') return json({ owner: p.id, entries: all.map(({ key: k, revision }) => ({ key: k, revision, deleted: false })) }); const e = all.find((x) => JSON.stringify(x.key) === key); return b.op === 'read' && e ? json({ owner: p.id, value: e.value, revision: e.revision }) : no(404, 'That isn’t here any more.');
  }
  if (is('POST', 'social')) {
    const b = await body(), mineToo = s.get(`social/${who}`); if (b.owner !== p.id) return no(409, 'Your signed-in account has changed. Reopen Fitness.'); if (b.op === 'read') return json(mineToo ? { me: { id: 'p1', name: p.name }, people: [], clubs: mineToo.clubs, events: (s.get('outings') ?? []).filter((e) => e.end > now).map(({ coords: _, on, ...e }) => ({ ...e, mine: 0, joined: on[who] ? 1 : 0, inCalendar: on[who] === 'calendar' ? 1 : 0, saved: 0, count: Object.keys(on).length })), posts: [], activities: [] } : { me: null });
    if (b.op === 'track') { const e = (s.get('outings') ?? []).find((x) => x.id === b.id); return e?.coords ? json({ coords: e.coords }) : no(404, 'That isn’t here any more.'); } if (b.op === 'saved') return json({ posts: Array.from({ length: mineToo?.saved ?? 0 }, (_, i) => ({ id: `post${i}` })), events: [] });
  }
  if (today === 'notify') { const has = s.get(`notify/${who}`) ?? { fitness: { morning: false } }; if (method === 'PATCH') { const b = await body(); s.put(`notify/${who}`, { ...has, ...b, fitness: { ...has.fitness, ...b.fitness } }); } return json(s.get(`notify/${who}`) ?? has); }
  if (today === 'rules') { const level = s.get(`rule/${who}`) ?? 'quiet'; if (method === 'PUT') { const b = await body(); if (b.rule !== 'addRide' || !['do', 'suggest', 'quiet'].includes(b.level)) return no(400, 'Bad request.'); s.put(`rule/${who}`, b.level); return json({ rule: b.rule, level: b.level, setBy: 'you', line: '' }); } return json({ rules: [{ rule: 'addRide', name: 'Add your usual ride', level, setBy: null, record: null, line: '' }] }); }
  if (today === 'cards') { if (q.get('only') !== 'fitness' && q.get('v') !== '2') return null; return json({ v: 2, tz: 'Europe/London', day: dayOf(now), acts: [], cards: { fitness: card(s, who, q.get('date') ?? dayOf(now), now) } }); }
  return null;
}

/* ---- what's there ---- */
const hex = (n) => String(n).padStart(24, '0');
/** What someone rides, plans and sleeps like, but for the rides themselves. */
export function settle(s, who) {
  const now = s.now(), maya = who === 'maya', key = (d) => keyOf(now, d), day = (d) => dayOf(clock(now, d, 12)), at = (d, h, m) => clock(now, d, h, m);
  s.put(`me/${who}`, { ver: 7, data: {
    profile: { ftp: maya ? 247 : 268, lthr: maya ? 168 : 172, maxHr: maya ? 186 : 190, restHr: 47, weight: maya ? 61.5 : 74, heightCm: maya ? 171 : 183, ...(maya ? { runPace: 292, css: 112 } : {}), name: who[0].toUpperCase() + who.slice(1), set: ['ftp'], ftpLog: [[at(-900, 0), maya ? 218 : 260, 0], [at(-200, 0), maya ? 231 : 264, 0], [at(-14, 0), maya ? 245 : 268, 1]] },
    plan: maya ? null : { id: 'sportive', start: at(-21, 0), at: at(-21, 9) },
    rhythm: maya ? { days: [60, 45, 60, 0, 60, 120, 540], run: true, swim: false, lean: 'punch', mode: 'build', objective: 'threshold', level: 'regular', start: at(-60, 0), at: at(-60, 9), event: { date: at(5, 0), kind: 'sportive', name: 'Downland Hundred' } } : null,
    swaps: maya ? { [key(-3)]: 'rh:endurance:45', [key(1)]: null, [key(2)]: 'own-steps' } : {}, feel: Object.fromEntries([0, -1, -2, -5].map((d, i) => [key(d), { sleep: i % 3, legs: 1, mood: 2 }])),
    workouts: maya ? [{ id: 'own-steps', sport: 'ride', kind: 'Threshold', name: 'Up the steps', about: 'Mine.', steps: [{ kind: 'warmup', secs: 600, from: .5, to: .7 }, { repeat: 4, steps: [{ kind: 'work', secs: 300, from: 1, to: 1 }, { kind: 'rest', secs: 180, from: .5, to: .5 }] }, { kind: 'cooldown', secs: 300, from: .6, to: .45 }] }] : [],
    prefs: { units: 'metric', examples: false, nights: 'garmin', maps: 'always', ...(maya ? { goal: { kind: 'wkg', value: 4.2, by: at(120, 0) } } : {}) } } });
  s.put(`well/${who}`, { garmin: Array.from({ length: maya ? 60 : 20 }, (_, i) => ({ day: day(-i), hrv: 58 + i % 9, hrv_lo: 50, hrv_hi: 75, rhr: 46 + i % 4, sleep: 25200 + i % 7 * 600, score: 74 + i % 15 })), ...(maya ? { health: Array.from({ length: 12 }, (_, i) => ({ day: day(-i), hrv: 61 + i % 5, rhr: 47, sleep: 26000 })) } : {}) });
  s.put(`times/${who}`, maya ? [{ day: day(3), start: at(3, 6, 30), stop: at(3, 7, 30), source: 'you' }] : []); s.put(`offers/${who}`, maya ? [{ id: 'of1', start: at(4, 8), stop: at(4, 10), sport: 'ride', name: 'Long loop', who: 'Tom', state: 'yes' }, { id: 'of2', start: at(6, 17, 30), stop: at(6, 18, 35), sport: 'ride', name: 'Usual ride', role: 'today', state: 'yes' }] : []);
  const asked = (n, d, feedback, id) => ({ id: hex(n), engine: 2, day: day(d), ftp: 245, objective: 'threshold', workout: { ...session(id), family: 'threshold', dose: 3 }, feedback, revision: feedback ? 1 : 0, created: at(d, 6) });
  s.put(`rhythm/${who}`, maya ? [asked(1, -17, { completion: 'completed', reason: 'none', effort: 7, at: at(-17, 12), activityId: 'i-packed' }, 'rh:threshold:60:3'), asked(2, -12, { completion: 'skipped', reason: 'fatigue', effort: 0, at: at(-12, 20) }, 'rh:sweet:60:3'), asked(3, 0, null, 'rh:threshold:60:3')] : []);
  s.put(`notify/${who}`, { fitness: { morning: maya }, chat: { messages: true } }); s.put(`rule/${who}`, maya ? 'suggest' : 'do'); s.put(`social/${who}`, { clubs: [{ id: 'c1', name: 'Southdown Riders', mine: 0, joined: 1, members: 14 }, ...(maya ? [{ id: 'c2', name: 'Lunch Loops', mine: 1, joined: 1, members: 5 }] : []), { id: 'c3', name: 'Somebody Else’s', mine: 0, joined: 0, members: 90 }], saved: maya ? 5 : 0 });
  if (maya) s.put(`library/${who}`, [{ key: ['bike', 'Time trial bike'], revision: 2, value: { position: 'aero', cda: .236, crr: .0034 } }, { key: ['prediction', at(-30, 7), 'Ten along the valley'], revision: 1, value: { savedAt: at(-32, 20), bike: 'Time trial bike', coords: [], distanceM: 16093, timeS: 1390, goalS: 1380, segments: [], cues: [], eventAt: at(-30, 7) } }, { key: ['result', at(-30, 7)], revision: 1, value: { actual: 1384, raceStart: at(-30, 7), review: 'Went off too hard.' } }]);
}
const LINE = Array.from({ length: 80 }, (_, i) => [.01 + .04 * Math.sin(i / 80 * 2 * Math.PI), 50.87 + .03 * (1 - Math.cos(i / 80 * 2 * Math.PI))].map((x) => Math.round(x * 1e5) / 1e5));
/** Four outings: one joined and in the calendar there, one joined and not, with its way round, one that's only listed, and one that's over. */
export function outings(s) {
  const now = s.now(), at = (d, h) => clock(now, d, h), of = (id, title, d, on, more = {}) => ({ id, title, place: 'Lewes station', start: at(d, 9), end: at(d, 12), sport: 'ride', club: 'c1', clubName: 'Southdown Riders', pace: 'steady', distance: 41000, ascent: 480, shape: null, description: 'A stop half way.', on, ...more });
  s.put('outings', [of('ev1', 'Beacon and back', 6, { maya: 'calendar', tom: 'yes' }), of('ev2', 'Sunday’s long one', 8, { maya: 'yes' }, { coords: LINE }), of('ev3', 'Not for her', 9, { tom: 'yes' }), of('ev4', 'Last week’s', -7, { maya: 'yes' })]);
}
export async function seed(s) {
  const now = s.now(); for (const who of ['maya', 'tom']) settle(s, who); outings(s); planned(s); const odd = unusual(now);
  for (const o of odd) await add(s, 'maya', o); for (const o of years(7, 1972 - odd.length, 6, now)) await add(s, 'maya', o); for (const o of years(11, 300, 1, now)) await add(s, 'tom', o);
  s.put('review/maya/g8801', { ver: 1, review: { workoutId: 'rh:endurance:45', effort: 4, notes: 'Legs were good.' } }); s.put('review/maya/i-packed', { ver: 2, review: { workoutId: 'rh:threshold:60:3', effort: 7, notes: '' } });
  return 'Maya has six years of rides, Tom has a year of them, and Ada has none. Maya and Tom each have a route planned.';
}
/** What somebody does there afterwards: a phone sends a ride it was holding, one's renamed, one's removed, the plan's changed, an outing's joined and another's called off. */
export async function later(s) {
  const now = s.now(), start = clock(now, 0, 6, 10) < now - HOUR ? clock(now, 0, 6, 10) : now - 2 * HOUR, me = s.get('me/maya'); await add(s, 'maya', { id: `i${start}`, start, secs: 2400, watts: 150, beats: 130, sport: 'ride', kind: 'fit', name: 'From the old phone' });
  alter(s, 'maya', 'g8801', { name: 'Ditchling, both ways' }); remove(s, 'maya', 's7702'); if (me) s.put('me/maya', { ver: me.ver + 1, data: { ...me.data, rhythm: { ...me.data.rhythm, mode: 'hold' } } });
  s.put('outings', (s.get('outings') ?? []).filter((e) => e.id !== 'ev2').map((e) => e.id === 'ev3' ? { ...e, on: { ...e.on, maya: 'yes' } } : e)); replanned(s); return 'Maya’s old phone sent a ride, one was renamed and one was removed, her plan changed, and she’s going to another outing. She saved her planned route again for later that morning, and Tom saved his with another way round.';
}
export function holds(s) {
  const out = {}; for (const [who, name] of [['maya', 'Maya’s'], ['tom', 'Tom’s'], ['ada', 'Ada’s']]) { const all = mine(s, who); out[`${name} activities`] = all.length; out[`${name} hours`] = Math.round(all.reduce((n, a) => n + (a.sum.moving ?? 0), 0) / 3600); out[`${name} usual ride there`] = s.get(`rule/${who}`) ?? 'quiet'; out[`${name} morning notice there`] = s.get(`notify/${who}`)?.fitness?.morning ? 'on' : 'off'; out[`${name} planned route`] = plannedFor(s, who); } return out;
}
