// What the first generation's Mail has, as it keeps it. Here it's only ever read: ./back.ts alone writes there.
import { become, sentThere, type Findings, type Kind, type OldFile, type OldMessage } from './map.ts';

export interface Older { db: D1Database; files: R2Bucket }
/** The one arrangement of its tables this knows. */
const SCHEMA = '16';
export const OTHER = 'The older InFlite has changed. This needs a new release.';
/** Its own mark of its last change, and whether it's still as this knows it. */
export async function stampOf(o: Older): Promise<{ stamp: string; known: boolean }> {
  const { results } = await o.db.prepare("SELECT k, v FROM meta WHERE k IN ('v', 'schema')").all<{ k: string; v: string }>(), of = (k: string) => results.find((r) => r.k === k)?.v ?? ''; return { stamp: of('v') || '0', known: of('schema') === SCHEMA };
}

type Old = Record<string, string | number | null>;
/** One thing there: what it's called, what says whether it has changed, and, for one with nothing in storage, what it becomes. */
export interface Thing { ref: string; mark: string; raw: string | null }
const LOT = 500, UP = ['LIMIT', LOT].join(' ');
// (a hidden finding isn't brought; nor is one date of a hidden repeat. What an occasion was sent by is its repeat's sender)
const FROM: Record<Exclude<Kind, 'message' | 'draft'>, { sql: string; ref: (r: Old) => string }> = {
  person: { sql: 'SELECT rowid AS n_, * FROM contacts WHERE rowid > ?1', ref: (r) => String(r.email) }, address: { sql: 'SELECT rowid AS n_, * FROM addresses WHERE rowid > ?1', ref: (r) => String(r.email) },
  setting: { sql: "SELECT rowid AS n_, k, v FROM meta WHERE rowid > ?1 AND k IN ('signature', 'catchall')", ref: (r) => String(r.k) }, rule: { sql: 'SELECT rowid AS n_, * FROM sender_rules WHERE rowid > ?1', ref: (r) => String(r.email) },
  booking: { sql: 'SELECT rowid AS n_, * FROM spots WHERE rowid > ?1 AND hidden = 0', ref: (r) => String(r.id) }, occasion: { sql: 'SELECT o.rowid AS n_, o.*, s.sender FROM spot_occ o JOIN spots s ON s.id = o.series_id AND s.hidden = 0 WHERE o.rowid > ?1', ref: (r) => `${r.series_id}|${r.rid}` },
  parcel: { sql: 'SELECT rowid AS n_, * FROM parcels WHERE rowid > ?1 AND hidden = 0', ref: (r) => String(r.id) }, bill: { sql: 'SELECT rowid AS n_, * FROM bills WHERE rowid > ?1 AND hidden = 0', ref: (r) => String(r.id) },
  paid: { sql: 'SELECT rowid AS n_, * FROM bill_history WHERE rowid > ?1', ref: (r) => `${r.sender_key}|${r.at}` }, misread: { sql: 'SELECT rowid AS n_, * FROM spot_wrong WHERE rowid > ?1', ref: (r) => `${r.sender}|${r.kind}` },
  chase: { sql: 'SELECT rowid AS n_, * FROM mail_followups WHERE rowid > ?1', ref: (r) => String(r.thread_id) },
};
export const KINDS = ['message', 'draft', ...Object.keys(FROM)] as Kind[];
/** The files of some of its messages, in the order they came. */
export async function filesThere(o: Older, ids: string[]): Promise<Map<string, OldFile[]>> {
  const by = new Map<string, OldFile[]>(ids.map((i) => [i, []])); for (const f of (await o.db.prepare('SELECT * FROM attachments WHERE message_id IN (SELECT value FROM json_each(?1)) ORDER BY rowid').bind(JSON.stringify(ids)).all<OldFile>()).results) by.get(f.message_id)?.push(f); return by;
}
export const markOf = (m: OldMessage, files: OldFile[]) => JSON.stringify([m, files]);
/** Everything there, a page at a time. */
export async function* allThere(o: Older): AsyncGenerator<{ kind: Kind; things: Thing[] }> {
  for (let n = 0; ;) {
    const { results } = await o.db.prepare(`SELECT rowid AS n_, * FROM messages WHERE rowid > ?1 ORDER BY rowid ${UP}`).bind(n).all<OldMessage & { n_: number }>(); if (!results.length) break; n = results.at(-1)!.n_;
    const files = await filesThere(o, results.map((m) => m.id)), said = results.map(({ n_: _, ...m }) => ({ kind: (m.folder === 'drafts' ? 'draft' : 'message') as Kind, ref: m.id, mark: markOf(m, files.get(m.id)!), raw: null }));
    for (const kind of ['message', 'draft'] as const) { const things = said.filter((s) => s.kind === kind); if (things.length) yield { kind, things }; } if (results.length < LOT) break;
  }
  for (const [k, { sql, ref }] of Object.entries(FROM)) for (let n = 0; ;) {
    const { results } = await o.db.prepare(`${sql} ORDER BY n_ ${UP}`).bind(n).all<Old>(); if (!results.length) break; n = results.at(-1)!.n_ as number; const kind = k as keyof typeof FROM;
    const things = results.flatMap((r) => { const row = become[kind](r), raw = row && JSON.stringify(row); return raw ? [{ ref: ref(r), mark: raw, raw }] : []; }); if (things.length) yield { kind, things }; if (results.length < LOT) break;
  }
}
/** What it has found, hidden or not, as it would be here: for what each is called. */
export async function findingsThere(o: Older): Promise<Findings> {
  const [spots, occ, parcels, bills] = await Promise.all(['SELECT * FROM spots', 'SELECT o.*, s.sender FROM spot_occ o JOIN spots s ON s.id = o.series_id', 'SELECT * FROM parcels', 'SELECT * FROM bills'].map((q) => o.db.prepare(q).all<Old>())), as = (k: keyof typeof FROM, r: { results: Old[] }) => r.results.flatMap((x) => { const row = become[k](x); return row ? [row] : []; });
  return { bookings: as('booking', spots!), occasions: as('occasion', occ!), parcels: as('parcel', parcels!), bills: as('bill', bills!) };
}
export async function messageThere(o: Older, id: string): Promise<{ m: OldMessage; files: OldFile[] } | null> { const m = await o.db.prepare('SELECT * FROM messages WHERE id = ?1').bind(id).first<OldMessage>(); return m && { m, files: (await filesThere(o, [id])).get(id)! }; }
/** All that's stored under a name, and how big each is. (A stand-in for storage gives it all at once, with no place to go on from.) */
export async function stored(b: R2Bucket, prefix: string): Promise<Map<string, number>> {
  const all = new Map<string, number>(); for (let cursor: string | undefined; ;) { const l = await b.list({ prefix, limit: 1000, ...(cursor ? { cursor } : {}) }); for (const x of l.objects) all.set(x.key, x.size); if (!l.truncated || !l.cursor) return all; cursor = l.cursor; }
}
/** How many messages it has kept and not read in yet. */
export const unreadThere = async (o: Older, given: ReadonlySet<string>) => (await o.files.list({ prefix: 'pending/', limit: 1000 })).objects.filter((x) => !given.has(x.key.slice(8))).length;
/** How many devices it still tells itself. */
export const loudThere = async (o: Older) => (await o.db.prepare('SELECT count(*) AS n FROM push_subs').first<number>('n')) ?? 0;

