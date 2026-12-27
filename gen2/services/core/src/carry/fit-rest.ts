// Everything of someone's Fitness but the activities: numbers, nights, what they've chosen, their own workouts, goals, races and
// what was asked of them. It's read and kept whole before the switch, and `made` says what it becomes here, writing nothing,
// so that both sides can be counted while there's still time to say what wouldn't come.
import { FitSettings, Refused, Workout, Went, type Goal, type NumberEntry, type NumberName, type Race, type UnitsKept } from '@inflite/contract';
import { oldDay, session, workoutById, workoutFromId } from '@inflite/fit';
import { hashText, together } from '@inflite/server';
import { FRESH } from '../fitness/settings.ts';
import { bytes } from '../store.ts';
import { clip, count } from '../views/say.ts';
import { addDays, dayAt } from '../views/when.ts';
import { onlyThis, type Go } from './fit-copy.ts';
import { blank, keep, moreOf, rawOf, rowsOf, type Counted } from './fit-rows.ts';
import { askedThere, savedThere, socialThere, trialThere, trialsThere, type Asked1, type Me, type OldNight, type OldOffer, type OldState, type OldTime, type OldWorkout, type Trial } from './fit-there.ts';
import { hands } from './hands.ts';
import { onto } from './outings.ts';
import type { Carried } from './run.ts';

export interface Kept1 { ver: number; data: OldState; offers: OldOffer[] }
export interface Trial1 { key: Trial['key']; value: Record<string, unknown> }
export interface Rest { set: Kept1; nights: { garmin: OldNight[]; health: OldNight[] }; times: OldTime[]; asked: Asked1[]; trials: Trial1[]; clubs: string[]; saved: number; route: Carried[]; outings: Carried[] }
export const KINDS = ['settings', 'nights', 'times', 'prescriptions', 'trial', 'social', 'route', 'outing'];
const byDay = (was: OldNight[], now: OldNight[]) => [...new Map([...was, ...now].map((n) => [n.day, n])).values()].sort((a, b) => a.day < b.day ? -1 : 1);

/** The row that stands for a planned route it can't be asked about, though it answers for everything else. */
export const UNSAID = 'unsaid', NOT_SAID = 'The older InFlite didn’t say whether there’s a planned route. It’s asked again by itself.', ASKS = 5;
/** The route they have planned there. A few goes at asking, and then nothing else waits to hear: it's one that can't be brought, and says so until it can be asked again. */
async function routeThere(g: Go, had: Carried[]): Promise<Carried[]> {
  const { c, db } = g; let route: Awaited<ReturnType<typeof hands.route.readRoute>>; try { route = await hands.route.readRoute(c); } catch (e) {
    if (!(e instanceof Refused && e.code === 'not_found') && !await onlyThis(c, e, g.now)) throw e; const was = had.find((x) => x.ref === UNSAID), row = { ...(was ?? blank(c, 'route', UNSAID, {})), tries: (was?.tries ?? 0) + 1, at: g.now };
    if (row.tries < ASKS) { await together(db, keep(db, g.me, [{ ...row, state: 'found', error: null }])); throw new Refused('source_down'); }
    // (what it said of it before still stands)
    const said = had.filter((x) => x.ref !== UNSAID); return said.length ? said : [{ ...row, state: was?.state === 'left' ? 'left' : 'stuck', error: NOT_SAID }];
  }
  if (!route) return []; const r = had.find((x) => x.ref === route.ref && x.part === route.version), to = hands.route.checkRoute(route.raw); return [{ ...(r ?? blank(c, 'route', route.ref, route.raw, { part: route.version })), ...('say' in to ? { state: r?.state === 'left' ? 'left' as const : 'stuck' as const, error: to.say } : { state: 'copied' as const, error: null }) }];
}

