// Bringing in a route from a file: from the list, dropped on it, or found among files on their way to the Library. It's read here, on this
// device, and seen on a map before it's kept. A ride that's been done is known for one, and offered to Fitness first.
import type { ComponentType } from 'preact';
import { useEffect, useMemo, useState } from 'preact/hooks';
import { Button, Field, FileButton, Line, Progress, RouteLine, Row, Rows, Sheet, Stack, Text, Tile } from '@inflite/ui';
import type { Read } from '@inflite/fit/route/gpx.ts';
import { did, failed, items, load } from '../../../data.ts'; import { bytesOf, type FileItem } from '../../../parts/kept-files.ts'; import { FilePick } from '../../../parts/pick.tsx'; import { go } from '../../../router.ts';
import { useFitnessHome } from '../reads.ts'; import { markOf, routeSaid, wrongSaid } from '../route.ts';
import { isRoute, newFrom, sameAs, wayFrom, type RouteItem } from './keeping.ts'; import { WayFigures, WayMap, useAlong } from './shown.tsx';

export const TYPES = ['.gpx', '.fit', '.tcx'], MOST = 5 * 1024 * 1024;
/** Whether it's called what a route's file is called. */
export const mayBeRoute = (f: { name: string; size: number }) => f.size <= MOST && TYPES.some((t) => f.name.toLowerCase().endsWith(t));
export interface FoundRoute { file: File; read: Read }
/** What's in them: every route, and why any that has none hasn't. */
export async function lookIn(files: File[]): Promise<{ all: FoundRoute[]; wrong: { name: string; say: string }[] }> {
  const { routesIn } = await load(() => import('@inflite/fit/route/files.ts')), all: FoundRoute[] = [], wrong: { name: string; say: string }[] = [];
  for (const file of files) try { if (file.size > MOST) { wrong.push({ name: file.name, say: 'This is over 5 MB, which is the most for a route.' }); continue; } all.push(...routesIn(file.name, new Uint8Array(await file.arrayBuffer())).map((read) => ({ file, read }))); } catch (e) { wrong.push({ name: file.name, say: wrongSaid(e) }); }
  return { all, wrong };
}
type Looked = Awaited<ReturnType<typeof lookIn>>;
/** `files`: ones already chosen. With none, it asks for one. `onKept`: what's done once it's kept, in place of opening it. */
export function BringRoute({ files = [], onClose, onKept }: { files?: File[]; onClose: () => void; onKept?: (id: string) => void }) {
  const [given, give] = useState(files), [got, set] = useState<Looked | null>(null), [error, fail] = useState(''), [picked, pick] = useState<number | null>(null), [kept, keeps] = useState<ReadonlyMap<number, string>>(new Map()), [library, look] = useState(false), many = !!got && got.all.length + got.wrong.length > 1;
  useEffect(() => { set(null); fail(''); pick(null); keeps(new Map()); if (!given.length) return; let on = true; lookIn(given).then((r) => { if (!on) return; set(r); if (r.all.length === 1 && !r.wrong.length) pick(0); }, (e: unknown) => { if (on) fail(failed(e).message); }); return () => { on = false; }; }, [given]);
  const open = (id: string) => { if (onKept) { onKept(id); return; } onClose(); go(`/fitness/routes/${encodeURIComponent(id)}`); }, shut = () => { const first = [...kept.values()][0]; if (first && onKept) onKept(first); else onClose(); };
  const one = picked === null ? undefined : got?.all[picked];
  if (library) return <FilePick own={false} kinds={TYPES} most={MOST} reads onClose={() => look(false)} onPick={(f) => { look(false); void bytesOf(f as FileItem).then((file) => give([file]), (e: unknown) => fail(failed(e).message)); }} />;
  if (one) return <Preview key={picked} of={one} back={many ? () => pick(null) : undefined} onClose={shut} onKept={(id) => { if (many) { keeps(new Map(kept).set(picked!, id)); pick(null); } else open(id); }} />;
  const wrong = got?.wrong.map((w, i) => <Text key={i} tone="bad" live>{given.length > 1 || got.all.length ? `${w.name}: ${w.say}` : w.say}</Text>);
  return <Sheet title={(got?.all.length ?? 0) > 1 ? 'Which one?' : 'Bring in a file'} onClose={shut} footer={kept.size > 0 ? <Button kind="go" onClick={shut}>Done</Button> : undefined}><Stack>
    {given.length > 0 && !got && !error ? <Progress label={given.length > 1 ? 'Reading your files' : `Reading ${given[0]!.name}`} /> : got?.all.length ? <><Text>{got.all.length > 1 ? `${got.all.length} routes were found. Look at one, then keep it. You can keep as many as you like.` : 'One route was found. Look at it, then keep it.'}</Text><Rows>{got.all.map(({ read }, i) => <Found key={i} read={read} kept={kept.has(i)} onOpen={() => pick(i)} />)}</Rows>{wrong}</>
      : <>{wrong}{error && <Text tone="bad" live>{error}</Text>}{!given.length && <Text>A route from another app or a bike computer, as a GPX, FIT or TCX file. You’ll see where it goes before it’s kept.</Text>}<FileButton wide multiple accept={`${TYPES.join(',')},application/gpx+xml`} onPick={give}>{given.length ? 'Choose another file' : 'Choose a file'}</FileButton><Button wide glyph="library" onClick={() => look(true)}>From your Library</Button></>}</Stack></Sheet>;
}
function Found({ read, kept, onOpen }: { read: Read; kept: boolean; onOpen: () => void }) { const box = useMemo(() => markOf(read.line), [read]); return <Row lead={box ? <RouteLine size="mark" {...box} /> : <Tile glyph="route" />} title={read.title} detail={routeSaid(read)} end={kept ? 'Kept' : undefined} onOpen={onOpen} />; }

