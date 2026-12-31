// What someone keeps: notes, lists, files, routes and trips, each with the one thing worth saying about it under its name.
import type { Actor, Brief, Item, ItemData } from '@inflite/contract';
import { cursorOf, readCursor, type Handlers } from '@inflite/server';
import type { Env } from '../env.ts';
import { textOf } from '../html.ts';
import { pinned } from '../pins.ts';
import { mayRead, written } from '../spaces.ts';
import { toItem, typesFor, visible, type Row } from '../store.ts';
import { sizeOf, sortOf, wayOf } from '../words.ts';
import { clip, count, dateName, dayName, firstLine, listOf, monthName } from './say.ts';
import { DAY, dayAt, daysFrom, zoneOr } from './when.ts';

type Doc = ItemData['document'];
export const KIND = { note: 'Note', list: 'List', file: 'File', folder: 'Folder', route: 'Route' } as const;
/** What a shelf of things needs to know beyond the things themselves. */
export interface Around { today: string; zone: string; /** who else is in each space */ with: Map<string, string[]>; names: Map<string, string>; /** of each list, and each folder */ tasks: Map<string, { done: number; left: string[] }>; inside: Map<string, number> }
export async function around(db: D1Database, actor: Actor, rows: Row[], now: number): Promise<Around> {
  const zone = zoneOr(actor.zone), lists = rows.filter((r) => r.type === 'document' && !r.sealed).map((r) => r.id), spaces = [...new Set(rows.map((r) => r.space))].filter((s) => s !== actor.account), out: Around = { today: dayAt(zone, now), zone, with: new Map(), names: new Map(), tasks: new Map(), inside: new Map() };
  const [members, inside] = await Promise.all([
    spaces.length ? db.prepare('SELECT m.space, m.account, m.name, s.name AS called FROM members m JOIN spaces s ON s.id = m.space WHERE m.space IN (SELECT value FROM json_each(?1)) ORDER BY m.joined').bind(JSON.stringify(spaces)).all<{ space: string; account: string; name: string; called: string }>() : null,
    // (CROSS JOIN: it starts from what points at these, and never from everything in each space. Many made at one moment, as a list brought in is, are in the order they were last changed)
    lists.length ? db.prepare("SELECT l.other AS id, i.type, i.title, json_extract(i.data, '$.done') AS done FROM links l CROSS JOIN items i ON i.id = l.item JOIN items o ON o.id = l.other AND o.space = i.space WHERE l.other IN (SELECT value FROM json_each(?1)) AND i.deleted IS NULL AND (json_extract(i.data, '$.list') = l.other OR json_extract(i.data, '$.folder') = l.other) ORDER BY i.created, i.type, i.updated, i.n").bind(JSON.stringify(lists)).all<{ id: string; type: string; title: string; done: string | null }>() : null,
  ]);
  for (const m of members?.results ?? []) { out.names.set(m.space, m.called); if (m.account !== actor.account) out.with.set(m.space, [...out.with.get(m.space) ?? [], m.name]); }
  const tasks = mayRead(actor, 'task');
  for (const t of inside?.results ?? []) if (t.type === 'task' && !tasks) continue; else if (t.type === 'task') { const had = out.tasks.get(t.id) ?? { done: 0, left: [] }; if (t.done) had.done++; else had.left.push(t.title); out.tasks.set(t.id, had); } else out.inside.set(t.id, (out.inside.get(t.id) ?? 0) + 1);
  return out;
}
function sharedWith(space: string, a: Around) { const all = a.with.get(space) ?? []; return all.length ? `Shared with ${all.length > 2 ? a.names.get(space) ?? count(all.length, 'person', 'people') : listOf(all)}` : ''; }
/** "Expires in March", "Expires tomorrow", "Expired on 3 December" */
export function expiry(day: string, today: string): string {
  const n = daysFrom(today, day), name = dayName(day, today), on = /^\d/.test(name) ? `on ${name}` : name; if (n < 0) return `Expired ${n > -60 ? on : `in ${monthName(day)}${day.slice(0, 4) === today.slice(0, 4) ? '' : ` ${day.slice(0, 4)}`}`}`;
  return `Expires ${n <= 31 ? /^\d|today|tomorrow/.test(name) ? on : `on ${name}` : `in ${monthName(day)}${n < 330 ? '' : ` ${day.slice(0, 4)}`}`}`;
}
/** "18 to 20 December", "30 December to 2 January" */
export function spanName(from: string, to: string, today: string) { const b = dateName(to, today); return from === to ? b : from.slice(0, 7) === to.slice(0, 7) ? `${Number(from.slice(8))} to ${b}` : `${dateName(from, today)} to ${b}`; }
export function tripDays(i: Extract<Item, { type: 'trip' }>, zone: string): [string, string] | null {
  if (i.allDay) return [i.allDay, i.allDayUntil ?? i.allDay]; const all = [i.starts, i.ends, ...i.data.parts.flatMap((p) => [p.starts, p.ends])].filter((x): x is string => !!x).map((t) => dayAt(zone, Date.parse(t))).sort(); return all.length ? [all[0]!, all[all.length - 1]!] : null;
}
const ticks = (i: Extract<Item, { type: 'document' }>, a: Around) => { const t = a.tasks.get(i.id), c = i.data.checks ?? []; return { done: c.filter((x) => x.done).length + (t?.done ?? 0), left: [...c.filter((x) => !x.done).map((x) => x.text), ...t?.left ?? []] }; };
const base = (i: Item, detail: string, end: string): Brief => ({ id: i.id, type: i.type, title: i.title, ...sortOf(i), ...(detail ? { detail: clip(detail, 200) } : {}), ...(end ? { end: clip(end, 80) } : {}), space: i.space, ...(i.sealed ? { sealed: true } : {}), ...(i.space === 'me' ? {} : { shared: true }), source: i.source, updated: i.updated });
function docDetail(i: Extract<Item, { type: 'document' }>, a: Around, units: Actor['units']): string {
  const d: Doc = i.data; if (i.sealed) return 'Only your devices can open this';
  if (d.expires) return expiry(d.expires, a.today);
  if (d.kind === 'folder') { const n = a.inside.get(i.id) ?? 0; return n ? count(n, 'thing') : 'Empty'; }
  if (d.kind === 'route') return wayOf(d, units);
  if (d.kind === 'file') return d.size === undefined ? '' : sizeOf(d.size);
  const t = ticks(i, a), all = t.done + t.left.length; return all ? t.left.length ? `${t.done} of ${all} done` : 'All done' : firstLine(d.body && textOf(d.body));
}
/** A row of the library: "Packing list", "8 of 14 done", "Note". */
export function shelved(r: Row, actor: Actor, a: Around): Brief {
  const i = toItem(r, actor), shared = sharedWith(r.space, a);
  if (i.type === 'trip') { const d = tripDays(i, a.zone); return base(i, shared || (d ? spanName(d[0], d[1], a.today) : i.data.place ?? ''), 'Trip'); }
  return i.type === 'document' ? base({ ...i, title: i.title || 'Untitled' }, docDetail(i, a, actor.units) || shared, KIND[i.data.kind]) : base(i, shared, '');
}
/** The same thing as news from a shared space: what someone did to it lately, or what's left in it. */
export function sharedRow(r: Row, actor: Actor, a: Around, now: number): Brief {
  const i = toItem(r, actor), b = i.because, news = b?.by === 'member' && now - Date.parse(b.at) < 7 * DAY && b.title;
  if (i.type === 'trip') { const d = tripDays(i, a.zone); return base(i, news || (d ? spanName(d[0], d[1], a.today) : sharedWith(r.space, a)), i.data.parts.length ? count(i.data.parts.length, 'item') : 'Trip'); }
  if (i.type !== 'document') return base(i, news || '', '');
  const t = ticks(i, a); if (!i.data.expires && t.left.length + t.done) return base(i, t.left.length ? t.left.slice(0, 4).map((x) => x.replace(/\s+/g, ' ').trim()).join(', ') : 'All done', t.left.length ? `${t.left.length} left` : 'List');
  return base({ ...i, title: i.title || 'Untitled' }, news || docDetail(i, a, actor.units) || sharedWith(r.space, a), KIND[i.data.kind]);
}

