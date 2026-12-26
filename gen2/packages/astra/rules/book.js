// A career, as it's kept: made so that every device they ride on can write it with no connection, and any two can be joined in any order, any number of times.
// Each device writes only its own totals, which only grow, so nothing here is ever a sum of a sum. The engine reads and writes a flat book, as it always
// has: bookOf makes it that, and bookFrom takes what's grown in it since.
const FEW = 120, SEEN = 128, DEVICES = 300;
/** The stages of each journey, in order: which of two is further on goes by it. (The engine's grandCrossing and summitsTour, which are a world to load) */
const PLACES = ['aurelia', 'vittore', 'dolomira', 'val', 'eternel', 'argent', 'verde', 'nordfjord', 'skeld', 'downs', 'lowlands', 'isles', 'roja', 'sol', 'nieve', 'lua'];
/** The road to ride each week, in turn: its `challenge` */
const WEEKLY = ['lake', 'summit4', 'pass0', 'pass6', 'summit1', 'pass5', 'summit3'];
export const journeyStages = { grand: PLACES.map((p) => `${p}-crossing`), skyline: PLACES.map((p) => `${p}-skyline`) };

const OLDER = 'older', LATE = ['effort', 'rating', 'form', 'tourStrength', 'club', 'virtualResults'], LISTS = ['roads', 'peaks', 'honours'], PLACED = ['regions', 'roads', 'peaks'];
/** What a device counts, and what the engine calls it. */
const TOTALS = { rides: 'rides', metres: 'distance', climb: 'gain', races: 'races', wins: 'wins' }, YEARLY = { rides: 'rides', metres: 'metres', seconds: 'seconds', climb: 'ascent' };
const record = (v) => !!v && typeof v === 'object' && !Array.isArray(v), of = (v) => record(v) ? v : {}, list = (v) => Array.isArray(v) ? v : [], num = (v) => typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0, tenth = (n) => Math.round(n * 10) / 10;
const from = (o, k) => record(o) && Object.hasOwn(o, k) ? o[k] : undefined, keys = (...all) => [...new Set(all.flatMap((o) => Object.keys(of(o))))].filter((k) => k !== '__proto__').sort();
/** What two have between them, each by `join`, always in one order, so that the same career is the same text. What `join` finds nothing right in is left out. */
const both = (a, b, join) => { const out = {}; for (const k of keys(a, b)) { const v = join(from(a, k), from(b, k), k); if (v !== undefined) out[k] = v; } return out; };
const larger = (a, b) => both(a, b, (x, y) => Math.max(num(x), num(y))), lines = (...all) => [...new Set(all.flatMap(list).filter((x) => typeof x === 'string'))].sort();
/** The better of two, by `score`. (Two as good as each other are chosen between by what they say, so that it doesn't matter which came first) */
const best = (a, b, right, score) => { const x = right(a), y = right(b); if (!x || !y) return x ? a : y ? b : undefined; const d = score(a) - score(b); return d > 0 || !d && JSON.stringify(a) >= JSON.stringify(b) ? a : b; };

const timed = (c) => record(c) && num(c.seconds) > 0 && Array.isArray(c.trace), further = (k) => (j) => j.done ? Infinity : journeyStages[k].indexOf(j.route) * 1e9 + num(j.progress);
const met = (e) => Array.isArray(e) && ['string', 'number'].includes(typeof e[0]) && e.slice(1, 4).every((n) => Number.isSafeInteger(n) && n >= 0) && e.length === 4;
const encounters = (a, b) => { const all = new Map(); for (const e of [...list(a), ...list(b)]) if (met(e)) { const was = all.get(e[0]) ?? e; all.set(e[0], [e[0], ...[1, 2, 3].map((i) => Math.max(e[i], was[i]))]); } return [...all.values()].sort((x, y) => x[2] - y[2] || (String(x[0]) < String(y[0]) ? -1 : 1)); };
const counts = (a, b) => both(a, b, (x, y) => ({ ...Object.fromEntries(Object.keys(TOTALS).map((k) => [k, Math.max(num(x?.[k]), num(y?.[k]))])), years: both(x?.years, y?.years, larger) }));
const seen = (x, y) => record(x) || record(y) ? { longest: Math.max(num(x?.longest), num(y?.longest)), days: [...new Set([...list(x?.days), ...list(y?.days)].filter(Number.isInteger))].sort((m, n) => m - n), ...Object.fromEntries(PLACED.map((k) => [k, lines(x?.[k], y?.[k])])) } : undefined;

