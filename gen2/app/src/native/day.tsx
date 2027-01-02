// Any day but today, for the app to draw. It asks for what the web's own page does (../screens/day.tsx) and does the same things with it.
import { useEffect, useState } from 'preact/hooks';
import { load, me, online, useRoute } from '../data.ts';
import { act } from '../parts/acts.tsx';
import { ahead } from '../parts/days.ts';
import { useDays, useShown, useTicks } from '../parts/days.tsx';
import { faceOf } from '../parts/faces.ts';
import { useNow } from '../parts/now.ts';
import ShowsSheet from '../parts/shows.tsx';
import { NONE } from '../parts/shows.ts';
import { addDays, dayAt, dayName, isDay } from '../parts/words.ts';
import { addDoes } from './add-menu.tsx';
import { older } from './bits.ts';
import { asksMore, deep14, whole } from './here.ts';
import { dayPaper, whenOf } from './day-paper.ts';
import type { Does, Maker, MakerProps } from './made.ts';
import { AGAIN, lost } from './page-bits.ts';
import { ofDay, sceneOf, skyOf } from './scene.ts';
import type { Press } from './today-paper.ts';
import { openOut } from './out.ts';
import { Not, picOf, sheet, usePaper, useShellSaid } from './wires.tsx';

const Day: Maker = (p) => { const { today } = useNow(), date = p.id ?? ''; return !isDay(date) || !deep14() && asksMore(p.query, ['day', 'title']) ? <Not say={p.say} wait={false} /> : date === today ? <Not say={p.say} wait /> : <One key={date} {...p} date={date} />; };
const One = ({ at, date, say }: MakerProps & { date: string }) => {
  const clock = useNow(), { now, today } = clock, [week, after] = ahead(date, 0), r = useDays(week!), /* (the day after a Sunday is in the next) */ then = useDays(after!), show = useShown(), { isOn, does: ticks } = useTicks(), shell = useShellSaid(at), [every, all] = useState(false), all7 = r.data && show(r.data.days), d = all7?.find((x) => x.date === date), new4 = whole(), next = all7?.find((x) => x.date === addDays(date, 1)) ?? show(then.data?.days ?? []).find((x) => x.date === addDays(date, 1));
  const some = !!d?.moments.some((m) => m.with?.length || m.type === 'person'), people = useRoute('people.list', some ? {} : null, { fresh: 60e3 }).data?.people, accountOf = (id: string) => people?.find((x) => x.id === id)?.account;
  const [writing, set] = useState<typeof import('../parts/write-to.ts') | null>(null), write = (id: string) => writing?.writeTo(id, accountOf(id)) ?? `/people/${id}`; useEffect(() => { if (some && !writing) void load.quietly(() => import('../parts/write-to.ts')).then((m) => set(m), () => {}); }, [some]);
  const known = ofDay(d, r.at || now, me.value?.home?.lat), still = d && sceneOf(known, 'shore', now, { when: whenOf(d) }), scene = still && { ...still, hours: known!.hours.filter((h) => dayAt(known!.zone, h.at) === date).map((h) => skyOf(h)) };
  const got = d && dayPaper({ day: d, ...(new4 ? { whole: true, ...(next ? { next } : {}) } : {}), now, today, shows: me.value?.day ?? NONE, missing: r.data?.missing, write, isOn, every, face: (id, name) => { const pic = picOf(faceOf(accountOf(id))); return { id, name, ...(pic ? { pic } : {}) }; }, notes: [...shell, ...older(r, online.value, clock)], ...(scene ? { scene } : {}) });
  const adds = addDoes({ over: { day: date } }), run = (p: Press) => () => {
    if (p === 'add') return adds.add!(); if (p === 'choose') return sheet((shut) => <ShowsSheet onClose={shut} />); if (p === 'every') return all(!every);
    if ('out' in p) { openOut(p.out); return; } if ('tick' in p) return ticks(p.tick, p.act); return act(p.act, p.title);
  };
  const does: Does = { ...adds, [AGAIN]: () => r.refresh(), ...Object.fromEntries(Object.entries(got?.does ?? {}).map(([id, p]) => [id, run(p)])) };
  usePaper(say, !me.value ? null : got ? got.paper : !r.data && r.error && !r.waiting ? lost(dayName(date, today), r.error, online.value, { up: new4 ? { href: `/week/${date}`, label: 'Week' } : { href: '/', label: 'Today' } }) : r.data ? null : undefined, does); return null;
};
export default Day;
