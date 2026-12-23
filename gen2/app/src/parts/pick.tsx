// Choosing people, a place or a file, inside whatever sheet or screen needs one.
import { useEffect, useRef, useState } from 'preact/hooks';
import { Button, Field, FileButton, Hidden, Label, Line, Person, Progress, Row, Rows, Sheet, Stack, Text, WholeTick } from '@inflite/ui';
import type { Brief, Item } from '@inflite/contract';
import { failed, online, upload, useRoute, type CallFailed } from '../data.ts';
import { useInHand } from './in-hand.ts';
import { kindOf } from './kinds.ts';
import { count } from './words.ts';

/** What someone typed, once they've paused: so that a search isn't asked for at every letter. */
export function useSettled<T>(value: T, ms = 250): T { const [v, set] = useState(value); useEffect(() => { const t = setTimeout(() => set(() => value), ms); return () => clearTimeout(t); }, [value, ms]); return v; }

/** Who's in something: those chosen, and a search of everyone this person knows. Values are the ids of people. */
export function PeoplePick({ label = 'Who’s in it', value, onChange }: { label?: string; value: string[]; onChange: (ids: string[]) => void }) {
  const [q, set] = useState(''), { data, error } = useRoute('people.list', {}, { fresh: 60e3 }), everyone = data?.people ?? [], nameOf = (id: string) => everyone.find((p) => p.id === id)?.name ?? (data ? 'Someone removed' : 'Someone');
  const s = q.trim().toLowerCase(), left = everyone.filter((p) => !value.includes(p.id) && (!s || p.name.toLowerCase().includes(s))), found = left.filter((p) => s || p.kind === 'person').slice(0, 5);
  return <Stack gap={2}><Field label={label} type="search" value={q} onInput={set} placeholder="Find someone" hint={error && !data ? error.message : undefined} onEnter={() => { if (s && found[0]) { onChange([...value, found[0].id]); set(''); } }} />
    {value.length > 0 && <Line gap={2}>{value.map((id) => <Button key={id} glyph="close" label={`Take out ${nameOf(id)}`} onClick={() => onChange(value.filter((x) => x !== id))}>{nameOf(id)}</Button>)}</Line>}
    {found.length > 0 && <Rows>{found.map((p) => <Person key={p.id} id={p.id} name={p.name} group={p.kind === 'business'} detail={p.detail} onOpen={() => { onChange([...value, p.id]); set(''); }} />)}</Rows>}
    <Hidden live>{value.length ? `${count(value.length, 'person', 'people')} chosen` : ''}</Hidden>{s && data && !found.length && <Text size={2} tone="mut">No one you know has that name. Add them in People first.</Text>}</Stack>;
}

export interface Found { label: string; detail?: string; lat: number; lon: number }
/** Finds a place by name, anywhere. `chosen` is what's been picked already. Needs a connection, and says so. */
export function PlacePick({ label = 'Find it', chosen, onPick, error }: { label?: string; chosen?: string; onPick: (p: Found) => void; error?: string }) {
  const [q, set] = useState(''), asked = useSettled(q.trim()), { data, error: bad, waiting } = useRoute('weather.find', asked.length > 1 && online.value ? { query: { q: asked } } : null, { keep: false, fresh: 600e3, hold: true }), all = asked.length > 1 && q ? data?.places ?? [] : [];
  return <Stack gap={2}><Field label={label} type="search" value={q} onInput={set} placeholder="A town, a street or a postcode" error={error} hint={!online.value ? 'Finding a place needs a connection.' : bad ? bad.message : chosen ? `Chosen: ${chosen}` : undefined} />
    {all.length > 0 && <Rows>{all.slice(0, 6).map((p) => <Row key={`${p.lat},${p.lon}`} title={p.label} detail={p.detail} onOpen={() => { onPick(p); set(''); }} />)}</Rows>}<Hidden live>{all.length ? `${count(all.length, 'place')} found` : ''}</Hidden>
    {asked.length > 1 && q && data && !waiting && !all.length && <Text size={2} tone="mut">Nothing’s called that. Try the town it’s in.</Text>}</Stack>;
}

