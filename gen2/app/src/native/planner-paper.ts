// Planning a route, as the app's own page for it shows it (ios/Native/Pages/PlannerPage.swift): what the planner's in the middle of (../screens/fitness/routes/planning.ts), in the web's own
// words. The map is the page. What's wanted most is at its foot, and everything else is under that, for when it's pulled up. Pure, so that each state of it is tested.
import { heightAt } from '@inflite/fit/route/climb.ts';
import { encode, simpler } from '@inflite/fit/route/line.ts';
import type { By, RouteWay, Stop } from '@inflite/fit/route/route.ts';
import { count, distance, height, lengthName, longWay } from '../parts/words.ts';
import { climbName, climbSaid, groundSaid, landOf, longest, madeSaid, roadsSaid, whereSaid } from '../screens/fitness/route.ts';
import { called, keyOf, labelOf, may, rowsOf, type Draft, type Place } from '../screens/fitness/routes/draft.ts';
import type { Planning } from '../screens/fitness/routes/planning.ts';
import type { Act, Chart, Paper, Part, Row } from './paper.ts';
import type { Planner } from './parts-planner.ts';
import { routeCells } from './record-paper.ts';

/** `here`: the land was pressed, and they haven't said what for. `find`: what's typed, and what it came to. `spot`: a climb that was pressed. `long`: how far, as it's being typed. */
export interface Extra { map: { label: string } & Chart; online: boolean; find: Planner['find']; here?: { near?: string }; stop?: { stop: Stop; on: boolean; full: boolean }; spot?: { to: number; n: number }; long?: string }
export type Plan = Omit<Planning, 'does' | 'chart'>;
const tenth = (n: number) => Math.round(n * 10) / 10, LOOKS = 48;

/** Its hills, and what's said of a finger's place along them. */
export function hillsOf(way: RouteWay | null, spot?: Extra['spot']): Planner['hills'] {
  const land = way && landOf(way), h = way?.heights; if (!way || !land || !h) return undefined; const many = Math.min(160, h.length), all = way.distance;
  const spots = Array.from({ length: LOOKS + 1 }, (_, i) => { const m = i / LOOKS * all, p = land.points[land.indexAt(m)]!, c = land.climbs.findIndex((x) => m >= x.from && m <= x.to), on = c >= 0 ? `Climb ${c + 1}, ${climbName(land.climbs[c]!)}` : land.pieces?.find((x) => land.indexAt(m) >= x.from && land.indexAt(m) <= x.to)?.label; return { far: `${p.at} in`, high: p.said ?? '', ...(on ? { on } : {}) }; });
  return { line: encode(simpler(way.line, 8)), heights: Array.from({ length: many }, (_, i) => tenth(heightAt(h, 1, i / (many - 1)))), says: land.summary, spots, ...(spot ? { at: spot } : {}) };
}
/** The next one up from here in how much it climbs, and from the hilliest, the flattest. Nothing where there's only one, or they're the same. */
export function hillier(p: Pick<Plan, 'found'>): { to: number; label: 'Hillier' | 'Flatter' } | null {
  const f = p.found; if (!f || f.ways.length < 2) return null; const up = (i: number) => (f.ways[i]!.climb ?? 0) / Math.max(1, f.ways[i]!.distance), all = f.ways.map((_, i) => i).sort((a, b) => up(a) - up(b)), at = all.indexOf(f.pick), next = all.slice(at + 1).find((i) => up(i) > up(f.pick)), least = all[0]!;
  return next !== undefined ? { to: next, label: 'Hillier' } : up(least) < up(f.pick) ? { to: least, label: 'Flatter' } : null;
}
const kmOf = (metres: number) => { const n = metres / longWay().metres; return n < 10 ? tenth(n) : Math.round(n); };
const short = () => distance(longWay().metres * 5).split(' ')[1]!;

