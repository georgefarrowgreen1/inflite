// A workout being written: what it began as, what's on this device of it, and keeping it in InFlite. The web's page (write-workout.tsx) and the app's own (../../native/write-page.tsx) both go by this, so either can carry on with what the other began.
import { useEffect, useState } from 'preact/hooks';
import { say } from '@inflite/ui';
import { measured } from '@inflite/fit';
import { call, kept, newId, refresh, useRoute, type CallFailed } from '../../data.ts';
import { go } from '../../router.ts';
import { useDoing } from '../../parts/doing.tsx';
import { usedOf } from '../../parts/fit/workout.ts';
import { begun, blank, bodyOf, draftFrom, fine, keptWorkout, whichOf, wrongWith, type WorkoutDraft } from './workout-draft.ts';

export type Begun = { is: 'wait' } | { is: 'gone' } | { is: 'failed'; error: CallFailed; again: () => void } | { is: 'here'; first: WorkoutDraft; /** they began this before now */ again: boolean };
/** What it begins as: what they'd written before, or the one it's made from. */
export function useBegun(query: Record<string, string>): Begun {
  const which = whichOf(query), id = query.change ?? query.from ?? null, how = query.change ? 'change' : 'copy', [had, set] = useState<WorkoutDraft | null | undefined>(undefined), of = useRoute('workouts.get', id ? { params: { id } } : null), all = useRoute('workouts.list', {}), w = of.data?.workout ?? all.data?.workouts.find((x) => x.id === id);
  // (one that's too old to go on with goes, or signing out would warn of losing it)
  useEffect(() => { void kept.get(which).then((x) => { const d = keptWorkout(x, Date.now()); set(d); if (x && !d) void kept.set(which, undefined); }, () => set(null)); }, [which]);
  if (had === undefined) return { is: 'wait' }; if (had) return { is: 'here', first: had, again: !which.endsWith('file') }; if (!id) return { is: 'here', first: blank(Date.now()), again: false };
  if (w) return how === 'change' && !w.mine ? { is: 'gone' } : { is: 'here', first: draftFrom(w, how, Date.now()), again: false };
  return of.error && !of.waiting ? of.error.code === 'not_found' ? { is: 'gone' } : { is: 'failed', error: of.error, again: () => { void of.refresh(); } } : { is: 'wait' };
}
export function useWriting(which: string, first: WorkoutDraft, again: boolean) {
  const [mine, put] = useState(again ? first : null), d = mine ?? first /* (until it's touched it goes by what InFlite says, which may still be on its way) */, [old, seen] = useState(again), [tried, trying] = useState(false), doing = useDoing(), used = usedOf(useRoute('fitness.get', {}).data?.numbers), wrong = wrongWith(d), body = bodyOf(d, d.id ?? 'own-new');
  const hold = (x: WorkoutDraft | null) => { void kept.set(which, x && begun(x) ? x : undefined); }, set = (p: Partial<WorkoutDraft>) => { const x = { ...d, ...p, at: Date.now() }; put(x); hold(x); };
  const afresh = () => { hold(null); if (d.from === 'new') { put(blank(Date.now())); seen(false); trying(false); } else go('/fitness/workouts', { replace: true }); };
  const keep = async () => { trying(true); if (!fine(wrong)) return; const id = d.id ?? `own-${newId('key')}`; if (!d.id) set({ id }); // (kept with its name before it's sent, so that trying again doesn't make two)
    const got = await doing.run(() => call('workouts.set', { params: { id }, body: bodyOf(d, id) })); if (!got.ok) return; hold(null); void refresh((n) => n.startsWith('workouts.')); say(`“${body.name}” is kept`); go(`/fitness/workouts/${encodeURIComponent(id)}`, { replace: true }); };
  const is = d.steps.length > 0 && !Object.keys(wrong.steps).length ? measured(body, used) : null;
  return { d, set, old: old && begun(first), tried, doing, used, wrong, body, is, afresh, keep };
}
