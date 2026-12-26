// TCX: Garmin's older file for a course, with its turns and stops. What's written keeps to the sizes its own rules give, since some programs refuse a file that doesn't.
import { NotARoute } from './check.ts';
import { heightAt, minutesOf } from './climb.ts';
import { alongs, at, type Line, type Point } from './line.ts';
import { about, another, nowhere, readEach, type Read } from './gpx.ts';
import { BEGINS, notesOf, reached, secondsOf, type Written } from './notes.ts';
import type { RouteWay } from './route.ts';
import { esc, num, readXml } from './xml.ts';

interface Course { title: string | null; ridden: boolean; line: Line; heights: (number | null)[]; notes: Written[]; /** which moment is which point */ when: Map<string, number> }
/** Every course in it, and every activity, which is a way someone has been. Throws a `NotARoute`, in words. */
export function readTcx(text: string, name = ''): Read[] {
  const all: Course[] = []; let c: Course | null = null, lat: number | null = null, lon: number | null = null, h: number | null = null, time = '', note: Written & { long?: string } | null = null, tcx = false;
  readXml(text, (t) => { if (!t.in) tcx = t.name === 'trainingcenterdatabase'; else if (t.name === 'course' || t.name === 'activity') c = { title: null, ridden: t.name === 'activity', line: [], heights: [], notes: [], when: new Map() }; else if (t.name === 'trackpoint' || t.name === 'coursepoint') { lat = lon = h = null; time = ''; note = t.name === 'coursepoint' ? { say: null } : null; } }, (t) => {
    if (!c) return; const by = t.in?.name;
    if (t.name === 'latitudedegrees') lat = num(t.words); else if (t.name === 'longitudedegrees') lon = num(t.words); else if (t.name === 'altitudemeters' && by === 'trackpoint') h = num(t.words); else if (t.name === 'time') time = t.words.trim();
    else if (t.name === 'trackpoint') { const p: Point | null = lat === null || lon === null ? null : [lat, lon]; if (p && !nowhere(p)) { if (!c.line.length) another(all, c); if (time && !c.when.has(time)) c.when.set(time, c.line.length); c.line.push(p); c.heights.push(h); } }
    else if (note && by === 'coursepoint') { if (t.name === 'name') note.say = t.words; else if (t.name === 'pointtype') note.tcx = t.words.trim(); else if (t.name === 'notes') note.long = t.words.trim(); }
    else if (t.name === 'coursepoint' && note) { const i = c.when.get(time), short = note.say?.trim() ?? ''; c.notes.push({ say: note.long && short && note.long.startsWith(short.slice(0, -1)) ? note.long : note.say, tcx: note.tcx, about: i, where: lat === null || lon === null ? null : [lat, lon] }); note = null; }
    else if (by === 'course' && t.name === 'name') c.title = t.words; else if (by === 'course' && t.name === 'notes') { const long = t.words.split('\n')[0]!.trim(), short = c.title?.trim(); if (short && long.startsWith(short)) c.title = long; } else if (t.name === 'course' || t.name === 'activity') c = null;
  });
  if (!tcx) throw new NotARoute('file', 'InFlite can’t read that file. Try GPX, FIT or TCX.');
  return readEach(all.map((c) => { const along = alongs(c.line); return { ...c, notes: c.notes.map((n) => ({ ...n, about: n.about == null ? null : along[n.about]! })) }; }), name);
}

/** No longer than it may be. The one turn that's too long says which way first and foremost: "Sharp R". */
const fit = (s: string, most: number) => [...(s.length > most ? s.replace(/^Sharp right$/, 'Sharp R') : s).replace(/\s+/g, ' ')].slice(0, most).join('').trim();
export function writeTcx(way: RouteWay, minutes = minutesOf(way.distance, way.climb, way.by)): string {
  const along = alongs(way.line), all = along.at(-1)!, k = all / way.distance, secs = secondsOf(along, minutes), time = (i: number) => `<Time>${new Date((BEGINS + secs[i]!) * 1000).toISOString().replace('.000Z', 'Z')}</Time>`, where = (p: Point, tag = 'Position') => `<${tag}><LatitudeDegrees>${p[0].toFixed(6)}</LatitudeDegrees><LongitudeDegrees>${p[1].toFixed(6)}</LongitudeDegrees></${tag}>`;
  const track = way.line.map((p, i) => `<Trackpoint>${time(i)}${where(p)}${way.heights ? `<AltitudeMeters>${heightAt(way.heights, all, along[i]!).toFixed(1)}</AltitudeMeters>` : ''}<DistanceMeters>${along[i]!.toFixed(1)}</DistanceMeters></Trackpoint>`).join('');
  // (each at a moment the line has too, since some computers go by the time and not by where it is)
  const points = notesOf(way).map((n) => { const m = Math.min(all, n.at * k); return `<CoursePoint><Name>${esc(fit(n.say, 10))}</Name>${time(reached(along, m))}${where(at(way.line, m, along))}<PointType>${n.tcx}</PointType><Notes>${esc(n.say)}</Notes></CoursePoint>`; }).join('');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<TrainingCenterDatabase xmlns="http://www.garmin.com/xmlschemas/TrainingCenterDatabase/v2"><Courses><Course><Name>${esc(fit(way.title, 15))}</Name><Lap><TotalTimeSeconds>${secs.at(-1)}</TotalTimeSeconds><DistanceMeters>${all.toFixed(1)}</DistanceMeters>${where(way.line[0]!, 'BeginPosition')}${where(way.line.at(-1)!, 'EndPosition')}<Intensity>Active</Intensity></Lap><Track>${track}</Track><Notes>${esc(`${way.title}\n${about(way)}`)}</Notes>${points}</Course></Courses></TrainingCenterDatabase>\n`;
}
