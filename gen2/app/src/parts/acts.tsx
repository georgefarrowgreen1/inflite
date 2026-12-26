// Doing what a moment, an item or a plan offers. An action names a route, so it's run by name: at once and with no
// connection when it changes an item, and through InFlite for the rest. It ends in a receipt, with the way back.
import { useEffect, useRef, useState } from 'preact/hooks';
import { Button, say } from '@inflite/ui';
import type { AnswerOf, RouteName } from '@inflite/contract';
import { call, confirmThen, did, failed, items, load, online, refresh, type Patch } from '../data.ts';
import type { Action } from './kinds.ts';
import { saidOf } from './said.ts';
import { listOf } from './words.ts';

export type Plan = AnswerOf<'plans.approve'>['plan'];
const again = () => refresh((_, service) => service === 'core');
/** What a message a plan wrote is called in Mail, where it waits as a draft for the person to read and send. */
export const draftId = (plan: string, step: string) => `${plan}_${step}`;
const written = (p: Plan) => p.steps.filter((s) => s.do === 'draft' && s.draft?.via === 'mail' && p.results.some((r) => r.step === s.id && r.ok));
/** Puts them there. (Mail's own queue has them from here, so they aren't lost with the connection.) */
export async function keepDrafts(plan: string, steps: Pick<Plan['steps'][number], 'id' | 'draft'>[]): Promise<void> {
  if (!steps.length) return; const [{ keepDraft, flush }, { blank }] = await Promise.all([load(() => import('./post.ts')), load(() => import('./mail.ts'))]);
  for (const { id, draft: d } of steps) if (d) await keepDraft(blank(draftId(plan, id), { to: d.to.map((address) => ({ name: '', address })), subject: d.subject ?? '', text: d.text })); void flush();
}
export async function binDrafts(plan: string, steps: { id: string }[]): Promise<void> { if (!steps.length) return; const { binDraft } = await load(() => import('./post.ts')); for (const { id } of steps) await binDraft(draftId(plan, id)); }
/** Approves a plan, or only some of its steps. `mark`: the plan's own, as it was on the page: InFlite does nothing if it isn't that any more. */
export async function approving(id: string, steps?: string[], mark?: string): Promise<AnswerOf<'plans.approve'>> {
  // (what puts a message in Mail comes first, so that a plan isn't done with its messages left out)
  await load(() => import('./post.ts')); const done = await confirmThen(() => call('plans.approve', { params: { id }, body: { steps, mark } })); await keepDrafts(id, written(done.plan)); again(); return done;
}
/** The same, and says what came of it. Null when it couldn't be. */
export async function approve(id: string, o: { steps?: string[]; mark?: string; quiet?: boolean; said?: string } = {}): Promise<Plan | null> {
  try {
    const { plan } = await approving(id, o.steps, o.mark), bad = plan.results.filter((r) => !r.ok), letters = written(plan);
    if (!o.quiet || bad.length) say(bad.length ? `${bad.length === plan.results.length ? 'That couldn’t be done.' : 'Some of it couldn’t be done.'} ${bad[0]!.message ?? ''}`.trim() : o.said ?? 'Done', plan.journal.length || letters.length ? () => { void undoPlan(id); } : undefined); return plan;
  } catch (e) { say(failed(e).message); return null; }
}
/** Puts back everything a plan did. */
export async function undoing(id: string): Promise<Plan> { await load(() => import('./post.ts')); const { plan } = await call('plans.undo', { params: { id } }); await binDrafts(id, written(plan)); again(); return plan; }
/** The same, and says so. Null when none of it could be. */
export async function undoPlan(id: string, o: { quiet?: boolean } = {}): Promise<Plan | null> { try { const plan = await undoing(id); if (!o.quiet) say('Put back'); return plan; } catch (e) { say(failed(e).message); return null; } }
/** Undoes one entry of the history, and says so. False: it couldn't be, and the reason has been said. */
export async function putBack(journal: string): Promise<boolean> { let left: string[] = []; const ok = await items.undo(journal, (x) => { left = x; }); if (ok) { again(); say(left.length ? `Put back, except ${listOf(left.map((t) => `“${t}”`))}. ${left.length === 1 ? 'It’s' : 'They’ve'} been changed since.` : online.peek() ? 'Put back' : 'It’ll be put back when you’re online again'); } return ok; }
/** Runs one action. `title` is what it's about, for the receipt. False: it wasn't done, and the reason has been said. */
export async function act(a: Action, title: string): Promise<boolean> {
  const said = saidOf(a, title), id = a.params?.id ?? '';
  try {
    if (a.route === 'items.change') {
      const { version: _, ...patch } = a.body as { version: number } & Patch;
      // (one this device hasn't got a copy of is changed where it's kept)
      try { did(said, items.change(id, patch)); } catch (e) { if (failed(e).code !== 'not_found') throw e; const { journal } = await call('items.change', { params: { id }, body: a.body as never }); again(); say(said, () => { void putBack(journal); }); }
      return true;
    }
    if (a.route === 'journal.undo') return await putBack(id); if (a.route === 'plans.approve') return !!await approve(id, { said });
    if (!a.route) return false; const r = await confirmThen(() => call(a.route as RouteName, { params: a.params, body: a.body } as never)) as { journal?: string } | undefined, back = r?.journal; again(); say(said, back ? () => { void putBack(back); } : undefined); return true;
  } catch (e) { const f = failed(e); if (['changed_elsewhere', 'already_done', 'not_found'].includes(f.code)) again(); say(f.message); return false; }
}
/** The buttons for a moment's or an item's own actions. `main`: the first one is this screen's lime button. */
export function Acts({ actions, title, main, onDone }: { actions: Action[]; title: string; main?: boolean; onDone?: (a: Action) => void }) {
  const [busy, set] = useState(''), from = useRef<HTMLElement | null>(null);
  // (a line that's done changes or leaves the list, some time after, and would take the cursor with it)
  const kept = () => requestAnimationFrame(() => { const at = document.activeElement; if (at && at !== document.body) return; from.current?.focus({ preventScroll: true }); from.current = null; });
  useEffect(() => { if (from.current) kept(); }); useEffect(() => () => { if (from.current) kept(); }, []);
  if (!actions.length) return null;
  const run = async (a: Action, el: HTMLElement) => { if (busy) return; from.current = el.closest<HTMLElement>('#pane, #main'); set(a.label); const ok = await act(a, title); set(''); if (ok) onDone?.(a); };
  return <>{actions.map((a, i) => a.href && !a.route ? <Button key={a.label} href={a.href} kind={main && !i ? 'go' : undefined}>{a.label}</Button> : <Button key={a.label} kind={main && !i ? 'go' : undefined} label={`${a.label}: ${title}`} onClick={(e) => { void run(a, e.currentTarget); }}>{a.label}</Button>)}</>;
}
