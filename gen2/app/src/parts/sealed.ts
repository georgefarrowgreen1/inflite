// Sealed notes, opened on this device and nowhere else. Their words are only ever in memory: for their names in a list, for
// finding one, and for putting two devices' versions together. They go when the account key does.
import { effect, signal } from '@preact/signals';
import { useEffect } from 'preact/hooks';
import type { Item } from '@inflite/contract';
import { failed, items, load, me, type Problem } from '../data.ts';
import type { KeyState } from '../session.ts';
import { cleaned, joined, type Doc, type Words } from './note.ts';

const session = () => load(() => import('../session.ts'));
const isSealed = (i: Item): i is Doc => i.type === 'document' && !!i.data.sealed;
export const openWords = async (i: Doc): Promise<Words> => cleaned(await (await session()).openSealed(i));
/** Null when the key isn't open here. */
export async function openHere(i: Doc): Promise<Words | null> { const s = await session(); return (s.keyState.peek() ?? await s.lookForKey()) === 'open' ? openWords(i) : null; }
export const sealWords = async (id: string, w: Words): Promise<string> => (await session()).sealNote({ id, title: w.title, body: w.body, ...(w.checks.length ? { checks: w.checks } : {}) });

/** Each sealed note's words, by its id. Empty until something asks for them, and while the key's shut. */
export const opened = signal<ReadonlyMap<string, Words>>(new Map());
/** How the account key stands; null until something here has looked. */
export const key = signal<KeyState | null>(null);
const from = new Map<string, string>(); let going: Promise<void> | null = null, again = false;
effect(() => { if (!me.value) { from.clear(); opened.value = new Map(); key.value = null; } });
/** Opens whichever have changed since last time. */
export function openAll(): Promise<void> {
  if (going) { again = true; return going; }
  return going = (async () => {
    do {
      again = false; const who = me.peek()?.account, all = (await items.all(isSealed)) as Doc[]; if (!all.length && !from.size) return; const s = await load.quietly(() => import('../session.ts')); key.value = s.keyState.peek() ?? await s.lookForKey(); if (key.value !== 'open') return;
      const next = new Map(opened.peek()), here = new Set(all.map((i) => i.id)); for (const id of next.keys()) if (!here.has(id)) { next.delete(id); from.delete(id); }
      for (const i of all) if (from.get(i.id) !== i.data.sealed) try { next.set(i.id, await openWords(i)); from.set(i.id, i.data.sealed!); } catch { next.delete(i.id); from.set(i.id, i.data.sealed!); }
      // (they may have signed out as these were opened)
      if (who && me.peek()?.account === who) opened.value = next; else from.clear();
    } while (again);
  })().catch(() => {}).finally(() => { going = null; });
}
/** Asks for the passkey if it has to. False when it can't open the key; says why by throwing when it was cancelled. */
export async function unlock(): Promise<boolean> { const s = await session(), ok = await s.openKey(); key.value = s.keyState.peek(); if (ok) await openAll(); return ok; }
/** The words of the sealed things here, kept up with whatever `when` follows. */
export function useOpened(when: unknown, on = true): ReadonlyMap<string, Words> { useEffect(() => { if (on) void openAll(); }, [when, on]); return opened.value; }

const tried = new Set<string>();
/** Two devices changed one sealed note. InFlite can't read either, so they're put together here, when they can be. */
export async function settleSealed(p: Problem): Promise<boolean> {
  if (tried.has(p.n) || p.kind !== 'both-edited' || p.clashes.length !== 1 || p.clashes[0]!.field !== 'sealed') return false; const { was, mine, theirs } = p; if (!was || !mine || !theirs || !isSealed(was) || !isSealed(mine) || !isSealed(theirs)) return false;
  try {
    const s = await load.quietly(() => import('../session.ts')); if ((s.keyState.peek() ?? await s.lookForKey()) !== 'open') return false; tried.add(p.n); const [a, b, c] = await Promise.all([was, mine, theirs].map(openWords)) as [Words, Words, Words], j = joined(a, b, c); if (j.clash) return false;
    await p.answer({ data: { sealed: await sealWords(p.id, j.words) } }); return true;
  } catch (e) { void failed(e); return false; }
}
