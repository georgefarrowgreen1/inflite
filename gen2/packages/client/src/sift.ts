// What's shut on this iPhone is taken out of everything on its way to the page, in this one place: what's kept stays whole, so opening it again asks for nothing.
import { signal } from '@preact/signals';

/** Takes out what's shut. Null everywhere but in the app with something locked, and then it costs nothing. Only app/src/native/locks.ts sets it, and what it's given the name of is said there. */
export const sift = signal<((name: string, x: any) => any) | null>(null);
/** Follows it, in whatever reads it. */
export const sifted = <T>(name: string, x: T): T => sift.value ? sift.value(name, x) : x;
