// The older Astra's part of the stand-in, in types.
import type { Setup } from '@inflite/astra/rules/identity.js';
import type { Area, State } from './index.mjs';
export const answers: Area['answers'], seed: Area['seed'], later: Area['later'], holds: NonNullable<Area['holds']>, ways: Record<string, string>;
type Who = 'maya' | 'tom' | 'ada' | (string & {}); export interface Road { line: [number, number, number][]; flat: boolean; surface?: 'Gravel' | 'Asphalt' }
export function garage(bike?: number): Setup; export function road(points?: number): Road; export function run(course: string, secs: number): { seconds: number; trace: [number, number][] };
/** For a test, or somebody using it: each answers with its new revision. */
export function setGarage(state: State, who: Who, setup: Setup | null): number; export function setRoad(state: State, who: Who, road: Road | null): number;
export function setTime(state: State, who: Who, course: string, secs: number, scope?: 'friends' | 'public', made?: number): void; export function dropTime(state: State, who: Who, course: string): void;
/** What a device keeps for itself, as something to paste in a page. */
export function page(): string;
