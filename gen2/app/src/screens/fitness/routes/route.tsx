// One route, at /fitness/routes/:id: where it goes, its hills, what it's on, the weather and places to stop along it, and which rides use it.
import type { ComponentType } from 'preact';
import { useEffect, useMemo, useState } from 'preact/hooks';
import { Beside, Button, Empty, Fold, Label, Line, Menu, Rows, Stack, Title, Waiting, say, type MenuItem } from '@inflite/ui';
import type { MapPoint } from '@inflite/ui/map/map.tsx';
import type { Item } from '@inflite/contract'; import { wayOf, type RouteWay, type Stop } from '@inflite/fit/route/route.ts';
import { did, failed, items, stirred, useItem, useRoute } from '../../../data.ts'; import { ItemRow } from '../../../parts/item.tsx'; import { hrefOf } from '../../../parts/kinds.ts'; import { keptFor } from '../../../parts/map/here.ts'; import { Me } from '../../../parts/me.tsx'; import { useNow } from '../../../parts/now.ts'; import { usePinned } from '../../../parts/pins.ts'; import { removedSaid } from '../../../parts/removed.ts';
import { copyOf, writable } from '../../../parts/rights.ts'; import { Sent } from '../../../parts/rooms.tsx'; import { Failed, Gone, More } from '../../../parts/state.tsx'; import { Kept, LookOnly, useSpaces, useWhyNot } from '../../../parts/where.tsx'; import { Because, History } from '../../../parts/why.tsx'; import { count } from '../../../parts/words.ts';
import { go, useTitle, type ScreenProps } from '../../../router.ts'; import { ShareSheet } from '../../library/sheets.tsx';
import { minutesOf } from '@inflite/fit/route/climb.ts'; import { useFitnessHome } from '../reads.ts'; import { routeSaid, throughSaid } from '../route.ts';
import { KeepMap, MapHere } from './keep.tsx'; import { isRoute, usedFor, type RouteItem } from './keeping.ts'; import { SendRoute } from './send.tsx'; import { ChangeIt, OtherWay, PlanRide, Rename, plannerOf } from './sheets.tsx'; import { NoLine, WayClimbs, WayFigures, WayLand, WayMap, useAlong, usePace } from './shown.tsx'; import { Stops, stopPoints } from './stops.tsx'; import { RideWeather } from './weather.tsx';

const LIST = '/fitness/routes', BACK = { label: 'Back to Routes', href: LIST };
const Route: ComponentType<ScreenProps> | null = ({ params }) => {
  const id = params.id!, { item } = useItem(id), r = useRoute('items.get', { params: { id } }), named = (x: preact.ComponentChildren) => <Stack><Title title="Route" back={BACK} end={<Me />} />{x}</Stack>; useTitle(item?.title);
  if (item === null || r.error?.code === 'not_found' && !item) return named(<Gone what="This route" href={LIST} back="Your routes" />);
  if (!item) return named(r.error && !r.waiting ? <Failed error={r.error} what="This route" onRetry={() => { void r.refresh(); }} /> : <Waiting lines={5} label="Opening the route" />);
  if (!isRoute(item)) return <Sent to={hrefOf(item)} pane={false} />; if (item.sealed) return named(<Empty title="This is sealed">Only your own devices can open it, and a sealed route can’t be drawn.</Empty>);
  return <Whole key={id} item={item} history={r.data?.history ?? []} again={() => { void r.refresh(); }} />;
};
export default Route;

