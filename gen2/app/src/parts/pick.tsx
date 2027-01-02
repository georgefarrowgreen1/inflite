// Choosing people, a place or a file, inside whatever sheet or screen needs one.
import { useEffect, useRef, useState } from 'preact/hooks';
import { Button, Field, FileButton, Hidden, Label, Line, Person, Progress, Row, Rows, Sheet, Stack, Text, Waiting, WholeTick } from '@inflite/ui';
import type { Brief, Item } from '@inflite/contract';
import { failed, items, me, online, useRoute, type CallFailed } from '../data.ts';
import { upload } from './upload.ts';
import { faceOf } from './faces.ts';
import { spotIn } from './given.ts';
import { allowedIn } from './allowed.ts';
import { useInHand } from './in-hand.ts';
import { keptHere } from './kept-files.ts';
import { detailOf, kindOf } from './kinds.ts';
import { useNow } from './now.ts';
import { More } from './state.tsx';
import { LOCALE, count, listOf, sizeName } from './words.ts';

/** What someone typed, once they've paused: so that a search isn't asked for at every letter. */
export function useSettled<T>(value: T, ms = 250): T { const [v, set] = useState(value); useEffect(() => { const t = setTimeout(() => set(() => value), ms); return () => clearTimeout(t); }, [value, ms]); return v; }

/** Who's in something: those chosen, and a search of everyone this person knows. Values are the ids of people. */
export function PeoplePick({ label = 'Who’s in it', value, onChange }: { label?: string; value: string[]; onChange: (ids: string[]) => void }) {
  const [q, set] = useState(''), { data, error } = useRoute('people.list', {}, { fresh: 60e3 }), everyone = data?.people ?? [], nameOf = (id: string) => everyone.find((p) => p.id === id)?.name ?? (data ? 'Someone removed' : 'Someone');
  const s = q.trim().toLowerCase(), left = everyone.filter((p) => !value.includes(p.id) && (!s || p.name.toLowerCase().includes(s))), found = left.filter((p) => s || p.kind === 'person').slice(0, 5);
  return <Stack gap={2}><Field label={label} type="search" value={q} onInput={set} placeholder="Find someone" hint={error && !data ? error.message : undefined} onEnter={() => { if (s && found[0]) { onChange([...value, found[0].id]); set(''); } }} />
    {value.length > 0 && <Line gap={2}>{value.map((id) => <Button key={id} glyph="close" label={`Take out ${nameOf(id)}`} onClick={() => onChange(value.filter((x) => x !== id))}>{nameOf(id)}</Button>)}</Line>}
    {found.length > 0 && <Rows>{found.map((p) => <Person key={p.id} id={p.id} name={p.name} src={faceOf(p.account)} group={p.kind === 'business'} detail={p.detail} onOpen={() => { onChange([...value, p.id]); set(''); }} />)}</Rows>}
    <Hidden live>{value.length ? `${count(value.length, 'person', 'people')} chosen` : ''}</Hidden>{s && data && !found.length && <Text size={2} tone="mut">No one you know has that name. Add them in People first.</Text>}</Stack>;
}

