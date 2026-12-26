// What plans run into that the app they came from can't see: asked wherever they're approved.
import { useEffect, useState } from 'preact/hooks';
import { call } from '../../data.ts';
import type { Clash } from '../../parts/checked-said.ts';
import type { Plan } from './records.ts';

/** What each of these runs into that the app can't see: they can be said yes to on the same page, so it's asked of them all. `unsure`: of one or more it couldn't be found out. */
export function useClashes(of: Plan[]): { of: Record<string, Clash[]>; unsure: boolean } {
  const ids = of.map((p) => p.id).join(' '), [got, set] = useState<{ ids: string; of: Record<string, Clash[]>; unsure: boolean } | null>(null);
  useEffect(() => { if (!ids) return; let on = true; const all = ids.split(' '); void Promise.all(all.map((id) => call('plans.hidden', { params: { id } }).then((r) => [id, r.clashes] as const, () => null))).then((r) => { if (on) set({ ids, of: Object.fromEntries(r.flatMap((x) => x ? [x] : [])), unsure: r.includes(null) }); }); return () => { on = false; }; }, [ids]);
  return ids && got ? { of: got.of, unsure: got.ids === ids && got.unsure } : { of: {}, unsure: false };
}