export const emptyBody = () => joinBooks({ v: 1, by: {} }, { v: 1, by: {} });
/** Whether it's a career at all. What's wrong further in than this is only left out, by whatever reads it. */
export const validBook = (b) => record(b) && b.v === 1 && record(b.by) && Object.keys(b.by).length <= DEVICES && Object.values(b.by).every((d) => record(d) && Object.keys(TOTALS).every((k) => d[k] === undefined || typeof d[k] === 'number' && d[k] >= 0 && d[k] <= 1e12))
  && ['climbs', 'years', 'weeks', 'journeys', 'late'].every((k) => b[k] === undefined || record(b[k])) && [...LISTS, 'tour', 'encounters'].every((k) => b[k] === undefined || Array.isArray(b[k]));

/** Two whole careers as one. The order doesn't matter, and joining what's been joined already changes nothing. */
export function joinBooks(a, b) {
  return { v: 1, by: counts(a.by, b.by), ...Object.fromEntries(LISTS.map((k) => [k, lines(a[k], b[k])])), weeks: both(a.weeks, b.weeks, (x, y) => best(x, y, (v) => typeof v === 'string', () => 0)),
    climbs: both(a.climbs, b.climbs, (x, y) => best(x, y, timed, (c) => -c.seconds)), years: both(a.years, b.years, seen), tour: best(list(a.tour), list(b.tour), () => true, (t) => t.length),
    journeys: both(a.journeys, b.journeys, (x, y, k) => Object.hasOwn(journeyStages, k) ? best(x, y, record, further(k)) : undefined), encounters: encounters(a.encounters, b.encounters), late: best(of(a.late), of(b.late), () => true, (l) => num(l.at)) };
}

/** A climb's own way up it, with fewer points, and its ends as they were. */
const thin = (c) => { if (!timed(c) || c.trace.length <= FEW) return c; const last = c.trace.length - 1; return { ...c, trace: Array.from({ length: FEW }, (_, i) => c.trace[Math.round(i * last / (FEW - 1))]) }; };
/** The engine's own book: every device added up, and their best times, which are kept apart. */
export function bookOf(body, times) {
  const each = Object.values(of(body.by)), sum = (rows, k) => tenth(rows.reduce((n, d) => n + num(d?.[k]), 0)), years = {}, late = of(body.late);
  for (const y of keys(body.years, ...each.map((d) => d.years))) { const rows = each.map((d) => d.years?.[y]), is = seen(from(body.years, y), {}); years[y] = { ...Object.fromEntries(Object.entries(YEARLY).map(([k, name]) => [name, sum(rows, k)])), ...is }; }
  const flat = { records: Object.fromEntries(Object.entries(of(times)).map(([k, { seconds, trace, when }]) => [k, { seconds, trace, when }])), roads: list(body.roads), peaks: list(body.peaks), weeks: of(body.weeks), distance: sum(each, 'metres'), gain: sum(each, 'climb'), rides: sum(each, 'rides') };
  // (what there's none of isn't there, which is how the engine knows)
  const more = { races: sum(each, 'races'), wins: sum(each, 'wins'), honours: list(body.honours), climbs: of(body.climbs), years, tour: list(body.tour), journeys: of(body.journeys), encounters: list(body.encounters).slice(-SEEN), ...Object.fromEntries(LATE.map((k) => [k, late[k]])) };
  for (const [k, v] of Object.entries(more)) if (typeof v === 'object' && v ? Object.keys(v).length : v) flat[k] = v;
  return structuredClone(flat);
}

