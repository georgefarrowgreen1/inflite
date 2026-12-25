// Whether a notice that has waited is still so. Whoever sent it knows: a chat may have been read since, or left, and a letter put in the Bin.
import { Refused, type NoticeKind } from '@inflite/contract';
import { iso } from '@inflite/server';
import { asking, broke, system, type Env, type Note } from './types.ts';

interface Waited { at: number; note: Note }
/** Those of these that aren't so any more. One that can't be asked about is still told: better that than never. */
export async function over<T extends Waited>(env: Env, account: string, all: T[]): Promise<T[]> {
  const of = (kind: NoticeKind) => all.filter((k) => k.note.kind === kind && k.note.tag), chats = of('chat'), mail = of('mail'), { CHAT, MAIL } = env, me = system(account);
  const gone = async (some: T[], ask: () => Promise<{ over: string[] }>): Promise<T[]> => { if (!some.length) return []; try { const no = new Set((await ask()).over); return some.filter((k) => no.has(k.note.tag!)); } catch (e) { if (!(e instanceof Refused)) broke('still', e); return []; } };
  return (await Promise.all([
    CHAT ? gone(chats, async () => (await asking(CHAT, me, 'chat.still', { body: { told: chats.map(({ at, note: { tag, chat } }) => ({ tag: tag!, at: iso(at), ...(chat ? { chat } : {}) })) } })).body) : [],
    MAIL ? gone(mail, async () => (await asking(MAIL, me, 'mail.still', { body: { tags: mail.map((k) => k.note.tag!) } })).body) : [],
  ])).flat();
}
