// What a device keeps here sealed to its own person: keys they trust, groups' lists, drafts. Two devices may each have changed
// one: whichever comes second is told so, and puts the two together before it sends it again.
import { keptMost, Refused } from '@inflite/contract';
import type { C, Views } from './env.ts';
import { spread } from './feed.ts';
import { hadChat, heard, inChat, must, sure } from './store.ts';

async function keep(c: C<'chat.keep'>): Promise<{ version: number }> {
  const { env: { DB: db }, actor: { account: me }, params: { name }, body: { box, version } } = c, chat = name === 'keys' ? null : name.slice(name.indexOf(':') + 1);
  // (the list of a group they've left says how far it had got with nobody in it, so that if they're added again an older one can't pass for new)
  const list = name.startsWith('list:'), IN = `SELECT 1 FROM members WHERE chat = ?1 AND account = ?2${list ? '' : ' AND left IS NULL'}`, there = async () => { if (chat) await (list ? hadChat : inChat)(db, me, chat); };
  if (box.length > keptMost(name)) throw new Refused('too_big'); await there();
  for (let tries = 0; tries < 3; tries++) {
    const had = await db.prepare('SELECT box, version FROM kept WHERE account = ?1 AND name = ?2').bind(me, name).first<{ box: string; version: number }>(), now = had?.version ?? 0;
    // (sent again, or the other device had just the same to say)
    if (had && had.box === box && (version === now || version === now - 1)) return { version: now };
    if (version !== now) throw new Refused('changed_elsewhere', undefined, { current: now }); if (!had && !box) return { version: 0 };
    if (await sure(db, [chat ? must(db, IN, chat, me) : null, must(db, 'SELECT 1 WHERE coalesce((SELECT version FROM kept WHERE account = ?1 AND name = ?2), 0) = ?3', me, name, version),
      db.prepare('INSERT INTO kept (account, name, box, version, "at") VALUES (?1, ?2, ?3, ?4, ?5) ON CONFLICT (account, name) DO UPDATE SET box = excluded.box, version = excluded.version, "at" = excluded."at"').bind(me, name, box, version + 1, +c.now), ...spread(db, 'kept', name, chat, { accounts: [me] })])) { heard(c, [me]); return { version: version + 1 }; }
    await there();
  }
  throw new Refused('busy', undefined, { retry: 2 });
}

export const keptViews: Views<'chat.keep'> = { 'chat.keep': keep };
