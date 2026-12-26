// What's been read and put away here, done in the mailbox it came from too. What there is to do waits in mail until it's
// been done, so a job that's lost, or run twice, does no harm. (./account.ts says whether the mailbox may be told at all.)
import { Refused, SignedOut, TryLater, callIt, type Api, type Connector } from '@inflite/contract';
import { Stopped } from './runtime.ts';
import { asking, system, type Env } from './types.ts';

const EACH = 100, ROUNDS = 20;
/** Those being told now, and those to be told again after. */
const now = new Map<string, Promise<void>>(), next = new Map<string, Promise<void>>();
/** Throws TryLater, or tells mail how it went. `last`: it won't be tried again until mail next asks. One at a time to each mailbox: several put away one after
 *  another ask at once, and two moving the same message could copy it twice, or lose what it's called there. All that ask meanwhile are answered by one more go. */
export function tellMailbox(env: Env, account: string, c: Connector, api: Api, last: boolean): Promise<void> {
  const k = `${account} ${c.id}`, begin = () => { const p = tell(env, account, c, api, last).finally(() => { if (!next.has(k)) now.delete(k); }); now.set(k, p); return p; }, going = now.get(k); if (!going) return begin();
  const after = next.get(k) ?? going.catch(() => {}).then(() => { next.delete(k); return begin(); }); next.set(k, after); return after;
}
async function tell(env: Env, account: string, c: Connector, api: Api, last: boolean): Promise<void> {
  const mail = env.MAIL!, me = system(account), params = { id: c.id };
  const say = (done: { uid: string; n: number; now?: string }[], failed?: string) => asking(mail, me, 'mail.marked', { params, body: { done, ...(failed ? { failed: failed.slice(0, 300) } : {}) } });
  for (let round = 0; round < ROUNDS; round++) {
    const { mirror, marks } = (await asking(mail, me, 'mail.marks', { params, query: { limit: EACH } })).body; if (!mirror || !marks.length) return;
    try {
      const wish = new Map(marks.map((m) => [m.uid, m.n])), { done } = await c.mark!({ changes: marks.map(({ n: _, ...m }) => m), api }), took = done.filter((x) => wish.has(x.uid));
      if (took.length) await say(took.map((x) => ({ uid: x.uid, n: wish.get(x.uid)!, ...(x.now ? { now: x.now } : {}) })));
      // (some it couldn't do just now: asked again a little later, rather than at once and for ever)
      if (took.length < marks.length) throw new TryLater(300, `${callIt(c.name, true)} didn’t take all of it`);
    } catch (e) {
      if (e instanceof Refused && !['source_signed_out', 'source_down', 'busy', 'slow_down', 'broken'].includes(e.code)) { await say([], e.message); return; }
      if (e instanceof TryLater && last) { await say([], `${callIt(c.name, true)} isn’t answering.`); return; }
      // (something else went wrong, every time: mail is told as much, and it's in the log as any fault is)
      if (last && !(e instanceof Refused || e instanceof TryLater || e instanceof SignedOut || e instanceof Stopped)) await say([], `${callIt(c.name, true)} sent something InFlite couldn’t read.`); throw e;
    }
  }
  throw new TryLater(60, 'there’s more to tell it');
}
