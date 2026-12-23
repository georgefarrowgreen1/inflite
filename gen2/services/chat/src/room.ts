// How much of their room someone's chats fill.
import { mostOf, type C, type Views } from './env.ts';

export const roomViews: Views<'chat.room'> = {
  async 'chat.room'(c: C<'chat.room'>) { const r = await c.env.DB.prepare('SELECT words, files FROM room WHERE account = ?1').bind(c.actor.account).first<{ words: number; files: number }>(); return { words: r?.words ?? 0, files: r?.files ?? 0, most: mostOf(c.env) }; },
};
