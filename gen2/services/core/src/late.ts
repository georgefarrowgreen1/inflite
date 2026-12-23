// What a source says of things it no longer has the keeping of. A part that lives here now is still read where it was,
// because a sleeping phone may yet send something there, and a group ride is still written there: what's new is brought,
// what nobody has changed here follows, and what they have stands. And something kept when a service was disconnected is
// the same thing when it's connected again. Everything here adds to one batch of `apply`'s, which commits it.
import type { Found, ItemData } from '@inflite/contract';
import { ms, newId } from '@inflite/server';
import { kept, markOf, merged, type Mark } from './apply.ts';
import type { Ctx } from './env.ts';
import { unmade, type Came } from './homes.ts';
import { textOf } from './html.ts';
import { said } from './journal.ts';
import { lateMoney } from './money-moves.ts';
import { OURS, contentOf, dataOf, detachQuietly, explain, gen1For, linksOf, matters, toItem, whenOf, type Entry, type Row, type Write } from './store.ts';
import { clip, count, listOf } from './views/say.ts';
import { quoted, sayChanged, sayMade, sayRemoved } from './words.ts';

export interface Arriving { c: Ctx; connector: string; who: string; /** the part lives here */ here: boolean; /** add links to what's as it was */ links: boolean; /** every item that anything arriving is known as, and copies made of them */ rows: Map<string, Row>; /** of investments: what's here already of what's new there, or back there, by symbol; and what the older one last had of each, to be remembered by ref */ twins?: Map<string, Row>; there: [string, string][]; /** what's new to a part that lives here */ fresh: Write[]; /** writes nobody made, whose items count as untouched still */ untold: Write[]; /** what's new to be remembered: ref, item, mark, chip */ met: [string, string, string, string | null][]; /** and the mark each now has: ref, the one it had, the one it has */ seen: [string, string | null, string][]; writes: Write[]; also: D1PreparedStatement[]; entries: Entry[]; sum: { added: number; changed: number; removed: number; held: number; late: [string, string][] } }
const DAY = 864e5, WHERE: Record<string, string> = { 'gen1-people': 'People', 'gen1-calendar': 'Calendar', 'gen1-notes': 'Notes', 'gen1-reminders': 'Reminders', 'gen1-markets': 'Investments' };
const placeOf = (a: Arriving) => WHERE[a.connector] ?? a.who;

/** The mark a record came with, on what's remembered of it. `c` is the copy made of it, and that copy's version. */
type Kept = Mark & { c?: [string, number] };
const seen = (a: Arriving, k: Came, mark: string, copy?: [string, number]) => { const c = copy ?? (markOf(k) as Kept).c; a.seen.push([k.ref, k.mark, c ? JSON.stringify({ ...JSON.parse(mark) as Kept, c }) : mark]); };
/** What's to be remembered of all of it, for the same batch: which does nothing if any has been read, sealed or taken back meanwhile. */
export function noted(a: Arriving): D1PreparedStatement[] {
  const db = a.c.env.DB, on = (sql: string, all: unknown[]) => all.length ? [db.prepare(sql).bind(a.c.actor.account, a.connector, JSON.stringify(all))] : [], IT = "account = ?1 AND source = ?2 AND ref = json_extract(w.value, '$[0]')";
  return [...unmade(db, a.untold), ...on(`INSERT INTO guard (ok) SELECT NOT EXISTS (SELECT 1 FROM json_each(?3) w WHERE NOT EXISTS (SELECT 1 FROM came WHERE ${IT} AND mark IS json_extract(w.value, '$[1]')))`, a.seen), ...on(`UPDATE came SET mark = json_extract(w.value, '$[2]'), missing = NULL FROM json_each(?3) w WHERE ${IT}`, a.seen),
    ...on("INSERT INTO came (account, source, ref, item, version, mark, chip, at) SELECT ?1, ?2, json_extract(w.value, '$[0]'), json_extract(w.value, '$[1]'), 1, json_extract(w.value, '$[2]'), json_extract(w.value, '$[3]'), json_extract(w.value, '$[4]') FROM json_each(?3) w", a.met.map((m) => [...m, +a.c.now])),
    ...on(`UPDATE came SET there = json_extract(w.value, '$[1]') FROM json_each(?3) w WHERE ${IT}`, a.there)];
}
const same = (k: Came, f: Found, mark: string) => { const had = markOf(k), m = JSON.parse(mark) as Mark; return had.h === m.h || (f.updated !== undefined && had.u === f.updated); };
/** A write that nobody here made: what was untouched still is. */
const follow = (a: Arriving, was: Row, now: Row, entry?: Entry) => { const w: Write = { was, now, ...(entry ? { entry } : {}) }; a.writes.push(w); a.untold.push(w); };

