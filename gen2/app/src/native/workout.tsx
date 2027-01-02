// One workout, for the app to draw. It's put in their plan, sent and deleted as the web's own page does it (../screens/fitness/workouts.tsx).
import { say as pass } from '@inflite/ui';
import type { Session } from '@inflite/contract';
import { me, online, useRoute } from '../data.ts';
import { SendWorkout } from '../parts/fit/send.tsx';
import { usedOf } from '../parts/fit/workout.ts';
import { useNow } from '../parts/now.ts';
import { useAstra, useFitness, useFitnessHome } from '../screens/fitness/reads.ts';
import { startOf } from '../screens/fitness/starts.ts';
import { KNOWN, PutOnDay, usePutting } from '../screens/fitness/workouts.tsx';
import { insides } from './here.ts';
import { older } from './bits.ts';
import { asksMore } from './here.ts'; import type { Maker, MakerProps } from './made.ts';
import { AGAIN, lost } from './page-bits.ts';
import { Not, sheet, usePaper, useShellSaid } from './wires.tsx';
import { workoutPaper } from './workout-paper.ts';

const Workout: Maker = (p) => { const { is, error } = useFitnessHome(); return !me.value || asksMore(p.query) || is === 'older' || !is && error ? <Not say={p.say} wait={false} /> : !is ? <Not say={p.say} wait /> : <One key={p.at} {...p} />; };
export default Workout;
const inAstra = (s: Pick<Session, 'id'>) => `/astra/ride?session=${s.id}`;
function One({ at, id = '', say }: MakerProps) {
  const clock = useNow(), of = useRoute('workouts.get', { params: { id } }), all = useRoute('workouts.list', {}), f = useFitness(), astra = useAstra() === 'here', shell = useShellSaid(at), gone = of.error?.code === 'not_found' && !of.waiting, w = gone ? undefined : of.data?.workout ?? all.data?.workouts.find((x) => x.id === id), { today, instead, its, doing, put, drop } = usePutting(w);
  const ask = w && KNOWN[w.sport], lacks = ask && f.data && !usedOf(f.data.numbers)[ask[0]] ? ask[1] : undefined, start = (s: Session) => startOf(s, false, insides()).href;
  const paper = w && workoutPaper({ w, numbers: f.data?.numbers, its: its && { start: start(its), session: `/fitness/session/${its.id}`, astra: inAstra(its) }, instead: instead && !its ? instead.workout.name : null, astra, online: online.value, busy: !!doing.busy, ...(doing.error ? { error: doing.error.message } : {}), ...(lacks ? { lacks } : {}), notes: [...shell, ...older(of, online.value, clock)] });
  usePaper(say, paper ?? (of.error && !of.waiting ? lost(gone ? 'That workout' : 'This workout', of.error, online.value, { up: { href: '/fitness/workouts', label: 'Workouts' } }) : undefined), { [AGAIN]: () => of.refresh(), start: () => put(today, undefined, start), astra: () => put(today, undefined, inAstra), today: () => put(today), day: () => { if (w) sheet((shut) => <PutOnDay w={w} onClose={shut} />); }, send: () => { if (w) sheet((shut) => <SendWorkout id={w.id} workout={w} onClose={shut} />); }, delete: () => online.value ? drop() : pass('Deleting it needs a connection.') }); return null;
}
