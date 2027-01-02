// Your week, for the app to draw. It asks for what the web's own page does (../screens/week.tsx).
import { me, online } from '../data.ts';
import { mondayOf } from '../parts/days.ts';
import { useDays } from '../parts/days.tsx';
import { useNow } from '../parts/now.ts';
import { lacking } from '../parts/week.ts';
import { addDays, isDay } from '../parts/words.ts';
import { addDoes } from './add-menu.tsx';
import { older } from './bits.ts';
import { asksMore, deep14, glassy, whole } from './here.ts';
import { sure } from './keep.ts';
import type { Maker } from './made.ts';
import { AGAIN, lost } from './page-bits.ts';
import { ofDay, sceneOf, weekOf } from './scene.ts';
import { weekPaper } from './week-paper.ts';
import { usePaper, useShellSaid } from './wires.tsx';

const Week: Maker = ({ at, id, query, say }) => {
  const clock = useNow(), { now, today, zone } = clock, asked = id ?? today, ok = isDay(asked), from = mondayOf(ok ? asked : today), here = from === mondayOf(today), r = useDays({ from, to: addDays(from, 7) }), shell = useShellSaid(at), home = useDays({ from: mondayOf(today), to: addDays(mondayOf(today), 7) }), days = r.data?.days ?? [], bare = !!me.value?.day?.off.includes('weather'), up = whole() ? { href: '/month', label: 'Month' } : { href: '/', label: 'Today' };
  const seven = bare || whole() ? undefined : weekOf(from, days), scene = seven && sceneOf(ofDay(home.data?.days.find((d) => d.date === today), home.at || now, me.value?.home?.lat), 'shore', now, { days: seven });
  const week = r.data && { from, days, now, today, zone, bare, glassy: glassy(), whole: whole(), missing: lacking(r.data.missing), notes: [...shell, ...older(r, online.value, clock)], ...(scene ? { scene } : {}) }, paper = !me.value || !ok || !deep14() && asksMore(query, ['from']) ? null : week ? weekPaper(week) : r.error && !r.waiting ? lost(here ? 'This week' : 'That week', r.error, online.value, { up }) : undefined;
  usePaper(say, paper, { ...addDoes({ over: { day: here ? today : from } }), [AGAIN]: () => r.refresh() }, paper && week && sure(r) ? weekPaper({ ...week, kept: true }) : undefined); return null;
};
export default Week;
