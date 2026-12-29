// Your week, for the app to draw. It asks for what the web's own page does (../screens/week.tsx).
import { me, online } from '../data.ts';
import { mondayOf } from '../parts/days.ts';
import { useDays } from '../parts/days.tsx';
import { useNow } from '../parts/now.ts';
import { lacking } from '../parts/week.ts';
import { addDays } from '../parts/words.ts';
import { addDoes } from './add-menu.tsx';
import { older } from './bits.ts';
import { glassy } from './here.ts';
import type { Maker } from './made.ts';
import { AGAIN, lost } from './page-bits.ts';
import { ofDay, sceneOf, weekOf } from './scene.ts';
import { weekPaper } from './week-paper.ts';
import { usePaper, useShellSaid } from './wires.tsx';

const Week: Maker = ({ at, query, say }) => {
  const clock = useNow(), { now, today, zone } = clock, from = mondayOf(today), r = useDays({ from, to: addDays(from, 7) }), shell = useShellSaid(at), days = r.data?.days ?? [], bare = !!me.value?.day?.off.includes('weather'), up = { href: '/', label: 'Today' };
  const seven = bare ? undefined : weekOf(from, days), scene = seven && sceneOf(ofDay(days.find((d) => d.date === today), r.at || now, me.value?.home?.lat), 'shore', now, { days: seven });
  const paper = !me.value || Object.keys(query).length ? null : r.data ? weekPaper({ from, days, now, today, zone, bare, glassy: glassy(), missing: lacking(r.data.missing), notes: [...shell, ...older(r, online.value, clock)], ...(scene ? { scene } : {}) }) : r.error && !r.waiting ? lost('This week', r.error, online.value, { up }) : undefined;
  usePaper(say, paper, { ...addDoes({ over: { day: today } }), [AGAIN]: () => r.refresh() }); return null;
};
export default Week;
