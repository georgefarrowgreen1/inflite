// Copying it here, a slice at a time. It can stop anywhere, and be done twice: what's stored always has the same name,
// and a thing is only called copied once what's stored has been read back and is the same as what's there.
import { hashText, unb64u } from '@inflite/server';
import { HOUR, MB, MIN, binned, broke, keyOf, parsed, type Body, type Env } from '../env.ts';
import { idOf } from '../mime.ts';
import { read } from '../read.ts';
import { about, draftOf, draftParts, here, listOf, partsOf, placeOf, rowFor, sentThere, sinceThen, type Copied, type Kind, type Known, type MessageRow, type OldCompose, type OldFile, type OldMessage, type Part } from './map.ts';
import { KINDS, OTHER, allThere, messageThere, stampOf, stored, tallyThere, unreadThere, type Older, type Tally, type Thing } from './read.ts';
import { kept, keptOf, type Crossed, type Crossing } from './row.ts';

/** What one slice may do. One request may only ask storage for so many things. */
export interface Room { until: number; asks: number; bytes: number; rows: number }
export const room = (): Room => ({ until: Date.now() + 20_000, asks: 900, bytes: 40 * MB, rows: 200 }), over = (r: Room) => Date.now() >= r.until || r.asks <= 0 || r.bytes <= 0 || r.rows <= 0;
/** Whether what's there is only added to what's here now, or is still all there is. */
export const hasMoved = (c: Pick<Crossed, 'state'>) => c.state === 'on' || c.state === 'going back';
/** When one that failed is tried again: five times, over a day. Then it's said to be stuck, and is still tried now and then, as nobody may be there to press Try again. */
const AGAIN = [0, 10 * MIN, HOUR, 6 * HOUR, 16 * HOUR], STUCK = 6 * HOUR;
/** So many that are stuck are set aside, so that one message can't hold up all the rest: they're said, stay in the older InFlite, and come when they can be read. More than this is something else gone wrong, and nothing's switched. */
export const ASIDE = 20;

/* ---- looking ---- */
/** Marks what's new or different there since it was last read, and before the switch lets go of what's gone. How many were new. */
export async function look(env: Env, c: Crossed, o: Older, now: number): Promise<number> {
  const seen = new Map<Kind, Set<string>>(KINDS.map((k) => [k, new Set()])); let n = 0;
  for await (const { kind, things } of allThere(o)) { const all = seen.get(kind)!; for (const t of things) all.add(t.ref); n += await noted(env, c.account, kind, things, now); }
  if (!hasMoved(c)) for (const [kind, all] of seen) { const { results } = await env.DB.prepare('SELECT ref FROM carried WHERE account = ?1 AND kind = ?2').bind(c.account, kind).all<{ ref: string }>(); await forgotten(env, c.account, kind, results.map((r) => r.ref).filter((r) => !all.has(r))); }
  return n;
}
async function noted(env: Env, account: string, kind: Kind, things: Thing[], now: number): Promise<number> {
  const had = new Map((await env.DB.prepare('SELECT ref, hash FROM carried WHERE account = ?1 AND kind = ?2 AND ref IN (SELECT value FROM json_each(?3))').bind(account, kind, JSON.stringify(things.map((t) => t.ref))).all<{ ref: string; hash: string }>()).results.map((r) => [r.ref, r.hash]));
  const fresh = (await Promise.all(things.map(async (t) => ({ r: t.ref, h: await hashText(t.mark), w: t.raw })))).filter((t) => had.get(t.r) !== t.h);
  // (what has nothing in storage is copied by being read)
  for (let i = 0; i < fresh.length; i += 100) await env.DB.prepare(`INSERT INTO carried (account, kind, ref, hash, raw, state, at) SELECT ?1, ?2, json_extract(value, '$.r'), json_extract(value, '$.h'), json_extract(value, '$.w'), ?4, ?5 FROM json_each(?3) WHERE true
    ON CONFLICT (account, kind, ref) DO UPDATE SET hash = excluded.hash, raw = coalesce(excluded.raw, carried.raw), state = excluded.state, error = NULL, tries = 0, at = excluded.at`).bind(account, kind, JSON.stringify(fresh.slice(i, i + 100)), kind === 'message' || kind === 'draft' ? 'found' : 'copied', now).run();
  return fresh.length;
}
/** No longer there, and never shown here: its copy goes, and then the note of it. */
export async function forgotten(env: Env, account: string, kind: Kind, refs: string[]) {
  for (let i = 0; i < refs.length; i += 100) {
    const some = JSON.stringify(refs.slice(i, i + 100)), of = 'account = ?1 AND kind = ?2 AND ref IN (SELECT value FROM json_each(?3))', { results } = await env.DB.prepare(`SELECT raw FROM carried WHERE ${of}`).bind(account, kind, some).all<{ raw: string | null }>();
    if (kind === 'message' || kind === 'draft') await binned(env, results.flatMap((r) => parsed<Partial<Copied>>(r.raw, {}).keys ?? [])); await env.DB.prepare(`DELETE FROM carried WHERE ${of}`).bind(account, kind, some).run();
  }
}

