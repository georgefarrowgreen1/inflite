// Files, their folders and their earlier versions, each with its hash checked. All of it's read, copied and counted before
// any of it shows. Then it's put in place at once, looked at again as somebody would open it, and only then said to be here.
// Afterwards what changes there still comes; nothing goes back to it, and nothing it does takes anything away here.
//
// Each thing there has a row in `carried`: `found`, then `copied` once its bytes are here and proved, then `here` once
// something opens them. Its column `here` is what the item was at when it came: still at that, nobody has touched it. An id
// there gives the item its id here, so doing any of this twice makes nothing twice.
import { Refused, type AnswerOf } from '@inflite/contract';
import { gen1Fetch, hashText, newId, together, type Context } from '@inflite/server';
import type { Env } from '../env.ts';
// (the history before folders: they lean on each other, and only this way round do both start)
import { said } from '../journal.ts';
import { DEEP } from '../folders.ts';
import { readInside } from '../inside.ts';
import { sentHere, shaOf } from '../left.ts';
import { VERSIONS, letGo } from '../stored.ts';
import { Stale, commit, contentOf, dataOf, findAll, journalled, settled, write, type Row, type Write } from '../store.ts';
import { fileName } from '../views/files.ts';
import { clip, count, listOf } from '../views/say.ts';
import { Off, SHORT, TRIES, WAITS, alone, askable, begun, bytesOf, crossed, crossingOf, hashed, refused, type Crossing } from './ledger.ts';
import type { Mover } from './run.ts';

type C = Context<'carry.run', Env>; type Answer = AnswerOf<'carry.run'>;
const AREA = 'files', FROM = 'from the older InFlite', OLDER = 'The older InFlite', DAY = 864e5;
/** One go: this long, this many bytes, or this many times the older one's asked, as one request may only call other Workers so often. One commit: this many items. */
const LONG = 20e3, MUCH = 40e6, ASKS = 24, LOT = 200;

/** What 1.0 says of something: a file or a folder, or an earlier version, whose `modifiedAt` is when other bytes took over from it. */
interface Said { name?: string; parentId?: string | null; mime: string; size: number; createdAt: number; modifiedAt: number; favourite?: boolean }
interface More {
  /** as it was when it last came, while something newer is on its way */ was?: Pick<Thing, 'there' | 'key' | 'sha' | 'size' | 'raw'>;
  /** the version its earlier ones were read at */ history?: number; /** it isn't there any more, or is in the Trash */ gone?: true;
  /** put in place, and not yet looked at again */ fresh?: true; /** bytes that were lost here after they came */ dead?: string;
  /** they went on without it, and it's being tried again: failing once more, it stays behind as it was */ behind?: true;
}
interface Thing { ref: string; part: string; item: string; kind: 'file' | 'folder' | 'version'; there: number; key: string | null; size: number; sha: string | null; raw: Said; more: More; state: 'found' | 'copied' | 'here' | 'stuck' | 'left'; here: number | null; out: number | null; error: string | null; tries: number; at: number }
/** All that's known while it's going: every row, the earlier versions again by what they're of, and the items they became. */
interface Go { c: C; db: D1Database; me: string; now: number; x: Crossing; all: Map<string, Thing>; parts: Map<string, Map<string, Thing>>; /** how the keys of all that's copied for them begin */ mine: string; items: Map<string, Row>; began: number; bytes: number; files: number; asks: number }
/** What no other try would change, so it's only said. */
const TAKEN = 'couldn’t be put here, as something else has its place', SHARED = 'stayed in the older InFlite, as you’ve shared the file here', refusal = (t: Thing) => t.error === TAKEN || t.error === SHARED;
/** What's there changed while it was being read: it has to be looked at again. */
class Moved extends Error {}

const at = (ref: string, part = '') => `${ref}/${part}`, itemOf = (ref: string) => `itm_${ref}`;
const mains = (g: Go) => [...g.all.values()].filter((t) => !t.part), partsOf = (g: Go, ref: string) => [...g.parts.get(ref)?.values() ?? []];
function hold(g: Go, t: Thing) { g.all.set(at(t.ref, t.part), t); if (t.part) { const of = g.parts.get(t.ref); if (of) of.set(t.part, t); else g.parts.set(t.ref, new Map([[t.part, t]])); } }
function forget(g: Go, t: Thing) { g.all.delete(at(t.ref, t.part)); if (t.part) g.parts.get(t.ref)?.delete(t.part); }
const live = (r: Row | undefined): r is Row & { deleted: null } => !!r && r.deleted === null, fileIn = (r: Row) => dataOf<'document'>(r).file ?? null;
/** They've removed it here since it came. */
const removed = (g: Go, t: Thing) => t.state === 'here' && !live(g.items.get(t.item));
/** What both sides are counted by: what's there, but for what stays behind and what they've removed here. */
const counts = (g: Go) => [...g.all.values()].filter((t) => !t.more.gone && t.state !== 'left' && !removed(g, t));

/* ---- what's written down ---- */
async function loaded(c: C, x: Crossing): Promise<Go> {
  const db = c.env.DB, me = c.actor.account, { results } = await db.prepare('SELECT * FROM carried WHERE account = ?1 AND area = ?2 ORDER BY ref, part').bind(me, AREA).all<Omit<Thing, 'raw' | 'more'> & { raw: string; more: string }>();
  const g: Go = { c, db, me, now: +c.now, x, all: new Map(), parts: new Map(), mine: `files/${(await hashText(me)).slice(0, 12)}`, items: new Map(), began: Date.now(), bytes: 0, files: 0, asks: 0 };
  for (const r of results) hold(g, { ...r, raw: JSON.parse(r.raw) as Said, more: JSON.parse(r.more) as More }); await looked(g, mains(g).map((t) => t.item)); return g;
}
/** The items as they are now. */
async function looked(g: Go, ids: string[]) { for (let i = 0; i < ids.length; i += 500) { const some = ids.slice(i, i + 500), now = await findAll(g.db, some); for (const id of some) { const r = now.get(id); if (r) g.items.set(id, r); else g.items.delete(id); } } }
const COLS = ['ref', 'part', 'item', 'kind', 'there', 'key', 'size', 'sha', 'raw', 'more', 'state', 'here', 'out', 'error', 'tries', 'at'] as const;
/** Rows as they're to be. `out` is only ever set by going back: anything else may only clear it, as removing something for good does meanwhile. */
function rows(g: Go, things: Thing[], out = false): D1PreparedStatement[] {
  const all: D1PreparedStatement[] = [], set = COLS.slice(2).map((k) => `${k} = ${k === 'out' && !out ? 'CASE WHEN carried.out IS NULL THEN NULL ELSE excluded.out END' : `excluded.${k}`}`).join(', ');
  for (let i = 0; i < things.length; i += LOT) all.push(g.db.prepare(`INSERT INTO carried (account, area, ${COLS.join(', ')}) SELECT ?1, '${AREA}', ${COLS.map((k) => `json_extract(w.value, '$.${k}')`).join(', ')} FROM json_each(?2) w WHERE EXISTS (SELECT 1 FROM crossings WHERE account = ?1 AND area = '${AREA}') ON CONFLICT (account, area, ref, part) DO UPDATE SET ${set}`).bind(g.me, JSON.stringify(things.slice(i, i + LOT).map((t) => Object.fromEntries(COLS.map((k) => [k, t[k]]))))));
  return all;
}
const keep = (g: Go, ...things: Thing[]) => together(g.db, rows(g, things));
async function mark(g: Go, o: Parameters<typeof crossed>[3]) { Object.assign(g.x, o); await crossed(g.db, g.me, AREA, o).run(); }
/** Refuses the whole batch if the crossing isn't at what it was: they've gone, or gone back. */
const still = (g: Go) => g.db.prepare(`INSERT INTO guard (ok) SELECT EXISTS (SELECT 1 FROM crossings WHERE account = ?1 AND area = '${AREA}' AND state = ?2)`).bind(g.me, g.x.state);

