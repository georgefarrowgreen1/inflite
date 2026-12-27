// A phone beside the ride: what a ride may show of itself on its rider's own phone, and what the phone may ask of it.
// From the first generation's Companion (functions/_astra-companion.js), whose rules these are. What's passed on is made afresh from
// what's known here, so nothing else that was in a frame gets any further: no name, no road of their own, no place, no device.

/** How often a ride sends a frame, in ms: with a phone looking, and with none. And when a phone says it's behind, and that the ride's gone. */
export const WATCHED = 250, ALONE = 2000, BEHIND = 3000, GONE = 12000;
/** How long what's asked is any use, in ms. A gear, much less: another change may have been made on the bars by then. */
export const life = (kind) => kind === 'shift' ? 2200 : 5000;
/** The least time between two alerts, in ms, and the most of them in an hour. */
export const ALERT_GAP = 30000, ALERT_HOURLY = 30;

const wrong = () => { throw new Error('not a frame'); }, int = true;
function num(n, lo, hi, whole = false) { return Number.isFinite(n) && n >= lo && n <= hi && (!whole || Number.isInteger(n)) ? n : wrong(); }
const one = (x, of) => of.includes(x) ? x : wrong();
const list = (x, most) => Array.isArray(x) && x.length <= most ? x : wrong();
/** Null, where what's asked for can't be right. */
const checked = (f) => (x) => { try { return f(x); } catch { return null; } };
/** Roads that came with the island: the one round it, and the fourth way at the junctions that lead there. */
const island = (edge, dir, pick) => edge === 32 || pick === 3 && (edge + dir) % 8 === 0;

