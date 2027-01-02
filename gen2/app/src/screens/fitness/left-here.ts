// What the older Fitness left on this device, and what can be done with it: for the front page on the web (left.tsx) and the app's own (../../native/fitness.tsx). What's there, and how each gets here, is ../../parts/fit/older.ts. Nothing's taken or sent until they say.
import { useEffect, useRef, useState } from 'preact/hooks';
import { say } from '@inflite/ui';
import { CallFailed, load, me, refresh } from '../../data.ts'; import { go } from '../../router.ts';
import { useDoing } from '../../parts/doing.tsx'; import type { LeftHere } from '../../parts/fit/older.ts'; import { useNow } from '../../parts/now.ts';

const older = () => load.quietly(() => import('../../parts/fit/older.ts')), LATER = 'ifl2:fit-left', laterOn = () => { try { return localStorage.getItem(LATER); } catch { return null; } }, OPEN = 'It’s open in the older Fitness just now. Save it there, or close that first.';
/** `wanted`: an app that says it some other way asks for nothing. */
export function useLeft(wanted = true) {
  const [left, set] = useState<LeftHere | null>(null), [later, wait] = useState(laterOn), [sure, ask] = useState(false), doing = useDoing(), { today, zone } = useNow(), who = me.value?.account, here = useRef<string | undefined>(undefined);
  // (not knowing what's there isn't a fault of theirs to be told of: it's looked at again when they come back to this)
  const look = () => { const its = who; return older().then((o) => o.leftHere()).then((l) => { if (here.current === its) set(l); }, () => {}); };
  useEffect(() => { if (!wanted) return; here.current = who; set(null); void look(); const back = () => { if (document.visibilityState === 'visible') void look(); }; document.addEventListener('visibilitychange', back); return () => { here.current = undefined; document.removeEventListener('visibilitychange', back); }; }, [who, wanted]);
  // (one that's open in the older recorder still is that one's)
  const c = left?.changes, r = left?.ride, kept = r && !r.on && later !== `${r.start} ${today}` ? r : null, ride = kept?.for === 'ride' ? kept : null, busy = !!doing.busy, does = <T,>(name: string, go: () => Promise<T>, done?: (got: T) => void) => { void doing.run(async () => { try { return await go(); } finally { await look(); } }, name).then((x) => { if (x.ok) done?.(x.got); }); };
  const use = () => does('use', async () => { try { await c!.send(); } finally { void refresh((n) => /^(fitness|plan|session|workouts)\./.test(n)); } }, () => say('They’re here now'));
  const save = () => does('save', async () => { const is = await (await older()).pausedRide(); if (is === 'waiting') throw new CallFailed('cannot', OPEN); return is; }, /* (another tab may have dealt with it a moment ago) */ (is) => { if (is === 'taken') say('Your ride is saved', () => go('/fitness/activities'), 'Look'); });
  const away = () => does('away', async () => { const o = await older(); if (!await o.leaveThere('ride') && (await o.leftHere()).ride) throw new CallFailed('cannot', OPEN); }, () => ask(false)), notNow = () => { const is = `${kept!.start} ${today}`; try { localStorage.setItem(LATER, is); } catch { /* storage is off: it's asked again */ } wait(is); };
  // (that it's open there is said only while it is; and once there's nothing to throw away, nothing's asked about it when it's back)
  const wrong = doing.error?.message === OPEN && !r?.on ? null : doing.error; useEffect(() => { if (!ride) ask(false); }, [!ride]);
  return { c, ride, kept, busy, doing, sure: sure && !!ride, ask, wrong, use, leave: () => does('leave', async () => { await (await older()).leaveThere('changes'); }), save, away, notNow, today, zone };
}