/* ---- storage ---- */
class Spoilt extends Error {}
const sum = async (b: Uint8Array | ArrayBuffer) => { const h = new Uint8Array(await crypto.subtle.digest('SHA-256', b as ArrayBuffer)); return [...h].map((x) => x.toString(16).padStart(2, '0')).join(''); }, enc = new TextEncoder(), dec = new TextDecoder();
type Bytes = Uint8Array<ArrayBuffer>;
/** Puts it here, and reads it back to be sure. */
async function laid(env: Env, key: string, b: Bytes, name: string, r: Room) { r.asks -= 2; await env.MAIL.put(key, b); const back = await env.MAIL.get(key); if (!back || back.size !== b.length || await sum(await back.arrayBuffer()) !== await sum(b)) throw new Spoilt(name); }
async function taken(o: Older, from: string, r: Room): Promise<{ b: Bytes; at: number } | null> { r.asks--; const got = await o.files.get(from); if (!got) return null; const b = new Uint8Array(await got.arrayBuffer()); r.bytes -= b.length; return { b, at: +got.uploaded }; }
/** One thing, from there to here. What's there is read twice, too, as the first time is as likely to have gone wrong. Null: it isn't there. */
async function across(env: Env, o: Older, from: string, to: string, name: string, r: Room, as = (b: Bytes): Bytes => b): Promise<{ b: Bytes; at: number } | null> {
  const got = await taken(o, from, r); if (!got) return null; await laid(env, to, as(got.b), name, r); const again = await taken(o, from, r); if (!again || again.b.length !== got.b.length || await sum(again.b) !== await sum(got.b)) throw new Spoilt(name); return got;
}
const wordsOf = (b: Bytes): { text: string; html: string } => { const j = JSON.parse(dec.decode(b)) as { text?: string; html?: string }; return { text: String(j.text ?? '').slice(0, 2_000_000), html: String(j.html ?? '').slice(0, 5_000_000) }; };
/** Where its words are kept: the same each time, for the same words. */
const bodyKey = (account: string, id: string, is: string) => `${keyOf.all(account)}body/${here(id)}/${is.slice(0, 12)}`;