/* ---- what's shown ---- */
const block = (s, unit) => {
  const watts = (n) => num(n, 0, unit === 'W' ? 32767 : 1000, int);
  return { kind: one(s?.kind, ['warmup', 'work', 'rest', 'cooldown', 'steady', 'free']), secs: num(s.secs, 1, 86400, int), target: watts(s.target), ...s.end != null && { end: watts(s.end) } };
};
/** This interval and the next: never what the workout's called, nor its notes. */
function workout(c) {
  const unit = one(c?.unit, ['W', '%']), now = block(c, unit), total = num(c.total, 1, 86400, int), step = num(c.step, 1, total, int);
  if (c.cad != null && c.cad.length !== 2) wrong();
  return { ...now, total, step, unit, scale: num(c.scale, 50, 125, int), left: num(c.left, 1, now.secs, int), ...c.cad != null && { cad: [num(c.cad[0], 1, 300, int), num(c.cad[1], c.cad[0], 300, int)] }, ...step < total && { next: block(c.next, unit) } };
}
const MODES = ['friends', 'race', 'event', 'team', 'relay', 'pace', 'partner', 'twin', 'group', 'tt', 'crit', 'hill', 'track', 'qualifier', 'endurance'];
const SIGNALS = ['wave', 'wait', 'nice', 'regroup', 'left', 'right', 'hazard', 'slow'], CALLS = [...SIGNALS, 'pull', 'peel', 'lead', 'wheel'];
/** Who's near: how far off, how fast, and what they signalled. Never who. */
function pack(g) {
  const count = num(g?.count, 0, 128, int);
  return {
    mode: one(g.mode, MODES), count, wheels: list(g.wheels, Math.min(4, count)).map((w) => ({ gap: num(w.gap, -5000, 5000, int), speed: num(w.speed, 0, 50), ...CALLS.includes(w.signal) && { signal: w.signal } })),
    ...g.place != null && { place: num(g.place, 1, count + 1, int) }, ...g.left != null && { left: num(g.left, 0, 3600000, int) },
    ...g.gate != null && { gate: { kind: one(g.gate.kind, ['Sprint', 'KOM']), active: g.gate.active === true, metres: num(g.gate.metres, 0, 3600000, int) } },
  };
}
/** The world's own riders, who are nobody: each a row of numbers. */
function clubs(rows, volcano) {
  const seen = new Set();
  return list(rows, 42).map((r) => {
    if (list(r, 9).length !== 9) wrong(); const [club, wave, edge, s, dir, pick, speed, eta, joined] = r, id = num(club, 0, 4, int) * 64 + num(wave, 0, 63, int);
    num(edge, 0, 32, int); one(dir, [1, -1]); num(pick, 0, 3, int); if (seen.has(id) || edge === 24 || !volcano && island(edge, dir, pick)) wrong(); seen.add(id);
    return [club, wave, edge, num(s, 0, 61000, int), dir, pick, num(speed, 0, 50), num(eta, 0, 86400, int), num(joined, 0, 1, int)];
  });
}
/** A fork on a road of Earth's, by its number: the phone knows what it's called. */
function earth(e) {
  if (list(e.options, 2).length !== 2 || e.angles != null && list(e.angles, 2).length !== 2) wrong();
  return { id: num(e.id, 1, 99, int), pick: num(e.pick, 0, 1, int), distance: num(e.distance, 0, 560000, int), ...e.angles != null && { angles: e.angles.map((a) => num(a, -Math.PI, Math.PI)) }, options: e.options.map((o) => ({ length: num(o?.length, 0, 100000, int), gain: num(o.gain, 0, 6000, int), grade: num(o.grade, 0, 35) })) };
}
/** Home in how long, by each way on from here. */
function guide(g, f) {
  const ways = !f.volcano && island(f.edge, f.dir, 3) ? 3 : 4, seen = new Set();
  return { minutes: num(g.minutes, 1, 1440, int), budget: num(g.budget, -1440, 1440, int), options: list(g.options, ways).map((o) => { const pick = num(o?.pick, 0, ways - 1, int); if (seen.has(pick)) wrong(); seen.add(pick); return { pick, minutes: num(o.minutes, 1, 1440, int) }; }) };
}
/** One moment of a ride, as a phone may have it; or null for one that can't be right. */
export const frame = checked((f) => {
  // (`paths` 4: it knows of a fourth way at a junction; `volcano`: and of the island. One that says neither can't be on those roads)
  const volcano = f.paths === 4 && f.volcano === true, edge = num(f.edge, 0, 32, int), own = edge === 24, dir = one(f.dir, [1, -1]), pick = num(f.pick, 0, 3, int);
  if (pick === 3 && own || !volcano && island(edge, dir, pick) || list(f.ahead, 41).length !== 41) wrong();
  const r = {
    ...f.paths === 4 && { paths: 4 }, ...volcano && { volcano }, dir, edge, pick,
    seconds: num(f.seconds, 0, 86410), metres: num(f.metres, 0, 3600000), speed: num(f.speed, 0, 50), climb: num(f.climb, 0, 500000), remaining: num(f.remaining, 0, 560000), grade: num(f.grade, -40, 40),
    turns: f.turns === true && !own, social: f.social === true, sim: f.sim === true,
    // (the road ahead is a shape from here: across, along and up)
    ahead: f.ahead.map((a) => list(a, 3).length === 3 ? [num(a[0], -1100, 1100), num(a[1], -1100, 1100), num(a[2], -500, 500)] : wrong()),
  };
  for (const [k, most] of [['pwr', 5000], ['hr', 260], ['cad', 300]]) if (f[k] != null) r[k] = num(f[k], 0, most);
  if (f.draftWatts != null) r.draftWatts = num(f.draftWatts, 0, 32767, int);
  if (r.social && f.wheelGap === true) r.wheelGap = true;
  if (f.temperature != null) r.temperature = num(f.temperature, -80, 70, int);
  if (f.headwind != null) r.headwind = num(f.headwind, -70, 70);
  if (f.grip != null) r.grip = one(f.grip, ['Dry', 'Wet', 'Snow', 'Ice']);
  if (f.gear != null) r.gear = num(f.gear, 1, 12, int);
  // (a workout holds the trainer, so there's no gear to ask for)
  if (r.gear && f.shifting === true && f.cue == null) r.shifting = true;
  if (!own) r.s = num(f.s, 0, 61000);
  else { if (f.expedition) r.expedition = { stage: num(f.expedition.stage, 1, 16, int), left: num(f.expedition.left, 0, 550000, int), skyline: f.expedition.skyline === true }; if (f.earth != null) r.earth = earth(f.earth); else if (f.circuit === true && !r.expedition) r.circuit = true; }
  if (f.pack != null) r.pack = pack(f.pack);
  if (f.homeGuide != null && r.turns && r.paths && (!r.pack || ['friends', 'pace', 'partner', 'race', 'twin'].includes(r.pack.mode))) r.homeGuide = guide(f.homeGuide, r);
  if (f.clubs != null && !own && (!r.pack || r.pack.mode === 'friends')) r.clubs = clubs(f.clubs, volcano);
  if (f.pacing != null) { const { remaining, gap, ramp } = f.pacing; r.pacing = { remaining: num(remaining, 0, 61000, int), ...gap != null && { gap: num(gap, -86410, 86410, int) }, ...ramp != null && { ramp: { grade: num(ramp.grade, 0, .4), distance: num(ramp.distance, 0, remaining, int) } } }; }
  if (f.cue != null) r.cue = workout(f.cue);
  return r;
});

