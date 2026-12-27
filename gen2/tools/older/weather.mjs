// The older InFlite's Weather, as an account has it: places, settings, and what it tells people of (1.0's _wxacct.js). Its
// notices, and the morning's, are reached from Today's page there too, which is what bringing the morning here asks.
// Maya has all of it, Tom has never opened it, and what's kept for Ada can't be read.
import { json, signedOut } from './index.mjs';

const EMPTY = { places: [], settings: null, notify: { places: [], brief: null, briefAt: '07:00', email: { warn: false, brief: false } } }, two = (n) => Math.round(n * 100) / 100, same = (a, b) => Math.abs(a.lat - b.lat) < .006 && Math.abs(a.lon - b.lon) < .006;
const clean = (s, most) => String(s ?? '').replace(/[\0-\x1f\x7f-\x9f]/g, '').trim().slice(0, most), point = (p) => Number.isFinite(p?.lat) && Number.isFinite(p?.lon) && Math.abs(p.lat) <= 90 && Math.abs(p.lon) <= 180;
const spot = (p) => point(p) ? { lat: two(p.lat), lon: two(p.lon), name: clean(p.name, 60) || 'Home' } : null;
/** What's sent, made safe as it does it: a place once, by where it is, and a notice only where something's on. */
function cleaned(d) {
  const by = new Map(); for (const p of Array.isArray(d.places) ? d.places : []) { const at = point(p) && `${p.lat.toFixed(2)},${p.lon.toFixed(2)}`; if (at && !by.has(at)) by.set(at, { name: clean(p.name, 60) || at.replace(',', ', '), region: clean(p.region, 80), lat: p.lat, lon: p.lon }); }
  const n = d.notify ?? {}, told = new Map(); for (const x of Array.isArray(n.places) ? n.places : []) { const p = spot(x); if (p && (x.rain || x.warn) && !told.has(`${p.lat},${p.lon}`)) told.set(`${p.lat},${p.lon}`, { ...p, ...x.gps ? { gps: true } : {}, rain: !!x.rain, warn: !!x.warn }); }
  return { places: [...by.values()], settings: d.settings && typeof d.settings === 'object' ? d.settings : {}, notify: { places: [...told.values()], brief: spot(n.brief), briefAt: /^\d\d:\d\d$/.test(n.briefAt) ? n.briefAt : '07:00', email: { warn: !!n.email?.warn, brief: !!n.email?.brief } } };
}
const recordOf = (s, who) => s.get(`${who}/kept`) ?? { ver: 0, data: EMPTY }, keep = (s, who, r, data) => { const now = { ver: r.ver + 1, data: { ...cleaned(data), ...r.data.iflDefaults ? { iflDefaults: r.data.iflDefaults } : {} } }; s.put(`${who}/kept`, now); return now; };
const morningOf = (s, who) => s.get(`${who}/morning`) ?? { on: false, at: 420, devices: 0, fitness: { on: 0, morning: true, at: null } };

/** Today's page of notices there: every app's, of which Weather's and the morning's are real, and the rest are as they'd be for someone who's never touched them. */
function told(s, who) {
  const { data: { places, notify: n, settings } } = recordOf(s, who), m = morningOf(s, who), zones = settings?.solar?.zones?.length ?? 0, on = [...places, ...n.places.filter((q) => !places.some((p) => same(p, q)))].map((p) => { const q = n.places.find((x) => same(x, p)); return { name: p.name, lat: p.lat, lon: p.lon, rain: !!q?.rain, warn: !!q?.warn }; });
  return { quiet: { on: false, from: 1320, to: 420, tz: 'Europe/London' }, emailOk: true, account: { fixed: true }, weather: { on: (s.get(`${who}/devices`) ?? []).length, places: on, brief: n.brief, briefAt: n.briefAt, email: n.email, solar: zones ? { alert: !!settings.solar.alert, zones } : null }, fitness: m.fitness, markets: { on: 0, off: false, wrap: true, alerts: [] }, mail: null, today: { on: m.on, at: m.at, devices: m.devices, lines: { weather: true, fitness: true, chat: true, markets: true } } };
}
async function tell(s, who, b) {
  const m = morningOf(s, who), r = recordOf(s, who), w = b.weather;
  if (b.fitness) m.fitness = { ...m.fitness, ...'morning' in b.fitness ? { morning: !!b.fitness.morning } : {}, ...'at' in b.fitness ? { at: b.fitness.at } : {} }; if (b.today) Object.assign(m, 'on' in b.today ? { on: !!b.today.on } : {}, 'at' in b.today ? { at: b.today.at } : {}); if (b.fitness || b.today) s.put(`${who}/morning`, m);
  if (w) { const n = structuredClone(r.data.notify); if (w.place) n.places = [...n.places.filter((q) => !same(q, w.place)), { ...n.places.find((q) => same(q, w.place)), ...w.place }]; for (const k of ['brief', 'briefAt']) if (k in w) n[k] = w[k]; n.email = { ...n.email, ...w.email }; keep(s, who, r, { ...r.data, notify: n, ...typeof w.solar === 'boolean' && r.data.settings?.solar ? { settings: { ...r.data.settings, solar: { ...r.data.settings.solar, alert: w.solar } } } : {} }); }
  return told(s, who);
}

