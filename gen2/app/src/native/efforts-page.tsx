// Each effort of something they've done, for the app to draw from 14 on. It asks for what the web's own page does (../screens/fitness/review.tsx).
import { useState } from 'preact/hooks';
import type { FitActivity } from '@inflite/contract';
import { say as pass } from '@inflite/ui';
import { call, online, refresh, useRoute } from '../data.ts';
import { putBack } from '../parts/acts.tsx';
import { useNow } from '../parts/now.ts';
import { addDays, dayName } from '../parts/words.ts';
import { felt, removedHere, withOwn } from '../screens/fitness/activity.tsx';
import { again, ownOf, useOne, useSettings } from '../screens/fitness/asked.ts';
import { hrefTo, moveOf } from '../screens/fitness/done.ts';
import { useThrough } from '../screens/fitness/through.tsx';
import { older } from './bits.ts';
import { effortsPaper } from './deep-efforts.ts';
import { deep14 } from './here.ts';
import type { Maker, MakerProps } from './made.ts';
import { AGAIN, lost } from './page-bits.ts';
import { Not, tried, usePaper, useShellSaid } from './wires.tsx';

const UP = { href: '/fitness/activities', label: 'Activities' };
const Efforts: Maker = (p) => deep14() ? <Opens key={p.id} {...p} id={p.id ?? ''} /> : <Not say={p.say} wait={false} />;
export default Efforts;
function Opens({ id, ...p }: MakerProps & { id: string }) {
  const r = useOne(id), own = ownOf(id), a = removedHere(own, id, r.data) ? undefined : r.data; if (a) return <Each {...p} of={withOwn(a, own?.item ?? null)} read={r} />;
  const gone = removedHere(own, id, r.data); return <Lost say={p.say} paper={gone ? lost('That activity', { code: 'not_found', message: '' }, online.value, { up: UP }) : r.error && !r.waiting ? lost(r.error.code === 'not_found' ? 'That activity' : 'This', r.error, online.value, { up: { href: hrefTo(id), label: 'Activity' } }) : undefined} again={() => r.refresh()} />;
}
function Lost({ say, paper, again: retry }: Pick<MakerProps, 'say'> & { paper: Parameters<typeof usePaper>[1]; again: () => unknown }) { usePaper(say, paper, { [AGAIN]: retry }); return null; }
function Each({ at, say, of: a, read }: MakerProps & { of: FitActivity; read: ReturnType<typeof useOne> }) {
  const clock = useNow(), { today, zone } = clock, t = useThrough(a), shell = useShellSaid(at), [put, say5] = useState<number | null>(null), [busy, set] = useState(false), [left, leave] = useState(false), effort = put ?? (a.effort || a.session?.went?.effort || null), fresh = a.day >= addDays(today, -1);
  const plan = useRoute('plan.get', fresh && effort ? { query: { from: a.day, to: addDays(a.day, 14) } } : null), days = useSettings().data?.settings.days, move = effort && plan.data && days && !left ? moveOf(a, effort, plan.data, days, today) : null, when = move && dayName(move.session.day, today), run = async (go: () => Promise<unknown>) => { if (busy) return; set(true); try { await tried(go); } finally { set(false); } };
  usePaper(say, effortsPaper({ a, each: t.got?.each ?? null, effort, move: move && when ? { said: move.said, on: /^(today|tomorrow)$/i.test(when) ? when.toLowerCase() : when } : null, today, zone, online: online.value, busy, notes: [...shell, ...older(read, online.value, clock)] }), {
    [AGAIN]: () => read.refresh(), leave: () => leave(true), felt: (v) => { const n = Number(v), was = put; if (n) { say5(n); void run(async () => { try { await felt(a, n); } catch (e) { say5(was); throw e; } pass('How it felt is saved'); await again(); }); } },
    move: () => { if (move) void run(async () => { const r = await call('session.change', { params: { id: move.session.id }, body: { version: move.session.version, day: move.to } }); pass(`${move.session.workout.name} is on ${dayName(move.to, today)} now`, () => { void putBack(r.journal).then(again); }); void again(); void refresh((n) => n === 'plan.get'); }); } }); return null;
}
