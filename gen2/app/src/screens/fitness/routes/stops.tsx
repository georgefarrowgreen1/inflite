// Places to stop along a route: those it has, and those the map knows of beside it, looked for only when they're asked for.
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { Button, Label, Line, Progress, Row, Rows, Sheet, Stack, Text } from '@inflite/ui';
import type { MapPoint } from '@inflite/ui/map/map.tsx';
import { stopSaid } from '@inflite/fit/route/notes.ts';
import type { RouteWay, Stop } from '@inflite/fit/route/route.ts';
import { failed, type CallFailed } from '../../../data.ts';
import { piece } from '../../../parts/map/engine.ts';
import { placesBy, type Found, type Kind } from '../../../parts/map/poi.ts';
import { More, NeedsConnection } from '../../../parts/state.tsx';
import { distance, height } from '../../../parts/words.ts';

const KINDS: [Kind, string][] = [['cafe', 'Cafés'], ['pub', 'Pubs'], ['shop', 'Shops'], ['water', 'Water'], ['toilet', 'Toilets'], ['bike', 'Bike shops'], ['station', 'Stations']], MOST = 40, PAGE = 12;
const kindSaid = (kind: Stop['kind']) => stopSaid({ kind }), same = (a: Stop, b: Stop) => a.kind === b.kind && Math.abs(a.lat - b.lat) < 1e-5 && Math.abs(a.lon - b.lon) < 1e-5;
/** "Café, 31 km in, 80 m from the route" */
const whereSaid = (s: Stop & { off?: number }) => [...(s.label ? [kindSaid(s.kind)] : []), `${distance(s.at)} in`, ...(s.off === undefined ? [] : [s.off < 15 ? 'on the route' : `${height(Math.round(s.off / 10) * 10)} from the route`])].join(', ');
/** What a map is given for them: each by its name, or by its kind when it has none. */
export const stopPoints = (stops: readonly Stop[]): MapPoint[] => stops.map((s) => ({ id: `stop ${s.kind} ${s.lat} ${s.lon}`, at: [s.lat, s.lon], kind: 'stop', label: s.label ? `${kindSaid(s.kind)}: ${s.label}` : kindSaid(s.kind), ...(s.kind === 'water' ? { glyph: 'drop' } : s.kind === 'bike' ? { glyph: 'bike' } : {}) }));

interface Look { key: string; found: Found[]; missed: boolean; lost: boolean }
/** (shut and opened again, or left and come back to, it needn't look again) */
let last: Look | null = null;
const keyOf = (w: RouteWay) => [w.distance, w.line.length, w.line[0], w.line[w.line.length >> 1], w.line.at(-1)].join();

/** `onStops`: the whole new list, and what was done in words. Without it they're only to be seen. `onThrough`: go through it, as one of the route's own places.
 *  `onFound`: those in the list now, for the map to show the same. */