/* ---- one message ---- */
const saysOf = (m: OldMessage, files: OldFile[]) => hashText(JSON.stringify([m.message_id, m.in_reply_to, m.refs, m.from_name, m.from_email, m.to_json, m.cc_json, m.bcc_json, m.reply_to, m.subject, m.snippet, m.date, m.size, m.unsub, m.unsub_post, m.draft_revision, files]));
async function message(env: Env, o: Older, account: string, m: OldMessage, files: OldFile[], is: string, r: Room, now: number): Promise<Copied> {
  const id = here(m.id), body = bodyKey(account, m.id, is), rawKey = keyOf.raw(account, id), raw = sentThere(m) ? null : await across(env, o, `raw/${m.id}.eml`, rawKey, 'Its original', r); let lost = Number(!raw && !sentThere(m)), html = '';
  // (its own headers say what its row there doesn't: who's behind it, and whether that's certain)
  const l = raw && await read(env, raw.b, { id, envelope: m.from_email ?? '', host: 'cloudflare', now }).catch((e) => { broke('older:read', e); return null; });
  if (!await across(env, o, `body/${m.id}.json`, body, 'Its words', r, (b) => { const w = wordsOf(b); html = w.html; return enc.encode(JSON.stringify(w satisfies Body)); })) { lost += Number(!raw); html = l?.html ?? ''; await laid(env, body, enc.encode(JSON.stringify({ text: l?.text || m.snippet || '', html } satisfies Body)), 'Its words', r); }
  const parts: Part[] = []; for (const p of partsOf(files, (x) => keyOf.file(account, x))) { const f = await across(env, o, p.from!, p.key, p.name, r); if (f) parts.push({ ...p, size: f.b.length }); else lost++; }
  const know: Known = { raw: !!raw, l: l && { refs: l.refs, bulk: l.bulk, from: l.proof.from }, list: raw && listOf(raw.b), shown: parts.filter((f) => !f.cid || !html.includes(f.cid)).length };
  return { row: rowFor(m, body, know), parts, place: placeOf(m), is, came: raw?.at ?? null, lost, keys: [body, ...raw ? [rawKey] : [], ...parts.map((p) => p.key)], know };
}
async function draft(env: Env, o: Older, account: string, m: OldMessage, is: string, r: Room): Promise<Copied> {
  const body = bodyKey(account, m.id, is), got = await taken(o, m.draft_revision ? `draft/${m.id}/${m.draft_revision}.json` : `body/${m.id}.json`, r), j = got ? JSON.parse(dec.decode(got.b)) as { text?: string; html?: string; compose?: OldCompose } : {}, c: OldCompose = j.compose ?? { text: j.text ?? '', ...(j.html ? { html: j.html } : {}) };
  const refs = (c.attachments ?? []).flatMap((f) => typeof f?.ref === 'string' ? [f.ref] : []), by = new Map((refs.length ? (await o.db.prepare('SELECT * FROM attachments WHERE id IN (SELECT value FROM json_each(?1))').bind(JSON.stringify(refs)).all<OldFile>()).results : []).map((f) => [f.id, f]));
  const answers = idOf(c.inReplyTo ?? ''), of = (c.quote?.of ? await o.db.prepare("SELECT id, message_id FROM messages WHERE id = ?1 AND folder <> 'drafts'").bind(c.quote.of).first<{ id: string; message_id: string | null }>() : null) ?? (answers ? await o.db.prepare("SELECT id, message_id FROM messages WHERE message_id IN (?1, '<' || ?1 || '>') AND folder <> 'drafts' ORDER BY date DESC LIMIT 1").bind(answers).first<{ id: string; message_id: string | null }>() : null);
  const parts: Part[] = []; let lost = Number(!got);
  for (const { part, content } of draftParts(m.id, is.slice(0, 8), c, by, (x) => keyOf.file(account, x))) {
    if (content === null) { const f = await across(env, o, part.from!, part.key, part.name, r); if (f) parts.push({ ...part, size: f.b.length }); else lost++; continue; }
    const b = unb64u(content); await laid(env, part.key, b, part.name, r); parts.push({ ...part, size: b.length });
  }
  const d = draftOf(m, c, { parts, body, of: of && { id: of.id, message_id: idOf(of.message_id ?? '') || null }, name: m.from_name ?? '' }); await laid(env, body, enc.encode(JSON.stringify(d.body)), 'Its words', r);
  return { row: d.row, parts, place: placeOf(m), is, came: null, lost, keys: [body, ...parts.map((p) => p.key)] };
}
/** One that's here already, by its own way in: the same message id, sender and subject. `home`: only if it came to, or went from, the domain that's moving. */
export async function twin(env: Env, account: string, m: MessageRow, home: string | null): Promise<string | null> {
  return m.message_id ? env.DB.prepare(`SELECT id FROM messages INDEXED BY messages_message_id WHERE account = ?1 AND message_id = ?2 AND from_address = ?3 AND subject = ?4 AND state ${m.state === 'sent' ? "IN ('sending', 'sent')" : "= 'received'"} AND mailbox = 'inflite' AND uid IS NULL AND (?5 IS NULL OR coalesce(came, from_address) LIKE '%@' || ?5) LIMIT 1`).bind(account, m.message_id, m.from_address, m.subject, home).first<string>('id') : null;
}

