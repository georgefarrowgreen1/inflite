// The way in, on the iPhone app's own page: what's on it, as a paper like any other (paper.ts), and what each thing pressed on it does. It isn't at an
// address of its own, as signing in shows wherever somebody was going, so it's said by itself (run.tsx) for as long as that page is here. Everything after
// it is InFlite's own page, over the same lake.
import { signal } from '@preact/signals';
import { sunOf } from '../parts/lake.ts';
import { moonAt } from '../parts/sky.ts';
import { dayAt, timeAt } from '../parts/words.ts';
import type { Does } from './made.ts';
import type { Act, Paper, Scene } from './paper.ts';

/** What the app calls it. Nothing in InFlite is at it as far as the app's other pages go. */
export const WAY_IN = '/signin';
/** `told` in what it does isn't pressed: it's done once the app has been sent the paper. */
export const wayIn = signal<{ paper: Paper; does: Does } | null>(null);

export interface WayInSays {
  /** typed out, one after another */ hello: string[]; lead: string; /** what went wrong, and what there is to know */ notes: (string | false | null | undefined)[];
  /** the buttons, the first that stands out first, and the quieter ones under them */ acts: (Act | false | null | undefined)[]; links: Act[]; /** it's signing them in, or not known yet what'll be on it */ busy?: boolean; scene: Scene;
}
/** The lake at this hour. Where they are isn't known yet, so nor is its weather: a still, fair one. */
export function sceneIn(now: number, zone: string): Scene {
  const day = dayAt(zone, now), [up, down] = sunOf(null, zone, day), two = (n: number) => Math.round(n * 100) / 100, hour = (t: number) => { const [h, m] = timeAt(zone, t).split(':').map(Number) as [number, number]; /* (to five minutes: no light changes sooner) */ return two(h + Math.floor(m / 5) / 12); }, month = Number(day.slice(5, 7)) - 1 + (Number(day.slice(8)) - 1) / 31;
  return { view: 'shore', now: { at: hour(now), cloud: .25, rain: 0, snow: 0, see: 30, wind: 4, temp: 11 }, month: two(month), up: hour(up), down: hour(down), moon: two(moonAt(now)) % 1 };
}
export function wayInPaper(x: WayInSays): Paper {
  const some = <T>(all: (T | false | null | undefined)[]) => all.filter((a): a is T => !!a);
  return { at: WAY_IN, title: 'Sign in to InFlite', says: x.lead, look: 'full', scene: x.scene, hello: x.hello.slice(0, 40), parts: [...some(x.notes).map((text, i) => ({ id: `note-${i}`, k: 'say' as const, text })), { id: 'acts', k: 'acts', acts: some(x.acts) }], acts: x.links, ...(x.busy ? { waiting: true } : {}) };
}
