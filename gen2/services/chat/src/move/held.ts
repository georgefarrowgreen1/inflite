// What a device still had of the older Chat that isn't there any more. It can't put words in anyone's mouth: what one person brings is
// there for them alone, until the other's device brings the very same, or the older Chat says so itself.
import { Refused } from '@inflite/contract';
import { hashText } from '@inflite/server';
import { KEEPS, MIN, type Views } from '../env.ts';
import { spread } from '../feed.ts';
import { counted, filled, heard, must, pairKey, parsed, personOf, sizeOf, whyFull } from '../store.ts';
import { isOldId } from './old.ts';
import { idOf, insert, placer, turns, wasOf } from './talk.ts';
import { afresh, write } from './who.ts';

const MOST = 70 * 1024, MARK = 4000;
type Turned = 'between' | 'big' | 'future' | 'other';

export const heldViews: Views<'chat.held'> = {
  'chat.held': async (c) => {
    const { DB: db } = c.env, me = c.actor.account, now = +c.now, p = await personOf(db, me); let kept = 0, had = 0; const turned: { id: string; why: Turned }[] = [];
    if (!p) throw new Refused('not_found', 'Open Chat first, then try again.');
    const no = (id: string, why: Turned) => { turned.push({ id, why }); }, mine = p.gen1;
    // Whose it can be: this person's, or someone's they've a chat with, and in that chat.
    const { results: pairs } = await db.prepare("SELECT c.id, c.pair, o.account, o.gen1 FROM members m JOIN chats c ON c.id = m.chat AND c.kind = 'pair' JOIN members x ON x.chat = c.id AND x.account <> ?1 JOIN people o ON o.account = x.account WHERE m.account = ?1").bind(me).all<{ id: string; pair: string; account: string; gen1: string | null }>();
    const { results: groups } = await db.prepare("SELECT c.id, c.was, x.account, o.gen1 FROM members m JOIN chats c ON c.id = m.chat AND c.was IS NOT NULL JOIN members x ON x.chat = c.id JOIN people o ON o.account = x.account WHERE m.account = ?1").bind(me).all<{ id: string; was: string; account: string; gen1: string | null }>();
    const where = (w: { from: string; to?: string; group?: string }) => {
      if (!mine) return null;
      if (w.group) { const in2 = groups.filter((g) => g.was === w.group), by = in2.find((g) => g.gen1 === w.from); return by && !w.to ? { chat: by.id, by: by.account, to: { group: w.group } } : null; }
      const other = w.from === mine ? w.to : w.to === mine ? w.from : null, x = other && other !== mine ? pairs.find((q) => q.gen1 === other && q.pair === pairKey(me, q.account)) : null; return x ? { chat: x.id, by: w.from === mine ? me : x.account, to: { to: w.to! } } : null;
    };
    /** What they've deleted here for themselves. A device that still has it doesn't bring it back. */
    const { results: outs } = await db.prepare("SELECT substr(id, 6) AS msg FROM feed WHERE account = ?1 AND kind = 'out' AND id IN (SELECT 'said ' || value FROM json_each(?2))").bind(me, JSON.stringify([...c.body.said.map((h) => idOf.said(h.was.id)), ...c.body.marks.map((h) => idOf.said(h.msg))])).all<{ msg: string }>(), letGo = new Set(outs.map((r) => r.msg));
    /** One that could be kept, or why it couldn't. The same in it twice is one. */
    const looked = <T extends { was: { id: string; from: string; to?: string; group?: string; type: string; sentAt: number }; body: string; box?: string }>(all: T[], type: 'msg' | 'react', most: number) => [...new Map(all.map((h) => [h.was.id, h])).values()].flatMap((h) => {
      const at = isOldId(h.was.id) && h.was.type === type && h.was.sentAt > 0 ? where(h.was) : null; if (!at) { no(h.was.id, 'between'); return []; }
      if (h.body.length > most) { no(h.was.id, 'big'); return []; } if (h.was.sentAt > now + MIN) { no(h.was.id, 'future'); return []; } 
      // (it's had its thirty days, so there's nothing more to be done with it)
      if (h.was.sentAt <= now - KEEPS) { had++; return []; } return [{ ...h, ...at, box: h.was.group ? h.box ?? '' : '' }];
    });
    const still = <T>(all: T[], of: (x: T) => string) => all.filter((x) => { const out = letGo.has(idOf.said(of(x))); if (out) had++; return !out; });
    const said = still(looked(c.body.said, 'msg', MOST), (h) => h.was.id), marks = still(looked(c.body.marks, 'react', MARK), (h) => h.msg), hashes = new Map(await Promise.all(said.map(async (h) => [h.was.id, await hashText(h.body)] as const)));

    for (const part of turns(said, (h) => h.body.length)) {
      const done = await afresh(async () => {
        const ids = JSON.stringify(part.map((h) => idOf.said(h.was.id))), chats = [...new Set(part.map((h) => h.chat))], out = { kept: 0, had: 0, no: [] as string[] };
        const { results: rows } = await db.prepare('SELECT s.id, s.chat, s."by", s.form, s.hash, s.back, s.edited, EXISTS (SELECT 1 FROM wraps w WHERE w.msg = s.id AND w.account = ?2) AS mine FROM said s WHERE s.id IN (SELECT value FROM json_each(?1))').bind(ids, me).all<{ id: string; chat: string; by: string; form: number; hash: string; back: number | null; edited: number | null; mine: number }>(), of = new Map(rows.map((r) => [r.id, r]));
        const fresh = [] as typeof part, also = [] as typeof part;
        for (const h of part) {
          const r = of.get(idOf.said(h.was.id)); if (!r) { fresh.push(h); continue; }
          if (r.chat !== h.chat || r.by !== h.by || r.hash !== hashes.get(h.was.id)) { if (r.mine && r.chat === h.chat && r.by === h.by && (r.back !== null || r.edited !== null)) out.had++; else out.no.push(h.was.id); } else if (r.mine) out.had++; else also.push(h);
        }
        const all = [...fresh, ...also]; if (!all.length) return out; const words = all.reduce((n, h) => n + sizeOf(h.body, { me: h.box }), 0);
        for (const chat of chats) {
          const mine2 = fresh.filter((h) => h.chat === chat).sort((a, b) => a.was.sentAt - b.was.sentAt), more = also.filter((h) => h.chat === chat); if (!mine2.length && !more.length) continue;
          const at = [...mine2.map((h) => h.was.sentAt)], used = at.length ? (await db.prepare('SELECT "at" FROM said WHERE chat = ?1 AND "at" BETWEEN ?2 AND ?3').bind(chat, at[0]!, at.at(-1)! + MIN).all<{ at: number }>()).results.map((r) => r.at) : [], free = placer(new Set(used)), theirs = more.length ? JSON.stringify(more.map((h) => ({ msg: idOf.said(h.was.id), box: h.box }))) : null;
          // (nobody's room is filled by what someone else says they wrote)
          await write(db, [must(db, 'SELECT 1 FROM members WHERE chat = ?1 AND account = ?2', chat, me), ...counted(db, me, 'words', [...mine2, ...more].reduce((n, h) => n + sizeOf(h.body, { me: h.box }), 0), now),
            ...(mine2.length ? insert(db, chat, mine2.map((h) => ({ id: idOf.said(h.was.id), by: h.by, at: free(h.was.sentAt), body: h.body, hash: hashes.get(h.was.id)!, size: h.by === me ? sizeOf(h.body, { me: h.box }) : 0, fade: null, was: JSON.stringify({ ...wasOf('msg', h.was.id, h.was.from, h.was.sentAt, h.to), held: 1 }), note: null, to: [{ account: me, box: h.box, read: null }] }))) : []),
            theirs ? db.prepare(`INSERT INTO wraps (msg, account, box) SELECT value->>'msg', ?2, value->>'box' FROM json_each(?1) WHERE true ON CONFLICT DO NOTHING`).bind(theirs, me) : null,
            // (a device had it, so it isn't new to them. One place says what is, so that's as far as something else that hasn't been read)
            db.prepare(`UPDATE members SET "read" = max("read", (SELECT min(max(CASE WHEN j.value IS NOT NULL THEN s."at" ELSE 0 END), coalesce(min(CASE WHEN j.value IS NULL AND s."at" > members."read" AND s."by" <> ?2 AND s.back IS NULL AND s.note IS NULL THEN s."at" - 1 END), 9e15)) FROM said s JOIN wraps w ON w.msg = s.id AND w.account = ?2 LEFT JOIN json_each(?3) j ON j.value = s.id WHERE s.chat = ?1)) WHERE chat = ?1 AND account = ?2`)
              .bind(chat, me, JSON.stringify([...mine2, ...more].map((h) => idOf.said(h.was.id)))),
            ...spread(db, 'said', [...mine2, ...more].map((h) => idOf.said(h.was.id)), chat, { accounts: [me] }), ...spread(db, 'chat', chat, chat, { accounts: [me] })]).catch(async (e) => { await whyFull(c.env, me, { counts: { words } }, now); throw e; });
        }
        out.kept = all.length; return out;
      });
      kept += done.kept; had += done.had; for (const id of done.no) no(id, 'other');
    }

    if (marks.length) await afresh(async () => {
      const ids = JSON.stringify(marks.map((h) => idOf.said(h.msg))), [s, k] = await db.batch([db.prepare('SELECT s.id, s.chat FROM said s JOIN wraps w ON w.msg = s.id AND w.account = ?2 WHERE s.id IN (SELECT value FROM json_each(?1))').bind(ids, me), db.prepare('SELECT msg, "by", id, body, wraps FROM marks WHERE msg IN (SELECT value FROM json_each(?1)) OR id IN (SELECT value FROM json_each(?2))').bind(ids, JSON.stringify(marks.map((h) => idOf.mark(h.was.id))))]);
      const on = new Map((s!.results as { id: string; chat: string }[]).map((r) => [r.id, r.chat])), rows = k!.results as { msg: string; by: string; id: string; body: string; wraps: string }[], put: typeof marks = [], also: typeof marks = [], out = { had: 0, no: [] as [string, Turned][] };
      for (const h of marks) {
        const msg = idOf.said(h.msg), id = idOf.mark(h.was.id), same = rows.find((r) => r.id === id), there = rows.find((r) => r.msg === msg && r.by === h.by) ?? put.find((x) => x.msg === h.msg && x.by === h.by);
        if (on.get(msg) !== h.chat) out.no.push([h.was.id, 'between']); else if (same && (same.msg !== msg || same.by !== h.by || same.body && same.body !== h.body)) out.no.push([h.was.id, 'other']);
        // (there's one of theirs on it already: that's the one, whichever this is)
        else if (same ? !same.body || me in parsed<Record<string, string>>(same.wraps, {}) : there) out.had++; else (same ? also : put).push(h);
      }
      const all = [...put, ...also]; if (all.length) await write(db, [...counted(db, me, 'words', all.reduce((n, h) => n + h.body.length + h.box.length, 0), now),
        put.length ? db.prepare(`INSERT INTO marks (msg, "by", chat, id, form, body, wraps, was, "at") SELECT value->>'msg', value->>'by', value->>'chat', value->>'id', 1, value->>'body', value->>'wraps', value->>'was', value->>'at' FROM json_each(?1)`).bind(JSON.stringify(put.map((h) => ({ msg: idOf.said(h.msg), by: h.by, chat: h.chat, id: idOf.mark(h.was.id), body: h.body, wraps: JSON.stringify({ [me]: h.box }), was: JSON.stringify({ ...wasOf('react', h.was.id, h.was.from, h.was.sentAt, h.to), held: 1 }), at: h.was.sentAt })))) : null,
        also.length ? db.prepare(`UPDATE marks SET wraps = json_set(wraps, '$."' || ?2 || '"', j.value->>'box') FROM json_each(?1) j WHERE marks.id = j.value->>'id'`).bind(JSON.stringify(also.map((h) => ({ id: idOf.mark(h.was.id), box: h.box }))), me) : null,
        ...[...new Set(all.map((h) => h.by))].map((by) => filled(db, by, { words: all.filter((h) => h.by === by).reduce((n, h) => n + (put.includes(h) ? h.body.length : 0) + h.box.length, 0) })),
        ...[...new Set(all.map((h) => h.chat))].flatMap((chat) => spread(db, 'mark', all.filter((h) => h.chat === chat).map((h) => `${idOf.said(h.msg)} ${h.by}`), chat, { accounts: [me] }))]).catch(async (e) => { await whyFull(c.env, me, { counts: { words: all.reduce((n, h) => n + h.body.length, 0) } }, now); throw e; });
      kept += all.length; had += out.had; for (const [id, why] of out.no) no(id, why);
    });
    if (kept) heard(c, [me]); return { kept, had, turned };
  },
};
