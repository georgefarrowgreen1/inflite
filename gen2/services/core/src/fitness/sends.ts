// Recordings on their way to another service, and how the last ones went.
import { Refused, type FitActivity, type Sport } from '@inflite/contract';
import { iso, together, type Handlers } from '@inflite/server';
import { nameOf } from '../apply.ts';
import type { Env } from '../env.ts';
import { dataOf } from '../store.ts';
import { mine } from './activities.ts';
import { passOver } from './arrive.ts';
import { LIMITS, roomUsed, toSend } from './bytes.ts';
import { ROOM } from './now.ts';
import { settingsOf } from './settings.ts';
import { known } from './work.ts';

type State = 'waiting' | 'sending' | 'sent' | 'had' | 'failed';
/** How long live has to send one it was given before it's given out again, how long one that failed waits when nobody says, and how many times it's tried. */
const HELD = 15 * 60e3, AGAIN = 36e5, TIMES = 3;
const saySent = (dest: string, state: State, error: string | null) => { const to = nameOf(dest); return { waiting: `Waiting to go to ${to}`, sending: `On its way to ${to}`, sent: `On ${to}`, had: `${to} had it already`, failed: error ?? `${to} didn’t take it. Try again.` }[state]; };
/** How sending it went, for its page. */
export async function sentOf(db: D1Database, item: string): Promise<FitActivity['sent']> { const s = await db.prepare('SELECT dest, state, error FROM fit_sends WHERE item = ?1 ORDER BY at DESC LIMIT 1').bind(item).first<{ dest: string; state: State; error: string | null }>(); return s && { to: s.dest, state: s.state, say: saySent(s.dest, s.state, s.error) }; }

