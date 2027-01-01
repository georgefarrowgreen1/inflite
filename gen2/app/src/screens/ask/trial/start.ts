// Trying Ask out on this phone, from its page in Settings: begun with one press, going on while they look at something else in InFlite, and
// stopped with another. Each answer that's in is kept as it comes, on this phone only, so that a trial that's cut short still says something.
import { signal } from '@preact/signals';
import { load } from '../../../load.ts';
import { WHOLE } from '../next/whole.ts';
import { howTrial, type HowAsk } from './how-trial.ts';
import type { Question } from './questions.ts';
import { keep, last, trial, type Result } from './run.ts';

/** `how`: the questions are done, and it's being tried on how somebody is, with this many read out of so many. */
export interface Going { result: Result; now: Question | null; how?: { now: HowAsk | null; read: number; of: number } }
/** The one that's going, if there is one. */
export const going = signal<Going | null>(null);
/** The last there was, finished or not. Undefined until it's been looked for. */
export const before = signal<Result | null | undefined>(undefined);
export const look = (): void => { if (before.peek() === undefined) before.value = last(localStorage); };
let mine: AbortController | null = null;
export const stop = (): void => mine?.abort();
/** The screen's kept on while it goes: a phone that turns itself off stops thinking. Gives back what lets it go again. */
async function awake(): Promise<() => void> { try { const w = await navigator.wakeLock.request('screen'); return () => { void w.release().catch(() => {}); }; } catch { return () => {}; } }
/** Null once it's over, or why it couldn't begin. */
export async function start(): Promise<string | null> {
  if (mine) return null; const me = mine = new AbortController(); let away = false, rest = () => {}; const hidden = () => { if (document.visibilityState === 'hidden') away = true; else void awake().then((off) => { rest(); rest = off; }); }, unlook: (() => void)[] = [];
  try {
    const [{ mind }, { theBrain }, { minded, trying }, native] = await Promise.all([load(() => import('../mind/mind.ts')), load(() => import('../mind/brain.ts')), load(() => import('../mind/store.ts')), load(() => import('../../../native.ts'))]), [brain, hello] = await Promise.all([theBrain(), native.latest().catch(() => null)]);
    if (!brain) return 'Ask isn’t thinking for itself on this iPhone just now. Look in Ask, under what’s on this device, then try again.'; if (me.signal.aborted) return null;
    // (something asked of Ask meanwhile goes before this, and so does the phone being put away: what that cuts short is asked again)
    trying.value = true; unlook.push(() => { trying.value = false; }); document.addEventListener('visibilitychange', hidden); unlook.push(() => document.removeEventListener('visibilitychange', hidden)); let first = true; unlook.push(minded.subscribe(() => { if (!first) away = true; first = false; })); rest = await awake();
    const result = await trial({ mind, brain, ios: hello?.ios ?? '', app: hello?.app.version ?? '', signal: me.signal, away: () => { const was = away; away = false; return was; }, each: (r, now) => { going.value = { result: r, now }; if (r.rows.length) keep(r, localStorage); } });
    if (WHOLE.on && !me.signal.aborted && !result.stopped) { const how = await howTrial({ brain, signal: me.signal, away: () => { const was = away; away = false; return was; }, each: (r, now) => { going.value = { result, now: null, how: { now, read: r.rows.length * 2, of: r.of * 2 } }; } }); if (how.rows.length) result.how = how; }
    if (result.rows.length) { keep(result, localStorage); before.value = result; } return null;
  } finally { rest(); for (const f of unlook) f(); going.value = null; mine = null; }
}
