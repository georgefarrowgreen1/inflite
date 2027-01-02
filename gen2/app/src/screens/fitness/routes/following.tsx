// Following a route while recording: a part of the recorder's map page, not a page. The recorder owns where someone is; this owns what's shown about
// the route. What goes on without it is ./followed.ts, and its words are ./follow-say.ts.
import type { ComponentType } from 'preact';
import type { Signal } from '@preact/signals';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { bearing } from '@inflite/fit/route/line.ts'; import { begin } from '@inflite/fit/route/follow.ts'; import { wayOf, type RouteWay } from '@inflite/fit/route/route.ts';
import { Button, RouteLine, RoundButton, Row, Rows, Sheet, Stack, Switch, Text } from '@inflite/ui'; import { Follow, FollowNote } from '@inflite/ui/more/follow.tsx';
import type { MapPoint } from '@inflite/ui/map/map.tsx';
import { online, useRoute } from '../../../data.ts';
import { keptFor } from '../../../parts/map/here.ts'; import { MapView } from '../../../parts/map/map.tsx'; import { useNow } from '../../../parts/now.ts'; import { recorder } from '../../../parts/ride/here.ts'; import { Road } from '../../../parts/ride/road.tsx'; import { distance, timeAt } from '../../../parts/words.ts';
import { drawn } from '../route.ts';
import { foundBy } from './draft.ts'; import { figuresOf, minutesLeft, parted, saidOf } from './follow-say.ts'; import { back, chime, findBack, follow, followed, how, leaveBack, readHow, setHow, told, wakeSound } from './followed.ts'; import { stopPoints } from './stops.tsx';
import { SheetIs } from '../../../parts/sheet-is.tsx';

/** Where someone was: `at` in ms, `near` how close that is in metres, `speed` in metres a second. */
export interface Fix { at: number; lat: number; lon: number; near: number; speed?: number }
export const CARE = 'InFlite shows the way, but you’re in charge: look at the road, not the screen. Follow signs and the Highway Code.';
const SOUND = 'A sound when I leave the route', LONG = { fresh: 6 * 36e5 }, /** metres: the line behind them is drawn again this often, not at every breath */ EACH = 20, NONE = { ms: 0, metres: 0, up: 0 };
/** Read once for each version of it: a long one's thousands of points, this is drawn every second, and it's still the same one once a screen's come back. */
let read: { key: string; way: RouteWay | null } = { key: '', way: null };
export function useRouteWay(id: string | undefined): { way: RouteWay | null; gone: boolean; waiting: boolean } { const it = useRoute('items.get', id ? { params: { id } } : null, LONG), x = it.data?.item, key = x ? `${x.id} ${x.version} ${x.updated}` : ''; if (x && read.key !== key) read = { key, way: wayOf(x) }; const way = x ? read.way : null; return { way, gone: !!x && !way || it.error?.code === 'not_found', /* (what couldn't be had is asked for again now and then, and what's said about it stays as it is) */ waiting: it.waiting && !it.error }; }
const Sound = () => <Switch label={SOUND} on={!!how.value?.sound} onChange={(sound) => { setHow({ sound }); /* (they hear how loud it is, and the browser's been asked by a hand) */ if (sound) chime(); }} />;
/** A clock's five minutes are as near as anyone can say, but for the last half hour. */
export const finish = (now: number, minutes: number, zone: string) => { const near = minutes > 30 ? 5 : 1; return timeAt(zone, Math.round((now / 60e3 + minutes) / near) * near * 60e3); };

/** `route`: the route's own id. `fixes`: every one so far, the newest last. */
export const Following: ComponentType<{ route: string; fixes: Signal<Fix[]> }> | null = ({ route, fixes }) => {
  const v = recorder.now.value, { way, gone, waiting } = useRouteWay(route), h = how.value, begun = useRef(false); useEffect(() => { void readHow(); }, [h === null]); useLayoutEffect(() => { if (v && way) follow(v.id, route, way, fixes); }, [v?.id, route, way]);
  if (!v) return null; if (h && !way && !waiting) return <Follow map={<Road id={v.id} on={v.state === 'on'} />} says={{ main: gone ? 'That route’s gone.' : online.value ? 'The route didn’t come.' : 'The route isn’t on this device.', under: gone ? 'It was removed, or isn’t shared with you now. Your recording goes on.' : online.value ? 'Your recording goes on, and this is where you’ve been.' : 'It comes when there’s a connection. Your recording goes on.' }} />;
  if (!h || !way) return <Follow opening="Opening the route" />;
  return h.knows ? <On sport={v.sport} route={route} way={way} fixes={fixes} north={h.north} phone={v.where === 'phone'} quiet={v.quiet && v.state === 'on'} take={begun.current} /> : <FollowNote title={way.title} does={<Button wide onClick={() => { if (h.sound) wakeSound(); begun.current = true; setHow({ knows: true }); }}>Start</Button>}><p>{CARE}</p><Rows><Row wrap title={SOUND} end={<Sound />} /></Rows></FollowNote>;
};

