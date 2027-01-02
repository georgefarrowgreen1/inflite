// Whether this page is open in the iPhone app. Apart from ../native.ts, so that in a browser this line is all there is of it.
import type { ComponentType } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { load } from '../load.ts';
import type { Connection } from './getting-in.ts';

interface Bridge { postMessage(m: object): Promise<unknown> }
export const bridge = () => (globalThis as { webkit?: { messageHandlers?: { inflite?: Bridge } } }).webkit?.messageHandlers?.inflite;
export const inApp = () => typeof bridge()?.postMessage === 'function';

export interface Phone { ThisIphone: ComponentType; HealthHere: ComponentType<{ of: Connection; /** it's connected already, by this phone or by a Shortcut */ on?: boolean; onDone: () => void }>; PhoneSettings: ComponentType; PhoneIcon: ComponentType; /** which of Money, Mail and Chats are behind Face ID, where the app has that (./lock-here.tsx) */ LockHere: ComponentType; lockRow: () => { title: string; end: string } | null }
/** What the app adds to a screen: null in a browser, and until it's here. */
export function usePhone(): Phone | null { const [it, set] = useState<Phone | null>(null); useEffect(() => { if (inApp()) void load.later(() => import('./this-iphone.tsx')).then(set, () => {}); }, []); return it; }