/* ---- a slice of them ---- */
interface Row { kind: 'message' | 'draft'; ref: string; hash: string; raw: string | null; tries: number }
/** Copies what's been found, for as long as there's room. */
export async function copyAll(env: Env, c: Crossed, o: Older, now: number, r: Room): Promise<void> {
  while (!over(r)) {
    const { results } = await env.DB.prepare("SELECT kind, ref, hash, raw, tries FROM carried WHERE account = ?1 AND (state = 'found' AND at <= ?2 OR state = 'stuck' AND at <= ?3) ORDER BY at, ref LIMIT 8").bind(c.account, now, now - STUCK).all<Row>(); if (!results.length) return; r.rows -= results.length;
    const got = await Promise.all(results.map((w) => messageThere(o, w.ref))), each = (w: Row, i: number) => one(env, c, o, w, got[i] ?? null, r, now);
    // (small ones together, big ones one at a time: only so much can be held at once)
    if (got.reduce((n, g) => n + (g?.m.size ?? 0), 0) < 8 * MB) await Promise.all(results.map(each)); else for (const [i, w] of results.entries()) { if (i && over(r)) return; await each(w, i); }
  }
}
async function one(env: Env, c: Crossed, o: Older, w: Row, got: { m: OldMessage; files: OldFile[] } | null, r: Room, now: number): Promise<void> {
  const { account } = c, moved = hasMoved(c), had = parsed<Partial<Copied> & { aside?: true }>(w.raw, {}), before = had.row && had.place && !(moved && had.aside) ? had as Copied : null, at = [account, w.kind, w.ref] as const, stays = () => env.DB.prepare("UPDATE carried SET state = 'here' WHERE account = ?1 AND kind = ?2 AND ref = ?3 AND state IN ('found', 'stuck')").bind(...at).run();
  // (gone between being seen and being fetched, or now one of the other kind: the next look says)
  if (!got || (got.m.folder === 'drafts') !== (w.kind === 'draft')) { if (moved && before) await stays(); else if (!moved || had.aside) await forgotten(env, account, w.kind, [w.ref]); else await env.DB.prepare('DELETE FROM carried WHERE account = ?1 AND kind = ?2 AND ref = ?3').bind(...at).run(); return; }
  // (tried from here on, so that one which stops the whole run isn't tried again every minute)
  await env.DB.prepare('UPDATE carried SET tries = tries + 1, at = ?4 WHERE account = ?1 AND kind = ?2 AND ref = ?3').bind(...at, now + (AGAIN[w.tries + 1] ?? STUCK)).run();
  try {
    const { m, files } = got, is = await saysOf(m, files); let done: Copied;
    if (moved && w.kind === 'draft') { const d = await env.DB.prepare('SELECT state, body FROM messages WHERE account = ?1 AND id = ?2').bind(account, here(m.id)).first<{ state: string; body: string }>(); if (before ? d?.state !== 'draft' || d.body !== before.row.body : !!d) return void await stays(); }
    if (before?.is === is && before.know) done = { ...before, row: rowFor(m, before.row.body, before.know), place: placeOf(m) };
    else if (before?.is === is && w.kind === 'draft') done = before;
    else {
      const plain: Known = { raw: false, l: null, list: null, shown: 0 }, as = moved && w.kind === 'message' && !before ? await twin(env, account, rowFor(m, '', plain), null) : null;
      done = as ? { row: rowFor(m, '', plain), parts: [], place: placeOf(m), is, came: null, lost: 0, keys: [], as } : w.kind === 'draft' ? await draft(env, o, account, m, is, r) : await message(env, o, account, m, files, is, r, now);
    }
    if (before?.as) done.as = before.as; if (moved && before) { done.was = { place: before.place, news: before.row.news as number | null }; done.place = sinceThen(done.place, before.place); }
    const size = done.parts.reduce((n, p) => n + p.size, 0); await env.DB.prepare("UPDATE carried SET raw = ?4, size = ?5, files = ?6, state = 'copied', error = NULL, tries = 0, at = ?7 WHERE account = ?1 AND kind = ?2 AND ref = ?3 AND hash = ?8").bind(...at, JSON.stringify(done), size, done.parts.length, now, w.hash).run();
    if (!moved || had.aside) await binned(env, (had.keys ?? []).filter((k) => !done.keys.includes(k)));
  } catch (e) {
    if (!(e instanceof Spoilt)) broke('older:copy', e); const tries = w.tries + 1, why = e instanceof Spoilt ? `${e.message.startsWith('Its ') ? e.message : `“${e.message}”`} wasn’t the same when it was checked.` : 'It couldn’t be copied.', stuck = tries >= AGAIN.length;
    await env.DB.prepare('UPDATE carried SET state = ?4, tries = ?5, error = ?6, at = ?7, raw = ?8 WHERE account = ?1 AND kind = ?2 AND ref = ?3').bind(...at, stuck ? 'stuck' : 'found', tries, why, now + (AGAIN[tries] ?? 0), JSON.stringify({ ...had, ...moved ? {} : { aside: true }, what: about({ subject: got.m.subject ?? '', from: got.m.from_name || got.m.from_email || '' }) })).run();
  }
}