/** All of it, asked for afresh, and kept in place of what was. What it only has for sixty days is added to what it had when it was last asked. */
export async function readRest(g: Go, me: Me): Promise<void> {
  const { c, db } = g, had = await rowsOf(db, g.me, KINDS), one = <T>(kind: string) => { const r = had.find((x) => x.kind === kind); return r ? rawOf<T>(r) : undefined; }, rows: Carried[] = [];
  const social = await socialThere(c), saved = social.me ? await savedThere(c) : 0, asked = await askedThere(c), trials = await trialsThere(c), old = one<Rest['nights']>('nights');
  rows.push(blank(c, 'settings', 'me', { ver: me.ver, data: me.data ?? {}, offers: me.offers ?? [] } satisfies Kept1), blank(c, 'nights', 'nights', { garmin: byDay(old?.garmin ?? [], me.garmin?.well ?? []), health: byDay(old?.health ?? [], me.health?.well ?? []) }), blank(c, 'times', 'times', me.times ?? []),
    blank(c, 'prescriptions', 'rhythm2', [...new Map([...one<Asked1[]>('prescriptions') ?? [], ...asked].map((a) => [a.id, a])).values()]), blank(c, 'social', 'social', { clubs: (social.clubs ?? []).filter((x) => x.mine || x.joined).map((x) => x.name), saved }));
  for (const t of trials) {
    const ref = `trial:${t.key.join(':')}`, was = had.find((r) => r.ref === ref), more = JSON.stringify({ revision: t.revision }); if (was && was.more === more) { rows.push(was); continue; }
    let value = await trialThere(c, t.key) as Record<string, unknown> | null; if (value && bytes(JSON.stringify(value)) > 1_500_000) value = { ...value, coords: [] }; rows.push(blank(c, 'trial', ref, { key: t.key, value: value ?? {} } satisfies Trial1, { more }));
  }
  rows.push(...await routeThere(g, had.filter((x) => x.kind === 'route')));
  // (one that was brought before, and that they've no longer said yes to there, isn't brought again)
  const outs = await hands.outings.readOutings(c), were = had.filter((x) => x.kind === 'outing'); rows.push(...outs.map((r) => onto(r, were.find((x) => x.ref === r.ref))), ...were.filter((x) => (x.item ?? x.out) !== null && !outs.some((r) => r.ref === x.ref)).map((x) => ({ ...x, state: 'left' as const })));
  const now = new Set(rows.map((r) => `${r.ref}\n${r.part}`)), over = had.filter((r) => !now.has(`${r.ref}\n${r.part}`) && r.out === null && r.item === null);
  await together(db, [...over.length ? [db.prepare("DELETE FROM carried WHERE account = ?1 AND area = 'fitness' AND (ref, part) IN (SELECT json_extract(value, '$[0]'), json_extract(value, '$[1]') FROM json_each(?2))").bind(g.me, JSON.stringify(over.map((r) => [r.ref, r.part])))] : [], ...keep(db, g.me, rows)]);
}
export async function restOf(g: Pick<Go, 'db' | 'me'>): Promise<Rest> {
  const all = await rowsOf(g.db, g.me, KINDS), of = <T>(kind: string, none: T): T => { const r = all.find((x) => x.kind === kind); return r ? rawOf<T>(r) : none; }, social = of('social', { clubs: [] as string[], saved: 0 });
  return { set: of<Kept1>('settings', { ver: 0, data: {}, offers: [] }), nights: of('nights', { garmin: [], health: [] }), times: of('times', []), asked: of('prescriptions', []), trials: all.filter((r) => r.kind === 'trial').map((r) => rawOf<Trial1>(r)), ...social, route: all.filter((r) => r.kind === 'route'), outings: all.filter((r) => r.kind === 'outing' && r.state !== 'left') };
}

