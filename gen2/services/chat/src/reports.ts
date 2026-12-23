// What people report, to whoever runs InFlite. The one place that opens anything: a message whose own key came with the report. That
// key opens the one message and no other, and it's let go of at once: what's kept is the words, for whoever reads the report.
import { Refused, type AnswerOf } from '@inflite/contract';
import { openShown, type About } from '@inflite/crypto/chat.ts';
import { iso, newId } from '@inflite/server';
import { HOUR, type C, type Views } from './env.ts';
import { counted, parsed, peopleAround, saidTo, sure, whyFull, type SaidRow } from './store.ts';
import { isBlocked, say } from './asks.ts';
import { ownerOf } from './me.ts';
import { tellOf } from './tell.ts';

type Report = AnswerOf<'chat.reports'>['reports'][number]; type Kept = Omit<Report['said'][number], 'at'> & { at: number };
interface Row { id: string; by: string; who: string; why: Report['why']; note: string | null; said: string | null; at: number; done: number | null; by_name: string | null; who_name: string | null }
/** About as much as is worth giving at once, in letters. */
const PAGE = 4e6;
const CHANGED = 'One of those messages has changed since. Look at it again, then send the report.', LEFT = 'Someone who’s left';

/** What a message comes to in words, whatever was in it: what's typed, what a card says, and that there were files. Those stay sealed, so no key to one is kept. */
export function wordsOf(b: unknown): string {
  const o = (x: unknown) => x && typeof x === 'object' && !Array.isArray(x) ? x as Record<string, unknown> : {}, s = (x: unknown) => typeof x === 'string' ? x.trim() : '', body = o(b), card = o(body.card), all = (x: unknown) => Array.isArray(x) ? x : [];
  const files = all(body.files).length, items = [...all(card.list).map((i) => s(o(i).t)), ...all(card.options).map((i) => s(o(i).starts))];
  return [s(body.t), [card.title, card.name, card.place, card.address, card.starts, card.notes, card.text].map(s).filter(Boolean).join('\n'), ...items.filter(Boolean).map((t) => `• ${t}`), files ? `(${files === 1 ? 'A file' : `${files} files`}, which can’t be opened here)` : ''].filter(Boolean).join('\n');
}
/** The words that were sent, opened with the key shown for them. Null: that doesn't open it. */
async function opened(s: SaidRow, k: string): Promise<string | null> {
  // (one that was locked to go later says so in its lock, until it's edited)
  for (const kind of s.form === 3 ? ['later', 'said'] as const : ['said'] as const) try { return wordsOf(await openShown<unknown>({ kind, chat: s.chat, id: s.id, n: s.n } satisfies About, s.key!, k, s.body!)); } catch { /* not with this */ }
  return null;
}

export const reportViews: Views<'chat.report' | 'chat.reports' | 'chat.report.done'> = {
  async 'chat.report'(c: C<'chat.report'>) {
    const db = c.env.DB, me = c.actor.account, b = c.body, now = c.now.getTime(); if (b.about === me) throw new Refused('cannot', 'That’s you.');
    if (!(await peopleAround(db, me)).includes(b.about) && !await isBlocked(db, me, b.about)) throw new Refused('not_found', 'They aren’t in any of your chats.');
    // (one at a time: each may be 48 KB to open)
    const said: Kept[] = []; for (const m of b.said) if (!said.some((x) => x.msg === m.msg)) {
      const at = await db.prepare('SELECT chat FROM said WHERE id = ?1').bind(m.msg).first<string>('chat'), s = await saidTo(db, me, at ?? '', m.msg); if (s.note) throw new Refused('bad_request');
      // Words are kept as sent only when they're opened here. Where there's nothing to open, because it's from the older InFlite or was taken back
      // after they'd seen it, they're whoever reports it's, and it says so.
      if (s.form === 1 || s.body === null) { said.push({ msg: s.id, by: s.by, at: s.at, t: m.t, checked: false }); continue; }
      const t = m.k ? await opened(s, m.k) : null; if (t === null) throw new Refused('cannot', CHANGED); said.push({ msg: s.id, by: s.by, at: s.at, t, checked: true });
    }
    // (sent again because its answer was lost, it's the one report)
    const words = JSON.stringify(said), again = await db.prepare('SELECT 1 FROM reports WHERE "by" = ?1 AND who = ?2 AND why = ?3 AND note IS ?4 AND said = ?5 AND "at" > ?6 AND done IS NULL').bind(me, b.about, b.why, b.note || null, words, now - HOUR).first(); if (again) return { ok: true as const };
    const ok = await sure(db, [...counted(db, me, 'reports', 1, now), db.prepare('INSERT INTO reports (id, "by", who, why, note, said, "at") VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)').bind(newId('rpt'), me, b.about, b.why, b.note || null, words, now)]);
    if (!ok) { await whyFull(c.env, me, { counts: { reports: 1 } }, now); throw new Refused('busy'); }
    const owner = await ownerOf(db); if (owner) { c.touch(owner, 'account'); if (owner !== me) say(c, await tellOf(db, owner, { is: 'report' })); } return { ok: true as const };
  },
  async 'chat.reports'(c: C<'chat.reports'>) {
    // (what's still to be dealt with first, and a page of it: each may be a megabyte, and someone could send twenty a day)
    const ORDER = 'done IS NOT NULL, "at" DESC, id', { results } = await c.env.DB.prepare(`SELECT r.*, a.name AS by_name, b.name AS who_name FROM (SELECT id AS one, row_number() OVER w AS nth, sum(coalesce(length(said), 0)) OVER w - coalesce(length(said), 0) AS before FROM reports WINDOW w AS (ORDER BY ${ORDER})) t
      JOIN reports r ON r.id = t.one LEFT JOIN people a ON a.account = r."by" LEFT JOIN people b ON b.account = r.who WHERE t.nth <= 200 AND t.before < ${PAGE} ORDER BY t.nth`).all<Row>();
    return { reports: results.map((r) => ({ id: r.id, by: { account: r.by, name: r.by_name ?? LEFT }, about: { account: r.who, name: r.who_name ?? LEFT }, why: r.why, ...(r.note ? { note: r.note } : {}), said: parsed<Kept[]>(r.said, []).map((s) => ({ ...s, at: iso(s.at) })), at: iso(r.at), ...(r.done ? { done: iso(r.done) } : {}) })) };
  },
  async 'chat.report.done'(c: C<'chat.report.done'>) {
    const r = await c.env.DB.prepare('UPDATE reports SET done = coalesce(done, ?2) WHERE id = ?1').bind(c.params.id, c.now.getTime()).run(); if (!r.meta.changes) throw new Refused('not_found'); c.touch(c.actor.account, 'account'); return { ok: true as const };
  },
};
