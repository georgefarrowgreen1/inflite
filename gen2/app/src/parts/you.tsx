// Changing what InFlite knows about the person themselves, and whether this device is notified. For joining and settings.
import { useEffect, useState } from 'preact/hooks';
import { Button, Field, Line, Row, Rows, Stack, Switch, Text } from '@inflite/ui';
import type { BodyOf } from '@inflite/contract';
import { call, load, me, signedIn } from '../data.ts';
import { Trouble, useDoing } from './doing.tsx';
import type { Notifying } from '../session.ts';
import { inApp, usePhone } from './in-app.ts';
import { NeedsConnection } from './state.tsx';

/** Saves a change to the account, and shows it everywhere at once. */
export async function changeYou(body: BodyOf<'me.change'>): Promise<void> { await signedIn(await call('me.change', { body })); }

const session = () => load(() => import('../session.ts'));
/** How notifications stand on this device; null until that's known. */
export function useNotifying(): { state: Notifying | null; turn(on: boolean): Promise<void> } {
  const [state, set] = useState<Notifying | null>(null), look = async () => set(await (await load.quietly(() => import('../session.ts'))).notifying()); useEffect(() => { const again = () => { look().catch(() => {}); }; again(); if (!inApp()) return; addEventListener('inflite:native', again); return () => removeEventListener('inflite:native', again); }, []);
  return { state, async turn(on) { const s = await session(); if (on) set(await s.notify()); else { await s.stopNotifying(); await look(); } } };
}
const NOTIFYING: Record<Notifying, string> = {
  on: 'On. Reminders, the morning summary and anything waiting for you come here.', off: 'Off. Your browser will ask you to allow it.',
  blocked: 'Turned off in this browser’s settings. Allow notifications for this address there, then come back.', install: 'On an iPhone or iPad, add InFlite to your Home Screen first: choose Share, then Add to Home Screen, and open it from there.', cannot: 'This browser can’t show notifications. Try your phone.',
  refused: 'Turned off for InFlite in this iPhone’s Settings. Allow them there, then come back.', soon: 'Notifications in the app aren’t set up yet. Your other devices can still have them.',
};
export function ThisDevice({ of }: { of: ReturnType<typeof useNotifying> }) {
  const { state, turn } = of, doing = useDoing(), phone = usePhone(); if (!state) return null;
  return <Stack gap={2}><Rows><Row wrap title="Notifications on this device" detail={state === 'off' && inApp() ? 'Off. This iPhone will ask you to allow it.' : NOTIFYING[state]} end={state === 'on' || state === 'off' ? <Switch label="Notifications on this device" on={doing.busy ? doing.busy === 'on' : state === 'on'} onChange={(on) => { void doing.run(() => turn(on), on ? 'on' : 'off'); }} /> : undefined} /></Rows>{state === 'refused' && phone && <phone.PhoneSettings />}<Trouble of={doing.error} /></Stack>;
}
// (switches show what's been chosen while it's being saved, and go back if it couldn't be)
/** The morning summary: whether there is one, and when. */
export function Morning({ notifying }: { notifying: ReturnType<typeof useNotifying> }) {
  const on = me.value?.morning ?? null, [time, set] = useState(on ?? '07:15'), doing = useDoing(); useEffect(() => { if (on) set(on); }, [on]);
  const save = (to: string | null) => doing.run(async () => {
    // (asked from the same tap, or a browser won't show its question)
    if (to && !on && notifying.state === 'off') await notifying.turn(true).catch(() => {}); await changeYou({ morning: to });
  }, to ? 'on' : 'off');
  return <Stack gap={3}><Rows><Row wrap title="Morning summary" detail="Your day in a few lines: the weather, what’s on, and what’s waiting for you." end={<Switch label="Morning summary" on={doing.busy ? doing.busy === 'on' : !!on} onChange={(v) => { void save(v ? time || '07:15' : null); }} />} /></Rows>
    {on && <Field label="Send it at" type="time" data-kept={time === on || undefined} value={time} onInput={set} error={doing.error?.field === 'morning' ? doing.error.message : undefined} onEnter={() => { if (time && time !== on) void save(time); }} />}
    {on && time && time !== on && <Line><Button disabled={!!doing.busy} onClick={() => { void save(time); }}>{`Change it to ${time}`}</Button></Line>}
    {on && notifying.state && notifying.state !== 'on' && <Text size={2} tone="mut">It comes as a notification, so it needs notifications on at least one of your devices.</Text>}
    <Trouble of={doing.error} but={on ? ['morning'] : []} /><NeedsConnection /></Stack>;
}
