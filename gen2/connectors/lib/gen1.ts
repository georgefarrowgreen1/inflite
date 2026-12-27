// The first generation, asked as this person. Its calendar, notes and people share one record: numbered versions, a
// whole record at a time, and an operation id that makes a save sent twice happen once. Everything about that is here.
import { Refused, SignedOut, TryLater, type Api, type Change, type Found, type Pull } from '@inflite/contract';
import { clean, cursorOf, each, hash } from './text.ts';
import { iso } from './time.ts';

export interface Answer<T> { status: number; body: T; /** what it said, in words for a person */ said: string }
/** Asks, and answers with what came back. A status that isn't in `take` is an error everyone means the same by. */
export async function ask<T>(api: Api, path: string, o: { method?: string; body?: unknown; take?: number[] } = {}): Promise<Answer<T>> {
  let r: Response;
  try { r = await api.gen1(path, { method: o.method ?? 'GET', ...(o.body === undefined ? {} : { body: JSON.stringify(o.body), headers: { 'content-type': 'application/json' } }) }); }
  catch (e) { if (e instanceof Refused && e.code === 'source_down') throw new TryLater(120, 'the first generation isn’t answering'); throw e; }
  const text = await r.text(); let body: unknown; try { body = JSON.parse(text); } catch { body = undefined; }
  const said = body && typeof body === 'object' && typeof (body as { error?: unknown }).error === 'string' ? (body as { error: string }).error.slice(0, 300) : '';
  if (r.ok && body && typeof body === 'object') return { status: r.status, body: body as T, said };
  if (r.status === 401) throw new SignedOut();
  if (r.status === 429) throw new TryLater(60, 'the first generation asked for a minute');
  // (an outage page is a 200 or a 503 of plain words: neither is an answer)
  if (r.status >= 500 || r.ok || (r.status >= 300 && r.status < 400) || !body) throw new TryLater(300, 'the first generation isn’t answering');
  if (o.take?.includes(r.status)) return { status: r.status, body: body as T, said };
  throw new Refused(r.status === 404 || r.status === 410 ? 'not_found' : 'cannot', said || undefined);
}

export type Kind = 'calendar' | 'notes' | 'people';
export interface Link { app: string; id?: string; item?: string }
export interface Rec { id: string; kind: Kind; title: string; links?: Link[]; linkedLabels?: (Link & { unavailable?: boolean })[]; version: number; updatedAt: number; [field: string]: unknown }
const at = '/api/account/today/organise/', HEX = /^[a-f0-9]{32}$/, FILE = /^[\w-]{32}$/;
export const list = async (api: Api, body: Record<string, unknown>) => (await ask<{ records?: Rec[]; cursor?: string | null }>(api, `${at}list`, { method: 'POST', body })).body;
export async function read(api: Api, kind: Kind, id: string): Promise<Rec | null> { if (!HEX.test(id)) return null; const r = await ask<{ record: Rec }>(api, `${at}record?kind=${kind}&id=${id}`, { take: [404] }); return r.status === 404 ? null : r.body.record; }
/** A link there, as one here: its own calendar, notes and people are another connector's records, and a file is the item with its id, here yet or not. Null: it's to a page of some other app there, and stays behind. */
export const linkOf = (l: Link): string | null => !l.id ? null : ['calendar', 'notes', 'people'].includes(l.app) ? `gen1-${l.app}:${l.id}` : l.app === 'files' && FILE.test(l.id) ? `inflite:itm_${l.id}` : null;
export const linksOf = (r: Pick<Rec, 'links'>) => [...new Set((r.links ?? []).flatMap((l) => linkOf(l) ?? []))];
export const leftOf = (links: Link[] | undefined) => (links ?? []).filter((l) => !linkOf(l)).length;
/** What moving here has settled so far, by id: `own`, `without` or `silenced`, given as a list or as an object with those for keys. (One that can't be read stops everything: taken for none, what it names would all come a second time.) */
export function settled(api: Api, name: 'own' | 'without' | 'silenced'): Set<string> {
  const s = api.fields[name]; if (s === undefined) return new Set(); let v: unknown; try { v = JSON.parse(s); } catch { /* said below */ }
  if (!v || typeof v !== 'object') throw new Error(`${name} can’t be read`); return new Set(Array.isArray(v) ? v.map(String) : Object.keys(v));
}

