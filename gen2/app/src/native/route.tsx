// One route, for the app to draw. It asks for what the web's own page does (../screens/fitness/routes/route.tsx and weather.tsx), and looks at the weather along it by itself: today's, or tomorrow's once today's light has gone.
import { useEffect, useMemo, useState } from 'preact/hooks';
import { minutesOf } from '@inflite/fit/route/climb.ts';
import { simpler } from '@inflite/fit/route/line.ts';
import { wayOf, type RouteWay } from '@inflite/fit/route/route.ts';
import { spots } from '@inflite/fit/route/sample.ts';
import { me, online, useItem, useRoute, type Read } from '../data.ts';
import { mondayOf } from '../parts/days.ts';
import { useDays } from '../parts/days.tsx';
import { useNow } from '../parts/now.ts';
import { usePinned } from '../parts/pins.ts';
import { writable } from '../parts/rights.ts';
import { useSpaces, useWhyNot } from '../parts/where.tsx';
import { MIN, addDays, dateName, dayAt, timeAt, units } from '../parts/words.ts';
import { useFitnessHome } from '../screens/fitness/reads.ts';
import { KeepMap } from '../screens/fitness/routes/keep.tsx';
import { isRoute, type RouteItem } from '../screens/fitness/routes/keeping.ts';
import { copyRoute, removeRoute, useUsed } from '../screens/fitness/routes/route.tsx';
import { SendRoute } from '../screens/fitness/routes/send.tsx';
import { ChangeIt, OtherWay, PlanRide, Rename, plannerOf } from '../screens/fitness/routes/sheets.tsx';
import { usePace } from '../screens/fitness/routes/shown.tsx';
import { bestOf, busyIn, comesInto, quarters, type Riding } from '../screens/fitness/routes/start.ts';
import { moveRide } from '../screens/fitness/routes/weather.tsx';
import { ShareSheet } from '../screens/library/sheets.tsx';
import { go } from '../router.ts';
import { older } from './bits.ts';
import { asksMore, deep14, glassy, useScene, whole } from './here.ts';
import type { Does, Maker, MakerProps } from './made.ts';
import { AGAIN, lost } from './page-bits.ts';
import { routePaper, type Asked, type Press } from './route-paper.ts';
import { WaySheet } from './way-weather.tsx';
import { sheet, tried, usePaper, useShellSaid } from './wires.tsx';

const UP = { href: '/fitness/routes', label: 'Routes' };
const Route: Maker = (p) => {
  const id = p.id ?? '', { item } = useItem(id), r = useRoute('items.get', { params: { id } }), { is: home } = useFitnessHome(), gone = item === null || r.error?.code === 'not_found' && !item, mine = !!me.value && (deep14() || !asksMore(p.query, ['on']));
  if (mine && isRoute(item) && !item.sealed) return <Drawn key={id} {...p} item={item} read={r} />;
  // (while their Fitness is in the older InFlite, an address that isn't one of these may be one of its own)
  const paper = !mine || gone && home !== 'here' || item && !isRoute(item) ? null : gone ? lost('This route', { code: 'not_found', message: '' }, online.value, { up: UP }) : item ? { title: 'This is sealed', says: 'Only your own devices can open it, and a sealed route can’t be drawn.', look: 'plain' as const, up: UP, parts: [] } : r.error && !r.waiting ? lost('This route', r.error, online.value, { up: UP }) : undefined;
  return <Said say={p.say} paper={paper} does={{ [AGAIN]: () => r.refresh() }} />;
};
export default Route;
function Said({ say, paper, does }: Pick<MakerProps, 'say'> & { paper: Parameters<typeof usePaper>[1]; does: Does }) { usePaper(say, paper, does); return null; }

