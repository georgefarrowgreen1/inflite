// A workout file someone gives: .zwo, .erg, .mrc or .fit. 1.0's readers read it, once it's been looked through: they were made for a person's own
// file in their own browser, and one that's all beginnings and no ends would hold up everyone in core. Core reads a workout no other way.
import { readFit, workoutFromCourse, workoutFromFit, workoutFromZwo, type Repeat, type Step, type Workout } from './gen1.js';
import { soundFit } from './sound.ts';

/** Bytes a workout may come to, letters it may have, and what may be in it. */
export const WORKOUT_FILE = 5 * 1024 ** 2;
const LETTERS = 300_000, TAGS = 4000, ROWS = 20_000, MOST = 300, MESSAGES = 500, LONGEST = 86400;
class Unread extends Error {}
const no = (say: string): never => { throw new Unread(say); }, damaged = () => no('This is damaged, or part of it is missing.'), many = () => no(`This has too many steps: ${MOST} is the most.`);
const alike = (a: Step, b: Step) => (['kind', 'from', 'to', 'name', 'note'] as const).every((k) => (a[k] ?? null) === (b[k] ?? null)) && JSON.stringify(a.cad ?? null) === JSON.stringify(b.cad ?? null) && a.to == null && !!a.secs && !!b.secs;
/** Repeats one deep, which is as deep as they're kept: one inside another is written out. What goes on just the same is one step and not several. */
function tidied(steps: readonly (Step | Repeat)[]): (Step | Repeat)[] {
  let n = 0; const flat = (all: readonly (Step | Repeat)[]): Step[] => all.flatMap((s) => { if (!('repeat' in s) || !s.repeat) { if (++n > 20 * MOST) many(); return [s as Step]; } const once = flat(s.steps), times = Math.round(s.repeat); if (!once.length || !(times >= 1)) return []; if (once.length * times > 20 * MOST) many(); return Array.from({ length: times }, () => once).flat(); }), out: (Step | Repeat)[] = [];
  for (const s of steps) {
    if ('repeat' in s && s.repeat) { const inner = flat(s.steps); if (!inner.length || s.repeat < 1) continue; if (inner.length > MOST) many(); const times = Math.min(100, Math.round(s.repeat)); if (times === 1) out.push(...inner); else out.push({ repeat: times, steps: inner }); continue; }
    const last = out.at(-1), x = s as Step; if (last && !('repeat' in last) && alike(last, x)) out[out.length - 1] = { ...last, secs: last.secs! + x.secs! }; else out.push(x);
  }
  return out;
}
/** Said in plain words when it can't be read. `ftp`: theirs, for an .erg that doesn't say whose watts it's in. */
export function readWorkout(name: string, bytes: Uint8Array, o: { ftp?: number } = {}): Workout {
  if (!bytes.length) no('That file’s empty.'); if (bytes.length > WORKOUT_FILE) no('That’s too big to be a workout.');
  const fit = bytes.length > 12 && String.fromCharCode(...bytes.subarray(8, 12)) === '.FIT', file = name.split(/[/\\]/).at(-1) || 'Workout'; let w!: Workout;
  try {
    if (fit) {
      soundFit(bytes); const { messages } = readFit(bytes); if (!messages.workoutStep?.length) no(messages.record?.length ? 'That’s something you did, not a workout to do. Add it to your activities instead.' : 'There’s no workout in that file.'); if (messages.workoutStep!.length > MESSAGES) many(); w = workoutFromFit(bytes, file);
    } else {
      if (bytes.length > 4 * LETTERS) no('That’s too big to be a workout.'); const wide = bytes[0] === 0xff && bytes[1] === 0xfe ? 'utf-16le' : bytes[0] === 0xfe && bytes[1] === 0xff ? 'utf-16be' : 'utf-8', text = new TextDecoder(wide).decode(bytes); if (text.length > LETTERS) no('That’s too big to be a workout.');
      // (what 1.0 looks for to the end again from each place it begins: so many of those and no more)
      const begun = (r: RegExp, most: number) => { let n = 0; for (const _ of text.matchAll(r)) if (++n > most) damaged(); return n; }; if (/\s{2000}/.test(text)) damaged();
      if (/\[COURSE DATA\]/i.test(text)) { begun(/\[COURSE DATA\]|MINUTES|FTP|FILE NAME|DESCRIPTION/gi, 60); begun(/\n/g, ROWS); w = workoutFromCourse(text, file, o.ftp); }
      else if (/<workout_file\b/i.test(text)) { begun(/</g, TAGS); begun(/<[^<>]*(?=<|$)/g, 8); begun(/<(?:workout|name|description|sportType)\b/gi, 60); w = workoutFromZwo(text, file); }
      else no('That isn’t a workout this can read. It reads .zwo, .erg, .mrc and .fit files.');
    }
  } catch (e) { if (e instanceof Unread) throw e; const m = e instanceof Error && !(e instanceof TypeError || e instanceof RangeError) ? e.message : ''; if (!m) damaged(); no(m.replaceAll("'", '’').replace('no steps Fitness can read', 'no steps in it that can be read')); }
  const steps = tidied(w.steps), each = steps.flatMap((s) => 'repeat' in s ? s.steps.map((x) => [x, s.repeat] as const) : [[s, 1] as const]); if (steps.length > MOST) many(); if (!steps.length) no('There are no steps in that workout.');
  if (each.some(([s]) => [s.secs, s.metres, s.from, s.to].some((v) => v != null && (!Number.isFinite(v) || v < 0)))) damaged(); if (each.reduce((n, [s, k]) => n + (s.secs ?? 0) * k, 0) > LONGEST) no('That workout’s more than a day long.');
  return { ...w, name: w.name.trim() || 'Workout', kind: '', steps };
}
