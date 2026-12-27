// Two hundred things to work out, made up from a seed: nothing in them is anyone's. tools/fit-golden.mjs gives them to 1.0's own functions and keeps
// the answers beside this file; golden.test.ts gives the same to ours. So this takes whichever set of sums it's handed, and imports none.
import { createHash } from 'node:crypto';
import type * as Gen1 from '../../src/gen1.js';
import type { PlanAsk } from '../../src/plan.ts';

export type Sums = typeof Gen1; type Act = Gen1.Act; type Col = (number | null)[];
/** The same numbers every time, from a name. */
export function rng(seed: string): () => number { let x = 0; for (const c of seed) x = Math.imul(x, 31) + c.charCodeAt(0) | 0; return () => { x = x + 0x6d2b79f5 | 0; let t = Math.imul(x ^ x >>> 15, 1 | x); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const DAY = 864e5, dayOf = (wall: number) => new Date(wall).toISOString().slice(0, 10), wallOf = (day: string) => Date.parse(`${day}T00:00:00Z`), on = (day: string, n: number) => dayOf(wallOf(day) + n * DAY);
const to = (v: number, places: number) => Math.round(v * 10 ** places) / 10 ** places;

/* ---- a hundred recordings ---- */
const SPORTS = ['ride', 'ride', 'run', 'ride', 'swim', 'ride', 'run', 'ride', 'walk', 'row'] as const, PACE = { ride: 8.2, run: 3.2, swim: 1.1, walk: 1.4, row: 3 };
const NAMES = ['Round the lanes', 'Down to the harbour', 'Hills & back', 'With Tom <easy>', 'The “long” way', 'Tuesday club'];
/** One that was done. `start` is a wall: what the person's own clock read, as if it were UTC. */
export function rideOf(i: number, o: { secs?: number; every?: number } = {}): Gen1.Finished {
  const r = rng(`ride ${i}`), sport = SPORTS[i % 10]!, all = i === 0, has = (share: number) => r() < share || all, indoor = !all && sport !== 'walk' && r() < .25, bike = sport === 'ride' || sport === 'row';
  // (some at twenty past midnight, which is yesterday by the server's clock)
  const start = Date.UTC(2026, 0, 3 + Math.floor(i * 3.6)) + (i % 9 === 4 ? 20 * 60e3 : (6 + Math.floor(r() * 13)) * 36e5 + Math.floor(r() * 60) * 60e3), every = o.every ?? (r() < .6 ? 1 : 0), secs = o.secs ?? 900 + Math.floor(r() ** 2 * 9000);
  const placed = !indoor && has(.85), far = has(.8) || placed, s: Gen1.Samples = { t: [], lat: placed ? [] : null, lon: placed ? [] : null, ele: placed && has(.9) ? [] : null, hr: has(.7) ? [] : null, cad: bike && has(.8) ? [] : null, pwr: bike && has(.65) ? [] : null, spd: far && has(.7) ? [] : null, dist: far && has(.75) ? [] : null };
  const strong = 150 + r() * 130, work = 240 + Math.floor(r() * 5) * 60, drop = r() < .3, stop = i % 25 === 7 ? 4500 : r() < .3 ? 420 : 0, stopAt = secs * (.3 + r() * .4), lapEvery = r() < .4 ? 600 + Math.floor(r() * 600) : 0, laps: Gen1.RecordedLap[] = [];
  let t = 0, dist = 0, lat = 50.8 + r() * 3, lon = -2 + r() * 2, ele = 40 + r() * 200, turn = r() * 6, heart = 95, stopped = false, lapAt = 0, lapFrom = 0;
  while (t <= secs + (stopped ? stop : 0)) {
    const hard = Math.floor(t / work) % 3 === 1, slope = Math.sin(t / 400 + i) * 3, watts = strong * (hard ? 1.25 : .8) * (1 + (r() - .5) * .3) + slope * 12, speed = PACE[sport] * (hard ? 1.12 : .95) * (1 - slope * .05) * (1 + (r() - .5) * .08), lost = drop && t % 900 < 25;
    heart += (110 + (hard ? 58 : 30) + t / 900 - heart) / 40;
    s.t.push(t); s.pwr?.push(lost ? null : Math.max(0, Math.round(watts))); s.hr?.push(lost ? null : Math.round(heart + r() * 2)); s.cad?.push(Math.round(sport === 'ride' ? 86 + (r() - .5) * 8 : 28)); s.spd?.push(to(speed, 3)); s.dist?.push(to(dist, 2)); s.ele?.push(to(ele, 1)); s.lat?.push(lost ? null : to(lat, 7)); s.lon?.push(lost ? null : to(lon, 7));
    let step = every || 1 + Math.floor(r() * 5); if (stop && !stopped && t >= stopAt) { step = stop; stopped = true; } const going = Math.min(step, 10);
    if (lapEvery && t - lapAt >= lapEvery) { laps.push({ start: lapAt, secs: t - lapAt, dist: far ? to(dist - lapFrom, 2) : null }); lapAt = t; lapFrom = dist; }
    dist += speed * going; ele += slope / 100 * speed * going; turn += (r() - .48) * .05; lat += Math.cos(turn) * speed * going / 111320; lon += Math.sin(turn) * speed * going / 111320 / Math.cos(lat * Math.PI / 180); t += step;
  }
  if (lapEvery && s.t.at(-1)! > lapAt) laps.push({ start: lapAt, secs: s.t.at(-1)! - lapAt, dist: far ? to(dist - lapFrom, 2) : null });
  return { sport, indoor: indoor || !placed, start, name: NAMES[i % NAMES.length]!, device: 'InFlite', s, laps };
}
/** The numbers it's worked out with. */
export const numbersOf = (i: number): Required<Gen1.Thresholds> => { const r = rng(`numbers ${i}`); return { ftp: 180 + Math.round(r() * 140), lthr: 155 + Math.round(r() * 20), maxHr: 180 + Math.round(r() * 15), runPace: 230 + Math.round(r() * 90), css: 90 + Math.round(r() * 40) }; };
/** The file it comes in. A GPX has nothing to say without a place. */
export const fileOf = (i: number, a: Gen1.Finished, G: Sums, sum?: Gen1.Sum): { kind: 'fit'; bytes: Uint8Array } | { kind: 'gpx' | 'tcx'; text: string } => { const gpx = i % 3 === 1 ? G.gpxFromActivity(a) : null; return gpx !== null ? { kind: 'gpx', text: gpx } : i % 3 === 2 ? { kind: 'tcx', text: G.tcxFromActivity(a, sum) } : { kind: 'fit', bytes: G.fitFromActivity(a, sum) }; };
export const readOf = (file: ReturnType<typeof fileOf>, name: string, G: Sums): Gen1.Activity => file.kind === 'fit' ? G.activityFromFit(file.bytes, name)[0]! : file.kind === 'gpx' ? G.activityFromGpx(file.text, name) : G.activityFromTcx(file.text, name);
/** What it comes to: read back from its file, and worked out. */
export function recordingOf(i: number, G: Sums): { file: Uint8Array | string; read: object; sum: Gen1.Sum; staying: object; shape: number[] | null; review: object } {
  const file = fileOf(i, rideOf(i), G), a = readOf(file, `${i}.${file.kind}`, G), n = numbersOf(i), sum = G.summarise(a, n), { s, laps, ...of } = a;
  const w = G.WORKOUTS[i % G.WORKOUTS.length]!, review = G.reviewWorkout(w, a, { ftp: n.ftp, thresholdSpeed: 1000 / n.runPace });
  return { file: file.kind === 'fit' ? file.bytes : file.text, read: { ...of, laps, n: s.t.length, moving: G.movingOf(a) }, sum, staying: G.stayingOf(a), shape: G.routeShape(a.s), review: { ...review, efforts: s.pwr ? G.efforts(G.flatten(w), G.perSecond(a).pwr, n.ftp) : null } };
}

/* ---- fifty plans ---- */
/** Rides of one a person might have: figures only, starting at walls. */
export function actsOf(seed: string, today: string, days: number, share: number, runs: boolean): Act[] {
  const r = rng(seed), out: Act[] = [], ftp = 200 + r() * 80;
  for (let d = -days; d < 0; d++) {
    if (r() > share) continue; const sport = runs && r() < .25 ? 'run' : r() < .04 ? 'walk' : 'ride', long = (wallOf(today) + d * DAY) / DAY % 7 === 2, secs = Math.round((long ? 7000 : 2700) + r() * 3600), iF = to(.6 + r() * .35, 3), powered = sport === 'ride' && r() < .8, start = wallOf(today) + d * DAY + (r() < .1 ? 20 * 60e3 : (7 + Math.floor(r() * 12)) * 36e5);
    const at = (k: number, fall: number) => Math.round(ftp * k * (1 - r() * fall)), sum: Partial<Gen1.Sum> = { secs, moving: secs - Math.floor(r() * 200), dist: Math.round(secs * (sport === 'ride' ? 8 : sport === 'run' ? 3 : 1.4)), ascent: Math.round(r() * 900), avgSpd: 8 };
    if (powered) { const hard = Math.round(secs * Math.max(0, iF - .62)); Object.assign(sum, { ftp: Math.round(ftp), kind: 'power', np: Math.round(ftp * iF), avgPwr: Math.round(ftp * iF * .93), iF, tss: Math.round(secs / 36 * iF * iF), kj: Math.round(ftp * iF * .93 * secs / 1000), avgHr: 125 + Math.round(iF * 30), zones: [Math.round(secs * .2), secs - Math.round(secs * .2) - 3 * hard, hard, hard, Math.round(hard / 2), Math.round(hard / 4), Math.round(r() * 60)], curve: { 5: at(3.6, .3), 15: at(2.6, .3), 30: at(2, .3), 60: at(1.6, .25), 120: at(1.35, .2), 300: at(1.18, .15), 600: at(1.08, .12), 1200: at(1.02, .1), 1800: at(.97, .1), 3600: at(.92, .12) } });
      if (secs > 5400) sum.drift = to(r() * 9, 1); if (r() < .15) Object.assign(sum, { effFam: [1, 2, 4][Math.floor(r() * 3)], effFtp: 960 + Math.floor(r() * 250), effortPct: 93 + Math.floor(r() * 12), efforts: 4, held: r() < .7 ? 4 : 2 }); }
    else if (r() < .6) Object.assign(sum, { kind: 'hr', avgHr: 130 + Math.round(r() * 25), tss: Math.round(secs / 36 * iF * iF) });
    out.push({ id: `made-${d + days}`, name: NAMES[Math.floor(r() * NAMES.length)]!, start, sport, sum });
  }
  return out;
}
const WEEKS = [[0, 60, 60, 60, 0, 150, 90], [0, 60, 0, 60, 0, 120, 90], [45, 60, 45, 75, 30, 180, 120], [0, 0, 60, 0, 0, 120, 0], [60, 90, 60, 90, 60, 240, 150], [0, 45, 45, 0, 45, 90, 0]], AIMS = ['balanced', 'endurance', 'threshold', 'topend'] as const, LEVELS = ['none', 'some', 'regular', 'lots'] as const;
/** One in the older engine's half (0 to 24) has a run, a swim or an event in it. */
export function askOf(i: number, G: Pick<Sums, 'compose' | 'workoutById'>): PlanAsk {
  const r = rng(`plan ${i}`), older = i < 25;
  // (the days the clocks change among them, in Britain, California and New Zealand)
  const today = ['2026-03-29', '2026-10-25', '2026-03-08', '2026-11-01', '2026-04-05', '2026-09-27', '2026-03-31', '2026-10-23'][i % 10] ?? on('2026-01-04', Math.floor(i * 13.7)), run = older && i % 3 === 0, swim = older && i % 4 === 1, aim = AIMS[i % 4]!, level = LEVELS[Math.floor(r() * 4)]!, history = [0, 20, 60, 126][Math.floor(r() * 4)]!, since = on(today, -Math.floor(r() * 90)), ftp = 200 + Math.round(r() * 80);
  const nights: PlanAsk['nights'][number][] = [], checks: PlanAsk['checks'] = {}, records: Gen1.Prescription[] = [], wet: string[] = [], held: PlanAsk['held'][number][] = [];
  if (r() < .6) { const low = r() < .3 ? 8 : 0; for (let d = -45; d <= 0; d++) if (r() < .92) nights.push({ day: on(today, d), hrv: Math.round(60 + r() * 10 - (d > -7 ? low : 0)), rest: Math.round(48 + r() * 4), minutes: Math.round(380 + r() * 100), score: 60 + Math.round(r() * 35) }); }
  for (let d = -10; d <= 0; d++) if (r() < .3) checks[on(today, d)] = { sleep: Math.floor(r() * 3), legs: Math.floor(r() * 3), mood: Math.floor(r() * 3) };
  for (let d = 0; d < 7; d++) if (r() < .3) wet.push(on(today, d));
  if (!older) for (let d = -40; d < 0; d += 3 + Math.floor(r() * 4)) { const family = (['threshold', 'vo2', 'endurance', 'sprint'] as const)[Math.floor(r() * 4)]!, workout = G.compose(family, 60, { ftp }); if (workout) records.push({ id: `p${i}${-d}`, day: on(today, d), ftp, created: wallOf(on(today, d)), workout, ...(r() < .8 ? { feedback: { completion: r() < .8 ? 'completed' : 'reduced', reason: r() < .85 ? 'none' : 'fatigue', effort: 5 + Math.floor(r() * 4) } } : {}) }); }
  if (i % 5 === 2) held.push({ day: on(today, 2 + Math.floor(r() * 4)), workout: i % 2 ? null : { ...G.workoutById('ss-3x12')!, about: 'Chosen' } as PlanAsk['held'][number]['workout'] });
  return { today, settings: { days: WEEKS[Math.floor(r() * WEEKS.length)]!, run, swim, aim, mode: r() < .2 ? 'hold' : 'build', level, plan: { is: 'rhythm', since } }, numbers: { ftp, heart: 168, run: 280, swim: 110 }, acts: actsOf(`plan ${i}`, today, history, .5, run), checks, nights, wet, held,
    ...(older && !run && !swim ? { race: { day: on(today, 3 + Math.floor(r() * 40)), kind: (['sportive', 'race', 'tt'] as const)[i % 3]!, name: 'The Vale Hundred' } } : {}), records };
}
/** The same, as 1.0's engines take it. `at` is when a wall was, by the clock they're run beside. */
export function inputOf(ask: PlanAsk, at: (wall: number) => number): Gen1.Rhythm2Input {
  const { settings: s, numbers: n, race } = ask, key = (day: string) => at(wallOf(day)), by = <T, U>(rows: readonly T[], day: (r: T) => string, f: (r: T) => U) => Object.fromEntries(rows.map((r) => [key(day(r)), f(r)])), since = s.plan.is === 'rhythm' ? s.plan.since : ask.today;
  return { today: key(ask.today), ftp: n.ftp!, paces: { run: 1000 / n.run!, swim: 100 / n.swim! }, acts: ask.acts.map((a) => ({ ...a, start: at(a.start) })), records: ask.records, prefs: { days: s.days, run: s.run, swim: s.swim, mode: s.mode, level: s.level, objective: s.aim, lean: s.aim === 'endurance' ? 'endurance' : s.aim === 'topend' ? 'punch' : 'balanced', start: key(on(since, -((new Date(wallOf(since)).getUTCDay() + 6) % 7))), at: key(since), ...(race ? { event: { date: key(race.day), kind: race.kind, name: race.name } } : {}) },
    feel: by(Object.entries(ask.checks), ([d]) => d, ([, f]) => f!), wet: by(ask.wet, (d) => d, () => true), well: by(ask.nights, (x) => x.day, (x) => ({ hrv: x.hrv ?? null, hrv_lo: x.low ?? null, hrv_hi: x.high ?? null, rhr: x.rest ?? null, sleep: x.minutes === undefined ? null : x.minutes * 60, score: x.score ?? null })), swaps: by(ask.held, (h) => h.day, (h) => h.workout?.id ?? null), resolveWorkout: (id) => ask.held.find((h) => h.workout?.id === id)?.workout ?? null };
}
export const planned = (i: number, G: Sums, at: (wall: number) => number): Gen1.Plan | Gen1.Rhythm2Plan => i < 25 ? G.rhythmPlan(inputOf(askOf(i, G), at)) : G.rhythm2Plan(inputOf(askOf(i, G), at));

/* ---- twenty programmes, from Mondays through the year ---- */
export const programmeOf = (i: number, G: Sums, at: (wall: number) => number): object => { const plan = G.PLANS[i % 5]!, monday = on('2026-01-05', 7 * Math.floor(i * 2.6)); return { id: plan.id, weeks: G.layOut(plan, at(wallOf(monday))) }; };

/* ---- and thirty more: how a year went, what they could do, and when to go ---- */
export function moreOf(i: number, G: Sums, at: (wall: number) => number): object {
  const today = on('2026-02-27', i * 11), r = rng(`more ${i}`), acts = actsOf(`more ${i}`, today, 200, .55, i % 2 === 0).map((a) => ({ ...a, start: at(a.start) })), now = at(wallOf(today)), from = G.addDays(now, -199), weight = 62 + Math.round(r() * 20);
  if (i >= 20) { // (the hours are real ones, with the place's own offset, whoever's clock it is)
    const t0 = wallOf(today) - 36e5, hours = Array.from({ length: 96 }, (_, h) => ({ t: t0 + h * 36e5, day: h % 24 > 6 && h % 24 < 20, temp: Math.round(8 + 6 * Math.sin((h % 24 - 9) / 4) + r() * 3), wind: Math.round(r() * 35), gust: Math.round(20 + r() * 30), dir: Math.round(r() * 359), pop: Math.round(r() ** 2 * 100), rain: r() < .2 ? 1 : 0 })), wx = { offset: 3600, hours }, wx2 = { offset: 3600, hours: hours.map((h, j) => ({ ...h, pop: hours[95 - j]!.pop })) };
    return { real: true, best: G.bestWindow(wx, { secs: 5400 + i * 300, now: t0 + 5 * 36e5, sport: i % 2 ? 'run' : 'ride', avoid: [[t0 + 30 * 36e5, t0 + 40 * 36e5]] }), wet: G.wetDays(wx), together: G.bestTogether(wx, wx2, { now: t0 }) };
  }
  if (i < 10) { const days = G.dailyStress(acts), series = G.fitness(days, from, now); return { last: series.slice(-3), said: G.formSaid(series.at(-1)!.tsb), signals: G.loadSignals(series), bests: G.bests(acts), weekly: G.weekly(acts, now), split: G.intensity(acts, G.addDays(now, -42)), streak: G.modelStreak(acts, now), ever: G.allTime(acts, now), year: G.yearReview(acts, 2026, series), efficiency: G.efficiency(acts, G.addDays(now, -90)), map: G.heatmap(days, now, 12) }; }
  const curve = G.bestCurve(acts), model = G.powerModel(curve, { weight }); return { model, type: G.phenotype(curve, weight, model?.mftp), history: G.ftpHistory(acts, now, 12, weight), records: G.newRecords(acts, now), weeks: G.weeklyZones(acts, now, 8), insights: G.insights({ acts, today: now, weight, ftp: 250, model }), engine: G.modelEfficiency(acts, now), rest: G.readiness({ tsb: -8 + i, feel: { sleep: 1, legs: 2, mood: 1 } }) };
}

/* ---- an answer, as it's kept ---- */
/** With each time in it as the clock here reads it, so that the same day on any clock is the same answer; and no finer than a millionth. */
export function plain(x: unknown): unknown {
  const real = !!x && typeof x === 'object' && 'real' in x, read = (ms: number) => { const d = new Date(ms), p = (n: number) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`; }, time = (n: number) => !real && n > 1.6e12 && n < 2e12;
  const go = (v: unknown): unknown => { if (typeof v === 'number') return Number.isFinite(v) ? time(v) ? read(v) : Math.round(v * 1e6) / 1e6 + 0 : String(v); if (!v || typeof v !== 'object') return typeof v === 'function' ? undefined : v; if (Array.isArray(v) || ArrayBuffer.isView(v)) return Array.from(v as ArrayLike<unknown>, (y) => go(y) ?? null); return Object.fromEntries(Object.entries(v).filter(([, y]) => y !== undefined && typeof y !== 'function').map(([k, y]) => [/^a?\d{13}$/.test(k) && time(Number(k.replace('a', ''))) ? read(Number(k.replace('a', ''))) : k, go(typeof y === 'string' && /^a\d{13}$/.test(y) ? Number(y.slice(1)) : y)])); };
  return go(x);
}
const hash = (x: Uint8Array | string) => createHash('sha256').update(x).digest('base64url').slice(0, 12), of = (x: unknown) => hash(JSON.stringify(plain(x)) ?? 'none');
/** The two hundred, as they're kept: what's worth reading when one's different, and the whole of the rest as a mark. */
export const recordingAnswer = (i: number, G: Sums): object => { const r = recordingOf(i, G); return { file: hash(r.file), read: plain(r.read), sum: plain(r.sum), staying: plain(r.staying), shape: of(r.shape), review: of(r.review) }; };
export const planAnswer = (i: number, G: Sums, at: (wall: number) => number): { days: [day: string, id: string | null, minutes: number, load: number, is: string][]; all: string } => { const p = planned(i, G, at); return { days: p.days.map((d) => [String(plain(d.date)).slice(0, 10), d.id, d.mins, d.tss, [d.hard && 'hard', d.done && 'done', d.missed && 'missed'].filter(Boolean).join(' ')]), all: of(p) }; };
export const programmeAnswer = (i: number, G: Sums, at: (wall: number) => number): object => { const p = programmeOf(i, G, at) as { id: string; weeks: ReturnType<Sums['layOut']> }; return { id: p.id, weeks: p.weeks.length, from: String(plain(p.weeks[0]!.days[0]!.date)).slice(0, 10), to: String(plain(p.weeks.at(-1)!.days[6]!.date)).slice(0, 10), all: of(p) }; };
export const moreAnswer = (i: number, G: Sums, at: (wall: number) => number): object => { const m = moreOf(i, G, at); return Object.fromEntries(Object.entries(m).filter(([k]) => k !== 'real').map(([k, v]) => [k, 'real' in m ? of({ real: true, v }) : of(v)])); };
export const HOW_MANY = { recordings: 100, plans: 50, programmes: 20, more: 30 };
export const ANSWERS: { [K in keyof typeof HOW_MANY]: (i: number, G: Sums, at: (wall: number) => number) => object } = { recordings: recordingAnswer, plans: planAnswer, programmes: programmeAnswer, more: moreAnswer };