const WHERE = {
  all: "type IN ('document', 'trip')", note: "type = 'document' AND json_extract(data, '$.kind') = 'note'", list: "type = 'document' AND json_extract(data, '$.kind') = 'list'", route: "type = 'document' AND json_extract(data, '$.kind') = 'route'", trip: "type = 'trip'",
  file: "type = 'document' AND json_extract(data, '$.kind') IN ('file', 'folder')",
} as const;
export const libraryViews: Pick<Handlers<'core', Env>, 'library.get'> = {
  async 'library.get'(c) {
    const { kind, folder, space, cursor, limit } = c.query, app = c.actor.via === 'app', only = written(c.actor, 'i.id'), db = c.env.DB, spaces = JSON.stringify(await visible(db, c.actor, space)), at = readCursor(cursor), v: (string | number)[] = [spaces, JSON.stringify(typesFor(c.actor)), typeof at?.[0] === 'number' ? at[0] : Number.MAX_SAFE_INTEGER, typeof at?.[1] === 'string' ? at[1] : '~', limit + 1];
    // what's in a folder is found by opening it, unless you asked for every note or every route. (An app has no folders to open, so it finds each by itself)
    const where = folder ? "json_extract(i.data, '$.folder') = ?6" : !app && (kind === 'all' || kind === 'file') ? "NOT EXISTS (SELECT 1 FROM items f WHERE f.id = json_extract(i.data, '$.folder') AND f.deleted IS NULL AND f.space IN (SELECT value FROM json_each(?1)))" : 'true'; if (folder) v.push(folder);
    const { results } = await db.prepare(`SELECT * FROM items i WHERE deleted IS NULL AND space IN (SELECT value FROM json_each(?1)) AND type IN (SELECT value FROM json_each(?2)) AND ${WHERE[kind]}${only} AND ${where} AND (updated, id) < (?3, ?4) ORDER BY updated DESC, id DESC LIMIT ?5`).bind(...v).all<Row>();
    // (what's kept at the top is found there wherever it is, and in its own place as well)
    const top = cursor ? [] : await pinned(db, c.mine, `i.type IN (SELECT value FROM json_each(?3)) AND ${WHERE[kind]}${only}${folder ? " AND json_extract(i.data, '$.folder') = ?4" : ''}`, [spaces, v[1], ...folder ? [folder] : []]);
    const rows = results.slice(0, limit), last = rows[rows.length - 1], a = await around(db, c.actor, [...rows, ...top], +c.now), drawn = (all: Row[]) => all.map((r) => shelved(r, c.actor, a));
    return { items: drawn(rows), next: results.length > limit && last ? cursorOf(last.updated, last.id) : null, pinned: drawn(top) };
  },
};