/* ---- files ---- */
export interface Putting { id: number; name: string; done: number; /** waiting for a connection */ paused?: boolean; error?: CallFailed; again?: () => void; stop: () => void }
/** Puts files in the Library, two at a time, showing how far each has got. `onDone` hears of each as it lands. Leaving the screen doesn't stop them. */
export function useUploads(to: { space?: string; folder?: string } = {}, onDone: (item: Item) => void = () => {}): { all: Putting[]; put: (files: File[]) => void } {
  const [all, set] = useState<Putting[]>([]), n = useRef(0), queue = useRef<(() => Promise<void>)[]>([]), going = useRef(0), heard = useRef(onDone); heard.current = onDone;
  const next = () => { while (going.current < 2 && queue.current.length) { going.current++; void queue.current.shift()!().finally(() => { going.current--; next(); }); } };
  const patch = (id: number, p: Partial<Putting>) => set((x) => x.map((u) => u.id === id ? { ...u, ...p } : u)), drop = (id: number) => set((x) => x.filter((u) => u.id !== id));
  const put = (files: File[]) => {
    for (const f of files) {
      const id = ++n.current; let stop = new AbortController();
      const go = async () => { if (stop.signal.aborted) return; try { const item = await upload(f, to, (done, paused) => patch(id, { done, paused }), stop.signal); drop(id); heard.current(item); } catch (e) { if (!stop.signal.aborted) patch(id, { error: failed(e), again: () => { stop = new AbortController(); patch(id, { error: undefined, done: 0 }); queue.current.push(go); next(); } }); } };
      set((x) => [...x, { id, name: f.name, done: 0, stop: () => { stop.abort(); drop(id); } }]); queue.current.push(go);
    } next();
  };
  useInHand(all.some((u) => !u.error)); return { all, put };
}
/** The files on their way up, each with a way to stop it, or to try again. */
export const Uploads = ({ all }: { all: Putting[] }) => !all.length ? null : <Rows>{all.map((u) => <Row key={u.id} title={u.name} detail={u.error ? u.error.message : <Progress label={u.paused ? `Waiting for your connection${u.done ? `, ${Math.round(u.done * 100)}% up` : ''}` : u.done >= 1 ? 'Nearly there' : !u.done ? 'Waiting its turn' : `${Math.round(u.done * 100)}% up`} value={u.done} />} wrap end={<>{u.again && u.error && <Button onClick={u.again}>Try again</Button>}<Button label={`Stop adding ${u.name}`} onClick={u.stop}>{u.error ? 'Leave it' : 'Stop'}</Button></>} />)}</Rows>;
/** Chooses a file: from this device, which puts it in the Library on the way, or one that's there already. */
export function FilePick({ title = 'Choose a file', space, accept, onPick, onClose }: { title?: string; space?: string; accept?: string; onPick: (file: Brief | Item) => void; onClose: () => void }) {
  const [q, set] = useState(''), asked = useSettled(q.trim()), files = useRoute('library.get', { query: { kind: 'file' } }), search = useRoute('search', asked ? { query: { q: asked, type: 'document' } } : null, { keep: false, hold: true }), up = useUploads({ space }, onPick);
  const all = ((asked ? search.data?.results : files.data?.items) ?? []).filter((x) => kindOf(x) === 'file');
  return <Sheet title={title} onClose={onClose}><FileButton onPick={(f) => up.put(f.slice(0, 1))} accept={accept} disabled={!online.value} wide>From this device</FileButton>{!online.value && <Text size={2} tone="mut">Adding a file needs a connection.</Text>}<Uploads all={up.all} />
    <Field label="Find it in your Library" type="search" value={q} onInput={set} />{all.length > 0 ? <div><Label>{asked ? 'Found' : 'Recent files'}</Label><Rows>{all.slice(0, 20).map((x) => <Row key={x.id} title={x.title} detail={x.detail} onOpen={() => onPick(x)} />)}</Rows></div> : (asked ? search.data : files.data) && <Text size={2} tone="mut">{asked ? 'No file has that in its name.' : 'There are no files in your Library yet.'}</Text>}</Sheet>;
}
/** Several things ticked in a list, each wherever its row's pressed, for packing, sharing or choosing. */
export const TickRow = ({ label, detail, on, onChange }: { label: string; detail?: string; on: boolean; onChange: (on: boolean) => void }) => <WholeTick label={label} detail={detail} on={on} onChange={onChange} />;
