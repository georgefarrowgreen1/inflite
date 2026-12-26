// The number on InFlite's icon, and People's "3 waiting for you", which is the same one: how many chats have something new, and how many letters from people haven't been read.
// A chat that's quiet, or only heard of at times, isn't one of them, and nor is mail from shops and lists, which Mail keeps apart as Updates. The page works it out (icon.tsx) and so
// does the service worker while InFlite's shut (../sw-icon.ts), so it's here for both. Pure.
import { hoursOf } from './notified.ts';
import { timeAt } from './words.ts';

export interface Waits { unread: number; again?: boolean; quiet?: unknown; only?: unknown }
export const chatWaits = (c: Waits): boolean => (c.unread > 0 || !!c.again) && !c.quiet && !c.only;

/** What the page leaves for the worker, which can't ask it anything while it's shut. Nothing in it says who or what: only how much there was. */
export interface IconNote {
  /** whose number it is */ who: string; /** chats that are here to be counted: false for someone who hasn't any */ chats: boolean; mail: boolean; quiet: string; zone: string; /** as it was last put there; null: a plain dot */ n: number | null;
}
/** Whether it's in their quiet hours. */
export function hushed(quiet: string | null | undefined, zone: string, now: number): boolean { const { on, from, to } = hoursOf(quiet), t = timeAt(zone, now); return on && (from <= to ? t >= from && t < to : t >= from || t < to); }
/** What goes on the icon. In quiet hours it goes down as things are read, and never up. `was`: what's there. */
export const shownOn = (n: number, was: number | null, quiet: boolean): number => quiet && was !== null ? Math.min(n, was) : n;
/** Where the note is, among what the worker can read. */
export const ICONS = 'inflite2-device', ICON = '/icon';
