// Routes in files, whichever kind: one way in, and one way out. Each reader holds what it's given to a size and to one pass, so a file may be a stranger's, and read in core.
import { fileName } from '../gen1.js';
import { NotARoute } from './check.ts';
import { minutesOf, type Pace } from './climb.ts';
import { readCourse, writeCourse } from './course.ts';
import { readGpx, writeGpx, type Read } from './gpx.ts';
import type { RouteWay } from './route.ts';
import { readTcx, writeTcx } from './tcx.ts';

export type { Read } from './gpx.ts';
export const BIGGEST = 5 * 1024 * 1024;
/** What it's written in: what it says at its beginning, or UTF-8. */
function wordsIn(b: Uint8Array): string {
  const mark = b[0] === 0xff && b[1] === 0xfe ? 'utf-16le' : b[0] === 0xfe && b[1] === 0xff ? 'utf-16be' : /^\s*<\?xml[^>]{0,200}\sencoding=["']([\w-]{1,40})["']/.exec(new TextDecoder().decode(b.subarray(0, 300)))?.[1]; try { return new TextDecoder(!mark || /^utf-?16$/i.test(mark) ? 'utf-8' : mark).decode(b); } catch { return new TextDecoder().decode(b); }
}
/** The routes in a file: more than one when it has several, for the person to choose from. `name` is what it was called, for one that has no name inside. By what's in it, since names are often wrong. Throws a `NotARoute`, in words. */
export function routesIn(name: string, bytes: Uint8Array): Read[] {
  if (bytes.length > BIGGEST) throw new NotARoute('file', 'This is over 5 MB, which is the most for a route.');
  if (String.fromCharCode(...bytes.subarray(8, 12)) === '.FIT') return readCourse(bytes, name);
  const text = wordsIn(bytes), root = /<(?:[\w.-]{1,40}:)?(gpx|TrainingCenterDatabase)[\s>]/i.exec(text.slice(0, 20_000))?.[1]?.toLowerCase(); if (!root) throw new NotARoute('file', 'InFlite can’t read that file. Try GPX, FIT or TCX.');
  return root === 'gpx' ? readGpx(text, name) : readTcx(text, name);
}
export type Kind = 'fit' | 'gpx' | 'tcx';
const TYPE = { fit: 'application/vnd.ant.fit', gpx: 'application/gpx+xml', tcx: 'application/vnd.garmin.tcx+xml' };
/** A route as a file, to save or to share. `pace`: their own, for the times in a FIT or a TCX. */
export function fileOf(way: RouteWay, kind: Kind, pace?: Pace | null): { name: string; type: string; bytes: Uint8Array<ArrayBuffer> } {
  const minutes = minutesOf(way.distance, way.climb, way.by, pace); return { name: fileName(way.title, kind), type: TYPE[kind], bytes: kind === 'fit' ? writeCourse(way, minutes) : new TextEncoder().encode(kind === 'gpx' ? writeGpx(way) : writeTcx(way, minutes)) };
}
