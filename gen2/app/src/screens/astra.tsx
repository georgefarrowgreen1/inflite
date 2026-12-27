// Astra's door. Its screens are in ./astra/. While someone's Astra is still in the older InFlite they ride in that one, in its
// frame, until it can move here: then that's offered first, whichever of the new addresses they came by.
import { useEffect, useRef, useState } from 'preact/hooks'; import { signal } from '@preact/signals';
import { Button, Checklist, Door, Line, Stack, Text, Title } from '@inflite/ui';
import { call, confirmThen, load, me, online, refresh, useRoute } from '../data.ts'; import type { ScreenProps } from '../router.ts';
import { Me } from '../parts/me.tsx'; import { actOf, firstOf, needsYou, safeSaid, stepsOf, type Move } from '../parts/moved.ts';
import { Opening, Sent, useFree, useHome, useRoom, type Fetch } from '../parts/rooms.tsx'; import { Failed, NeedsConnection } from '../parts/state.tsx'; import { Trouble, useDoing } from '../parts/doing.tsx';
import { useOpened } from '../parts/tip.tsx'; import { files } from './astra/files.ts';

const OLDER: Fetch = () => load.quietly(() => import('./fitness/older/fitness.tsx')), FRONT: Fetch = () => load.quietly(() => import('./astra/home.tsx')), ride: Fetch = () => load.quietly(() => import('./astra/ride.tsx'));
/** By what the address says it `is` (router.ts). */
const ROOMS: Record<string, Fetch> = { ride, garage: ride, events: () => load.quietly(() => import('./astra/events.tsx')), event: () => load.quietly(() => import('./astra/event.tsx')), times: () => load.quietly(() => import('./astra/times.tsx')), phone: () => load.quietly(() => import('./astra/phone.tsx')), mac: () => load.quietly(() => import('./astra/mac.tsx')) };
/** Whoever has said Not now, or that they'll ride in the older one meanwhile: until InFlite's opened again. Settings, From the older InFlite, has it too. */
const later = signal<string | null>(null), notNow = () => { later.value = me.peek()?.account ?? null; };
/** Where they were going before it had moved. Only ever one of Astra's own. */
const onward = (to: string | undefined) => { if (!to || !/^\/astra\/[^/\\]/.test(to)) return null; const u = new URL(to, location.origin); return u.pathname.startsWith('/astra/') ? u.pathname + u.search : null; };

/** Whoever has nothing in the older one has it here from the first time they open it, and only this door says that they have. InFlite answers for everyone else that it's still there, as it does for all until its owner opens Astra. */
const asked = new Map<string, number>(), FRESH = 60e3, WAIT = 6e3;
/** True while that's being found out: never for long, and never with no connection, when the older one's as good as it was. It's asked again a minute on, which is for whoever calls this to wait for or not. */
function useOpening(old: boolean): boolean {
  const who = me.value?.account ?? '', [, seen] = useState(0), ask = old && online.value && !(Date.now() - (asked.get(who) ?? 0) < FRESH);
  useEffect(() => {
    if (!ask) return; let on = true; const over = () => { asked.set(who, Date.now()); if (on) seen((n) => n + 1); }, late = setTimeout(over, WAIT);
    // (an answer that comes late still counts: the page changes to the new one, once nothing's being ridden in the older)
    void call('astra.open').then(async ({ home }) => { if (home === 'here') await refresh((n) => n === 'astra.home' || n === 'fitness.get' || n === 'moves.list'); }).catch(() => {}).finally(() => { clearTimeout(late); over(); });
    return () => { on = false; clearTimeout(late); };
  }, [ask, who]);
  return ask;
}

