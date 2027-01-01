// The model asked one small thing by itself: it's given set choices, or asked to copy words of theirs out, and has no look-ups. It's the only way that ./message.ts, ./letter.ts, ./rewrite.ts, ./sheet.ts and ./how-answer.ts ask anything of that sort. It never throws, and
// whatever isn't an answer in the shape it was given is null, for whoever asked to go on without.
// On a phone a run with no look-ups ends any other that's going, unless it's inside one of that one's look-ups (ios/App/Mind.swift, `run`): so it's asked before the thinking, after it, or from inside a look-up, and never beside it.
import { argsFor, read as parsed } from '../mind/brain.ts';
import { tidied } from '../mind/check.ts';
import type { Args, Brain, Ctx } from '../mind/types.ts';
import type { Asks, SmallAsk } from './whole-types.ts';

/** How long one's waited for, in ms. */
export const SMALL = { large: 6000, small: 4000 } as const;
export async function small(o: SmallAsk & { brain: Brain | null; signal: AbortSignal }): Promise<Args | null> {
  const { brain, signal } = o; if (!brain || signal.aborted || !o.text.trim()) return null; const stop = new AbortController(), end = () => stop.abort(); signal.addEventListener('abort', end); let t: ReturnType<typeof setTimeout> | undefined;
  try {
    const got = await Promise.race([brain.run({ instructions: o.instructions, text: o.text, shape: o.shape, most: o.most, signal: stop.signal }), new Promise<null>((ok) => { t = setTimeout(() => { stop.abort(); ok(null); }, o.wait ?? SMALL[brain.size]); }), new Promise<null>((ok) => { stop.signal.addEventListener('abort', () => ok(null)); })]); if (!got || signal.aborted) return null;
    const a = argsFor(o.shape, got.json ?? parsed(got.text)); return o.shape.every((f) => f.may || a[f.name] !== undefined) ? a : null;
  } catch { return null; } finally { clearTimeout(t); signal.removeEventListener('abort', end); }
}
/** The same, for a look-up to ask with (`Ctx.small`). */
export const asksOf = (brain: Brain | null, signal: AbortSignal): Asks => (o) => small({ ...o, brain, signal });
/** Something written once, by instructions of its own (`how`), for whoever asked to hold to what it should be. Nothing else is written by it. */
export const writesOnce = (brain: Brain, signal: AbortSignal): Ctx['write'] => async (o) => { if (!o.how || signal.aborted) return null; const got = await brain.run({ instructions: o.how, text: o.about, most: o.most ?? 300, signal }).catch(() => null); return got && !signal.aborted && tidied(got.text) || null; };