/** What it holds, counted from its tables and its storage and nothing else. `but`: messages and drafts that aren't counted. */
export interface Tally { conversations: number; inbox: number; archive: number; bin: number; sent: number; drafts: number; files: number; filed: number; originals: number; originally: number; addresses: number; people: number; rules: number; chases: number; bookings: number; parcels: number; bills: number }
export async function tallyThere(o: Older, but: string[] = []): Promise<Tally & { hidden: number; missing: number }> {
  const out = JSON.stringify(but), counted = 'id NOT IN (SELECT value FROM json_each(?1))', count = (q: D1PreparedStatement) => q.first<number>('n').then((n) => n ?? 0), one = (sql: string) => count(o.db.prepare(sql)), folder = (f: string) => count(o.db.prepare(`SELECT count(*) AS n FROM messages WHERE folder = '${f}' AND ${counted}`).bind(out));
  const [conversations, inbox, archive, bin, sent, drafts, people, rules, chases, bookings, parcels, bills, hidden, addresses, kept, raws, bodies] = await Promise.all([
    count(o.db.prepare(`SELECT count(DISTINCT coalesce(thread_id, id)) AS n FROM messages WHERE folder <> 'drafts' AND ${counted}`).bind(out)), folder('inbox'), folder('archive'), folder('trash'), folder('sent'), folder('drafts'), one("SELECT count(*) AS n FROM contacts WHERE instr(email, '@') > 0"), one("SELECT count(*) AS n FROM sender_rules WHERE category IN ('people', 'updates')"), one('SELECT count(*) AS n FROM mail_followups'),
    one('SELECT count(*) AS n FROM spots WHERE hidden = 0'), one('SELECT count(*) AS n FROM parcels WHERE hidden = 0'), one('SELECT count(*) AS n FROM bills WHERE hidden = 0'), one('SELECT (SELECT count(*) FROM spots WHERE hidden <> 0) + (SELECT count(*) FROM parcels WHERE hidden <> 0) + (SELECT count(*) FROM bills WHERE hidden <> 0) AS n'), one('SELECT count(*) AS n FROM addresses'),
    stored(o.files, 'att/'), stored(o.files, 'raw/'), stored(o.files, 'body/')]);
  const t = { conversations, inbox, archive, bin, sent, drafts, files: 0, filed: 0, originals: 0, originally: 0, addresses, people, rules, chases, bookings, parcels, bills, hidden, missing: 0 };
  for (let n = 0; ;) {
    const { results } = await o.db.prepare(`SELECT rowid AS n_, id, folder, prev_folder, (SELECT json_group_array(id) FROM attachments WHERE message_id = messages.id) AS files FROM messages WHERE rowid > ?2 AND folder <> 'drafts' AND ${counted} ORDER BY rowid LIMIT 2000`).bind(out, n).all<{ n_: number; id: string; folder: string; prev_folder: string | null; files: string }>(); if (!results.length) return t; n = results.at(-1)!.n_;
    for (const m of results) {
      const raw = raws.get(`raw/${m.id}.eml`); if (raw !== undefined) { t.originals++; t.originally += raw; } else if (!sentThere(m)) t.missing++;
      // (one it couldn't read has only its original: there's nothing missing)
      if (!bodies.has(`body/${m.id}.json`) && raw === undefined) t.missing++; for (const id of JSON.parse(m.files) as string[]) { const size = kept.get(`att/${id}`); if (size === undefined) t.missing++; else { t.files++; t.filed += size; } }
    }
  }
}
