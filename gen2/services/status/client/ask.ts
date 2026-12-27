// Asking this page's own address for something, and what's kept on the device: whether it's told, what was chosen, and that it's been the owner's.
import type { StatusPart } from '@inflite/contract';

/** What was refused, in words to show. `lost`: nothing answered, so whether it was done isn't known. */
export class No extends Error { code: string; lost: boolean; constructor(message: string, code = '', lost = false) { super(message); this.code = code; this.lost = lost; } }
export async function ask<T = { ok: true }>(method: string, at: string, body?: unknown): Promise<T> {
  let r: Response, got: unknown; try { r = await fetch(at, { method, credentials: 'same-origin', ...(body !== undefined && { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }), signal: AbortSignal.timeout(20e3) }); got = await r.json().catch(() => null); } catch { throw new No(navigator.onLine ? 'Nothing answered. Try again.' : 'You’re offline. Try again once you’re connected.', '', true); }
  const e = (got as { error?: { code: string; message: string } } | null)?.error; if (!r.ok) throw new No(e?.message ?? 'Something went wrong here. Try again.', e?.code); if (!got) throw new No('Something went wrong here. Try again.', '', true); return got as T;
}

/** What this browser's told of. parts: none is everything. asked: whoever uses it asked. own: it's the owner's, and is told first. */
export interface Told { parts: StatusPart[]; works: boolean; asked: boolean; own?: boolean }
// (in a cache and not in localStorage, as the worker needs it too, when a browser changes where its notifications go)
const SHELF = 'status-kept', TOLD = '/told';
export const toldNow = async (): Promise<Told | null> => { try { return await (await (await caches.open(SHELF)).match(TOLD))?.json() as Told | undefined ?? null; } catch { return null; } };
export async function keepTold(t: Told | null): Promise<void> { try { const c = await caches.open(SHELF); if (t) await c.put(TOLD, new Response(JSON.stringify(t))); else await c.delete(TOLD); } catch { /* it's still told: only what was chosen is forgotten */ } }
/** The pages kept here, for opening with no connection. */
export const PAGES = 'status-pages';

const plain = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
/** Whether this has been the owner's: a page opened from an email is drawn as anyone's until it's asked for again from here. */
export const beenOwners = () => plain('status-owner') === '1';
export function setOwners(on: boolean): void { try { if (on) localStorage.setItem('status-owner', '1'); else localStorage.removeItem('status-owner'); } catch { /* it's only drawn a moment later */ } }
/** What's half written, until it's sent or the tab's shut. */
export const draft = { get(k: string): Record<string, unknown> { try { return JSON.parse(sessionStorage.getItem(`draft ${k}`) ?? '{}') as Record<string, unknown>; } catch { return {}; } }, set(k: string, v: object | null) { try { if (v) sessionStorage.setItem(`draft ${k}`, JSON.stringify(v)); else sessionStorage.removeItem(`draft ${k}`); } catch { /* it isn't kept */ } } };
