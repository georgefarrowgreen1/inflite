// Keeps a note while it's being written, so that no keystroke is lost and nobody's words are written over.
//
//   Every change is a draft on this device within a tenth of a second. A second after the writing pauses, or every six
//   seconds while it doesn't, it goes to the queue as a change to what this device last knew, which sends it when it can.
//   What others change comes in under it: different lines are put together here, and the same line is left for the person.
//   A sealed note is the same, but what's drafted and queued is its ciphertext.
//
// It knows nothing of the screen or the store: `d` does the changing, sealing and showing.
import { signal } from '@preact/signals';
import type { Item } from '@inflite/contract';
import { patched, type Patch } from '@inflite/client';
import { joined, patchFor, sameWords, steps, tooBig, wordsOf, type Caret, type Doc, type Words } from './note.ts';

export interface Draft { /** what it was begun from */ was: Words; now: Words }
export interface KeepDeps {
  change(patch: Patch, from: Item): { kept: Promise<void>; saved: Promise<unknown> };
  /** as it is on this device at this moment; null when it's gone */ item(): Doc | null;
  seal(w: Words): Promise<string>; open(i: Doc): Promise<Words>;
  /** null: there's nothing that isn't kept */ keep(d: Draft | null, from: Doc): Promise<void>; kept(): Promise<Draft | null>;
  /** words that can't be put with what's there now go in a note of their own */ copy(w: Words): Promise<void>;
  /** puts words that weren't typed here where they're being written */ show(now: Words, was: Words, caret?: Caret | null): void;
  /** part way through a character: nothing can be put in now */ busy(): boolean;
}
/** `here`: on this device, and on its way. `stuck`: `why` says what's in the way. */
export type Saved = 'saved' | 'here' | 'typed' | 'stuck';
export const PAUSE = 1200, MOST_WAIT = 6000, DRAFT = 100;
export type Keeper = ReturnType<typeof keeper>;

