// GPX: what most things read. It has the line, its heights and the places on it. Turns aren't in it, as there's no way of saying one that two programs agree on.
import { NotARoute, sure, type Sure } from './check.ts';
import { heightAt } from './climb.ts';
import { alongs, type Line, type Point } from './line.ts';
import { readNotes, stopSaid, type Written } from './notes.ts';
import { words, type RouteWay, type Stop, type Turns } from './route.ts';
import { attr, esc, num, readXml, type Tag } from './xml.ts';

/** A route from a file, before it's kept: everything `routeOf` wants. `ridden`: it has times, so somebody has been this way with something that recorded it. */
export interface Read extends Sure { title: string; ridden: boolean; turns?: Turns; stops?: Stop[] }
/** One more from a file. Past a hundred it's somebody's whole history, or made to do harm, and a list nobody could choose from. */
export function another<T>(all: T[], one: T): void { if (all.push(one) > 100) throw new NotARoute('file', 'There are more than 100 routes in this. Split it first, then bring in the one you want.'); }
/** Each one in a file, when at least one is a route. When none is, why the first isn't. */
export function readEach(all: { title: string | null; ridden: boolean; line: Line; heights: (number | null)[]; notes: Written[] }[], name: string): Read[] {
  const out: Read[] = []; let why: unknown = null, from = words(name.replace(/\.[^.]{1,5}$/, '').replace(/[_-]+/g, ' '), 200) ?? 'Route';
  // (each point that's written of is looked for along every line, so a big file gets fewer of them)
  const most = Math.min(1000, Math.floor(2e7 / all.reduce((n, r) => n + r.line.length, 1))); for (const r of all) try { const s = sure(r.line, r.heights); out.push({ title: words(r.title ?? undefined, 200) ?? from, ridden: r.ridden, ...s, ...readNotes(r.notes.slice(0, most), s) }); } catch (e) { if (!(e instanceof NotARoute)) throw e; why ??= e; }
  if (!out.length) throw why ?? new NotARoute('few', 'There’s no line to follow in this.'); return out;
}
/** Where a point with no fix is written by some devices. Nobody rides there. */
export const nowhere = (p: Point): boolean => p[0] === 0 && p[1] === 0;

interface Track { title: string | null; ridden: boolean; line: Line; heights: (number | null)[] }
/** Every track and route in it. The parts of one track are one line, as a stop on the way makes another part. Throws a `NotARoute`, in words. */
export function readGpx(text: string, name = ''): Read[] {
  const tracks: Track[] = [], notes: Written[] = []; let whole: string | null = null, track: Track | null = null, h: number | null = null, timed = false, say: string | null = null, kind: string | null = null, gpx = false;
  const place = (t: Tag): Point | null => { const lat = num(attr(t, 'lat')), lon = num(attr(t, 'lon')); return lat === null || lon === null ? null : [lat, lon]; };
  readXml(text, (t) => { if (!t.in) gpx = t.name === 'gpx'; else if (t.name === 'trk' || t.name === 'rte') track = { title: null, ridden: false, line: [], heights: [] }; else if (t.name === 'trkpt' || t.name === 'rtept' || t.name === 'wpt') { h = say = kind = null; timed = false; } }, (t) => {
    const by = t.in?.name; if (t.name === 'trkpt' || t.name === 'rtept') { const p = place(t); if (!track) return; if (!p) throw new NotARoute('place', 'Part of this isn’t anywhere on the map.'); if (nowhere(p)) return; if (!track.line.length) another(tracks, track); track.line.push(p); track.heights.push(h); track.ridden ||= timed; }
    else if (t.name === 'wpt') { const where = place(t); if (where) notes.push({ say, kind, where }); }
    else if (by === 'trkpt' || by === 'rtept' || by === 'wpt') { if (t.name === 'ele') h = num(t.words); else if (t.name === 'time') timed = !!t.words.trim(); else if (t.name === 'name') say = t.words; else if (t.name === 'type') kind = t.words.trim().toLowerCase(); }
    else if (t.name === 'name') { if (by === 'trk' || by === 'rte') { if (track) track.title = t.words; } else if (by === 'metadata' || by === 'gpx') whole = t.words; } else if (t.name === 'trk' || t.name === 'rte') track = null;
  });
  if (!gpx) throw new NotARoute('file', 'InFlite can’t read that file. Try GPX, FIT or TCX.');
  return readEach(tracks.map((t) => ({ ...t, title: t.title?.trim() ? t.title : whole, notes })), name);
}

/** Said in the file, since it goes where InFlite's own words don't. */
export const about = (way: RouteWay): string => way.made === 'planned' || way.made === 'older' ? 'Planned with InFlite. Roads © OpenStreetMap contributors, route by BRouter. Access and conditions can change: check before you go.' : 'From InFlite. Its roads haven’t been checked: look before you go.';
export function writeGpx(way: RouteWay): string {
  const along = alongs(way.line), all = along.at(-1)!, at = (p: Point) => `lat="${p[0].toFixed(6)}" lon="${p[1].toFixed(6)}"`, wpt = (p: { lat: number; lon: number }, say: string, kind: string) => `<wpt ${at([p.lat, p.lon])}><name>${esc(say)}</name><type>${kind}</type></wpt>`;
  return `<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="InFlite" xmlns="http://www.topografix.com/GPX/1/1"><metadata><name>${esc(way.title)}</name><desc>${esc(about(way))}</desc></metadata>${(way.through ?? []).filter((t) => t.label).map((t) => wpt(t, t.label!, 'place')).join('')}${(way.stops ?? []).map((s) => wpt(s, stopSaid(s), s.kind)).join('')}<trk><name>${esc(way.title)}</name><type>cycling</type><trkseg>${
    way.line.map((p, i) => `<trkpt ${at(p)}>${way.heights ? `<ele>${heightAt(way.heights, all, along[i]!).toFixed(1)}</ele>` : ''}</trkpt>`).join('')}</trkseg></trk></gpx>\n`;
}
