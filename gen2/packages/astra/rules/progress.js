// How far someone has got in a race, by the server's clock and never a device's. Distances are metres, times ms.
import { astraCourses, lakeGates } from './courses.js';
import { NotSo } from './position.js';
import { eventLength, venueOf } from './race-rules.js';

const no = (words) => { throw new NotSo(words); };
/** The fastest anyone rides, in metres a ms, and how far a reading may be ahead of that: two pulses' worth. */
const FAST = .035, SPARE = 65, CLIMB = 'a57a600000000000000000000000000';
/** The code of the road a race is ridden on, or '' for the open ones. */
export const courseCode = ({ kind, course }) => venueOf(kind)?.code ?? (course.startsWith('summit') ? CLIMB + course.at(-1) : '');

/** That where they are is where that distance would have them, on the courses where it can be told. */
function checkStage(race, venue, b, progress, goal) {
  const riding = progress < goal + 200, off = (at, lap) => { const e = Math.abs(at - progress % lap); return riding && Math.min(e, lap - e) > 2; };
  if (venue) { if (b.dir !== 1 || b.s > venue.lap + .01 || off(b.s, venue.lap)) no('That isn’t where you’d be on the circuit.'); }
  // (it turns round by itself at the top, which can be between one pulse and the next)
  else if (race.course.startsWith('summit')) { if (b.s > goal + .01 || riding && Math.abs((b.dir === 1 ? b.s : 2 * goal - b.s) - progress) > 2) no('That isn’t where you’d be on the climb.'); }
  else if (race.series != null && race.course === 'lake') { if (b.dir !== 1 || b.edge > 7 || b.s > lakeGates[b.edge + 1] - lakeGates[b.edge] + .02 || off(lakeGates[b.edge] + b.s, lakeGates.at(-1))) no('That isn’t where you’d be in the race.'); }
}

/** What one reading comes to: where that has them now, or null when it changes nothing. Throws NotSo for one that can't be true. */
export function score(race, entry, pulse, now) {
  const length = astraCourses[race.course], venue = venueOf(race.kind), goal = eventLength(race.kind, length), progress = pulse.progress ?? 0, series = race.series != null, timed = series || !!venue || ['tt', 'hill', 'endurance'].includes(race.kind);
  if (!Number.isInteger(progress) || progress < 0 || !(progress <= (timed ? goal + 200 : length + 2)) || pulse.sensor != null && typeof pulse.sensor !== 'boolean') no('That isn’t a distance in this race.');
  if (entry.finish != null || progress < entry.metres) return null; const metres = Math.min(goal, progress), elapsed = now - race.starts;
  if (!timed) {
    // (a relay is two halves, one after the other. Whoever isn't riding theirs yet may be on the road, and it counts for nothing)
    if (race.kind === 'relay') { const before = race.entries.filter((r) => r.team === entry.team && r.joined < entry.joined); if (before.length > 1 || before.some((r) => r.finish == null)) return null; }
    return progress > elapsed * .04 + SPARE ? null : { metres, ...metres === goal ? { finish: elapsed } : {}, stamp: now, sensor: null };
  }
  checkStage(race, venue, pulse, progress, goal); const from = Math.max(race.starts, entry.joined), gap = now - (entry.stamp ?? from); if (gap < 0) return null;
  if (progress > (now - from) * FAST + 10 || progress > entry.metres + gap * FAST + SPARE || entry.stamp == null && progress > SPARE) no('That’s further than the clock allows. Give it a moment to catch up.');
  // The line is crossed between two readings, and when is worked out, but only between two that follow on: after a gap it's when it was heard.
  const finish = progress > goal && entry.stamp != null && gap <= 8000 ? elapsed - Math.round(gap * (progress - goal) / (progress - entry.metres)) : elapsed;
  // (a reading that said it wasn't from a power meter or trainer is never taken back)
  return { metres, ...metres === goal ? { finish } : {}, stamp: now, sensor: series ? entry.sensor !== false && pulse.sensor === true : null };
}