/** What each record was when it was last read: its version, and a mark of the maker's own. */
type Known = Record<string, string>;
const MOST = 60;
/** Adds what its list says to `rows`, the last changed first. `front`: only as far as something `rows` had already. True if there was anything new. */
async function listed(api: Api, kind: Kind, rows: Map<string, Rec>, front = false): Promise<boolean> {
  let cursor: string | null | undefined, any = false;
  for (let page = 0; page < 40; page++) {
    const b = await list(api, { kind, limit: 100, ...(cursor ? { cursor } : {}) }); if (!Array.isArray(b.records)) throw new TryLater(300, 'the first generation’s list wasn’t one'); let known = false;
    for (const r of b.records) { const had = rows.get(r.id); if (!had || had.version < r.version) { rows.set(r.id, r); any = true; } else known = true; } cursor = b.cursor; if (!cursor || (front && known)) break;
  }
  return any;
}
/** Everything it has now. `count`: how many it says that is, where it says. `left`: links to its other apps, which stay behind. */
export interface There { refs: [ref: string, updated: string][]; count: number; left: number }
/** Every record of a kind, from its list alone. */
export async function there(api: Api, kind: Kind): Promise<There> {
  const rows = new Map<string, Rec>(); await listed(api, kind, rows);
  // (one edited meanwhile went to the front, past where this had got to: so the front is read again until it's as it was)
  for (let go = 0; rows.size && go < 5; go++) if (!await listed(api, kind, rows, true)) break;
  const all = [...rows.values()]; return { refs: all.map((r) => [r.id, updatedOf(r)]), count: all.length, left: all.reduce((n, r) => n + leftOf(r.links), 0) };
}
/** Every record that's new or changed, whole: a list leaves out the long parts, so each of those is fetched. */
export async function pullRecords(api: Api, kind: Kind, known: Known | undefined, make: (r: Rec, mark: string | undefined) => { found: Found; mark?: string } | Promise<{ found: Found; mark?: string }>): Promise<Pull & { known: Known }> {
  const rows = new Map<string, Rec>(); await listed(api, kind, rows);
  const now: Known = { ...known }, changed = [...rows.values()].filter((r) => now[r.id]?.split('.')[0] !== String(r.version)).sort((a, b) => a.updatedAt - b.updatedAt), missing = Object.keys(now).filter((id) => !rows.has(id));
  const turn = [...missing, ...changed.map((r) => r.id)].slice(0, MOST), items: Found[] = [], gone: string[] = [];
  // (one that's missing from the list may only have been edited, and moved to a page already read: so it's asked for)
  for (const { id, r } of await each(turn, 6, async (id) => ({ id, r: await read(api, kind, id) }))) {
    if (!r) { if (now[id] !== undefined) gone.push(id); delete now[id]; continue; }
    const { found, mark } = await make(r, now[id]?.split('.')[1]); items.push(found); now[id] = `${r.version}${mark ? `.${mark}` : ''}`;
  }
  const more = missing.length + changed.length > turn.length;
  return { items, gone, cursor: null, known: now, ...(more ? { more: true } : {}) };
}
export const pullAll = async (api: Api, kind: Kind, since: string | null, make: Parameters<typeof pullRecords>[3]): Promise<Pull> => { const { known, ...p } = await pullRecords(api, kind, cursorOf<{ known: Known }>(since).known, make); return { ...p, cursor: JSON.stringify({ known }) }; };
export const updatedOf = (r: Rec) => iso(r.updatedAt);

const APP = { calendar: 'Calendar', notes: 'Notes', people: 'People' } as const;
/** Makes, changes or removes one. `build` is given the record as it is there now (null: there isn't one) and answers with all of it but its links. */
export async function save(api: Api, kind: Kind, c: Change, build: (now: Rec | null) => Promise<Record<string, unknown>>): Promise<{ ref: string; updated?: string }> {
  const put = async (id: string, version: number, value: unknown, deleted = false) => { const body = { kind, id, version, value, deleted }; return ask<{ record: Rec }>(api, `${at}record`, { method: 'PUT', body: { ...body, operationId: await hash(JSON.stringify(body)) }, take: [404, 409, 410] }); };
  // (one that was made there without word of it coming back is known by the id it would have been given)
  const ref = c.item.ref ?? (c.did === 'removed' ? await hash(c.item.id) : undefined);
  if (c.did === 'removed') {
    for (let go = 0; go < 4; go++) { const now = await read(api, kind, ref!); if (!now || (await put(ref!, now.version, { title: '', links: [] }, true)).status !== 409) break; if (go === 3) throw new TryLater(60, 'it keeps changing'); }
    return { ref: ref! };
  }
  // (its id comes from the item's, so one that was made but never answered for is found again, not made twice. One
  // deleted there while it was being changed here is made again: an edit is worth more than a deletion)
  for (let n = ref ? -1 : 0; n < 5; n++) {
    const id = n < 0 ? ref! : await hash(n ? `${c.item.id}:${n}` : c.item.id);
    for (let go = 0; go < 4; go++) {
      const now = await read(api, kind, id); if (!now && n < 0) break;
      const r = await put(id, now?.version ?? 0, { ...await build(now), links: linksKept(now) });
      if (r.status === 200) return { ref: id, updated: updatedOf(r.body.record) };
      if (r.status === 410) break;
      if (r.status === 409 && !now && go === 3) throw new Refused('cannot', `Your ${APP[kind]} is full. Remove something from it first.`);
      if (go === 3) throw new TryLater(60, 'it keeps changing');
    }
  }
  throw new Refused('cannot', `${APP[kind]} wouldn’t take that. Copy it into a new one.`);
}
/** (a link to something that has gone would have the whole record refused) */
const linksKept = (r: Rec | null) => (r?.links ?? []).filter((l) => !r?.linkedLabels?.some((x) => x.unavailable && x.app === l.app && x.id === l.id && x.item === l.item));
/** Its titles are shorter than InFlite's: the rest goes in the notes, on a line of its own. */
export const short = (title: string) => { const t = clean(title).replace(/\s+/g, ' ').trim() || 'Untitled'; if (t.length <= 160) return { title: t, extra: [] as [string, string][] }; let cut = t.slice(0, 159); if (/[\ud800-\udbff]$/.test(cut)) cut = cut.slice(0, -1); return { title: `${cut}…`, extra: [['Title', t]] as [string, string][] }; };
export const longTitle = (title: string, extra: string | undefined) => extra && title.endsWith('…') && extra.startsWith(title.slice(0, -1)) ? extra : title;
export const fit = (s: string, max: number, what: string) => { if (s.length > max) throw new Refused('cannot', `${what} holds up to ${max.toLocaleString('en-GB')} characters. Shorten it and try again.`); return s; };
