// What the two send sheets say of a Wahoo that's connected: one press, and that it's gone.
import { useState } from 'preact/hooks';
import { Banner, Button, Line, Text } from '@inflite/ui';
import type { BodyOf } from '@inflite/contract';
import { call, failed, me, online, refresh, useRoute } from '../../data.ts';
import { couldBe, takes } from './straight.ts';

export type Going = 'no' | 'going' | 'gone';
/** Whether it can go straight there, and sending it. */
export function useStraight(what: 'workout' | 'route', id = 'wahoo') {
  const all = useRoute('connections.list', me.value?.role === 'guest' ? null : {}, { fresh: 60e3 }).data?.connections, [going, set] = useState<Going>('no'), [error, fail] = useState('');
  const send = async (make: () => BodyOf<'connections.give'>['what'] | Promise<BodyOf<'connections.give'>['what']>) => { set('going'); fail(''); try { await call('connections.give', { params: { id }, body: { what: await make() } }); set('gone'); void refresh((n) => n === 'connections.list'); } catch (e) { fail(failed(e).message); set('no'); } };
  return { can: takes(all, id, what), could: couldBe(all, id), going, error, send, again: () => { set('no'); fail(''); } };
}
export type Straight = ReturnType<typeof useStraight>;
export const SendIt = ({ of, make, onClose }: { of: Straight; make: Parameters<Straight['send']>[0]; onClose: () => void }) => of.going === 'gone' ? <Button kind="go" onClick={onClose}>Done</Button> : <Button kind="go" disabled={of.going === 'going' || !online.value} onClick={() => { void of.send(make); }}>{of.going === 'going' ? 'Sending it' : of.error ? 'Try again' : 'Send to your Wahoo'}</Button>;
/** `how`: where to find it there. */
export const SentThere = ({ of, how, onFile }: { of: Straight; how: string; /** they'd rather have the file */ onFile: () => void }) => of.going === 'gone' ? <Banner>{`Sent to your Wahoo. ${how}`}</Banner> : <><Text>{`It goes straight there. ${how}`}</Text>{of.error && <Text tone="bad" live>{of.error}</Text>}<Line><Button kind="plain" onClick={onFile}>Use a file instead</Button></Line></>;
export const ConnectIt = () => <Line gap={2}><Text size={2} tone="mut">Connect your Wahoo, and it goes straight there with no file.</Text><Button kind="plain" href="/settings/connections/wahoo">Connect Wahoo</Button></Line>;