function On({ sport, route, way, fixes, north, phone, quiet, take }: { sport: string; route: string; way: RouteWay; fixes: Signal<Fix[]>; north: boolean; phone: boolean; /** nothing's been heard from the satellites for a while */ quiet: boolean; /** a button they pressed made way for this */ take: boolean }) {
  const f = followed.value, mine = f?.way === way ? f : null, fresh = useMemo(() => begin(way), [way]), s = mine?.state ?? fresh, b = back.value, found = b?.is === 'way' ? b : null, { now, zone } = useNow(), pace = useRoute('fitness.get', {}, { fresh: 36e5 }).data?.pace;
  const [whole, all] = useState(false), [more, open] = useState(false), first = useRef<HTMLButtonElement>(null), pressed = useRef(take), z = fixes.value.at(-1), a = fixes.value.at(-4), off = s.on === 'off';
  // (a button that's gone once it's pressed leaves the keys to the first there is)
  useLayoutEffect(() => { if (pressed.current && b?.is !== 'busy') { pressed.current = false; if (document.activeElement === document.body) first.current?.focus({ preventScroll: true }); } }, [b?.is]);
  const here = s.on === 'done' ? way.distance : Math.floor(s.along / EACH) * EACH, { behind, ahead } = useMemo(() => parted(s, here), [way, here]), ends = useMemo((): MapPoint[] => [{ id: 'start', at: way.line[0]!, kind: 'start', label: 'Start' }, { id: 'end', at: way.line.at(-1)!, kind: 'end', label: 'Finish' }, ...stopPoints(way.stops ?? [])], [way]), d = useMemo(() => drawn(ahead.length > 1 ? ahead : way.line), [way, ahead]);
  const lines = [...(behind.length > 1 ? [{ id: 'behind', line: behind, tone: 'done' as const }] : []), ...(ahead.length > 1 ? [{ id: 'way', line: ahead, tone: 'way' as const }] : []), ...(found ? [{ id: 'back', line: found.way.line, tone: 'way' as const, dotted: true }] : [])];
  const course = z && a && (z.speed ?? 0) > 1 ? bearing([a.lat, a.lon], [z.lat, z.lon]) : s.mind.facing ?? undefined, said = saidOf(s, found && { metres: Math.max(0, found.joins - found.state.along), state: found.state }), by = s.on === 'done' || !z ? null : finish(now, minutesLeft(s, way, mine?.so ?? NONE, sport, pace), zone);
  // (what they've just asked for is answered first. The recorder says there's no signal too, at its top)
  const help = b?.is === 'busy' ? { under: b.waking ? 'The planner’s waking up. It takes a few seconds.' : 'Finding a way back.' } : b?.is === 'no' ? { under: b.said } : quiet && z && s.on !== 'done' ? { under: 'No signal, so this is from where you were last.' } : off && !found && !online.value ? { under: 'Finding a way back needs a connection.' } : {};
  return <><Follow told={told.value} says={{ ...said, ...help }} figures={s.on === 'done' || off && online.value ? [] : figuresOf(s, by)}
    map={<MapView label={`Where you are on ${way.title}`} size="fill" use="open" wanted lines={lines} points={ends} view={whole || !z ? { is: 'fit' } : { is: 'follow', turn: !north }} me={z && { at: [z.lat, z.lon], near: z.near, course }} kept={keptFor(route)} credit={found ? foundBy(found.credit) : undefined} instead={d && <RouteLine {...d} label={here > 0 && s.left ? `What’s left of ${way.title}, from where you are: ${distance(s.left)}` : `${way.title}, ${distance(way.distance)}`} />} />}
    act={!off || found || !online.value && b?.is !== 'busy' ? undefined : b?.is === 'busy' ? <Button wide onClick={() => { pressed.current = true; leaveBack(); }}>Stop looking</Button> : <Button wide glyph="route" onClick={() => { pressed.current = true; void findBack(); }}>{b?.is === 'no' ? 'Try again' : 'Find a way back'}</Button>}
    does={<><Button inputRef={first} onClick={() => { setHow({ north: !north }); all(false); }}>{north ? 'Way up' : 'North up'}</Button><Button onClick={() => all(!whole)}>{whole ? 'Follow me' : 'Whole route'}</Button><RoundButton glyph="more" label="More about following" popup="dialog" onClick={() => open(true)} /></>} />
    {more && <Sheet title={way.title} onClose={() => open(false)}><SheetIs a="c" /><Stack><Rows><Row wrap title={SOUND} detail={phone ? 'While InFlite’s open. For a locked phone, turn on Say it aloud before you start.' : 'While the screen’s on. A browser can’t make one once it’s off.'} end={<Sound />} /></Rows><Text size={2} tone="mut">{CARE}</Text></Stack></Sheet>}</>;
}
