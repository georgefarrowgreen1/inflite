// What people were asked to in a message, and what each has said. Everyone asked gets a message of their own, with a link
// that's only theirs: it shows that one thing and nothing else, looking at it answers nothing (mail scanners open links),
// and it stops when the thing is over. Whoever has the link can answer for them, so whoever asked always sees each answer,
// and it can be changed. An answer from their own calendar counts as well.
import { Refused, type AnswerOf, type BodyOf, type FoundJob } from '@inflite/contract';
import { hashText, hmac, iso, newId, same, type Context, type Handlers } from '@inflite/server';
import { zonedMs } from '../reader/spot.js';
import { hasMail, toldTo } from './allowed.ts';
import { called, card, clock, dayOf, daysOf, invite, letter, nearly, type Card } from './look.ts';
import { flat, letterId } from './mime.ts';
import { rethread } from './store.ts';
import { DAY, HOUR, broke, keyOf, lower, parsed, type Body, type Env, type Plan, type Row, type Who } from './env.ts';
import type { Letter } from './read.ts';

export interface Ask { account: string; id: string; message: string; thread: string; item: string | null; title: string; place: string | null; starts: number | null; ends: number | null; all_day: string | null; all_day_until: string | null; zone: string; times: string | null; until: number; mailbox: string; from_name: string; from_address: string; seq: number; off: number; made: number }
export interface Guest { account: string; ask: string; id: string; address: string; name: string; shown: number; answer: 'yes' | 'no' | null; note: string; said: number | null; by: 'page' | 'calendar' | null; changes: number }
export interface Copy { guest: string; state: 'waiting' | 'going' | 'sent' | 'failed'; problem: string | null }
type Tell = NonNullable<FoundJob['tell']>[number]; type Slot = { starts: number; ends?: number | null };
/** `OFTEN`: how many times someone can change their answer. `TOLD`: how many copies someone's changes to plans can send in a day. */
const KEPT = 90 * DAY, OFTEN = 30, TOLD = 400, ms = (s: string | undefined) => s ? Date.parse(s) : null, slots = (a: Pick<Ask, 'times'>) => parsed<Slot[]>(a.times, []), called_ = (g: Pick<Guest, 'name' | 'address'>) => g.name || g.address, first = (g: Pick<Guest, 'name' | 'address'>) => g.name.split(/\s+/)[0] || g.address;
/** A name of its own that's the same however often it's asked for. */
const nameFor = async (kind: string, ...of: string[]) => `${kind}_${[...atob((await hashText(of.join(' '))).replaceAll('-', '+').replaceAll('_', '/'))].map((c) => c.charCodeAt(0).toString(16).padStart(2, '0')).join('').slice(0, 24)}`;
/** What makes a link someone's own. It's worked out, and never kept. */
const lock = async (env: Env, g: Pick<Guest, 'account' | 'id'>) => (await hmac(env.KEEP_KEY, `coming/1 ${g.account} ${g.id}`)).slice(0, 22);
export const linkOf = async (env: Env, g: Pick<Guest, 'account' | 'id'>) => `${env.ORIGIN ?? 'https://inflite.ai'}/coming#${g.id}.${await lock(env, g)}`;
/** When it's over. What has no end is taken to last a couple of hours. */
function over(p: { starts?: number | null; ends?: number | null; allDay?: string | null; allDayUntil?: string | null; zone: string; times?: Slot[] }): number {
  if (p.times?.length) return Math.max(...p.times.map((t) => t.starts)); if (p.allDay) { const [y, m, d] = (p.allDayUntil ?? p.allDay).split('-').map(Number) as [number, number, number]; return zonedMs(y, m, d + 1, 0, 0, 0, p.zone); } return p.ends ?? p.starts! + 2 * HOUR;
}

