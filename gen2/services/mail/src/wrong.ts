// "This isn't right": something found in a message goes, from Day too, and isn't looked for again from that sender.
import { Refused, type AnswerOf } from '@inflite/contract';
import { together, type Context, type Handlers } from '@inflite/server';
import { ownOf } from './addresses.ts';
import { counted, crossing, publish, uncounted } from './found.ts';
import { isGen1 } from './gen1box.ts';
import { usesGen1 } from './old/index.ts';
import { oneRow, threadOf } from './store.ts';
import { broke, parsed, type Chip, type Env } from './env.ts';

type Which = { account: string; ref: string; kind: Chip['kind']; senders: string[]; now: number };
/** It's marked, and not removed, so that it's put back just as it was: here, and in any other conversation about the same thing. */
async function marked(env: Env, w: Which, back: boolean): Promise<void> {
  const db = env.DB, { account, ref, kind } = w, to = back ? "json_remove(j.value, '$.wrong')" : "json_set(j.value, '$.wrong', json('true'))";
  const bill = kind === 'bill' ? { id: ref.slice(5), sender: await db.prepare('SELECT sender FROM bills WHERE account = ?1 AND id = ?2').bind(account, ref.slice(5)).first<string>('sender') } : null;
  await together(db, [
    // (a sender can get several of a kind wrong, so `ref` has them all, with a space between. Only once each is put back is that kind looked for again)
    ...(back ? [db.prepare('DELETE FROM misread WHERE account = ?1 AND ref = ?2').bind(account, ref), db.prepare("UPDATE misread SET ref = trim(replace(' ' || ref || ' ', ' ' || ?2 || ' ', ' ')) WHERE account = ?1 AND instr(' ' || ref || ' ', ' ' || ?2 || ' ') > 0").bind(account, ref)]
      : w.senders.map((s) => db.prepare("INSERT INTO misread (account, sender, kind, ref, at) VALUES (?1, ?2, ?3, ?4, ?5) ON CONFLICT (account, sender, kind) DO UPDATE SET ref = ref || ' ' || ?4 WHERE instr(' ' || ref || ' ', ' ' || ?4 || ' ') = 0").bind(account, s, kind, ref, w.now))),
    db.prepare(`UPDATE messages SET found = (SELECT json_group_array(json(CASE WHEN json_extract(j.value, '$.ref') = ?2 THEN ${to} ELSE j.value END)) FROM json_each(messages.found) j) WHERE account = ?1 AND instr(found, ?3) > 0`).bind(account, ref, JSON.stringify(ref)),
    // (what a bill is usually isn't worked out from one that was never right)
    ...(bill?.sender ? [(back ? counted : uncounted)(db, account, bill.id, bill.sender)] : []),
  ]);
}
async function wrong(c: Context<'mail.wrong', Env>): Promise<AnswerOf<'mail.wrong'>> {
  const { env, actor, mine, params: { id }, body: { ref, undo } } = c, db = env.DB, now = +c.now, back = !!undo;
  if (!await threadOf(db, mine, id)) { if (isGen1(id) && await usesGen1(env, actor)) throw new Refused('cannot', 'That one’s still in your first InFlite Mail. Say it isn’t right there.'); throw new Refused('not_found'); }
  if (await crossing(db, mine)) throw new Refused('busy', 'Your mail’s being moved. Try again in a few minutes.');
  const { results } = await db.prepare("SELECT from_address, found FROM messages WHERE account = ?1 AND thread = ?2 AND state = 'received' AND instr(found, ?3) > 0").bind(mine, id, JSON.stringify(ref)).all<{ from_address: string; found: string }>();
  const its = results.flatMap((m) => { const f = parsed<Chip[]>(m.found, []).find((x) => x.ref === ref); return f ? [{ sender: m.from_address, kind: f.kind, so: !f.wrong === back }] : []; }), first = its[0]; if (!first) throw new Refused('not_found', 'InFlite didn’t find that in this conversation.');
  const w: Which = { account: mine, ref, kind: first.kind, senders: [...new Set(its.map((x) => x.sender))], now }; await marked(env, w, back);
  // (all or nothing: gone from here and still in their day would leave no way to say so again. Asked for twice, what the first did stands)
  try { await publish(env, mine, now, { ref, back }); } catch (e) { broke('wrong', e); if (!its.every((x) => x.so)) await marked(env, w, !back); throw new Refused('busy'); }
  c.touch(mine, 'mail'); return { thread: await oneRow(env, mine, id, await ownOf(env, mine), await usesGen1(env, actor)) };
}
export const wrongViews: Pick<Handlers<'mail', Env>, 'mail.wrong'> = { 'mail.wrong': wrong };