/** `here`: where they are now, and `close` how sure that is, in metres. */
export interface Found { label: string; detail?: string; lat: number; lon: number; here?: true; close?: number }
const refused = () => `InFlite can’t see where you are. You can allow it in ${allowedIn()}, or find the place by name.`;
/** Asks this device where it is. Only when it's pressed, and only for this. Why it can't be said is in words. */
export const whereIAm = (): Promise<Found> => new Promise((ok, no) => { if (!('geolocation' in navigator)) return no(new Error('This browser can’t say where you are. Find the place by name.')); navigator.geolocation.getCurrentPosition(({ coords: c }) => ok({ label: 'Where you are', lat: c.latitude, lon: c.longitude, here: true, close: Math.round(c.accuracy) }), (e) => no(new Error(e.code === 1 ? refused() : e.code === 3 ? 'Finding where you are took too long. Try again, or find the place by name.' : 'Where you are couldn’t be found just now. Try again, or find the place by name.')), { enableHighAccuracy: true, maximumAge: 60e3, timeout: 15e3 }); });
const spotKey = (p: { lat: number; lon: number }) => `${p.lat.toFixed(5)},${p.lon.toFixed(5)}`;
/** Those they've kept, home first: from this device, so that they're there with no connection. `wanted`: nothing's asked for until it is. */
export function useKnown(wanted = true): Found[] { const who = me.value, home = who?.home, own = useRoute('items.list', who && wanted ? { query: { type: 'place', limit: 100 } } : null, { fresh: 60e3 }); return !wanted ? [] : [...(home ? [{ label: home.label, lat: home.lat, lon: home.lon }] : []), ...(own.data?.items ?? []).flatMap((i): Found[] => i.type === 'place' && i.data.saved ? [{ label: i.title, lat: i.data.lat, lon: i.data.lon }] : []).filter((p) => !(home && spotKey(p) === spotKey(home))).sort((a, b) => a.label.localeCompare(b.label, LOCALE))]; }
/** Finds a place by name, anywhere. `chosen` is what's been picked already. Needs a connection, and says so. `more`: where they are, home, those they've saved, and one
 *  given by its numbers or a map's link will all do as well, none of which need one. */
