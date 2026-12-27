// What's said of a ride that's in trouble, or about to be, the same wherever it's shown: on the recorder and over every other screen.
import { Banner, Button, say } from '@inflite/ui';
import { inApp } from '../in-app.ts'; import { load, online, type CallFailed } from '../../data.ts';
import { Trouble, useDoing } from '../doing.tsx';
import type { Said } from './finish.ts';
import { recorder } from './here.ts';

/** What this is, to whoever's holding it. */
export const thisPhone = (): string => inApp() || matchMedia('(pointer: coarse)').matches ? 'phone' : 'device';
/** The phone's own Settings, which only the app can open. */
export const OpenSettings = () => <Button onClick={() => { void load(() => import('../../native.ts')).then((n) => n.ask('settings', {})).catch(() => {}); }}>Open Settings</Button>;
/** Something that was pressed and couldn't be done. The way on is in the phone's own Settings, when it says so. */
export const Refused = ({ of }: { of: CallFailed | null }) => of?.field === 'settings' && inApp() ? <Banner tone="bad" action={<OpenSettings />}>{of.message}</Banner> : <Trouble of={of} />;
/** It's not on the disk. It stays until it is. `said`: what they've said of a finished one, which goes with it. */
export function CannotKeep({ one, said, onSent }: { /** ride, run or walk */ one: string; said?: Said; onSent?: () => void }) {
  const doing = useDoing(), up = online.value, send = () => { void doing.run(async () => { await recorder.send(said); onSent ? onSent() : say('Everything so far is in InFlite.'); }); };
  return <Banner tone="bad" action={up && <Button disabled={!!doing.busy} onClick={send}>{doing.busy ? 'Sending it' : 'Send it now'}</Button>}>{doing.error?.message ?? `InFlite can’t save this ${one} to the ${thisPhone()}. It’s held while InFlite’s open, and tried again every few seconds.${up ? '' : ' With a connection you can send it instead.'}`}</Banner>;
}
