// Rides made up, and written as a watch would write them: what the practice people have done (./fitness.mjs), and what tools/gen1.mjs
// gives the real first generation on this machine. The same ride is the same bytes each time it's asked for, so nothing of one is
// kept but how to make it: { sport, secs, watts, beats, speed, name, indoor, start } and a few more, below.
import { fitFromActivity, gpxFromActivity, tcxFromActivity, work, writeFit } from '@inflite/fit';

const MIN = 60e3, HOUR = 60 * MIN, DAY = 24 * HOUR, MB = 1024 ** 2, ZONE = 'Europe/London', text = (s) => new TextEncoder().encode(s);
/** Numbers that look like chance and never change. */
export function dice(seed) { let a = seed >>> 0; return () => { a = a + 0x6d2b79f5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const parts = new Intl.DateTimeFormat('en-GB', { timeZone: ZONE, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' });
const wall = (t) => { const p = Object.fromEntries(parts.formatToParts(t).map((x) => [x.type, Number(x.value)])); return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second); };
/** When a clock in London says this, `days` from the day `now` is in. */
export function clock(now, days, h, m = 0) { const day = Math.floor(wall(now) / DAY) * DAY + days * DAY, at = day + h * HOUR + m * MIN, guess = at - (wall(at) - at); return at - (wall(guess) - guess); }
export const dayOf = (t) => new Date(wall(t)).toISOString().slice(0, 10);
/** The day's key as the older Fitness keeps it: its midnight here, in ms. */
export const keyOf = (now, days) => String(clock(now, days, 0));

/* ---- one ride ---- */
/** Round a square, and back to where it began. `every`: seconds between samples. */
function samples(o) {
  const every = o.every ?? 10, v = o.speed ?? 8, n = Math.floor((o.secs ?? 3600) / every) + 1, t = Array.from({ length: n }, (_, i) => i * every), side = Math.max(1, (o.secs ?? 3600) * v / 4), out = o.indoor || o.sport === 'swim';
  const at = (s) => { const d = s * v, k = Math.floor(d / side) % 4, x = d % side; return [[x, 0], [side, x], [side - x, side], [0, side - x]][k]; }, wave = (i, by) => Math.round(by * Math.sin(i / 17) + by * .5 * Math.sin(i / 5));
  return { t, lat: out ? null : t.map((s) => (o.lat ?? 50.873) + at(s)[1] / 111320), lon: out ? null : t.map((s) => (o.lon ?? .009) + at(s)[0] / 70200), ele: out ? null : t.map((s) => Math.round(60 + 45 * Math.sin(s / 420))), hr: o.beats ? t.map((_, i) => o.beats + wave(i, 5)) : null,
    cad: o.watts ? t.map((_, i) => 86 + wave(i, 3)) : null, pwr: o.watts ? t.map((s, i) => Math.max(1, (o.hard && s > 900 && s % 900 < 600 ? Math.round(o.watts * o.hard) : o.watts) + wave(i, 12))) : null, spd: t.map(() => v), dist: t.map((s) => Math.round(s * v * 10) / 10) };
}
const done = (o) => ({ sport: o.sport ?? 'ride', indoor: !!o.indoor, start: o.start, name: o.name ?? '', device: o.device ?? 'Garmin Edge 840', s: samples(o), laps: [] });
const CODE = { ride: 2, run: 1, swim: 5 }, GAP = 120;
/** One file with several in it, as a watch writes a triathlon: each leg from where the last one ended, two minutes after. */
function several(legs, start) {
  const out = [['fileId', { type: 4, manufacturer: 1, product: 0, serial: 7, created: start / 1000, productName: 'Forerunner' }]], ends = []; let at = start / 1000, far = 0;
  for (const l of legs) { const s = samples({ ...l, start }), from = at; s.t.forEach((t, i) => out.push(['record', { timestamp: from + t, lat: s.lat?.[i], lon: s.lon?.[i], altitude: s.ele?.[i], heartRate: s.hr?.[i], cadence: s.cad?.[i], distance: far + s.dist[i], speed: s.spd[i], power: s.pwr?.[i] }])); far += s.dist.at(-1); ends.push([from, l.secs, CODE[l.sport], s.dist.at(-1)]); at = from + l.secs + GAP; }
  ends.forEach(([from, secs, sport, dist], i) => out.push(['session', { timestamp: from + secs, messageIndex: i, event: 8, eventType: 1, startTime: from, sport, subSport: 0, elapsed: secs, timer: secs, distance: dist, firstLap: 0, laps: 0, trigger: 0 }]));
  out.push(['activity', { timestamp: at - GAP, timer: at - GAP - start / 1000, sessions: legs.length, type: 0, event: 26, eventType: 1, local: at - GAP }]); return writeFit(out);
}
/** When each leg of those began. */
export const legsAt = (o) => o.legs.map((_, i) => o.whole + o.legs.slice(0, i).reduce((n, l) => n + l.secs + GAP, 0) * 1000);
const gzip = async (b) => new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
const plain = (o) => o.legs ? several(o.legs, o.whole) : o.kind === 'gpx' ? text(gpxFromActivity(done(o))) : o.kind === 'tcx' ? text(tcxFromActivity(done(o))) : fitFromActivity(done(o));
/** Its file, as it's kept there. `pad`: made up to this many bytes, with nothing after its end. `gz`: packed. `cut`: only the first half of it. */
export async function fileOf(o) { let b = plain(o); if (o.pad) { const big = new Uint8Array(o.pad).fill(32); big.set(b); b = big; } if (o.gz) b = await gzip(b); return o.cut ? b.slice(0, b.length >> 1) : b; }

const SUMS = new Map();
/** What the older Fitness worked out from it with these numbers ({ ftp, lthr, runPace, css }): the same sums, which don't mind when it was, but that a gap of over ten seconds is a stop there. So one with a reading only every half a minute hardly moved, at a speed nobody goes. */
export function sumOf(o, my = {}) {
  const { id: _, start: __, name: ___, gz: ____, cut: _____, pad: ______, whole: _______, also: ________, off, ...same } = o, by = Object.fromEntries(Object.entries({ ftp: my.ftp, heart: my.lthr, run: my.runPace, swim: my.css }).filter(([, v]) => v)), k = JSON.stringify([same, by]);
  if (!SUMS.has(k)) { const T0 = Date.UTC(2026, 0, 5, 9), b = plain({ ...same, start: T0, whole: T0 }), all = work(same.kind === 'gpx' || same.kind === 'tcx' ? { kind: same.kind, text: new TextDecoder().decode(b) } : { kind: 'fit', bytes: b }, same.legs ? null : same.sport ?? 'ride', () => by, true), { by: mine, ...sums } = all[same.leg ?? 0].sums; void mine; SUMS.set(k, { ...sums, ...(sums.moving && sums.dist ? { avgSpd: sums.dist / sums.moving } : {}), tss: all[same.leg ?? 0].load, ...my }); }
  // (one worked out years ago, by an older Fitness that did it another way)
  const s = SUMS.get(k); return off ? { ...s, tss: s.tss + off } : { ...s };
}

/* ---- the unusual ones ---- */
/** The last Sunday of last October (or this one, if it's been), and a Friday in July: a day of each before `now`. */
const past = (now, month, pick) => { for (let d = -1; ; d--) { const t = clock(now, d, 12), w = new Date(wall(t)); if (w.getUTCMonth() === month && pick(w)) return d; } };
/** One of each kind that's gone wrong once, for whoever has them. `id` is what the older Fitness would call it: g for Garmin's, s for Strava's, i for a file of their own. */
export function unusual(now) {
  const autumn = past(now, 9, (w) => w.getUTCDay() === 0 && w.getUTCDate() > 24), july = past(now, 6, (w) => w.getUTCDate() === 17), at = (d, h, m) => clock(now, d, h, m), tri = at(-41, 8), legs = [{ sport: 'swim', secs: 1500, speed: 1, beats: 138 }, { sport: 'ride', secs: 3600, speed: 9, beats: 145, watts: 190 }, { sport: 'run', secs: 1800, speed: 3.3, beats: 158 }];
  const three = { legs, whole: tri, device: 'Garmin Forerunner' }, begun = legsAt(three), thursday = (new Date(wall(now)).getUTCDay() + 3) % 7 || 7;
  return [
    // (Garmin and Strava both have the first, forty seconds apart: the older Fitness kept one. Of the second it kept both)
    { id: 'g8801', start: at(-3, 7, 30), secs: 4200, watts: 172, beats: 141, name: 'Ditchling loop', also: { source: 'strava', ref: '7701', apart: 40e3, title: 'Morning Ride' } },
    { id: 'g8802', start: at(-10, 9), secs: 7200, watts: 165, beats: 138, name: 'Firle and back' }, { id: 's7702', start: at(-10, 9, 20), secs: 5700, watts: 166, beats: 139, name: 'Morning Ride', device: 'Garmin Edge 840' },
    ...begun.map((start, i) => ({ ...three, id: i ? `g900-${i + 1}` : 'g900', start, leg: i, sport: legs[i].sport, name: ['Lake swim', 'Out on the bike', 'Run to the finish'][i] })),
    { id: 'i-packed', start: at(-17, 8), secs: 3600, watts: 180, beats: 144, name: 'Threshold, 2 × 20', gz: true, hard: 1.4 },
    { id: 'i-half', start: at(-24, 10), secs: 5400, watts: 170, beats: 140, name: 'The day the battery went', cut: true },
    { id: 'i-large', start: at(-52, 8), secs: 9000, watts: 160, beats: 136, name: 'Coast to coast, day one', kind: 'gpx', pad: 25 * MB },
    { id: 'i-larger', start: at(-53, 8), secs: 9000, watts: 161, beats: 136, name: 'Coast to coast, day two', kind: 'gpx', pad: 26 * MB, gz: true },
    { id: 'g8810', start: at(july, 0, 20), secs: 3000, watts: 150, beats: 132, name: 'Home from the station' }, { id: 'g8811', start: at(autumn, 0, 40), secs: 5400, watts: 140, beats: 130, name: 'The night the clocks changed' },
    { id: 'i-café', start: at(-31, 11), secs: 2700, beats: 128, sport: 'run', speed: 2.9, name: 'Café & <b>back</b>', kind: 'tcx' }, { id: 'i-old', start: at(-400, 7), secs: 3600, watts: 175, beats: 143, name: 'Worked out another way', off: 6 },
    ...[1, 2, 3, 4, 5, 6].map((w) => ({ id: `g88${20 + w}`, start: at(-thursday - 7 * (w - 1), 17, 30), secs: 3900, watts: 168, beats: 140, name: 'Thursday loop' })),
  ].map((o) => ({ sport: 'ride', kind: 'fit', ...o, id: o.id.replace('é', 'e') }));
}

const NAMES = ['Morning Ride', 'Lunch Ride', 'Ditchling loop', 'Down to the sea', 'Steady hour', 'Over the Beacon', 'Easy spin', 'Evening Ride', 'With the club', 'Hills, twice'], RUNS = ['Morning Run', 'Easy run', 'Park run', 'Along the river'];
/** `n` of them over `years`, newest first, no two on one day. Forty kinds of ride, each many times over, so that no more than forty are ever worked out. */
export function years(seed, n, over, now) {
  const r = dice(seed), kinds = Array.from({ length: 40 }, (_, i) => { const run = i % 6 === 5, swim = i === 11, long = i % 8 === 4; return { sport: swim ? 'swim' : run ? 'run' : 'ride', kind: ['fit', 'fit', 'gpx', 'fit', 'tcx'][i % 5], secs: 60 * (long ? 150 + i : run ? 28 + i % 20 : 45 + i * 7 % 50), speed: swim ? .9 : run ? 2.8 + i % 5 / 10 : 6.5 + i % 7 / 2, beats: i % 9 === 7 ? undefined : 128 + i * 5 % 34, watts: run || swim || i % 7 === 6 ? undefined : 140 + i * 11 % 75, hard: i % 4 === 1 ? 1.35 : undefined, indoor: i % 10 === 3 || undefined, every: i % 5 === 2 || i % 5 === 4 ? 30 : undefined }; });
  const days = over * 365, step = days / n; return Array.from({ length: n }, (_, i) => { const o = kinds[Math.floor(r() * kinds.length)], from = r(), id = 100000 - i, start = clock(now, -Math.floor(60 + i * step), 6 + Math.floor(r() * 12), Math.floor(r() * 60)), names = o.sport === 'run' ? RUNS : NAMES; return { ...o, start, name: names[Math.floor(r() * names.length)], id: from < .6 ? `g${id}` : from < .85 ? `s${id}` : `i${start}` }; });
}
