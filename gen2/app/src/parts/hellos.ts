// What the way in says first: twenty hellos, by the clock where they are and not by the lake's light, as it's dark by five in the winter.
import { timeAt } from './words.ts';

/** `@` is where their name goes. With hours, only from the one until the other, which may be past midnight. */
export const HELLOS: readonly (readonly [say: string, from?: number, until?: number])[] = [
  ['Hello, @'], ['Good to see you, @'], ['Hello again'], ['There you are'], ['Nice to see you, @'], ['Ready when you are'], ['Come on in'],
  ['Good morning, @', 5, 12], ['Morning. Kettle on?', 5, 11], ['A fresh start', 5, 11], ['You’re up early', 4, 7],
  ['Good afternoon, @', 12, 17], ['How’s today going?', 11, 17], ['Perfect timing', 11, 17],
  ['Good evening, @', 17, 22], ['Time to wind down', 20, 22], ['Made it to evening', 18, 22],
  ['Still up, @?', 23, 4], ['Hello, night owl', 22, 4], ['One last thing?', 22, 4],
];
const during = (hour: number, from: number, until: number) => from < until ? hour >= from && hour < until : hour >= from || hour < until;
const mixed = <T>(all: T[], chance: () => number) => all.map((x) => [chance(), x] as const).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
/** Those of `all` there are at this hour, in the order they're said: one that's only for now, and then any. */
export function by<T extends readonly [string, number?, number?]>(all: readonly T[], hour: number, chance: () => number = Math.random): T[] { const now = mixed(all.filter((x) => x[1] !== undefined && during(hour, x[1], x[2]!)), chance), any = all.filter((x) => x[1] === undefined); return [...now.slice(0, 1), ...mixed([...now.slice(1), ...any], chance)]; }
/** `name` is only theirs where it's known. */
export function hellos(hour: number, name?: string | null, chance?: () => number): string[] {
  const first = name?.trim().split(/\s+/)[0], said = (s: string) => first ? s.replace('@', () => first) : s.replace(', @', '');
  return by(HELLOS, hour, chance).map((x) => said(x[0]));
}
export const hourAt = (now: number, zone: string) => Number(timeAt(zone, now).slice(0, 2));