/* ---- what's asked ---- */
/** What a phone asked, with only what it needs; or null for what no phone may ask. Never anything of the trainer's but one gear up or down. */
export const command = checked((c) => {
  const { kind } = c; if (kind === 'lap' || kind === 'pause' || SIGNALS.includes(kind)) return { kind };
  if (kind === 'turn') return { kind, edge: c.edge === 24 ? wrong() : num(c.edge, 0, 32, int), dir: one(c.dir, [1, -1]), pick: num(c.pick, 0, 3, int) };
  if (kind === 'earth') return { kind, junction: num(c.junction, 1, 99, int), dir: one(c.dir, [1, -1]), pick: num(c.pick, 0, 1, int) };
  if (kind !== 'shift') wrong(); const gear = num(c.gear, 1, 12, int), delta = one(c.delta, [1, -1]); num(gear + delta, 1, 12); return { kind, gear, delta };
});
/** Why the ride can't do that now, in words for the phone, or null if it can: `f` is the last frame of it (null: there's none), and `old` how long ago that was, in ms. */
export function refused(c, f, old) {
  if (!f || !(old < life(c.kind))) return 'Your ride isn’t answering. Try again in a moment.';
  const passed = 'You’ve passed that junction.';
  switch (c.kind) {
    case 'lap': case 'pause': return null;
    case 'turn': if (!f.turns) return 'This course chooses the way.'; if (f.edge !== c.edge || f.dir !== c.dir) return passed; return c.pick === 3 && (f.paths !== 4 || !f.volcano && island(c.edge, c.dir, 3)) ? 'There’s no road that way.' : null;
    case 'earth': if (f.earth?.id !== c.junction || f.dir !== c.dir) return passed; return f.earth.distance > 250 ? 'You’re not at that junction yet.' : null;
    case 'shift': if (!f.shifting) return 'Your bike’s choosing the gear itself.'; return f.gear === c.gear ? null : 'The gear had already changed.';
    default: return f.social ? null : 'You’re not riding with anyone.';
  }
}

/* ---- what's said while the phone's locked ---- */
const words = (v, most) => String(v ?? '').replace(/\s*\n\s*/g, ' · ').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, most);
/** What the ride says is coming, or null if that's nothing. `id` is the place it's about, so that it's said once. */
export function rideAlert(a) {
  if (typeof a?.id !== 'string' || !/^(climb|junction):\d{1,7}$/.test(a.id) || a.id.split(':')[0] !== a.kind) return null;
  const title = words(a.title, 60); return title ? { id: a.id, kind: a.kind, title, body: words(a.body, 200) } : null;
}
/** What to keep if one may be said now, or null if it's too soon: `told` is what was kept last. */
export function due(told, now) {
  if (told && now - told.at < ALERT_GAP) return null;
  if (!told || now - told.from >= 3600000) return { at: now, from: now, n: 1 };
  return told.n < ALERT_HOURLY ? { at: now, from: told.from, n: told.n + 1 } : null;
}
