// What pretend.js gives, for tests that are typed.
import type { Host, Key, Ridden, openAstra as real } from '../index.js';
export const BUILD: string;
/** Its ride, a second at a time. */
export function trace(seconds?: number): { pwr: number; hr: number; cad: number; spd: number; ele: number; climb: number; metres: number }[];
/** One that rides `pace` seconds in each real one. */
export function openAt(pace: number): typeof real;
export const openAstra: typeof real;
/** `kept` is by its key as JSON; `saved` each ride and its file; `said` what the rider was told; `calls` what else was asked of the host, in order: ['done'], ['open', id], ['numbers', them]. */
export interface PretendHost extends Host { kept: Map<string, any>; saved: { ride: Ridden; fit: Uint8Array<ArrayBuffer> }[]; said: string[]; calls: [what: string, ...with: any[]][]; store: { get(key: Key): Promise<any>; put(key: Key, value: unknown, how?: { commit?: boolean }): Promise<void>; del(key: Key): Promise<void> } }
export function pretendHost(over?: Partial<Host>): PretendHost;
