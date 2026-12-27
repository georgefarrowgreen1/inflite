// What the tests here share: the planner with a made-up map under it (made.ts).
import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { testActor, tester } from '@inflite/server/testing.ts';
import { Atlas } from '../src/engine/cells.ts'; import type { Env, Limiter } from '../src/env.ts'; import { handlers } from '../src/handlers.ts'; import type { LonLat } from '../src/lonlat.ts'; import { net, roadsOf, type Files } from './made.ts';

export type Rows = (readonly [metres: number, tags: string])[];
/** A public loop, made for 1.0's own tests. */
export const loop = JSON.parse(readFileSync(new URL('../../../packages/fit/test/loop.json', import.meta.url), 'utf8')) as { metres: number; ascent: number; coords: LonLat[] };
export const home: LonLat = [loop.coords[0]![0], loop.coords[0]![1]];
export const ada = testActor(), tom = testActor({ account: 'acc_test2', name: 'Tom', access: 'ses_2' }), bath = { lat: 51.3811, lon: -2.359 }, frome = { lat: 51.2308, lon: -2.3203 }, wells = { lat: 51.2094, lon: -2.6474 };
let lanes: Files | undefined;
/** Lanes for thirty miles round Bath, and nothing past them. */
export const west = () => lanes ??= net([-2.45, 51.35], .62, .42);
export function planner(o: { files?: Files; env?: Partial<Env> } = {}) { const ROADS = roadsOf(o.files ?? west()); return { asked: ROADS.asked, ...tester('routes', handlers, { ROADS, ...o.env } satisfies Env) }; }
export const atlasFor = (files: Files, most?: number) => new Atlas(async (name) => files.get(name)?.slice(0) ?? null, most);
/** A limit that lets so many through in all. */
export function limit(most: number): Limiter & { keys: string[] } { const keys: string[] = []; return { keys, async limit({ key }) { keys.push(key); return { success: keys.length <= most }; } }; }
/** What it's refused with, for `assert.rejects`. */
export const no = (code: string, field?: string, message?: RegExp) => (e: Error & { code?: string; extra?: { field?: string; retry?: number } }) => { assert.equal(e.code, code, e.message); if (field !== undefined) assert.equal(e.extra?.field, field, e.message); if (message) assert.match(e.message, message); return true; };