/** Links that can be named now, on something that's otherwise as it was. */
export function tied(a: Arriving, r: Row, links: string[]): void {
  if (!a.links || r.deleted !== null || r.sealed) return; const had = linksOf(r), all = [...new Set([...had, ...links])].filter((l) => l !== r.id).slice(0, 200); if (all.length === had.length) return;
  follow(a, r, { ...r, links: JSON.stringify(all), version: r.version + 1 });
}
/** Theirs, over what's here, as it's kept here. */
function over(r: Row, f: Found, links: string[], zone: string): Row {
  // (a reminder that has gone quiet there was most likely quietened by us, so its alert here is never taken away. It moves with the time it's for)
  const task = r.type === 'task' && f.type === 'task', n = merged(r, task ? { ...f, clear: (f.clear ?? []).filter((k) => k !== 'alert') } : f, links, zone); detachQuietly(n);
  if (task && !f.data.alert) { const was = dataOf<'task'>(r), d = dataOf<'task'>(n); if (was.alert && was.due && d.due && was.due !== d.due) { const timed = was.due.length > 10 && d.due.length > 10, day = (s: string) => timed ? ms(s) : Date.parse(s.slice(0, 10)); n.data = JSON.stringify({ ...d, alert: new Date(ms(was.alert) + day(d.due) - day(was.due)).toISOString() }); } }
  return n;
}
/** A record of a part that lives here. `k` is what it was known as, or null for one that's new, whose row is `r`. */
export function late(a: Arriving, k: Came | null, r: Row, f: Found, mark: string, links: string[]): void {
  if (f.type === 'money' && lateMoney(a, k, r, f, mark)) return; const { c } = a, now = +c.now, by = { by: 'connector', who: a.who } as const, zone = c.actor.zone;
  if (!k) {
    detachQuietly(r); const title = `Came late from ${placeOf(a)}`, entry = { ...explain(c, 'made', null, r, sayMade(toItem(r, c.actor)), { ...by, title, text: 'It was added in the older InFlite.' }), before: null };
    const w: Write = { was: null, now: r, entry }; a.writes.push(w); a.fresh.push(w); a.sum.added++; a.sum.late.push([f.ref, r.id]); a.met.push([f.ref, r.id, mark, f.from?.slice(0, 80) ?? null]); return;
  }
  if (r.deleted !== null) {
    // (only what that place itself took away may come back from it)
    if (k.gone || r.gone === null) return; const n: Row = { ...over({ ...r, links: '[]' }, f, links, zone), deleted: null, gone: null, version: r.version + 1, updated: now };
    follow(a, r, n, explain(c, 'changed', r, n, `Brought back ${quoted(toItem(n, c.actor))}`, by)); seen(a, k, mark); a.sum.added++; a.sum.late.push([f.ref, r.id]); return;
  }
  if (same(k, f, mark)) { if (k.missing !== null) seen(a, k, mark); tied(a, r, links); return; }
  const theirs = over(r, f, links, zone); if (contentOf(theirs) === contentOf(r)) { seen(a, k, mark); return; }
  if (r.version === k.version) {
    const n: Row = { ...theirs, version: r.version + 1, updated: now }, kept = r.because, entry = explain(c, 'changed', r, n, sayChanged(toItem(r, c.actor), toItem(n, c.actor), zone, null), by); n.because = n.starts !== r.starts || n.all_day !== r.all_day ? null : kept;
    follow(a, r, n, entry); seen(a, k, mark); a.sum.changed++; a.sum.late.push([f.ref, r.id]); return;
  }
  // both were changed. Ours stands, and theirs isn't lost: a note's words beside it, and of anything else what it said
  if (r.type === 'document' && wrote(theirs) !== wrote(r)) { beside(a, k, r, theirs, f, mark, links); return; }
  seen(a, k, mark); const had = differing(r, theirs, zone); if (!had.length) return;
  // (told to them alone, though it may be shared by now. With the version it's about, so that sealing it takes these words too)
  a.entries.push({ ...said(c, r.owner, `Kept ${quoted(toItem(r, c.actor))} as you have it, though it was changed in the older InFlite too`, 'connector', a.who), item: r.id, version: r.version, why: `There, it has ${listOf(had)}.`.slice(0, 500) });
}
const wrote = (r: Row) => { const d = dataOf<'document'>(r); return JSON.stringify([textOf(d.body ?? ''), (d.checks ?? []).map((x) => x.text)]); };
/** Their words, as a note of their own beside ours. One changed there again and again has one copy, for as long as nobody writes in that. */
function beside(a: Arriving, k: Came, r: Row, theirs: Row, f: Found, mark: string, links: string[]): void {
  const { c } = a, now = +c.now, AFTER = ' (from before the move)', title = `${clip(theirs.title || 'Untitled', 400)}${AFTER}`, why = { by: 'connector', who: a.who, title: 'From before the move', text: 'This was changed in the older InFlite as well as here. Yours is as you left it, and this is what was there.' } as const;
  const last = (markOf(k) as Kept).c, had = last ? a.rows.get(last[0]) : undefined;
  if (had && had.deleted === null && had.owner === r.owner && had.version === last![1]) {
    // (over the copy, not ours: what the connector leaves out is as it was there)
    const n: Row = { ...over(had, f, links, c.actor.zone), title, version: had.version + 1, updated: now }; if (contentOf(n) === contentOf(had)) { seen(a, k, mark); return; }
    a.writes.push({ was: had, now: n, entry: explain(c, 'changed', had, n, sayChanged(toItem(had, c.actor), toItem(n, c.actor), c.actor.zone, null), why) }); seen(a, k, mark, [had.id, n.version]); a.sum.changed++; a.sum.late.push([f.ref, had.id]); return;
  }
  const n: Row = { ...theirs, id: newId('itm'), title, space: r.owner, links: JSON.stringify([...new Set([r.id, ...linksOf(theirs)])].slice(0, 200)), because: null, version: 1, seq: 0, created: now, updated: now };
  a.writes.push({ was: null, now: n, entry: { ...explain(c, 'made', null, n, sayMade(toItem(n, c.actor)), why), before: null } }); seen(a, k, mark, [n.id, 1]); a.sum.added++; a.sum.late.push([f.ref, n.id]);
}
export const copyOf = (k: Came): string[] => { const c = (markOf(k) as Kept).c; return c ? [c[0]] : []; };
const NAMED: Record<string, string> = { emails: 'the email', phones: 'the phone number', birthday: 'the birthday', address: 'the address', notes: 'the notes', location: 'the place' };
/** What the other one says where the two differ: "the name “Dentist”", "the phone number 01273 000000". */
function differing(ours: Row, theirs: Row, zone: string): string[] {
  const o = dataOf(ours) as Record<string, unknown>, t = dataOf(theirs) as Record<string, unknown>, differs = (k: string) => JSON.stringify(o[k] ?? null) !== JSON.stringify(t[k] ?? null), at = (r: Pick<Row, 'starts' | 'all_day'>) => whenOf({ ...(r.starts === null ? {} : { starts: new Date(r.starts).toISOString() }), ...(r.all_day === null ? {} : { allDay: r.all_day }) }, zone), out: string[] = [];
  if (ours.title !== theirs.title) out.push(`the ${ours.type === 'person' ? 'name' : 'title'} “${clip(theirs.title || 'Untitled', 80)}”`);
  if (ours.starts !== theirs.starts || ours.ends !== theirs.ends || ours.all_day !== theirs.all_day || ours.all_day_until !== theirs.all_day_until) { const from = at(theirs), to = at({ starts: theirs.ends, all_day: theirs.all_day_until }); out.push(from ? `the time ${from}${to ? ` to ${to}` : ''}` : 'no time'); }
  if (ours.type === 'task') { const d = t as ItemData['task']; if (differs('due')) out.push(d.due ? `the time ${whenOf(d.due.length === 10 ? { allDay: d.due } : { starts: d.due }, zone)}` : 'no date'); if (!o.done !== !t.done) out.push(d.done ? 'it finished' : 'it still to do'); if (differs('repeat')) out.push(d.repeat ? 'it repeating another way' : 'it not repeating'); if (differs('alert') && d.alert) out.push(`an alert at ${whenOf({ starts: d.alert }, zone)}`); }
  if (ours.type === 'document' && differs('checks')) { const all = (t as ItemData['document']).checks ?? []; out.push(`${all.filter((x) => x.done).length} of ${all.length} ticked`); }
  for (const [k, name] of Object.entries(NAMED)) if (differs(k)) { const v = t[k], says = Array.isArray(v) ? v.join(', ') : k === 'notes' ? textOf(String(v ?? '')) : String(v ?? ''); out.push(says.trim() ? k === 'notes' || k === 'location' || k === 'address' ? `${name} “${clip(says, 120)}”` : `${name} ${clip(says, 120)}` : `${name} empty`); }
  return out;
}