/* ---- how it's told ---- */
const quote = (t: Thing) => `“${clip(fileName(t.raw.name ?? ''), 120)}”`;
function called(g: Go, t: Thing) { const of = t.part ? g.all.get(at(t.ref)) : t; return `${t.part ? 'An earlier version of ' : ''}${of ? quote(of) : 'a file'}`; }
const LINES = 30;
function answer(g: Go, next: number | null, more: string[] = []): Answer {
  const all = counts(g), on = g.x.state === 'on', done = (t: Thing) => t.state === 'here' || t.here !== null || !on && t.state === 'copied';
  // (once it's here, what has been removed there since is still here, and counts as that)
  const only = on ? [...g.all.values()].filter((t) => t.more.gone && t.state === 'here' && !removed(g, t)) : [], n = (kind: Thing['kind']) => { const some = all.filter((t) => t.kind === kind); return { there: some.length, here: some.filter(done).length + only.filter((t) => t.kind === kind).length }; };
  const behind = [...g.all.values()].filter((t) => !t.more.gone && (t.state === 'stuck' || t.state === 'left' || t.state === 'found' && t.more.behind && t.error)), off = mains(g).filter((t) => !t.more.gone && removed(g, t)).length;
  const lines = [...more, ...behind.filter((t) => !t.part || g.all.get(at(t.ref))?.state !== 'left').map((t) => `${called(g, t)} ${t.error ?? SHORT}.`)];
  return { state: g.x.state, parts: [{ id: 'files', name: 'Files', ...n('file') }, { id: 'folders', name: 'Folders', ...n('folder') }, { id: 'versions', name: 'Earlier versions', ...n('version') }], stuck: behind.filter((t) => t.state === 'stuck').length,
    left: [...lines.length > LINES ? [...lines.slice(0, LINES), `And ${lines.length - LINES} more.`] : lines, ...off ? [`${off.toLocaleString('en-GB')} you’ve removed here ${off === 1 ? 'is' : 'are'} left out.`] : []], next };
}

/* ---- 1. what's there ---- */
interface Node extends Said { id: string; name: string; parentId: string | null; kind: 'file' | 'folder'; version: number }
interface Page { items: Node[]; cursor: string | null; revision: number }
type Asks = Pick<Go, 'c' | 'asks'>;
const owner = (g: Asks) => ({ 'x-inflite-files-owner': g.c.actor.gen1!.id }), num = (v: unknown): v is number => Number.isSafeInteger(v) && (v as number) >= 0;
/** Asks for a list, and takes nothing that isn't whole. */
async function asked<T>(g: Asks, path: string, whole: (b: T) => boolean): Promise<T> {
  g.asks++; const r = await gen1Fetch(g.c.env, g.c.actor, 'account', `/api/account/today/files/${path}`, { headers: owner(g) });
  if (r.status === 401) throw new Refused('source_signed_out'); if (r.status === 409) throw new Moved(); if (r.status === 429) throw new Refused('slow_down', undefined, { retry: 60 }); if (r.status === 404) throw new Off('couldn’t be opened there');
  const b = r.ok ? await r.json().catch(() => null) as T | null : null; if (!b || typeof b !== 'object' || !whole(b)) throw new Refused('source_down'); return b;
}
const fine = (n: Node) => /^[\w-]{8,70}$/.test(n?.id) && typeof n.name === 'string' && (n.kind === 'file' || n.kind === 'folder') && num(n.size) && num(n.version) && num(n.createdAt) && num(n.modifiedAt);
const page = (g: Asks, cursor: string | null) => asked<Page>(g, `list?view=search&sort=name${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`, (b) => Array.isArray(b.items) && b.items.every(fine) && num(b.revision));
/** Whether there's anything to copy. (What's in the Trash there isn't, as that stays behind) */
export const holdsFiles = async (c: C): Promise<boolean> => { try { return (await page({ c, asks: 0 }, null)).items.length > 0; } catch (e) { throw e instanceof Moved ? new Refused('changed_elsewhere') : e; } };
/** Reads the whole list, if anything there has changed since it was last read, and writes down what's new or different. One that changes while it's read is begun again. */
async function look(g: Go): Promise<void> {
  let first: Page, nodes: Map<string, Node>;
  for (let turn = 0; ; turn++) try {
    let p = first = await page(g, null); if (first.revision === g.x.revision) return; nodes = new Map(p.items.map((n) => [n.id, n]));
    while (p.cursor) { p = await page(g, p.cursor); if (p.revision !== first.revision) throw new Moved(); for (const n of p.items) nodes.set(n.id, n); } break;
  } catch (e) { if (!(e instanceof Moved)) throw e; if (turn >= 3) throw new Refused('changed_elsewhere', 'Something keeps changing in the older InFlite.'); }
  // (bytes that were copied, and let go of since: by the Bin, once its thirty days were up)
  const { results } = await g.db.prepare(`SELECT s.key FROM carried c JOIN stored s ON s.key = c.key WHERE c.account = ?1 AND c.area = '${AREA}' AND s.gone IS NULL`).bind(g.me).all<{ key: string }>(), kept = new Set(results.map((r) => r.key));
  const changed = new Set<Thing>(), drop: Thing[] = [], over: string[] = [], fresh = (t: Thing) => { Object.assign(t, { state: 'found', key: null, sha: null, error: null, tries: 0 }); changed.add(t); };
  for (const n of nodes.values()) {
    const raw: Said = { name: n.name, parentId: n.parentId ?? null, mime: n.mime, size: n.kind === 'file' ? n.size : 0, createdAt: n.createdAt, modifiedAt: n.modifiedAt, ...n.favourite ? { favourite: true } : {} };
    let t = g.all.get(at(n.id)); if (!t) { t = { ref: n.id, part: '', item: itemOf(n.id), kind: n.kind, there: n.version, key: null, size: raw.size, sha: null, raw, more: {}, state: n.kind === 'folder' ? 'copied' : 'found', here: null, out: null, error: null, tries: 0, at: g.now }; hold(g, t); changed.add(t); continue; }
    if (t.more.gone) { delete t.more.gone; changed.add(t); } const same = t.there === n.version;
    if (t.state === 'copied' && t.kind === 'file' && !kept.has(t.key ?? '')) { delete t.more.was; fresh(t); }
    if (same) continue; changed.add(t); const was = { there: t.there, key: t.key, sha: t.sha, size: t.size, raw: t.raw }, off = removed(g, t); Object.assign(t, { there: n.version, raw, size: raw.size });
    if (off || t.kind === 'folder' && t.state === 'copied') { if (t.here !== null) t.more.was ??= was; continue; }
    // (as it was is kept: the same bytes under another name aren't read all over again)
    if (t.state === 'copied' || t.state === 'here') { if (t.more.was && t.key) over.push(t.key); t.more.was ??= was; } if (t.kind === 'folder') t.state = 'copied'; else fresh(t);
  }
  for (const t of g.all.values()) {
    if (nodes.has(t.ref)) { if (t.part && t.state === 'copied' && !kept.has(t.key ?? '')) fresh(t); continue; } if (t.more.gone) continue; const main = g.all.get(at(t.ref))!;
    // (what's here stays as it is. So does the mark on what going back put in the Bin, in case it's taken out of the Trash there)
    if (main.here !== null || main.out !== null || main.state === 'here') { reverted(t); t.more.gone = true; changed.add(t); } else drop.push(t);
  }
  for (const t of drop) { forget(g, t); changed.delete(t); }
  Object.assign(g.x, { revision: first.revision, looked: g.now, ...g.x.state === 'on' ? {} : { state: 'copying', counted: null } });
  await together(g.db, [...rows(g, [...changed]), ...deleted(g, drop), crossed(g.db, g.me, AREA, { revision: g.x.revision, looked: g.now, state: g.x.state, counted: g.x.counted })]); await letGo(g.c.env, [...over, ...drop.flatMap((t) => t.key ?? [])], g.now);
}
const deleted = (g: Go, things: Thing[]) => things.length ? [g.db.prepare(`DELETE FROM carried WHERE account = ?1 AND area = '${AREA}' AND (ref, part) IN (SELECT json_extract(value, '$[0]'), json_extract(value, '$[1]') FROM json_each(?2))`).bind(g.me, JSON.stringify(things.map((t) => [t.ref, t.part])))] : [];
/** Something newer was on its way, and isn't now: it's as it was when it came. */
function reverted(t: Thing) { if (t.here === null || !t.more.was) return; Object.assign(t, t.more.was, { state: 'here', error: null, tries: 0 }); delete t.more.was; }
/** Its earlier versions there. Each is copied as a file is. */
async function history(g: Go, t: Thing): Promise<Thing[]> {
  type V = { id: string; size: number; mime: string; createdAt: number; version: number }; const main = t, b = await asked<{ item: Node; versions: V[] }>(g, `history?id=${encodeURIComponent(t.ref)}`, (x) => fine(x.item) && Array.isArray(x.versions) && x.versions.every((v) => /^[\w-]{1,80}$/.test(v?.id) && num(v.size) && num(v.version) && num(v.createdAt)));
  if (b.item.version !== t.there) throw new Moved(); const all = b.versions.sort((x, y) => x.version - y.version), has = new Set(all.map((v) => v.id)), more: Thing[] = [];
  all.forEach((v, i) => {
    // (one that was left behind with it, or by itself, is tried again now that there's something newer)
    const had = g.all.get(at(t.ref, v.id)); if (had) { if (had.state === 'stuck' || had.state === 'left') { Object.assign(had, { state: 'found', key: null, error: null, tries: 0 }); more.push(had); } return; } const raw: Said = { mime: v.mime, size: v.size, createdAt: v.createdAt, modifiedAt: all[i + 1]?.createdAt ?? t.raw.modifiedAt };
    more.push({ ref: t.ref, part: v.id, item: t.item, kind: 'version', there: v.version, key: null, size: v.size, sha: null, raw, more: {}, state: 'found', here: null, out: main.out, error: null, tries: 0, at: g.now });
  });
  // (the oldest go there once there are twenty newer. One that's here already stays)
  const drop = partsOf(g, t.ref).filter((p) => !has.has(p.part) && p.state !== 'here' && p.out === null); t.more.history = t.there; for (const p of more) hold(g, p); for (const p of drop) forget(g, p);
  await together(g.db, [...rows(g, [t, ...more], true), ...deleted(g, drop)]); await letGo(g.c.env, drop.flatMap((p) => p.key ?? []), g.now); return more;
}