export function Stops({ way, onStops, onThrough, onFound }: { way: RouteWay; onStops?: (stops: Stop[], said: string) => void; onThrough?: (stop: Stop) => void; onFound?: (found: Found[]) => void }) {
  const key = keyOf(way), had = way.stops ?? [], [look, set] = useState<Look | null>(() => last?.key === key ? last : null), [done, tell] = useState<number | null>(null), [error, fail] = useState<CallFailed | null>(null), [kinds, only] = useState<ReadonlySet<Kind>>(new Set()), [shown, show] = useState(PAGE), [open, pick] = useState<Stop & { off?: number } | null>(null), going = useRef<AbortController | null>(null), box = useRef<HTMLDivElement>(null), pressed = useRef(false), hear = useRef(onFound); hear.current = onFound;
  const now = look?.key === key ? look : null, all = now?.found ?? [], some = all.filter((f) => !kinds.size || kinds.has(f.kind)), list = some.slice(0, shown), here = KINDS.filter(([k]) => all.some((f) => f.kind === k));
  useEffect(() => { if (last?.key !== key) set(null); else set(last); tell(null); fail(null); only(new Set()); show(PAGE); return () => going.current?.abort(); }, [key]);
  const heard = list.map((f) => `${f.lat} ${f.lon}`).join(); useEffect(() => { hear.current?.(list); }, [heard]);
  // (each of the three takes the place of the one before, and so the cursor, unless they've gone on to something else)
  const is = done !== null ? 'looking' : now ? 'here' : 'not yet'; useLayoutEffect(() => {
    if (!pressed.current) return; pressed.current = is === 'looking'; const on = document.activeElement; if (on && on !== document.body && !box.current?.contains(on)) return; (is === 'here' ? box.current : box.current?.querySelector('button'))?.focus({ preventScroll: true });
  }, [is]);
  const find = async () => {
    pressed.current = true; const stop = going.current = new AbortController(); fail(null); tell(0);
    try { const got = await placesBy(way, { piece, signal: stop.signal, told: (n) => { if (!stop.signal.aborted) tell(n); } }); if (stop.signal.aborted) return; last = { key, ...got }; set(last); } catch (e) { if (stop.signal.aborted) return; fail(failed(e)); } tell(null);
  };
  const plain = ({ lat, lon, kind, label, at: m }: Stop): Stop => ({ lat, lon, kind, ...(label && { label }), at: m }), add = (s: Stop) => { onStops!([...had, plain(s)].sort((a, b) => a.at - b.at), `${named(s)} is a stop`); pick(null); }, out = (s: Stop) => { onStops!(had.filter((x) => !same(x, s)), `${named(s)} isn’t a stop now`); pick(null); }, on = (s: Stop) => had.some((x) => same(x, s)), named = (s: Stop) => s.label ? `“${s.label}”` : kindSaid(s.kind);
  return <Stack>
    {had.length > 0 && <div><Label>On this route</Label><Rows>{had.map((s) => <Row key={`${s.kind}${s.lat}${s.lon}`} title={stopSaid(s)} detail={whereSaid(s)} end={onStops && <Button label={`Take it out: ${stopSaid(s)}`} onClick={() => out(s)}>Take it out</Button>} />)}</Rows></div>}
    <div ref={box} tabIndex={-1} role="group" aria-label="Places to stop"><Stack>
    {is === 'not yet' && <><Text>Cafés, pubs, shops, water, toilets, bike shops and stations within 300 m of it.</Text>{error && <Text tone="bad" live>{error.message}</Text>}<Line><Button glyph="search" onClick={() => { void find(); }}>{error ? 'Try again' : 'Find places to stop'}</Button></Line><NeedsConnection>Finding them needs a connection, unless the map of this route is on this device.</NeedsConnection></>}
    {done !== null && <><Progress label="Looking along the route" value={done} /><Line><Button onClick={() => { going.current?.abort(); tell(null); }}>Stop</Button></Line></>}
    {is === 'here' && now && <Stack gap={3}>{!all.length ? <Text>Nothing on the map within 300 m.</Text> : <>
      {here.length > 1 && <div><Label>Show</Label><Line gap={2}>{here.map(([k, name]) => <Button key={k} pressed={kinds.has(k)} onClick={() => { const next = new Set(kinds); if (!next.delete(k)) next.add(k); only(next); show(PAGE); }}>{name}</Button>)}</Line></div>}
      <Rows>{list.map((f) => <Row key={`${f.kind}${f.lat}${f.lon}`} title={stopSaid(f)} detail={whereSaid(f)} onOpen={onStops || onThrough ? () => pick(f) : undefined} end={on(f) ? <Text as="span" size={2} tone="mut">A stop</Text> : undefined} />)}</Rows><More next={some.length > shown ? 'more' : null} onMore={() => show(shown + PAGE)} /></>}
      {now.lost ? <>{error ? <Text tone="bad" live>{error.message}</Text> : <Text size={2} tone="mut">Some may be missed, as not all of the map came.</Text>}<Line><Button onClick={() => { void find(); }}>Look again</Button></Line></> : now.missed && <Text size={2} tone="mut">Some may be missed on a ride this long.</Text>}<Text size={2} tone="mut">{all.length ? 'From OpenStreetMap. Opening times aren’t known, so check before you count on one.' : 'From OpenStreetMap, which may not have them all.'}</Text></Stack>}
    </Stack></div>
    {open && <Sheet title={stopSaid(open)} onClose={() => pick(null)} footer={onStops && (on(open) ? <Button onClick={() => out(open)}>Take it out</Button> : <Button kind="go" disabled={had.length >= MOST} onClick={() => add(open)}>Add it as a stop</Button>)}><Stack>
      <Text strong>{whereSaid(open)}</Text>{onStops && !on(open) && <Text>{had.length >= MOST ? `This route has ${MOST} stops, which is all there’s room for. Take one out first.` : 'It goes on the map and in the route’s file, and it’s counted down to as you ride.'}</Text>}
      {onThrough && <><Text>Or the route can go to its door. It’s planned again, so the rest of it may change.</Text><Line><Button onClick={() => { const s = plain(open); pick(null); onThrough(s); }}>Go through it</Button></Line></>}<Text size={2} tone="mut">Opening times aren’t known, so check before you count on it.</Text></Stack></Sheet>}</Stack>;
}
