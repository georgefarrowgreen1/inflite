// The places kept on this device without signing in, here or in the first generation's Weather: Weather shows them under its forecast, or where there's none, and offers them to whoever signs in.
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { Change } from '@inflite/client';
import { Button, Card, Glyph, Label, RoundButton, Row, Rows, Stack, Text, say } from '@inflite/ui';
import { ALONE } from '../../alone.ts';
import { early } from '../../left/names.ts';
import { same, type Spot } from '../../left/spots.ts';
import { call, items, load, me, online, refresh, state, useRoute } from '../../data.ts';
import { useBack } from '../coming-in.ts';
import { Trouble, useDoing } from '../doing.tsx';
import { spotHref } from '../sky.ts';
import { count } from '../words.ts';
import { changeYou, useNotifying } from '../you.tsx';
import { allOf, apart, newTo, placesSaid } from './brought.ts';
import { dropPlace, here, isKept, letGoOf, makeHome, setHere, takeIn } from './device.ts';

type Places = typeof import('../../left/places.ts');
/** Whether there may be any, without making a store to look in: handed over in the address, kept here by the older Weather, or handed over before and not yet answered. */
async function some(): Promise<boolean> {
  if (early()) return false; if (location.hash.startsWith('#places=')) return true; try { if (localStorage.getItem('wx:places')) return true; } catch { /* storage is off */ } return !indexedDB.databases || (await indexedDB.databases()).some((d) => d.name === 'inflite2-left');
}
interface Found { spots: Spot[]; /** at Weather's own address, with nobody signed in: an older account's, only shown */ theirs: Spot[]; /** whoever's signed in */ who?: string; /** what's still the first generation's: it's let go of as they're added, or said not to be theirs */ of: Places | null }
/** Taken in as Weather opens, whatever it goes on to show, so that what an address hands over is never lost. With nobody signed in they become this Weather's own on this device. Null while there's none. */
export function useBrought(): Found | null {
  const [of, got] = useState<Places | null>(null); useEffect(() => { void some().then(async (yes) => { if (!yes) return; const p = await load.quietly(() => import('../../left/places.ts')); await p.offer(); got(p); }).catch(() => {}); }, []);
  // (a full store wouldn't keep them, and then what the older Weather kept is still all there is)
  const old = of?.spots.value, now = state.value, { places, home } = here.value; useEffect(() => { if (now === 'out' && of && old?.length) { takeIn(old); if (isKept()) void of.notMine().catch(() => {}); } }, [now, of, old]);
  const spots = useMemo(() => allOf({ home, places }, old), [home, places, old]), theirs = useMemo(() => ALONE && now === 'out' && of ? newTo(of.theirs(), spots) : [], [now, of, spots]); return !spots.length && !theirs.length || now === 'opening' ? null : { of, spots, theirs, who: me.value?.account };
}
export const Brought = ({ from: { of, spots, theirs, who } }: { from: Found }) => who ? <Offer of={of} spots={spots} who={who} /> : <Here spots={spots} theirs={theirs} />;
/** Resolves once InFlite has it, with what it has; or, with no connection, once it's written down here, as it's sent when there is one. */
const had = (c: Change) => new Promise<Awaited<Change['saved']>['item']>((ok, no) => { let stop = () => {}; const end = () => queueMicrotask(() => stop()); c.saved.then((d) => { end(); ok(d.item); }, (e: unknown) => { end(); no(e); }); stop = online.subscribe((yes) => { if (!yes) void c.kept.then(() => { end(); ok(null); }, no); }); });
/** What an account adds, for someone who isn't signed in. */
/** `these`: there are some on this device. `older`: how many of what's shown an older account left, which signing in brings to nobody. */
export const KeepPlaces = ({ these, older = 0 }: { these?: boolean; older?: number }) => <Card title="Your places everywhere" actions={<Button href="/signin">Sign in</Button>}>{`Sign in to have ${these ? older ? 'the ones you saved here' : 'these' : 'places you save'} on every device, and to see the weather beside your day.${older ? ` ${older === 1 ? 'The one' : 'Those'} from the older Weather ${older === 1 ? 'stays' : 'stay'} on this device.` : ''}`}</Card>;
/** Signed in: once, whether or not they're theirs. */
function Offer({ of, spots, who }: { of: Places | null; spots: Spot[]; who: string }) {
  const doing = useDoing(), { data, error, stale } = useRoute('items.list', { query: { type: 'place', limit: 100 } }), home = me.value?.home, news = useMemo(() => newTo(spots, [...home ? [home] : [], ...(data?.items ?? []).flatMap((i) => i.type === 'place' && i.data.saved ? [i.data] : [])]), [spots, data, home]);
  // (only what's here on the card, all of which is written down for the account by then: one kept in another tab since stays)
  const gone = async () => { await of?.notMine(); letGoOf(spots); };
  // (they have all of them, so there's nothing to ask. Only once InFlite has just said so: this device's own copy may have one they've binned since, and then it'd be nowhere)
  useEffect(() => { if (data && !stale && !news.length) void gone().catch(() => {}); }, [data, stale, news.length]); if (!data && !error || !news.length) return null;
  // (undone, they're offered as they were. One taken off their places again is still an item of theirs, with the same id)
  const was = here.peek(), back = () => setHere({ places: allOf({ home: null, places: was.places }, apart(news, was.home)), home: was.home });
  // (what was home on this device is theirs too, if they've never said where home is)
  const add = () => void doing.run(async () => {
    const first = was.home && !me.peek()?.home ? was.home : null, all = apart(news, first); if (first) { await changeYou({ home: { label: first.name, lat: first.lat, lon: first.lon } }); void refresh((n) => n.startsWith('weather.')); }
    const { add: addAll, putRight } = await load.quietly(() => import('../../left/places.ts')), ids = await addAll(who, all, async (p) => { const save = (id: string) => had(items.change(id, { data: { saved: true } })); if (data?.items.some((i) => i.id === p.id)) return save(p.id); await putRight(await had(items.make(p)), { save, restore: (id) => call('bin.restore', { params: { id } }) }); }); await gone();
    say(news.length === 1 ? `${news[0]!.name} is ${first ? 'home now' : 'one of your places'}` : `${count(news.length, 'place')} are yours now`, () => { for (const id of ids) items.change(id, { data: { saved: false } }); if (first) void changeYou({ home: null }).catch(() => {}); back(); });
  }, 'add');
  const no = () => void doing.run(async () => { await gone(); say(news.length === 1 ? 'It won’t be offered again' : 'They won’t be offered again', back); }, 'no');
  return <Card title={`This device had ${count(news.length, 'place')} saved`} actions={<><Button disabled={!!doing.busy} onClick={add}>{news.length === 1 ? 'Add it' : 'Add them'}</Button><Button kind="plain" disabled={!!doing.busy} onClick={no}>Not mine</Button></>}>{placesSaid(news.map((s) => s.name))}<Trouble of={doing.error} /></Card>;
}
/** The older Weather goes on telling a browser it told before this one came. Its own switch went with its page, so it's here, but for somebody who's in and isn't whoever it's for. */
export function OlderAlerts() {
  const [whose, set] = useState<string | null>(null), doing = useDoing(), how = useNotifying().state, who = me.value?.account, turn = useRef(0);
  // (its page may be open still, in another tab, and have turned them on again since)
  const look = () => { const n = ++turn.current; if (ALONE && state.peek() !== 'opening') void (async () => { const { olderTells } = await load.quietly(() => import('../../notices.ts')), is = await olderTells() ? (await (await load.quietly(() => import('../../left/weather.ts'))).olderHere()).whose : null; if (n === turn.current) set(is); })().catch(() => {}); };
  useEffect(() => { set(null); look(); }, [who, state.value]); useEffect(look, [how]); useBack(look);
  const off = () => void doing.run(async () => { await (await load.quietly(() => import('../../notices.ts'))).olderStops(); set(null); say('This device won’t be told any more'); }); if (!whose || who && whose === 'another') return null;
  return <Card title="The older Weather still tells this device" actions={<Button disabled={!!doing.busy} onClick={off}>Turn them off</Button>}>{who ? 'Whatever it was asked to tell this device goes on coming here. Turn them off, or choose “Tell me about rain and warnings” in the menu at the top to have them from here instead.' : 'Whatever it was asked to tell this device goes on coming here. Turn them off, or sign in to choose what you’re told of here instead.'}<Trouble of={doing.error} /></Card>;
}
const FEW = 3;
/** Nobody's signed in, so they're kept here and nowhere else: each opens its own weather, and they're offered to whoever comes in. */
function Here({ spots, theirs }: { spots: Spot[]; theirs: Spot[] }) {
  const [every, more] = useState(false), home = here.value.home, all = [...spots, ...theirs], off = (s: Spot) => { const was = here.peek(); if (home && same(home, s)) makeHome(null); else dropPlace(s); say(`${s.name} isn’t saved any more`, () => setHere({ places: was.places, home: was.home })); };
  return <div><Label>Saved on this device</Label><Stack gap={3}><Rows>{(every ? all : all.slice(0, FEW)).map((s) => <Row key={`${s.lat},${s.lon}`} lead={<Glyph name={home && same(home, s) ? 'home' : 'pin'} />} title={s.name} detail={home && same(home, s) ? 'Home' : undefined} href={spotHref({ lat: s.lat, lon: s.lon, label: s.name })} end={!theirs.includes(s) && <RoundButton glyph="close" label={`Take ${s.name} off your places`} onClick={() => off(s)} />} />)}</Rows>
    {!every && all.length > FEW && <Button kind="plain" label={`Show all ${all.length} places saved on this device`} onClick={() => more(true)}>{`Show all ${all.length}`}</Button>}<KeepPlaces these={!!spots.length} older={theirs.length} /></Stack></div>;
}
