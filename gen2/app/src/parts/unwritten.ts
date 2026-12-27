// Whether a recovery key was made on this device and they've not yet said they've kept it. One that's made because the passkey here can't hold the
// account key is in use before it's shown, and it's shown once: so someone who left at that moment has a recovery key nobody has seen. Small, so
// that Day and Settings can ask it.
import { signal } from '@preact/signals';
import { useEffect } from 'preact/hooks';
import { call, kept, me } from '../data.ts';

export const UNWRITTEN = 'You haven’t said you’ve kept your recovery key';
const NAME = 'unwritten', here = signal<{ whose?: string; is: boolean } | null>(null);
/** By what it's filed under, which says nothing about the key itself. None: they've said they have it, or it's been replaced. */
export function setUnwritten(hint?: string): Promise<unknown> { here.value = { whose: me.peek()?.account, is: !!hint }; return kept.set(NAME, hint).catch(() => {}); }
/** (one that's been replaced since, here or on another device, is nothing to say anything about) */
async function look(): Promise<boolean> {
  const hint = await kept.get<string>(NAME).catch(() => undefined); if (!hint) return false; const now = await call('keys.get').catch(() => null);
  if (!now || now.wraps.some((w) => w.kind === 'recovery' && w.for === hint)) return true; await kept.set(NAME, undefined).catch(() => {}); return false;
}
/** Undefined until it's known. */
export function useUnwritten(): boolean | undefined {
  const whose = me.value?.account, has = me.value?.has.recovery, is = here.value;
  useEffect(() => { if (!whose) return; const was = here.peek(); void look().then((is) => { if (here.peek() === was && me.peek()?.account === whose) here.value = { whose, is }; }); }, [whose, has]);
  return is && is.whose === whose ? is.is : undefined;
}
