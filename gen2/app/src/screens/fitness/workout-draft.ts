// A workout of someone's own while it's being written, and which of the others are shown. Pure. What's begun stays on this device for a week
// (write-workout.tsx), and a file that's brought in begins one.
import type { Workout } from '@inflite/contract';
import type { Kept } from '../../parts/fit/workout.ts'; import { cap } from '../../parts/words.ts';
import { isRepeat, type EditPart, type EditStep } from '@inflite/ui/more/written.ts';

/** What one can be for. */
export const KINDS = ['Endurance', 'Recovery', 'Tempo', 'Sweet spot', 'Threshold', 'VO₂ max', 'Anaerobic', 'Test', 'Strength'] as const; export type Kind = (typeof KINDS)[number];
/** `₂` and `2` are the same to anyone typing. */
const plain = (s: string) => s.toLowerCase().replaceAll('₂', '2');
export const isKind = (w: Pick<Workout, 'kind'>, k: string) => plain(w.kind) === plain(k);
/** What InFlite calls it, however a file or 1.0 wrote it. */
export const kindSaid = (w: Pick<Workout, 'kind'>): string => KINDS.find((k) => isKind(w, k)) ?? cap(w.kind);
export interface WorkoutDraft { v: 1; at: number; /** the one it changes, or that a file is; null until it's kept */ id: string | null; from: 'new' | 'copy' | 'change' | 'file'; name: string; sport: Workout['sport']; kind: Kind; about: string; steps: EditPart[] }
export const blank = (at: number): WorkoutDraft => ({ v: 1, at, id: null, from: 'new', name: '', sport: 'ride', kind: 'Endurance', about: '', steps: [] });
/** `copy` is another of their own that begins the same; `change` is the one itself. */
export function draftFrom(w: Workout, from: 'copy' | 'change' | 'file', at: number): WorkoutDraft {
  let n = 0; const id = () => `n${++n}`, step = (s: Omit<EditStep, 'id'>): EditStep => ({ id: id(), ...s });
  return { v: 1, at, id: from === 'copy' ? null : w.id, from, name: from === 'copy' ? `${w.name.slice(0, 53)}, yours` : w.name, sport: w.sport, kind: KINDS.find((k) => isKind(w, k)) ?? (w.sport === 'strength' ? 'Strength' : 'Endurance'), about: w.about, steps: w.steps.map((s): EditPart => 'repeat' in s ? { id: id(), repeat: s.repeat, steps: s.steps.map(step) } : step(s)) };
}
/** Where one that's being written is kept: one for each way in, so that changing one of theirs doesn't lose another that's half written. `draft:` is what's counted before signing out, and what waits for them when a sign-in runs out (packages/client/src/store.ts). */
export const whichOf = (q: Record<string, string>) => `draft:workout:${q.change ? `change:${q.change}` : q.from ? `copy:${q.from}` : q.file ? 'file' : 'new'}`;
/** Something's been written, so it's worth keeping. */
export const begun = (d: WorkoutDraft) => d.from !== 'new' || !!(d.name.trim() || d.about.trim() || d.steps.length);
export const keptWorkout = (x: unknown, now: number): WorkoutDraft | null => { const d = x as WorkoutDraft | null | undefined; return d?.v === 1 && now - d.at < 7 * 864e5 ? d : null; };
const bare = ({ id: _, ...s }: EditStep) => Object.fromEntries(Object.entries(s).filter(([, v]) => v !== undefined)) as Omit<EditStep, 'id'>;
export const bodyOf = (d: WorkoutDraft, id: string): Workout => ({ id, sport: d.sport, kind: d.kind, name: d.name.trim().slice(0, 60), about: d.about.trim().slice(0, 500), steps: d.steps.map((p) => isRepeat(p) ? { repeat: p.repeat, steps: p.steps.map(bare) } : bare(p)) });

/* ---- what's wrong with it ---- */
export interface Wrong { name: string | null; /** by a step's id, said beside it */ steps: Record<string, string>; all: string | null }
export function wrongWith(d: WorkoutDraft): Wrong {
  const each = d.steps.flatMap((p) => isRepeat(p) ? p.steps.map((s) => [p.repeat, s] as const) : [[1, p] as const]), steps = Object.fromEntries(each.filter(([, s]) => !s.secs && !s.metres).map(([, s]) => [s.id, 'Give this step a length.'])), n = each.reduce((t, [k]) => t + k, 0), secs = each.reduce((t, [k, s]) => t + k * (s.secs ?? (s.metres ?? 0) / 3), 0);
  // (the same limits as InFlite's, services/core/src/fitness/kept.ts, said before it's asked)
  return { name: d.name.trim() ? null : 'Give it a name.', steps, all: !n ? 'Add a step first.' : n > 2000 ? 'That’s too many steps for one workout: 2,000 is the most, with every repeat counted.' : secs > 86400 ? 'That’s more than a day long.' : null };
}
export const fine = (w: Wrong) => !w.name && !w.all && !Object.keys(w.steps).length;

/* ---- the list ---- */
const GROUPS = [['Rides', 'ride'], ['Runs', 'run'], ['Swims', 'swim'], ['Strength', 'strength']] as const;
export function shownOf(all: Kept[], { words, kind }: { words: string; kind: string }): { name: string; all: Kept[] }[] {
  const say = plain(words).split(/\s+/).filter(Boolean), want = all.filter((w) => (!kind || isKind(w, kind)) && say.every((x) => plain(`${w.name} ${w.kind} ${w.about}`).includes(x))), theirs = want.filter((w) => !w.mine);
  return [{ name: 'Yours', all: want.filter((w) => w.mine) }, ...GROUPS.map(([name, sport]) => ({ name, all: theirs.filter((w) => w.sport === sport) })), { name: 'Others', all: theirs.filter((w) => !GROUPS.some(([, s]) => s === w.sport)) }].filter((g) => g.all.length);
}
/** What a list of them comes to, for whoever hears it change. */
export const foundSaid = (n: number) => n === 1 ? '1 workout' : n ? `${n} workouts` : 'No workouts';
