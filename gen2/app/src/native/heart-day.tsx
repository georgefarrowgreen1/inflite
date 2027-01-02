// Their heart, for the app to draw from 14 on: one page for /fitness/heart and /fitness/progress/heart. It asks for what the web's own page does (../screens/fitness/heart.tsx), what they did that day, and where there's nothing yet today, the days just gone.
import { useState } from 'preact/hooks';
import { online, useRoute } from '../data.ts';
import { useNow } from '../parts/now.ts';
import { addDays } from '../parts/words.ts';
import { useDated } from '../screens/fitness/going.tsx';
import { Forget } from '../screens/fitness/heart.tsx';
import { older } from './bits.ts';
import { heartDayPaper } from './deep-heart.ts';
import { deep14 } from './here.ts';
import type { Maker, MakerProps } from './made.ts';
import { AGAIN, lost } from './page-bits.ts';
import { Not, sheet, usePaper, useShellSaid } from './wires.tsx';

const Heart: Maker = (p) => deep14() ? <Through {...p} /> : <Not say={p.say} wait={false} />;
export default Heart;
const isDay = (s: string | undefined) => !!s && /^\d{4}-\d\d-\d\d$/.test(s) && !Number.isNaN(Date.parse(s));
/** Six of the days there are readings of, from the last one back. */
function useLately(last: string | null) {
  const of = (back: number) => last ? { params: { day: addDays(last, -back) } } : null, all = [useRoute('fitness.heart', of(0)), useRoute('fitness.heart', of(1)), useRoute('fitness.heart', of(2)), useRoute('fitness.heart', of(3)), useRoute('fitness.heart', of(4)), useRoute('fitness.heart', of(5))];
  return { known: !last || all.every((r) => r.data || r.error && !r.waiting), days: last ? all.flatMap((r) => r.data ? [r.data] : []) : null };
}
export function Through({ at, say, query }: MakerProps) {
  const clock = useNow(), { today } = clock, asked = isDay(query.day) && query.day! <= today ? query.day! : today, [on, go] = useState(asked), day = on > today ? today : on, of = useDated('fitness.heart', `heart ${day}`, { params: { day } }), did = useDated('fitness.activities', `heart did ${day}`, { query: { from: day, to: addDays(day, 1), limit: 10 } }), fit = useRoute('fitness.get', {}), shell = useShellSaid(at), d = of.data?.day === day ? of.data : undefined;
  const lately = useLately(d && day === today && !d.beats.length && d.last ? d.last : null), was = lately.days?.find((x) => x.day === d?.last && x.beats.length), week = Array.from({ length: 15 }, (_, i) => addDays(day, i - 7));
  const move = (to: string) => () => { if (to <= today && (!d?.first || to >= d.first)) go(to); };
  usePaper(say, d && lately.known && (did.data || !did.waiting) ? heartDayPaper({ d, day, today, zone: clock.zone, did: did.data?.activities ?? null, fit: fit.data ?? null, lately: lately.days, last: was ? { day: was.day, quarter: Math.max(...was.beats.map((b) => b[0])) } : null, online: online.value, notes: [...shell, ...older(of, online.value, clock)] }) : of.error && !of.waiting ? lost('Your heart', of.error, online.value, { up: { href: '/fitness', label: 'Fitness' } }) : undefined, {
    [AGAIN]: () => { void of.refresh(); void did.refresh(); }, day: (to) => { if (to && isDay(to)) move(to)(); }, ...Object.fromEntries([...week, ...(d?.first ? [d.first] : []), ...(d?.last ? [d.last] : [])].map((x) => [`go:${x}`, move(x)])), forget: () => { sheet((shut) => <Forget onClose={shut} />); } }); return null;
}