/* ---- 2. their bytes ---- */
const mimeOf = (s: string) => /^[\w.+-]{1,80}\/[\w.+-]{1,110}$/.test(s) ? s.toLowerCase() : 'application/octet-stream', whole = (t: Thing, r: { size: number }) => { if (r.size !== t.raw.size) throw new Off(SHORT); };
/** Reads it there, writes it here, reads it here, and reads it there once more: all three the same, and as long as it's listed. The third is what catches bytes spoilt on the way, which the first two would agree on. */
async function copyOne(g: Go, t: Thing): Promise<void> {
  const { FILES } = g.c.env, size = t.raw.size, ask = async () => (g.asks++, await bytesOf(g.c.env, g.c.actor, `today/files/content?id=${encodeURIComponent(t.ref)}${t.part ? `&versionId=${encodeURIComponent(t.part)}` : ''}`, owner(g))).body as ReadableStream<Uint8Array> | null;
  const main = g.all.get(at(t.ref))!; if (t.key) { await letGo(g.c.env, [t.key], g.now); t.key = null; }
  // (the same bytes as came before: only its name or its place has changed, or it's the one that's been put aside there, which was put aside here too when the newer came. Each is one thing's only)
  const others = [main, ...partsOf(g, t.ref)].flatMap((o) => o !== t && o.key ? [o.key] : []), { results: had } = await g.db.prepare('SELECT key, sha FROM stored WHERE gone IS NULL AND sha IS NOT NULL AND size = ?1 AND (key = ?2 OR key IN (SELECT key FROM versions WHERE item = ?3)) AND key NOT IN (SELECT value FROM json_each(?4))').bind(size, main.more.was?.key ?? null, t.part ? t.item : null, JSON.stringify(others)).all<{ key: string; sha: string }>();
  const same = async (sum: string) => { const h = had.find((x) => x.sha === sum); if (h) { Object.assign(t, { state: 'copied', key: h.key, sha: sum, size, error: null, tries: 0, at: g.now }); await keep(g, t); } return !!h; };
  if (had.length) { const r = await hashed(await ask(), size); g.bytes += size; whole(t, r); if (await same(r.sha)) return; }
  // (named before it's there, so that one that was never finished is known about, and goes)
  const key = t.key = `${g.mine}${newId('f').slice(2)}`, mime = mimeOf(t.raw.mime); let sha: string; await keep(g, t); g.bytes += size;
  try {
    const first = await into(); whole(t, first); const o = await FILES.get(key).catch(lost); if (!o) throw new Off(SHORT); const second = await hashed((o as R2ObjectBody).body, size); whole(t, second); const third = await hashed(await ask(), size); whole(t, third);
    if (first.sha !== second.sha || first.sha !== third.sha) throw new Off('came across differently each time it was read'); sha = first.sha;
  } catch (e) { t.key = null; await keep(g, t); await letGo(g.c.env, [key], g.now); throw e; }
  // (or it was, and only that one reading was spoilt)
  if (await same(sha)) { await letGo(g.c.env, [key], g.now); return; }
  Object.assign(t, { state: 'copied', sha, size, error: null, tries: 0, at: g.now });
  const done = await together(g.db, [...rows(g, [t]), g.db.prepare(`INSERT INTO stored (key, account, who, size, mime, sha, made) SELECT key, ?1, ?1, ?5, ?6, ?7, ?8 FROM carried WHERE account = ?1 AND area = '${AREA}' AND ref = ?2 AND part = ?3 AND key = ?4 RETURNING key`).bind(g.me, t.ref, t.part, key, size, mime, sha, t.part ? t.raw.createdAt : t.raw.modifiedAt)]);
  // (they've gone meanwhile, and all that was theirs)
  if (!done.at(-1)!.results.length) { await letGo(g.c.env, [key], g.now); throw new Refused('not_found'); }
  async function into() {
    const body = await ask(), o = { httpMetadata: { contentType: mime } }; if (!size) { const r = await hashed(body, 0); await FILES.put(key, new Uint8Array(0), o).catch(lost); return r; }
    // (if R2 gives up it stops taking what it's sent, and nothing would ever say so to whoever's sending)
    const sized = new FixedLengthStream(size), put = FILES.put(key, sized.readable, o), to = sized.writable.getWriter(), off = put.then(() => new Promise<never>(() => {}), lost); off.catch(() => {}); to.closed.catch(() => {});
    try { const r = await hashed(body, size, (b) => Promise.race([to.write(b), off])); whole(t, r); await Promise.race([to.close(), off]); await put; return r; } catch (e) { to.abort(e).catch(() => {}); await put.catch(() => {}); throw e instanceof Off ? e : lost(); }
  }
}
const lost = (): never => { throw new Off('couldn’t be kept here', new Refused('busy')); };
/** Copies what's still to be, until it's had long enough. Null when nothing's left to try, and otherwise the seconds until there is. */
async function copy(g: Go): Promise<number | null> {
  const due = (t: Thing) => t.tries ? t.at + WAITS[t.tries]! : 0, all = () => [...g.all.values()].filter((t) => t.state === 'found' && !t.more.gone);
  // (those that have never gone wrong first, so that one that always does doesn't keep the rest waiting. More are added as their history is read)
  const now = all().filter((t) => due(t) <= g.now).sort((a, b) => a.tries - b.tries || a.at - b.at);
  for (const t of now) {
    if (g.files && (Date.now() - g.began > LONG || g.bytes >= MUCH || g.asks >= ASKS)) return 0; if (t.state !== 'found') continue; g.files++;
    // (one they've removed here isn't coming back, so there's nothing to copy it for)
    const main = g.all.get(at(t.ref))!, r = g.items.get(main.item); if (r?.owner === g.me && r.deleted !== null && r.version !== main.out) { const key = t.key; Object.assign(t, { state: 'here', key: null, out: null, error: null, tries: 0 }); t.here ??= 0; await keep(g, t); if (key) await letGo(g.c.env, [key], g.now); continue; }
    try { if (t.kind === 'file' && t.there > 1 && t.more.history !== t.there) for (const p of await history(g, t)) if (!now.includes(p)) now.push(p); await copyOne(g, t); } catch (e) {
      if (!(e instanceof Off)) throw e;
      // (it may be the older one that has gone, and not this file that's wrong: it's asked, and if it doesn't answer none of the file's own tries is used)
      if (e.then?.code === 'source_down' || e.say === SHORT) await page(g, null).catch((x: unknown) => { if (!(x instanceof Moved)) throw x; });
      Object.assign(t, { tries: t.tries + 1, error: e.say, at: g.now }); let by: Thing[] = [], keys: string[] = [];
      // (one they went on without stays behind as it was, and so do its earlier versions, which are nothing without it)
      if (t.tries >= TRIES) if (!t.more.behind) t.state = 'stuck'; else { by = t.part ? [] : partsOf(g, t.ref).filter((p) => p.more.behind); keys = by.flatMap((p) => p.key ?? []); for (const p of [t, ...by]) { Object.assign(p, { state: 'left', key: null }); delete p.more.behind; } }
      await keep(g, t, ...by); await letGo(g.c.env, keys, g.now); if (e.then) throw e.then;
    }
  }
  const left = all().map(due); return left.length ? Math.max(1, Math.ceil((Math.min(...left) - g.now) / 1000)) : null;
}

