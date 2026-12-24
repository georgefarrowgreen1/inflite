// The owner's mailbox, copied and switched by mail (services/mail/src/old). This asks for each step, a slice at a time, and
// says how it's going. Unlike the other areas it waits for them to press Switch, and then for a rule only they can change.
import { Refused, type Actor, type AnswerOf } from '@inflite/contract';
import { quietOlder, wakeOlder } from '../hush.ts';
import { mayMove, wasOf, type Hands, type Mover, type MoveRow, type Went } from '../moving.ts';
import { asking, broke } from '../types.ts';
import { canTell } from './diary.ts';
import { goes } from './must.ts';

type Crossing = AnswerOf<'mail.cross'>;
type Do = 'look' | 'copy' | 'carry' | 'switch' | 'back' | 'again' | 'spare';
const NEEDS: Record<string, Went['needs']> = { ready: 'switch', rule: 'rule', quiet: 'quiet' }, MIN = 60, HOUR = 3600;
/** What's to be done next: what they pressed, or what a slice left to be done. Otherwise it's only looked at. (Once it has moved, a press is the step itself: nothing else is begun again there.) */
function nextOf(r: MoveRow): Do {
  if (r.state === 'moved') return r.step === 'again' || r.step === 'spare' ? r.step : 'look';
  return wasOf(r).asked?.step ?? (r.step === 'send' ? 'copy' : r.step === 'carry' || r.step === 'switch' ? r.step : 'look');
}

const ask = async (h: Hands, actor: Actor, what: Do) => (await asking(h.env.MAIL!, actor, 'mail.cross', { body: { do: what, may: mayMove(h.env, 'mail', actor) } })).body;
/** The machine's words for where mail says it is, and when it's worth asking again. */
export function wentOf(c: Crossing): Went {
  const all = c.counts[0], went = (state: MoveRow['state'], step: string, again: number | null): Went => ({ state, step, again, needs: NEEDS[step] ?? null, there: all?.there ?? null, here: all?.here ?? null, left: c.waiting, note: (c.problem ?? (c.stuck[0] ? `${c.stuck[0].what}: ${c.stuck[0].why}` : null))?.slice(0, 300) ?? null });
  switch (c.state) {
    case 'none': return went('waiting', 'send', null);
    case 'copying': return went('moving', 'carry', MIN);
    // (one that won't match is tried again for as long as mail has something left to try, and only then is it stuck)
    case 'copied': return c.same ? went('waiting', 'ready', null) : c.waiting ? went('moving', 'carry', 10 * MIN) : went('stuck', 'carry', null);
    case 'switching': return went('moving', 'switching', MIN);
    // (moved from the moment it's switched, but not finished with until nothing comes, or is told of, the old way)
    case 'on': { const step = !c.direct ? 'rule' : c.loud ? 'quiet' : c.told ? 'done' : 'telling'; return went('moved', step, step === 'done' ? null : HOUR); }
    case 'going back': return went('returning', 'returning', MIN);
    // (what the older one has still to read in is said on the page, which asks mail itself)
    case 'back': return went('back', 'back', null);
  }
}
const LOUD = 'Nothing here can tell you about new mail yet, so the older InFlite goes on as it was. Turn on notifications, and InFlite tells you instead.';
/** The older one's own notices, turned off once ours would come instead, if they weren't as it moved (../cross.ts): there may have been no device here to tell. What it can't do now is tried again at the next step. */
async function hushed(h: Hands, actor: Actor): Promise<boolean> {
  try {
    if (!await quietOlder(h.env, h.d, actor, 'mail')) return false; const { over } = (await asking(h.env.MAIL!, actor, 'mail.crossed', { body: { part: 'quiet', way: 'on' } })).body;
    // (they went back in that very moment)
    if (over) await wakeOlder(h.env, h.d, actor, 'mail'); return !over;
  } catch (e) { if (!(e instanceof Refused)) broke('hush', e, { area: 'mail' }); return false; }
}
/** Not finished with, then. `hush` is looked at again as soon as they've a device: `perhaps`, in ../moving.ts. */
const loud = async (h: Hands, w: Went): Promise<Partial<Went>> => { if (w.step !== 'done') return {}; const can = await canTell(h.env, h.account); return { step: 'hush', ...can ? { again: 10 * MIN } : { again: null, needs: 'notify', note: w.note ?? LOUD } }; };
export const mail: Mover = {
  parts: [{ id: 'mail', name: 'Mail' }], name: 'mail',
  /** (nobody but the owner has any there) */ bare: async (_, actor) => actor.role !== 'owner',
  // (a press is forgotten once mail has answered it, so that it's never done again by itself later)
  go: async (h, actor, row) => {
    const { asked, hushed: quiet } = wasOf(row), what = nextOf(row), c = await ask(h, actor, what), went = wentOf(c);
    // (one press for everything was a yes to this as well, but only with every bit of it here and the same. Written down before it's asked, and asked once: if mail won't after all, it's theirs to press)
    if (asked?.all && what !== 'switch' && c.state === 'copied' && c.same && !c.stuck.length && !c.waiting) return { ...went, state: 'moving', step: 'switch', needs: null, again: 0 };
    // (and when it has to come nobody has to press it: what stopped it may pass, or a message that couldn't be copied may yet be, so it's asked again)
    if (went.step === 'ready' && goes(h.env, row)) return { ...went, ...c.stuck.length || c.waiting ? { again: HOUR } : { state: 'moving', step: 'switch', needs: null, again: 10 * MIN }, ...asked?.step ? { was: { asked: { step: null } } } : {} };
    return { ...went, ...c.state === 'on' && c.told && !quiet && !await hushed(h, actor) ? await loud(h, went) : {}, ...(asked?.all && c.state === 'on' ? { was: { asked: null } } : asked?.step ? { was: { asked: { step: null } } } : {}) };
  },
  back: async (h, actor, row) => wentOf(await ask(h, actor, row.step === 'returning' ? 'look' : 'back')),
};
