// How it's going, for the app to draw. It asks for what the web's own page does (../screens/fitness/progress.tsx), and for each year's figures, to set this one against the last a day at a time.
import { useState } from 'preact/hooks';
import { me, online, useRoute } from '../data.ts';
import { useNow } from '../parts/now.ts';
import { addDays } from '../parts/words.ts';
import { choose, length, useDated, useGoing, useSports } from '../screens/fitness/going.tsx';
import { useFitnessHome } from '../screens/fitness/reads.ts';
import { doorsOf, isLength, spanOf, type Length, type Measured } from '../screens/fitness/says.ts';
import { older } from './bits.ts';
import { asksMore, deep14 } from './here.ts'; import type { Maker, MakerProps } from './made.ts';
import { AGAIN, lost, type Page } from './page-bits.ts';
import { isMeasure, progressPaper, type Measure } from './progress-paper.ts';
import { Not, usePaper, useShellSaid } from './wires.tsx';

const NIGHTS = 42, UP = { href: '/fitness', label: 'Fitness' };
const Progress: Maker = (p) => { const { is, error } = useFitnessHome(); return !me.value || !deep14() && asksMore(p.query, ['from', 'show', 'to']) || is === 'older' || !is && error ? <Not say={p.say} wait={false} /> : !is ? <Not say={p.say} wait /> : <Whole {...p} />; };
export default Progress;
function Whole({ at, say }: MakerProps) {
  const clock = useNow(), { today } = clock, year = Number(today.slice(0, 4)), over = length.value, fit = useRoute('fitness.get', {}), got = useGoing('all', over, true), days = useGoing('all', '12m'), sports = useSports(), shell = useShellSaid(at), [by, count] = useState<Measure>('distance'), [what, show] = useState<Measured>('minutes');
  const now = useDated('fitness.figures', 'figures this year', { query: { from: `${year}-01-01`, to: addDays(today, 1) } }), last = useRoute('fitness.figures', { query: { from: `${year - 1}-01-01`, to: `${year}-01-01` } }), from = addDays(today, 1 - NIGHTS), nights = useDated('fitness.nights', 'nights', { query: { from, to: addDays(today, 1) } });
  // (the bests of everything are the bests of riding. Someone who only runs has theirs asked for by themselves)
  const sport = sports.first ?? 'ride', own = useGoing(sport !== 'ride' && got.data && !got.data.curve.length ? sport : null, over, true), of = got.of && 'query' in got.of ? got.of.query : null, shown = of ? (['6w', '3m', '6m', '12m'] as const).find((l): l is Length => spanOf(l, addDays(of.to, -1)).from === of.from) ?? over : over;
  const settled = <T,>(r: { data: T | undefined; waiting: boolean }) => r.data !== undefined || !r.waiting, none = fit.data && !fit.data.count && !got.data?.days.length;
  const empty: Page = { title: 'Nothing to go on yet', says: 'After a ride or a run or two, this says how your fitness is changing and what’s helping. Bring in what you’ve done already, and it can say so today.', look: 'plain', up: UP, parts: [...shell, { id: 'begin', k: 'acts', acts: [{ id: 'connect', label: me.value?.role === 'guest' ? 'Add files' : 'Connect a watch or an app', kind: 'go', href: '/fitness/sources' }, { id: 'numbers', label: 'Your numbers', href: '/fitness/numbers' }, { id: 'heart', label: 'Heart', href: '/fitness/progress/heart' }] }] };
  usePaper(say, none ? empty : !got.data ? got.error && !got.waiting ? lost('Your progress', got.error, online.value, { up: UP }) : undefined : !settled(now) || !settled(last) || !fit.data && fit.waiting ? undefined : progressPaper({
    got: got.data, over: shown, sport: got.data.curve.length ? 'ride' : sport, curve: got.data.curve.length ? got.data : own.data ?? got.data, ...((r) => r ? { records: r } : {})(sports.by[got.data.curve.length ? 'ride' : sport].data), now: now.data?.activities ?? [], last: last.data?.activities ?? null, by, days: days.data?.days ?? null, nights: nights.data ? { of: nights.data, from, what } : null, race: fit.data?.race ?? null,
    doors: doorsOf({ got: got.data, records: sports.by[sports.sports[0] ?? 'ride'].data, today, sports: sports.sports }), today, notes: [...shell, ...older(got, online.value, clock)],
  }), {
    [AGAIN]: () => { void got.refresh(); void now.refresh(); void last.refresh(); }, years: (v) => { if (isMeasure(v)) count(v); }, efforts: (v) => { if (isLength(v)) choose(v); }, 'nights:by': (v) => show(v as Measured), ...Object.fromEntries((['6w', '3m', '6m', '12m'] as const).map((l) => [`far:${l}`, () => choose(l)])),
  }); return null;
}
