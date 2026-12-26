// What whoever runs InFlite asks of all of it at once: a way back in for someone, and how it stands with the first generation.
// And the contact page, which anyone may write on. Each is part the front door's: no one service knows enough to answer.
import { Refused, type Actor, type AnswerOf, type BodyOf, type FirstLook } from '@inflite/contract';
import { asSystem, itself, letter, send, within } from './calls.ts';
import type { Special, World } from './env.ts';
import { leansOn, standings } from './older.ts';

/** What's asked of every service, by ./older.ts. One that didn't answer is something left (in `parts` or `rest`), or among the `silent`. */
export interface Asks { leansOn: typeof leansOn; standings: typeof standings }
const sure = (a: Actor) => { if (!a.fresh) throw new Refused('confirm'); };
const GONE = 'There’s no older InFlite here any more.';
const day = (at: string, zone: string) => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', timeZone: zone }).format(Date.parse(at));

/** What everyone's called, to say whose something is: it's only answered with. Null when it couldn't be had, and then what's left is said without. */
const namesOf = (w: World): Promise<Map<string, string> | null> => send(w, 'people.all', { ...itself('acc_inflite'), role: 'owner' }).then((r) => new Map(r.people.map((p) => [p.account, p.name])), () => null);
/** What stops the address moving here, and what stops the first one being stopped. Asked afresh each time, and whatever isn't known counts as something left. */
async function look(w: World, ask: Asks): Promise<FirstLook> {
  const none = { can: false, move: true, left: [], waiting: { found: 0, brought: 0, stuck: [] } }; if (!w.env.GEN1) return { join: 'gone', ...none };
  const { parts, whose, rest, asleep, quiet, first, moves } = await ask.leansOn(w), waiting = first ? { found: first.found, brought: first.brought, stuck: first.stuck } : none.waiting;
  if (first?.join === 'shut') return { ...none, join: 'shut', ...(first.since ? { since: first.since } : {}), waiting };
  const some = parts.filter((p) => p.n), names = some.length ? await namesOf(w) : null, people = some.map(({ part, say, n }) => ({ part, say, n, ...(names ? { who: (whose[part] ?? []).flatMap((account) => { const name = names.get(account); return name === undefined ? [] : [{ account, name }]; }) } : {}) })), others = rest.filter((r) => r.n), behind = parts.filter((p) => p.chose).map(({ part, chose }) => ({ part, n: chose })), left = [...people, ...others.map((r) => ({ part: r.what, say: r.say, n: r.n }))];
  if (!first && !left.length) left.push({ part: 'first', say: 'InFlite couldn’t check how it stands with the older one.', n: 1 });
  return { join: 'on', ...(first?.since ? { since: first.since } : {}), ...(quiet ? { quiet } : {}), can: !!quiet && !left.length && Date.parse(quiet) <= Date.now(), move: !!first && !people.length && !others.some((r) => r.stops === 'both'), left, ...(asleep ? { asleep } : {}), ...(behind.length ? { behind } : {}), ...(moves === undefined ? {} : { moves }), waiting };
}
/** Why it can't be stopped yet, in the words of the first thing that stands in the way. */
function whyNot(l: FirstLook, zone: string): string {
  const [one, ...more] = l.left; if (one) return `The older InFlite is still needed. ${one.say}${more.length ? ` There ${more.length === 1 ? 'is one more thing' : `are ${more.length} more things`} like that.` : ''}`;
  return l.quiet ? `The older InFlite can be stopped from ${day(l.quiet, zone)}, once a month has gone by with nothing sent to it.` : 'The older InFlite is still needed: inflite.ai hasn’t moved to this one yet.';
}
/** Whether nothing of theirs has come across, so that there's nothing in their account to be seen. Anything that can't say is taken to have something. */
async function bare(w: World, ask: Asks, account: string): Promise<boolean> {
  try {
    // (what's in it is looked at too: something that came and went back is said to be neither here nor on its way, and some of it, or its copy in the Bin, still is)
    const as = itself(account), one = { query: { limit: 1 } }, [had, { moves }, ...kept] = await within(Promise.all([ask.standings(w, [account]), send(w, 'moves.list', as), send(w, 'items.list', as, one), send(w, 'bin.list', as, one)]), 10e3);
    return !had.silent.length && !had.rows.some((r) => r.account === account && r.is === 'here') && moves.every((m) => m.state === 'offered') && kept.every((k) => !k.items.length);
  } catch { return false; }
}

export const runBy = (ask: Asks): Special => ({
  // (sent before the answer, since the answer says where it went: a link nobody was sent is no way in, and one that couldn't be stopped wasn't told of.
  // Without the request's key: an answer kept by one is kept as it was given, and this one has the way in written out)
  'people.help': async (w, a, i) => {
    sure(a); const { post, ...r } = await send(w, 'identity.help', asSystem(a), { body: { account: i.params.id, bare: await bare(w, ask, i.params.id) } }); if (!post) return r;
    try { await letter(w, post); return r; } catch (e) {
      if (post.kind === 'back-link') throw new Refused((e as Refused).code, 'The email with the way in couldn’t be sent, so nobody has it. Try again later.', { retry: (e as Refused).extra?.retry });
      return { ...r, told: Math.max(0, r.told - 1) } satisfies AnswerOf<'people.help'>;
    }
  },
  // (someone who never comes would keep it there for good. What of theirs moved, and how far, is all that's said: never what it was)
  'people.move': async (w, a, i) => {
    sure(a); if (!w.env.GEN1) throw new Refused('cannot', GONE); const { accounts } = await send(w, 'identity.older', itself('acc_inflite')); if (!accounts.includes(i.params.id)) throw new Refused('cannot', 'They have nothing in the older InFlite to bring.');
    const { moves } = await send(w, 'moves.run', asSystem(a), { body: { account: i.params.id }, key: w.key }); if (!moves.length) throw new Refused('cannot', 'Moving things across hasn’t been opened yet.');
    return { moves: moves.map(({ id, state }) => ({ id, state })) } satisfies AnswerOf<'people.move'>;
  },
  'first.look': (w) => look(w, ask),
  'first.join': async (w, a, i) => {
    sure(a); if (!w.env.GEN1) throw new Refused('cannot', GONE);
    // (using it again waits for nothing: it's how a mistake is undone)
    if (i.body.to === 'shut') { const l = await look(w, ask); if (l.join === 'shut') return l; if (!l.can) throw new Refused('cannot', whyNot(l, a.zone)); }
    await send(w, 'identity.join', asSystem(a), { body: i.body, key: w.key }); return look(w, ask);
  },
  // (`sent` is a field no person sees. What fills it in is told the same as anyone, so that it learns nothing)
  'contact.send': async (w, _, { body: { sent, ...b } }) => {
    const take = (key?: string) => send(w, 'letter.take', itself('acc_inflite'), { body: { ...b, from: w.ip } satisfies BodyOf<'letter.take'>, key });
    // (sent again from another address, or with a word changed, it isn't what that key was used for: better kept twice than refused)
    if (!sent) await take(w.key).catch((e: Refused) => { if (!w.key || e.code !== 'bad_request') throw e; return take(); }); return { ok: true };
  },
});
export const run: Special = runBy({ leansOn, standings });