/* ---- before it's sent ---- */
/** Whether a plan can go with a message, said where it was asked for. */
export function fits(p: Plan, to: number, gen1: boolean, now: number): Plan {
  const no = (say: string) => new Refused('cannot', say, { field: 'plan' }), ways = Number(!!p.starts) + Number(!!p.allDay) + Number(!!p.times);
  if (gen1) throw no('Something to do together can’t go from this address yet. Choose another to send it from.'); if (ways !== 1) throw new Refused('bad_request', undefined, { field: 'plan' });
  try { new Intl.DateTimeFormat('en-GB', { timeZone: p.zone }); } catch { throw new Refused('bad_request', undefined, { field: 'plan' }); }
  if ((p.ends && p.starts && p.ends <= p.starts) || (p.allDayUntil && p.allDay && p.allDayUntil < p.allDay)) throw no('It ends before it starts.');
  if (p.times && (to !== 1 || !p.ask)) throw no('Times to pick from can go to one person only.');
  if (p.ask && over(plain(p)) <= now) throw no('That time’s been. Change it, or take it out.'); return p;
}
const plain = (p: Plan) => ({ title: flat(p.title, 120), place: p.place ? flat(p.place, 300) || null : null, starts: ms(p.starts), ends: ms(p.ends), allDay: p.allDay ?? null, allDayUntil: p.allDayUntil && p.allDayUntil !== p.allDay ? p.allDayUntil : null, zone: p.zone, times: p.times?.map((t) => ({ starts: Date.parse(t.starts), ends: ms(t.ends) })).sort((a, b) => a.starts - b.starts) });
/** The card as it's kept with the message: with nothing to press. */
export const cardOf = (p: Plan, off = false) => card({ ...plain(p), off });
/** Its calendar file, for one that nobody's asked about. */
export const fileOf = (p: Plan, m: Pick<Row, 'id' | 'from_name' | 'from_address'>, now: number) => p.times ? null : { method: 'PUBLISH' as const, text: invite({ ...plain(p), uid: `${p.item ?? m.id}@inflite.ai`, seq: 0, now, method: 'PUBLISH', from: { name: m.from_name, address: m.from_address } }) };