/** What there is to press at its foot. */
function footOf(p: Plan, online: boolean): Act[] {
  const d = p.draft, loop = d.sort === 'loop', key = keyOf(d), at = !!d.places.length;
  if (!p.right) { if (!at) return [{ id: 'locate', label: 'Where I am', glyph: 'locate' }]; if (!loop && d.places.length < 2) return []; const off = !key || !online || !!p.busy; return p.shown && p.busy ? [{ id: 'save', label: saveOf(p), kind: 'go', off: true }] : [{ id: 'ask', label: loop ? 'Find a loop' : 'Find the way', kind: 'go', ...(off ? { off: true } : {}) }]; }
  const h = loop ? hillier(p) : null, off = p.busy ? { off: true } : {}, other: Act = h ? { id: 'hillier', label: h.label, ...off } : loop ? { id: 'others', label: 'Try others', ...(online ? off : { off: true }) } : { id: 'turn', label: 'Other way', ...(online ? off : { off: true }) };
  return p.newer ? [{ id: 'save', label: 'Replace it with yours', ...off }, { id: 'another', label: 'Keep as another', kind: 'go', ...off }] : [other, { id: 'save', label: saveOf(p), kind: 'go', ...off }];
}
export const saveOf = (p: Pick<Plan, 'change' | 'ride'>) => p.change ? 'Keep the change' : p.ride ? p.ride.sport === 'ride' ? 'Use it for this ride' : 'Use it for this session' : 'Save this one';

/** What's been picked on the map: a place it goes through, somewhere to stop, or only a spot. */
function cardOf(p: Plan, x: Extra): Planner['card'] {
  const d = p.draft; if (x.here) return { title: x.here.near ? `Near ${x.here.near}` : 'Here', acts: [{ id: 'here:start', label: 'Start here' }, { id: 'here:to', label: 'Go here' }] };
  const i = d.places.findIndex((q) => q.id === p.picked), one = d.places[i], row = one && rowsOf(d, p.found, p.no).find((r) => r.id === one.id);
  if (one && row) { const n = d.places.length, to = d.sort === 'to'; return { title: labelOf(one), ...(row.wrong ? { detail: row.wrong, bad: true as const } : row.detail ? { detail: row.detail } : {}), acts: [{ id: `out:${one.id}`, label: 'Take it out' }, ...(to && i > 0 ? [{ id: `first:${one.id}`, label: 'Make this the start' }] : []), ...(to && i > 0 ? [{ id: `up:${one.id}`, label: 'Sooner', glyph: 'up', small: true }] : []), ...(to && i < n - 1 ? [{ id: `down:${one.id}`, label: 'Later', glyph: 'fell', small: true }] : [])] }; }
  if (x.stop) { const { stop, on, full } = x.stop; return { title: stop.label || 'Somewhere to stop', detail: whereSaid(stop), acts: [...(p.right ? [{ id: 'stop:through', label: 'Go through it' }] : []), on ? { id: 'stop:out', label: 'Take it out' } : { id: 'stop:add', label: 'Add it as a stop', ...(full ? { off: true } : {}) }] }; }
  return undefined;
}
/** What's to be said, the most pressing first: why there's no route, no connection, then what's worth knowing. */
function noteOf(p: Plan, online: boolean): Planner['note'] {
  if (p.note) return { text: p.note, acts: [{ id: 'hush', label: 'Close', glyph: 'close', small: true }] };
  if (p.no) { const i = p.draft.places.findIndex((q) => q.id === p.no!.place); return { text: `${i < 0 ? '' : i ? `Place ${i}: ` : 'The start: '}${p.no.say}`, bad: true, ...(p.no.again ? { acts: [{ id: 'again', label: 'Try again', ...(online ? {} : { off: true }) }] } : {}) }; }
  if (!online) return { text: 'Planning a route needs a connection. Your places are kept here.' };
  if (p.newer) return { text: 'This route has been changed since you began. Keep yours as another, and you’ll have both.' };
  if (p.why && !p.before) return { text: `${p.why} What you plan here is kept as another.` };
  if (p.file && !p.before) return { text: 'This came from a file. Changing it plans it again, so it may take other roads.' };
  return p.tip && !p.busy ? { text: p.tip } : undefined;
}
const placeName = (q: Place) => labelOf(q).replace(/^(On|Where) /, (m) => m.toLowerCase());
/** What it goes through, in a line. */
const throughOf = (d: Draft): Planner['through'] => { const [, ...rest] = d.places, last = rest.at(-1); if (!last) return undefined; return { title: d.back ? `${count(rest.length, 'place')}, and back to the start` : rest.length > 1 ? `Through ${count(rest.length, 'place')}` : `To ${placeName(last)}`, detail: d.places.map(labelOf).slice(0, 4).join(', ') + (d.places.length > 4 ? ` and ${d.places.length - 4} more` : '') }; };