type Open = '' | 'plan' | 'send' | 'other' | 'change' | 'share' | 'map' | 'name' | { starts: string };
/** Which rides go this way, as this device has them. */
function useUsed(id: string) { const n = stirred.value, { now, zone } = useNow(), [all, set] = useState<Item[]>([]); useEffect(() => { let on = true; void items.all((i) => i.type === 'activity' && i.data.route === id).then((x) => { if (on) set(x); }, () => {}); return () => { on = false; }; }, [n, id]); return useMemo(() => usedFor(all, id, now, zone), [all, id, now, zone]); }
function Whole({ item, history, again }: { item: RouteItem; history: Parameters<typeof History>[0]['entries']; again: () => void }) {
  const [open, set] = useState<Open>(''), [past, look] = useState(false), shut = () => set(''), way = useMemo(() => wayOf(item), [item]), fixed = useWhyNot(item), used = useUsed(item.id), { spaces, nameOf } = useSpaces(), pinned = usePinned(item.id, `“${item.title}”`), name = item.title || 'Route';
  const copy = () => { try { const c = items.make({ ...copyOf(item, 'me')!, title: `Copy of ${name}`.slice(0, 200) } as never); did(`“Copy of ${name}” is kept in your routes`, c); go(`${LIST}/${encodeURIComponent(c.id)}`); } catch (e) { say(failed(e).message); } };
  const remove = () => { try { did(removedSaid(`“${name}”`), items.remove(item.id)); go(LIST, { replace: true }); } catch (e) { say(failed(e).message); } };
  const line = way !== null, menu: MenuItem[] = [...(line ? [{ label: 'Plan a ride with it', glyph: 'day' as const, onPick: () => set('plan') }] : []), ...(line && !fixed ? [{ label: 'Change it', glyph: 'edit' as const, onPick: () => { if (way.through?.length) go(plannerOf(item.id)); else set('change'); } }, { label: 'Ride it the other way', glyph: 'repeat' as const, onPick: () => set('other') }] : []), { label: 'Copy it', glyph: 'plus', onPick: copy },
    ...(!fixed && writable(spaces).length ? [{ label: 'Share', glyph: 'people' as const, onPick: () => set('share') }] : []), ...(line ? [{ label: 'Keep the map on this device', glyph: 'pin' as const, onPick: () => set('map') }] : []), pinned.item, ...(fixed ? [] : [{ label: 'Rename', glyph: 'edit' as const, onPick: () => set('name') }, { label: 'Remove', glyph: 'bin' as const, onPick: remove }])];
  const foot = <>{(used.next.length > 0 || used.done.length > 0) && <Used next={used.next} done={used.done} />}<Kept item={item} />{history.length > 0 && <Fold label="History" open={past} onToggle={look}><History entries={history} label={null} onUndone={again} /></Fold>}</>;
  return <Stack><Title title={name} detail={(way && throughSaid(way)) || (item.space === 'me' ? undefined : `Shared in ${nameOf(item.space)}`)} back={BACK} end={<><Menu label={`More for ${name}`} items={menu} /><Me /></>} /><LookOnly item={item} /><Because item={item} onUndone={again} />
    {way ? <Drawn item={item} way={way} fixed={!!fixed} next={used.next.find((x) => x.starts)?.id} open={set} foot={foot} /> : <><NoLine metres={item.data.distance} said={routeSaid(item.data)} />{foot}</>}
    {way && (open === 'plan' || typeof open === 'object') && <PlanRide item={item} way={way} starts={typeof open === 'object' ? open.starts : undefined} onClose={shut} />}{way && open === 'send' && <SendRoute id={item.id} way={way} onClose={shut} />}{way && open === 'other' && <OtherWay item={item} way={way} onClose={shut} />}{open === 'change' && <ChangeIt item={item} onClose={shut} />}
    {open === 'share' && <ShareSheet of={[item]} onClose={shut} />}{way && open === 'map' && <KeepMap id={item.id} title={name} line={way.line} onClose={shut} />}{open === 'name' && <Rename item={item} onClose={shut} />}</Stack>;
}
function Drawn({ item, way, fixed, next, open, foot }: { item: RouteItem; way: RouteWay; fixed: boolean; /** the next ride that goes this way and has a time */ next?: string; open: (o: Open) => void; foot: preact.ComponentChildren }) {
  // (the recorder here is only for someone whose Fitness is here. Until it is, a route goes to what they ride with, or on a day)
  const { is: home } = useFitnessHome(), of = useAlong(way), pace = usePace(), [folds, set] = useState<ReadonlySet<string>>(new Set()), [found, finds] = useState<Stop[]>([]), points = useMemo((): MapPoint[] => stopPoints([...way.stops ?? [], ...found.filter((f) => !way.stops?.some((s) => s.lat === f.lat && s.lon === f.lon))]), [way.stops, found]), fold = (k: string, shut?: () => void) => ({ open: folds.has(k), onToggle: (on: boolean) => { const s = new Set(folds); if (on) s.add(k); else { s.delete(k); shut?.(); } set(s); } });
  const stops = (all: Stop[], said: string) => { try { did(said, items.change(item.id, { data: { stops: all.length ? all : null } } as never)); } catch (e) { say(failed(e).message); } }, up = of.land?.climbs.length ?? 0;
  return <Beside side={<><Fold label="The weather along it" {...fold('weather')}><RideWeather way={way} minutes={minutesOf(way.distance, way.climb, way.by, pace)} ride={next} onPlan={(starts) => open({ starts })} /></Fold><Fold label={way.stops?.length ? `Places to stop, ${way.stops.length}` : 'Places to stop'} {...fold('stops', () => finds([]))}><Stops way={way} onStops={fixed ? undefined : stops} onFound={finds} /></Fold>{foot}</>}>
    <WayMap of={of} points={points} kept={keptFor(item.id)} /><MapHere id={item.id} title={item.title} line={way.line} /><WayFigures way={way} /><Line gap={2}>{home === 'here' && <Button kind="go" glyph="record" href={`/fitness/record?route=${encodeURIComponent(item.id)}`}>Ride it</Button>}<Button kind={home === 'older' ? 'go' : undefined} glyph="share" onClick={() => open('send')}>Send to a bike computer</Button>{home === 'older' && <Button glyph="day" onClick={() => open('plan')}>Plan a ride with it</Button>}</Line>
    <WayLand of={of} />{up > 0 && <Fold label={count(up, 'climb')} {...fold('climbs')}><WayClimbs of={of} /></Fold>}</Beside>;
}
/** The rides that go this way: what's to come, then the latest. */
function Used({ next, done }: ReturnType<typeof usedFor>) { const all = [...next, ...done], [shown, show] = useState(4); return <div><Label>Used for</Label><Stack gap={2}><Rows>{all.slice(0, shown).map((x) => <ItemRow key={x.id} of={x} />)}</Rows><More next={all.length > shown ? 'more' : null} onMore={() => show(shown + 20)} /></Stack></div>; }