/* ---- as it's sent ---- */
const people = (m: Row) => [m.to_json, m.cc_json, m.bcc_json].flatMap((x, i) => parsed<Who[]>(x, []).map((p) => ({ ...p, shown: Number(i < 2) })));
/** Writes down who's asked, and a copy for each. Done again, it changes nothing that's gone. */
export async function asking(env: Env, m: Row, w: NonNullable<Body['written']>, now: number): Promise<void> {
  const db = env.DB, account = m.account, copy = 'INSERT OR IGNORE INTO copies (account, message, guest, pos, at)';
  if (w.tells) { await db.prepare(`${copy} SELECT account, ?2, id, (SELECT min(pos) FROM copies c WHERE c.account = g.account AND c.guest = g.id), ?4 FROM guests g WHERE account = ?1 AND ask = ?3 AND EXISTS (SELECT 1 FROM copies c WHERE c.account = g.account AND c.guest = g.id AND c.state = 'sent')`).bind(account, m.id, w.tells.ask, now).run(); return; }
  const p = plain(w.plan!), id = await nameFor('ask', account, m.id), all = people(m), guests = await Promise.all(all.map(async (g) => ({ ...g, id: await nameFor('gst', account, m.id, g.address) })));
  const names = new Map((await db.prepare("SELECT s.address, coalesce((SELECT n.from_name FROM messages n INDEXED BY messages_sender WHERE n.account = ?1 AND n.from_address = s.address AND n.state = 'received' AND n.doubt = 0 AND n.from_name <> '' ORDER BY n.at DESC LIMIT 1), (SELECT name FROM senders k WHERE k.account = ?1 AND k.address = s.address), '') AS name FROM (SELECT value AS address FROM json_each(?2)) s").bind(account, JSON.stringify(all.map((g) => g.address))).all<{ address: string; name: string }>()).results.map((r) => [r.address, r.name]));
  await db.batch([
    db.prepare(`INSERT INTO asks (account, id, message, thread, item, title, place, starts, ends, all_day, all_day_until, zone, times, until, made, mailbox, from_name, from_address) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18) ON CONFLICT DO NOTHING`)
      .bind(account, id, m.id, m.thread, w.plan!.item ?? null, p.title, p.place, p.starts, p.ends, p.allDay, p.allDayUntil, p.zone, p.times ? JSON.stringify(p.times) : null, over(p), now, m.mailbox, m.from_name, m.from_address),
    ...guests.map((g) => db.prepare('INSERT OR IGNORE INTO guests (account, ask, id, address, name, shown) VALUES (?1, ?2, ?3, ?4, ?5, ?6)').bind(account, id, g.id, g.address, names.get(g.address) || g.name, g.shown)),
    ...guests.map((g, pos) => db.prepare(`${copy} VALUES (?1, ?2, ?3, ?4, ?5)`).bind(account, m.id, g.id, pos, now)),
  ]);
}
/** What was written down for a message that didn't go to anyone, for when it's changed and sent again. */
export const unasked = (db: D1Database, account: string, message: string) => [
  db.prepare("DELETE FROM guests WHERE account = ?1 AND ask IN (SELECT id FROM asks WHERE account = ?1 AND message = ?2) AND EXISTS (SELECT 1 FROM messages WHERE account = ?1 AND id = ?2 AND state = 'draft')").bind(account, message),
  db.prepare("DELETE FROM asks WHERE account = ?1 AND message = ?2 AND EXISTS (SELECT 1 FROM messages WHERE account = ?1 AND id = ?2 AND state = 'draft')").bind(account, message),
  db.prepare("DELETE FROM copies WHERE account = ?1 AND message = ?2 AND EXISTS (SELECT 1 FROM messages WHERE account = ?1 AND id = ?2 AND state = 'draft')").bind(account, message),
];
export interface Next { guest: Guest; more: boolean; text: string; html: string; calendar: { method: 'REQUEST' | 'CANCEL'; text: string } | null }
/** The next copy to go, whole, and marked as going. Null when there's none left. One that was going already comes first: only whoever sent it knows whether it went. */
export async function next(env: Env, m: Row, b: Body, now: number): Promise<Next | null> {
  const db = env.DB, c = await db.prepare("UPDATE copies SET state = 'going' WHERE account = ?1 AND message = ?2 AND guest = (SELECT guest FROM copies WHERE account = ?1 AND message = ?2 AND state IN ('going', 'waiting') ORDER BY state = 'going' DESC, pos LIMIT 1) RETURNING guest").bind(m.account, m.id).first<{ guest: string }>(); if (!c) return null;
  const [g, a, left] = await db.batch<unknown>([db.prepare('SELECT * FROM guests WHERE account = ?1 AND id = ?2').bind(m.account, c.guest), db.prepare('SELECT * FROM asks WHERE account = ?1 AND id = (SELECT ask FROM guests WHERE account = ?1 AND id = ?2)').bind(m.account, c.guest), db.prepare("SELECT count(*) AS n FROM copies WHERE account = ?1 AND message = ?2 AND state = 'waiting'").bind(m.account, m.id)]) as unknown as [D1Result<Guest>, D1Result<Ask>, D1Result<{ n: number }>];
  const guest = g.results[0], ask = a.results[0]; if (!guest || !ask) { await db.prepare("UPDATE copies SET state = 'failed' WHERE account = ?1 AND message = ?2 AND guest = ?3").bind(m.account, m.id, c.guest).run(); return next(env, m, b, now); }
  const others = (await othersOf(db, guest)).map(called_), it: Card = { ...when(ask), title: ask.title, place: ask.place, others, times: ask.times ? slots(ask) : undefined, off: !!ask.off, link: await linkOf(env, guest) }, own = card(it), swap = (s: string, r: [number, number] | undefined, x: string) => r ? s.slice(0, r[0]) + x + s.slice(r[1]) : s;
  const calendar = ask.times ? null : { method: ask.off ? 'CANCEL' as const : 'REQUEST' as const, text: invite({ ...when(ask), uid: `${ask.item ?? ask.id}@inflite.ai`, title: ask.title, place: ask.place, seq: ask.seq, now, method: ask.off ? 'CANCEL' : 'REQUEST', from: { name: m.from_name, address: m.from_address }, to: { name: guest.name, address: guest.address } }) };
  return { guest, more: !!left.results[0]?.n, text: swap(b.text, b.card?.text, own.text), html: swap(b.html, b.card?.html, own.html), calendar };
}
const when = (a: Ask) => ({ starts: a.starts, ends: a.ends, allDay: a.all_day, allDayUntil: a.all_day_until, zone: a.zone }), othersOf = async (db: D1Database, g: Guest) => (await db.prepare('SELECT * FROM guests WHERE account = ?1 AND ask = ?2 AND id <> ?3 AND shown = 1 ORDER BY name, address LIMIT 20').bind(g.account, g.ask, g.id).all<Guest>()).results;
/** How one copy went. */
export const went = (db: D1Database, account: string, message: string, guest: string, how: { state: 'sent' | 'failed' | 'waiting'; messageId?: string | null; problem?: string }) => db.prepare("UPDATE copies SET state = ?4, message_id = coalesce(?5, message_id), problem = ?6 WHERE account = ?1 AND message = ?2 AND guest = ?3 AND state = 'going'").bind(account, message, guest, how.state, how.messageId ?? null, how.problem ?? null).run();
/** As a message that went in copies is settled: whether anyone's had it, and who hasn't. Null when it didn't go in copies. */
export async function ended(db: D1Database, account: string, message: string, ok: boolean): Promise<{ some: boolean; missed: string[] } | null> {
  const { results } = await db.prepare('SELECT c.state, g.name, g.address FROM copies c JOIN guests g ON g.account = c.account AND g.id = c.guest WHERE c.account = ?1 AND c.message = ?2 ORDER BY c.pos').bind(account, message).all<Pick<Guest, 'name' | 'address'> & { state: Copy['state'] }>(); if (!results.length) return null;
  const had = (r: { state: Copy['state'] }) => r.state === 'sent' || (ok && r.state === 'going'); return { some: results.some(had), missed: results.filter((r) => !had(r)).map(called_) };
}
export const closed = (db: D1Database, account: string, message: string, ok: boolean) => db.prepare("UPDATE copies SET state = CASE WHEN ?3 AND state = 'going' THEN 'sent' ELSE 'failed' END WHERE account = ?1 AND message = ?2 AND state IN ('going', 'waiting')").bind(account, message, Number(ok));

