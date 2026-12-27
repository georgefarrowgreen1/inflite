// Whether this device came back in with a code or a link (./come-back.tsx). Small, so that Day and Settings can ask it.
import { useEffect, useState } from 'preact/hooks';
import { kept, me } from '../data.ts';

/** Kept for as long as they're signed in here. `made`: they've made a passkey since, which until then they may do without confirming it's them. `asked`: to start with a new key, here, and it was held. */
export interface Came { made?: boolean; asked?: boolean }
export const cameBack = async (): Promise<Came | null> => me.peek() ? await kept.get<Came>('back').catch(() => null) ?? null : null;
/** Null: it's signed in some other way now, so what only that sign-in may do is over. */
export const setCame = (made: boolean | null = false) => kept.set('back', made === null ? undefined : { made } satisfies Came).catch(() => {});
export const setAsked = () => kept.set('back', { made: true, asked: true } satisfies Came).catch(() => {});
/** Null until it's known, too. */
export function useCame(): Came | null { const [came, set] = useState<Came | null>(null), who = me.value?.account, n = me.value?.has.passkeys; useEffect(() => { let on = true; void cameBack().then((c) => { if (on) set(c); }); return () => { on = false; }; }, [who, n]); return came; }