/* ---- gone ---- */
/** Whether that's too much to believe. `n` would be removed, `said` of the `total` from there are said to have gone, and `before` have already, or are being kept.
 *  (A long list is said to have gone a few hundred at a time, so that many is too much of any list, or the first of them would go before the rest was heard of) */
const tooMuch = (n: number, said: number, before: number, total: number) => n > 0 && (said + before >= total || n + before > Math.max(3, Math.min(total / 5, 200)));
/** Those a part that's about to move would lose, if that's too many. */
export async function brake(a: Arriving, going: Row[]): Promise<string[]> {
  if (!going.length) return []; const s = (await a.c.env.DB.prepare('SELECT coalesce(sum(deleted IS NULL), 0) AS live, coalesce(sum(deleted IS NOT NULL AND gone > ?3), 0) AS went FROM items WHERE owner = ?1 AND source = ?2 AND ref IS NOT NULL AND readonly = 0').bind(a.c.actor.account, a.connector, +a.c.now - DAY).first<{ live: number; went: number }>())!;
  return tooMuch(going.length, going.length, s.went, s.live + s.went) ? going.map((r) => r.id) : [];
}
export const held = async (db: D1Database, account: string, source: string) => (await db.prepare('SELECT count(*) AS n FROM came c JOIN items i ON i.id = c.item WHERE c.account = ?1 AND c.source = ?2 AND c.settled = 0 AND c.missing IS NOT NULL AND i.deleted IS NULL').bind(account, source).first<number>('n'))!;
/** What the older place says has gone, of a part that lives here. What's been changed here stays; so does all of it when it's too much, until they've been asked. */
export async function letGoThere(a: Arriving, going: (readonly [Came, Row])[]): Promise<void> {
  const { c } = a, db = c.env.DB, me = c.actor.account, now = +c.now, said = going.filter(([k, r]) => !k.settled && k.missing === null && r.owner === me && r.deleted === null), all = said.filter(([k, r]) => r.version === k.version); if (!all.length) return;
  const s = (await db.prepare('SELECT coalesce(sum(i.deleted IS NULL), 0) AS live, coalesce(sum(i.deleted IS NOT NULL AND i.gone > ?3), 0) AS went, coalesce(sum(i.deleted IS NULL AND c.missing IS NOT NULL), 0) AS kept FROM came c JOIN items i ON i.id = c.item WHERE c.account = ?1 AND c.source = ?2 AND c.settled = 0 AND i.owner = ?1').bind(me, a.connector, now - DAY).first<{ live: number; went: number; kept: number }>())!;
  if (tooMuch(all.length, said.length, s.went + s.kept, s.live + s.went)) { a.also.push(db.prepare('UPDATE came SET missing = ?4 WHERE account = ?1 AND source = ?2 AND ref IN (SELECT value FROM json_each(?3))').bind(me, a.connector, JSON.stringify(all.map(([k]) => k.ref)), now)); return; }
  for (const [, r] of all) { const n: Row = { ...r, version: r.version + 1, updated: now, deleted: now, gone: now }, entry = explain(c, 'removed', r, n, sayRemoved(toItem(r, c.actor)), { by: 'connector', who: a.who }); n.because = null; follow(a, r, n, entry); a.sum.removed++; }
}

