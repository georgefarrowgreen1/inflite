// How someone records on this device: what they last chose, and whether they want it said aloud. It's said here, and not by a screen, so
// that it's still said with another one open. (The iPhone app speaks for itself, with the phone locked: wordsFor in ./phone-source.ts.)
import { signal } from '@preact/signals';
import { recorder } from './here.ts';
import type { RideSport } from './machine.ts';
import type { Heard } from './runner.ts';

/** `knows`: they've read what recording in a browser can't do. */
export interface Habits { sport: RideSport; aloud: boolean; knows: boolean; /** each climb is shown by itself as they come to it (the iPhone app's own page) */ climbs: boolean }
const KEY = 'inflite:recording', read = (): Habits => { let x: Partial<Habits> = {}; try { x = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Habits> ?? {}; } catch { /* storage is off, or it's not ours: as for anyone new */ } return { sport: (['ride', 'run', 'walk'] as const).find((s) => s === x.sport) ?? 'ride', aloud: x.aloud === true, knows: x.knows === true, climbs: x.climbs !== false }; };
export const habits = signal<Habits>(read());
export function habit(to: Partial<Habits>): void { habits.value = { ...habits.peek(), ...to }; try { localStorage.setItem(KEY, JSON.stringify(habits.peek())); } catch { /* only this time, then */ } }

/* ---- aloud ---- */
/** ms on, off, on: a kilometre and a lap are one, a step's two, and what's gone wrong is long. */
const BUZZ: Partial<Record<Heard['is'], number[]>> = { far: [200], mile: [200], lap: [200], step: [200, 120, 200], lost: [600], off: [600], on: [120, 80, 120], found: [120], low: [400, 200, 400], soon: [400, 200, 400] };
/** Whether anything here can speak at all. A phone that can't may still buzz. */
export const speaks = 'speechSynthesis' in globalThis || 'vibrate' in navigator;
export function speak(words: string): void { try { const said = new SpeechSynthesisUtterance(words); said.lang = 'en-GB'; speechSynthesis.speak(said); } catch { /* it buzzes, or it's on the screen */ } }
/** A phone lets a page speak only if it first did as something was pressed: so, at the start, it says nothing at all, aloud. */
export const unlockVoice = (): void => { if (habits.peek().aloud) speak(' '); };
recorder.hear(({ is, words }) => { if (!habits.peek().aloud) return; try { navigator.vibrate?.(BUZZ[is] ?? [200]); } catch { /* it isn't let */ } if (words) speak(words); });
