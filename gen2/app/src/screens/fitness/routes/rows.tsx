// The routes someone has kept, all of them on this device, so that they're found, put in order and opened with no connection.
import type { ComponentChildren } from 'preact';
import { useEffect, useMemo, useState } from 'preact/hooks';
import { Button, Choice, Field, Line, RouteLine, Row, Rows, Stack, Text, Tile, Waiting } from '@inflite/ui';
import { items, me, stirred } from '../../../data.ts'; import { allowedIn } from '../../../parts/allowed.ts'; import { hrefOf } from '../../../parts/kinds.ts'; import { More, NoMatch } from '../../../parts/state.tsx'; import { useSpaces } from '../../../parts/where.tsx'; import { distance } from '../../../parts/words.ts';
import { markOf, routeSaid } from '../route.ts';
import { inOrder, isRoute, lineOf, type RouteItem, type Sort } from './keeping.ts';

/** Every one that's here, and again whenever something changes. `ready`: InFlite has been asked for any that weren't, or couldn't be. */
export function useKept(): { all: RouteItem[] | null; ready: boolean } {
  const n = stirred.value, [all, set] = useState<RouteItem[] | null>(null), [ready, is] = useState(false);
  useEffect(() => { let on = true; const t = setTimeout(() => { void items.all(isRoute).then((x) => { if (on) set(x as RouteItem[]); }, () => { if (on) set([]); }); }, all ? 150 : 0); return () => { on = false; clearTimeout(t); }; }, [n]);
  useEffect(() => { let on = true; void items.fetch().then(() => { if (on) setTimeout(() => { if (on) is(true); }, 200); }); return () => { on = false; }; }, []); return { all, ready };
}

const PAGE = 50, marks = new WeakMap<object, ReturnType<typeof markOf>>();
/** Its shape, drawn once. */
function Mark({ item }: { item: RouteItem }) { const line = lineOf(item); let box = marks.get(line); if (box === undefined) marks.set(line, box = markOf(line)); return box ? <RouteLine size="mark" {...box} /> : <Tile glyph="route" />; }
/** The list, with its search and its order. `onPick` chooses one, in place of opening it. `here`: those whose map is on this device. */
export function RouteRows({ of, ready, none, onPick, by = 'newest', onBy, here }: { of: RouteItem[] | null; ready: boolean; /** when there are none at all */ none: ComponentChildren; onPick?: (r: RouteItem) => void; by?: Sort; /** without it there's only the one order */ onBy?: (by: Sort) => void; here?: ReadonlySet<string> }) {
  const [q, set] = useState(''), [shown, show] = useState(PAGE), home = me.value?.home ?? null, [spot, setSpot] = useState<[number, number] | null>(null), from: [number, number] | null = spot ?? (home && [home.lat, home.lon]), { nameOf } = useSpaces(), list = useMemo(() => inOrder(of ?? [], q, by, from), [of, q, by, from?.[0], from?.[1]]);
  if (!of || !of.length && !ready) return <Waiting lines={4} label="Opening your routes" />; if (!of.length) return <>{none}</>;
  return <Stack gap={3}>{(of.length > 1 || !!q) && <><Field label="Find a route" hideLabel type="search" value={q} onInput={(v) => { set(v); show(PAGE); }} placeholder="Find a route" />{onBy && <Choice label="Which first" value={by} onChange={(v) => { onBy(v); show(PAGE); }} options={[{ value: 'newest', label: 'Newest' }, { value: 'nearest', label: 'Nearest' }, { value: 'length', label: 'Length' }]} />}</>}
    {by === 'nearest' && <From home={home?.label} spot={!!spot} onSpot={setSpot} />}
    {list.length ? <Rows>{list.slice(0, shown).map(({ item, far }) => { const own = routeSaid(item.data), detail = [own, here?.has(item.id) && (own ? 'on this device' : 'On this device')].filter(Boolean).join(', '), end = far !== undefined ? far < 200 ? 'Right there' : `${distance(far)} away` : item.space === 'me' ? undefined : nameOf(item.space); return <Row key={item.id} wrap lead={<Mark item={item} />} title={item.title || 'Route'} detail={detail || undefined} end={end} {...(onPick ? { onOpen: () => onPick(item) } : { href: hrefOf(item) })} />; })}</Rows> : <NoMatch words={q.trim()} />}
    <More next={list.length > shown ? 'more' : null} onMore={() => show(shown + PAGE)} /></Stack>;
}
/** Where near is. It's worked out here, and nobody's told. */
function From({ home, spot, onSpot }: { home?: string; spot: boolean; onSpot: (at: [number, number] | null) => void }) {
  const [busy, set] = useState(false), [error, fail] = useState(''), look = () => { fail(''); if (!('geolocation' in navigator)) return fail('This browser can’t say where you are.'); set(true); navigator.geolocation.getCurrentPosition(({ coords: c }) => { set(false); onSpot([c.latitude, c.longitude]); }, (e) => { set(false); fail(e.code === 1 ? `InFlite can’t see where you are. You can allow it in ${allowedIn()}.` : 'Your device couldn’t say where you are just now.'); }, { maximumAge: 6e5, timeout: 15e3 }); };
  return <Stack gap={2}><Line gap={2}><Text size={2} tone="mut">{spot ? 'From where you are.' : home ? `From home, ${home}.` : 'Say where home is in Settings, or use where you are.'}</Text>{spot ? home && <Button kind="plain" onClick={() => onSpot(null)}>From home</Button> : <Button kind="plain" glyph="locate" disabled={busy} onClick={look}>{busy ? 'Finding you' : 'From where I am'}</Button>}</Line>{error && <Text size={2} tone="bad" live>{error}</Text>}</Stack>;
}
