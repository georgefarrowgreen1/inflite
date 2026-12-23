// A FIT course: what a Garmin or a Wahoo follows. Written so that the same route is the same file each time, as sending one twice shouldn't make two.
import { FILE, SPORT, crc32, readFit, writeFit, type FitMessage, type FitName } from '../gen1.js';
import { NotARoute } from './check.ts';
import { heightAt, minutesOf } from './climb.ts';
import { alongs, at, type Line, type Point } from './line.ts';
import { nowhere, readEach, type Read } from './gpx.ts';
import { BEGINS, notesOf, reached, secondsOf, type Written } from './notes.ts';
import { soundFit } from '../sound.ts';
import type { RouteWay } from './route.ts';
import { DAMAGED } from './xml.ts';

const n = (v: FitMessage[string]): number | null => typeof v === 'number' && Number.isFinite(v) ? v : null, text = (v: FitMessage[string]) => typeof v === 'string' ? v : null, where = (m: FitMessage): Point | null => { const lat = n(m.lat), lon = n(m.lon); return lat === null || lon === null || nowhere([lat, lon]) ? null : [lat, lon]; };
/** The course in it, or the way someone went when it's a ride they've done. Throws a `NotARoute`, in words. */
export function readCourse(bytes: Uint8Array, name = ''): Read[] {
  let m: ReturnType<typeof readFit>; try { soundFit(bytes); m = readFit(bytes); } catch (e) { throw new NotARoute('file', (e as Error).message); }
  // (half a ride is still a ride, but half a course is a way to nowhere)
  const type = n(m.messages.fileId?.[0]?.type), ridden = type !== FILE.course; if (!ridden && (m.truncated || m.damaged)) throw new NotARoute('file', DAMAGED);
  const line: Line = [], heights: (number | null)[] = [], far: (number | null)[] = [], when = new Map<number, number>();
  for (const r of m.messages.record ?? []) { const p = where(r), t = n(r.timestamp); if (!p) continue; if (t !== null && !when.has(t)) when.set(t, line.length); line.push(p); heights.push(n(r.enhancedAltitude) ?? n(r.altitude)); far.push(n(r.distance)); }
  if (!line.length) throw new NotARoute('few', type === FILE.workout ? 'That’s a workout, not a route.' : 'There’s no line to follow in this.');
  // (its own metres may be a little longer or shorter than the line is, so what's said by them is moved to match)
  const along = alongs(line), all = along.at(-1)!, last = far.at(-1), k = last && far[0] !== null ? all / (last - far[0]!) : 0, begins = far[0] ?? 0;
  const notes = (m.messages.coursePoint ?? []).map((c): Written => { const d = n(c.distance), i = when.get(n(c.timestamp) ?? -1); return { say: text(c.name), fit: n(c.type), where: where(c), at: d !== null && k > .8 && k < 1.25 ? Math.min(all, Math.max(0, (d - begins) * k)) : null, about: i === undefined ? null : along[i]! }; });
  return readEach([{ title: text(m.messages.course?.[0]?.name), ridden, line, heights, notes }], name);
}

/** Words that fit, in bytes and not letters. Each is as long as the next, so that they're all one shape in the file. */
const inside = (s: string, most: number, whole = false) => { let out = '', used = 0; for (const c of s) { const b = new TextEncoder().encode(c).length; if (used + b > most) break; out += c; used += b; } return whole ? out.trim() + '\0'.repeat(used - new TextEncoder().encode(out.trim()).length + most - used) : out.trim(); };
/** `minutes`: how long it would take, which is what a computer's partner rides at. Turns, stops and climbs are in it as points, fifteen letters each, which is as much as most will show. */
export function writeCourse(way: RouteWay, minutes = minutesOf(way.distance, way.climb, way.by)): Uint8Array<ArrayBuffer> {
  const along = alongs(way.line), all = along.at(-1)!, k = all / way.distance, secs = secondsOf(along, minutes).map((s) => BEGINS + s), last = secs.at(-1)! - BEGINS, a = way.line[0]!, z = way.line.at(-1)!, sport = SPORT.cycling, out: [FitName, FitMessage][] = [];
  // (a computer knows one file from another by its number, and every course here was made at the same moment)
  const same = crc32(new TextEncoder().encode(JSON.stringify([way.title, way.line, way.turns, way.stops]))) || 1;
  out.push(['fileId', { type: FILE.course, manufacturer: 255, product: 0, serial: same, created: BEGINS }], ['course', { sport, name: inside(way.title, 60) || 'Route' }]);
  out.push(['lap', { timestamp: secs.at(-1)!, startTime: BEGINS, startLat: a[0], startLon: a[1], endLat: z[0], endLon: z[1], elapsed: last, timer: last, distance: all, ascent: way.climb }], ['event', { timestamp: BEGINS, event: 0, eventType: 0 }]);
  const notes = notesOf(way).map((note) => { const m = Math.min(all, note.at * k); return { ...note, m, i: reached(along, m) }; }); let j = 0;
  // (in the order of time, each just before the point it's reached at: some computers stop looking once they've passed one)
  for (const [i, p] of way.line.entries()) {
    for (; notes[j] && notes[j]!.i <= i; j++) { const { m, say, fit } = notes[j]!, [lat, lon] = at(way.line, m, along); out.push(['coursePoint', { messageIndex: j, timestamp: secs[i]!, lat, lon, distance: m, type: fit, name: inside(say, 15, true) }]); }
    out.push(['record', { timestamp: secs[i]!, lat: p[0], lon: p[1], altitude: way.heights ? heightAt(way.heights, all, along[i]!) : null, distance: along[i]! }]);
  }
  out.push(['event', { timestamp: secs.at(-1)!, event: 0, eventType: 4 }]); return writeFit(out);
}