export function plannerOf(p: Plan, x: Extra): Planner {
  const d = p.draft, loop = d.sort === 'loop', start = d.places[0], w = p.shown && p.found ? p.found.ways[p.found.pick] : undefined, card = cardOf(p, x), note = card || p.busy && !p.no && !p.note ? undefined : noteOf(p, x.online), hills = p.shown ? hillsOf(p.way, x.spot) : undefined, { size: _, foot: _f, acts: _a, chip: _c, cursor: _u, ...map } = x.map;
  const lead = w ? undefined : !start ? { title: 'Where do you want to start?', text: 'Find it by name, or press the map.' } : loop ? { title: start.label && !start.here ? `A loop from ${start.label}` : 'A loop from here' } : d.places.length < 2 ? { title: 'Where to?', text: 'Find it by name, or press the map.' } : { title: called({ ...d, back: false }, 0).replace(/, 0 \w+$/, '') };
  return { map, find: x.find, ...(hills ? { hills } : {}), figs: w ? routeCells(w.distance, w.climb, p.minutes(w)) : [], ...(w && !p.right ? { stale: true as const } : {}), ...(lead ? { lead } : {}),
    ...(loop && start ? { far: { label: 'How far', value: kmOf(d.metres ?? w?.distance ?? 30_000), from: 1, to: longest(), unit: longWay().many, says: `About # ${short()}`, ...(p.about ? { hint: p.about } : {}) } } : {}), ...(!loop && throughOf(d) ? { through: throughOf(d)! } : {}), acts: footOf(p, x.online),
    ...(card ? { card } : note ? { note } : {}), ...(p.busy ? { busy: { text: p.busy.waking ? 'The route planner is starting up. This can take half a minute.' : p.busy.loop ? 'Trying loops' : 'Finding the way', ...(p.busy.loop || p.busy.waking ? { stop: { id: 'halt', label: 'Stop' } } : {}) } } : {}),
    ...(p.after ? { tools: [{ id: 'redo', label: 'Redo', glyph: 'redo' }] } : {}), more: 'Everything else for this plan' };
}

