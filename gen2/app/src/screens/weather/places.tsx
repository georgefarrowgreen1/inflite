// The places someone keeps, finding another, and which one an address means.
import { useEffect, useState } from 'preact/hooks';
import type { Item } from '@inflite/contract';
import { Banner, Button, Field, Glyph, Label, Line, RoundButton, Row, Rows, Sheet, Stack, Text, say } from '@inflite/ui';
import { did, failed, items, me, refresh, state, stirred, useItem, useRoute } from '../../data.ts';
import type { Spot as Place } from '../../left/spots.ts';
import { go } from '../../router.ts';
import { allowedIn } from '../../parts/allowed.ts';
import { inApp } from '../../parts/in-app.ts';
import { PlacePick } from '../../parts/pick.tsx';
import { found as foundAt, near, really, spotFrom, spotHref, toKm, warmth, whereIs, type Fcast, type Spot, type Units } from '../../parts/sky.ts';
import { dropPlace, here, keepPlace, makeHome, setHere } from '../../parts/weather/device.ts';
import { useSpaces } from '../../parts/where.tsx';
import { LOCALE } from '../../parts/words.ts';
import { changeYou } from '../../parts/you.tsx';
import { units } from './units.tsx';

export interface Kept { id?: string; label: string; lat: number; lon: number; home?: boolean; mine?: boolean; /** it's kept on this device, as nobody's signed in */ here?: boolean; now?: { temp: number; label: string; high: number; low: number; sky?: Fcast['now']['sky'] } | null }
/** Home first, then what's saved: from this device, so that they're there with no connection, and how it is at each from InFlite. Signed out they're whatever's kept here, and how it is there is only asked when one's opened. */
export function useKept(): { all: Kept[]; known: boolean } {
  const who = me.value, own = useRoute('items.list', who ? { query: { type: 'place', limit: 100 } } : null, { fresh: 60e3 }), far = useRoute('weather.places', who ? {} : null, { fresh: 10 * 60e3 }), { may } = useSpaces();
  // (InFlite gives a hundred at once. Any after those are from this device's own copy, which has them all)
  const [rest, set] = useState<Item[]>([]), more = !!own.data?.next, turn = more ? stirred.value : 0; useEffect(() => { let mine = true; if (more) void items.all((i) => i.type === 'place').then((all) => { if (mine) set(all); }, () => {}); else set([]); return () => { mine = false; }; }, [who?.account, more, turn]);
  if (!who) return { all: state.value === 'out' ? onDevice() : [], known: true };
  const first = who.home ?? far.data?.places.find((p) => p.home), had = own.data?.items ?? [], saved = [...had, ...rest.filter((i) => !had.some((x) => x.id === i.id))].flatMap((i): Kept[] => i.type === 'place' && i.data.saved ? [{ id: i.id, label: i.title, lat: i.data.lat, lon: i.data.lon, mine: may(i.space), now: far.data?.places.find((p) => p.id === i.id)?.now }] : []);
  const home: Kept[] = first ? [{ label: first.label, lat: first.lat, lon: first.lon, home: true, now: far.data?.places.find((p) => p.home && near(p, first))?.now }] : [], other = (far.data?.places ?? []).filter((p) => !p.id && !p.home && !saved.some((s) => near(s, p)));
  return { all: [...home, ...saved.sort((a, b) => a.label.localeCompare(b.label, LOCALE)), ...other], known: !!far.data || !!who.home || !!far.error };
}
const onDevice = (): Kept[] => { const { home, places } = here.value, of = (s: Place): Kept => ({ label: s.name, lat: s.lat, lon: s.lon, mine: true, here: true }); return [...home ? [{ ...of(home), home: true }] : [], ...places.filter((p) => !home || !near(p, home)).map(of)]; };
export const toKept = (p: Kept) => p.home ? '/weather' : spotHref(p.id ? { place: p.id } : { ...foundAt({ lat: p.lat, lon: p.lon }), label: p.label });
export const forget = (p: Kept) => { if (p.here) { const { places } = here.peek(); dropPlace({ ...p, name: p.label }); say(`${p.label} isn’t saved any more`, () => setHere({ places })); } else did(`${p.label} isn’t saved any more`, items.change(p.id!, { data: { saved: false } })); };
export function Places({ all, here, onOpen }: { all: Kept[]; here?: { lat: number; lon: number }; onOpen?: (to: string) => void }) {
  const u = units.value; return <Rows>{all.map((p) => <Row key={p.id ?? `${p.lat},${p.lon}`} wrap on={!!here && near(p, here)} lead={<Glyph name={p.home ? 'home' : 'pin'} />} title={p.label} detail={`${p.home ? 'Home. ' : ''}${p.now ? `${p.now.label}, ${warmth(p.now.low, u)} to ${warmth(p.now.high, u)}.` : ''}`.trim() || undefined}
    href={onOpen ? undefined : toKept(p)} onOpen={onOpen && (() => onOpen(toKept(p)))} end={<>{p.now && <Text as="span" size={4} strong num>{warmth(p.now.temp, u)}</Text>}{(p.id || p.here && !p.home) && p.mine && <RoundButton glyph="close" label={`Take ${p.label} off your places`} onClick={() => forget(p)} />}</>} />)}</Rows>;
}
const LOST: Record<number, () => string> = { 1: () => inApp() ? `InFlite can’t see where you are. Allow it in ${allowedIn()}, or find the place by name.` : 'This browser isn’t allowed to say where you are. Allow it in the browser’s settings, or find the place by name.', 3: () => 'Finding where you are took too long. Try again, or find the place by name.' };
/** What a spot found by where someone is is called, until they've given it a name. */
export const HERE = 'Where you are';
/** And one that's only the middle of a map. */
export const ONMAP = 'On the map';
export const isUnnamed = (label: string | undefined): boolean => label === HERE || label === ONMAP;
/** Keeping where a forecast is for as one of their places, and making it home: the web's menu and the app's both do it. What's kept is where it really is, not where its address rounds it to. */
export function keeping(f: Fcast | undefined): { keep: (label: string) => void; settle: (label: string) => Promise<void> } {
  const out = state.value === 'out', place = (label: string) => ({ name: label, ...really(f!) }), again = () => refresh((n) => n.startsWith('weather.')), now = (label: string) => `${label === 'Home' ? 'This' : label} is home now`;
  return {
    keep: (label) => { if (!f) return; if (out) { const s = place(label); if (keepPlace(s)) say(`${label} is kept on this device`, () => dropPlace(s)); else say('There’s no room for another here. Take one off, or sign in to keep more.'); return; } did(`${label} is one of your places`, items.make({ type: 'place', title: label, data: { ...really(f), saved: true } })); },
    settle: async (label) => { if (!f) return; if (out) { const had = here.peek().home; makeHome(place(label)); say(now(label), () => makeHome(had)); return; } const was = me.peek()?.home ?? null; try { await changeYou({ home: { label, ...really(f) } }); again(); say(now(label), () => { void changeYou({ home: was }).then(again).catch((e: unknown) => say(failed(e).message)); }); } catch (e) { say(failed(e).message); } },
  };
}
/** Asks this device where it is, only when it's pressed, and asks for the weather with no more of it than a forecast needs. */
function WhereIAm({ onFound }: { onFound: (to: string) => void }) {
  const [busy, set] = useState(false), [wrong, fail] = useState('');
  const look = () => { if (!('geolocation' in navigator)) return fail('This browser can’t say where you are. Find the place by name.'); set(true); fail(''); navigator.geolocation.getCurrentPosition(({ coords: c }) => { set(false); onFound(spotHref({ ...foundAt({ lat: c.latitude, lon: c.longitude }), label: HERE })); }, (e) => { set(false); fail(LOST[e.code]?.() ?? 'Where you are couldn’t be found just now. Try again, or find the place by name.'); }, { maximumAge: 10 * 60e3, timeout: 15e3 }); };
  return <Stack gap={2}><Button glyph="pin" wide disabled={busy} onClick={look}>{busy ? 'Finding where you are' : 'Use where I am'}</Button>{wrong ? <Banner tone="bad">{wrong}</Banner> : <Text size={2} tone="mut">Only when you press this. The weather’s asked for to about a kilometre.</Text>}</Stack>;
}
export const Find = ({ onFound }: { onFound: (to: string) => void }) => <><PlacePick label="Find a place" onPick={(p) => onFound(spotHref({ ...foundAt({ lat: p.lat, lon: p.lon }), label: p.label }))} /><WhereIAm onFound={onFound} /></>;
export function PlacesSheet({ all, here, onClose }: { all: Kept[]; here?: { lat: number; lon: number }; onClose: () => void }) {
  const open = (to: string) => { onClose(); go(to); };
  return <Sheet title="Places" onClose={onClose}><Stack gap={5}><Find onFound={open} />{all.length > 0 && <div><Label>{all[0]!.here ? 'Saved on this device' : 'Your places'}</Label><Places all={all} here={here} onOpen={open} /></div>}</Stack></Sheet>;
}
/** Somewhere that was found by position has no name of its own, and "Where you are" is wrong as soon as they've moved. `home`: it's to be home. `first`: there's no home yet, so this could be it. */
export function NameIt({ home, first, onSave, onClose }: { home: boolean; first: boolean; onSave: (name: string, home: boolean) => void; onClose: () => void }) {
  const [name, set] = useState(home ? 'Home' : ''), title = name.trim(), save = () => { if (title) onSave(title, home); };
  return <Sheet title={home ? 'Make this home' : 'Save this place'} onClose={onClose} footer={<Button kind="go" disabled={!title} onClick={save}>Save</Button>}><Stack><Field label="What shall we call it?" value={name} onInput={set} maxLength={100} onEnter={save} />
    {!home && <Line gap={2}>{first && <Button glyph="home" onClick={() => onSave('Home', true)}>Home</Button>}<Button glyph="pin" onClick={() => onSave('Work', false)}>Work</Button></Line>}{!home && first && <Text size={2} tone="mut">Home is where Weather opens, and what the morning summary is about.</Text>}</Stack></Sheet>;
}

