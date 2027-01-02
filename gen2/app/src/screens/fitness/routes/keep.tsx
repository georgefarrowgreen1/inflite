// The map of a route, kept on this device: asking for it, how it's going, and what's here already. What it does is in parts/map/kept.ts.
import { useEffect, useMemo } from 'preact/hooks';
import { Button, Label, Line as Beside, Progress, Row, Rows, Sheet, Stack, Text, Waiting, say } from '@inflite/ui';
import type { Line } from '@inflite/fit/route/line.ts';
import { online } from '../../../data.ts';
import { canKeepMaps, keepMap, maps } from '../../../parts/map/here.ts';
import { DRAWS, lacks, planOf, type GoingMap, type KeptMap } from '../../../parts/map/kept.ts';
import { useNow } from '../../../parts/now.ts';
import { NeedsConnection } from '../../../parts/state.tsx';
import { count, dateName, dayAt, listOf, sizeName } from '../../../parts/words.ts';
import { SheetIs } from '../../../parts/sheet-is.tsx';

interface Of { id: string; title: string; line: Line }
/** Whole megabytes: nobody knows it closer until it's here. */
const about = (bytes: number) => `About ${sizeName(Math.max(1, Math.round(bytes / 1e6)) * 1e6)}`;
/** `had`: there's one here already, that was being fetched afresh. */
const wrong = (e: NonNullable<GoingMap['error']>, had = false) => e === 'full' ? 'There isn’t room on this device for this map. Take another off, or make some room, then try again.' : e === 'large' ? 'This route’s too long to keep a map of on this device.' : e === 'down' || online.value ? `The map isn’t answering, so ${had ? 'the one here is still the last one' : 'it isn’t all here yet'}. Try again in a few minutes.` : `The connection went, so ${had ? 'the map here is still the last one' : 'the map isn’t all here yet'}. It carries on once you’re connected.`;
const stop = (id: string) => { maps.stop(id); say('Stopped. None of it was kept'); };
export const takeOff = (id: string, title: string) => { void maps.takeOff(id).then(() => say(`The map of “${title}” is off this device`)); };

function Going({ id, going, about: of }: { id: string; going: GoingMap; about: number }) {
  const again = !!maps.rows.value?.get(id)?.whole; return <Stack gap={2}><Progress label="Keeping the map" value={going.done} said={going.size ? `${sizeName(going.size)} so far` : about(of)} /><Beside><Button label="Stop keeping the map" onClick={() => { if (again) maps.stop(id); else stop(id); }}>Stop</Button></Beside></Stack>;
}
/** "Keep the map on this device": how much it is before it's asked for, then how it's going. Closed, it goes on. */
export function KeepMap({ id, title, line, onClose }: Of & { onClose: () => void }) {
  const { zone, today } = useNow(), plan = useMemo(() => planOf(line), [line]), rows = maps.rows.value, row = rows?.get(id), going = maps.going.value.get(id), old = maps.old(id), size = plan ? plan.about + (rows?.size ? 0 : DRAWS) : 0, off = plan && rows ? maps.toMakeRoom(id, Math.max(0, size - (row?.size ?? 0))) : [], part = !!plan && !!row?.whole && lacks(row, plan), busy = !!going && !going.error;
  // (what went wrong is said here, and once it's been read it needn't be said again)
  const shut = () => { if (going?.error && going.error !== 'offline') maps.clear(id); onClose(); }, sheet = (body: preact.ComponentChildren, footer?: preact.ComponentChildren) => <Sheet title="Keep the map on this device" onClose={shut} footer={footer}><SheetIs a="d" />{body}</Sheet>, keep = (words: string) => <Button kind="go" disabled={!online.value} onClick={() => keepMap(id, title, line)}>{words}</Button>;
  if (!canKeepMaps) return sheet(<Text>This browser won’t keep maps, so they need a connection.</Text>); if (!plan) return sheet(<Text>{wrong('large')}</Text>); if (!rows) return sheet(<Waiting lines={2} label="Looking at this device" />);
  if (busy) return sheet(<Stack><Going id={id} going={going} about={size} /><Text size={2} tone="mut">You can close this. It goes on while InFlite’s open.</Text></Stack>);
  if (row?.whole) return sheet(<Stack><Text live>{`It’s on this device, ${sizeName(row.size)}, from ${dateName(dayAt(zone, row.day), today)}. ${old ? 'Roads may have changed since.' : part ? SOME : 'It opens with no connection.'}`}</Text>{row.to < 14 && <Closest />}{going?.error && <Text tone="bad" live>{wrong(going.error, true)}</Text>}{(old || part) && <NeedsConnection>Fetching it needs a connection.</NeedsConnection>}<Beside><Button onClick={() => takeOff(id, title)}>Take it off</Button></Beside></Stack>, old ? keep('Fetch it again') : part ? keep('Fetch the rest') : undefined);
  return sheet(<Stack><Text strong>{about(size)}</Text><Text>It’s the land along the route, and it opens with no connection.</Text>{plan.to < 14 && <Closest />}{off.length > 0 && <Text>{`${listOf(off.map((r) => `“${r.title}”`))} ${off.length > 1 ? 'come' : 'comes'} off this device to make room.`}</Text>}{going?.error ? <Text tone="bad" live>{wrong(going.error)}</Text> : row && <Text live>Some of it’s here already.</Text>}<NeedsConnection>Fetching it needs a connection.</NeedsConnection></Stack>, going?.error === 'large' ? undefined : keep(row ? 'Carry on' : 'Keep the map'));
}
/** The route was changed after its map was kept, or this device let some of it go. */
const SOME = 'Some of the land along this route isn’t on this device.';
const Closest = () => <Text size={2} tone="mut">It’s a long route, so its smallest roads aren’t as clear up close.</Text>;

