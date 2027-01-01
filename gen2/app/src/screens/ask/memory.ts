// What someone has told Ask about themselves. It's kept by Hive's own vault on this device, locked with the secret that
// only their account key opens, so nobody else who uses this browser can read it, and neither can InFlite.
import { signal, type ReadonlySignal } from '@preact/signals';
import { failed, load, me } from '../../data.ts';
import { hive, type Row } from './hive.ts'; import { TALK, endTalk } from './mind/talk-now.ts'; import { HOW_ROW } from './next/on.ts';

export const MOST = 24, LONGEST = 280;
/** `none`: there's no account key yet. `locked`: there is, and this device hasn't opened it. `off`: it can't be kept here. */
export type Memory = { state: 'open'; rows: Row[] } | { state: 'none' | 'locked' | 'off'; why?: string };
export const memory = signal<Memory | null>(null);
const ALWAYS = 4102444800000; let key: { of: string; key: CryptoKey } | null = null;
let whose: string | undefined;
let of = 0;
// (a new account key can come with a new one for Ask, when it isn't made from the last)
me.subscribe((who) => { if (of !== (of = who?.epoch ?? 0)) key = null; if (who?.account === whose) return; whose = who?.account; key = null; memory.value = null; });
/** Ask's own key. The talk that's going on is locked with it too (./mind/talk-keep.ts). */
export async function keyFor(): Promise<CryptoKey> { const of = me.peek()?.account ?? ''; if (key?.of !== of) key = { of, key: await crypto.subtle.importKey('raw', new Uint8Array(await (await load.quietly(() => import('../../session.ts'))).askKey()), 'AES-GCM', false, ['encrypt', 'decrypt']) }; return key.key; }
type Vault = (k: () => Promise<CryptoKey>, on?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>) => { edit(change?: { clear?: boolean; mutate?: (rows: Row[]) => Row[] }): Promise<Row[]> };
/** What's here is locked with a key Ask had before they started again, and that's been brought back: it's opened with that, and locked with the one it has now.
 *  The one takes the other's place in a single write, so there's never a moment with neither. */
async function across(vault: Vault, before: () => Promise<Uint8Array[]>): Promise<boolean> {
  for (const bytes of await before()) {
    let was: string | null = null; const reads = { getItem: (n: string) => was = localStorage.getItem(n), setItem: (n: string, v: string) => localStorage.setItem(n, was = v), removeItem: (n: string) => localStorage.removeItem(n) };
    const rows = await vault(() => crypto.subtle.importKey('raw', new Uint8Array(bytes), 'AES-GCM', false, ['encrypt', 'decrypt']), reads).edit().catch(() => null); if (!rows) continue; if (!rows.length) return true;
    // (another tab may have done it while this was being made, and kept something since)
    await vault(keyFor, { getItem: () => null, setItem(n, v) { if (localStorage.getItem(n) === was) localStorage.setItem(n, v); }, removeItem() {} }).edit({ mutate: () => rows }); return true;
  }
  return false;
}
/** `waited`: someone's pressed for it, or opened the page that shows it. */
async function edit(change?: { clear?: boolean; mutate?: (rows: Row[]) => Row[] }, waited = !!change): Promise<Memory> {
  const of = me.peek()?.account, box = of && await hive('private', waited), s = box && await (waited ? load(() => import('../../session.ts')) : load.quietly(() => import('../../session.ts'))).catch(() => null); if (!of || !box || !s) return memory.value = { state: 'off', why: 'What Ask remembers couldn’t be opened. Check your connection, then try again.' };
  const vault: Vault = (k, on = localStorage) => box.memoryVault(of, () => me.peek()?.account === of, k, on as Storage);
  try { return memory.value = { state: 'open', rows: await vault(keyFor).edit(change) }; }
  catch (e) {
    if (e instanceof DOMException && await across(vault, s.askBefore).catch(() => false)) try { return memory.value = { state: 'open', rows: await vault(keyFor).edit(change) }; } catch { /* said below */ }
    const m = (e as Error).message; if (failed(e).code === 'broken' && m !== failed(e).message) return memory.value = { state: 'off', why: 'What Ask remembers couldn’t be opened on this device.' }; const k = await s.lookForKey().catch(() => 'locked' as const); return memory.value = k === 'open' ? { state: 'off', why: failed(e).message } : { state: k }; }
}
/** What's remembered here. It asks for nothing: with the key locked there's simply nothing to go on. */
export const recall = async (waited = false): Promise<Memory> => memory.peek()?.state === 'open' ? memory.peek()! : edit(undefined, waited);
/** They'd rather it answered without what they've told it, which is all still there. This phone's own setting. */
const UNUSED = 'ask:known', unused = signal((() => { try { return localStorage.getItem(UNUSED) === 'no'; } catch { return false; } })());
export const knownOff: ReadonlySignal<boolean> = unused;
export function setKnown(on: boolean): void { unused.value = !on; try { if (on) localStorage.removeItem(UNUSED); else localStorage.setItem(UNUSED, 'no'); } catch { /* storage is off: it lasts as long as this page */ } }
export const facts = async (): Promise<string[]> => { if (unused.peek()) return []; const m = await recall().catch(() => null); return m?.state === 'open' ? m.rows.map((r) => r.text) : []; };
const cut = (s: string) => s.trim().slice(0, LONGEST);
/** Null once it's kept, or why it isn't. (With the key locked, `memory` says so and it can be opened.) */
export async function remember(fact: string): Promise<string | null> {
  const text = cut(fact), had = await recall(); if (had.state === 'open' && had.rows.length >= MOST && !had.rows.some((r) => r.text.toLowerCase() === text.toLowerCase())) return 'Ask’s memory is full. Forget something first.';
  const now = await edit({ mutate: (rows) => [{ id: crypto.randomUUID(), text, until: ALWAYS }, ...rows.filter((r) => r.text.toLowerCase() !== text.toLowerCase())] }); return now.state === 'open' ? null : now.why ?? 'Ask’s memory is locked on this device.';
}
export const correct = (id: string, fact: string) => edit({ mutate: (rows) => rows.map((r) => r.id === id ? { ...r, text: cut(fact) || r.text } : r) });
export const forget = (ids: string[]) => edit({ mutate: (rows) => rows.filter((r) => !ids.includes(r.id)) });
/** Everything, even when it can't be opened. The talk that's going on may have some of it in it, so that ends, and what's held of it goes. */
export const forgetAll = async (): Promise<Memory> => { try { for (const k of Object.keys(localStorage)) if (k.startsWith(TALK) || k.startsWith(HOW_ROW)) localStorage.removeItem(k); } catch { /* storage is off, so there's none */ } const s = await load.quietly(() => import('./mind/store.ts')).catch(() => null); await load.quietly(() => import('./next/how-keep.ts')).then((h) => h.dropHow()).catch(() => { /* its row has gone, and it was only here by that */ }); if (s?.minded.peek().length) await endTalk().catch(() => {}); return edit({ clear: true }); };
/** After the key's been opened here. */
export const reread = () => edit(undefined, true);
