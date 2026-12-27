// What's been opened on Day, and what's been shut: as they left it, for as long as it's that day. Only this device's: what's worth having open on a computer isn't on a phone.
import { signal } from '@preact/signals';
import { useLayoutEffect } from 'preact/hooks';
import { kept, me } from '../data.ts';

interface Left { whose?: string; day?: string; is: Record<string, boolean> }
const NAME = 'day.folds', left = signal<Left>({ is: {} });
/** `is` is undefined for one they haven't touched. `ready`: whether it's known yet, so that nothing's drawn shut and then opens. */
export function useFolds(day: string): { ready: boolean; is(id: string): boolean | undefined; set(id: string, open: boolean): void } {
  const whose = me.value?.account, at = left.value, ready = at.whose === whose && at.day === day;
  useLayoutEffect(() => { if (ready) return; let on = true; void kept.get<Left>(NAME).catch(() => undefined).then((k) => { if (on) left.value = { whose, day, is: k?.day === day ? k.is : {} }; }); return () => { on = false; }; }, [ready, whose, day]);
  return { ready, is: (id) => ready ? at.is[id] : undefined, set(id, open) { const is = { ...left.peek().is, [id]: open }; left.value = { whose, day, is }; void kept.set(NAME, { day, is }).catch(() => {}); } };
}
