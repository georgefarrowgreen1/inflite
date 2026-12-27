// What the iPhone app counts and what the page would, from the same readings: ios/Fixtures/ride.json holds the cases and what each
// makes, and ios/Tests/RideTests.swift reads it too. The sums here are 1.0's own step and the few rules round it, as plainly as they can be put.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs'; import { join } from 'node:path';
import { gpsStep } from '@inflite/fit';
import { packed, unpacked, type Mark, type Reading } from '../src/parts/ride/db.ts';

type Row = [secs: number, lat: number | null, lon: number | null, acc: number | null, spd: number | null, ele?: number, eleAcc?: number];
type Step = NonNullable<ReturnType<typeof gpsStep>>;
interface Case { name: string; sport: 'ride' | 'run' | 'walk'; marks: [secs: number, is: Mark['is']][]; readings: Row[]; /** seconds: when it's asked */ at: number; makes: { ms: number; moving: number; metres: number; climb: number } }
interface Fixture { start: number; row: { reading: Reading; base64: string }; cases: Case[] }
const F = JSON.parse(readFileSync(join(import.meta.dirname, '../../ios/Fixtures/ride.json'), 'utf8')) as Fixture;

const FASTEST = { ride: 45, run: 12, walk: 4 };
/** At the very same moment it begins before a reading, and anything else that happened came after it: a phone that was stopped is paused at its last. */
const order = (x: { is: Mark['is'] | null }) => x.is === 'start' || x.is === 'resume' ? 0 : x.is ? 2 : 1;
export function makes(c: Case): Case['makes'] {
  let on = false, ms = 0, moving = 0, metres = 0, climb = 0, since = 0, last = 0, still = false, fix: Step['fix'] | null = null, height: { ele: number; close: boolean } | null = null;
  const all = [...c.marks.map(([s, is]) => ({ at: s * 1000, is, row: null as Row | null })), ...c.readings.map((row) => ({ at: row[0] * 1000, is: null, row }))].sort((a, b) => a.at - b.at || order(a) - order(b));
  const to = (at: number) => { if (!still || c.sport === 'walk') moving += at - last; last = at; };
  for (const { at, is, row } of all) {
    if (is === 'start' || is === 'resume') { on = true; since = last = at; fix = null; height = null; still = false; }
    if (is === 'gap') fix = null;
    if ((is === 'pause' || is === 'end') && on) { to(at); ms += at - since; on = false; }
    if (!row || !on) continue;
    const [, lat, lon, acc, spd, ele, eleAcc] = row, had: Step['fix'] | null = fix, got: Step | null = lat === null ? null : gpsStep(had, { timestamp: at, coords: { latitude: lat, longitude: lon!, accuracy: acc!, altitude: null, speed: spd } });
    // (the first of a stretch, and one after a long quiet, count for nothing but where they are)
    if (got && !(had && at - had.time <= 12_000 && far(had, { lat: lat!, lon: lon! }) / ((at - had.time) / 1000) > FASTEST[c.sport])) { fix = got.fix; metres += got.distance; still = got.spd === 0; }
    if (ele !== undefined) { const close = (eleAcc ?? Infinity) <= 2; if (!height || height.close !== close) height = { ele, close }; else if (Math.abs(ele - height.ele) >= (close ? 3 : 10)) { climb += Math.max(0, ele - height.ele); height = { ele, close }; } }
    to(at);
  }
  if (on) { to(c.at * 1000); ms += c.at * 1000 - since; } return { ms, moving, metres, climb };
}
function far(a: { lat: number; lon: number }, b: { lat: number; lon: number }) { const r = Math.PI / 180, s = Math.sin((b.lat - a.lat) * r / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin((b.lon - a.lon) * r / 2) ** 2; return 12742000 * Math.asin(Math.min(1, Math.sqrt(s))); }

test('each case makes what it says, by the step the page counts with', () => {
  assert.ok(F.cases.length >= 10); for (const c of F.cases) { const is = makes(c); for (const k of ['ms', 'moving', 'metres', 'climb'] as const) assert.ok(Math.abs(is[k] - c.makes[k]) < .01, `${c.name}: ${k} is ${is[k]}, not ${c.makes[k]}`); }
});
test('a reading is the same bytes on both', () => {
  const bytes = Buffer.from(F.row.base64, 'base64'); assert.equal(bytes.length, 88); assert.deepEqual(Buffer.from(packed([F.row.reading])), bytes); assert.deepEqual(unpacked(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + 88) as ArrayBuffer), [F.row.reading]);
});
