// Opening what's locked on this device, asked in one way wherever it's asked: a passkey first, the recovery key when that
// passkey can't, and the first generation's password for what was said there.
import { useState } from 'preact/hooks';
import { Button, Field, Sheet, Text, say } from '@inflite/ui';
import { Trouble, useDoing } from './doing.tsx';
import { unlock } from './sealed.ts';
import { WriteDown } from './ways-back.tsx';

const session = () => import('../session.ts');
/** `open` asks for the passkey, brings up the recovery key's sheet if it has to, and makes the account key for someone who's
 *  never had one; `byKey` goes straight to the recovery key. Put `sheet` and `trouble` in the screen. `onOpen` runs once it's
 *  open, whichever way that was: 'locked' says that what was said in the first generation still takes its password. */
export function useUnlock(onOpen: (chat?: 'brought' | 'locked' | 'none') => unknown = () => say('Your notes and messages are open here')) {
  const [asking, ask] = useState(false), [first, show] = useState<{ code: string; then: () => void } | null>(null), doing = useDoing();
  const open = async () => {
    const r = await doing.run(async () => { const s = await session(); if (await s.lookForKey() !== 'none') return await unlock() ? {} : null; const made = await s.setUpKey(); await unlock(); return made; }); if (!r.ok) return; if (!r.got) return ask(true);
    const { recovery, chat }: { recovery?: string; chat?: 'brought' | 'locked' | 'none' } = r.got, then = () => { void onOpen(chat); }; if (recovery) show({ code: recovery, then }); else then();
  };
  return { open: () => { void open(); }, byKey: () => ask(true), busy: !!doing.busy, trouble: <Trouble of={doing.error} />, sheet: <>{asking && <ByRecovery onClose={() => ask(false)} onOpen={onOpen} />}{first && <FirstKey code={first.code} onClose={() => { show(null); first.then(); }} />}</> };
}
function ByRecovery({ onClose, onOpen }: { onClose: () => void; onOpen: () => unknown }) {
  const [code, set] = useState(''), doing = useDoing(), open = async () => { if (code.trim() && (await doing.run(async () => { await (await session()).openWith(code.trim()); await unlock(); })).ok) { onClose(); void onOpen(); } };
  return <Sheet title="Use your recovery key" onClose={onClose} footer={<Button kind="go" disabled={!code.trim() || !!doing.busy} onClick={() => { void open(); }}>{doing.busy ? 'Opening' : 'Open them'}</Button>}><Text tone="mut">Your passkey here can’t open what’s sealed, but your recovery key can. It’s the line of letters and numbers you wrote down.</Text><Field label="Recovery key" value={code} onInput={set} rows={2} autoComplete="off" autoFocus error={doing.error?.message} /></Sheet>;
}
/** What was said in the first generation's Chat. `bring` is for a screen that has more to do once they're here. */
export function OldMessages({ onClose, bring = async (password) => (await session()).bringChat(password) }: { onClose: () => void; bring?: (password: string) => Promise<void> }) {
  const [password, set] = useState(''), doing = useDoing(), go = async () => { if (password && (await doing.run(() => bring(password))).ok) { onClose(); say('Your old messages are here'); } };
  return <Sheet title="Bring your old messages" onClose={onClose} footer={<Button kind="go" disabled={!password || !!doing.busy} onClick={() => { void go(); }}>{doing.busy ? 'Opening them' : 'Bring them'}</Button>}><Text tone="mut">They’re locked with the password you had for InFlite before. It’s used on this device to open them, and it isn’t sent anywhere.</Text><Field label="Your old password" type="password" autoComplete="current-password" value={password} onInput={set} onEnter={() => { void go(); }} error={doing.error?.field === 'password' ? doing.error.message : undefined} /><Trouble of={doing.error} but={['password']} /></Sheet>;
}
/** For a passkey that can't hold the account key: the recovery key that was made with it, shown once. */
const FirstKey = ({ code, onClose }: { code: string; onClose: () => void }) => <Sheet title="Write this down" onClose={onClose}><Text tone="mut">This device’s passkey can’t open your sealed notes and messages anywhere else. This key can.</Text><WriteDown code={code} done="Done" onDone={onClose} /></Sheet>;
