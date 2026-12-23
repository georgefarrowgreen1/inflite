// The one route each of them has planned in the older Fitness, as it keeps it. ./fitness.mjs answers with these: they're part of what
// it is there, and come across with it. The ways themselves are over the practice router's made-up roads, so nobody has been along one.
//   Maya: by eight places and home again, with a name that has an accent and what looks like a tag in it, for the day after tomorrow
//   Tom:  a loop of about 48 km, on the next Saturday       Ada: none
import { plan } from './router.mjs';
import { clock, dayOf } from './rides.mjs';

const json = (body) => Response.json(body, { headers: { 'cache-control': 'no-store' } }), START = [-2.359, 51.3811], rad = Math.PI / 180, R = 6371000;
const metres = (a, b) => 2 * R * Math.asin(Math.sqrt(Math.sin((b[1] - a[1]) * rad / 2) ** 2 + Math.cos(a[1] * rad) * Math.cos(b[1] * rad) * Math.sin((b[0] - a[0]) * rad / 2) ** 2));
/** A loop of about 48 km from the start, as the router draws it. `lean`: which way it goes out. */
const round = (profile, lean) => plan({ profile, points: [START, ...[20, 80, 140].map((a, i) => [START[0] + Math.sin((a + lean) * rad) * (i === 1 ? .168 : .109), START[1] + Math.cos((a + lean) * rad) * (i === 1 ? .105 : .068)]), START] })[0].features[0].geometry.coordinates;

/** One as it's kept. What it says of itself is worked out from its line, as it is there. */
function route(coords, more) {
  let far = 0, up = 0, low = coords[0][2]; coords.forEach((c, i) => { if (i) far += metres(coords[i - 1], c); if (c[2] !== null && Math.abs(c[2] - low) >= 3) { up += Math.max(0, c[2] - low); low = c[2]; } });
  return { roadPreference: 'main', avoidUnpaved: more.surface === 'road', id: 'r-practice-loop', name: 'Cycling loop', start: START, coords, metres: Math.round(far), ascent: coords[0][2] === null ? null : Math.round(up), snap: Math.round(metres(START, coords[0])), provider: 'BRouter / OpenStreetMap', generatedAt: 1, ...more };
}
const byPlaces = (coords) => { const at = Array.from({ length: 8 }, (_, i) => Math.round((i + 1) * coords.length / 9)); return { id: 'r-practice-places', name: 'Café <b>ride</b>', source: 'map-pins', pins: at.map((i) => [Math.round((coords[i][0] + .0003) * 1e6) / 1e6, coords[i][1]]), pinIndices: at, returnToStart: true }; };
/** Every kind there can be, for the tests as much as for these three. `gap` is one the older Fitness wouldn't have kept, but might have before it looked. */
export function plans(now) {
  const day = (d) => dayOf(clock(now, d, 12)), on = (d, time, version, r) => ({ route: r, day: day(d), time, tz: 'Europe/London', version }), sat = (6 - new Date(clock(now, 0, 12)).getUTCDay() + 7) % 7 || 7;
  const road = round('road-paved', 0), gravel = round('gravel', 10), other = round('road-paved', 170), long = { surface: 'road', targetMetres: 48000 }, loop = on(sat, '08:00', 'practice-1', route(road, long)), places = on(2, '09:30', 'practice-1', route(gravel, { surface: 'gravel', ...byPlaces(gravel) }));
  return {
    loop, places,
    /** nothing's known of its hills */ flat: on(4, '07:15', 'practice-1', route(road.map(([x, y]) => [x, y, null]), { ...long, roadPreference: 'quiet', id: 'r-practice-flat', name: 'By the canal' })),
    /** its day has been */ gone: on(-3, '09:00', 'practice-1', route(road, { ...long, id: 'r-practice-gone' })),
    /** a stretch of it's missing */ gap: on(3, '09:00', 'practice-1', route([...road.slice(0, 60), ...road.slice(60).map(([x, y, h]) => [x + .06, y, h])], { surface: 'road', id: 'r-practice-gap' })),
    /** saved again there, for later that morning, and nothing else about it */ moved: { ...places, time: '10:15', version: 'practice-2' },
    /** and with another way round under the same name */ another: { ...loop, route: route(other, long), version: 'practice-2' },
  };
}

/** What's asked of it: only what's planned. Null for anything else. */
export function routes(request, s, who) {
  if (request.method !== 'GET' || new URL(request.url).pathname !== '/api/fitness/routes/plan') return null; const p = s.get(`plan/${who}`) ?? null;
  return json({ plan: p && s.wrong('gap') ? { ...plans(s.now()).gap, version: p.version } : p, canTimeTrial: !!s.get(`library/${who}`) });
}
/** Fills it for the two who have one. */
export function planned(s) { const all = plans(s.now()); s.put('plan/maya', all.places); s.put('plan/tom', all.loop); }
/** Each saves theirs again: hers for later that morning, and his another way round. */
export function replanned(s) { const all = plans(s.now()); if (s.get('plan/maya')) s.put('plan/maya', { ...s.get('plan/maya'), time: all.moved.time, version: all.moved.version }); if (s.get('plan/tom')) s.put('plan/tom', { ...all.another, day: s.get('plan/tom').day }); }
/** What's planned, in a few words, to look at beside what came across. */
export const plannedFor = (s, who) => { const p = s.get(`plan/${who}`); return p ? `${p.day} at ${p.time}, ${(p.route.metres / 1000).toFixed(1)} km` : 'none'; };