/* ---- counting ---- */
export async function leftOf(env: Env, account: string): Promise<{ found: number; fresh: number; stuck: number }> { return (await env.DB.prepare("SELECT coalesce(sum(state = 'found'), 0) AS found, coalesce(sum(state = 'found' AND tries = 0), 0) AS fresh, coalesce(sum(state = 'stuck'), 0) AS stuck FROM carried WHERE account = ?1 AND state IN ('found', 'stuck')").bind(account).first())!; }
/** What's stuck and few enough to be set aside, by its name there. */
const asideOf = async (env: Env, account: string): Promise<string[]> => { const { results } = await env.DB.prepare("SELECT ref FROM carried WHERE account = ?1 AND kind IN ('message', 'draft') AND state = 'stuck' LIMIT ?2").bind(account, ASIDE + 1).all<{ ref: string }>(); return results.length > ASIDE ? [] : results.map((r) => r.ref); };
/** What's been copied, counted from the notes of it and from what's really in storage here. */
async function tallyHere(env: Env, account: string): Promise<Tally & { missing: number }> {
  const db = env.DB, [filed, raws, { results: kinds }] = await Promise.all([stored(env.MAIL, keyOf.file(account, 'g1_')), stored(env.MAIL, keyOf.raw(account, 'g1_')), db.prepare("SELECT kind, count(*) AS n FROM carried WHERE account = ?1 AND state IN ('copied', 'here') GROUP BY kind").bind(account).all<{ kind: Kind; n: number }>()]), of = (k: Kind) => kinds.find((x) => x.kind === k)?.n ?? 0;
  const t = { conversations: 0, inbox: 0, archive: 0, bin: 0, sent: 0, drafts: of('draft'), files: 0, filed: 0, originals: 0, originally: 0, addresses: of('address'), people: of('person'), rules: of('rule'), chases: of('chase'), bookings: of('booking'), parcels: of('parcel'), bills: of('bill'), missing: 0 }, all = new Set<string>();
  for (let from = ''; ;) {
    const { results } = await db.prepare("SELECT ref, json_extract(raw, '$.place.t') AS t, json_extract(raw, '$.place.folder') AS folder, json_extract(raw, '$.keys') AS keys, json_extract(raw, '$.lost') AS lost FROM carried WHERE account = ?1 AND kind = 'message' AND state IN ('copied', 'here') AND ref > ?2 ORDER BY ref LIMIT 1000").bind(account, from).all<{ ref: string; t: string; folder: string; keys: string; lost: number }>(); if (!results.length) break; from = results.at(-1)!.ref;
    for (const m of results) {
      all.add(m.t); t.missing += m.lost; if (m.folder === 'inbox') t.inbox++; else if (m.folder === 'archive') t.archive++; else if (m.folder === 'trash') t.bin++; else if (m.folder === 'sent') t.sent++;
      for (const k of JSON.parse(m.keys) as string[]) { const f = filed.get(k), raw = raws.get(k); if (f !== undefined) { t.files++; t.filed += f; } if (raw !== undefined) { t.originals++; t.originally += raw; } }
    }
  }
  t.conversations = all.size; return t;
}
const WHAT: [keyof Tally, string][] = [['conversations', 'Conversations'], ['inbox', 'Messages in the Inbox'], ['archive', 'Messages in the Archive'], ['bin', 'Messages in the Bin'], ['sent', 'Messages sent'], ['drafts', 'Drafts'], ['files', 'Files'], ['filed', 'Size of the files, in bytes'], ['originals', 'Originals'], ['originally', 'Size of the originals, in bytes'], ['addresses', 'Addresses'], ['people', 'People'], ['rules', 'Rules'], ['chases', 'Follow-ups'], ['bookings', 'Bookings'], ['parcels', 'Parcels'], ['bills', 'Bills']];
/** Both, side by side, but for what's set aside: that's said by itself. What's the same on both sides because it's on neither is only said when there's any. */
export async function counted(env: Env, account: string, o: Older): Promise<Crossing['counts']> {
  const [there, here] = await Promise.all([tallyThere(o, await asideOf(env, account)), tallyHere(env, account)]), apart = [...there.missing || here.missing ? [{ what: 'Missing there too', there: there.missing, here: here.missing }] : [], ...there.hidden ? [{ what: 'Hidden there', there: there.hidden, here: there.hidden }] : []];
  return [...WHAT.map(([k, what]) => ({ what, there: there[k], here: here[k] })), ...apart];
}
const soFar = async (env: Env, account: string, o: Older): Promise<Crossing['counts']> => [{ what: 'Conversations', there: (await o.db.prepare("SELECT count(DISTINCT coalesce(thread_id, id)) AS n FROM messages WHERE folder <> 'drafts'").first<number>('n')) ?? 0, here: (await env.DB.prepare("SELECT count(DISTINCT json_extract(raw, '$.place.t')) AS n FROM carried WHERE account = ?1 AND kind = 'message' AND state IN ('copied', 'here')").bind(account).first<number>('n')) ?? 0 }];