/* ---- 3 and 4. counted ---- */
const changedThere = async (g: Go) => (await page(g, null)).revision !== g.x.revision;
interface Sum { files: number; folders: number; versions: number; bytes: number }
const sum = (all: { kind: Thing['kind']; size: number }[]): Sum => ({ files: all.filter((t) => t.kind === 'file').length, folders: all.filter((t) => t.kind === 'folder').length, versions: all.filter((t) => t.kind === 'version').length, bytes: all.reduce((n, t) => n + t.size, 0) });
const equal = (a: Sum, b: Sum) => a.files === b.files && a.folders === b.folders && a.versions === b.versions && a.bytes === b.bytes;
/** How big R2 says each of these is: null for one that isn't there. It lists what was copied for them a thousand at a time; only the odd one from elsewhere is asked after by itself. */
async function sizes(g: Go, keys: string[]): Promise<Map<string, number | null>> {
  const out = new Map<string, number | null>(keys.map((k) => [k, null])), { FILES } = g.c.env, away = () => { throw new Refused('busy'); }; if (!keys.length) return out;
  for (let cursor: string | undefined; ;) { const l: R2Objects = await FILES.list({ prefix: g.mine, ...cursor ? { cursor } : {} }).catch(away); for (const o of l.objects) if (out.has(o.key)) out.set(o.key, o.size); if (!l.truncated) break; cursor = l.cursor; }
  for (const k of keys) if (!k.startsWith(g.mine)) out.set(k, (await FILES.head(k).catch(away))?.size ?? null); return out;
}
/** Both sides, by what they each say themselves. What doesn't agree is copied again. */
async function agree(g: Go): Promise<boolean> {
  const all = counts(g), files = all.filter((t) => t.state === 'copied' && t.kind !== 'folder'), { results } = await g.db.prepare('SELECT s.key, s.size FROM json_each(?1) w JOIN stored s ON s.key = w.value WHERE s.gone IS NULL').bind(JSON.stringify(files.map((t) => t.key))).all<{ key: string; size: number }>(), kept = new Map(results.map((r) => [r.key, r.size])), held = await sizes(g, files.map((t) => t.key!));
  const bad = files.filter((t) => kept.get(t.key!) !== t.raw.size || held.get(t.key!) !== t.raw.size);
  if (bad.length) { const keys = bad.map((t) => t.key!); for (const t of bad) Object.assign(t, { state: t.tries + 1 >= TRIES ? 'stuck' : 'found', key: null, sha: null, tries: t.tries + 1, error: SHORT, at: g.now }); await keep(g, ...bad); await letGo(g.c.env, keys, g.now); return false; }
  const there = sum(all.map((t) => ({ kind: t.kind, size: t.raw.size }))), here = sum(all.filter((t) => t.state === 'here' || t.state === 'copied').map((t) => ({ kind: t.kind, size: t.kind === 'folder' ? 0 : held.get(t.key!) ?? t.size }))); if (!equal(there, here)) return false;
  await mark(g, { state: 'checked', counted: JSON.stringify({ there, here }) }); return true;
}

