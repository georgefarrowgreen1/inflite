// Marks on what's been said, and answers to it: one a person.
import { Refused } from '@inflite/contract';
import { broke, MIN, type C, type Views } from './env.ts';
import { markId, spread } from './feed.ts';
import { CAN_SAY } from './files.ts';
import { counted, filled, fits, heard, here, homeOf, inChat, MARK_SIZE, must, noBlock, notHere, parsed, saidTo, sizeOf, sure, whyFull } from './store.ts';
import { sealedFor, whySealed } from './said.ts';
import { tellOf } from './tell.ts';

interface Row { id: string; form: 1 | 2; body: string; wraps: string; at: number; size: number }
/** Someone who thinks again within this isn't news: the notice they were told by leads to what the answer is now. */
const AGAIN = 5 * MIN;

async function mark(c: C<'chat.mark'>): Promise<{ ok: true }> {
  const { env, actor: { account: me }, params: { id: chat, msg }, body: b } = c, db = env.DB, now = +c.now, s = await saidTo(db, me, chat, msg), { chat: { kind } } = await inChat(db, me, chat);
  if (s.note) throw new Refused('cannot', 'That can’t be marked.');
  for (let tries = 0; tries < 3; tries++) {
    const had = await db.prepare(`SELECT id, form, body, wraps, "at", ${MARK_SIZE} AS size FROM marks WHERE msg = ?1 AND "by" = ?2`).bind(msg, me).first<Row>(), at = Math.max(now, (had?.at ?? 0) + 1);
    // (whoever has it now: of ours, those there's a key for)
    const before = parsed<Record<string, string>>(had?.wraps, {}), have = Object.keys(before).filter((a) => had!.form === 1 || before[a]);
    // (nothing's changed under us: the one there is still the one we looked at)
    const same = must(db, 'SELECT 1 WHERE (SELECT "at" FROM marks WHERE msg = ?1 AND "by" = ?2) IS ?3', msg, me, had?.at ?? null);
    if ('none' in b) {
      // (whoever had it is told it's off, so who that was is kept, and nothing else is)
      if (!had?.body) return { ok: true };
      if (await sure(db, [here(db), same, db.prepare(`UPDATE marks SET body = '', wraps = ?3, "at" = ?4 WHERE msg = ?1 AND "by" = ?2`).bind(msg, me, JSON.stringify(Object.fromEntries(Object.keys(before).map((a) => [a, '']))), at), filled(db, me, { words: -had.size }), ...spread(db, 'mark', markId(msg, me), chat, { accounts: have })])) { heard(c, have); return { ok: true }; }
      if ((await homeOf(db)).home !== 'here') throw notHere(); continue;
    }
    if (had?.id === b.id && had.body === b.body) return { ok: true };
    if (s.back !== null || await db.prepare('SELECT 1 FROM said WHERE id = ?1 AND back IS NOT NULL').bind(msg).first()) throw new Refused('cannot', 'That’s been taken back.');
    if (await db.prepare('SELECT 1 FROM marks WHERE id = ?1').bind(b.id).first()) throw new Refused('already_done', 'Something else was marked under that id.');
    // (it's sealed for everyone here, and kept for those who have what it's on: not someone who came after, or who's blocked, or been blocked)
    const { results } = await db.prepare(`SELECT w.account, ${noBlock('w.account', '?2')} AS ok FROM wraps w WHERE w.msg = ?1`).bind(msg, me).all<{ account: string; ok: number }>(), may = (w: { account: string; ok: number }) => !!w.ok && Object.hasOwn(b.wraps, w.account), wraps = Object.fromEntries(results.filter(may).map((w) => [w.account, b.wraps[w.account]!])), whom = Object.keys(wraps), size = sizeOf(b.body, wraps), more = size - (had?.size ?? 0);
    // (someone who's left since, or blocked, and had the one before this: to them it's been taken off, with no key kept for them)
    const lost = results.filter((w) => !may(w) && Object.hasOwn(before, w.account)).map((w) => w.account), hear = [...whom, ...lost.filter((a) => have.includes(a))];
    if (await sure(db, [here(db), same, must(db, CAN_SAY, chat, me), sealedFor(db, chat, b), must(db, 'SELECT 1 FROM said s JOIN wraps w ON w.msg = s.id AND w.account = ?2 WHERE s.id = ?1 AND s.back IS NULL AND NOT EXISTS (SELECT 1 FROM marks WHERE id = ?3)', msg, me, b.id),
      ...counted(db, me, 'marks', 1, now), ...counted(db, me, 'words', size, now), more > 0 ? fits(env, me, { words: more }) : null, filled(db, me, { words: more }),
      db.prepare(`INSERT INTO marks (msg, "by", chat, id, form, "key", body, wraps, "at") VALUES (?1, ?2, ?3, ?4, 2, ?5, ?6, ?7, ?8) ON CONFLICT (msg, "by") DO UPDATE SET id = excluded.id, form = 2, "key" = excluded."key", body = excluded.body, wraps = excluded.wraps, was = NULL, "at" = excluded."at"`).bind(msg, me, chat, b.id, b.key, b.body, JSON.stringify({ ...wraps, ...Object.fromEntries(lost.map((a) => [a, ''])) }), at),
      ...spread(db, 'mark', markId(msg, me), chat, { accounts: hear })])) {
      heard(c, hear); const n = whom.includes(s.by) && (!had || (b.answer && had.at < now - AGAIN)) ? await tellOf(db, s.by, { is: b.answer ? 'answer' : 'mark', by: me, msg, chat: { id: chat, kind } }, now).catch((e) => (broke('tell', e), null)) : null; if (n) c.tell(n); return { ok: true };
    }
    await saidTo(db, me, chat, msg); await whySealed(db, me, chat, b); await whyFull(env, me, { room: { words: Math.max(0, more) }, counts: { marks: 1, words: size } }, now);
  }
  throw new Refused('busy', undefined, { retry: 2 });
}

export const markViews: Views<'chat.mark'> = { 'chat.mark': mark };
