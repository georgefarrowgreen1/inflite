// Somebody made up, for the papers of Fitness that the app's own tests draw: the answers the web's screens are built against (./fit-answers.ts), by other names, with a season that rises and falls.
import assert from 'node:assert/strict'; import { readFileSync, writeFileSync } from 'node:fs'; import type { Season } from '@inflite/contract';
import { isPaper } from './native-good.ts'; import { on, season } from './fit-answers.ts'; import type { Paper } from '../src/native/paper.ts';
const NAMES: [string, string][] = [['Ditchling loop', 'Round the head of the lake'], ['Hills of the south', 'Fells Century'], ['Lisbon', 'Away'], ['Garmin Edge 840', 'Kestrel 5'], ['Garmin', 'Your watch'], ['Strava', 'Another app'], ['Sunday club', 'The Sunday lot']];
export const renamed = <T>(x: T): T => JSON.parse(NAMES.reduce((t, [a, b]) => t.replaceAll(a, b), JSON.stringify(x))) as T;
/** Ten weeks that have been and sixteen to come, with an easier one every fourth, and two races. */
export const hilly: Season = ((): Season => {
  const been = [210, 250, 290, 180, 270, 320, 350, 220, 330, 380], to = [410, 260, 390, 430, 470, 290, 440, 490, 530, 340, 300, 260, 120, 220, 280, 310], long = (load: number) => Math.round(load * 1.15 / 5) * 5, first = season.races[0]!;
  return renamed({ ...season, past: been.map((load, i) => ({ from: on((i - 10) * 7 - 1), load, minutes: long(load), fitness: 34 + i })), weeks: to.map((load, i) => ({ from: on(i * 7 - 1), phase: i === 11 ? 'race' as const : i === 10 ? 'taper' as const : load < 300 ? 'easier' as const : 'build' as const, nth: load < 300 || i > 9 ? 0 : i % 4 + 1, load, minutes: long(load), fitness: 42 + Math.min(i, 11), low: 40 + Math.min(i, 11), high: 45 + Math.min(i, 11) })),
    races: [{ ...first, day: on(80), days: 80, fitness: 53, low: 50, high: 56 }, { ...first, id: 'rac_spring', name: 'Spring ten', day: on(33), days: 33, matters: 'other' as never }], title: '80 days to Hills of the south', say: 'You’re on time, and still building' });
})();
/** Written with WRITE=1, and as it's written otherwise. */
export function fixture(name: string, p: Paper, read = false): void {
  isPaper(p, read); const file = new URL(`../../ios/Fixtures/papers/paper-${name}.json`, import.meta.url), text = `${JSON.stringify(p, null, 1)}\n`; if (process.env.WRITE) writeFileSync(file, text); assert.equal(readFileSync(file, 'utf8'), text, name);
}
