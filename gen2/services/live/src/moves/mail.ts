// The owner's mailbox, copied and switched by mail (services/mail/src/old). This asks for each step, a slice at a time, and
// says how it's going. Unlike the other areas it waits for them to press Switch, and then for a rule only they can change.
import type { Actor, AnswerOf } from '@inflite/contract';
import { mayMove, type Hands, type Mover, type Went } from '../moving.ts';
import { asking } from '../types.ts';

type Crossing = AnswerOf<'mail.cross'>;
type Do = 'look' | 'copy' | 'carry' | 'switch' | 'back' | 'again' | 'spare';
/** what's pressed, and what a slice left to be done. Any other step is only looked at */
const NEXT: Record<string, Do> = { '': 'copy', copy: 'copy', carry: 'carry', switch: 'switch', again: 'again', spare: 'spare' };
const NEEDS = { ready: 'switch', rule: 'rule', quiet: 'quiet' } as const, MIN = 60, HOUR = 3600;

const ask = async (h: Hands, actor: Actor, what: Do) => (await asking(h.env.MAIL!, actor, 'mail.cross', { body: { do: what, may: mayMove(h.env, 'mail', actor) } })).body;
/** The machine's words for where mail says it is, and when it's worth asking again. */
export function wentOf(c: Crossing): Went {
  const all = c.counts[0], base = { there: all?.there ?? null, here: all?.here ?? null, left: c.waiting, note: (c.problem ?? (c.stuck[0] ? `${c.stuck[0].what}: ${c.stuck[0].why}` : null))?.slice(0, 300) ?? null };
  switch (c.state) {
    case 'none': return { ...base, state: 'waiting', step: '', again: null };
    case 'copying': return { ...base, state: 'moving', step: 'carry', again: MIN };
    // (one that won't match is tried again for as long as mail has something left to try)
    case 'copied': return c.same ? { ...base, state: 'waiting', step: 'ready', again: null } : { ...base, state: 'stuck', step: 'carry', again: c.waiting ? 10 * MIN : null };
    case 'switching': return { ...base, state: 'moving', step: 'switching', again: MIN };
    // (moved from the moment it's switched, but not finished with until nothing comes, or is told of, the old way)
    case 'on': { const step = !c.direct ? 'rule' : c.loud ? 'quiet' : 'on'; return { ...base, state: 'moved', step, again: step !== 'on' || !c.told ? HOUR : null }; }
    case 'going back': return { ...base, state: 'returning', step: 'returning', again: MIN };
    case 'back': return { ...base, state: 'back', step: 'back', again: c.waiting ? HOUR : null };
  }
}
export const mail: Mover = {
  parts: [{ id: 'mail', name: 'Mail' }],
  go: async (h, actor, row) => wentOf(await ask(h, actor, NEXT[row.step] ?? 'look')),
  // (gone back already, there's only what it was given to be read in there)
  back: async (h, actor, row) => wentOf(await ask(h, actor, row.step === 'returning' || row.step === 'back' ? 'look' : 'back')),
  needs: (row) => (NEEDS as Record<string, 'switch' | 'rule' | 'quiet' | undefined>)[row.step],
};
