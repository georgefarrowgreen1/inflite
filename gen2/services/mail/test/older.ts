// For tests: the first generation's real Mail, on a database and storage made for the test, beside this one.
import { readFileSync } from 'node:fs';
import type { Actor, BodyOf } from '@inflite/contract';
import { fill as practice, running, type Storage } from '../../../tools/older/mail.mjs';
import { eml, world } from './fakes.ts';
import type { Env } from '../src/env.ts';
import { tick } from '../src/timer.ts';

/** Whether what's sent knows of the move yet. */
const KNOWS = /usesGen1/.test(readFileSync(new URL('../src/send.ts', import.meta.url), 'utf8'));
type Row = Record<string, string | number | null>;
/** Both, with the older one's own tables and storage given to this one, as they're bound to it live. */
export async function both(o: Partial<Env> = {}) {
  const old = await running({ owner: 'u1' }), { DB: db1, MAIL: there, ask, settled, read } = old, w = world({ GEN1MAIL: { fetch: old.fetch }, OLD_DB: db1, OLD_MAIL: there as unknown as R2Bucket, HOME_DOMAIN: 'inflite.ai', ...o }), ada = { ...w.ada, role: 'owner', gen1: { id: 'u1', cookie: old.cookie } } as Actor, sys = { ...ada, via: 'system' } as Actor;
  const all = async (db: D1Database, sql: string, ...v: unknown[]) => (await db.prepare(sql).bind(...v).all<Row>()).results;
  const claim = () => w.t.call(ada, 'mail.claim', { body: { name: 'ada' } });
  return {
    w, ada, sys, card: old.card, env1: { DB: db1 }, there, sent1: old.sent, settled, ask, /** the older one's timer reads in what it's kept */ read,
    /** comes to the older one */ come: (raw: string, to = 'hello@inflite.ai', from = 'maya@lane.example') => old.come(from, to, new TextEncoder().encode(raw.replace(/\r?\n/g, '\r\n'))),
    /** Mail there has been opened once, so its first address is written down. (It does that once for each time it's started, and here one start has many mailboxes) */ async opened() { await ask('/settings'); await old.run("INSERT OR IGNORE INTO addresses (email, name, color, category, notify, is_default, created_at) VALUES ('hello@inflite.ai', 'Ada Marsh', 'blue', NULL, 1, 1, 1)"); },
    /** the invented mailbox that's practised with, but for how big its files are */ practice: () => practice({ ...old, owner: 'u1', big: false }),
    old: (sql: string, ...v: unknown[]) => all(db1, sql, ...v), rows: (sql: string, ...v: unknown[]) => all(w.env.DB, sql, ...v),
    cross: (what: BodyOf<'mail.cross'>['do'], may = true) => w.t.ok(sys, 'mail.cross', { body: { do: what, may } }), crossed: (body: BodyOf<'mail.crossed'>) => w.t.ok(sys, 'mail.crossed', { body }), how: () => w.t.ok(ada, 'mail.crossing'),
    /** the conversations in one of their boxes, by what they're about */ async list(box = 'inbox') { return (await w.t.ok(ada, 'mail.list', { query: { box, limit: 100 } })).threads; }, open: (id: string) => w.t.ok(ada, 'mail.thread', { params: { id } }),
    /** comes straight here, once the rule's moved. (Until what comes in knows of a whole domain, it's one that came here that says it came there) */
    async direct(raw: string, to = 'hello@inflite.ai', now = Date.now()): Promise<string> {
      const ids = async () => (await all(w.env.DB, "SELECT id FROM messages WHERE state = 'received'")).map((m) => m.id as string), was = new Set(await ids()), fresh = async () => (await ids()).find((id) => !was.has(id)); await w.deliver(raw, to, 'maya@lane.example', now).catch(() => {}); let id = await fresh();
      if (!id) { await claim(); const no = await w.deliver(raw, 'ada@me.inflite.ai', 'maya@lane.example', now); id = await fresh(); if (!id) throw new Error(no ?? 'not kept'); await w.env.DB.batch([w.env.DB.prepare('UPDATE messages SET came = ?2 WHERE id = ?1').bind(id, to), w.env.DB.prepare('UPDATE crossings SET direct = coalesce(direct, ?1)').bind(now)]); } return id;
    },
    /** sent from there, and gone. (The same: until it can be, it's one sent from here that says so) */
    async send(o: Partial<BodyOf<'mail.send'>>, from = 'hello@inflite.ai'): Promise<string> { if (!KNOWS) await claim(); const { id } = await w.t.ok(ada, 'mail.send', { body: { to: ['tom@tiles.example'], cc: [], bcc: [], files: [], subject: 'Hello', text: 'Hello', ...o, from: KNOWS ? from : 'ada@me.inflite.ai' } }); await tick(w.env, Date.now() + 31_000); await w.env.DB.batch([w.env.DB.prepare('UPDATE crossings SET looked = min(looked, ?1)').bind(Date.now())]); await w.env.DB.prepare('UPDATE messages SET from_address = ?2 WHERE id = ?1').bind(id, from).run(); return id; },
    /** the clock, `mins` from now, on a minute that does what's done every ten. Whatever it holds is let go of, as the real one's now is behind it */
    /** its timer, at a time that may be to come: what it looked at then mustn't seem to be held now */ async tick(at: number) { await tick(w.env, at); await w.env.DB.prepare('UPDATE crossings SET looked = min(looked, ?1)').bind(Date.now()).run(); },
    async clock(mins = 0) { const t = Math.ceil((Date.now() + mins * 6e4) / 6e5) * 6e5; await tick(w.env, t); await w.env.DB.prepare('UPDATE crossings SET looked = 0').run(); return t; },
    /** as Day does it, with nothing of its own to do */ async told(way: 'on' | 'back' = 'on') { await w.t.ok(sys, 'mail.crossed', { body: { part: 'quiet', on: way === 'on' } }); await w.t.ok(sys, 'mail.crossed', { body: { part: 'done', way } }); },
  };
}
export type Both = Awaited<ReturnType<typeof both>>;

