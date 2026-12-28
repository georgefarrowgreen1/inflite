// Whether a notice that has waited is still so. Whoever sent it knows: a chat may have been read since, or left, a letter put
// in the Bin, and something shared may be somewhere they've been taken out of.
import { Refused, type NoticeKind } from '@inflite/contract';
import { iso } from '@inflite/server';
import { actorOf, asking, broke, system, type Env, type Note } from './types.ts';

interface Waited { at: number; note: Note }
/** Those of these that aren't so any more. One that can't be asked about is still told: better that than never. */
export async function over<T extends Waited>(env: Env, account: string, all: T[]): Promise<T[]> {
  const of = (kind: NoticeKind) => all.filter((k) => k.note.kind === kind && k.note.tag), chats = of('chat'), mail = of('mail'), { CHAT, MAIL } = env, me = system(account);
  const gone = async (some: T[], ask: () => Promise<{ over: string[] }>): Promise<T[]> => { if (!some.length) return []; try { const no = new Set((await ask()).over); return some.filter((k) => no.has(k.note.tag!)); } catch (e) { if (!(e instanceof Refused)) broke('still', e); return []; } };
  /** One about something shared, by its tag: whether they can still see it. It's asked as them, so it's core's own rules that say. */
  const unseen = async (tag: string): Promise<boolean> => {
    const [, of, id] = /^(item|space)-(.+)$/.exec(tag) ?? []; if (!id) return false;
    if (of === 'space') return !(await asking(env.CORE, me, 'spaces.accounts', { params: { id } })).body.accounts.includes(account);
    const actor = await actorOf(env, account, 'system'); if (!actor) return true;
    try { await asking(env.CORE, actor, 'items.get', { params: { id } }); return false; } catch (e) { if (e instanceof Refused && e.code === 'not_found') return true; throw e; }
  }, shared = of('space'), tags = [...new Set(shared.map((k) => k.note.tag!))];
  return (await Promise.all([
    ...tags.map((tag) => gone(shared.filter((k) => k.note.tag === tag), async () => ({ over: await unseen(tag) ? [tag] : [] }))),
    CHAT ? gone(chats, async () => (await asking(CHAT, me, 'chat.still', { body: { told: chats.map(({ at, note: { tag, chat } }) => ({ tag: tag!, at: iso(at), ...(chat ? { chat } : {}) })) } })).body) : [],
    MAIL ? gone(mail, async () => (await asking(MAIL, me, 'mail.still', { body: { tags: mail.map((k) => k.note.tag!) } })).body) : [],
  ])).flat();
}
