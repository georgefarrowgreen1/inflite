// A year, for the app to draw from 14 on. It asks for what the web's own page does (../screens/fitness/year.tsx), for each thing they did in it and in the one before, which the months by distance and by climbing are added up from, and, where it's the one
// they're in, for what You has (../screens/fitness/you.tsx).
import { useState } from 'preact/hooks';
import { me, online, useRoute } from '../data.ts';
import { useNow } from '../parts/now.ts';
import { addDays } from '../parts/words.ts';
import { go } from '../router.ts';
import { useDated } from '../screens/fitness/going.tsx';
import { numbers as waits } from '../screens/fitness/numbers-kept.ts';
import { standing, valueSaid } from '../screens/fitness/numbers-said.ts';
import { useFitness } from '../screens/fitness/reads.ts';
import { isYear } from '../screens/fitness/says.ts';
import { Giving } from '../screens/fitness/year.tsx';
import { older } from './bits.ts';
import { tell } from './deep-bits.ts';
import { yearAt, yearPaper, type Yeared, type Yours } from './deep-year.ts';
import { deep14 } from './here.ts';
import type { Maker, MakerProps } from './made.ts';
import { AGAIN, lost } from './page-bits.ts';
import { isMeasure, type Measure } from './progress-paper.ts';
import { Not, sheet, usePaper, useShellSaid } from './wires.tsx';

const UP = { href: '/fitness/progress', label: 'Progress' }, /** an answer has the newest of them, and this many at most */ FULL = 2000;
const Year: Maker = (p) => { const now = Number(useNow().today.slice(0, 4)); return !deep14() ? <Not say={p.say} wait={false} /> : isYear(p.id, now) ? Number(p.id) === now ? <Mine key={p.id} {...p} /> : <Whole key={p.id} {...p} /> : <Gone say={p.say} now={now} />; };
export default Year;
function Gone({ say, now }: Pick<MakerProps, 'say'> & { now: number }) { usePaper(say, { title: 'Year', look: 'plain', up: UP, parts: [tell('gone', 'That year isn’t here', { acts: [{ id: 'now', label: `Go to ${now}`, href: yearAt(now) }] })] }); return null; }
/** The one they're in. */
function Mine(p: MakerProps) {
  const { today } = useNow(), f = useFitness(), t = useRoute('fitness.totals', {}), five = useRoute('fitness.activities', { query: { limit: 5 } }), n = useRoute('fitness.numbers', {}), known = n.data ? standing(n.data.entries, waits.all.value, today).known : [];
  // (each comes when it does, and holds nothing up)
  return <Whole {...p} yours={f.data || t.data || five.data ? { ...(t.data ? { totals: t.data } : {}), count: f.data?.count ?? (five.data?.activities.length ? five.data.count : 1), first: f.data?.first ?? null, five: five.data?.activities ?? [], numbers: known.slice(0, 3).map((k) => valueSaid(k.what, k.value)).join(', '), guest: me.value?.role === 'guest' } : undefined} />;
}
function Whole({ at, id, say, yours }: MakerProps & { yours?: Yours | undefined }) {
  const clock = useNow(), { today, zone } = clock, year = Number(id), mine = today.startsWith(`${year}-`), of = useRoute('fitness.year', { params: { year } }), records = useRoute('fitness.records', { query: { sport: 'ride', since: 'all' } }), [by, count] = useState<Measure>('distance'), shell = useShellSaid(at);
  const back = useRoute('fitness.figures', mine ? null : { query: { from: `${year}-01-01`, to: `${year + 1}-01-01` } }), lately = useDated('fitness.figures', 'figures this year', mine ? { query: { from: `${year}-01-01`, to: addDays(today, 1) } } : null), now = mine ? lately : back, last = useRoute('fitness.figures', { query: { from: `${year - 1}-01-01`, to: `${year}-01-01` } });
  const a = now.data?.activities, b = last.data?.activities, figures: Yeared['figures'] | undefined = a && b ? a.length < FULL && b.length < FULL ? { now: a, last: b } : 'lost' : !now.waiting && !a || !last.waiting && !b ? 'lost' : undefined, { data } = of;
  usePaper(say, data && figures ? yearPaper({ year, of: data, figures, by, years: [...new Set([year, Number(today.slice(0, 4)), ...records.data?.years ?? []])].sort((x, y) => y - x), ...(yours ? { yours } : {}), zone, today, notes: [...shell, ...older(of, online.value, clock)] }) : of.error && !of.waiting ? lost('Your year', of.error, online.value, { up: UP }) : undefined, {
    [AGAIN]: () => { void of.refresh(); void now.refresh(); void last.refresh(); }, by: (v) => { if (isMeasure(v)) count(v); }, share: () => { const y = data?.year; if (y) sheet((shut) => <Giving y={y} sofar={data.sofar} today={today} onClose={shut} />); },
    ...Object.fromEntries([...new Set([year, Number(today.slice(0, 4)), ...records.data?.years ?? []])].map((n) => [`year:${n}`, () => go(yearAt(n), { replace: true })])),
  }); return null;
}