/** The best times to leave: on the day of the ride that's planned with it, or today, or tomorrow when there's no light left. A line to say instead when there are none. */
function useWhen(way: RouteWay | null, minutes: number, ride: string | undefined, now: number, zone: string): Asked['when'] {
  const today = dayAt(zone, now), { item } = useItem(ride ?? null), mine = item?.type === 'activity' && item.data.planned && !item.data.done && item.starts && Date.parse(item.starts) > now ? item : null, own = mine ? dayAt(zone, mine.starts!) : null, [spent, set] = useState(''), day = own ?? (spent === today ? addDays(today, 1) : today);
  const line = useMemo(() => way ? simpler(way.line, 15) : [], [way]), asked = useMemo(() => spots(line), [line]), r = useRoute('routes.along', !asked.length || ride && item === undefined ? null : { body: { day, spots: asked.map(({ lat, lon }) => ({ lat, lon })) } }, { fresh: 15 * MIN, every: 30 * MIN }), week = mondayOf(day), diary = useDays({ from: week, to: addDays(week, 7) }).data, busy = useMemo(() => busyIn(diary?.days ?? [], ride), [diary, ride]);
  const a = r.data?.day === day ? r.data : undefined, riding = useMemo((): Riding | null => a && way ? { line, distance: way.distance, minutes, asked, along: a, busy } : null, [a, way, minutes, busy]), at = own && mine && a ? timeAt(a.zone, mine.starts!) : undefined, range = riding && quarters(riding, day, now, at), dark = !!riding && !range && !own && day === today; useEffect(() => { if (dark) set(today); }, [dark, today]);
  const best = useMemo(() => riding && range ? bestOf(riding, range, at) : [], [riding, range?.first, range?.last, at]);
  if (!asked.length) return null; if (!a || !riding) return r.error && !r.waiting ? !online.value || r.error.code === 'offline' ? 'The weather along it needs a connection.' : r.error.message : null;
  if (!a.spots.some((s) => s.hours.length)) return day > a.until ? `There’s no forecast for that day until ${dateName(comesInto(day, today, a.until), today)}.` : 'There’s no forecast for that day.'; return best.length ? { day, riding, best, mine, credit: a.credit } : null;
}
function Drawn({ at, say, item, read }: MakerProps & { item: RouteItem; read: Read<unknown> }) {
  const clock = useNow(), { now, zone } = clock, way = useMemo(() => wayOf(item), [item]), pace = usePace(), { is: home } = useFitnessHome(), used = useUsed(item.id), fixed = useWhyNot(item), { nameOf, spaces } = useSpaces(), name = item.title || 'Route', pinned = usePinned(item.id, `“${item.title}”`), shell = useShellSaid(at), minutes = way ? minutesOf(way.distance, way.climb, way.by, pace) : 0, when = useWhen(way, minutes, used.next.find((x) => x.starts)?.id, now, zone), space = item.space === 'me' ? undefined : nameOf(item.space), scene = useScene('ridge'), glass = glassy();
  const { paper, does } = routePaper({ item, way, ...(pace ? { pace } : {}), used, ride: home === 'here', fixed, ...(space ? { space } : {}), share: writable(spaces).length > 0, pinned: { label: pinned.item.label, ...(pinned.item.glyph ? { glyph: pinned.item.glyph } : {}) }, u: units.value, now, zone, notes: [...shell, ...older(read, online.value, clock)], when, ...(glass ? { glass, ...(scene ? { scene } : {}) } : {}), whole: whole(), ...(deep14() ? { along: true } : {}) });
  const press = (p: Press) => () => {
    if (typeof p === 'object') { if ('leave' in p) return sheet((shut) => <PlanRide item={item} way={way!} starts={p.leave} onClose={shut} />); const mine = when && typeof when === 'object' ? when.mine : null; return mine?.type === 'activity' ? tried(() => moveRide(mine, p.move, minutes, zone)) : undefined; }
    if (p === 'along') return sheet((shut) => <WaySheet name="The weather along it" way={way!} minutes={minutes} {...(used.next.find((x) => x.starts) ? { ride: used.next.find((x) => x.starts)!.id } : {})} onPlan={(starts) => sheet((done) => <PlanRide item={item} way={way!} starts={starts} onClose={done} />)} onClose={shut} />); if (p === 'copy') return copyRoute(item); if (p === 'remove') return removeRoute(item); if (p === 'pin') return pinned.item.onPick?.(); if (p === 'change' && way!.through?.length) return go(plannerOf(item.id));
    return sheet((shut) => p === 'send' ? <SendRoute id={item.id} way={way!} onClose={shut} /> : p === 'plan' ? <PlanRide item={item} way={way!} onClose={shut} /> : p === 'change' ? <ChangeIt item={item} onClose={shut} /> : p === 'other' ? <OtherWay item={item} way={way!} onClose={shut} /> : p === 'share' ? <ShareSheet of={[item]} onClose={shut} /> : p === 'map' ? <KeepMap id={item.id} title={name} line={way!.line} onClose={shut} /> : <Rename item={item} onClose={shut} />);
  };
  usePaper(say, paper, { [AGAIN]: () => read.refresh(), ...Object.fromEntries(Object.entries(does).map(([id, p]) => [id, press(p)])) }); return null;
}
