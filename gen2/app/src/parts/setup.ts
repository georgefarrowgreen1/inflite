// What's left to do before an account is safe and useful. Worked out from what's there, never from what was pressed.
import type { Me } from '@inflite/client';

export interface Left { id: 'passkey' | 'key' | 'back' | 'home' | 'calendar' | 'notices'; title: string; detail: string; href: string; /** without it, losing a device loses what only this person can open */ must?: true }
/** How long “Not now” puts away what mustn't be put away for good. */
export const WEEK = 7 * 864e5;
/** How many Day shows at once. */
export const FEW = 3;
/** `calendar`: whether one's connected. `notices`: how they stand on this device. Each is undefined while it isn't known, and null when it can't be. */
export function leftOf(who: Pick<Me, 'has' | 'epoch' | 'home' | 'role'>, calendar: boolean | null | undefined, notices: string | null | undefined, /** they've a recovery key that was made here, and haven't said they've kept it */ unwritten = false): Left[] | null {
  if (calendar === undefined && who.role !== 'guest' || notices === undefined) return null; const { has } = who, all: Left[] = [];
  if (!has.passkeys) all.push({ id: 'passkey', title: 'Add a passkey to this device', detail: 'So that you can sign in here with your face, finger or PIN', href: '/settings/recovery', must: true });
  if (!who.epoch) all.push({ id: 'key', title: 'Make your account key', detail: 'It’s what locks your sealed notes, so that only you can open them', href: '/settings/recovery', must: true });
  if ((!has.recovery || unwritten) && !has.trusted && has.passkeys < 2) all.push({ id: 'back', title: 'Choose a way back in', detail: 'For when you lose this device', href: '/settings/recovery', must: true });
  if (!who.home) all.push({ id: 'home', title: 'Say where home is', detail: 'For the weather in your day, and when to set off', href: '/settings/you' });
  if (who.role !== 'guest' && calendar === false) all.push({ id: 'calendar', title: 'Connect a calendar', detail: 'What’s in it shows in your day', href: '/settings/connections' });
  if (notices === 'off' || notices === 'lost') all.push({ id: 'notices', title: 'Turn on notifications', detail: 'For reminders, and anything waiting for you', href: '/settings/notifications' });
  return all;
}
/** What Day has of it. `shut`: put away for good, so only what matters most is left. `until`: put away on this device, that included, for now. */
export const onDay = (all: Left[], shut: boolean, until: number, now: number): Left[] => until > now ? [] : shut ? all.filter((x) => x.must) : all;
