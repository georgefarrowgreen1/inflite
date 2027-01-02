// A ride worked out from its readings and marks, and nothing else: how long, how far, how much climbing, its laps, and the file it makes.
// No page, no clock and no sensor. The same ones always make the same ride, live or read back after a crash, here or in the iPhone app
// (ios/App/RideSums.swift): ios/Fixtures/ride.json holds both to it. What the sensors said is kept as they said it, so that a rule here
// can be made better later. Hand it things in the order they happened.
import { asActivity, fitFromActivity, gpsStep, markLap, metresBetween, newRide, summarise, type Fix as Step } from '@inflite/fit';
import type { Fix } from '../../screens/fitness/routes/following.tsx';
import type { Mark, Reading, Ride } from './db.ts';

export type RideSport = 'ride' | 'run' | 'walk';
/** One lap: how long, less pauses, and how far. */
export interface Lap { ms: number; metres: number }
/** Where there was no signal, or the screen was off: when, and how far it is straight across. */
export interface Lost { from: number; to: number; metres: number }
/** Metres a second: any faster is a mistake of the satellites'. (gpsStep's own is 45.) */
const FASTEST = { ride: 45, run: 12, walk: 4 }, /** milliseconds: longer than this and nothing's joined; what a speed's taken over; and past any ride */ ACROSS = 12_000, OVER = 15_000, LONGEST = 864e5;
/** Metres up before it's climbing, by a barometer and by satellites; and how near a height has to be known to be a barometer's. */
const RISE = 3, WOBBLE = 10, CLOSE = 2, /** metres: nearer than this and nothing was lost */ STILL = 20;
const KEYS = ['lat', 'lon', 'ele', 'spd', 'cad', 'pwr', 'hr'] as const; type Said = { [K in (typeof KEYS)[number]]?: number | null };
const across = (a: Step, b: Step) => metresBetween([a.lon, a.lat], [b.lon, b.lat]), num = (x: unknown): x is number => Number.isFinite(x);