/* ---- what it becomes ---- */
export interface OneRace { id: string; name: string; kind: Race['kind']; day: string; data: Pick<Race, 'starts' | 'target' | 'bike' | 'plan' | 'result'>; /** in the diary, if it's to come: only the one the plan there was aimed at is */ aim: boolean }
export interface Made {
  settings: FitSettings; units?: UnitsKept; numbers: NumberEntry[]; nights: { day: string; source: string; hrv: number | null; hrv_low: number | null; hrv_high: number | null; rest: number | null; minutes: number | null; score: number | null }[]; checks: { day: string; sleep: number | null; legs: number | null; mood: number | null }[];
  workouts: Workout[]; goals: { id: string; kind: Goal['kind']; value: number; by: string | null }[]; gear: { id: string; name: string; data: object; since: string }[]; races: OneRace[]; /** their own, by the name each went by there */ own: Map<string, Workout>; given: { id: string; /** its id there */ ref: string; day: string; workout: Workout; went: Went | null; state: 'planned' | 'done' | 'reduced' | 'skipped'; activity: string | null; made: number }[];
  /** what they've put on days from today on: a workout there or here, or null for a day off. None when it's the plan here that stands */ swaps: Map<string, string | null>;
  /** how many things there were, and how many of them this is */ there: number; here: number; /** what wouldn't come, in words */ lost: string[];
}
const num = (v: unknown): number | undefined => typeof v === 'number' && Number.isFinite(v) ? v : undefined, pos = (v: unknown) => { const n = num(v); return n !== undefined && n > 0 ? n : undefined; }, within = (v: number, low: number, high: number) => Math.min(high, Math.max(low, v)), whole = (v: unknown) => { const n = num(v); return n === undefined ? null : Math.round(n); };
const SPORT = Workout.shape.sport, sportOf = (s: unknown) => { const p = SPORT.safeParse(s); return p.success ? p.data : 'ride' as const; };
/** A workout from there, or one its engines make, in the shape it's kept in here. Null when there's nothing in it to do. */
export function shaped(w: Partial<OldWorkout> | null | undefined, id = w?.id ?? 'session'): Workout | null {
  type S = NonNullable<OldWorkout['steps']>[number]; if (!w) return null; const step = (s: S) => { const secs = pos(s.secs), metres = pos(s.metres), cad = Array.isArray(s.cad) && s.cad.length === 2 && s.cad.every((x) => num(x) !== undefined) ? s.cad.map((x) => Math.round(within(x, 20, 250))) : undefined; return { kind: s.kind, ...(secs !== undefined ? { secs: Math.round(within(secs, 1, 86400)) } : metres !== undefined ? { metres: within(metres, 1, 1e6) } : { secs: 60 }), from: within(num(s.from) ?? .65, 0, 5), ...(num(s.to) === undefined ? {} : { to: within(s.to!, 0, 5) }), ...(cad ? { cad } : {}), ...(s.name ? { name: clip(s.name, 40) } : {}), ...(s.note ? { note: clip(s.note, 100) } : {}) }; };
  const p = Workout.safeParse({ id: clip(id, 80), sport: sportOf(w.sport), kind: clip(w.kind ?? '', 30), name: clip(w.name ?? '', 60) || 'Session', about: clip(w.about ?? '', 500), steps: (w.steps ?? []).slice(0, 300).map((s) => s.repeat ? { repeat: Math.round(within(s.repeat, 1, 100)), steps: (s.steps ?? []).slice(0, 300).map(step) } : step(s)) }); return p.success && p.data.steps.length ? p.data : null;
}
/** What a day there was given: one of their own, one from the library, or one its engines made from its name. */
export function workoutThere(id: string, own: Map<string, Workout>, ftp?: number): Workout | null { return own.get(id) ?? shaped((/^r2:/.test(id) ? workoutFromId(id, ftp) : workoutById(id) ?? session(id)) as OldWorkout | null, id); }
const AIMS: Record<string, FitSettings['aim']> = { balanced: 'balanced', endurance: 'endurance', threshold: 'threshold', topend: 'topend', punch: 'topend' };
/** What a plan is made of: one that stands keeps all of it. */
const GOES: ReadonlySet<string> = new Set(['days', 'run', 'swim', 'aim', 'mode', 'level', 'plan']), LEVEL = FitSettings.shape.level;
const METRIC: UnitsKept = { temp: 'c', speed: 'kmh', rain: 'mm', distance: 'km', pressure: 'hpa' }, IMPERIAL: UnitsKept = { ...METRIC, speed: 'mph', distance: 'mi' };
export const unitsOf = (d: OldState): UnitsKept | undefined => d.prefs?.units && (d.prefs.units === 'imperial' ? IMPERIAL : METRIC);
const PLANS = new Set(['sportive', 'ftp', 'base', '10k', 'tri']), RACES = new Set<string>(['sportive', 'race', 'tt']), PACING = 256 * 1024;