/** What the engine's done to the book it was `given`: what's grown is this device's own, and the rest is joined. `times` is the best ones that are new, or faster than they were. */
export function bookFrom(body, given, next, { device, at }) {
  const grown = (now, was, names) => Object.fromEntries(Object.entries(names).map(([k, name]) => [k, Math.max(0, num(now?.[name]) - num(was?.[name]))])), more = grown(next, given, TOTALS);
  const yearly = both(next.years, {}, (now, _, y) => { const g = grown(now, from(given.years, y), YEARLY); return Object.values(g).some(Boolean) ? g : undefined; }), mine = of(from(body.by, device));
  const add = (was, by) => Object.fromEntries(Object.entries(by).map(([k, n]) => [k, tenth(num(was?.[k]) + n)])), changed = LATE.some((k) => JSON.stringify(next[k]) !== JSON.stringify(given[k]));
  const by = Object.values(more).some(Boolean) || Object.keys(yearly).length ? { [device]: { ...add(mine, more), years: { ...of(mine.years), ...both(yearly, {}, (g, _, y) => add(from(mine.years, y), g)) } } } : {};
  const late = changed ? { late: { at: Math.max(at, num(body.late?.at) + 1), ...Object.fromEntries(LATE.filter((k) => next[k] !== undefined).map((k) => [k, next[k]])) } } : {};
  const times = Object.fromEntries(Object.entries(of(next.records)).filter(([k, r]) => timed(r) && !(num(from(given.records, k)?.seconds) && given.records[k].seconds <= r.seconds)));
  return { body: joinBooks(body, structuredClone({ v: 1, by, ...Object.fromEntries([...LISTS, 'weeks', 'years', 'tour', 'journeys', 'encounters'].map((k) => [k, next[k]])), climbs: both(next.climbs, {}, thin), ...late })), times };
}
/** A whole flat book that InFlite 1.0 kept, as one entry that's the same on every device it's brought over from. */
export const olderBook = (flat) => bookFrom(emptyBody(), { records: {} }, flat, { device: OLDER, at: 1 });

/** The book with a ride added that was paused and is being kept as it is, with no engine open to do it: what the engine counts for any ride (its scoreRide and recordJourney), and how far they've got on
 *  a journey. Not races, which the engine has to run to the end, nor a whole road of the continent's ridden outside a journey, as how long each is only the engine knows. */
export function rideIn(flat, world, date) {
  const book = structuredClone(flat), w = of(world), a = of(w.attempt), metres = num(w.metres), climb = num(w.ascent); if (metres < 1) return book;
  book.distance = num(book.distance) + metres; book.gain = num(book.gain) + climb; book.rides = num(book.rides) + 1; book.roads = lines(book.roads, a.roads); book.peaks = lines(book.peaks, a.peaks);
  if (!a.assisted) book.climbs = both(book.climbs, a.climbs, (x, y) => best(x, y, timed, (c) => -c.seconds));
  if (!a.assisted && typeof a.key === 'string' && num(a.finish) && Array.isArray(a.trace) && !(from(book.records, a.key)?.seconds <= a.finish)) book.records = { ...book.records, [a.key]: { seconds: a.finish, trace: a.trace, when: date.getTime() } };
  if (!a.assisted && num(a.finish)) { const week = Math.floor((date.getTime() + 3 * 864e5) / 6048e5), key = WEEKLY[week % 7]; if (a.key === key) book.weeks = { ...of(book.weeks), [week]: key }; }
  if (num(w.seconds) > 180 && num(w.joules)) { const mean = Math.min(575, Math.max(35, w.joules / w.seconds)); book.effort = num(book.effort) ? book.effort + (mean - book.effort) * .25 : mean; }
  // (only the stage they're at, on from where they'd got to: one that was finished on another device since isn't gone back to)
  const j = of(w.expedition), stages = from(journeyStages, j.id) ?? [], got = of(from(book.journeys, j.id)), i = got.done ? stages.length : Math.max(0, stages.indexOf(got.route)), before = got.route === j.route ? num(got.progress) : 0, on = stages[i] !== undefined && stages[i] === j.route && j.progress >= before && j.progress <= before + metres + .05;
  if (on) book.journeys = { ...book.journeys, [j.id]: j.finish ? { route: stages[i + 1], progress: 0, done: i + 1 === stages.length } : { route: j.route, progress: j.progress } };
  const y = String(date.getFullYear()), was = of(from(book.years, y)); book.years = { ...book.years, [y]: { ...seen(was, { longest: metres, days: [date.getMonth() * 32 + date.getDate()], regions: w.explored?.regions, peaks: w.explored?.peaks, roads: on && j.finish ? [j.route] : [] }), metres: num(was.metres) + metres, ascent: num(was.ascent) + climb, seconds: num(was.seconds) + num(w.seconds), rides: num(was.rides) + 1 } };
  return book;
}
