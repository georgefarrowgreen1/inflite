// A plan that's waiting for a yes, by itself: what's been switched off or ticked, what it runs into, and what each thing that can be done with it does. Ask's own page of it and the iPhone app's are both made of this.
import { useRef, useState } from 'preact/hooks';
import { say } from '@inflite/ui';
import { call, failed, refresh, useRoute } from '../../data.ts';
import { go } from '../../router.ts';
import { approving, undoPlan } from '../../parts/acts.tsx';
import { useNow } from '../../parts/now.ts';
import { useClashes } from './clashes.ts';
import { followed } from './leave-out.ts';
import type { Plan, Step } from './records.ts';
import { without, type Offer } from './talk.ts';
import { approveAll, earlier, mayChat, mayOffer, receipts, standing, type Came } from './together.ts';

export const offerOf = (p: Plan): Offer => ({ id: p.id, here: false, title: p.title, steps: (p.state === 'proposed' ? p.steps : p.steps.filter((s) => p.results.some((r) => r.step === s.id && r.ok))) as Step[], notes: [], made: Date.parse(p.created), off: [], asked: p.asked ?? '', state: p.state === 'proposed' ? 'open' : p.state === 'done' || p.state === 'part-done' ? 'done' : p.state === 'undone' ? 'undone' : 'gone', ...(p.state === 'proposed' ? {} : { plan: p }) });
/** The one at this link, or what's taken its place. `came`: what's been approved on this page, which stays there whatever becomes of the link's own. */
export function useOnePlan(id: string) {
  const r = useRoute('plans.list', {}, { hold: true }), [came, had] = useState<Came[]>([]), p = r.data && standing(r.data.plans, came, id), [dropped, gone] = useState<{ from?: string } | null>(null), [hers, made] = useState('');
  return { r, came, had, p, dropped, gone, hers, made };
}
export type OnePlan = { /** what's been approved on this page, which stays there whatever becomes of the link's own */ came: Came[]; onCame: (all: Came[]) => void; of: Plan; all: Plan[]; /** it's not the one the link was to, and it wasn't they who changed it here */ since: boolean; /** they've changed it, and this is what they made */ onMade: (id: string) => void; again: () => Promise<void>; onDropped: () => void };
export function usePlan({ of: p, all, since, onMade, came, onCame: had, again: anew, onDropped }: OnePlan) {
  const { id } = p, [off, leave] = useState<string[]>([]), [on, tick] = useState<string[]>([]), [busy, set] = useState(false), [wrong, tell] = useState(''), [may, offer] = useState(false), [chat, talk] = useState(false), [seen, read] = useState(false), going = useRef(false), unread = since && !seen && p.state === 'proposed', waiting = p.state === 'proposed', others = waiting ? earlier(all, p) : [], key = (x: Plan, step: string) => `${x.id}/${step}`;
  const o: Offer = { ...offerOf(p), notes: [], off: waiting ? off : [], ...(busy ? { state: 'busy' as const } : {}) }, /* (two presses at once are one: the second can come before what's drawn is drawn again) */ doing = async (f: () => Promise<unknown>) => { if (going.current) return; going.current = true; set(true); tell(''); try { await f(); await anew(); } catch (e) { tell(failed(e).message); if ((e as { code?: string }).code === 'changed_elsewhere') await anew().catch(() => {}); } finally { going.current = false; set(false); } };
  // (what couldn't be done stays on the page with its reason, by what it was called when it was ticked)
  const yes = () => doing(async () => { const now = await approveAll([p, ...others], (x, step) => x === p ? !off.includes(step) : on.includes(key(x, step)), approving, (e) => failed(e).message); had([...came.filter((x) => !now.some((y) => y.id === x.id)), ...now]); tick([]); if (p.from && now.some((x) => x.yeses || x.chat)) { const { access } = await call('access.list', {}).catch(() => ({ access: [] })); offer(mayOffer(now, p.from.id, access)); talk(mayChat(now, p.from.id, access)); } });
  const did = receipts(all, came, id), back = (of: string) => doing(async () => { const plan = await undoPlan(of, { quiet: true }); if (plan) had(came.map((x) => x.id === of ? { ...x, plan } : x)); }), not = came.flatMap((x) => x.wrong);
  // (what it runs into that the app can't see is asked for here alone, and nothing waits for it)
  const hit = useRoute('plans.hidden', waiting && p.from ? { params: { id } } : null), into = hit.data?.clashes ?? [], theirs = useClashes(others), unsure = (!hit.data && !!hit.error) || theirs.unsure, clock = useNow();
  const runs = others.flatMap((x) => (theirs.of[x.id] ?? []).map((hits) => ({ x, hits, at: key(x, hits.step) })));
  const renew = () => refresh((_, s) => s === 'core'), change = async (keep: Step[], also = '') => { if (going.current) return; going.current = true; tell(''); try { const { steps, notes } = await without(o, keep), { plan } = await call('plans.make', { body: { title: p.title, instead: id, steps: steps as Plan['steps'], ...(p.said ? { said: p.said } : {}), ...(p.asked ? { asked: p.asked } : {}) } }); onMade(plan.id); await renew(); go(`/ask/plan/${plan.id}`, { replace: true }); if (also || notes.length) say([also, ...notes].filter(Boolean).join(' ')); } catch (e) { tell(failed(e).message); if ((e as { code?: string }).code === 'changed_elsewhere') await anew().catch(() => {}); } finally { going.current = false; } };
  return { o, off, on, busy, wrong, unread, waiting, others, into, runs, unsure, did, not, clock, chat, may, talk, offer, read, yes, back, change, toggle: (s: string, yes: boolean) => { const [list, put] = s.includes('/') ? [on, tick] as const : [off, leave] as const, there = s.includes('/') === yes; put(there ? [...list, s] : list.filter((x) => x !== s)); }, approve: () => { if (followed(o.steps, off).length) void change(o.steps.filter((s) => !off.includes(s.id)), 'This is the plan without what you switched off. Approve it if it’s right.'); else void yes(); }, drop: () => { void doing(async () => { await call('plans.dismiss', { params: { id } }); onDropped(); }); }, ticked: (x: Plan) => x.steps.map((s) => s.id).filter((s) => on.includes(key(x, s))) };
}
/** What's asked there, and what a yes to it is: the app asks the same. */
export const ATONCE = { title: 'Shall it do your own things at once?', text: (app: string) => `${app} would add and change what’s only yours as you ask, each with Undo. Anything shared, and anything it would remove or send, still waits for you.`, yes: 'Yes, at once', no: 'Keep asking me', acts: 'own', did: (app: string) => `${app} does your own things at once now` } as const;
export const INCHAT = { title: 'Next time, say yes in the chat?', text: (app: string) => `For new things that are only yours, ${app} would show you each with a tick. InFlite takes its word that it was you. Changing what’s already there, and anything shared, still waits for you here.`, yes: 'Yes, in the chat', no: 'Keep asking me here', acts: 'chat', did: (app: string) => `${app} asks in the chat now` } as const;