/** `first`: the day of the first thing they did, which is when a number with no day of its own is said to be from. `had`: what they've chosen here. `own`: it was here first, so it stands, and the older one's word is taken only for what they've never said here. (Otherwise they went back and chose again there, and that's right) */
export async function made(r: Rest, o: { id: string; zone: string; now: number; first: string | null; had?: Partial<FitSettings>; own?: boolean }): Promise<Made> {
  const { zone, now } = o, d = r.set.data, p = d.profile ?? {}, prefs = d.prefs ?? {}, units = unitsOf(d), today = dayAt(zone, now), first = o.first && o.first < today ? o.first : today, day = (key: number) => oldDay(key, zone), lost: string[] = []; let there = 0, here = 0; const all = <T, R>(from: T[], f: (x: T) => R | null): R[] => { there += from.length; const to = from.flatMap((x) => { const y = f(x); return y === null ? [] : [y]; }); here += to.length; return to; }, hash = async (...x: unknown[]) => (await hashText(JSON.stringify([o.id, ...x]))).slice(0, 32);
  const said = new Map<string, NumberEntry>(), put = (what: NumberName, on: string, value: number, how: NumberEntry['how']) => { said.set(`${what} ${on}`, { what, day: on, value, how }); };
  // (two of one day there are one here: the later of them, which is what it went by)
  all((p.ftpLog ?? []).filter((e) => Array.isArray(e) && num(e[0]) !== undefined && pos(e[1]) !== undefined), ([at, watts, mine]) => { put('ftp', day(at), watts, mine ? 'you' : 'seen'); return 1; });
  const last = [...said.values()].sort((a, b) => a.day < b.day ? -1 : 1).at(-1); if (pos(p.ftp) !== undefined && last?.value !== p.ftp) put('ftp', last ? today : first, p.ftp!, last ? p.set?.includes('ftp') ? 'you' : 'seen' : 'older');
  all((['lthr', 'maxHr', 'restHr', 'weight', 'heightCm', 'runPace', 'css'] as const).filter((k) => pos(p[k]) !== undefined), (k) => { put(({ lthr: 'heart', maxHr: 'max', restHr: 'rest', weight: 'weight', heightCm: 'height', runPace: 'run', css: 'swim' } as const)[k], first, p[k]!, 'older'); return 1; });
  const night = (source: string) => (n: OldNight): Made['nights'][number] | null => /^\d{4}-\d\d-\d\d$/.test(n.day) ? { day: n.day, source, hrv: num(n.hrv) ?? null, hrv_low: num(n.hrv_lo) ?? null, hrv_high: num(n.hrv_hi) ?? null, rest: whole(n.rhr), minutes: num(n.sleep) === undefined ? null : Math.round(n.sleep! / 60), score: whole(n.score) } : null, nights = [...all(r.nights.garmin, night('garmin')), ...all(r.nights.health, night('apple-health'))];
  const checks = [...new Map(all(Object.entries(d.feel ?? {}).filter(([k]) => num(Number(k)) !== undefined), ([k, v]) => { const f = (x: unknown) => { const n = num(x); return n === undefined ? null : within(Math.round(n), 0, 2); }; return { day: day(Number(k)), sleep: f(v?.sleep), legs: f(v?.legs), mood: f(v?.mood) }; }).map((x) => [x.day, x])).values()];
  const ids = new Map(await Promise.all([...(d.workouts ?? []).map((w) => w.id), ...r.asked.map((a) => a.id)].map(async (id) => [id, await hash('own', id)] as const))), mine = new Map<string, Workout>();
  const own = all(d.workouts ?? [], (w) => { const s = shaped(w, `itm_wk-${ids.get(w.id)}`); if (s) mine.set(w.id, s); else lost.push(`“${clip(w.name ?? 'One workout', 60)}” has nothing in it to do, so it stays in the older InFlite.`); return s; });
  const goals: Made['goals'] = []; if (prefs.goal && pos(prefs.goal.value) !== undefined) { const { kind, value, by } = prefs.goal; goals.push(...all([prefs.goal], () => ({ id: '', kind: kind === 'wkg' ? 'kilo' as const : 'ftp' as const, value, by: num(by) === undefined ? null : day(by!) }))); goals[0]!.id = `itm_gl1-${await hash('goal', kind, value)}`; }
  const y = d.rhythm, gear: Made['gear'] = [], races: OneRace[] = [];
  if (y?.event && num(y.event.date) !== undefined) { const e = y.event, on = day(e.date); all([e], () => 1); races.push({ id: `itm_rc1-${await hash('event', on)}`, name: clip(e.name ?? '', 80) || 'Race', kind: RACES.has(e.kind) ? e.kind as Race['kind'] : 'other', day: on, data: {}, aim: true }); }
  const of = (kind: string) => r.trials.filter((t) => t.key[0] === kind), bikeId = async (name: unknown) => `itm_gr1-${await hash('bike', name)}`;
  for (const t of of('bike')) { const name = String(t.key[1]), v = t.value, cda = num(v.cda), crr = num(v.crr); all([t], () => 1); gear.push({ id: await bikeId(name), name: clip(name, 60) || 'Bike', since: first, data: { ...(cda === undefined ? {} : { cda: within(cda, .12, .9) }), ...(crr === undefined ? {} : { crr: within(crr, .001, .05) }), usual: [], began: 0, look: [] } }); }
  const starts = new Map<number, OneRace>();
  for (const t of of('prediction')) {
    const v = t.value, start = num(v.eventAt) ?? num(t.key[1]); all([t], () => start === undefined ? null : 1); if (start === undefined) continue; const name = clip(String(t.key[2] ?? v.name ?? ''), 80) || 'Time trial', goal = pos(v.goalS) ?? pos(v.timeS); let plan: unknown = v; if (bytes(JSON.stringify(plan)) > PACING) plan = { ...v, coords: [], segments: [] }; if (bytes(JSON.stringify(plan)) > PACING) { plan = undefined; lost.push(`The pacing for ${name} is too long to keep here, so it stays in the older InFlite.`); }
    const bike = typeof v.bike === 'string' ? gear.find((x) => x.name === clip(v.bike as string, 60))?.id : undefined, race: OneRace = { id: `itm_rc1-${await hash('trial', start, name)}`, name, kind: 'tt', day: dayAt(zone, start), aim: false, data: { starts: new Date(start).toISOString(), ...(goal === undefined ? {} : { target: Math.round(goal) }), ...(bike ? { bike } : {}), ...(plan === undefined ? {} : { plan }) } }; races.push(race); starts.set(num(t.key[1]) ?? start, race);
  }
  for (const t of of('result')) { const v = t.value, start = num(t.key[1]) ?? num(v.raceStart), secs = pos(v.actual); all([t], () => start === undefined || secs === undefined ? null : 1); if (start === undefined || secs === undefined) { lost.push('One race’s result has no time in it, so it stays in the older InFlite.'); continue; } let race = starts.get(start); if (!race) races.push(race = { id: `itm_rc1-${await hash('trial', start)}`, name: 'Time trial', kind: 'tt', day: dayAt(zone, start), aim: false, data: { starts: new Date(start).toISOString() } }); race.data.result = { seconds: Math.round(secs) }; }
  const given = all(r.asked.filter((a) => /^\d{4}-\d\d-\d\d$/.test(a.day)), (a): Made['given'][number] | null => {
    const workout = shaped(a.workout); if (!workout) { lost.push(`What was asked of you on ${a.day} can’t be read, so it stays in the older InFlite.`); return null; } const f = a.feedback, w = f ? Went.safeParse({ completion: f.completion, reason: f.reason ?? 'none', effort: within(Math.round(num(f.effort) ?? 0), 0, 10) }) : null, went = w?.success ? w.data : null;
    return { id: `itm_rx1-${ids.get(a.id)}`, ref: a.id, day: a.day, workout, went, state: !went ? 'planned' : went.completion === 'completed' ? 'done' : went.completion, activity: f?.activityId ?? null, made: num(a.created) ?? Date.parse(`${a.day}T06:00:00Z`) };
  });
  const programme = d.plan && PLANS.has(d.plan.id) && num(d.plan.start) !== undefined ? { is: 'programme' as const, id: d.plan.id as 'sportive', from: day(d.plan.start) } : null;
  const chosen = { ...FRESH, ...o.had }, stands = !!o.own && chosen.plan.is !== 'none', pick = <K extends keyof FitSettings>(k: K, theirs: FitSettings[K] | undefined, none: FitSettings[K]): FitSettings[K] => !o.own ? theirs ?? none : theirs === undefined || stands && GOES.has(k) || JSON.stringify(chosen[k]) !== JSON.stringify(FRESH[k]) ? chosen[k] : theirs;
  if (stands ? d.plan || y : d.plan && !programme) lost.push(stands ? 'The plan you’ve chosen here goes on, and the one in the older InFlite isn’t used.' : 'Your training programme isn’t one there is here. Choose another in Fitness.');
  const minutes = y?.days?.length === 7 ? y.days.map((m) => Math.round(within(num(m) ?? 0, 0, 480))) : undefined; if (!stands && y?.days?.some((m) => m > 480)) lost.push('A day with more than 8 hours for training has 8 here, which is the most.');
  const settings = FitSettings.parse({ ...chosen, days: pick('days', minutes, FRESH.days), run: pick('run', y ? !!y.run : undefined, false), swim: pick('swim', y ? !!y.swim : undefined, false), aim: pick('aim', AIMS[y?.objective ?? ''] ?? AIMS[y?.lean ?? ''], 'balanced'), mode: pick('mode', y?.mode ? y.mode === 'hold' ? 'hold' : 'build' : undefined, 'build'), level: pick('level', LEVEL.safeParse(y?.level).data, 'some'), plan: pick('plan', programme ?? (y ? { is: 'rhythm', since: day(num(y.start) ?? num(y.at) ?? now) } : undefined), { is: 'none' }),
    nights: pick('nights', prefs.nights === 'apple' ? 'apple-health' : prefs.nights === 'garmin' ? 'garmin' : undefined, 'auto'), examples: pick('examples', prefs.examples === undefined ? undefined : !!prefs.examples, false), maps: pick('maps', prefs.maps ? prefs.maps === 'always' ? 'now' : 'ask' : undefined, 'ask'), ask: pick('ask', prefs.ask, true) } satisfies Record<keyof FitSettings, unknown>);
  all([1], () => 1); return { settings, ...(units ? { units } : {}), numbers: [...said.values()], nights, checks, workouts: own, own: mine, goals, gear, races, given, there, here, lost, swaps: new Map(Object.entries(stands ? {} : d.swaps ?? {}).flatMap(([k, v]) => { const on = num(Number(k)) === undefined ? '' : day(Number(k)); return on >= today && on <= addDays(today, 60) ? [[on, v] as const] : []; })) };
}