export type Machine = ReturnType<typeof machine>;
/** `join`: a straight line's drawn where there was no signal, and counted. */
export function machine({ sport, indoor, started }: { sport: RideSport; indoor: boolean; started: number }, { join = false } = {}) {
  const live = newRide(indoor, started, sport), { s } = live, laps: Lap[] = [], lost: Lost[] = [], fixes: Fix[] = [], close: boolean[] = [];
  // `ms` and `moved` are up to `last`, which is the last thing counted; `heard` is the last thing at all
  let on = false, ended = false, ms = 0, moved = 0, last = started, heard = started, read = -Infinity, count = 0, sensed = false;
  let fix: Step | null = null, /** the last place before the signal went */ away: Step | null = null, still = false, found = -Infinity, acc: number | null = null, high: { ele: number; close: boolean } | null = null, climb = 0, lately: { ms: number; metres: number }[] = [], lapped: Lap = { ms: 0, metres: 0 };
  /** the time that counted by each row: what's in the file goes by the wall's, with the pauses in it */ const counted: number[] = [];
  const idle = () => still && sport !== 'walk';

  /** A row of the file: one a second, with all that was said in it. */
  function sample(at: number, said: Said, near = false): void {
    const sec = Math.round((at - started) / 1000), n = s.t.length - 1;
    if (n >= 0 && sec <= s.t[n]!) { for (const k of KEYS) if (num(said[k])) s[k][n] = said[k]!; s.dist[n] = live.distance; close[n] ||= near; return; }
    s.t.push(sec); s.dist.push(live.distance); for (const k of KEYS) s[k].push(num(said[k]) ? said[k]! : null); close.push(near); counted.push(ms);
  }
  /** Time goes on to here. */
  const tally = (at: number) => { const by = Math.max(0, at - last); ms += by; if (!idle()) moved += by; last = Math.max(last, at); };
  /** (whatever they did meanwhile isn't part of it, so nothing's joined to where they were) */
  const forget = () => { fix = away = high = null; still = false; lately = []; };
  /** A clock that's jumped by days, or a ride found days later: it ended at the last thing that's true. */
  const jumped = (at: number) => { if (at - heard <= LONGEST) return false; if (on) stop(heard); return ended = true; };
  function stop(at: number): void { tally(at); sample(at, {}); on = false; forget(); }

  return {
    /** Whether it counted for anything: one from while it was paused, or from before the last, doesn't. */
    take(r: Reading): boolean {
      if (ended || !num(r.ms) || jumped(r.ms) || !on || r.ms < last || r.ms <= read) return false; const said: Said = { hr: r.hr, pwr: r.pwr, cad: r.cad }; acc = r.acc ?? acc; count++; sensed ||= num(r.hr) || num(r.pwr) || num(r.cad);
      const was: Step | null = fix ?? away, got = !indoor && num(r.lat) && num(r.lon) && num(r.acc) ? gpsStep(fix, { timestamp: r.ms, coords: { latitude: r.lat, longitude: r.lon, accuracy: r.acc, altitude: null, speed: r.spd ?? null } }) : null;
      // (a place that nobody could have got to by now is a mistake, unless it's been so long that anything may have happened)
      if (got && !(fix && r.ms - fix.time <= ACROSS && across(fix, got.fix) / (r.ms - fix.time) * 1000 > FASTEST[sport])) {
        const quiet = was && (away || r.ms - was.time > ACROSS) ? { from: was.time, to: r.ms, metres: across(was, got.fix) } : null; if (quiet) lately = [];
        if (quiet && quiet.metres >= STILL && quiet.metres / (quiet.to - quiet.from) * 1000 <= FASTEST[sport]) { lost.push(quiet); if (join) live.distance += quiet.metres; }
        away = null; fix = got.fix; live.distance += got.distance; still = got.spd === 0; found = r.ms; Object.assign(said, { lat: fix.lat, lon: fix.lon, spd: got.spd });
        fixes.push({ at: r.ms, lat: fix.lat, lon: fix.lon, near: r.acc!, ...(got.spd === null ? {} : { speed: got.spd }) }); lately.push({ ms: r.ms, metres: live.distance }); while (lately[0]!.ms < r.ms - OVER) lately.shift();
      }
      const near = (r.eleAcc ?? Infinity) <= CLOSE; if (num(r.ele)) { said.ele = r.ele; if (!high || high.close !== near) high = { ele: r.ele, close: near }; else if (Math.abs(r.ele - high.ele) >= (near ? RISE : WOBBLE)) { climb += Math.max(0, r.ele - high.ele); high = { ele: r.ele, close: near }; } }
      tally(r.ms); read = heard = r.ms; sample(r.ms, said, near && num(r.ele)); return true;
    },
    mark({ at, is }: Mark): void {
      if (ended || !num(at) || jumped(at)) return; at = Math.max(at, heard); heard = at;
      if ((is === 'start' || is === 'resume') && !on) {
        // (readers of a file take ten seconds or less for riding, so the last thing before a short stop says they'd stopped)
        const n = s.t.length - 1; if (n > 0 && Math.round((at - started) / 1000) - s.t[n]! <= 10) for (const k of ['spd', 'pwr', 'cad'] as const) s[k][n] = null; on = true; last = at; forget(); sample(at, {});
      } else if (is === 'pause' && on) stop(at); else if (is === 'end') { if (on) stop(at); ended = true; }
      else if (is === 'gap') { away ??= fix; fix = null; lately = []; }
      else if (is === 'lap' && on) { tally(at); sample(at, {}); const n = live.laps.length; markLap(live); if (live.laps.length > n) { laps.push({ ms: ms - lapped.ms, metres: live.distance - lapped.metres }); lapped = { ms, metres: live.distance }; } }
    },
    /** Time less pauses, and how much of that they were moving for. `at`: when it's asked. */
    now(at = last): { ms: number; moving: number } { const by = on ? Math.max(0, at - last) : 0; return { ms: ms + by, moving: moved + (idle() ? 0 : by) }; },
    /** Metres a second, over the last little while so that it doesn't jump about. Null when it isn't known. */
    speed(at: number): number | null { const a = lately[0], z = lately.at(-1); if (!on || !z || at - found > ACROSS) return null; if (still) return 0; return z.ms - a!.ms > 3000 ? (z.metres - a!.metres) / (z.ms - a!.ms) * 1000 : fixes.at(-1)?.speed ?? null; },
    /** The one they're on. */
    lap: (at = last): Lap => ({ ms: ms + (on ? Math.max(0, at - last) : 0) - lapped.ms, metres: live.distance - lapped.metres }),
    /** Whether that one's too short to be one by itself: the file counts whole seconds, and none has gone by, so it's part of the one before. */
    get brief(): boolean { const l = live.laps.at(-1); return !!l && s.t.at(-1)! <= l.start + l.secs; },
    /** How high it's been over the last so many metres, `n` of them evenly along it, as a line that doesn't shake. Null until there's enough to draw. */
    heights(metres: number, n: number): { heights: number[]; metres: number } | null {
      const { dist, ele } = s, to = live.distance, begins = Math.max(0, to - metres), highs: [number, number][] = [], best = close.filter(Boolean).length * 2 >= ele.filter((e) => e !== null).length; let i = dist.length - 1;
      for (; i >= 0 && dist[i]! >= begins; i--) if (ele[i] !== null && (!best || close[i])) highs.push([dist[i]!, ele[i]!]); highs.reverse(); const from = highs[0]?.[0] ?? 0, all = to - from; if (highs.length < 5 || all < 200) return null;
      let j = 0; const even = Array.from({ length: n }, (_, k) => { const at = from + all * k / (n - 1); while (j < highs.length - 1 && highs[j + 1]![0] <= at) j++; const [a, x] = highs[j]!, [b, y] = highs[j + 1] ?? highs[j]!; return b > a ? x + (y - x) * Math.min(1, Math.max(0, (at - a) / (b - a))) : x; });
      return { heights: even.map((_, k) => { const near = even.slice(Math.max(0, k - 2), k + 3); return Math.round(near.reduce((t, x) => t + x, 0) / near.length * 10) / 10; }), metres: all };
    },
    /** Watts over the first so many seconds of it, in `n` even shares, each the mean of what was heard in it: null where nothing was. It's by the time that counts, so a pause is no part of it. */
    watts(n: number, secs: number): (number | null)[] {
      const all = Array.from({ length: n }, () => [0, 0] as [number, number]), each = secs * 1000 / n; if (!(each > 0)) return all.map(() => null);
      for (const [i, w] of s.pwr.entries()) { const at = all[Math.floor(Math.max(0, counted[i]! - 1) / each)]; if (w !== null && at) { at[0] += w; at[1]++; } } return all.map(([sum, k]) => k ? Math.round(sum / k) : null);
    },
    laps: laps as readonly Lap[], lost: lost as readonly Lost[], fixes: fixes as readonly Fix[],
    get on() { return on; }, /** nothing more can be put in it */ get ended() { return ended; }, get metres() { return live.distance; }, get climb() { return climb; }, get acc() { return acc; }, /** ms: the last thing it heard */ get last() { return heard; }, /** ms: the last place that was believed */ get found() { return found; }, get count() { return count; }, /** whether a sensor said anything at all */ get sensed() { return sensed; },
    /** For a file or a chart: a sample a second at most, its time counted from the start with the pauses in it, as a watch does. */
    activity(name: string) {
      // (one kind of height: from one to the other is a step of many metres that nobody climbed)
      const highs = s.ele.filter((e) => e !== null).length, best = close.filter(Boolean).length * 2 >= highs; return asActivity({ ...live, s: { ...s, ele: best ? s.ele.map((e, i) => close[i] ? e : null) : s.ele } }, name);
    },
    /** What's sent. Throws with less than a second of it. */
    file(name: string): { file: ArrayBuffer; minutes: number; distance?: number; climb?: number } {
      // (how hard it was isn't in it: InFlite works that out, from what they could do on the day)
      const a = this.activity(name), file = fitFromActivity(a, { ...summarise(a), moving: Math.round(moved / 1000), ascent: Math.round(climb), ftp: undefined, tss: undefined, iF: undefined });
      return { file: file.slice().buffer as ArrayBuffer, minutes: Math.max(1, Math.round(ms / 60e3)), ...(live.distance > 0 ? { distance: Math.round(live.distance) } : {}), ...(climb > 0 ? { climb: Math.round(climb) } : {}) };
    },
  };
}
/** At the very same moment it begins before a reading, and anything else that happened came after it: a phone that was stopped is paused at its last. */
const first = (m: Mark, r: Reading) => m.at < r.ms || m.at === r.ms && (m.is === 'start' || m.is === 'resume');
/** One that's been read back. */
export function whole(ride: Pick<Ride, 'sport' | 'indoor' | 'started'>, readings: readonly Reading[], marks: readonly Mark[], how?: { join?: boolean }): Machine {
  const m = machine({ ...ride, sport: ride.sport as RideSport }, how); let i = 0; for (const r of readings) { while (i < marks.length && first(marks[i]!, r)) m.mark(marks[i++]!); m.take(r); } while (i < marks.length) m.mark(marks[i++]!); return m;
}