/* ---- what they say ---- */
const GONE = 'This link doesn’t work any more.', DONE = 'You’ve changed this a lot. Write to them instead.';
/** Whose link it is. Only the whole of it will do, and it's never said which part was wrong. */
async function whose(env: Env, code: string): Promise<{ g: Guest; a: Ask }> {
  const [id, key] = code.split('.') as [string, string], g = await env.DB.prepare('SELECT * FROM guests WHERE id = ?1').bind(id).first<Guest>(), right = same(key, await lock(env, g ?? { account: '', id })); if (!g || !right) throw new Refused('not_found', GONE);
  const a = await env.DB.prepare('SELECT * FROM asks WHERE account = ?1 AND id = ?2').bind(g.account, g.ask).first<Ask>(); if (!a || !await hasMail(env, g.account)) throw new Refused('not_found', GONE); return { g, a };
}
async function seen(env: Env, g: Guest, a: Ask, now: number): Promise<AnswerOf<'coming.look'>> {
  const said = { answer: g.answer, note: g.note }; if (a.until <= now) return { state: 'over', from: '', answer: null, note: '' };
  return { state: a.off ? 'off' : 'open', from: a.from_name || a.from_address, version: a.seq, title: a.title, zone: a.zone, ...(a.starts ? { starts: iso(a.starts) } : {}), ...(a.ends ? { ends: iso(a.ends) } : {}), ...(a.all_day ? { allDay: a.all_day } : {}), ...(a.all_day_until ? { allDayUntil: a.all_day_until } : {}), ...(a.place ? { place: a.place } : {}), ...(a.times && !a.off ? { times: slots(a).map((t, n) => ({ ...t, n })).filter((t) => t.starts > now).map((t) => ({ n: t.n, starts: iso(t.starts), ...(t.ends ? { ends: iso(t.ends) } : {}) })) } : {}), ...said, others: (await othersOf(env.DB, g)).map(called_) };
}
/** Keeps what someone said, and what to tell whoever asked. Said again just the same, nobody's told twice. */
async function answered(env: Env, g: Guest, a: Ask, say: { answer: 'yes' | 'no'; note: string; by: 'page' | 'calendar'; slot?: Slot }, now: number): Promise<{ job: FoundJob; g: Guest; a: Ask } | null> {
  // (one picked is when it is, until another is. None of them after all, it's no time again, and what was in the day of whoever asked goes)
  const db = env.DB, slot = say.slot, loose = !!a.times && say.answer === 'no', picked = slot ? { starts: slot.starts, ends: slot.ends ?? null, until: over({ ...slot, zone: a.zone }) } : loose && a.starts !== null ? { starts: null, ends: null, until: over({ times: slots(a), zone: a.zone }) } : null, moved = !!picked && (a.starts !== picked.starts || a.ends !== picked.ends); if (g.answer === say.answer && g.note === say.note && !moved) return null;
  const [r] = await db.batch([db.prepare('UPDATE guests SET answer = ?4, note = ?5, said = ?6, by = ?7, changes = changes + 1 WHERE account = ?1 AND ask = ?2 AND id = ?3 AND changes < ?8 RETURNING id').bind(g.account, g.ask, g.id, say.answer, say.note, now, say.by, OFTEN), ...(moved ? [db.prepare('UPDATE asks SET starts = ?3, ends = ?4, until = ?7 WHERE account = ?1 AND id = ?2 AND (SELECT changes FROM guests WHERE account = ?1 AND ask = ?2 AND id = ?5) <= ?6').bind(a.account, a.id, picked!.starts, picked!.ends, g.id, OFTEN, picked!.until)] : [])]); if (!r!.results.length) throw new Refused('slow_down', DONE, { retry: 86400 });
  const is = { ...a, ...picked }, who = first(g), on = nearly(when(is), now), title = !a.times ? say.answer === 'yes' ? `${who}’s coming on ${on}` : `${who} can’t make ${on}` : say.answer === 'yes' ? `${who} picked ${on}` : `None of those times suit ${who}`, body = [say.note, `${called(a.title, when(is))}${a.times && picked?.starts ? `, ${dayOf(picked.starts, a.zone)}` : ''}`].filter(Boolean).join('\n');
  return { g: { ...g, answer: say.answer, note: say.note }, a: is, job: { do: 'found', account: a.account, touched: [{ space: a.account, kind: 'mail' }], tell: [{ account: a.account, title: title.slice(0, 200), body: body.slice(0, 300), url: a.item ? `/item/${a.item}` : `/people/mail/${a.thread}`, tag: g.id, kind: 'mail' } satisfies Tell],
    ...(loose && moved ? { gone: [`ask:${a.id}`] } : {}), items: picked?.starts && say.answer === 'yes' ? [{ type: 'event', ref: `ask:${a.id}`, title: a.title, starts: iso(picked.starts), ends: iso(picked.ends ?? picked.starts + HOUR), data: { zone: a.zone, ...(a.place ? { location: a.place } : {}), notes: `With ${called_(g)}`, asked: true } }] : [] } };
}
const tidy = (note: string) => note.replace(/\r\n?/g, '\n').replace(/[\x00-\x08\x0b-\x1f\x7f\u202a-\u202e\u2066-\u2069]+/g, '').replace(/[\t\u2028\u2029]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim().slice(0, 500);
async function say(c: Context<'coming.say', Env>): Promise<AnswerOf<'coming.say'>> {
  const { env, body } = c, now = +c.now, { g, a } = await whose(env, body.code); if (a.until <= now || a.off) return seen(env, g, a, now);
  if (body.version !== undefined && body.version !== a.seq) throw new Refused('changed_elsewhere', 'This has been changed since you opened it. Have another look.');
  const slot = a.times && body.answer === 'yes' ? slots(a).find((t) => t.starts === Date.parse(body.starts ?? '')) : undefined; if (a.times && body.answer === 'yes' && !(slot && slot.starts > now)) throw new Refused('bad_request', 'Choose one of the times.', { field: 'starts' });
  const r = await answered(env, g, a, { answer: body.answer, note: tidy(body.note), by: 'page', slot }, now); if (!r) return seen(env, g, a, now);
  // (whoever asked couldn't be told: it's as it was, so that saying it again tells them)
  try { await env.FOUND.send(await toldTo(env, a.account, r.job)); } catch (e) {
    await env.DB.batch([env.DB.prepare('UPDATE guests SET answer = ?4, note = ?5, said = ?6, by = ?7 WHERE account = ?1 AND ask = ?2 AND id = ?3').bind(g.account, g.ask, g.id, g.answer, g.note, g.said, g.by), env.DB.prepare('UPDATE asks SET starts = ?3, ends = ?4, until = ?5 WHERE account = ?1 AND id = ?2 AND seq = ?6').bind(a.account, a.id, a.starts, a.ends, a.until, a.seq)]); throw e;
  }
  return seen(env, r.g, r.a, now);
}

/* ---- an answer from their own calendar ---- */
const lines = (text: string) => text.slice(0, 200_000).replace(/\r\n?/g, '\n').replace(/\n[ \t]/g, '').split('\n');
/** What a calendar says that someone answered. Null when it isn't one, or only says maybe. */
export function replyIn(l: Pick<Letter, 'files'>): { uid: string; address: string; seq: number; answer: 'yes' | 'no'; note: string } | null {
  for (const f of l.files) {
    if (!/^(?:text\/calendar|application\/ics)\b/i.test(f.mime) && !/\.ics$/i.test(f.name) || f.bytes.length > 200_000) continue; const all = lines(new TextDecoder().decode(f.bytes)), of = (k: string) => all.find((x) => new RegExp(`^${k}[;:]`, 'i').test(x)), value = (x: string | undefined) => x?.replace(/^[^:"]*(?:"[^"]*"[^:"]*)*:/, '').trim() ?? '';
    if (lower(f.method ?? value(of('METHOD'))) !== 'reply') continue; const who = of('ATTENDEE'), part = /;PARTSTAT=([A-Z-]+)/i.exec(who ?? '')?.[1]?.toUpperCase(), uid = value(of('UID')), address = lower(value(who).replace(/^mailto:/i, ''));
    if (uid && address && (part === 'ACCEPTED' || part === 'DECLINED')) return { uid, address, seq: Number(value(of('SEQUENCE'))) || 0, answer: part === 'ACCEPTED' ? 'yes' : 'no', note: tidy(value(of('COMMENT')).replace(/\\([\\;,nN])/g, (_, c: string) => /n/i.test(c) ? '\n' : c)) };
  }
  return null;
}
/** Counts it, if it's proved to be from who was asked. What to tell whoever asked, in place of their being told a message came. */
export async function replied(env: Env, account: string, l: Letter, now: number): Promise<Tell | null> {
  if (l.proof.from !== 'proved') return null; const r = replyIn(l), id = r && /^([\w-]{4,80})@inflite\.ai$/.exec(r.uid)?.[1]; if (!r || !id || r.address !== l.from.address) return null;
  const g = await env.DB.prepare('SELECT g.* FROM guests g JOIN asks a ON a.account = g.account AND a.id = g.ask WHERE g.account = ?1 AND (a.id = ?2 OR a.item = ?2) AND g.address = ?3 AND a.off = 0 AND a.until > ?4 ORDER BY a.made DESC LIMIT 1').bind(account, id, r.address, now).first<Guest>(), a = g && await env.DB.prepare('SELECT * FROM asks WHERE account = ?1 AND id = ?2').bind(account, g.ask).first<Ask>(); if (!g || !a || r.seq < a.seq) return null; // (to when it was before it moved)
  return (await answered(env, g, a, { answer: r.answer, note: r.note || g.note, by: 'calendar' }, now))?.job.tell?.[0] ?? null;
}

/* ---- it moves, or it's off ---- */
const ago = (a: Ask) => a.starts ? `${dayOf(a.starts, a.zone)} at ${clock(a.starts, a.zone)}` : daysOf(when(a));
/** Whoever was asked is told, by a message of their own each, in the conversation it was in. What's as they were last told is left. */
async function moved(c: Context<'mail.moved', Env>): Promise<{ ok: true }> {
  for (const it of c.body.items) try { await one(c.env, c.mine, it, +c.now); } catch (e) { broke('moved', e); throw e; } c.touch(c.mine, 'mail'); return { ok: true };
}
async function one(env: Env, account: string, it: BodyOf<'mail.moved'>['items'][number], now: number) {
  const db = env.DB, ref = it.ref?.startsWith('ask:') ? it.ref.slice(4) : null, { results } = await db.prepare("SELECT a.*, EXISTS (SELECT 1 FROM copies c WHERE c.account = a.account AND c.message = a.message AND c.state = 'sent') AS had FROM asks a WHERE account = ?1 AND (item = ?2 OR id = ?3) AND until > ?4").bind(account, it.id, ref, now).all<Ask & { had: number }>(); if (!results.length || !await hasMail(env, account)) return;
  // (what somebody other than whoever asked has changed stays as it was last told)
  const kept = new Set(it.kept ?? []);
  for (const a of results) {
    if (a.times && a.starts === null) continue; const same = kept.has('when'), zone = same ? a.zone : it.zone ?? a.zone, next: Pick<Ask, 'title' | 'place' | 'starts' | 'ends' | 'all_day' | 'all_day_until' | 'zone' | 'off'> = (kept.has('gone') ? !!a.off : it.gone) ? { ...a, off: 1 } : { title: kept.has('title') ? a.title : flat(it.title, 120) || a.title, place: kept.has('place') ? a.place : it.place ? flat(it.place, 300) || null : null, ...(same ? { starts: a.starts, ends: a.ends, all_day: a.all_day, all_day_until: a.all_day_until } : { starts: ms(it.starts), ends: a.ends === null && ms(it.starts) === a.starts ? null : ms(it.ends), all_day: it.allDay ?? null, all_day_until: it.allDayUntil ?? null }), zone, off: 0 };
    if (next.starts === null && !next.all_day) continue; const time = next.starts !== a.starts || next.ends !== a.ends || next.all_day !== a.all_day || next.all_day_until !== a.all_day_until, off = !!next.off, back = !!a.off && !off;
    if (off && a.off) continue; if (!off && !back && !time && next.title === a.title && next.place === a.place) continue;
    const until = over({ starts: next.starts, ends: next.ends, allDay: next.all_day, allDayUntil: next.all_day_until, zone }), m = await db.prepare('SELECT * FROM messages WHERE account = ?1 AND id = ?2').bind(account, a.message).first<Row>(), was = ago(a), is = when({ ...a, ...next });
    const words = off ? `${a.title} on ${was} is called off.` : back ? `${next.title} is back on.` : time ? `${next.title} has moved. It was ${was}.` : 'Something about this has changed.', subject = `${off ? 'Called off' : back ? 'Back on' : time ? 'Moved' : 'Changed'}: ${flat(next.title, 120)}, ${off ? daysOf(when(a)) : daysOf(is)}`;
    // (moved into the past there's nothing to tell anyone. It's left as they were last told, so that putting it right is told if it needs to be)
    if (!off && until <= now) continue;
    // (nobody's had it yet: the copies that are still to go say how it is now)
    if (!a.had) { await db.prepare('UPDATE asks SET title = ?4, place = ?5, starts = ?6, ends = ?7, all_day = ?8, all_day_until = ?9, zone = ?10, until = ?11, off = ?12 WHERE account = ?1 AND id = ?2 AND seq = ?3').bind(account, a.id, a.seq, next.title, next.place, next.starts, next.ends, next.all_day, next.all_day_until, zone, off ? a.until : until, next.off).run(); continue; }
    const id = `msg_${(await nameFor('told', account, a.id, String(a.seq + 1))).slice(5)}`, laid = letter({ text: words, card: card({ ...is, title: next.title, place: next.place, off }) }), still = 'EXISTS (SELECT 1 FROM asks WHERE account = ?1 AND id = ?2 AND seq = ?3)', tell = ((await db.prepare("SELECT count(*) AS n FROM copies WHERE account = ?1 AND at > ?2").bind(account, now - DAY).first<number>('n')) ?? 0) < TOLD, body = keyOf.body(account, id), them = m ? [] : (await db.prepare('SELECT * FROM guests WHERE account = ?1 AND ask = ?2').bind(account, a.id).all<Guest>()).results, who = (g: Guest) => ({ name: g.name, address: g.address });
    if (tell) await env.MAIL.put(body, JSON.stringify({ ...laid, written: { text: words, tells: { ask: a.id, off } } } satisfies Body)); else broke('moved', { name: 'nobody told' });
    await db.batch([
      // (the message it was in may have been deleted for good since: then this begins a conversation of its own)
      ...(tell && !m ? [db.prepare(`INSERT INTO messages (account, id, thread, mailbox, state, message_id, from_name, from_address, to_json, bcc_json, subject, preview, at, size, body, leaves) SELECT account, ?3, ?3, mailbox, 'sending', ?5, from_name, from_address, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?10 FROM asks WHERE account = ?1 AND id = ?2 AND seq = ?4 ON CONFLICT DO NOTHING`)
        .bind(account, a.id, id, a.seq, a.mailbox === 'inflite' ? null : letterId(a.from_address), JSON.stringify(them.filter((g) => g.shown).map(who)), JSON.stringify(them.filter((g) => !g.shown).map(who)), subject, words, now, words.length, body), db.prepare("INSERT INTO threads (account, id, box, at) SELECT ?1, ?2, 'sent', ?3 WHERE EXISTS (SELECT 1 FROM messages WHERE account = ?1 AND id = ?2) ON CONFLICT DO NOTHING").bind(account, id, now), ...rethread(db, account, id)] : []),
      ...(tell && m ? [db.prepare(`INSERT INTO messages (account, id, thread, mailbox, state, message_id, reply, refs, from_name, from_address, to_json, cc_json, bcc_json, people, subject, preview, at, files, size, body, leaves) SELECT account, ?5, thread, mailbox, 'sending', ?6, message_id, message_id, from_name, from_address, to_json, cc_json, bcc_json, people, ?7, ?8, ?9, 0, ?10, ?11, ?9 FROM messages WHERE account = ?1 AND id = ?4 AND ${still} ON CONFLICT DO NOTHING`)
        .bind(account, a.id, a.seq, a.message, id, m.mailbox === 'inflite' ? null : letterId(m.from_address), subject, words, now, words.length, body), ...rethread(db, account, m.thread)] : []),
      ...(time && !off ? [db.prepare(`UPDATE guests SET answer = NULL, note = '', said = NULL, by = NULL WHERE account = ?1 AND ask = ?2 AND ${still}`).bind(account, a.id, a.seq)] : []),
      db.prepare(`UPDATE asks SET title = ?4, place = ?5, starts = ?6, ends = ?7, all_day = ?8, all_day_until = ?9, zone = ?10, until = ?11, off = ?12, seq = seq + 1, times = NULL WHERE account = ?1 AND id = ?2 AND seq = ?3`).bind(account, a.id, a.seq, next.title, next.place, next.starts, next.ends, next.all_day, next.all_day_until, zone, until, next.off),
    ]);
  }
}

/* ---- for whoever asked ---- */
async function shown(c: Context<'mail.asked', Env>): Promise<AnswerOf<'mail.asked'>> {
  const { item, thread } = c.query, db = c.env.DB; if (!item && !thread) throw new Refused('bad_request'); const id = item?.startsWith('ask:') ? item.slice(4) : item ?? null;
  const { results } = await db.prepare("SELECT * FROM asks a WHERE account = ?1 AND (?2 IS NULL OR item = ?2 OR id = ?2) AND (?3 IS NULL OR thread = ?3) AND EXISTS (SELECT 1 FROM copies c WHERE c.account = a.account AND c.message = a.message AND c.state IN ('sent', 'going')) ORDER BY made DESC LIMIT 20").bind(c.mine, id, thread ?? null).all<Ask>(), those = JSON.stringify(results.map((a) => a.id));
  const guests = results.length ? (await db.prepare("SELECT g.*, EXISTS (SELECT 1 FROM copies c WHERE c.account = g.account AND c.guest = g.id AND c.state <> 'failed') AS reached FROM guests g WHERE g.account = ?1 AND g.ask IN (SELECT value FROM json_each(?2)) ORDER BY g.said IS NULL, g.said, g.name, g.address").bind(c.mine, those).all<Guest & { reached: number }>()).results : [];
  return { asks: results.map((a) => ({ id: a.id, thread: a.thread, message: a.message, ...(a.item ? { item: a.item } : {}), ...((slots(a).length || !a.item) && a.starts ? { ref: `ask:${a.id}` } : {}), title: a.title, zone: a.zone, ...(a.place ? { place: a.place } : {}), ...(a.starts ? { starts: iso(a.starts) } : {}), ...(a.all_day ? { allDay: a.all_day } : {}), ...(a.times && !a.starts ? { times: slots(a).map((t) => ({ starts: iso(t.starts), ...(t.ends ? { ends: iso(t.ends) } : {}) })) } : {}), off: !!a.off, over: a.until <= +c.now,
    guests: guests.filter((g) => g.ask === a.id).map((g) => ({ id: g.id, name: g.name, address: g.address, answer: g.answer, note: g.note, at: g.said ? iso(g.said) : null, by: g.by, reached: !!g.reached })) })) };
}
/** Those that have been over a long while go, and everything that was said to them. */
export async function forgotten(env: Env, now: number): Promise<void> {
  const db = env.DB, old = '(SELECT account, id FROM asks WHERE until < ?1 ORDER BY until LIMIT 50)', { results } = await db.prepare(old.slice(1, -1)).bind(now - KEPT).all(); if (!results.length) return;
  await db.batch([`DELETE FROM copies WHERE (account, guest) IN (SELECT g.account, g.id FROM guests g JOIN ${old} o ON o.account = g.account AND o.id = g.ask)`, `DELETE FROM guests WHERE (account, ask) IN ${old}`, `DELETE FROM asks WHERE (account, id) IN ${old}`].map((q) => db.prepare(q).bind(now - KEPT)));
}
/** Live looks for what's changed in somebody's day, each minute that anyone's been asked to something still to come. */
export async function lookAgain(env: Env, now: number): Promise<void> { if (await env.DB.prepare('SELECT 1 FROM asks WHERE until > ?1 LIMIT 1').bind(now).first()) await env.FOUND.send({ do: 'asked' }); }

export const askViews: Pick<Handlers<'mail', Env>, 'mail.asked' | 'mail.moved' | 'coming.look' | 'coming.say'> = {
  'mail.asked': shown, 'mail.moved': moved, 'coming.say': say, 'coming.look': async (c) => { const { g, a } = await whose(c.env, c.body.code); return seen(c.env, g, a, +c.now); },
};