/* ---- where an address means ---- */
/** `item`: what the weather's wanted for. `note`: why it's for here, when that isn't plain. `spot` is null for home, undefined while it's being worked out. */
export function useSpot(q: Record<string, string>, places: Kept[]) {
  const { item } = useItem(q.item ?? null), at = item ? whereIs(item, places.flatMap((p) => p.id ? [{ id: p.id, title: p.label }] : [])) : null, look = at && 'q' in at ? at.q : null, found = useRoute('weather.find', look && look.length > 1 ? { query: { q: look.slice(0, 100) } } : null, { keep: false, fresh: 600e3 }), first = found.data?.places[0];
  // (signed out, home is only known here, so it's asked for by where it is)
  if (!q.item) { const h = me.value ? null : places.find((p) => p.home && p.here); return { spot: spotFrom(q) ?? (h ? { lat: h.lat, lon: h.lon, label: h.label } : null), item: null, gone: false }; } if (item === undefined) return { spot: undefined, item: null, gone: false }; if (!item) return { spot: null, item: null, gone: true };
  if (at && 'place' in at) return { spot: at, item, gone: false }; if (look && first) return { spot: { ...foundAt({ lat: first.lat, lon: first.lon }), label: first.label }, item, gone: false };
  return { spot: look && !found.error && !found.data ? undefined : null, item, gone: false, note: 'InFlite can’t tell where this is, so this is the weather at home.' };
}
/** What they read, for a route that writes sentences: only what isn't usual, so that most ask for the same answer. */
export const inUnits = (u: Units) => ({ ...(u.temp === 'c' ? {} : { temp: u.temp }), ...(u.speed === 'kmh' ? {} : { speed: u.speed }) });
export const asking = (spot: Spot | null | undefined, u: Units, day?: string) => spot === undefined ? null : { query: { ...(spot?.lat !== undefined && spot.lon !== undefined ? toKm({ ...spot, lat: spot.lat, lon: spot.lon }) : spot), ...(day ? { day } : {}), ...inUnits(u) } };