/** One of them, seen before it's kept. */
function Preview({ of: { file, read }, back, onKept, onClose }: { of: FoundRoute; back?: () => void; onKept: (id: string) => void; onClose: () => void }) {
  const way = useMemo(() => wayFrom(read), [read]), shown = useAlong(way), [name, call] = useState(read.title), [error, fail] = useState(''), [route, asRoute] = useState(!read.ridden), [had, have] = useState<RouteItem | null>(null), [adding, add] = useState(false);
  // (someone whose training is still in the older InFlite has nowhere here to put a ride)
  const here = useFitnessHome().is === 'here', [Add, can] = useState<ComponentType<{ files?: File[]; onClose: () => void }> | null>(null); useEffect(() => { if (!read.ridden || !here) return; let on = true; load.quietly(() => import('../add.tsx')).then((m) => { if (on) can(() => m.AddFiles); }, () => {}); return () => { on = false; }; }, [here]);
  useEffect(() => { let on = true; const { line } = newFrom(read, '').data; void items.all(isRoute).then((all) => { if (on) have(sameAs(all as RouteItem[], line) ?? null); }, () => {}); return () => { on = false; }; }, [read]);
  const keep = () => { try { const n = newFrom(read, name), c = items.make(n); did(`“${n.title}” is kept in your routes`, c); onKept(c.id); } catch (e) { fail(failed(e).message); } };
  if (adding && Add) return <Add files={[file]} onClose={onClose} />;
  return <Sheet title={route ? 'Keep this route?' : read.title} onClose={onClose} footer={route ? <><Button onClick={back ?? onClose}>{back ? 'Back to the others' : 'Leave it'}</Button><Button kind="go" onClick={keep}>Keep it</Button></> : <><Button onClick={() => asRoute(true)}>Keep where it went as a route</Button>{Add && <Button kind="go" onClick={() => add(true)}>Add the ride</Button>}</>}><Stack>
    {read.ridden && <Text>{route ? 'Only where it went is kept, not when, or how fast.' : 'This is a ride you’ve done.'}</Text>}{had && <Line gap={2}><Text>{`You have this one already, as “${had.title}”.`}</Text><Button kind="plain" onClick={() => { onClose(); go(`/fitness/routes/${encodeURIComponent(had.id)}`); }}>Open it</Button></Line>}
    <WayMap of={shown} fixed /><WayFigures way={way} />{route && <Field label="Call it" value={name} onInput={call} maxLength={200} onEnter={keep} />}{error && <Text tone="bad" live>{error}</Text>}</Stack></Sheet>;
}
