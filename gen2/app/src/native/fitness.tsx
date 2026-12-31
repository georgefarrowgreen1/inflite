// Fitness's front page, for the app to draw. It asks for what the web's own does (../screens/fitness/overview.tsx, answer.tsx, off.tsx) and does the same with it.
import { useState } from 'preact/hooks';
import { say as pass } from '@inflite/ui';
import type { Check } from '@inflite/contract';
import { changes, me, online } from '../data.ts';
import { putBack } from '../parts/acts.tsx';
import { linksOf, offeredTo } from '../parts/getting-in.ts';
import { useNow } from '../parts/now.ts';
import { addDays } from '../parts/words.ts';
import { canSend } from '../screens/fitness/answer.tsx';
import { Asked } from '../screens/fitness/change.tsx';
import { HurtSheet, IllSheet } from '../screens/fitness/off.tsx';
import { dropBreak, felt, giveBack, laterOn, move, notToday, setBreak, tell, useAfter, useAstra, useFitness, useFitnessHome, useForm, useLately, useSeason, useSources, useTraining, waits } from '../screens/fitness/reads.ts';
import { betterOf, offSaid, stillOf } from '../screens/fitness/season-words.ts';
import { asNow, comingSaid, lateOf, linesOf, mondayOf, sendSaid, stoppedOf, todayOf, trainers } from '../screens/fitness/week.ts';
import { older } from './bits.ts';
import { fitnessPaper, type Press } from './fitness-paper.ts';
import { useBehind } from './front.ts';
import { front9, glassy, useScene, whole } from './here.ts';
import { sure } from './keep.ts';
import type { Does, Maker, MakerProps } from './made.ts';
import { AGAIN, lost } from './page-bits.ts';
import { useBlocks } from './outing-blocks.ts';
import { Not, sheet, tried, usePaper, useShellSaid } from './wires.tsx';

/** While someone's training is in the older InFlite still, its own pages have it, and the app shows those. */
const Fitness: Maker = (p) => { const { is, error } = useFitnessHome(); return !me.value || Object.keys(p.query).length || is === 'older' || !is && error ? <Not say={p.say} wait={false} /> : !is ? <Not say={p.say} wait /> : <Front {...p} />; };
export default Fitness;
function Front({ at, say }: MakerProps) {
  const clock = useNow(), { today, zone, now } = clock, f = useFitness(), from = mondayOf(today), w = useTraining(from), front = front9(), lately = useLately(front ? 10 : 3), sources = useSources(), form = useForm(addDays(today, -41), addDays(today, 1)), scene = useScene('ridge'), astra = useAstra() === 'here', shell = useShellSaid(at), glass = glassy(), year = useSeason(glass && !front), behind = useBehind(front, clock), blocks = useBlocks(front ? lately.data?.activities ?? [] : [], today);
  const [telling, tells] = useState<Partial<Check> | null>(null), [later, wait] = useState(laterOn), [busy, does_] = useState(false), [kept, keep] = useState(''), sessions = w.data?.days.flatMap((x) => x.sessions) ?? [], d = f.data && asNow(f.data, sessions, changes.value, zone, today), all = sources.data?.connections, role = me.value?.role;
  const week = w.data ? linesOf(w.data, zone, today, changes.value) : null, done = lately.data ? lateOf(lately.data.activities, week ?? [], zone, Infinity) : null, t = d && todayOf(d), it = t?.is === 'done' ? done?.find((x) => x.id === t.at) : undefined, after = useAfter(it?.id ?? null).data, s = t?.is === 'session' ? t.session : null, plan = w.data?.plan;
  const got = d && fitnessPaper({
    f: d, fresh: f.data!.today.day === today, today, now, zone, online: online.value, astra, week, ahead: sessions, weekLost: !!w.error && !w.waiting, done, after, kept: !!after?.changed && kept === it?.id, form: form.data?.days ?? [], waits: !!s && waits(s.id), telling, later: later === today, busy, owner: role === 'owner', guest: role === 'guest', notes: [...shell, ...older(f, online.value, clock)],
    ...(plan ? { plan: `${plan.name}${plan.week && plan.of ? `, week ${plan.week} of ${plan.of}` : ''}` } : {}), sources: all ? trainers(offeredTo(linksOf(all, false), role)) : null, stopped: all ? stoppedOf(all) : [], coming: all ? comingSaid(all, d.count, d.waiting) : null, sendSaid: s && canSend(d, s, { zone, today }) ? sendSaid(all ?? []) : null, ...(scene ? { scene } : {}), glass, season: year.data?.season ?? null, whole: whole(), ...(front ? { front: behind, blocks } : {}),
  });
  // (one thing at a time, and what went wrong with it is said in passing)
  const run = async <T,>(go: () => Promise<T>) => { if (busy) return { ok: false as const }; does_(true); try { return await tried(go); } finally { does_(false); } }, check = d?.today.check, off = d?.today.off;
  const press = (p: Press) => async (value?: string) => {
    if (p === 'ill' || p === 'hurt') { const had = off && offSaid(off, today) ? off : undefined; return sheet((shut) => p === 'ill' ? <IllSheet had={had} onClose={shut} /> : <HurtSheet was={had} settings={d!.settings} onClose={shut} />); } if (p === 'week') return w.refresh(); if (p === 'ask') return tells(check ?? {});
    if (p === 'later') { if (!telling || !check) { notToday(today); wait(today); } return tells(null); } if (p === 'save') { const r = await run(() => tell(today, telling as Check)); if (r.ok) { tells(null); pass(r.got ?? 'Your plan stays as it is'); } return; }
    if ('tell' in p) return value === undefined ? undefined : tells({ ...telling ?? {}, [p.tell]: Number(value) }); if ('back' in p) return run(() => giveBack(p.back)); if ('move' in p) return move(p.move.of, today, p.move.to); if ('change' in p) return sheet((shut) => <Asked ask={{ is: 'change', of: p.change }} onClose={shut} />); if ('send' in p) return sheet((shut) => <Asked ask={{ is: 'send', of: p.send }} onClose={shut} />);
    if ('felt' in p) return value ? run(() => felt(p.felt, Number(value))) : undefined; if ('undo' in p) { if ((await run(() => putBack(p.undo))).ok) keep(it?.id ?? ''); return; } if ('still' in p) return run(() => setBreak(stillOf(p.still, today), p.still, 'A few days more, then'));
    const over = betterOf(p.over, today); return run(() => over ? setBreak(over, p.over, 'Good. Easy days first') : dropBreak(p.over, 'Good'));
  };
  const does: Does = { [AGAIN]: () => f.refresh(), ...Object.fromEntries(Object.entries(got?.does ?? {}).map(([id, p]) => [id, press(p)])) }; usePaper(say, got?.paper ?? (f.error && !f.waiting ? lost('Your training', f.error, online.value, scene ? { scene } : {}) : undefined), does, sure(f, w, lately) ? got?.kept : undefined); return null;
}
