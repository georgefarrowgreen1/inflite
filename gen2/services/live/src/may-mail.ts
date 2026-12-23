// Whether someone has Mail, which mail decides (services/mail/src/allowed.ts). Asked before a mailbox is connected or
// looked at, and before anything is said about what's come: what was queued may have waited since it was turned off.
import { Refused, type Actor, type FoundJob } from '@inflite/contract';
import { asking, system, type Env } from './types.ts';

export const NO_MAIL = 'You don’t have Mail here. The owner of this InFlite can turn it on for you.';
export async function mayMail(env: Env, a: Actor): Promise<boolean> {
  if (!env.MAIL || a.role === 'owner') return true; if (a.role === 'guest') return false;
  // (a mail from before there was such a question: everyone has it)
  try { return (await asking(env.MAIL, a, 'mail.access')).body.on; } catch (e) { if (e instanceof Refused && e.code === 'not_found') return true; throw e; }
}
/** What was found, without the mail that's no longer theirs to be told of. What was found in it stays. (Chat's clock tells people this way too, and has nothing to do with Mail.) */
export async function stillTheirs(env: Env, j: FoundJob): Promise<FoundJob> {
  if (!j.received?.length && !j.tell?.some((t) => t.kind === 'mail') || await mayMail(env, system(j.account))) return j;
  return { ...j, received: undefined, tell: j.tell?.filter((t) => t.kind !== 'mail') };
}
