// A month, for the app to draw. It asks for what the web's own page does (../screens/month.tsx), and for the month after it, which is under it.
import { me, online } from '../data.ts';
import { firstOf, monthBy, monthTitle } from '../parts/days.ts';
import { useDays } from '../parts/days.tsx';
import { useNow } from '../parts/now.ts';
import { lacking, monthAsked } from '../parts/week.ts';
import { isDay } from '../parts/words.ts';
import { addDoes } from './add-menu.tsx';
import { older } from './bits.ts';
import { whole } from './here.ts';
import type { Maker, MakerProps } from './made.ts';
import { monthPaper, spanOf } from './month-paper.ts';
import { AGAIN, lost } from './page-bits.ts';
import { Not, usePaper, useShellSaid } from './wires.tsx';

const Month: Maker = (p) => { const asked = p.id ?? ''; return !whole() || Object.keys(p.query).length || asked && !isDay(asked) && !isDay(`${asked}-01`) ? <Not say={p.say} wait={false} /> : <One {...p} />; };
const One = ({ at, id, say }: MakerProps) => {
  const clock = useNow(), { now, today, zone } = clock, { month, day } = monthAsked(id ?? '', today), r = useDays(spanOf(month)), n = useDays(spanOf(monthBy(month, 1))), shell = useShellSaid(at);
  const its = r.data && { month, days: r.data.days, ...(n.data ? { next: n.data.days } : {}), now, today, zone, missing: lacking(r.data.missing), notes: [...shell, ...older(r, online.value, clock)] }, paper = !me.value ? null : its ? monthPaper(its) : r.error && !r.waiting ? lost(month === firstOf(today) ? 'This month' : monthTitle(month, today), r.error, online.value) : undefined;
  usePaper(say, paper, { ...addDoes({ over: { day } }), [AGAIN]: () => r.refresh() }, paper && its ? monthPaper({ ...its, kept: true }) : undefined); return null;
};
export default Month;