/* ---- 5. put in place ---- */
const beside = (name: string) => { const dot = name.lastIndexOf('.'), cut = dot > 0 && name.length - dot <= 12 ? dot : name.length; return fileName(`${name.slice(0, Math.min(cut, 160))} (${FROM})${name.slice(cut)}`); };
const titled = (t: Thing) => { const name = fileName(t.raw.name ?? ''); return t.item === itemOf(t.ref) ? name : beside(name); };
/** The row it is here, before anyone does anything to it. */
function rowOf(g: Go, t: Thing, folder: string | undefined): Row {
  const file = t.kind === 'file' ? { file: t.key, mime: mimeOf(t.raw.mime), size: t.raw.size } : {}, base = { type: 'document' as const, space: g.me, owner: g.me, source: 'inflite', ref: null, sealed: 0, readonly: 0, starts: null, ends: null, all_day: null, all_day_until: null, repeats: 0, links: '[]', because: null, mark: null, chip: null, version: 1, seq: 0, deleted: null, gone: null };
  return settled({ ...base, id: t.item, title: titled(t), data: JSON.stringify({ kind: t.kind, ...file, ...folder ? { folder } : {} }), created: t.raw.createdAt, updated: t.raw.modifiedAt });
}
/** The folder something goes in, if it's here for it: `coming` are those in the same batch. One they've removed or shared isn't, and then it's in the Library itself. */
function placeOf(g: Go, t: Thing, coming?: ReadonlyMap<string, number>): string | undefined {
  const p = t.raw.parentId ? g.all.get(at(t.raw.parentId)) : undefined; if (!p || p.kind !== 'folder') return undefined; if (coming?.has(p.item)) return p.item;
  const r = g.items.get(p.item); return live(r) && r.space === g.me && dataOf<'document'>(r).kind === 'folder' ? p.item : undefined;
}
/** The folders something here is in, from the inside out. */
const above = async (g: Go, id: string) => (await g.db.prepare(`WITH RECURSIVE up(id, deep) AS (SELECT ?1, 1 UNION ALL SELECT json_extract(i.data, '$.folder'), deep + 1 FROM up JOIN items i ON i.id = up.id WHERE deep <= ${DEEP} AND i.type = 'document' AND json_extract(i.data, '$.folder') IS NOT NULL) SELECT id FROM up ORDER BY deep`).bind(id).all<{ id: string }>()).results.map((r) => r.id);
const depth = (g: Go, t: Thing) => { let n = 1; for (let up = t.raw.parentId; up && n <= DEEP; up = g.all.get(at(up))?.raw.parentId) n++; return n; };
/** Earlier versions, put with the item they're of. */
const versions = (g: Go, parts: Thing[], item: string) => parts.length ? [g.db.prepare(`INSERT INTO versions (id, item, key, at) SELECT json_extract(w.value, '$[0]'), i.id, json_extract(w.value, '$[1]'), json_extract(w.value, '$[2]') FROM json_each(?1) w JOIN items i ON i.id = ?2 AND i.deleted IS NULL AND i.space = ?3 WHERE json_extract(i.data, '$.file') IS NOT json_extract(w.value, '$[1]') ON CONFLICT (item, key) DO UPDATE SET at = excluded.at`).bind(JSON.stringify([...parts].sort((a, b) => a.there - b.there).map((p) => [newId('ver'), p.key, p.raw.modifiedAt])), item, g.me)] : [];
const pin = (g: Go, item: string, when: number) => g.db.prepare("INSERT OR IGNORE INTO pins (account, item, at) SELECT ?1, ?2, ?3 WHERE (SELECT count(*) FROM pins p JOIN items i ON i.id = p.item WHERE p.account = ?1 AND i.deleted IS NULL) < 100").bind(g.me, item, when);
const been = (t: Thing, here: number, fresh = false) => { Object.assign(t, { state: 'here', here, out: null, error: null, tries: 0 }); delete t.more.was; delete t.more.behind; if (fresh) t.more.fresh = true; };

