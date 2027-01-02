// Their heart, for the app to draw. It asks for what the web's own page does (../screens/fitness/heart.tsx), and for its last two weeks of nights.
import { useState } from 'preact/hooks';
import { say as pass } from '@inflite/ui';
import { call, me, online, refresh, useRoute } from '../data.ts';
import { useNow } from '../parts/now.ts';
import { addDays } from '../parts/words.ts';
import { useDated } from '../screens/fitness/going.tsx';
import { useFitnessHome } from '../screens/fitness/reads.ts';
import { older } from './bits.ts';
import { Through } from './heart-day.tsx';
import { NIGHTS, heartPaper } from './heart-paper.ts';
import { asksMore, deep14 } from './here.ts';
import type { Maker, MakerProps } from './made.ts';
import { AGAIN, lost } from './page-bits.ts';
import { Not, tried, usePaper, useShellSaid } from './wires.tsx';

// (from 14 on it's a day at a time, whatever's in the address)
const Heart: Maker = (p) => deep14() ? <Through {...p} /> : <Before {...p} />;
const Before: Maker = (p) => { const { is, error } = useFitnessHome(); return !me.value || asksMore(p.query) || is === 'older' || !is && error ? <Not say={p.say} wait={false} /> : !is ? <Not say={p.say} wait /> : <Beats {...p} />; };
export default Heart;
function Beats({ at, say }: MakerProps) {
  const clock = useNow(), { today } = clock, d = useDated('fitness.heart', `heart ${today}`, { params: { day: today } }), nights = useDated('fitness.nights', 'nights two weeks', { query: { from: addDays(today, 1 - NIGHTS), to: addDays(today, 1) } }), fit = useRoute('fitness.get', {}), shell = useShellSaid(at), [busy, set] = useState(false);
  const forget = async () => { if (busy) return; set(true); try { if ((await tried(() => call('fitness.heart.forget', {}))).ok) { void refresh((n) => n === 'fitness.heart'); pass('Your heart readings are gone'); } } finally { set(false); } };
  usePaper(say, d.data && (nights.data || !nights.waiting) ? heartPaper({ d: d.data, nights: nights.data ?? null, fit: fit.data ?? null, today, online: online.value, busy, notes: [...shell, ...older(d, online.value, clock)] }) : d.error && !d.waiting ? lost('Your heart', d.error, online.value, { up: { href: '/fitness', label: 'Fitness' } }) : undefined, { forget, [AGAIN]: () => { void d.refresh(); void nights.refresh(); } }); return null;
}
