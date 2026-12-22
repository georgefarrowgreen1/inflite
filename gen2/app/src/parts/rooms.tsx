// A place that has screens of its own, as Fitness and Astra do: each is fetched when it's first wanted, and where the place
// itself lives, here or still in the older InFlite, is asked once for all of them.
import type { ComponentChildren, ComponentType } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { signal } from '@preact/signals';
import { Button, Empty, Stack, Title, Waiting } from '@inflite/ui';
import { addressOf, me, online, useRoute, type CallFailed, type Read } from '../data.ts';
import { at, go, type ScreenProps } from '../router.ts';
import { holding } from './hold.ts';
import { homeOf, type Lives } from './home.ts';

/** Null hasn't been made yet, as in the shell. */
export type Room = ComponentType<ScreenProps> | null;
export type Fetch = () => Promise<{ default: Room }>;
const had = new Map<Fetch, Room>(), lost = signal<ReadonlySet<Fetch>>(new Set()), arrived = signal(0);
async function fetchRoom(of: Fetch) {
  if (had.has(of)) return;
  try { had.set(of, (await of()).default); if (lost.peek().has(of)) lost.value = new Set([...lost.peek()].filter((x) => x !== of)); arrived.value++; } catch { lost.value = new Set([...lost.peek(), of]); }
}
/** One of them: `room` is undefined while it's on its way, or when it couldn't be fetched (`lost`). `null` asks for nothing. */
export function useRoom(of: Fetch | null): { room: Room | undefined; lost: boolean; again: () => void } {
  arrived.value; useEffect(() => { if (of) void fetchRoom(of); }, [of]);
  return { room: of ? had.get(of) : undefined, lost: !!of && lost.value.has(of) && !had.has(of), again: () => { if (of) void fetchRoom(of); } };
}
/** What's there until a room is, said as the shell says it. */
export function Opening({ pane, room, children }: { pane: boolean; room?: { lost: boolean; again: () => void }; /** why it can't be, when that's known */ children?: ComponentChildren }) {
  const inside = children ? children : !room?.lost ? <Waiting lines={pane ? undefined : 4} /> : <Empty title={online.value ? 'This screen couldn’t be opened' : 'You’re offline'} action={<Button onClick={room.again}>Try again</Button>}>{online.value ? 'InFlite may have just been updated. Try again, or close it and open it again.' : 'This screen hasn’t been opened on this device before. Connect once and it’ll be here after that.'}</Empty>;
  return pane ? inside : <Stack><Title title={at.value.list.title} />{inside}</Stack>;
}
/** An address whose screen is somewhere else now: there, in its place, so that Back doesn't come here again. */
export function Sent({ to, pane }: { to: string; pane: boolean }) { useEffect(() => go(to, { replace: true }), [to]); return <Opening pane={pane} />; }

/* ---- where a place lives ---- */
export interface Home { /** null while it isn't known */ is: 'here' | 'older' | null; /** why it couldn't be found out */ error: CallFailed | null; again: () => void }
const last = new Map<string, { who: string; is: 'here' | 'older' }>();
/** The older recorder, Fitness's or Astra's, has a lock of its own for as long as it's open. It's in a frame, so this is all there is to tell by. */
const olderRide = async () => { try { return !!(await navigator.locks.query()).held?.some((l) => l.name?.startsWith('fitness:ride:')); } catch { return false; } };
/** `name`: the route whose answer says it. What someone's in the middle of recording isn't pulled from under them: until that's done it's where it was. */
export function useHome(name: 'fitness.get' | 'astra.home'): Home {
  const there = answers(name), of = useRoute(name as Asked, there ? {} : null, { fresh: 60e3 }) as unknown as Read<Lives>, who = me.value?.account ?? '', was = last.get(name), is = there ? homeOf(of) : 'older', mine = was?.who === who ? was.is : null, leaving = mine === 'older' && is === 'here', [free, allow] = useState(false), still = mine && (holding.value || leaving && !free) ? mine : is;
  useEffect(() => { if (!leaving) return; let look: ReturnType<typeof setTimeout> | undefined, on = true; const see = async () => { const busy = await olderRide(); if (!on) return; if (busy) look = setTimeout(see, 2000); else allow(true); }; void see(); return () => { on = false; clearTimeout(look); allow(false); }; }, [leaving]);
  useEffect(() => { if (still) last.set(name, { who, is: still }); }, [still, who]); return { is: still, error: of.error, again: () => { void of.refresh(); } };
}
/** (one that's only just been written may not be answered yet: then nothing has moved) */
type Asked = 'me.get'; const answers = (name: string) => { try { addressOf(name as Asked); return true; } catch { return false; } };