/** Everything else the planner can do, under what's at its foot. */
export function restOf(p: Plan, x: Extra): Part[] {
  const d = p.draft, loop = d.sort === 'loop', places = rowsOf(d, p.found, p.no), room = loop || may(d), ways = loop && p.shown && p.found ? p.found.ways : [], land = p.shown && p.way ? landOf(p.way) : null, kept = p.right ? p.kept : null, sorts = d.by === 'road' || d.by === 'quiet', parts: Part[] = [];
  parts.push({ id: 'sort', k: 'choose', label: 'What sort', items: [{ id: 'loop', label: 'A loop' }, { id: 'to', label: 'To a place' }], on: d.sort });
  if (ways.length) parts.push({ id: 'ways', k: 'list', title: ways.length > 1 ? `${['', '', 'Two', 'Three'][ways.length]} ways round` : 'One way round', rows: ways.map((w, i): Row => ({ id: `way:${i}`, title: w.name ?? (ways.length > 1 ? `Way ${i + 1}` : 'This one'), detail: `${distance(w.distance)}${w.climb === null ? '' : `, ${height(w.climb)} up`}`, end: lengthName(p.minutes(w)), press: `way:${i}`, chosen: i === p.found!.pick })), end: { id: 'others', label: 'Try others', glyph: 'repeat', ...(p.busy || !x.online || !p.right ? { off: true } : {}) } });
  const first = !places.length, adds: Act = { id: 'find:open', label: loop && !first ? 'Start somewhere else' : first ? 'Where do you want to start?' : 'Add a place', glyph: loop || first ? 'pin' : 'plus', ...(room ? {} : { off: true }) };
  // (each by its number on the map, which is how one that can’t be got to is spoken of. A pull takes one out, and what's done to one more than that is on its card, over the map)
  const rows: Row[] = [...places.map((r, i): Row => ({ id: r.id, title: i ? `${i}. ${r.name}` : r.name, glyph: i ? 'pin' : 'route', ...(r.wrong ? { detail: r.wrong, tone: 'late' as const } : r.detail ? { detail: r.detail } : {}), press: `place:${r.id}`, left: { id: `out:${r.id}`, label: 'Take it out', glyph: 'close', kind: 'danger' as const } })), ...(!loop && !first ? [{ id: 'back', title: 'Ride back to the start', turn: { id: 'back', on: d.back } }] : [])];
  if (rows.length) parts.push({ id: 'places', k: 'list', title: loop ? 'From' : 'Through', rows, end: adds }); else parts.push({ id: 'places', k: 'acts', acts: [adds] });
  if (!room) parts.push({ id: 'full', k: 'say', text: 'That’s as many places as a route can have.', quiet: true });
  if (loop) parts.push({ id: 'long', k: 'input', label: `How far, in ${longWay().many}`, kind: 'text', keys: 'decimal', value: x.long ?? (d.metres === null ? '' : String(Number((d.metres / longWay().metres).toFixed(1)))), ...(p.no?.far ? { error: p.no.say } : d.metres === null ? { error: `A number from 1 to ${longest()}.` } : p.about ? { hint: p.about } : {}) });
  parts.push({ id: 'roads', k: 'choose', label: 'What roads', title: 'What roads', items: (Object.keys(p.roads) as By[]).map((id) => ({ id, label: p.roads[id][0] })), on: d.by }, { id: 'roads:say', k: 'say', text: `${p.roads[d.by][1]}.`, quiet: true });
  if (sorts) parts.push({ id: 'paved', k: 'list', rows: [{ id: 'paved', title: 'Avoid unpaved roads', turn: { id: 'paved', on: d.paved } }] });
  if (p.shown && p.way) { const text = [groundSaid(p.way), roadsSaid(p.way), madeSaid(p.way.made), land ? '' : 'How high it goes isn’t known, so there’s no picture of its hills.'].filter(Boolean).join(' '); if (text) parts.push({ id: 'ground', k: 'say', text }); }
  if (land?.climbs.length) parts.push({ id: 'climbs', k: 'list', fold: count(land.climbs.length, 'climb'), rows: land.climbs.map((c, i) => ({ id: `climb:${i}`, title: `Climb ${i + 1}, ${climbName(c)}`, detail: climbSaid(c), press: `climb:${i}` })) });
  if (kept) parts.push({ id: 'along', k: 'list', title: 'Along it', rows: [{ id: 'weather', title: 'Weather', glyph: 'sun', press: 'weather' }, { id: 'stops', title: 'Places to stop', glyph: 'pin', ...(d.stops?.length ? { detail: count(d.stops.length, 'stop') } : {}), press: 'stops' }] });
  if (p.shown) parts.push({ id: 'name', k: 'input', label: 'Call it', kind: 'text', value: p.name, most: 200 });
  const off = p.busy ? { off: true } : {}, say = (id: string, title: string, glyph: string, o: Partial<Row> = {}): Row => ({ id, title, glyph, press: id, ...o });
  parts.push({ id: 'more', k: 'list', title: 'More', rows: [...(p.right ? [...(x.online ? [say('turn', 'The other way round', 'repeat', off)] : []), say('send', `${p.change ? 'Keep it' : 'Save it'}, and send it to a bike computer`, 'share', off), ...(p.change && !p.newer ? [say('another', 'Keep as another', 'plus', off)] : [])] : []), say('bring', 'Bring in a file', 'attach'), say('over', 'Start again', 'edit'), { id: 'routes', title: 'Your routes', glyph: 'route', href: '/fitness/routes' }] });
  return parts;
}
export const plannerPaper = (p: Plan, x: Extra): Omit<Paper, 'at'> => ({ title: p.title, look: 'plain', up: { href: '/fitness/routes', label: 'Routes' }, acts: [{ id: 'undo', label: 'Undo', glyph: 'undo', ...(p.before ? {} : { off: true }) }], parts: [{ id: 'plan', k: 'planner', ...plannerOf(p, x) }, ...restOf(p, x)] });
