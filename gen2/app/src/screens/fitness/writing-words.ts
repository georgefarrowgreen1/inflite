// What the page where a workout's written is called, and what it can be: for the web's (write-workout.tsx) and the app's own. Pure.
import type { WorkoutDraft } from './workout-draft.ts';

export const TITLES = { new: 'Write a workout', copy: 'Copy and change', change: 'Change it', file: 'Bring it in' } as const;
/** Another sport, and what it's for where that no longer fits. */
export const asSport = (d: WorkoutDraft, sport: WorkoutDraft['sport']): Partial<WorkoutDraft> => ({ sport, ...(sport === 'strength' ? { kind: 'Strength' } : d.kind === 'Strength' ? { kind: 'Endurance' } : {}) });
/** Which it can be: one that's new, or a copy, can be another. Strength is only offered where it began as that. */
export const sportsFor = (d: WorkoutDraft, first: WorkoutDraft): WorkoutDraft['sport'][] => d.from === 'new' || d.from === 'copy' ? ['ride', 'run', 'swim', ...(first.sport === 'strength' ? ['strength' as const] : [])] : [];