/** One line for under a route's map: how keeping it is going, that it's here, or that it's gone. Nothing for one that was never asked for. */
export function MapHere({ id, title, line }: Of) {
  const { zone, today } = useNow(), plan = useMemo(() => planOf(line), [line]), row = maps.rows.value?.get(id), going = maps.going.value.get(id), old = maps.old(id); if (!canKeepMaps || !plan) return null;
  const said = (words: string, ...acts: preact.ComponentChildren[]) => <Stack gap={2}><Text size={2} tone="mut" live>{words}</Text><Beside gap={2}>{acts}</Beside></Stack>, off = <Button key="off" label="Take it off this device" onClick={() => takeOff(id, title)}>Take it off</Button>, keep = (words: string) => <Button key="keep" disabled={!online.value} onClick={() => keepMap(id, title, line)}>{words}</Button>;
  if (going && !going.error) return <Going id={id} going={going} about={plan.about} />;
  if (row?.whole) return going?.error ? said(wrong(going.error, true), keep('Try again'), off) : old ? said(`The map on this device is from ${dateName(dayAt(zone, row.day), today)}. Roads may have changed since.`, keep('Fetch it again'), off) : lacks(row, plan) ? said(SOME, keep('Fetch the rest'), off) : <Beside spread><Text as="span" size={2} tone="mut">{`On this device, ${sizeName(row.size)}`}</Text>{off}</Beside>;
  if (going?.error === 'full' || going?.error === 'large') return said(wrong(going.error), <Button key="ok" onClick={() => maps.clear(id)}>Leave it</Button>); if (row || going) return said(going?.error ? wrong(going.error) : 'The map isn’t all here yet.', keep('Carry on'), off);
  return maps.gone.value.has(id) ? said('The map isn’t on this device any more.', keep('Keep it again'), <Button key="ok" onClick={() => { void maps.takeOff(id); }}>Leave it off</Button>) : null;
}

/** How much of one is here. */
export const mapSaid = (r: KeptMap, zone: string, today: string): string => { const g = maps.going.value.get(r.id); return g && !g.error ? `${Math.round(g.done * 100)}% here` : r.whole ? `${sizeName(r.size)}, from ${dateName(dayAt(zone, r.day), today)}` : 'Not all of it’s here'; };
/** Every map that's here, the last looked at first. (The iPhone app's own page for Storage has them too) */
export const mapsHere = (): KeptMap[] => [...maps.rows.value?.values() ?? []].sort((a, b) => b.used - a.used);
export const MAPS_SAID = 'These open with no connection. The one you’ve gone longest without looking at makes room for a new one.';
/** Every map that's here, for Storage in Settings. Nothing when there are none. */
export function KeptMaps() {
  const { zone, today } = useNow(), all = mapsHere(); useEffect(() => { void maps.look().catch(() => {}); }, []); if (!all.length) return null;
  return <div><Label>Maps on this device</Label><Stack gap={3}><Text live>{`${count(all.length, 'map')}, ${sizeName(maps.size.value)}`}</Text><Rows>{all.map((r) => <Row key={r.id} title={r.title} detail={mapSaid(r, zone, today)} href={`/fitness/routes/${encodeURIComponent(r.id)}`} end={<Button label={`Take off the map of “${r.title}”`} onClick={() => takeOff(r.id, r.title)}>Take off</Button>} />)}</Rows><Text size={2} tone="mut">{MAPS_SAID}</Text></Stack></div>;
}