/* ---- written ---- */
const putAll = (db: D1Database, table: string, pk: string[], cols: string[], rows: object[]) => rows.length ? lots(rows).map((l) => db.prepare(`INSERT INTO ${table} (${cols.join(', ')}) SELECT ${cols.map((k) => `json_extract(w.value, '$.${k}')`).join(', ')} FROM json_each(?1) w WHERE true ON CONFLICT (${pk.join(', ')}) DO UPDATE SET ${cols.filter((k) => !pk.includes(k) && k !== 'made').map((k) => `${k} = excluded.${k}`).join(', ')}`).bind(l)) : [];
function lots(rows: object[]): string[] { const out: string[] = []; let lot: string[] = [], size = 0; for (const r of rows) { const j = JSON.stringify(r), n = bytes(j); if (lot.length && size + n > 800_000) { out.push(`[${lot.join()}]`); lot = []; size = 0; } lot.push(j); size += n; } out.push(`[${lot.join()}]`); return out; }
export const SESSION = ['id', 'account', 'day', 'sport', 'workout', 'why', 'eased', 'by', 'held', 'placed', 'state', 'given', 'activity', 'went', 'revision', 'made', 'updated'];
export interface OneSession { id: string; account: string; day: string; sport: string; workout: string; why: string | null; eased: null; by: 'rule' | 'older'; held: number; placed: number | null; state: 'planned' | 'done' | 'reduced' | 'skipped' | 'missed'; given: string | null; activity: string | null; went: string | null; revision: number; made: number; updated: number }
export const putSessions = (db: D1Database, rows: OneSession[]) => putAll(db, 'fit_sessions', ['id'], SESSION, rows);
/** Everything in `made` that has a table here, over whatever this put there before. `races`: with the item each has in the diary. */
export function writeRest(db: D1Database, me: string, m: Made, races: (OneRace & { item: string | null })[], now: number): D1PreparedStatement[] {
  const row = <T extends object>(x: T) => ({ account: me, at: now, updated: now, made: now, revision: 1, ...x });
  return [
    // (their settings here from before, if they've been here and gone back, keep what the older one never knew of)
    db.prepare("INSERT INTO fit_people (account, data, version, plan_due, updated) VALUES (?1, ?2, 1, ?3, ?3) ON CONFLICT (account) DO UPDATE SET data = excluded.data, version = version + 1, plan_due = excluded.plan_due, updated = excluded.updated").bind(me, JSON.stringify(m.settings), now),
    ...putAll(db, 'fit_numbers', ['account', 'what', 'day'], ['account', 'what', 'day', 'value', 'how', 'at'], m.numbers.map(row)), ...putAll(db, 'fit_nights', ['account', 'day', 'source'], ['account', 'day', 'source', 'hrv', 'hrv_low', 'hrv_high', 'rest', 'minutes', 'score', 'at'], m.nights.map(row)), ...putAll(db, 'fit_checks', ['account', 'day'], ['account', 'day', 'sleep', 'legs', 'mood', 'at'], m.checks.map(row)),
    ...putAll(db, 'fit_workouts', ['id'], ['id', 'account', 'name', 'sport', 'workout', 'made', 'updated', 'gone'], m.workouts.map((w) => row({ id: w.id, name: w.name, sport: w.sport, workout: JSON.stringify(w), gone: null }))), ...putAll(db, 'fit_goals', ['id'], ['id', 'account', 'kind', 'sport', 'value', 'per', 'by', 'made', 'reached'], m.goals.map((x) => row({ ...x, sport: null, per: null, reached: null }))),
    ...putAll(db, 'fit_gear', ['id'], ['id', 'account', 'kind', 'name', 'data', 'since', 'retired', 'updated'], m.gear.map((x) => row({ ...x, kind: 'bike', data: JSON.stringify(x.data), retired: null }))), ...putAll(db, 'fit_races', ['id'], ['id', 'account', 'item', 'name', 'kind', 'day', 'data', 'revision', 'updated', 'gone'], races.map((x) => row({ ...x, data: JSON.stringify(x.data), gone: null }))),
  ];
}
/** What stays there, in words: said on the page, and counted where there's a number to it. */
export function staying(r: Rest): string[] {
  return [...r.clubs.length ? [`${count(r.clubs.length, 'club')} ${r.clubs.length === 1 ? 'stays' : 'stay'} in the older InFlite: ${clip(r.clubs.join(', '), 160)}.`] : [], ...r.saved ? [`${count(r.saved, 'saved post')} ${r.saved === 1 ? 'stays' : 'stay'} in the older InFlite.`] : []];
}
/** What was counted at the switch, with the rides that have come since. */
export function rowsSaid(counted: string | null, n: { there: number; here: number }): Counted['parts'] { return ((counted ? JSON.parse(counted) as Counted : null)?.parts ?? []).map((p) => p.id === 'activities' || p.id === 'files' ? { ...p, there: n.there, here: n.here } : p); }