export default function Astra(p: ScreenProps) {
  const { is } = p.params, who = me.value?.account ?? '', home = useHome('astra.home'), here = home.is === 'here', old = home.is === 'older', room = useRoom(here ? is ? ROOMS[is]! : FRONT : null);
  const moves = useRoute('moves.list', old ? {} : null, { fresh: 60e3 }), of = moves.data?.moves.find((m) => m.id === 'astra'), wants = old && of && of.state !== 'returning' && !(later.value === who && of.state !== 'moved') ? of : null;
  // What's on this screen for them already, which nothing that's only being asked takes away: the older one may have a ride going in it, and so what there'd be in its place waits for that as well
  const shown = useRef<{ who: string; frame: boolean } | null>(null), was = shown.current?.who === who && old ? shown.current : null, asking = useOpening(old), wait = !was && (asking || old && moves.waiting), free = useFree(!!was?.frame && !!wants), move = was?.frame && !free ? null : wants, older = useRoom(old && !wait && !move ? OLDER : null);
  useOpened('astra', here && !!is);
  // (with no connection there's nothing on it yet, so that whoever's new still has only the new one once there is)
  shown.current = old && !wait && (was || online.value) ? { who, frame: !move && !!older.room } : null;
  // (the move's own answer is what says it's here now, a moment before the rest of Astra's does)
  const moved = of?.state === 'moved'; useEffect(() => { if (moved) void refresh((n) => n === 'astra.home'); }, [moved]);
  if (!home.is) return <Opening pane={p.pane}>{home.error && <Failed error={home.error} what="Astra" onRetry={home.again} />}</Opening>;
  if (here) {
    const next = !is && onward(p.query.next); if (next) return <Sent to={next} pane={p.pane} />;
    return room.room ? <room.room {...p} /> : <Opening pane={p.pane} room={room} />;
  }
  if (wait) return <Opening pane={p.pane} />;
  if (is) return <Sent to={move ? `/astra?next=${encodeURIComponent(location.pathname + location.search)}` : '/astra'} pane={p.pane} />;
  return move ? <Bring of={move} /> : older.room ? <older.room {...p} params={{ rest: 'astra' }} /> : <Opening pane={p.pane} room={older} />;
}

function Bring({ of: m }: { of: Move }) {
  const doing = useDoing(), off = !!doing.busy || !online.value, title = <Title title="Astra" end={<Me />} />;
  const start = () => { void doing.run(async () => { await confirmThen(() => call('moves.start', { params: { id: 'astra' }, body: {} })); await refresh((n) => n === 'moves.list' || n === 'astra.home'); }); };
  // (its rides are kept in Fitness, so that has to be here before it: begun any sooner, it would only wait)
  const first = firstOf(m)[0];
  if (m.state === 'offered') return <Stack gap={4}>{title}<Door src={files?.coast} title="Astra has a new home" detail={first ? first.detail : 'Your garage, your road and your best times come with you, and the older one stays as it is.'}
    actions={<>{first ? <Button kind="go" href="/settings/moved">See what’s ready to move</Button> : <Button kind="go" disabled={off} onClick={start}>{doing.busy ? 'Bringing it here' : 'Bring it here'}</Button>}<Button disabled={!!doing.busy} onClick={notNow}>Not now</Button></>} /><Trouble of={doing.error} /><NeedsConnection>Connect to bring it here.</NeedsConnection></Stack>;
  const stuck = needsYou(m), again = actOf(m) === 'again', held = stuck || m.state === 'waiting' && m.parts.some((p) => p.note);
  return <Stack gap={4}>{title}<Checklist title={m.state === 'moved' ? 'Astra’s here' : stuck ? 'Bringing Astra here needs a look' : 'Bringing Astra here'} detail={held || m.state === 'moved' ? undefined : 'It only takes a moment. You can close this, and it carries on by itself.'} items={stepsOf(m)} action={again && <Button kind="go" disabled={off} onClick={start}>{doing.busy ? 'Trying again' : 'Try again'}</Button>} />
    {again && <Text tone="mut">{safeSaid(m)}</Text>}{held && <Line gap={2}><Button onClick={notNow}>Use the older one for now</Button>{stuck && <Button kind="plain" href="/settings/moved">More in Settings</Button>}</Line>}<Trouble of={doing.error} /><NeedsConnection /></Stack>;
}