/** Everything that's copied and isn't here yet, folders first. Whatever has an id here already is looked at, not written over: somebody may have done something to it. */
async function place(g: Go): Promise<void> {
  const ready = mains(g).filter((t) => t.state === 'copied' && !t.more.gone), order = (t: Thing) => t.kind === 'folder' ? depth(g, t) : DEEP + 1, first = ready.filter((t) => t.here === null).sort((a, b) => order(a) - order(b));
  await met(g, first.filter((t) => t.kind === 'file' && t.item === itemOf(t.ref) && !partsOf(g, t.ref).length)); await own(g, first.filter((t) => t.kind === 'file' && t.more.behind && t.item === itemOf(t.ref))); for (let i = 0; i < first.length; i += LOT) await lot(g, first.slice(i, i + LOT));
  for (const t of ready.filter((x) => x.here !== null).sort((a, b) => order(a) - order(b))) await newer(g, t);
  // (versions that came by themselves, for a file that's here)
  for (const t of mains(g)) { const parts = t.kind === 'file' && t.state === 'here' ? partsOf(g, t.ref).filter((p) => p.state === 'copied' && !p.more.gone) : []; if (parts.length) await attached(g, t, parts, t.item); }
}
/** One that a device of theirs has sent here already, by itself, is that one: it's theirs as it is, so nothing from there is written over it. Each is only one of them. */
async function met(g: Go, some: Thing[]): Promise<void> {
  const sent = some.length ? await sentHere(g.db, g.me) : [];
  for (const t of sent.length ? some : []) for (const s of sent) if (s.size === t.size && s.name === fileName(t.raw.name ?? '') && [t.raw.parentId && g.all.get(at(t.raw.parentId))?.item || null, placeOf(g, t) ?? null].includes(s.folder) && await inside(g, s.key) === t.sha) { t.item = s.item; sent.splice(sent.indexOf(s), 1); break; }
}
/** One that stayed behind, and that they've since put in themselves, is that one, wherever they've put it: it isn't here twice, and theirs is as it is. */
async function own(g: Go, some: Thing[]): Promise<void> {
  for (const t of some) {
    const { results } = await g.db.prepare(`SELECT i.id, s.key, s.sha FROM stored s JOIN items i ON json_extract(i.data, '$.file') = s.key AND i.type = 'document' WHERE s.account = ?1 AND s.gone IS NULL AND s.size = ?2 AND i.owner = ?1 AND i.deleted IS NULL AND i.title = ?3 AND NOT EXISTS (SELECT 1 FROM carried c WHERE c.account = ?1 AND c.area = '${AREA}' AND c.item = i.id) ORDER BY i.created, i.id`).bind(g.me, t.size, fileName(t.raw.name ?? '')).all<{ id: string; key: string; sha: string | null }>();
    for (const r of results) if ((r.sha ?? await inside(g, r.key)) === t.sha) { t.item = r.id; const parts = partsOf(g, t.ref); for (const p of parts) p.item = r.id; await keep(g, t, ...parts); break; }
  }
}
const inside = (g: Go, key: string) => shaOf(g.c.env, key).catch(() => { throw new Refused('busy'); });
/** Which of what's kept of a file is the very same as what's new there: it was sent here from a device as well, or they've put it in themselves. */
async function kept(g: Go, t: Thing, r: Row): Promise<string | null> {
  const { results } = await g.db.prepare('SELECT key, sha FROM stored WHERE gone IS NULL AND size = ?1 AND key <> ?2 AND (key = ?3 OR key IN (SELECT key FROM versions WHERE item = ?4))').bind(t.size, t.key, fileIn(r), r.id).all<{ key: string; sha: string | null }>();
  for (const s of results) if ((s.sha ?? await inside(g, s.key)) === t.sha) return s.key; return null;
}
async function lot(g: Go, some: Thing[]): Promise<void> {
  for (let turn = 0; ; turn++) {
    await looked(g, [...new Set(some.flatMap((t) => { const p = t.raw.parentId ? g.all.get(at(t.raw.parentId)) : undefined; return p ? [t.item, p.item] : [t.item]; }))]);
    const writes: Write[] = [], also: D1PreparedStatement[] = [still(g)], now: Thing[] = [], drop: string[] = [], coming = new Map<string, number>(), copyOf = (t: Thing): Thing => ({ ...t, more: { ...t.more } });
    for (const old of some) {
      const t = copyOf(old), r = g.items.get(t.item), parts = partsOf(g, t.ref).filter((p) => p.state === 'copied').map(copyOf); now.push(t, ...parts);
      // (somebody else's: ids are theirs to choose, so it's no word of who has this one, and nothing of theirs is looked at or added to)
      if (r && r.owner !== g.me) { for (const x of [t, ...parts]) { if (x.key) drop.push(x.key); Object.assign(x, { state: 'left', key: null, error: TAKEN }); } continue; }
      if (r && r.deleted !== null && r.version !== t.out) { drop.push(...[t, ...parts].flatMap((x) => x.key ?? [])); for (const x of [t, ...parts]) { been(x, 0); x.key = null; } continue; }
      let folder = placeOf(g, t, coming), deep = 1;
      // (what they've done with the folder it goes in may have put that too far down already, or inside this one)
      if (folder && t.kind === 'folder') { const up = coming.has(folder) ? null : await above(g, folder); deep = (up ? up.length : coming.get(folder)!) + 1; if (deep > DEEP || up?.includes(t.item)) { folder = undefined; deep = 1; } }
      const row = rowOf(g, t, folder); for (const p of parts) been(p, 1, true);
      if (live(r)) { const key = fileIn(r); if (key !== t.key) { if (t.key) drop.push(t.key); Object.assign(t, { key, sha: null }); } been(t, contentOf(r) === contentOf(row) ? r.version : 0); for (const p of parts) delete p.more.fresh; if (r.space !== g.me) { drop.push(...apart(parts)); continue; } also.push(...versions(g, parts, t.item)); continue; }
      const next = r ? { ...row, version: r.version + 1 } : row, empty = !r || r.data !== row.data; if (r && fileIn(r) !== t.key) drop.push(...[fileIn(r)].filter((k) => k !== null)); writes.push({ was: r ?? null, now: next }); been(t, next.version, true); if (t.kind === 'folder') coming.set(t.item, deep);
      also.push(...versions(g, parts, t.item)); if (t.raw.favourite && empty) also.push(pin(g, t.item, t.raw.modifiedAt));
    }
    also.push(...rows(g, now)); if (g.x.state === 'checked') also.push(crossed(g.db, g.me, AREA, { switched: g.now }));
    let seqs: Map<string, number>; try { seqs = await commit(g.db, writes, also); } catch (e) { if (!(e instanceof Stale)) throw e; if (turn >= 4) throw new Refused('busy'); continue; }
    if (g.x.state === 'checked') g.x.switched = g.now; for (const t of now) hold(g, t); for (const w of writes) g.items.set(w.now.id, w.now); for (const [space, seq] of seqs) g.c.touch(space, 'items', seq); await letGo(g.c.env, drop, g.now); return;
  }
}
/** Whose doing it is that something comes: theirs while they're moving, and the older one's for what comes by itself after that. */
const doing = (g: Go) => g.x.state === 'on' ? { by: 'connector', who: OLDER } as const : { by: 'you', who: g.c.actor.name } as const;
/** Something that's here already, and has changed there. If nobody has touched it here it's as it is there; if they have, theirs stays, and other bytes go beside it. */
async function newer(g: Go, t: Thing): Promise<void> {
  const was = t.more.was, parts = partsOf(g, t.ref).filter((p) => p.state === 'copied' && !p.more.gone), swap = t.kind === 'file' && t.key !== was?.key, star = !!t.raw.favourite, stars = () => star === !!was?.raw.favourite ? [] : star ? [pin(g, t.item, g.now)] : [g.db.prepare('DELETE FROM pins WHERE account = ?1 AND item = ?2').bind(g.me, t.item)];
  for (let turn = 0; ; turn++) {
    await looked(g, [t.item, ...t.raw.parentId ? [g.all.get(at(t.raw.parentId))?.item ?? ''] : []]); const r = g.items.get(t.item);
    if (!live(r)) { const drop = [t, ...parts].flatMap((x) => x.key && x.key !== was?.key ? [x.key] : []); for (const x of [t, ...parts]) { been(x, x.here ?? 0); x.key = x === t ? was?.key ?? null : null; } if (was) t.more.was = was; await keep(g, t, ...parts); await letGo(g.c.env, drop, g.now); return; }
    const d = dataOf<'document'>(r), like = rowOf(g, t, placeOf(g, t)), to = dataOf<'document'>(like), want = (folder: string | undefined): Row => { const { folder: _, ...rest } = d; return { ...r, title: like.title, data: JSON.stringify({ ...rest, ...swap ? { file: to.file, mime: to.mime, size: to.size } : {}, ...folder ? { folder } : {} }) }; };
    // (written, and stopped before it could be written down: it's one on, and has what was new there. Anything else that's been done to it is theirs, and first of all where they've put it: once others can open it, nothing from there is ever written over it)
    const named = !was || titled({ ...t, raw: was.raw }) !== like.title, is = (folder: string | undefined) => contentOf(settled(want(folder))) === contentOf(r), ours = r.space === g.me && r.version === t.here! + 1 && ((swap || named) && is(d.folder) || (swap || named || t.raw.parentId !== was.raw.parentId) && is(to.folder));
    if (r.version !== t.here && !ours) {
      if (!swap) { been(t, t.here!); await keep(g, t); return; }
      const same = await kept(g, t, r); if (same) { const own = t.key!; been(t, t.here!); t.key = same; await keep(g, t); await letGo(g.c.env, [own], g.now); if (parts.length) await attached(g, t, parts, t.item); return; }
      const item = `${itemOf(t.ref)}_${t.there}`, next: Thing = { ...t, item, more: { ...t.more } }, at0 = d.folder ? (await findAll(g.db, [d.folder])).get(d.folder) : undefined, row = rowOf(g, next, live(at0) && at0.space === g.me ? d.folder : undefined); been(next, 1, true);
      // (the one put aside there may be the very one that's here, or an earlier version of it)
      const own = parts.filter((p) => p.key === was?.key), rest = parts.filter((p) => p.key !== was?.key); for (const p of own) been(p, 1); for (const p of rest) { been(p, 1, true); p.item = item; }
      try { const seqs = await commit(g.db, [{ was: null, now: row }], [still(g), ...rows(g, [next, ...parts]), ...versions(g, rest, item)]); for (const [space, seq] of seqs) g.c.touch(space, 'items', seq); } catch (e) { if (!(e instanceof Stale)) throw e; for (const p of parts) Object.assign(p, { state: 'copied', here: null }); if (turn >= 4) throw new Refused('busy'); continue; }
      g.items.set(item, row); hold(g, next); return;
    }
    let done: Row | null = r;
    if (r.version === t.here) for (const folder of new Set([to.folder, d.folder])) {
      const now = settled(want(folder)); if (contentOf(now) === contentOf(r)) break; const verb = swap ? 'Brought a newer' : 'Brought a change to';
      try { done = (await write(g.c, r, now, { ...doing(g), say: `${verb} “${clip(now.title, 80)}” ${FROM}` })).row; break; } catch (e) {
        // (it can't go in that folder, because of what they've done with either here: it stays where it is)
        if (!(e instanceof Refused)) throw e; if (e.code === 'changed_elsewhere') { done = null; break; } if (e.extra.field !== 'data.folder' || folder === d.folder) throw e;
      }
    }
    if (!done) { if (turn >= 4) throw new Refused('busy'); continue; }
    g.items.set(t.item, done); const dead = t.more.dead, keys = !swap && t.key && t.key !== was?.key ? [t.key] : []; been(t, done.version, g.x.state !== 'on'); delete t.more.dead;
    await together(g.db, [...rows(g, [t]), ...stars(), ...dead ? [g.db.prepare('DELETE FROM versions WHERE item = ?1 AND key = ?2').bind(t.item, dead)] : []]); await letGo(g.c.env, [...keys, ...dead ? [dead] : []], g.now); if (parts.length) await attached(g, t, parts, t.item); return;
  }
}
/** Versions of a file they've put where others can open it: what it said there is still only theirs, so they aren't put with it. Gives back the keys to let go of. */
const apart = (parts: Thing[]): string[] => { const keys = parts.flatMap((p) => p.key ?? []); for (const p of parts) Object.assign(p, { state: 'left', key: null, error: SHARED }); return keys; };
/** Versions for a file that's here, and no more of them than are kept. */
async function attached(g: Go, t: Thing, parts: Thing[], item: string): Promise<void> {
  const r = g.items.get(item); if (!live(r)) { const drop = parts.flatMap((p) => p.key ?? []); for (const p of parts) { been(p, 0); p.key = null; } await keep(g, ...parts); await letGo(g.c.env, drop, g.now); return; }
  if (r.space !== g.me) { const drop = apart(parts); await keep(g, ...parts); await letGo(g.c.env, drop, g.now); return; }
  for (const p of parts) been(p, 1); await together(g.db, [...versions(g, parts, t.item), ...rows(g, parts)]);
  const { results } = await g.db.prepare(`DELETE FROM versions WHERE id IN (SELECT id FROM versions WHERE item = ?1 ORDER BY at DESC, id DESC LIMIT -1 OFFSET ${VERSIONS}) RETURNING key`).bind(item).all<{ key: string }>(); await letGo(g.c.env, results.map((r) => r.key), g.now);
}

