// The places kept on this device without signing in, here or in the first generation's Weather: Weather shows them under its forecast, or where there's none, and offers them to whoever signs in.
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { Change } from '@inflite/client';
import type { Item } from '@inflite/contract';
import { Button, Card, Glyph, Label, RoundButton, Row, Rows, Stack, Text, say } from '@inflite/ui';
import { ALONE } from '../../alone.ts';
import { early } from '../../left/names.ts';
import type { Account } from '../../left/places.ts';
import { alike, without, type Spot } from '../../left/spots.ts';
import { call, changes, failed, items, kept, load, lock, me, online, problems, refresh, state, stirred } from '../../data.ts';
import { useBack } from '../coming-in.ts';
import { Trouble, useDoing } from '../doing.tsx';
import { spotHref } from '../sky.ts';
import { count } from '../words.ts';
import { changeYou, useNotifying } from '../you.tsx';
import { allOf, placesSaid } from './brought.ts';
import { dropPlace, here, isKept, letGoOf, makeHome, notTheirs, saidBack, sayBack, sayNot, setHere, takeIn } from './device.ts';

type Places = typeof import('../../left/places.ts');
/** Whether there may be any, without making a store to look in: handed over in the address, kept here by the older Weather, or handed over before and not yet answered. */
async function some(): Promise<boolean> {
  if (early()) return false; if (location.hash.startsWith('#places=')) return true; try { if (localStorage.getItem('wx:places')) return true; } catch { /* storage is off */ } return !indexedDB.databases || (await indexedDB.databases()).some((d) => d.name === 'inflite2-left');
}
interface Found { spots: Spot[]; /** at Weather's own address, with nobody signed in: an older account's, only shown */ theirs: Spot[]; /** whoever's signed in */ who?: string; /** what's still the first generation's: it's let go of as an account has them, or this device's own store */ of: Places | null }
/** Taken in as Weather opens, whatever it goes on to show, so that what an address hands over is never lost. With nobody signed in they become this Weather's own on this device. Null while there's none. */
export function useBrought(): Found | null {
  const [of, got] = useState<Places | null>(null); useEffect(() => { void some().then(async (yes) => { if (!yes) return; const p = await load.quietly(() => import('../../left/places.ts')); await p.offer(); got(p); }).catch(() => {}); }, []);
  // (a full store wouldn't keep them, and then what the older Weather kept is still all there is)
  const old = of?.spots.value, now = state.value, { places, home } = here.value; useEffect(() => { if (now === 'out' && of && old?.length) { takeIn(old); if (isKept()) void of.letGo(old).catch(() => {}); } }, [now, of, old]);
  const spots = useMemo(() => allOf({ home, places }, old), [home, places, old]), theirs = useMemo(() => ALONE && now === 'out' && of ? without(of.theirs(), spots) : [], [now, of, spots]); return !spots.length && !theirs.length || now === 'opening' ? null : { of, spots, theirs, who: me.value?.account };
}
export const Brought = ({ from: { of, spots, theirs, who } }: { from: Found }) => who ? <Offer of={of} spots={spots} who={who} /> : <Here spots={spots} theirs={theirs} />;
/** Resolves once InFlite has it, with what it has; or, with no connection, once it's written down here, as it's sent when there is one. */
const had = (c: Change) => new Promise<Awaited<Change['saved']>['item']>((ok, no) => { let stop = () => {}; const end = () => queueMicrotask(() => stop()); c.saved.then((d) => { end(); ok(d.item); }, (e: unknown) => { end(); no(e); }); stop = online.subscribe((yes) => { if (!yes) void c.kept.then(() => { end(); ok(null); }, no); }); });
/** What an account adds, for someone who isn't signed in. */
/** `these`: there are some on this device. `older`: how many of what's shown an older account left, which signing in brings to nobody. */
export const KeepPlaces = ({ these, older = 0 }: { these?: boolean; older?: number }) => <Card title="Your places everywhere" actions={<Button href="/signin">Sign in</Button>}>{`Sign in to have ${these ? older ? 'the ones you saved here' : 'these' : 'places you save'} on every device, and to see the weather beside your day.${older ? ` ${older === 1 ? 'The one' : 'Those'} from the older Weather ${older === 1 ? 'stays' : 'stay'} on this device.` : ''}`}</Card>;
const ASKED = 'places.adding', left = () => load.quietly(() => import('../../left/places.ts')), homeOf = (h?: { label: string; lat: number; lon: number } | null) => h ? { name: h.label, lat: h.lat, lon: h.lon } : null;
/** Whether something about a place is still to be sent. */
const unsent = (all: typeof changes.value) => [...all.values()].some((c) => (c.item ?? c.was)?.type === 'place');
const accountOf = (who: string): Account => ({
  who, here: async () => ({ places: await items.all((i) => i.type === 'place'), home: homeOf(me.peek()?.home) }),
  // (it's by the browser's sign-in that InFlite knows who's asking, and that may be somebody else's by now)
  async there() {
    const can = () => online.peek() && me.peek()?.account === who && !unsent(changes.peek()); if (!can()) return null;
    try { const places: Item[] = []; for (let cursor: string | undefined; ;) { const r = await call('items.list', { query: { type: 'place', limit: 100, ...cursor && { cursor } } }); places.push(...r.items); if (!r.next) break; cursor = r.next; } const you = await call('me.get'); return you.account === who && can() ? { places, home: homeOf(you.home) } : null; } catch { return null; }
  },
  // (one that was refused before would hold this one up)
  async make(p) { await problems.peek().find((x) => x.id === p.id && x.kind !== 'both-edited')?.answer('drop'); const i = await had(items.make(p)); if (i?.deleted) void refresh((n) => n === 'items.list'); return i; }, save: (id) => had(items.change(id, { data: { saved: true } })),
  restore: (id) => call('bin.restore', { params: { id } }).then(() => true, (e: unknown) => { const { code } = failed(e); if (code !== 'not_found' && code !== 'already_done') throw e; return code === 'already_done'; }),
  asked: async () => await kept.get<Record<string, number>>(ASKED).catch(() => undefined) ?? {}, ask: (all) => kept.set(ASKED, all).catch(() => {}),
});
/** Signed in: whether they're theirs, until each is one of their places or they've said. */
function Offer({ of, spots, who }: { of: Places | null; spots: Spot[]; who: string }) {
  const doing = useDoing(), [news, set] = useState<Spot[] | null>(null), not = notTheirs.value, on = online.value, wait = !!doing.busy || unsent(changes.value), turn = wait ? -1 : stirred.value, at = me.value?.home, home = at && `${at.lat},${at.lon},${at.label}`;
  // (one tab at a time, and only for the latest that's so)
  useEffect(() => { if (doing.busy) return; let mine = true; void left().then((p) => lock('inflite:places', async () => { if (!mine) return; const now = await p.settle(spots, not, accountOf(who), (some) => { if (!mine) return; letGoOf(some); return of?.letGo(some); }, saidBack); if (mine) set(now); })).catch(() => {}); return () => { mine = false; }; }, [of, spots, who, not, on, doing.busy, turn, home]);
  if (!news?.length || doing.busy) return null;
  // (undone, they're offered as they were: any that had gone from here are back. One taken off their places again is still an item of theirs, with the same id)
  const was = here.peek(), back = () => { const now = here.peek(); setHere({ places: allOf({ home: null, places: now.places }, was.home ? without(news, [was.home]) : news), home: now.home ?? was.home }); };
  // (what was home on this device is theirs too, if they've never said where home is)
  const add = () => void doing.run(async () => {
    set(null); const first = was.home && !me.peek()?.home && news.some((s) => alike(s, was.home!)) ? was.home : null; if (first) { await changeYou({ home: { label: first.name, lat: first.lat, lon: first.lon } }); void refresh((n) => n.startsWith('weather.')); }
    const p = await left(), all = await Promise.all(news.map((s) => p.idOf(who, s))); sayBack(all, false); const ids = await p.add(first ? without(news, [first]) : news, accountOf(who));
    say(news.length === 1 ? `${news[0]!.name} is ${first ? 'home now' : 'one of your places'}` : `${count(news.length, 'place')} are yours now`, () => {
      // (all at once, as the page may be shut; and again after whatever another tab was in the middle of, which may have let go of them)
      sayBack(all); back(); for (const id of ids) items.change(id, { data: { saved: false } }); void lock('inflite:places', async () => back()); void accountOf(who).ask({}); if (first) void changeYou({ home: null }).catch((e: unknown) => say(failed(e).message));
    });
  }, 'add');
  const no = () => void doing.run(async () => { set(null); const { idOf } = await left(), ids = await Promise.all(news.map((s) => idOf(who, s))); sayNot(ids); say(news.length === 1 ? 'You won’t be offered it again. It stays on this device.' : 'You won’t be offered them again. They stay on this device.', () => sayNot(ids, false)); }, 'no');
  return <Card title={`This device had ${count(news.length, 'place')} saved`} actions={<><Button disabled={!!doing.busy} onClick={add}>{news.length === 1 ? 'Add it' : 'Add them'}</Button><Button kind="plain" disabled={!!doing.busy} onClick={no}>Not mine</Button></>}>{placesSaid(news.map((s) => s.name))}<Trouble of={doing.error} /></Card>;
}
/** The older Weather goes on telling a browser it told before this one came, of whatever's still asked for there, which with nobody signed in can't be known: so it's only said that it may. Its own switch went with its page, so it's here, but for somebody who's in and isn't whoever it's for. */
export function OlderAlerts() {
  const [whose, set] = useState<string | null>(null), doing = useDoing(), how = useNotifying().state, who = me.value?.account, turn = useRef(0);
  // (its page may be open still, in another tab, and have turned them on again since; or it has nothing left to tell them, moved in InFlite itself, and then they're told from here)
  const look = () => { const n = ++turn.current; if (ALONE && state.peek() !== 'opening') void (async () => { const { olderEnded, olderTells } = await load.quietly(() => import('../../notices.ts')), { moveOver, noneLeft, olderHere } = await load.quietly(() => import('../../left/weather.ts')), o = await olderTells() ? await olderHere() : null, none = !!o && noneLeft(o); if (n !== turn.current) return; const ended = !o && state.peek() === 'out' && olderEnded(); set((was) => o ? none ? null : o.whose : ended || was === 'ended' ? 'ended' : null); if (none) await moveOver(); })().catch(() => {}); };
  useEffect(() => { set(null); look(); }, [who, state.value]); useEffect(look, [how]); useBack(look);
  const off = () => void doing.run(async () => { await (await load.quietly(() => import('../../notices.ts'))).olderStops(); set(null); say('This device won’t be told any more'); }); if (!whose || who && whose === 'another') return null;
  // (they were signed out just as they'd asked for it from here. Said until this page goes, and not again)
  if (whose === 'ended') return <Card title="The older Weather has stopped telling this device" actions={<Button href="/signin">Sign in</Button>}>It stopped for this one to begin, and whoever asked for that was signed out before it could. Sign in, then choose “Tell me about rain and warnings” in the menu at the top to have them from here.</Card>;
  return <Card title="The older Weather may still tell this device" actions={<Button disabled={!!doing.busy} onClick={off}>Turn them off</Button>}>{who ? 'Anything it’s still asked to tell this device comes here. Turn them off, or choose “Tell me about rain and warnings” in the menu at the top to have them from here instead.' : 'Anything it’s still asked to tell this device comes here. Turn them off, or sign in to choose what you’re told of here instead.'}<Trouble of={doing.error} /></Card>;
}
const FEW = 3;
/** Nobody's signed in, so they're kept here and nowhere else: each opens its own weather, and they're offered to whoever comes in. */
function Here({ spots, theirs }: { spots: Spot[]; theirs: Spot[] }) {
  const [every, more] = useState(false), home = here.value.home, all = [...spots, ...theirs], off = (s: Spot) => { const was = here.peek(); if (home && alike(home, s)) makeHome(null); else dropPlace(s); say(`${s.name} isn’t saved any more`, () => setHere({ places: was.places, home: was.home })); };
  return <div><Label>Saved on this device</Label><Stack gap={3}><Rows>{(every ? all : all.slice(0, FEW)).map((s) => <Row key={`${s.lat},${s.lon},${s.name}`} lead={<Glyph name={home && alike(home, s) ? 'home' : 'pin'} />} title={s.name} detail={home && alike(home, s) ? 'Home' : undefined} href={spotHref({ lat: s.lat, lon: s.lon, label: s.name })} end={!theirs.includes(s) && <RoundButton glyph="close" label={`Take ${s.name} off your places`} onClick={() => off(s)} />} />)}</Rows>
    {!every && all.length > FEW && <Button kind="plain" label={`Show all ${all.length} places saved on this device`} onClick={() => more(true)}>{`Show all ${all.length}`}</Button>}<KeepPlaces these={!!spots.length} older={theirs.length} /></Stack></div>;
}
