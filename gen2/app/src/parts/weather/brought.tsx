// The places kept on this device without signing in, here or in the first generation's Weather: Weather shows them under its forecast, or where there's none, and offers them to whoever signs in.
import { useEffect, useMemo, useState } from 'preact/hooks';
import { Button, Card, Glyph, Label, RoundButton, Row, Rows, Stack, Text, say } from '@inflite/ui';
import { early } from '../../left/names.ts';
import type { Spot } from '../../left/spots.ts';
import { items, load, me, refresh, state, useRoute } from '../../data.ts';
import { Trouble, useDoing } from '../doing.tsx';
import { near, spotHref } from '../sky.ts';
import { count } from '../words.ts';
import { changeYou } from '../you.tsx';
import { allOf, newTo, placesSaid } from './brought.ts';
import { dropPlace, here, isKept, letGoOf, makeHome, setHere, takeIn } from './device.ts';

type Places = typeof import('../../left/places.ts');
/** Whether there may be any, without making a store to look in: handed over in the address, kept here by the older Weather, or handed over before and not yet answered. */
async function some(): Promise<boolean> {
  if (early()) return false; if (location.hash.startsWith('#places=')) return true; try { if (localStorage.getItem('wx:places')) return true; } catch { /* storage is off */ } return !indexedDB.databases || (await indexedDB.databases()).some((d) => d.name === 'inflite2-left');
}
interface Found { spots: Spot[]; /** whoever's signed in */ who?: string; /** what's still the first generation's: it's let go of as they're added, or said not to be theirs */ of: Places | null }
/** Taken in as Weather opens, whatever it goes on to show, so that what an address hands over is never lost. With nobody signed in they become this Weather's own on this device. Null while there's none. */
export function useBrought(): Found | null {
  const [of, got] = useState<Places | null>(null); useEffect(() => { void some().then(async (yes) => { if (!yes) return; const p = await load.quietly(() => import('../../left/places.ts')); await p.offer(); got(p); }).catch(() => {}); }, []);
  // (a full store wouldn't keep them, and then what the older Weather kept is still all there is)
  const old = of?.spots.value, now = state.value, { places, home } = here.value; useEffect(() => { if (now === 'out' && of && old?.length) { takeIn(old); if (isKept()) void of.notMine().catch(() => {}); } }, [now, of, old]);
  const spots = useMemo(() => allOf({ home, places }, old), [home, places, old]); return !spots.length || now === 'opening' ? null : { of, spots, who: me.value?.account };
}
export const Brought = ({ from: { of, spots, who } }: { from: Found }) => who ? <Offer of={of} spots={spots} who={who} /> : <Here spots={spots} />;
/** What an account adds, for someone who isn't signed in. */
export const KeepPlaces = ({ these }: { these?: boolean }) => <Card title="Your places everywhere" actions={<Button href="/signin">Sign in</Button>}>{`Sign in to have ${these ? 'these' : 'your places'} on every device, and to see the weather beside your day.`}</Card>;
/** Signed in: once, whether or not they're theirs. */
function Offer({ of, spots, who }: { of: Places | null; spots: Spot[]; who: string }) {
  const doing = useDoing(), { data, error } = useRoute('items.list', { query: { type: 'place', limit: 100 } }, { fresh: 60e3 }), home = me.value?.home, news = useMemo(() => newTo(spots, [...home ? [home] : [], ...(data?.items ?? []).flatMap((i) => i.type === 'place' && i.data.saved ? [i.data] : [])]), [spots, data, home]);
  // (only what's here on the card, all of which is written down for the account by then: one kept in another tab since stays)
  const gone = async () => { await of?.notMine(); letGoOf(spots); };
  // (they have all of them, so there's nothing to ask)
  useEffect(() => { if (data && !news.length) void gone().catch(() => {}); }, [data, news.length]); if (!data && !error || !news.length) return null;
  // (undone, they're offered as they were. One taken off their places again is still an item of theirs, with the same id)
  const was = here.peek(), back = () => setHere({ places: allOf({ home: null, places: was.places }, news.filter((s) => !was.home || !near(s, was.home))), home: was.home });
  // (what was home on this device is theirs too, if they've never said where home is)
  const add = () => void doing.run(async () => {
    const first = was.home && !me.peek()?.home ? was.home : null, all = first ? news.filter((s) => !near(s, first)) : news; if (first) { await changeYou({ home: { label: first.name, lat: first.lat, lon: first.lon } }); void refresh((n) => n.startsWith('weather.')); }
    const { add: addAll } = await load.quietly(() => import('../../left/places.ts')), ids = await addAll(who, all, (p) => (data?.items.some((i) => i.id === p.id) ? items.change(p.id, { data: { saved: true } }) : items.make(p)).kept); await gone();
    say(news.length === 1 ? `${news[0]!.name} is ${first ? 'home now' : 'one of your places'}` : `${count(news.length, 'place')} are yours now`, () => { for (const id of ids) items.change(id, { data: { saved: false } }); if (first) void changeYou({ home: null }).catch(() => {}); back(); });
  }, 'add');
  const no = () => void doing.run(async () => { await gone(); say(news.length === 1 ? 'It won’t be offered again' : 'They won’t be offered again', back); }, 'no');
  return <Card title={`This device had ${count(news.length, 'place')} saved`} actions={<><Button disabled={!!doing.busy} onClick={add}>{news.length === 1 ? 'Add it' : 'Add them'}</Button><Button kind="plain" disabled={!!doing.busy} onClick={no}>Not mine</Button></>}>{placesSaid(news.map((s) => s.name))}<Trouble of={doing.error} /></Card>;
}
const FEW = 3;
/** Nobody's signed in, so they're kept here and nowhere else: each opens its own weather, and they're offered to whoever comes in. */
function Here({ spots }: { spots: Spot[] }) {
  const [every, more] = useState(false), home = here.value.home, off = (s: Spot) => { const was = here.peek(); if (home && near(home, s)) makeHome(null); else dropPlace(s); say(`${s.name} isn’t saved any more`, () => setHere({ places: was.places, home: was.home })); };
  return <div><Label>Saved on this device</Label><Stack gap={3}><Rows>{(every ? spots : spots.slice(0, FEW)).map((s) => <Row key={`${s.lat},${s.lon}`} lead={<Glyph name={home && near(home, s) ? 'home' : 'pin'} />} title={s.name} detail={home && near(home, s) ? 'Home' : undefined} href={spotHref({ lat: s.lat, lon: s.lon, label: s.name })} end={<RoundButton glyph="close" label={`Take ${s.name} off your places`} onClick={() => off(s)} />} />)}</Rows>
    {!every && spots.length > FEW && <Button kind="plain" label={`Show all ${spots.length} places saved on this device`} onClick={() => more(true)}>{`Show all ${spots.length}`}</Button>}<KeepPlaces these /></Stack></div>;
}