export function keeper(first: Doc, begun: Words, d: KeepDeps, wait = { pause: PAUSE, most: MOST_WAIT, draft: DRAFT }) {
  let base = { item: first, words: begun }, now = begun, since = 0, timer: ReturnType<typeof setTimeout> | undefined, drafting: ReturnType<typeof setTimeout> | undefined, drafts: Promise<void> = Promise.resolve(), going: Promise<void> | null = null, n = 0, frozen = false, over = false, later: ReturnType<typeof setTimeout> | undefined;
  const words = signal(now), saved = signal<Saved>('saved'), why = signal<string | null>(null), can = signal({ back: false, on: false }), trail = steps(begun);
  const dirty = () => !sameWords(now, base.words), told = () => { words.value = now; const c = { back: trail.canBack(), on: trail.canOn() }; if (c.back !== can.peek().back || c.on !== can.peek().on) can.value = c; };
  // (one after another, so that an old draft never lands on top of a newer one)
  const draft = () => { drafting = undefined; const x = dirty() ? { was: base.words, now } : null, from = base.item; drafts = drafts.then(() => d.keep(x, from)).catch(() => {}); return drafts; };
  function plan(soon: boolean) {
    if (!dirty()) { clearTimeout(timer); timer = undefined; since = 0; if (drafting === undefined) void draft(); if (saved.peek() !== 'here') { saved.value = 'saved'; why.value = null; } return; }
    saved.value = 'typed'; drafting ??= setTimeout(() => void draft(), wait.draft); clearTimeout(timer); since ||= Date.now(); timer = setTimeout(() => void save(), soon ? 0 : Math.min(wait.pause, Math.max(0, since + wait.most - Date.now())));
  }
  /** Sends what's been written on its way. Everything up to the queue happens at once when it isn't sealed, so it's safe as a page closes. */
  function save(): Promise<void> {
    clearTimeout(timer); timer = undefined; if (going) return going.then(() => dirty() && !frozen && saved.peek() !== 'stuck' ? save() : undefined); if (!dirty() || frozen) return Promise.resolve();
    since = 0; const run = (async () => {
      const mine = now, from = base, big = tooBig(mine, from.item.sealed); if (big) { why.value = big; saved.value = 'stuck'; await draft(); return; }
      try {
        let patch: Patch; if (from.item.sealed) { const sealed = await d.seal(mine); if (base !== from) { plan(true); return; } patch = { data: { sealed } }; } else patch = patchFor(from.words, mine)!;
        const c = d.change(patch, from.item), me = ++n; base = { item: patched(from.item, patch) as Doc, words: mine }; why.value = null;
        c.saved.then(() => { if (me === n && !dirty()) saved.value = 'saved'; }, () => {});
        try { await c.kept; } catch (e) { if (base.words === mine) base = from; throw e; }
        if (dirty()) plan(false); else { clearTimeout(drafting); drafting = undefined; await draft(); if (saved.peek() !== 'saved') saved.value = 'here'; }
      } catch (e) { why.value = e instanceof Error ? e.message : 'That couldn’t be saved.'; saved.value = 'stuck'; await draft(); }
    })();
    going = run.finally(() => { going = null; }); return going;
  }
  function take(item: Doc, theirs: Words) {
    if (over || d.item() !== item) return; if (d.busy()) { clearTimeout(later); later = setTimeout(() => take(item, theirs), 250); return; }
    if (sameWords(theirs, base.words)) { base = { item, words: base.words }; if (!dirty() && saved.peek() === 'stuck') { saved.value = 'saved'; why.value = null; } return; }
    const j = joined(base.words, now, theirs); if (j.clash) { void save(); return; }
    const was = now; base = { item, words: theirs }; now = j.words; trail.under(now); if (!sameWords(was, now)) { told(); d.show(now, was); } plan(false);
  }
  /** It may have changed: here, on another device, or by someone else. */
  async function heard(): Promise<void> {
    if (frozen || over) return; const item = d.item(); if (!item || item === base.item || item.sealed !== base.item.sealed) return;
    if (!item.sealed) return take(item, wordsOf(item)); if (item.data.sealed === base.item.data.sealed) return take(item, base.words);
    try { const theirs = await d.open(item); take(item, theirs); } catch { /* another key sealed it: what's here is still safe, and the queue will say so */ }
  }
  return {
    words, saved, why, can, heard, save, get item() { return base.item; },
    /** Something was changed here. `run`: typing that carries on is one step back. `soon`: don't wait for a pause. */
    write(next: Words, o: { run?: string; caret?: Caret | null; soon?: boolean } = {}) { if (frozen) return; now = next; trail.took(next, o.caret ?? null, o.run ?? '', Date.now()); told(); plan(!!o.soon); },
    back() { step(trail.back()); }, on() { step(trail.on()); },
    /** What was being written when this device last closed without keeping it. True when something was brought back. */
    async recover(): Promise<boolean> {
      const x = await d.kept().catch(() => null); if (!x) return false; if (sameWords(x.now, base.words)) { await draft(); return false; }
      const j = joined(x.was, x.now, base.words); if (j.clash) { await d.copy(x.now); await draft(); return true; } if (sameWords(j.words, base.words)) { await draft(); return false; }
      now = j.words; trail.took(now, null, '', Date.now()); told(); plan(true); return true;
    },
    /** While two versions wait for the person to choose, nothing here changes. After that, it's whatever they chose. */
    async freeze(on: boolean) {
      if (on === frozen) return; frozen = on; if (on) { clearTimeout(timer); timer = undefined; return; }
      const item = d.item(); if (!item) return; const theirs = item.sealed ? await d.open(item).catch(() => null) : wordsOf(item); if (!theirs || over) return;
      const was = now, j = dirty() ? joined(base.words, now, theirs) : { words: theirs, clash: false }; if (j.clash) await d.copy(now); base = { item, words: theirs }; now = j.clash ? theirs : j.words; trail.under(now); told(); d.show(now, was); plan(false);
    },
    /** Leaving it: what's been written goes now. */
    async close() { const last = save(); over = true; clearTimeout(later); await last; },
  };
  function step(s: { words: Words; caret: Caret | null } | null) { if (!s || frozen) return; const was = now; now = s.words; told(); d.show(now, was, s.caret); plan(false); }
}