const at = (mins: number) => new Date(Date.now() - mins * 60e3).toUTCString();
/** A message with a file and a picture in its words. */
export const PICTURED = (h: Record<string, string>) => ({ ...h, 'Content-Type': 'multipart/mixed; boundary=m', body: `--m\nContent-Type: multipart/related; boundary=r\n\n--r\nContent-Type: text/html\n\n<p>The kitchen, as it is</p><img src="cid:one">\n--r\nContent-Type: image/png; name=one.png\nContent-ID: <one>\nContent-Disposition: inline; filename=one.png\nContent-Transfer-Encoding: base64\n\niVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==\n--r--\n--m\nContent-Type: text/plain; name=quote.txt\nContent-Disposition: attachment; filename=quote.txt\n\nTwo thousand\n--m--` });
/** A few of everything, put there by the older one itself: its own receiving, sending and pages. Answers their conversations there, by subject. */
export async function fill(x: Both): Promise<(subject: string) => string> {
  const day = 864e5, db = x.env1.DB, run = (sql: string, ...v: unknown[]) => db.prepare(sql).bind(...v).run(), from = (name: string, address: string) => ({ From: `${name} <${address}>` });
  await x.opened(); await x.ask('/addresses', { local: 'shop', name: 'Ada at the shop', category: 'updates', notify: true, signature: 'From the shop' }); await x.ask('/settings', { catchall: 'reject', signature: 'Ada Marsh' }, 'PATCH');
  const come = (o: Record<string, string>, mins: number, to?: string) => x.come(eml({ To: to ?? 'hello@inflite.ai', Date: at(mins), ...o }), to, /<(.*)>/.exec(o.From ?? '<maya@lane.example>')![1]);
  await come({ Subject: 'Dinner', 'Message-ID': '<d1@lane.example>', body: 'Eight on Friday?', 'Authentication-Results': 'mx.cloudflare.net; dkim=pass header.d=lane.example; dmarc=pass header.from=lane.example policy.dmarc=reject; spf=pass' }, 600);
  const t = new Map<string, string>(), find = async () => { for (const m of (await db.prepare("SELECT thread_id, subject FROM messages WHERE folder <> 'drafts' ORDER BY date DESC").all<{ thread_id: string; subject: string }>()).results) t.set(m.subject.replace(/^Re: /, ''), m.thread_id); }, act = (subject: string, body: object) => x.ask(`/threads/${t.get(subject)}`, body); await find();
  await x.ask('/send', { key: 'k'.repeat(43), draftId: 'k'.repeat(43), accountOwner: 'u1', from: 'hello@inflite.ai', to: [{ name: 'Maya', email: 'maya@lane.example' }], cc: [], bcc: [], subject: 'Re: Dinner', text: 'Lovely. What shall I bring?', inReplyTo: 'd1@lane.example', references: 'd1@lane.example', followUpAt: Date.now() + 3 * day, attachments: [{ filename: 'menu.txt', type: 'text/plain', size: 4, content: btoa('soup') }] });
  await come({ Subject: 'Weekly news', 'Message-ID': '<n1@news.example>', ...from('The News', 'news@news.example'), 'List-Unsubscribe': '<https://news.example/stop>', 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click', 'List-Id': '<weekly.news.example>' }, 500, 'shop@inflite.ai');
  await come(PICTURED({ Subject: 'Quote for the bathroom', 'Message-ID': '<q1@tiles.example>', ...from('Tom Reed', 'tom@tiles.example') }), 400);
  for (const [i, s] of ['Old offer', 'Garden', 'Later on', 'Keep this'].entries()) await come({ Subject: s, 'Message-ID': `<o${i}@lane.example>` }, 300 - i * 10);
  await come({ Subject: 'Re: Garden', 'Message-ID': '<g2@lane.example>', 'In-Reply-To': '<o1@lane.example>', References: '<o1@lane.example>', body: 'Never mind that' }, 200); await come({ Subject: '東京の写真', 'Message-ID': '<j@lane.example>', body: '元気ですか' }, 150); await come({ Subject: 'No name of its own', 'Message-ID': null as unknown as string }, 140);
  await find(); await act('Dinner', { action: 'read' }); await act('Weekly news', { action: 'done' }); await act('Old offer', { action: 'trash' }); await act('Later on', { action: 'snooze', until: Date.now() + day }); await act('Keep this', { action: 'flag' }); await act('Weekly news', { action: 'category', category: 'updates', sender: true });
  const garden = (await db.prepare("SELECT id FROM messages WHERE message_id = 'g2@lane.example'").first<string>('id'))!; await run("UPDATE messages SET folder = 'trash', prev_folder = 'inbox', trashed_at = ?2 WHERE id = ?1", garden, Date.now());
  await x.ask('/drafts', { accountOwner: 'u1', from: 'hello@inflite.ai', to: ['tom@tiles.example'], cc: [], bcc: [], subject: 'Tiles', text: 'Half a thought', attachments: [{ filename: 'plan.txt', type: 'text/plain', size: 7, content: btoa('upstair') }] });
  // (what it found, and what it was told not to: written as it writes them)
  const soon = Math.floor(Date.now() / day) * day + 20 * day + 9 * 36e5, q = t.get('Quote for the bathroom')!, w = new Date(soon), wall = { y: w.getUTCFullYear(), mo: w.getUTCMonth() + 1, d: w.getUTCDate(), hh: 9, mi: 0, ss: 0 }, rule = JSON.stringify({ r: { freq: 'MONTHLY', interval: 1, count: null, until: null, byday: [{ n: 2, wd: 2 }], bymonthday: [], bymonth: [], bysetpos: [], wkst: 1 }, w: wall, z: 'UTC', ad: false, dur: 36e5, ex: [], rd: [] });
  const spot = (id: string, kind: string, title: string, start: number, o: { rule?: string; hidden?: number } = {}) => run("INSERT INTO spots (id, kind, title, sub, start_at, end_at, tz, thread_id, message_id, sender, source, status, hidden, mail_date, created, updated, rule) VALUES (?1, ?2, ?3, '', ?4, ?5, 'UTC', ?6, ?6, 'tom@tiles.example', 'words', 'confirmed', ?7, 1, 1, 1, ?8)", id, kind, title, start, start + 36e5, q, o.hidden ?? 0, o.rule ?? null);
  await spot('event-1', 'event', 'Tiler visits', soon); await spot('event-2', 'event', 'Not this', soon, { hidden: 1 }); await spot('event-3', 'event', 'Club', soon, { rule }); await spot('event-4', 'event', 'Long ago', Date.now() - 200 * day); await run("UPDATE spots SET tz = NULL WHERE id IN ('event-1', 'event-4')");
  await run("INSERT INTO spot_occ (series_id, rid, start_at, end_at, cancelled, title, message_id, mail_date) VALUES ('event-3', ?1, ?2, ?3, 0, 'Club, later', ?4, 1)", soon, soon + 36e5, soon + 2 * 36e5, q);
  await run("INSERT INTO parcels (id, shop, stage, due_at, return_by, message_id, sender, source, mail_date, created, updated) VALUES ('parcel-1', 'Tiles', 1, ?1, ?2, ?3, 'tom@tiles.example', 'words', ?4, 1, 1)", soon, soon + 30 * day, q, Date.now()); await run("INSERT INTO bills (id, kind, sender_key, sender_name, cat, amount, due_at, message_id, sender, source, mail_date, created, updated) VALUES ('bill-1', 'bill', 'water.example', 'Water', 'Home', 4210, ?1, ?2, 'bills@water.example', 'words', 1, 1, 1)", soon, q);
  await run("INSERT INTO bill_history (sender_key, at, pence, kind, mail_date) VALUES ('water.example', 1, 4100, 'bill', 1)"); await run("INSERT INTO spot_wrong (sender, kind, at) VALUES ('news@news.example', 'event', 1)"); return (s) => t.get(s)!;
}
/** Lets so many things be written, to a database or its storage, and then none: as if it had been cut off there. `put()` has them as they were, and says whether it was. */
export function cutAfter(n: number, all: [D1Database, Pick<Storage, 'put' | 'delete'>][]) {
  let left = n, cut = false; const undo: (() => void)[] = [], spend = () => { if (left-- <= 0) { cut = true; throw new Error('cut off'); } };
  type Said = Record<'run' | 'all' | 'first' | 'raw', (...a: unknown[]) => unknown> & { bind(...v: unknown[]): Said }; const kept = (s: Said): Said => { for (const k of ['run', 'all', 'first', 'raw'] as const) { const f = s[k]; s[k] = function (this: Said, ...a) { spend(); return f.apply(this, a); }; } const { bind } = s; s.bind = function (...v) { return kept(bind.apply(this, v)); }; return s; };
  for (const [db, b] of all) {
    const { batch, prepare } = db, { put, delete: del } = b; undo.push(() => { db.batch = batch; db.prepare = prepare; b.put = put; b.delete = del; });
    db.batch = (async (some: D1PreparedStatement[]) => { spend(); return batch.call(db, some); }) as typeof batch; db.prepare = ((s: string) => { const p = prepare.call(db, s); return /^\s*SELECT/.test(s) ? p : kept(p as unknown as Said); }) as typeof prepare; b.put = async (...a) => { spend(); return put.apply(b, a); }; b.delete = async (k) => { spend(); return del.call(b, k); };
  }
  const was = console.error; console.error = () => {}; return { put() { console.error = was; for (const f of undo) f(); return cut; } };
}
