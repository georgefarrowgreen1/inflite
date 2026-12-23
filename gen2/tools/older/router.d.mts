// The practice router, in types.
/** As services/routes is bound to the real one. */
export interface Binding { fetch(r: Request): Promise<Response> }
/** Seconds for each calculation, and to wake; whether its ways have turns; and a test's own clock. */
export interface How { slow?: number; wake?: number; turns?: boolean; wait?(ms: number): Promise<void>; now?(): number }
export function practice(o?: How): Binding;
export function plan(q: { points: [number, number][]; profile: string; pins?: boolean }, o?: { turns?: boolean }): [body: { error: string; pointIndex?: number } | { type: string; features: { properties: Record<string, unknown> & { messages: string[][]; voicehints?: number[][] }; geometry: { type: string; coordinates: [number, number, number][] } }[] }, status: number];
export class Machine { constructor(state: { storage: { kv: { get(k: string): unknown; put(k: string, v: unknown): void } } }, env: object, o?: How); fetch(r: Request): Promise<Response> }
declare const worker: { fetch(r: Request, env: { MACHINES: { getByName(name: string): Binding } }): Promise<Response> }; export default worker;
