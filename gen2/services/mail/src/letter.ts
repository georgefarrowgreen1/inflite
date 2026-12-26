// The conversation something in their day was found in, by the name mail gave it (./found.ts).
import { Refused, type AnswerOf } from '@inflite/contract';
import type { Context, Handlers } from '@inflite/server';
import type { Env } from './env.ts';

const IN: Record<string, string> = { bill: 'bills', parcel: 'parcels', booking: 'bookings' };
/** Null when that letter's been deleted for good since. */
async function letter({ env, mine, query: { ref } }: Context<'mail.letter', Env>): Promise<AnswerOf<'mail.letter'>> {
  const n = ref.indexOf(':'), table = Object.hasOwn(IN, ref.slice(0, n)) && IN[ref.slice(0, n)]; if (!table) throw new Refused('not_found');
  return { thread: await env.DB.prepare(`SELECT m.thread FROM ${table} x JOIN messages m ON m.account = x.account AND m.id = x.message WHERE x.account = ?1 AND x.id = ?2`).bind(mine, ref.slice(n + 1)).first<string>('thread') };
}
export const letterViews: Pick<Handlers<'mail', Env>, 'mail.letter'> = { 'mail.letter': letter };
