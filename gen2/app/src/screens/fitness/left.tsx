// What the older Fitness left on this device, offered on the front page once their training's here: changes it never sent, and a ride that was
// paused and never saved. (One of Astra's is Astra's to go on with, so that's only said to be there.) What's there, and how each gets here, is
// ../../parts/fit/older.ts. Nothing's taken or sent until they say.
import { useEffect, useRef, useState } from 'preact/hooks';
import { Banner, Button, Line, Sheet, Stack, Text, say } from '@inflite/ui';
import { CallFailed, load, me, refresh } from '../../data.ts'; import { go } from '../../router.ts';
import { Trouble, useDoing } from '../../parts/doing.tsx'; import type { LeftHere } from '../../parts/fit/older.ts'; import { useNow } from '../../parts/now.ts'; import { dayAt, dayShort, dayName, distance, listOf } from '../../parts/words.ts';

const older = () => load.quietly(() => import('../../parts/fit/older.ts')), LATER = 'ifl2:fit-left', laterOn = () => { try { return localStorage.getItem(LATER); } catch { return null; } }, OPEN = 'It’s open in the older Fitness just now. Save it there, or close that first.';
/** "on 3 March", or "yesterday" */
const on = (day: string, today: string) => { const s = dayShort(day, today); return /^\d/.test(s) ? `on ${s}` : s; };
export function Left() {
  const [left, set] = useState<LeftHere | null>(null), [later, wait] = useState(laterOn), [sure, ask] = useState(false), doing = useDoing(), { today, zone } = useNow(), who = me.value?.account, here = useRef<string | undefined>(undefined);
  // (not knowing what's there isn't a fault of theirs to be told of: it's looked at again when they come back to this)
  const look = () => { const its = who; return older().then((o) => o.leftHere()).then((l) => { if (here.current === its) set(l); }, () => {}); };
  useEffect(() => { here.current = who; set(null); void look(); const back = () => { if (document.visibilityState === 'visible') void look(); }; document.addEventListener('visibilitychange', back); return () => { here.current = undefined; document.removeEventListener('visibilitychange', back); }; }, [who]);
  // (one that's open in the older recorder still is that one's)
  const c = left?.changes, r = left?.ride, kept = r && !r.on && later !== `${r.start} ${today}` ? r : null, ride = kept?.for === 'ride' ? kept : null, busy = !!doing.busy, does = <T,>(name: string, go: () => Promise<T>, done?: (got: T) => void) => { void doing.run(async () => { try { return await go(); } finally { await look(); } }, name).then((x) => { if (x.ok) done?.(x.got); }); };
  const use = () => does('use', async () => { try { await c!.send(); } finally { void refresh((n) => /^(fitness|plan|session|workouts)\./.test(n)); } }, () => say('They’re here now'));
  const save = () => does('save', async () => { const is = await (await older()).pausedRide(); if (is === 'waiting') throw new CallFailed('cannot', OPEN); return is; }, /* (another tab may have dealt with it a moment ago) */ (is) => { if (is === 'taken') say('Your ride is saved', () => go('/fitness/activities'), 'Look'); });
  const away = () => does('away', async () => { const o = await older(); if (!await o.leaveThere('ride') && (await o.leftHere()).ride) throw new CallFailed('cannot', OPEN); }, () => ask(false)), notNow = () => { const is = `${kept!.start} ${today}`; try { localStorage.setItem(LATER, is); } catch { /* storage is off: it's asked again */ } wait(is); };
  // (that it's open there is said only while it is; and once there's nothing to throw away, nothing's asked about it when it's back)
  const wrong = doing.error?.message === OPEN && !r?.on ? null : doing.error; useEffect(() => { if (!ride) ask(false); }, [!ride]);
  if (!c && !kept && !wrong) return null; const day = ride && dayAt(zone, ride.start), far = ride && ride.metres >= 100 ? distance(ride.metres) : '';
  return <Stack gap={3}>{c && <Banner action={<Line gap={2}><Button disabled={busy} onClick={use}>{doing.busy === 'use' ? 'Bringing them here' : 'Use them'}</Button><Button kind="plain" disabled={busy} onClick={() => does('leave', async () => { await (await older()).leaveThere('changes'); })}>Leave them</Button></Line>}>{`This device has changes the older Fitness never sent, from ${dayShort(dayAt(zone, c.at), today)}: ${listOf(c.parts)}.`}</Banner>}
    {ride && <Banner action={<Line gap={2}><Button disabled={busy} onClick={save}>{doing.busy === 'save' ? 'Saving it' : 'Save it'}</Button><Button kind="plain" disabled={busy} onClick={notNow}>Not now</Button><Button kind="plain" disabled={busy} onClick={() => ask(true)}>Throw it away</Button></Line>}>{far ? `A ride in the older Fitness wasn’t saved: ${far} ${on(day!, today)}.` : `A ride in the older Fitness ${on(day!, today)} wasn’t saved.`}</Banner>}
    {kept?.for === 'astra' && <Banner action={<Line gap={2}><Button href="/astra">Open Astra</Button><Button kind="plain" onClick={notNow}>Not now</Button></Line>}>A ride in Astra is paused on this device.</Banner>}
    {!(sure && ride) && <Trouble of={wrong} />}
    {sure && ride && <Sheet title="Throw this ride away?" onClose={() => ask(false)} footer={<><Trouble of={wrong} /><Button onClick={() => ask(false)}>Keep it</Button><Button kind="bad" disabled={busy} onClick={away}>{doing.busy === 'away' ? 'Throwing it away' : 'Throw it away'}</Button></>}><Text>{`${far ? `${far}, ` : ''}${dayName(day!, today)}. It’s only on this device, so it can’t be got back.`}</Text></Sheet>}</Stack>;
}
