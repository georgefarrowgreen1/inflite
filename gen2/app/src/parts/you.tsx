// Changing what InFlite knows about the person themselves, and whether this device is notified. For joining and settings.
import { useEffect, useRef, useState } from 'preact/hooks';
import { Banner, Button, Card, Field, Line, Row, Rows, Stack, Switch, Text, say } from '@inflite/ui';
import type { BodyOf } from '@inflite/contract';
import { call, kept, load, me, online, refresh, useRoute } from '../data.ts';
import { ALONE } from '../alone.ts';
import { Trouble, useDoing, useLatest, type Doing } from './doing.tsx';
import type { Notifying } from '../notices.ts';
import { inApp, usePhone } from './in-app.ts';
import { NeedsConnection } from './state.tsx';
import { stands, stillYou } from './still-you.ts';

/** Saves a change to the account, and shows it everywhere at once. */
export async function changeYou(body: BodyOf<'me.change'>): Promise<void> { await stillYou(await call('me.change', { body })); }

const notices = () => load(() => import('../notices.ts'));
/** How notifications stand on this device; null until that's known. `turn` gives how they stand then; turned on where they're on already, it begins again. */
export function useNotifying(): { state: Notifying | null; turn(on: boolean): Promise<Notifying> } {
  const state = stands.value, set = (now: Notifying) => { stands.value = now; }, look = async () => { const now = await (await load.quietly(() => import('../notices.ts'))).notifying(); set(now); return now; };
  // (they may have been to the browser's own settings, or the phone's, and come back)
  useEffect(() => { const again = () => { if (document.visibilityState !== 'hidden') look().catch(() => {}); }, app = inApp(); again(); document.addEventListener('visibilitychange', again); if (app) addEventListener('inflite:native', again); return () => { document.removeEventListener('visibilitychange', again); if (app) removeEventListener('inflite:native', again); }; }, []);
  return { state, async turn(on) { const n = await notices(); let now: Notifying; if (on) try { set(now = await n.notify(stands.peek() === 'on')); } catch (e) { /* (the older Weather's may have ended) */ if (ALONE) await look().catch(() => {}); throw e; } else { await n.stopNotifying(); now = await look(); } void refresh((name) => name === 'push.list'); return now; } };
}
const NOTIFYING: Record<Notifying, string> = {
  on: 'On. Reminders, the morning summary and anything waiting for you come here.', off: 'Off. Your browser will ask you to allow it.', lost: 'Off. This browser stopped them by itself. Turn them on again.',
  blocked: 'Turned off in this browser’s settings. Allow notifications for this address there, then come back.', install: 'On an iPhone or iPad, add InFlite to your Home Screen first: choose Share, then Add to Home Screen, and open it from there.', cannot: 'This browser can’t show notifications. Try your phone.',
  refused: 'Turned off for InFlite in this iPhone’s Settings. Allow them there, then come back.', soon: 'Notifications in the app aren’t set up yet. Your other devices can still have them.', older: 'The older Weather may still tell this device.',
};
export const notifyingSaid = (state: Notifying): string => state === 'off' && inApp() ? 'Off. This iPhone will ask you to allow it.' : NOTIFYING[state];
const HERE = 'Notifications on this device';
export function ThisDevice({ of }: { of: ReturnType<typeof useNotifying> }) {
  const { state, turn } = of, doing = useDoing(), phone = usePhone(); if (state === 'older') return <ByOlder turn={turn} doing={doing} />; if (!state) return <Rows><Row title={HERE} detail="Looking at this device" /></Rows>;
  return <Stack gap={2}><Rows><Row wrap title={HERE} detail={notifyingSaid(state)} end={state === 'on' || state === 'off' || state === 'lost' ? <Switch label={HERE} on={doing.busy ? doing.busy === 'on' : state === 'on'} onChange={(on) => { void doing.run(() => turn(on), on ? 'on' : 'off'); }} /> : undefined} /></Rows>{state === 'refused' && phone && <phone.PhoneSettings />}<Trouble of={doing.error} /></Stack>;
}
/** At Weather's own address, while the older Weather has the one address this browser can be told things at. What would stop is said first, and until that's known it can't be asked for. `doing` is ThisDevice's, which has what went wrong to say once this has gone. */
function ByOlder({ turn, doing }: Pick<ReturnType<typeof useNotifying>, 'turn'> & { doing: Doing }) {
  const [is, set] = useState<{ said: string; lost: string; another: boolean } | null>(null), yes = online.value, nth = useRef(0), older = () => load.quietly(() => import('../left/weather.ts')), look = () => { const n = ++nth.current; void older().then((w) => w.saysHere()).then((x) => { if (n === nth.current) set(x); }, () => {}); };
  // (what's chosen here and not told of is said too, and the switches for that are in the same sheet)
  const on = useRoute('weather.choices', {}, { fresh: 60e3 }).data?.choices, chosen = on && JSON.stringify([on.rain, on.warn]); useEffect(() => { if (yes) look(); }, [yes, chosen]);
  // (what they've been told would be lost is all that is: anything more is said first, and asked again)
  const here = () => void doing.run(async () => { (await older()).agree(is!.lost); await turn(true); }).then((r) => { if (!r.ok) look(); }), off = () => void doing.run(async () => { const n = await notices(); await n.olderStops(); stands.value = await n.notifying(); say('This device won’t be told any more'); });
  return <Stack gap={2}><Banner action={<Line gap={2}><Button disabled={!is || !!doing.busy} onClick={here}>Tell me here instead</Button>{is?.another && <Button kind="plain" disabled={!!doing.busy} onClick={off}>Turn them off</Button>}</Line>}>{is?.said ?? notifyingSaid('older')}</Banner><Trouble of={doing.error} /></Stack>;
}
/** One of this device's own small things (`kept`), and changing it. Undefined until it's known. */
export function useKept<T>(name: string): [T | null | undefined, (v: T | null) => void] {
  const [v, set] = useState<T | null | undefined>(undefined); useEffect(() => { let on = true; kept.get<T>(name).catch(() => null).then((x) => { if (on) set(x ?? null); }); return () => { on = false; }; }, [name]);
  return [v, (x) => { set(x); void kept.set(name, x).catch(() => {}); }];
}
// (switches show what's been chosen while it's being saved, and go back if it couldn't be)
/** The morning summary: whether there is one, and when. */
export function Morning({ notifying }: { notifying: ReturnType<typeof useNotifying> }) {
  const on = me.value?.morning ?? null, [time, set] = useState(on ?? '07:15'), doing = useDoing(); useEffect(() => { if (on) set(on); }, [on]);
  // (turned on and straight off again, it's off: what's chosen while the last is being saved isn't lost)
  const turned = useLatest<{ at: string | null }>(async ({ at }) => {
    // (asked from the same tap, or a browser won't show its question)
    if (at && !me.peek()?.morning) await wanting(notifying); await changeYou({ morning: at });
  }), save = (at: string) => doing.run(() => changeYou({ morning: at }));
  return <Stack gap={3}><Rows><Row wrap title="Morning summary" detail="Your day in a few lines: the weather, what’s on, and what’s waiting for you." end={<Switch label="Morning summary" on={turned.shown ? !!turned.shown.at : !!on} onChange={(v) => turned.put({ at: v ? time || '07:15' : null })} />} /></Rows>
    {on && <Field label="Send it at" type="time" data-kept={time === on || undefined} value={time} onInput={set} error={doing.error?.field === 'morning' ? doing.error.message : undefined} onEnter={() => { if (time && time !== on) void save(time); }} />}
    {on && time && time !== on && <Line><Button disabled={!!doing.busy} onClick={() => { void save(time); }}>{`Change it to ${time}`}</Button></Line>}
    {on && notifying.state && notifying.state !== 'on' && <Text size={2} tone="mut">It comes as a notification, so it needs notifications on at least one of your devices.</Text>}
    <Trouble of={turned.error} /><Trouble of={doing.error} but={on ? ['morning'] : []} /><OlderMorning on={!!on} notifying={notifying} /><NeedsConnection /></Stack>;
}
/** Turned on here first, when what's being asked for comes as a notification. Whether or not that works, what was asked for goes on. */
const wanting = async (n: ReturnType<typeof useNotifying>) => { if (n.state === 'off' || n.state === 'lost') await n.turn(true).catch(() => {}); };
const THEIRS = { today: 'a morning summary', weather: 'its weather briefing', fitness: 'its training reminder' };
/** The one the older InFlite sends, so that there are never two by surprise: having it from here, or from there again. */
function OlderMorning({ on, notifying }: { on: boolean; notifying: ReturnType<typeof useNotifying> }) {
  const who = me.value, has = !!who?.has.gen1 && who.role !== 'guest' && who.has.older !== 'gone', { data, error } = useRoute('notices.older', has ? {} : null, { fresh: 60e3 }), doing = useDoing(), [both, keepBoth] = useKept<boolean>('notices.both'), it = data?.morning, lost = has && !it && !!error && error.code !== 'offline';
  // (somebody new, with nothing in the older one, has never heard of it: its not answering is nothing to them)
  const moves = useRoute('moves.list', lost && !who.has.older ? {} : null, { fresh: 60e3 }).data?.moves;
  // (looked at again even when it couldn't be done: ours may be on by then, with theirs not known to be off)
  const change = (bring: boolean) => void doing.run(async () => { if (bring) await wanting(notifying); try { await call(bring ? 'morning.bring' : 'morning.leave'); keepBoth(null); } finally { await call('me.get').then(stillYou).catch(() => {}); await refresh((n) => n === 'notices.older'); } }).then((r) => { if (r.ok) say(bring ? 'Your morning summary comes from here now' : 'Your morning summary comes from the older InFlite again'); });
  if (!has || both === undefined) return null; if (!it) return lost && (who.has.older || moves?.length) ? <Text size={2} tone="mut">The older InFlite didn’t answer. If it sends you a morning summary as well, that can’t be shown just now.</Text> : null;
  const shut = !!doing.busy || !online.value, trouble = <Trouble of={doing.error} />;
  if (it.brought) return <Stack gap={2}><Text size={2} tone="mut">{on ? 'Your morning summary comes from here now, and not from the older InFlite.' : 'The older InFlite’s is off too, so you have no morning summary.'}</Text>{!it.self && <Line><Button kind="plain" disabled={shut} onClick={() => change(false)}>{doing.busy ? 'Going back' : 'Go back to the older one'}</Button></Line>}{trouble}</Stack>;
  const said = !on && it.from === 'today' ? `Your morning summary comes from the older InFlite, at ${it.at}` : `The older InFlite sends you ${THEIRS[it.from]}${on ? ' as well,' : ''} at ${it.at}`, more = [!on && it.from !== 'today' && 'Here, it’s part of your morning summary.', it.email && 'If you bring it here, its email stops as well.'].filter(Boolean).join(' ');
  // (it has to be here: nothing's to be pressed, and there's no keeping both)
  if (it.self) return <Text size={2} tone="mut">{`${said}. It comes from here by itself${notifying.state === 'on' ? ' soon' : ', once notifications are on here'}.${it.email ? ' Its email stops then.' : ''}`}</Text>;
  const bring = <Button disabled={shut} onClick={() => change(true)}>{doing.busy ? 'Bringing it' : 'Bring it here'}</Button>;
  return on && both ? <Stack gap={2}><Text size={2} tone="mut">{`${said}.`}</Text><Line>{bring}</Line>{trouble}</Stack>
    : <Card title={said} actions={<>{bring}{on && <Button kind="plain" onClick={() => keepBoth(true)}>Keep both</Button>}</>}>{(more || doing.error) && <Stack gap={2}>{more && <Text size={2}>{more}</Text>}{trouble}</Stack>}</Card>;
}
