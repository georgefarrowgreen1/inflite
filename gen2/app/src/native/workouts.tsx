// The workouts, for the app to draw. All of them are asked for once, as the web's own page does (../screens/fitness/workouts.tsx), and finding one is the app's.
import { useState } from 'preact/hooks';
import { Sheet, Stack, Text } from '@inflite/ui';
import { changes, me, online, useRoute } from '../data.ts';
import { useNow } from '../parts/now.ts';
import { useFitness, useFitnessHome, useTraining } from '../screens/fitness/reads.ts';
import { asNow, mondayOf } from '../screens/fitness/week.ts';
import { BringIn } from '../screens/fitness/workouts.tsx';
import { older } from './bits.ts';
import { asksMore } from './here.ts'; import type { Maker, MakerProps } from './made.ts';
import { AGAIN, lost } from './page-bits.ts';
import { Not, sheet, usePaper, useShellSaid } from './wires.tsx';
import { workoutsPaper } from './workouts-paper.ts';
import { SheetIs } from '../parts/sheet-is.tsx';

const Workouts: Maker = (p) => { const { is, error } = useFitnessHome(); return !me.value || asksMore(p.query) || is === 'older' || !is && error ? <Not say={p.say} wait={false} /> : !is ? <Not say={p.say} wait /> : <All {...p} />; };
export default Workouts;
function All({ at, say }: MakerProps) {
  const clock = useNow(), { today, zone } = clock, of = useRoute('workouts.list', {}), f = useFitness(), w = useTraining(mondayOf(today)), shell = useShellSaid(at), [finding, find] = useState(false);
  // (how long they have today is on its way with the first of these: it's waited for, so that the slider doesn't jump)
  const ready = of.data && (f.data || f.error && !f.waiting), week = w.data?.days.flatMap((d) => d.sessions) ?? [], fit = f.data && asNow(f.data, week, changes.value, zone, today), first = fit?.today.session, coming = [...(first ? [first] : []), ...week.filter((s) => s.day > today && s.id !== first?.id).sort((a, b) => a.day < b.day ? -1 : 1)];
  usePaper(say, ready ? workoutsPaper({ all: of.data!.workouts, numbers: f.data?.numbers, days: f.data?.settings.days, coming, today, finding, notes: [...shell, ...older(of, online.value, clock)] }) : of.error && !of.waiting && !of.data ? lost('Your workouts', of.error, online.value, { up: { href: '/fitness', label: 'Fitness' } }) : undefined, { [AGAIN]: () => of.refresh(), find: () => find(!finding), bring: () => sheet((shut) => <Bring onClose={shut} />) }); return null;
}
/** A file's chosen in the web's own sheet: only the page itself can be given one. */
const Bring = ({ onClose }: { onClose: () => void }) => <Sheet title="Bring one in" onClose={onClose}><SheetIs a="c" /><Stack><Text>A workout from another app, as a ZWO, ERG, MRC or FIT file. You’ll see it before it’s kept.</Text><BringIn then={onClose} /></Stack></Sheet>;
