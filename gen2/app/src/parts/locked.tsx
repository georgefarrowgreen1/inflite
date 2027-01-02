// Opening what's locked on this device, asked in one way wherever it's asked: a passkey first, the recovery key when that
// passkey can't, and the first generation's password for what was said there.
import { useState } from 'preact/hooks';
import { Button, Field, Sheet, Text, say } from '@inflite/ui';
import { load } from '../data.ts';
import { Trouble, useDoing } from './doing.tsx';
import type { otherWays } from '../session.ts';
import { keyBox } from './key-box.ts';
import { unlock } from './sealed.ts';
import { setUnwritten } from './unwritten.ts';
import { WriteDown } from './ways-back.tsx';

const session = () => load(() => import('../session.ts'));
type Others = Awaited<ReturnType<typeof otherWays>>; type Asking = 'key' | Others;
interface Opened { recovery?: string; chat?: 'brought' | 'locked' | 'none'; /** it isn't open: what else could do it */ other?: Others }
/** `open` asks for the passkey, brings up the recovery key's sheet if it has to, and makes the account key for someone who's
 *  never had one; `byKey` goes straight to the recovery key. Put `sheet` and `trouble` in the screen. `onOpen` runs once it's
 *  open, whichever way that was: 'locked' says that what was said in the first generation still takes its password. */
export function useUnlock(onOpen: (chat?: 'brought' | 'locked' | 'none') => unknown = () => say('Your notes and messages are open here')) {
  const [asking, ask] = useState<Asking | null>(null), [first, show] = useState<{ code: string; then: () => void } | null>(null), doing = useDoing();
  const open = async () => {
    const r = await doing.run(async (): Promise<Opened> => { const s = await session(); if (await s.lookForKey() !== 'none') return await unlock() ? {} : { other: await s.otherWays() }; const made = await s.setUpKey(); await unlock(); return made; }); if (!r.ok) return; const { recovery, chat, other } = r.got; if (other) return ask(other.recovery ? 'key' : other);
    const then = () => { void onOpen(chat); }; if (recovery) show({ code: recovery, then }); else then();
  };
  return { open: () => { void open(); }, byKey: () => ask('key'), busy: !!doing.busy, trouble: <Trouble of={doing.error} />, sheet: <>{asking === 'key' ? <ByRecovery onClose={() => ask(null)} onOpen={onOpen} /> : asking && <NotHere ways={asking} onClose={() => ask(null)} />}{first && <FirstKey code={first.code} onClose={() => { show(null); first.then(); }} />}</> };
}
/** What to do with a passkey that's off the account but still opens the account key: as someone's told whenever it's all that does. */
export const TAKEN_OFF = 'The passkey you had on your other device still can, so don’t delete it. On that device, choose “Use another device” to sign in. Let it in from here, and open them there. Then add a passkey there, in Settings, under Ways back in.';
/** What else would open it, on a device that can't. */
export const Elsewhere = ({ ways: { passkey, trusted } }: { ways: Others }) => <>{passkey && <Text>{passkey === 'gone' ? TAKEN_OFF : 'Another device of yours can. Open InFlite there, go to Settings, then Ways back in, and make a recovery key. Then use it here.'}</Text>}
  {trusted && <Text>{`${passkey ? 'If you don’t have that device, someone' : 'Someone'} you trust can help. Open InFlite on a phone, choose “I can’t get in”, then “Someone you trust”.`}</Text>}</>;
/** For someone with no recovery key to ask for. */
const NotHere = ({ ways, onClose }: { ways: Others; onClose: () => void }) => <Sheet of="" title="This device can’t open them" onClose={onClose} footer={<Button kind="go" onClick={onClose}>Done</Button>}>
  <Text>Your passkey here can’t open your sealed notes and messages, and you don’t have a recovery key.</Text>
  <Elsewhere ways={ways} /></Sheet>;
function ByRecovery({ onClose, onOpen }: { onClose: () => void; onOpen: () => unknown }) {
  const [code, set] = useState(''), doing = useDoing(), open = async () => { if (code.trim() && (await doing.run(async () => { await (await session()).openWith(code.trim()); await unlock(); })).ok) { onClose(); void onOpen(); } };
  return <Sheet of="" title="Use your recovery key" onClose={onClose} footer={<Button kind="go" disabled={!code.trim() || !!doing.busy} onClick={() => { void open(); }}>{doing.busy ? 'Opening' : 'Open them'}</Button>}><Text tone="mut">Your passkey here can’t open what’s sealed, but your recovery key can. It’s the line of letters and numbers you wrote down.</Text><Field label="Recovery key" value={code} onInput={set} {...keyBox} autoFocus error={doing.error?.message} /></Sheet>;
}
/** What was said in the first generation's Chat. `bring` is for a screen that has more to do once they're here. */
export function OldMessages({ onClose, bring = async (password) => (await session()).bringChat(password) }: { onClose: () => void; bring?: (password: string) => Promise<void> }) {
  const [password, set] = useState(''), doing = useDoing(), go = async () => { if (password && (await doing.run(() => bring(password))).ok) { onClose(); say('Your old messages are here'); } };
  return <Sheet of="" title="Bring your old messages" onClose={onClose} footer={<Button kind="go" disabled={!password || !!doing.busy} onClick={() => { void go(); }}>{doing.busy ? 'Opening them' : 'Bring them'}</Button>}><Text tone="mut">They’re locked with the password you had for InFlite before. It’s used on this device to open them, and it isn’t sent anywhere.</Text><Field label="Your old password" type="password" autoComplete="current-password" value={password} onInput={set} onEnter={() => { void go(); }} error={doing.error?.field === 'password' ? doing.error.message : undefined} /><Trouble of={doing.error} but={['password']} /></Sheet>;
}
/** For a passkey that can't hold the account key: the recovery key that was made with it, shown once. */
const FirstKey = ({ code, onClose }: { code: string; onClose: () => void }) => <Sheet of="" title="Write this down" onClose={onClose}><Text tone="mut">This device’s passkey can’t open your sealed notes and messages anywhere else. This key can.</Text><WriteDown code={code} done="Done" onDone={() => { void setUnwritten(); onClose(); }} /></Sheet>;