export const ways = { list: 'gives something that isn’t a list of places', none: 'says there are no places' };
export async function answers(r, s) {
  const { pathname: path } = new URL(r.url), p = s.who(r), at = `${r.method} ${path}`;
  switch (at) {
    case 'GET /api/weather/me': {
      if (!p) return json({ signedIn: false }); const { ver, data } = recordOf(s, p.who), as = s.wrong('list') ? { places: { sorry: true } } : s.wrong('none') ? { places: [], settings: null } : {};
      return json({ signedIn: true, id: p.id, name: p.name, handle: p.handle, email: p.email, emailOk: true, photoAt: null, ver, data: { ...data, ...as }, devices: s.get(`${p.who}/devices`) ?? [] });
    }
    case 'PUT /api/weather/me': {
      if (!p) return signedOut(); const b = await r.json(); if (b.owner !== undefined && b.owner !== p.id) return json({ error: 'Your account has changed. Reopen Weather.' }, 401); if (!b.data || typeof b.data !== 'object') return json({ error: 'Bad request.' }, 400);
      if (cleaned(b.data).notify.places.length > 12) return json({ error: 'Notifications can be on for 12 places at most.' }, 400);
      const was = recordOf(s, p.who); return b.base === was.ver ? json(keep(s, p.who, was, b.data)) : json({ conflict: true, ...was }, 409);
    }
    case 'GET /api/account/today/notify': return p ? json(told(s, p.who)) : signedOut();
    case 'PATCH /api/account/today/notify': { if (!p) return signedOut(); const b = await r.json(); return Object.keys(b).every((k) => ['weather', 'fitness', 'today'].includes(k)) ? json(await tell(s, p.who, b)) : null; }
    case 'GET /api/account/today/morning': { if (!p) return signedOut(); const { on, at: time, devices } = morningOf(s, p.who); return json({ on, at: time, devices }); }
    default: return null;
  }
}

const LONG = 'The far end of the old allotments, behind the chapel, Upton';
/** Two are within a kilometre of each other, one has nearly all the name there's room for, one is at the date line, and one has no name. (Save Whitby in InFlite 2 first, and neither of the two comes) */
export const PLACES = [
  { name: 'Lewes', region: 'East Sussex, England', lat: 50.8739, lon: .0088 }, { name: 'Whitby', region: 'North Yorkshire, England', lat: 54.4858, lon: -.6206 }, { name: 'Whitby harbour', region: 'North Yorkshire, England', lat: 54.4901, lon: -.6131 },
  { name: LONG, region: 'Powys, Wales', lat: 52.2418, lon: -3.3783 }, { name: 'Taveuni', region: 'Northern, Fiji', lat: -16.8, lon: 179.999 }, { name: '', region: '', lat: 56.6826, lon: -5.1023 },
];
const limits = { tmin: 6, tmax: 16, windMin: 0, windMax: 25, gustMax: 45, rain: 'dry', hours: 1, from: 6, to: 21 }, act = (id, name, on, more = {}) => ({ id, on, name, ...limits, ...more });
/** °F with mph, which only some choose, and four outings, one with limits of her own. */
const SETTINGS = {
  temp: 'f', wind: 'mph', precip: 'mm', pressure: 'hpa', clock: '24', glass: 'full', tune: true, commute: { on: false }, extras: { laundry: true, stars: false, sunset: true }, layout: { order: ['hours', 'days', 'radar'] },
  activities: [act('run', 'Run', true), act('walk', 'Walk', true), act('cycle', 'Ride', true, { windMax: 18 }), act('swim', 'Swim', true, { tmin: 15 }), act('golf', 'Golf', false)],
  solar: { on: true, alert: true, zones: [{ id: 'z1', name: 'Roof', lat: 50.8739, lon: .0088, place: 'Lewes', faces: 'S', pitch: 35, kw: 3.6 }, { id: 'z2', name: 'Shed', lat: 50.8739, lon: .0088, place: 'Lewes', faces: 'W', pitch: 20, kw: 1.2 }] },
};
export function seed(s) {
  const [lewes, whitby] = PLACES, phone = [{ id: 'maya-phone', label: 'Phone' }];
  s.put('maya/kept', { ver: 7, data: { ...cleaned({ places: PLACES, settings: SETTINGS, notify: { places: [{ ...lewes, rain: true, warn: true }, { ...whitby, rain: false, warn: true }], brief: lewes, briefAt: '06:45', email: { warn: true, brief: true } } }), iflDefaults: { places: 1 } } }); s.put('maya/devices', phone); s.put('maya/morning', { on: false, at: 420, devices: 0, fitness: { on: 0, morning: true, at: null } });
  // (what it answers when what it keeps for someone can't be read)
  s.put('ada/kept', { ver: 3, data: EMPTY });
  return 'six places for Maya, with rain and warnings on for two; nothing for Tom; and for Ada, what can’t be read';
}
/** She saves one more on her phone, and says rain matters there. */
export function later(s) {
  const r = recordOf(s, 'maya'), one = { name: 'Keswick', region: 'Cumbria, England', lat: 54.6013, lon: -3.1347 }, d = structuredClone(r.data); d.places.push(one); d.notify.places.push({ ...one, rain: true, warn: false }); keep(s, 'maya', r, d); return 'Maya saves Keswick, and asks to be told of rain there';
}
export function holds(s) { const { data: { places, notify: n } } = recordOf(s, 'maya'); return { 'Maya’s places': places.length, 'Rain told of at': n.places.filter((p) => p.rain).length, 'Warnings told of at': n.places.filter((p) => p.warn).length, 'Her morning there': n.brief ? n.briefAt : 'off' }; }