/* ---- connected again ---- */
/** A record of something that was kept when its service was disconnected: the same thing, which is theirs again. */
export function rejoined(a: Arriving, k: Came, r: Row, f: Found, mark: string, links: string[]): void {
  const { c } = a, db = c.env.DB, now = +c.now, readonly = f.readonly ? 1 : 0, untouched = r.version === k.version, at = { source: a.connector, ref: f.ref, mark, chip: f.from?.slice(0, 80) ?? k.chip, readonly };
  const done = () => { a.also.push(db.prepare('DELETE FROM came WHERE account = ?1 AND source = ?2 AND ref = ?3').bind(k.account, k.source, k.ref)); };
  if (r.deleted !== null) {
    if (k.gone || r.gone === null) return; const n: Row = { ...merged({ ...r, links: '[]' }, f, links, c.actor.zone), ...at, deleted: null, gone: null, version: r.version + 1, updated: now };
    a.writes.push({ was: r, now: n, entry: explain(c, 'changed', r, n, `Brought back ${quoted(toItem(n, c.actor))}`, { by: 'connector', who: a.who }) }); done(); a.sum.added++; return;
  }
  // (changed into something it has no place for: that's only theirs, and what's there is left as it is)
  if (!untouched && !readonly && a.connector.startsWith('gen1-') && gen1For(r) !== a.connector) { a.also.push(db.prepare('UPDATE came SET settled = 1 WHERE account = ?1 AND source = ?2 AND ref = ?3').bind(k.account, k.source, k.ref)); return; }
  // (from somewhere that only reads, what it says is so, and what only InFlite knows of stays)
  const own = !untouched && readonly ? { ...r, data: JSON.stringify(Object.fromEntries(Object.entries(dataOf(r)).filter(([key]) => OURS[r.type].includes(key)))) } : r, theirs: Row = { ...merged(readonly ? own : r, f, links, c.actor.zone), ...at };
  const n: Row = { ...(untouched || readonly ? theirs : { ...r, links: theirs.links, ...at }), version: r.version + 1 }, news = contentOf(n) !== contentOf(r); if (news) n.updated = now;
  const entry = news ? explain(c, 'changed', r, n, sayChanged(toItem(r, c.actor), toItem(n, c.actor), c.actor.zone, null), { by: 'connector', who: a.who }) : undefined; if (news) n.because = r.because;
  a.writes.push({ was: r, now: n, ...(entry ? { entry } : {}), push: !untouched && !readonly && matters(theirs, n) }); done(); if (news) a.sum.changed++;
}
/** What was kept before that was remembered: an own thing exactly like a record of a whole read is that record, if it was here when they said to keep what this gave. */
export async function ours(c: Ctx, connector: string, found: Row[]): Promise<Map<string, Row>> {
  const out = new Map<string, Row>(); if (!found.length) return out;
  const { results } = await c.env.DB.prepare("SELECT * FROM items i WHERE owner = ?1 AND source = 'inflite' AND ref IS NULL AND deleted IS NULL AND sealed = 0 AND (type, title) IN (SELECT json_extract(value, '$[0]'), json_extract(value, '$[1]') FROM json_each(?2)) AND created <= (SELECT max(at) FROM journal WHERE space = ?1 AND did = 'said' AND say = ?3) AND NOT EXISTS (SELECT 1 FROM came k WHERE k.item = i.id) ORDER BY created, id").bind(c.actor.account, JSON.stringify(found.map((r) => [r.type, r.title])), kept(connector)).all<Row>();
  for (const f of found) { const i = results.findIndex((r) => r.type === f.type && !matters(f, r) && (f.readonly || !connector.startsWith('gen1-') || gen1For(r) === connector)); if (i >= 0) out.set(f.ref!, results.splice(i, 1)[0]!); }
  return out;
}
/** More than a few are one line of history. */
export function inOneLine(a: Arriving, many: number): void {
  if (a.fresh.length <= many) return;
  for (const w of a.fresh) { delete w.entry; w.now.because = null; } a.entries.push(said(a.c, a.c.actor.account, `${count(a.fresh.length, 'thing')} came late from ${placeOf(a)}`, 'connector', a.who));
}