/* ---- 6. looked at again ---- */
/** Whether everything just put in place can be opened. What can't is put in place again, or copied again, and named. */
async function proved(g: Go): Promise<string[]> {
  const all = [...g.all.values()].filter((t) => t.more.fresh); if (!all.length) return []; const own = all.filter((t) => !t.part), short: Thing[] = [], drop: string[] = [], undo: D1PreparedStatement[] = [];
  await looked(g, [...new Set(all.map((t) => t.item))]); const held = await sizes(g, all.flatMap((t) => t.key ?? [])), { results } = await g.db.prepare('SELECT v.item, v.key FROM json_each(?1) w JOIN versions v ON v.item = w.value').bind(JSON.stringify([...new Set(all.filter((t) => t.part).map((t) => t.item))])).all<{ item: string; key: string }>(), has = new Set(results.map((r) => `${r.item} ${r.key}`));
  const touched = (t: Thing) => { const r = g.items.get(t.item), m = g.all.get(at(t.ref))!; return live(r) && r.version !== m.here; }, again = (t: Thing) => { short.push(t); Object.assign(t, { state: 'copied', here: null, error: null }); delete t.more.fresh; };
  for (const t of own) {
    const r = g.items.get(t.item); if (!live(r)) { again(t); for (const p of partsOf(g, t.ref)) if (p.more.fresh) again(p); continue; }
    if (t.kind === 'folder' || touched(t)) continue; if (fileIn(r) !== t.key) { again(t); continue; }
    if (held.get(t.key!) !== t.raw.size) { short.push(t); t.more.was = { there: t.there, key: t.key, sha: null, size: t.size, raw: t.raw }; t.more.dead = t.key!; delete t.more.fresh; Object.assign(t, { state: 'found', key: null, sha: null }); }
  }
  for (const p of all) if (p.part && p.more.fresh && !touched(p)) {
    if (!has.has(`${p.item} ${p.key}`)) again(p); else if (held.get(p.key!) !== p.raw.size) { short.push(p); drop.push(p.key!); undo.push(g.db.prepare('DELETE FROM versions WHERE item = ?1 AND key = ?2').bind(p.item, p.key)); delete p.more.fresh; Object.assign(p, { state: 'found', key: null, sha: null, here: null }); }
  }
  if (!short.length) return []; const say = `${called(g, short[0]!)}${short.length > 1 ? ` and ${short.length - 1} more` : ''} can’t be opened here yet.`;
  Object.assign(g.x, { error: say, ...g.x.state === 'on' || !short.some((t) => t.state === 'found') ? {} : { state: 'copying' } }); await together(g.db, [...rows(g, short), ...undo, crossed(g.db, g.me, AREA, { error: say, state: g.x.state })]); await letGo(g.c.env, drop, g.now); return [say];
}
/** It's here: said once, for all that came. */
async function finished(g: Go): Promise<void> {
  const came = [...g.all.values()].filter((t) => t.more.fresh), n = sum(came), all = counts(g), side = sum(all), first = g.x.state !== 'on', { by, who } = doing(g); for (const t of came) delete t.more.fresh;
  const what = [n.files && count(n.files, 'file'), n.folders && count(n.folders, 'folder')].filter((s) => typeof s === 'string'); if (!first && !came.length) return;
  const o = { state: 'on' as const, ...first ? { switched: g.now } : {}, counted: JSON.stringify({ there: side, here: side }), error: null, tries: 0 }; Object.assign(g.x, o);
  await commit(g.db, [], [...rows(g, came), crossed(g.db, g.me, AREA, o), ...what.length ? journalled(g.db, [said(g.c, g.me, `Brought ${listOf(what)} ${FROM}`, by, who)]) : []]); g.c.touch(g.me);
  const text = came.flatMap((t) => t.kind === 'file' ? g.items.get(t.item) ?? [] : []).filter(live).slice(0, 40); g.c.later((async () => { for (const r of text) await readInside(g.c.env, r); })());
}

