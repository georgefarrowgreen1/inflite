// Rules, for the app to draw: what InFlite may do by itself (../screens/settings/rules.tsx).
import { call, me, online, refresh, useRoute } from '../data.ts';
import { useLatest } from '../parts/doing.tsx';
import { MODES, type Rule } from '../parts/getting-in.ts';
import { useNow } from '../parts/now.ts';
import { older } from './bits.ts';
import type { MakerProps } from './made.ts';
import { AGAIN, lost } from './page-bits.ts';
import { settledAs, useOver } from './settled.tsx';
import { UP } from './settled-bits.ts';
import { usePaper } from './wires.tsx';
import { rulesPaper } from './you-paper.ts';

function Page({ at, say }: MakerProps) {
  const gen1 = !!me.value?.has.gen1, all = useRoute('rules.list', {}), moves = useRoute('moves.list', gen1 ? {} : null).data?.moves, clock = useNow(), rules = all.data?.rules;
  const known = gen1 && (me.value!.has.older === 'here' || !!moves?.length), theirs = known && !!moves && !moves.some((m) => m.id === 'diary' && m.parts.some((p) => p.id === 'gen1-calendar' && p.state === 'moved'));
  // (one at a time and the latest of each, so that two changed one after the other are both kept)
  const put = useLatest(async (to: Record<string, Rule['mode']>) => { for (const r of rules ?? []) if (to[r.id] && to[r.id] !== r.mode) await call('rules.set', { params: { id: r.id }, body: { mode: to[r.id]! } }); await refresh((n) => n === 'rules.list' || n === 'day.get'); }), over = useOver(at, put.error);
  usePaper(say, rules ? rulesPaper({ ...over, notes: [...over.notes, ...older(all, online.value, clock)], rules, chosen: put.shown ?? {}, known, theirs, now: clock.now, zone: clock.zone }) : all.error && !all.waiting ? lost('Your rules', all.error, online.value, { up: UP }) : undefined,
    { [AGAIN]: () => all.refresh(), ...Object.fromEntries((rules ?? []).map((r) => [`rule:${r.id}`, (to?: string) => { const mode = MODES.find((m) => m.value === to)?.value; if (mode) put.put({ ...put.shown, [r.id]: mode }); }])) });
  return null;
}
export default settledAs(Page);
