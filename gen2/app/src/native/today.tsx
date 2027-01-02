// Today, for the app to draw. It asks for what the web's own page does (../parts/today-page.tsx) and does the same things with it. It's kept ready while another page shows.
import { useEffect, useState } from 'preact/hooks';
import { load, me, online, useRoute } from '../data.ts';
import { act } from '../parts/acts.tsx';
import { ahead } from '../parts/days.ts';
import { useDays, useShown, useTicks } from '../parts/days.tsx';
import { faceOf } from '../parts/faces.ts';
import { useFolds } from '../parts/folds.ts';
import { useNow } from '../parts/now.ts';
import { useHome } from '../parts/rooms.tsx';
import { putAway } from '../parts/setup.tsx';
import ShowsSheet from '../parts/shows.tsx';
import { NONE } from '../parts/shows.ts';
import { dayAt, isDay } from '../parts/words.ts';
import { addDoes } from './add-menu.tsx';
import { older } from './bits.ts';
import { asksMore, deep14, glassy, whole } from './here.ts';
import type { Does, Maker } from './made.ts';
import { useNeeds } from './needs.tsx';
import { useOffered } from './offered.ts';
import { AGAIN, lost } from './page-bits.ts';
import { ofDay, sceneOf, skyOf } from './scene.ts';
import { todayPaper, type Press } from './today-paper.ts';
import { openOut } from './out.ts';
import { Onward } from './settled.tsx';
import { picOf, sheet, useOnItsWay, usePaper, useShellSaid } from './wires.tsx';

/** (another day, asked for after a ?, is that day's own page from 14, as it's what the web shows) */
const Page: Maker = (p) => { const { today } = useNow(), day = deep14() && p.shows ? p.query.day ?? '' : ''; return isDay(day) && day !== today ? <Onward say={p.say} to={`/day/${day}`} /> : <Today {...p} />; };
const Today: Maker = ({ at, query, shows, say }) => {
  const clock = useNow(), { today, now } = clock, [week, next] = ahead(today, 0), r = useDays(week!), n = useDays(next!), show = useShown(), folds = useFolds(today), { isOn, does: ticks } = useTicks(), astra = useHome('astra.home').is === 'here', shell = useShellSaid(at), onWay = useOnItsWay('diary');
  const all = r.data?.days, days = all ? show([...all, ...n.data?.days ?? []]) : [], d = days.find((x) => x.date === today), needs = useNeeds(!!d?.moments.length), offered = useOffered(shows);
  const some = days.some((x) => x.moments.some((m) => m.with?.length || m.type === 'person')), people = useRoute('people.list', some ? {} : null, { fresh: 60e3 }).data?.people, accountOf = (id: string) => people?.find((x) => x.id === id)?.account;
  const [writing, set] = useState<typeof import('../parts/write-to.ts') | null>(null), write = (id: string) => writing?.writeTo(id, accountOf(id)) ?? `/people/${id}`; useEffect(() => { if (some && !writing) void load.quietly(() => import('../parts/write-to.ts')).then((m) => set(m), () => {}); }, [some]);
  // (in glass the sun's dragged from the morning on, so the hours that have been are drawn too)
  const glass = glassy(), adds = addDoes({ over: { day: today } }), known = ofDay(d, r.at || now, me.value?.home?.lat), still = sceneOf(known, 'shore', now), scene = still && glass ? { ...still, hours: known!.hours.filter((h) => dayAt(known!.zone, h.at) === today).map((h) => skyOf(h)) } : still;
  const got = d && folds.ready ? todayPaper({
    days, now, today, zone: clock.zone, known: !!n.data || !n.waiting, shows: me.value?.day ?? NONE, astra, connects: putAway(), missing: r.data?.missing, write, isOn, every: !!folds.is('to-do'), face: (id, name) => { const pic = picOf(faceOf(accountOf(id))); return { id, name, ...(pic ? { pic } : {}) }; },
    scene, glassy: glass, whole: whole(), notes: [...shell, ...older(r, online.value, clock)], needs: [...needs.parts, ...offered.parts], onWay,
  }) : null;
  const run = (p: Press) => () => {
    if (p === 'add') return adds.add!(); if (p === 'choose') return sheet((shut) => <ShowsSheet onClose={shut} />); if (p === 'every') return folds.set('to-do', !folds.is('to-do'));
    // (somewhere that isn't InFlite opens where the phone opens such things, and this page stays where it is)
    if ('out' in p) { openOut(p.out); return; } if ('tick' in p) return ticks(p.tick, p.act); return act(p.act, p.title);
  };
  const does: Does = { ...adds, ...needs.does, ...offered.does, [AGAIN]: () => r.refresh(), ...Object.fromEntries(Object.entries(got?.does ?? {}).map(([id, p]) => [id, run(p)])) }, err = !r.data && !r.waiting ? r.error : null;
  // (/new and the like are this page with a sheet open, which is the web's to show)
  usePaper(say, !me.value || !deep14() && asksMore(query, ['day', 'title']) ? null : err ? lost('Your day', err, online.value) : got?.paper, does); return null;
};
export default Page;