/* ---- the whole way ---- */
/** What they've done with what's in the Bin decides what becomes of it, once they've gone back and are coming again, or if it changed there meanwhile. */
async function resumed(g: Go): Promise<void> {
  const changed: Thing[] = [];
  for (const t of mains(g)) if (t.out === null) {
    // (put back by them, and there's something newer there that it didn't get while it was in the Bin)
    if (t.state === 'here' && t.more.was && !t.more.gone && live(g.items.get(t.item))) { Object.assign(t, t.kind === 'folder' ? { state: 'copied' } : { state: 'found', key: null, sha: null, tries: 0 }); changed.push(t); }
  } else {
    const r = g.items.get(t.item); if (r && r.deleted !== null && r.version === t.out) continue; const parts = partsOf(g, t.ref);
    // (put back by them: as it was, unless they've done something else to it. Or put back and removed again, which is their last word)
    if (live(r)) { const key = fileIn(r); if (key !== t.key) Object.assign(t, { key, sha: null }); been(t, r.version === t.out + 1 ? r.version : 0); for (const p of parts) if (p.key) been(p, 1); else p.out = null; } else for (const x of [t, ...parts]) if (r) been(x, 0); else x.out = null; changed.push(t, ...parts);
  }
  if (changed.length) await keep(g, ...changed);
}
/** What they went on without, a day after it was last tried: a file and its earlier versions together, or a version of one that's here. It's tried once, and stays named until it has come. */
function behind(g: Go): Thing[] {
  const due = (t: Thing) => t.state === 'left' && !t.more.gone && !refusal(t) && t.at + DAY <= g.now, all = mains(g).flatMap((t) => due(t) ? [t, ...partsOf(g, t.ref).filter((p) => p.state === 'left' && !p.more.gone && !refusal(p))] : t.state === 'here' && !removed(g, t) ? partsOf(g, t.ref).filter(due) : []);
  for (const t of all) t.more.behind = true; return all;
}
async function steps(g: Go): Promise<Answer> {
  const { x } = g, { to, without } = g.c.body, stuck = () => [...g.all.values()].filter((t) => t.state === 'stuck' && !t.more.gone);
  // (asked again after it said what's stuck, it tries those again. Once the rest is here, it tries them once a day)
  const again = x.state === 'on' ? [...stuck().filter((t) => t.at + DAY <= g.now), ...behind(g)] : x.error === STUCK && !without ? stuck() : []; for (const t of again) Object.assign(t, { state: 'found', tries: x.state === 'on' ? TRIES - 1 : 0, at: x.state === 'on' ? 0 : t.at }); if (again.length) await keep(g, ...again); if (x.state !== 'on' && x.error === STUCK) await mark(g, { error: null });
  for (let round = 0; ; round++) try {
    if (round > 5) return answer(g, 60); let next: number | null = null;
    if (!(x.state === 'checked' && x.switched !== null)) {
      await look(g); next = await copy(g);
      if (x.state !== 'on') {
        // (one that couldn't be had may have changed there: then there's no need to wait)
        if (next !== null) { if (next > 0 && await changedThere(g)) continue; return answer(g, next); }
        if (stuck().length) { if (!without) { await mark(g, { error: STUCK }); return answer(g, null); } const all = stuck(), refs = new Set(all.filter((t) => !t.part).map((t) => t.ref)), left = [...g.all.values()].filter((t) => all.includes(t) || refs.has(t.ref) && t.part), keys = left.flatMap((t) => t.key ?? []); for (const t of left) Object.assign(t, { state: 'left', key: null }); await keep(g, ...left); await letGo(g.c.env, keys, g.now); }
        if (!await agree(g)) continue; if (to === 'copy') return answer(g, null); if (await changedThere(g)) continue;
      }
    }
    await place(g); const short = await proved(g); if (short.length) return answer(g, 5, short); await finished(g); return answer(g, next);
  } catch (e) { if (!(e instanceof Moved)) throw e; }
}
const STUCK = 'stuck';
async function across(c: C): Promise<Answer> {
  const { x } = await begun(c.env.DB, c.actor.account, AREA, +c.now), g = await loaded(c, x);
  try { await resumed(g); const a = await steps(g); if (x.tries) await mark(g, { tries: 0, ...x.error === STUCK ? {} : { error: null } }); return a; } catch (e) {
    // (nobody signed in there, or it's away: asked again after a while, and after longer each time)
    if (e instanceof Stale) e = new Refused('busy'); throw e instanceof Refused ? await refused(g.db, x, AREA, e) : e;
  }
}

/* ---- going back ---- */
/** Nothing had been seen of it yet: what was copied goes. After that, what's as it came goes to the Bin, from where it can come again; and what they've changed stays. */
async function back(c: C): Promise<Answer> {
  const x = await crossingOf(c.env.DB, c.actor.account, AREA); if (!x) return NONE; const g = await loaded(c, x); if (x.state === 'back') return answer(g, null);
  const drop: string[] = [], undone: Thing[] = [];
  for (const t of g.all.values()) { if (t.state === 'here' && !t.more.fresh) continue; const key = t.key; if (t.state !== 'here') if (t.here !== null) { reverted(t); if (key && key !== t.key) drop.push(key); } else { Object.assign(t, { state: 'found', error: null, tries: 0, key: null }); if (t.kind === 'folder') t.state = 'copied'; if (key) drop.push(key); t.more = t.more.gone ? { gone: true } : {}; } delete t.more.fresh; undone.push(t); }
  if (undone.length) await keep(g, ...undone); await letGo(c.env, drop, g.now); let went: Thing[] = [];
  for (let turn = 0; ; turn++) try { went = [...went, ...await binned(g)]; break; } catch (e) { if (!(e instanceof Stale)) throw e; if (turn >= 4) throw new Refused('busy'); await looked(g, mains(g).map((t) => t.item)); }
  const n = sum(went), what = listOf([n.files && count(n.files, 'file'), n.folders && count(n.folders, 'folder')].filter((s) => typeof s === 'string')), stay = mains(g).filter((t) => t.kind === 'file' && t.state === 'here' && !removed(g, t)).length, o = { state: 'back' as const, revision: null, counted: null, error: null, tries: 0, switched: null }; Object.assign(x, o);
  await together(g.db, [crossed(g.db, g.me, AREA, o), ...what || stay ? journalled(g.db, [said(c, g.me, `Went back to the older InFlite for files.${what ? ` ${what} ${n.files + n.folders === 1 ? 'is' : 'are'} in the Bin.` : ''}${stay ? ` ${count(stay, 'file')} stayed here.` : ''}`, 'you', c.actor.name)]) : []]); c.touch(g.me); return answer(g, null);
}
const NONE: Answer = { state: 'back', parts: [['files', 'Files'], ['folders', 'Folders'], ['versions', 'Earlier versions']].map(([id, name]) => ({ id: id!, name: name!, there: 0, here: 0 })), stuck: 0, left: [], next: null };
/** Puts what nobody has touched in the Bin, all at one time so that a folder's there with what was in it. A folder that anything's left in stays; and so does what isn't there to go back to. */
async function binned(g: Go): Promise<Thing[]> {
  const as = (t: Thing) => { const r = g.items.get(t.item); return live(r) && r.version === t.here && r.space === g.me && !t.more.gone ? r : null; }, going = new Map(mains(g).filter((t) => t.state === 'here' && as(t)).map((t) => [t.item, t]));
  for (let more = true; more;) {
    more = false; const folders = [...going.values()].filter((t) => t.kind === 'folder').map((t) => t.item); if (!folders.length) break;
    const { results } = await g.db.prepare("SELECT i.id, json_extract(i.data, '$.folder') AS folder FROM json_each(?1) w JOIN items i ON i.type = 'document' AND json_extract(i.data, '$.folder') = +w.value WHERE i.deleted IS NULL").bind(JSON.stringify(folders)).all<{ id: string; folder: string }>();
    for (const r of results) if (!going.has(r.id) && going.delete(r.folder)) more = true;
  }
  // (from the inside out: stopped part way, there's never a folder gone from around something)
  const all = [...going.values()].sort((a, b) => (b.kind === 'folder' ? depth(g, b) : DEEP + 1) - (a.kind === 'folder' ? depth(g, a) : DEEP + 1));
  for (let i = 0; i < all.length; i += LOT) {
    const writes: Write[] = [], now: Thing[] = []; for (const t of all.slice(i, i + LOT)) { const was = as(t)!, r: Row = { ...was, version: was.version + 1, updated: g.now, deleted: g.now, gone: null, because: null }; writes.push({ was, now: r }); for (const x of [t, ...partsOf(g, t.ref).filter((p) => p.state === 'here' && p.key && p.item === t.item)]) now.push({ ...x, state: 'copied', out: r.version, here: null }); }
    const seqs = await commit(g.db, writes, [still(g), ...rows(g, now, true)]); for (const [space, seq] of seqs) g.c.touch(space, 'items', seq); for (const w of writes) g.items.set(w.now.id, w.now); for (const t of now) hold(g, t);
  }
  return all;
}

export const files: Mover = async (c) => {
  const { DB } = c.env, me = c.actor.account; if (c.body.to !== 'back') askable(c.env, c.actor);
  const done = await alone(c.env, me, AREA, +c.now, () => c.body.to === 'back' ? back(c) : across(c)); if (done) return done;
  // (somebody else is at it this moment)
  const x = await crossingOf(DB, me, AREA); return x ? answer(await loaded(c, x), 20) : { ...NONE, state: 'copying', next: 20 };
};
