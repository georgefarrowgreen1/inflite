// The one thing worth knowing about a place that isn't plain there, said the first day somebody new opens it. InFlite keeps which are still to be said
// (services/identity/src/store.ts), so one that's put away, or whose day is over, is gone from every device; and nobody who was here before there were any gets one.
import { signal } from '@preact/signals';
import type { ComponentChildren } from 'preact';
import { useEffect } from 'preact/hooks';
import type { Tip as Of } from '@inflite/contract';
import { Banner, Button } from '@inflite/ui';
import { kept, me, online } from '../data.ts';
import { changeYou } from './you.tsx';

/** Put away on this device, and whose they were: InFlite may not have heard yet. Null until that's been read. */
interface Away { whose: string; of: Of[] }
const AWAY = 'tips.away', away = signal<Away | null>(null), opened = new Set<string>();
const awayOf = (whose: string) => away.value?.whose === whose ? away.value.of : [];
let read: Promise<void> | undefined; const look = () => read ??= kept.get<Away>(AWAY).catch(() => undefined).then((was) => { away.value ??= was ?? { whose: '', of: [] }; });

const tell = (of: Of, is: 'opened' | 'away') => changeYou({ tip: { of, is } }).catch(() => {});
/** A place has been opened (`on`: once there's something in it to use), whatever part of it that was. The answer is whether its tip is still to be said. */
export function useOpened(of: Of, on = true): boolean {
  const who = me.value, whose = who?.account ?? '', waits = on && !!who?.tips?.includes(of) && online.value, known = !!away.value, gone = awayOf(whose).includes(of);
  useEffect(() => { if (waits) void look(); }, [waits]);
  // (told once a visit that it's been opened; and again that its tip was put away, if that never got there)
  useEffect(() => { if (!waits || !known) return; if (gone) return void tell(of, 'away'); const key = `${whose} ${of}`; if (!opened.has(key)) { opened.add(key); void tell(of, 'opened'); } }, [waits, known, gone]);
  return waits && known && !gone;
}
/** `quiet`: there's something more pressing on the screen, so it isn't said. The place has been opened all the same. */
export function Tip({ of, quiet, children }: { of: Of; quiet?: boolean; children: ComponentChildren }) {
  const say = useOpened(of); if (!say || quiet) return null;
  const put = () => {
    const whose = me.peek()!.account, next = { whose, of: [...awayOf(whose), of] }; away.value = next; void kept.set(AWAY, next).catch(() => {}); // (InFlite hears of it from useOpened)
    // (the button goes with it, so the cursor goes to what they were in)
    document.querySelector<HTMLElement>('#main')?.focus({ preventScroll: true });
  };
  return <Banner action={<Button onClick={put}>OK</Button>}>{children}</Banner>;
}
