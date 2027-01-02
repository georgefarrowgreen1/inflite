// A vote an assistant wrote, before anybody's asked: who it could be put to, and what yes and no do. Ask's own page of it and the iPhone app's are both made of this.
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { call, failed, me, refresh, useRoute } from '../../data.ts';
import { approving } from '../../parts/acts.tsx';
import { useNow } from '../../parts/now.ts';
import type { Plan } from './records.ts';
import { asked, meant, whom } from './votes.ts';

export type Vote = { of: Plan; /** it was changed after the link to it was made */ since: boolean; again: () => Promise<void>; onDropped: () => void };
export function useVote({ of: p, since, again: anew, onDropped }: Vote) {
  const clock = useNow(), all = useRoute('spaces.list', {}), access = useRoute('access.list', p.from ? {} : null), [picked, choose] = useState<string | null>(null), [at, see] = useState(p.id), [swapped, swap] = useState(false), mine = useRef(new Set<string>()), pressed = useRef(false), going = useRef(false), [busy, set] = useState(false), [wrong, tell] = useState(''), account = me.value?.account ?? '';
  // (what they chose was for the one they were looking at. Anything that takes its place, unless this page made it, is read and chosen for again)
  const other = p.id !== at && !mine.current.has(p.id), chosen = other ? '' : picked; useLayoutEffect(() => { if (p.id === at) return; see(p.id); if (other) { choose(''); swap(true); tell(''); } }, [p.id]);
  const ask = asked(p, clock), spaces = all.data?.spaces ?? [], could = whom(spaces, account), first = ask.space !== 'me' ? ask.space : meant(ask.who, spaces, account), to = could.find((x) => x.id === (chosen ?? first)), app = p.from?.name ?? 'It';
  const doing = async (f: () => Promise<unknown>) => { if (going.current) return; going.current = true; set(true); tell(''); try { await f(); } catch (e) { tell(failed(e).message); } finally { await anew().catch(() => {}); going.current = false; set(false); } };
  // (what's approved is always what's on the screen: with somewhere else chosen it's a new plan, made in place of this one. InFlite refuses that if something else has taken its place, and the yes if it isn't to what the mark's of)
  const yes = () => doing(async () => {
    choose(to!.id); pressed.current = true;
    const s = p.steps[0]!, it = to!.id === ask.space ? p : (await call('plans.make', { body: { title: p.title, instead: p.id, steps: [{ ...s, item: { ...s.item!, space: to!.id as `spc_${string}` } }], ...(p.said ? { said: p.said } : {}), ...(p.asked ? { asked: p.asked } : {}) } })).plan; mine.current.add(it.id);
    const { plan } = await approving(it.id, undefined, it.mark), no = plan.results.find((r) => !r.ok); if (no) tell(no.message ?? 'It couldn’t be done.'); await refresh((_, x) => x === 'core');
  });
  const no = () => doing(async () => { await call('plans.dismiss', { params: { id: p.id } }); onDropped(); });
  const reach = access.data?.access.find((a) => a.id === p.from?.id)?.reach, sees = !to || !reach ? null : reach.spaces === 'all' || reach.spaces.includes(to.id) || !!reach.more?.spaces.includes(to.id);
  return { all, ask, could, to, app, other, swapped, mine, pressed, busy, wrong, choose, doing, yes, no, sees };
}