export function PlacePick({ label = 'Find it', chosen, onPick, error, more }: { label?: string; chosen?: string; onPick: (p: Found) => void; error?: string; more?: boolean }) {
  const [q, set] = useState(''), [looking, look] = useState(false), [lost, lose] = useState(''), given = more ? spotIn(q) : null, asked = useSettled(given ? '' : q.trim()), { data, error: bad, waiting, stale } = useRoute('weather.find', asked.length > 1 && online.value ? { query: { q: asked } } : null, { keep: false, fresh: 600e3, hold: true }), known = useKnown(!!more), home = more ? me.value?.home : null, words = given ? '' : q.trim().toLowerCase(),
    // (their own by that name first, at once and with no connection)
    own = words ? known.filter((p, i) => p.label.toLowerCase().includes(words) || !!home && !i && 'home'.startsWith(words)).slice(0, 4).map((p) => ({ ...p, detail: home && spotKey(p) === spotKey(home) ? 'Home' : 'One of your places' })) : [], all = [...own, ...(asked.length > 1 && q && !given ? data?.places ?? [] : []).filter((p) => !own.some((o) => spotKey(o) === spotKey(p)))];
  const pick = (p: Found) => { onPick(p); set(''); lose(''); }, spot = given && given !== 'nowhere' ? { ...given, label: given.label ?? '' } : null, there = useRef(true); useEffect(() => { there.current = true; return () => { there.current = false; }; }, []);
  const here = () => { look(true); lose(''); whereIAm().then((p) => { if (there.current) pick(p); }, (e: Error) => { if (there.current) lose(e.message); }).finally(() => { if (there.current) look(false); }); };
  return <Stack gap={2}><Field label={label} type="search" value={q} onInput={(v) => { set(v); lose(''); }} placeholder={more ? 'A town, a postcode or a map link' : 'A town, a street or a postcode'} onEnter={more ? () => { const p = spot ?? own[0] ?? (asked === q.trim() && !stale ? all[0] : undefined); if (p) pick(p); } : undefined} error={given === 'nowhere' ? 'That link doesn’t say where it is. Open it, and copy the longer one.' : lost || error} hint={!online.value ? 'Finding a place needs a connection.' : bad ? bad.message : chosen ? `Chosen: ${chosen}` : undefined} />
    {more && !q && <Line gap={2}><Button glyph="locate" disabled={looking} onClick={here}>{looking ? 'Finding where you are' : 'Where I am'}</Button>{known.slice(0, 7).map((p, i) => <Button key={`${p.lat},${p.lon}`} glyph={home && !i ? 'home' : 'pin'} label={home && !i ? `Home, ${p.label}` : undefined} onClick={() => pick(p)}>{home && !i ? 'Home' : p.label}</Button>)}</Line>}
    {spot && <Rows><Row title={spot.label || `${spot.lat}, ${spot.lon}`} detail={spot.label ? 'From that link' : 'This spot on the map'} onOpen={() => pick(spot)} /></Rows>}
    {all.length > 0 && <Rows>{all.slice(0, 6).map((p) => <Row key={`${p.lat},${p.lon}`} title={p.label} detail={p.detail} onOpen={() => pick(p)} />)}</Rows>}<Hidden live>{all.length ? `${count(all.length, 'place')} found` : spot ? '1 place found' : ''}</Hidden>
    {asked.length > 1 && q && data && !waiting && !all.length && !given && <Text size={2} tone="mut">Nothing’s called that. Try the town it’s in.</Text>}</Stack>;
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
/** How much was used when there first wasn't room for one: trying it again is no use until that's less. */
const full = new WeakMap<CallFailed, number>();
function Refused({ of: u, error }: { of: Putting; error: CallFailed }) {
  const short = error.field === 'room', used = useRoute('files.room', short ? {} : null).data?.used, was = full.get(error); if (short && used !== undefined && was === undefined) full.set(error, used);
  return <Stack gap={2}><span>{error.message}</span><Line gap={2}>{short && !(used! < was!) ? <Button href="/settings/storage">Open Storage</Button> : u.again && <Button label={`Try again: ${u.name}`} onClick={u.again}>Try again</Button>}{/* (one that's gone from here already is only to be read) */}<Button label={`${short || u.again ? 'Leave it' : 'Done'}: ${u.name}`} onClick={u.stop}>{short || u.again ? 'Leave it' : 'Done'}</Button></Line></Stack>;
}
/** The files on their way up, each with a way to stop it. One that couldn't go says why, with what to do about it under that: on a phone there's no room for both beside it. */
export const Uploads = ({ all }: { all: Putting[] }) => !all.length ? null : <Rows>{all.map((u) => <Row key={u.id} title={u.name} wrap detail={u.error ? <Refused of={u} error={u.error} /> : <Progress label={u.paused ? `Waiting for your connection${u.done ? `, ${Math.round(u.done * 100)}% up` : ''}` : u.done >= 1 ? 'Nearly there' : !u.done ? 'Waiting its turn' : `${Math.round(u.done * 100)}% up`} value={u.done} />}
  end={!u.error && <Button label={`Stop adding ${u.name}`} onClick={u.stop}>Stop</Button>} />)}</Rows>;
interface Picking { title?: string; space?: string; /** what this device offers, as a file field says it */ accept?: string; /** the most one can be, in bytes: with `several`, all of them together. Bigger ones are shown, and can't be chosen */ most?: number; /** only those with these endings: ['.fit', '.gpx'] */ kinds?: string[]; /** false: only what's in the Library already, for whoever has a button of their own for this device's */ own?: boolean; /** the file itself is read here (bytesOf), so with no connection only those on this device can be chosen */ reads?: boolean; onClose: () => void }
const FEW = 20;
/** Chooses a file: from this device, which puts it in the Library on the way, or one that's there already, in whichever folder. `several`, given in place of `onPick`, takes as many as they like, all at once. */
export function FilePick({ title, space, accept, most = Infinity, kinds, own = true, reads, several, onPick, onClose }: Picking & ({ onPick: (file: Brief | Item) => void; several?: undefined } | { several: (files: (Brief | Item)[]) => void; onPick?: undefined })) {
  const [q, set] = useState(''), [shown, show] = useState(FEW), [here, got] = useState<Item[]>([]), [chosen, choose] = useState<(Brief | Item)[]>([]), [big, tooBig] = useState(''), asked = useSettled(q.trim()), files = useRoute('library.get', { query: { kind: 'file' } }), search = useRoute('search', asked ? { query: { q: asked, type: 'document' } } : null, { keep: false, hold: true }), { zone, now } = useNow();
  // (every file this device knows of, in folders too, so that it's all here with no connection. What's inside them is for search to find)
  useEffect(() => { let on = true; void items.all((i) => i.type === 'document' && i.data.kind === 'file').then((all) => { if (on) got(all.sort((a, b) => b.updated.localeCompare(a.updated))); }); return () => { on = false; }; }, [files.data]);
  const add = (f: Brief | Item) => { if (several) choose((was) => [...was.filter((x) => x.id !== f.id), f]); else onPick(f); }, up = useUploads({ space }, add), words = asked.toLowerCase(), ends = (name: string) => !kinds || kinds.some((k) => name.toLowerCase().endsWith(k.toLowerCase())), fits = (x: Brief | Item) => kindOf(x) === 'file' && ends(x.title), byId = new Map(here.map((i) => [i.id, i])), seen = new Set<string>();
  const sizeOf = (x: Brief | Item) => { const i = 'data' in x ? x : byId.get(x.id); return i?.type === 'document' ? i.data.size ?? 0 : 0; }, used = several ? chosen.reduce((n, x) => n + sizeOf(x), 0) : 0, isOn = (x: { id: string }) => chosen.some((y) => y.id === x.id);
  const all = [...(asked ? here.filter((x) => x.title.toLowerCase().includes(words)) : [...chosen, ...here]), ...(asked ? search.data?.results : files.data?.items) ?? []].filter((x) => fits(x) && !seen.has(x.id) && !!seen.add(x.id)).map((x) => byId.get(x.id) ?? x);
  // (a device can offer more than it's asked for)
  const take = (given: File[]) => { const f = given.filter((x) => ends(x.name)); if (f.length < given.length) { tooBig(`Choose ${listOf(kinds!, 'or')} files.`); if (!f.length) return; } let left = most - used; const ok = f.filter((x) => { const fit = x.size <= left; if (fit && several) left -= x.size; return fit; }), out = f.length - ok.length; if (out || f.length === given.length) tooBig(!out ? '' : out === 1 ? `“${f.find((x) => !ok.includes(x))!.name}” is too large for a message.` : `${count(out, 'file')} are too large for a message.`); up.put(ok); };
  const row = (x: Brief | Item) => {
    const size = sizeOf(x), on = isOn(x), no = size > most ? 'Too large for a message' : !on && size > most - used ? 'Too large with the others' : reads && !online.value && !keptHere.value.has(x.id) ? 'It isn’t on this device, so it needs a connection' : '', detail = no || ('data' in x ? detailOf(x, zone, now) : x.detail);
    return no ? <Row wrap key={x.id} title={x.title} detail={no} end={size ? sizeName(size) : undefined} /> : several ? <TickRow key={x.id} label={x.title} detail={detail} on={on} onChange={(on) => { if (on) add(x); else choose(chosen.filter((y) => y.id !== x.id)); }} /> : <Row key={x.id} title={x.title} detail={detail} onOpen={() => onPick(x)} />;
  };
  return <Sheet of="" title={title ?? (own ? several ? 'Choose files' : 'Choose a file' : 'From your Library')} onClose={onClose} footer={several && <Button kind="go" disabled={!chosen.length || up.all.some((u) => !u.error)} onClick={() => several(chosen)}>{chosen.length > 1 ? `Add ${chosen.length} files` : 'Add'}</Button>}><Stack>
    {own && <><FileButton multiple={!!several} onPick={(f) => take(several ? f : f.slice(0, 1))} accept={accept ?? kinds?.join(',')} disabled={!online.value} wide>From this device</FileButton>{!online.value && <Text size={2} tone="mut">Adding a file needs a connection.</Text>}{big && <Text tone="bad" live>{big}</Text>}<Uploads all={up.all} /></>}
    <Field label="Find it in your Library" type="search" value={q} onInput={(v) => { set(v); show(FEW); }} />
    {all.length > 0 ? <div><Label>{asked ? 'Found' : 'Recent files'}</Label><Rows>{all.slice(0, shown).map(row)}</Rows><More next={all.length > shown ? 'more' : null} onMore={() => show(shown + 40)} /></div> : asked ? !search.waiting && <Text size={2} tone="mut" live>No file has that in its name.</Text> : files.waiting ? <Waiting label="Opening your files" /> : <Text size={2} tone="mut">{kinds ? `There are no ${listOf(kinds, 'or')} files in your Library yet.` : 'There are no files in your Library yet.'}</Text>}</Stack></Sheet>;
}
/** Several things ticked in a list, each wherever its row's pressed, for packing, sharing or choosing. */
export const TickRow = ({ label, detail, on, onChange }: { label: string; detail?: string; on: boolean; onChange: (on: boolean) => void }) => <WholeTick label={label} detail={detail} on={on} onChange={onChange} />;
