// What the status page says, for whatever shows it: asked again each minute while it's looked at, and whenever the connection or the person is back.
import { useEffect, useRef, useState } from 'preact/hooks';
import { call, online } from '../data.ts';
import { askStatus, type Standing } from './known.ts';

/** `is`: what it says; null when it can't be reached, undefined until that's known. `up`: this device has a connection, as far as it knows. `again` asks now. */
export function useStanding(most?: number): { is: Standing | null | undefined; up: boolean; looking: boolean; again: () => void } {
  const [is, set] = useState<Standing | null | undefined>(undefined), [up, setUp] = useState(navigator.onLine !== false), [looking, setLooking] = useState(false), ask = useRef<(again?: boolean) => void>(() => {});
  useEffect(() => {
    let on = true, got = Date.now(), timer: ReturnType<typeof setTimeout> | undefined;
    const look = async (again = false) => {
      clearTimeout(timer); const net = navigator.onLine !== false; setUp(net); if (document.visibilityState !== 'visible') return; if (!net) { set(undefined); setLooking(false); return; }
      // (what was said before this was put away for a while isn't how it is now)
      if (Date.now() - got > 5 * 60e3) set(undefined); setLooking(true); const now = await askStatus({ again, most }); if (!on) return;
      // (whether InFlite answers is only known from the last thing asked of it, and where nothing else asks, that would never be put right)
      if (!now || !online.peek()) void call('me.get').catch(() => {});
      set(navigator.onLine === false ? undefined : now); got = Date.now(); setLooking(false); clearTimeout(timer); timer = setTimeout(() => { void look(true); }, 60e3);
    }, turn = () => { void look(true); }, seen = () => { void look(); };
    ask.current = (again) => { void look(again); }; seen(); addEventListener('online', turn); addEventListener('offline', turn); document.addEventListener('visibilitychange', seen);
    return () => { on = false; clearTimeout(timer); removeEventListener('online', turn); removeEventListener('offline', turn); document.removeEventListener('visibilitychange', seen); };
  }, [most]);
  return { is, up, looking, again: () => ask.current(true) };
}