export const many = (n: number, one: string, more: string) => n === 1 ? one : `${n} ${more}`;
/** One slice of the copying, before the switch: look, copy, and count once there's nothing left. `all`: look even if it says nothing's changed. */
export async function slice(env: Env, c: Crossed, o: Older, now: number, r = room(), all = false): Promise<Crossed> {
  const { stamp, known } = await stampOf(o); if (!known) return kept(env, c, { error: OTHER });
  const k = keptOf(c); if (all || stamp !== c.stamp || now - (k.full ?? 0) >= HOUR) { await look(env, c, o, now); c = await kept(env, c, { stamp, counted: { full: now } }); }
  await copyAll(env, c, o, now, r); const left = await leftOf(env, c.account), given = await env.DB.prepare("SELECT hash FROM carried WHERE account = ?1 AND kind = 'returned' AND state = 'sent back'").bind(c.account).all<{ hash: string }>(), pending = await unreadThere(o, new Set(given.results.map((x) => x.hash))), error = pending ? `${many(pending, 'One message is', 'messages are')} still being read there. Try again in a minute.` : null;
  return left.fresh ? kept(env, c, { state: 'copying', error: null, counted: { counts: await soFar(env, c.account, o), pending } }) : kept(env, c, { state: 'copied', error, counted: { counts: await counted(env, c.account, o), pending } });
}
