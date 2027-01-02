// What they can hold for an hour, for the app to draw from 14 on. It asks for what the web's own page does (../screens/fitness/engine.tsx) and does the same with it; an app from before is left to that one, as it was.
import { useState } from 'preact/hooks';
import { say as pass } from '@inflite/ui';
import { call, online, refresh, useRoute } from '../data.ts';
import { GoalSheet } from '../parts/fit/goal-sheet.tsx';
import { useNow } from '../parts/now.ts';
import { addDays } from '../parts/words.ts';
import { useDated, useGoing, useSports } from '../screens/fitness/going.tsx';
import { hourName, inForce, longOne, whichHour } from '../screens/fitness/says.ts';
import { older } from './bits.ts';
import { enginePaper, type Press } from './deep-engine.ts';
import { deep14 } from './here.ts';
import type { Does, Maker, MakerProps } from './made.ts';
import { AGAIN, lost } from './page-bits.ts';
import { Not, sheet, tried, usePaper, useShellSaid } from './wires.tsx';

const Engine: Maker = (p) => deep14() ? <Whole {...p} /> : <Not say={p.say} wait={false} />;
export default Engine;
function Whole({ at, say }: MakerProps) {
  const clock = useNow(), { today } = clock, of = useGoing('all', '12m'), fit = useRoute('fitness.get', {}), nums = useRoute('fitness.numbers', {}), all = useSports(), shell = useShellSaid(at), [busy, does_] = useState(false), g = of.data, f = fit.data, feet = all.sports.length > 0 && !all.sports.includes('ride'), what = g && whichHour(g.numbers, today);
  const rides = useDated('fitness.activities', 'long rides', { query: { sport: 'ride', from: addDays(today, -182), sort: 'distance', limit: 10 } }), long = longOne(rides.data?.activities), one = useRoute('fitness.activity', long ? { params: { id: long.id } } : null), suggest = nums.data?.suggest ?? null;
  // (with no number, it isn't known whether it's watts or a pace they've none of till what they do is)
  const ready = g && (what || !all.waiting), got = ready ? enginePaper({ got: g, feet, goals: f?.goals, ftp: f?.numbers.ftp?.value, weight: f?.numbers.weight?.value, threshold: inForce(g.numbers, 'heart', today)?.value, ...(f?.suggest?.what === 'ftp' ? { seen: f.suggest.value } : {}), suggest, long: rides.data && !long ? { is: 'none' } : long && one.data ? { is: 'here', brief: long, one: one.data } : (rides.error && !rides.waiting && !rides.data) || (long && one.error && !one.waiting) ? { is: 'lost' } : { is: 'waits' }, today, online: online.value, busy, notes: [...shell, ...older(of, online.value, clock)] }) : undefined;
  const aim = (id?: string) => sheet((shut) => <GoalSheet was={id ? f?.goals.find((x) => x.id === id) : undefined} kinds={f?.numbers.weight ? ['ftp', 'kilo'] : ['ftp']} ftp={f?.numbers.ftp?.value} onClose={shut} />);
  const use = async () => { if (!suggest || busy || suggest.what !== 'ftp' && suggest.what !== 'run') return; const { what: w, value } = suggest; does_(true); const r = await tried(() => call('fitness.number.set', { params: { what: w, day: today }, body: { value } })); does_(false); if (r.ok) { void refresh((n) => n.startsWith('fitness.') || n.startsWith('goals.')); pass(`It’s ${hourName(w, value)} from today`); } };
  const press = (p: Press) => () => p === 'use' ? use() : p === 'again' ? undefined : aim(p === 'goal' ? undefined : p.goal), does: Does = { ...Object.fromEntries(Object.entries(got?.does ?? {}).map(([k, p]) => [k, press(p)])), [AGAIN]: () => { void of.refresh(); void fit.refresh(); void rides.refresh(); void one.refresh(); } };
  usePaper(say, got?.paper ?? (of.error && !of.waiting && !g ? lost('What you can hold', of.error, online.value, { up: { href: '/fitness/progress', label: 'Progress' } }) : undefined), does); return null;
}