export const sendViews: Pick<Handlers<'core', Env>, 'fitness.send' | 'fitness.wanted' | 'fitness.passed'> = {
  async 'fitness.send'(c) {
    const db = c.env.DB, me = c.actor.account, { to } = c.body, { row, fit, sources } = await mine(c, c.params.id), name = nameOf(to), now = +c.now;
    const had = await db.prepare('SELECT state, error FROM fit_sends WHERE item = ?1 AND dest = ?2').bind(row.id, to).first<{ state: State; error: string | null }>(); if (had && had.state !== 'failed') return { state: had.state, say: saySent(to, had.state, null) };
    if (sources.some((s) => s.source === to && s.gone === null)) return { state: 'had' as const, say: saySent(to, 'had', null) };
    if (!toSend(fit, sources)) throw new Refused('cannot', `There’s no recording of this one to send to ${name}.`);
    if (!sources.some((s) => s.source === 'inflite' || s.source === 'older')) throw new Refused('cannot', `Only what’s recorded or added here goes to ${name} from here. This one came from ${nameOf(sources[0]!.source)}.`);
    await db.prepare("INSERT INTO fit_sends (account, item, dest, state, due, at) VALUES (?1, ?2, ?3, 'waiting', ?4, ?4) ON CONFLICT (item, dest) DO UPDATE SET state = 'waiting', tries = 0, due = excluded.due, error = NULL, at = excluded.at").bind(me, row.id, to, now).run();
    c.touch(me, 'fitness'); return { state: 'waiting' as const, say: saySent(to, 'waiting', null) };
  },
  async 'fitness.wanted'(c) {
    const db = c.env.DB, me = c.actor.account, { connector, limit } = c.body, now = +c.now, most = limit + 1;
    const [fetch, send, used] = await Promise.all([
      db.prepare("SELECT s.ref, s.tries, coalesce(json_extract(s.said, '$.start'), a.start) AS starts FROM fit_sources s JOIN items i ON i.id = s.item JOIN fit_activities a ON a.item = s.item WHERE s.account = ?1 AND s.source = ?2 AND s.file = 'wanted' AND s.gone IS NULL AND i.deleted IS NULL AND (s.due IS NULL OR s.due <= ?3) ORDER BY starts DESC, s.ref LIMIT ?4").bind(me, connector, now, most).all<{ ref: string; tries: number; starts: number }>(),
      db.prepare("SELECT s.item FROM fit_sends s JOIN items i ON i.id = s.item JOIN fit_activities a ON a.item = s.item WHERE s.account = ?1 AND s.dest = ?2 AND s.state IN ('waiting', 'sending') AND s.due <= ?3 AND i.deleted IS NULL ORDER BY a.start DESC, s.item LIMIT ?4").bind(me, connector, now, most).all<{ item: string }>(), roomUsed(db, me)]);
    // (with next to no room left nothing's asked for: one that didn't fit would be passed over for good, and what there is is for what's recorded here)
    if (used > ROOM - LIMITS.each) fetch.results.length = 0;
    // (what they wrote about one is theirs, and goes only if they've said so)
    const all = await known(db, send.results.slice(0, limit).map((s) => s.item)), noted = all.size > 0 && (await settingsOf(db, me)).settings.stravaNotes, going = [...all.values()].flatMap((k) => { const what = k.fit && toSend(k.fit, k.sources); if (!what) return []; const d = dataOf<'activity'>(k.row); return [{ item: k.row.id, title: k.row.title, sport: d.sport as Sport, indoor: !!d.indoor, ...(noted && d.notes ? { notes: d.notes } : {}), kind: what.kind }]; }), none = [...all.keys()].filter((id) => !going.some((g) => g.item === id)), of = 'dest = ?1 AND item IN (SELECT value FROM json_each(?2))';
    // (given out once: it's asked for again only if nothing's heard of it)
    await together(db, [going.length ? db.prepare(`UPDATE fit_sends SET state = 'sending', due = ?3 WHERE ${of}`).bind(connector, JSON.stringify(going.map((g) => g.item)), now + HELD) : null, none.length ? db.prepare(`UPDATE fit_sends SET state = 'failed', error = 'There’s no recording of this one any more.' WHERE ${of}`).bind(connector, JSON.stringify(none)) : null].filter((x) => x !== null)); if (all.size) c.touch(me, 'fitness');
    return { fetch: fetch.results.slice(0, limit).map((f) => ({ ref: f.ref, starts: iso(f.starts), tries: f.tries })), send: going, more: fetch.results.length > limit || send.results.length > limit };
  },
  async 'fitness.passed'(c) {
    const db = c.env.DB, me = c.actor.account, { connector, ref, item, did, ok, had, to, again, say } = c.body, now = +c.now;
    if (did === 'fetch') {
      if (!ref) throw new Refused('bad_request', 'Say which one.', { field: 'ref' });
      if (ok) await passOver(c, connector, ref, 'none'); else if (again === undefined) await passOver(c, connector, ref);
      else await db.prepare("UPDATE fit_sources SET due = ?4, tries = tries + ?5 WHERE account = ?1 AND source = ?2 AND ref = ?3 AND file = 'wanted'").bind(me, connector, ref, now + again * 1000, say === undefined ? 0 : 1).run(); return { ok: true as const };
    }
    if (!item) throw new Refused('bad_request', 'Say which one.', { field: 'item' });
    const s = await db.prepare('SELECT tries FROM fit_sends WHERE account = ?1 AND item = ?2 AND dest = ?3').bind(me, item, connector).first<{ tries: number }>(); if (!s) return { ok: true as const };
    const set = (state: State, tries: number, due: number, error: string | null, there: string | null = null) => db.prepare('UPDATE fit_sends SET state = ?4, tries = ?5, due = ?6, error = ?7, ref = coalesce(?8, ref), at = ?9 WHERE account = ?1 AND item = ?2 AND dest = ?3').bind(me, item, connector, state, tries, due, error, there, now);
    // (what's there now is a place it's from, so that when it comes back in their list it's known)
    if (ok) await together(db, [set(had ? 'had' : 'sent', s.tries, now, null, to ?? null), ...to ? [db.prepare("INSERT OR IGNORE INTO fit_sources (account, source, ref, item, said, at) SELECT ?1, ?2, ?3, id, '{}', ?5 FROM items WHERE id = ?4 AND owner = ?1").bind(me, connector, to, item, now)] : []]);
    else if (say === undefined && again !== undefined) await set('waiting', s.tries, now + again * 1000, null).run();
    else { const tries = s.tries + 1, over = again === undefined || tries >= TIMES; await set(over ? 'failed' : 'waiting', tries, now + (again === undefined ? AGAIN : again * 1000), over ? say ?? null : null).run(); if (over) c.tell({ account: me, title: `${nameOf(connector)} didn’t take what you recorded`, body: 'Open it to try again.', url: `/fitness/activities/${item}`, tag: `ride:${item}`, kind: 'fitness' }); }
    c.touch(me, 'fitness'); return { ok: true as const };
  },
};
