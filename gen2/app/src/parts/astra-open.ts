// Whoever has nothing in the older Astra has it here from the first time they open it, and only this door says that they have. InFlite answers for everyone else that it's still there, as it does for all until its owner opens Astra.
// Astra's own screen asks (../screens/astra.tsx), and so does the app's page that's over it (../native/older-page.tsx): it's one question between them.
import { useEffect, useState } from 'preact/hooks';
import { call, me, online, refresh } from '../data.ts';

const asked = new Map<string, number>(), going = new Map<string, Promise<void>>(), FRESH = 60e3, WAIT = 6e3;
function open(who: string): Promise<void> {
  const on = going.get(who); if (on) return on;
  // (an answer that comes late still counts: the page changes to the new one, once nothing's being ridden in the older)
  const it = call('astra.open').then(async ({ home }) => { if (home === 'here') await refresh((n) => n === 'astra.home' || n === 'fitness.get' || n === 'moves.list'); }).catch(() => {}).finally(() => { going.delete(who); }); going.set(who, it); return it;
}
/** `asking`: true while that's being found out: never for long, and never with no connection, when the older one's as good as it was. It's asked again a minute on, which is for whoever calls this to wait for or not. `again`: now. */
export function useOpening(old: boolean): { asking: boolean; again: () => void } {
  const who = me.value?.account ?? '', [, seen] = useState(0), ask = old && online.value && !(Date.now() - (asked.get(who) ?? 0) < FRESH);
  useEffect(() => {
    if (!ask) return; let on = true; const over = () => { asked.set(who, Date.now()); if (on) seen((n) => n + 1); }, late = setTimeout(over, WAIT);
    void open(who).then(() => { clearTimeout(late); over(); });
    return () => { on = false; clearTimeout(late); };
  }, [ask, who]);
  return { asking: ask, again: () => { asked.delete(who); seen((n) => n + 1); } };
}
