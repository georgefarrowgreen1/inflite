// Where connectors meet the store: what one read becomes items, and what changed here waits for one to take it back.
// A record is known by whose it is, its connector and its ref. What a person changed here stands until it's been pushed;
// something removed here never comes back by itself; and reading the same thing twice writes nothing.
import { Detail, Refused, data as shapes, prefixOf, type Found, type ItemData, type ItemType } from '@inflite/contract';
import { hashText, ms, newId, together, type Handlers } from '@inflite/server';
import type { Ctx, Env } from './env.ts';
import { arrive, type Listed } from './fitness/arrive.ts';
import { FITNESS, olderSpoke } from './fitness/home.ts';
import { serviceGone } from './fitness/leave.ts';
import { keepNights, nightIn } from './fitness/nights.ts';
import { handedBack } from './fitness/same.ts';
import { partsHere, remember, type Came } from './homes.ts';
import { KEPT, broughtIn, reading, said } from './journal.ts';
import { brake, copyOf, held, inOneLine, late, letGoThere, noted, ours, rejoined, tied, type Arriving } from './late.ts';
import { MARKETS, stays, twins } from './money-moves.ts';
import { keepAlerts, onlyOwn } from './own-alerts.ts';
import { suggest } from './plans.ts';
import { modeOf, type RuleId } from './rules.ts';
import { sourceViews } from './source.ts';
import { ALERT_SAID, Stale, commit, contentOf, dataOf, detachQuietly, emptied, explain, findAll, journalled, leaving, linksOf, onlyAlerts, sameAlerts, settled, sorted, sweep, toItem, type Entry, type Row, type Write } from './store.ts';
import { going, letGo } from './stored.ts';
import { count } from './views/say.ts';
import { dayAt, zoneOr } from './views/when.ts';
import { sayChanged, sayMade, sayRemoved } from './words.ts';
type Core = Handlers<'core', Env>;
/** What a connection is called where a change is told. */
const NAMES: Record<string, string> = { 'gen1-calendar': 'Your calendar', 'gen1-notes': 'Your notes', 'gen1-people': 'Your contacts', 'gen1-reminders': 'Your reminders', 'gen1-day': 'Today', 'gen1-fitness': 'Fitness', 'gen1-markets': 'Money', mail: 'Your mail', icloud: 'iCloud', 'calendar-link': 'Your calendar', 'apple-health': 'Apple Health', 'google-drive': 'Google Drive', strava: 'Strava', garmin: 'Garmin', wahoo: 'Wahoo' };
export const nameOf = (connector: string) => { const one = connector.split('~')[0]!; return NAMES[one] ?? one.charAt(0).toUpperCase() + one.slice(1); };
/** What the history says when one is disconnected and its things stay. (late.ts looks for these words, in what was written before 2.1 too) */
export const kept = (connector: string) => `Disconnected ${nameOf(connector)}, and kept what it gave`;
/** What's remembered of a record so that the same one again is known: the source's own mark, a hash of it, and when it was last pushed. */
export interface Mark { u?: string; h?: string; p?: number }
export const markOf = (r: { mark: string | null }): Mark => { try { return r.mark ? JSON.parse(r.mark) as Mark : {}; } catch { return {}; } };
const RECENT = 120e3, MANY = 10, RIDES = new Set(['strava', 'garmin', 'wahoo', 'apple-health', FITNESS]);

function checked(raw: Record<string, unknown>): Found {
  const f = raw as unknown as Found, shape = Object.hasOwn(shapes, String(f.type)) ? shapes[f.type] : null;
  if (!shape || typeof f.ref !== 'string' || !f.ref || f.ref.length > 400 || typeof f.title !== 'string' || !shape.safeParse(f.data).success) throw new Refused('bad_request', 'A record isn’t one of the shapes InFlite knows.');
  for (const t of [f.starts, f.ends]) if (t !== undefined && Number.isNaN(ms(t))) throw new Refused('bad_request', 'A record has a time that isn’t one.');
  return f;
}
/** A connector isn't told whose account it reads, and writes `acc_me` for whose alert one is. (Before a record is marked, or it would never be known again.) */
const named = (f: Found, me: string): Found => f.type === 'money' && f.data.alerts ? { ...f, data: { ...f.data, alerts: f.data.alerts.map((a) => a.id === 'acc_me' ? { ...a, id: me } : a) } } : f;
/** The row as its source has it now, over what's here: a field the source doesn't hold is left as it is. */
export function merged(r: Row, f: Found, links: string[], zone: string): Row {
  const d: Record<string, unknown> = r.type === f.type ? { ...dataOf(r) as object } : {}, n: Row = { ...r, type: f.type, title: f.title.trim().slice(0, 500) || (f.type === 'document' ? '' : 'Untitled'), chip: f.from?.slice(0, 80) ?? r.chip, readonly: f.readonly ? 1 : 0 };
  for (const [k, v] of Object.entries(f.data)) if (v !== undefined && v !== null) d[k] = v; for (const k of f.clear ?? []) delete d[k];
  if (f.type === 'event' && typeof d.zone === 'string' && zoneOr(d.zone) !== d.zone) delete d.zone;
  // (a reminder says which day of the month it's for only when it isn't the day it's due. Finished here it says so either way, as it may be put off once: that's no change)
  if (r.type === 'task' && f.type === 'task') { const day = dataOf<'task'>(r).repeat?.day, { due, repeat } = d as ItemData['task']; if (day && due && repeat && !repeat.day && (repeat.every === 'month' || repeat.every === 'year') && Number((due.length > 10 ? dayAt(zoneOr(zone), ms(due)) : due).slice(8)) === day) d.repeat = { ...repeat, day }; }
  if (f.starts || f.allDay || f.type === 'event' || f.type === 'activity' || f.type === 'trip') {
    const starts = f.starts ? ms(f.starts) : null, ends = f.ends ? ms(f.ends) : null;
    Object.assign(n, { starts, ends: starts !== null && ends !== null && ends >= starts ? ends : null, all_day: starts === null ? f.allDay ?? null : null, all_day_until: starts === null && f.allDay && f.allDayUntil && f.allDayUntil > f.allDay ? f.allDayUntil : null });
  }
  n.data = JSON.stringify(d); n.links = JSON.stringify([...new Set([...linksOf(r), ...links])].slice(0, 200)); return settled(leaving(r, n));
}
const same = (a: unknown, b: unknown) => JSON.stringify(sorted(a)) === JSON.stringify(sorted(b));
/** Both sides changed it: what only the source changed is taken, and what the person changed stands. */
function reconciled(base: Row, ours: Row, theirs: Row): Row {
  const n = { ...ours }, b = dataOf(base) as Record<string, unknown>, o = dataOf(ours) as Record<string, unknown>, t = dataOf(theirs) as Record<string, unknown>, d = { ...o }, time = (r: Row) => [r.starts, r.ends, r.all_day, r.all_day_until];
  if (ours.title === base.title) n.title = theirs.title;
  if (same(time(ours), time(base))) Object.assign(n, { starts: theirs.starts, ends: theirs.ends, all_day: theirs.all_day, all_day_until: theirs.all_day_until });
  for (const k of new Set([...Object.keys(b), ...Object.keys(t)])) if (same(o[k], b[k])) { if (t[k] === undefined) delete d[k]; else d[k] = t[k]; }
  n.data = JSON.stringify(d); const had = linksOf(base); n.links = JSON.stringify([...new Set([...linksOf(ours), ...linksOf(theirs).filter((l) => !had.includes(l))])].slice(0, 200)); n.chip = theirs.chip; return settled(n);
}
interface Waiting { id: string; item: string; before: string | null; held: number | null; tries: number }
// (the one to-do mail finds is the last day to send a parcel back, which goes with the parcel)
const RULED: Partial<Record<ItemType, RuleId>> = { event: 'bookings', trip: 'bookings', task: 'bookings', money: 'bills' };

const NOTHING = { added: 0, changed: 0, removed: 0, held: 0, late: [] as [string, string][] };
async function apply(c: Ctx, b: { connector: string; items: Record<string, unknown>[]; gone: string[]; whole: boolean; batch?: string; last: boolean; links: boolean; careful: boolean }): Promise<{ added: number; changed: number; removed: number; held: number; late: [string, string][] }> {
  // (once Fitness lives here, what a service says was done goes in by Fitness's own door, and the older one is only a reason to look there)
  if (RIDES.has(b.connector) && (await partsHere(c.env.DB, c.actor.account)).has(FITNESS)) {
    // (a night on its way to the diary as their Fitness came is a night, and no ride)
    const all = b.items.map(checked), isNight = (f: Found) => b.connector === 'apple-health' && f.ref.startsWith('night:'), slept = all.filter(isNight).map((f) => nightIn({ title: f.title, ref: f.ref, data: JSON.stringify(f.data) })), done = all.filter((f): f is Listed => f.type === 'activity' && !isNight(f)), rest = b.items.filter((f) => f.type !== 'activity');
    if (b.connector === FITNESS) { if (b.items.length || b.gone.length) await olderSpoke(c); return NOTHING; }
    const r = done.length || b.gone.length ? await arrive(c, done.map((f) => ({ source: b.connector, ref: f.ref, listed: { ...f, detail: Detail.safeParse(f.detail).data } })), { gone: b.gone.map((ref) => ({ source: b.connector, ref })) }) : NOTHING, o = rest.length ? await stored(c, { ...b, items: rest, gone: [] }) : NOTHING;
    const n = slept.length ? await keepNights(c, b.connector, slept.map(({ day, hrv, rest, minutes }) => ({ day, source: b.connector, hrv: hrv ?? undefined, rest: rest ?? undefined, minutes: minutes ?? undefined }))) : NOTHING;
    return { ...o, added: r.added + o.added + n.added, changed: r.changed + o.changed + n.changed, removed: r.removed + o.removed };
  }
  return stored(c, b, RIDES.has(b.connector));
}
/** `older`: it's of a service whose rides go to Fitness once that's here, which it wasn't a moment ago, and mustn't be as this is written. */
async function stored(c: Ctx, b: Parameters<typeof apply>[1], older = false): ReturnType<typeof apply> {
  const db = c.env.DB, me = c.actor.account, now = +c.now, all = [...new Map(b.items.map((x) => named(checked(x), me)).map((f) => [f.ref, f])).values()], who = nameOf(b.connector), [plain = '', one] = b.connector.split('~');
  const list = (v: unknown) => JSON.stringify(v), own = (r: Row): Row => r.type === 'money' ? { ...r, data: list(onlyOwn(dataOf(r), me)) } : r, marks = new Map<string, string>(await Promise.all(all.map(async (f) => [f.ref, await hashText(list(sorted(f)))] as const)));
  const modes = b.connector === 'mail' ? new Map(await Promise.all((['bookings', 'bills'] as const).map(async (r) => [r, await modeOf(db, c.actor, r)] as const))) : null;
  for (let turn = 0; ; turn++) {
    const { missing, since } = b.whole ? await notHere(c, b, all.map((f) => f.ref), turn) : { missing: [], since: now }, gone = [...new Set([...b.gone, ...missing])];
    const wanted = new Map<string, Set<string>>(); const want = (source: string, ref: string) => { let s = wanted.get(source); if (!s) wanted.set(source, s = new Set()); s.add(ref); };
    for (const f of all) { want(b.connector, f.ref); for (const l of f.links ?? []) for (const [s, ref] of linkOf(b.connector, l)) want(s, ref); } for (const g of gone) want(b.connector, g);
    // (from before there could be several of one kind, the one there was had the plain name, and what it gave is remembered under that)
    if (one) for (const f of all) want(plain, f.ref);
    // (where it lives is asked first: if that changes before the rows are read, what's written is refused, and it's read again)
    const here = (await partsHere(db, me)).has(b.connector), asked = list([...wanted].flatMap(([s, refs]) => [...refs].map((r) => [s, r]))), IN = '(source, ref) IN (SELECT json_extract(value, \'$[0]\'), json_extract(value, \'$[1]\') FROM json_each(?2))';
    const { results: rows } = await db.prepare(`SELECT * FROM items WHERE owner = ?1 AND ref IS NOT NULL AND ${IN}`).bind(me, asked).all<Row>();
    const { results: came } = await db.prepare(`SELECT * FROM came WHERE account = ?1 AND ${IN}`).bind(me, asked).all<Came>(), were = new Map(came.map((k) => [`${k.source}\n${k.ref}`, k])), things = await findAll(db, came.flatMap((k) => [k.item, ...copyOf(k)]));
    const before = (f: Found) => { const k = one ? were.get(`${plain}\n${f.ref}`) : undefined, r = k && things.get(k.item); return r && r.source !== 'inflite' ? undefined : k; }, wasKept = (f: Found) => were.get(`${b.connector}\n${f.ref}`) ?? before(f);
    const { results: pending } = await db.prepare('SELECT id, item, before, held, tries FROM outbox WHERE account = ?1 AND connector = ?2').bind(me, b.connector).all<Waiting>();
    // (what a file brought once and has gone for good can be brought in again by hand: the empty row it left lets go of what it was known as)
    const over = b.connector === 'file' ? rows.filter((r) => r.deleted !== null && (r.deleted <= now - KEPT || (r.title === '' && r.data === emptied(r.type).data))) : [];
    const known = new Map(rows.filter((r) => !over.includes(r)).map((r) => [`${r.source}\n${r.ref}`, r])), waits = new Map(pending.map((o) => [o.item, o])), ids = new Map([...came.flatMap((k) => things.get(k.item)?.owner === me ? [[`${k.source}\n${k.ref}`, k.item] as const] : []), ...[...known].map(([k, r]) => [k, r.id] as const)]);
    // (made at the source a moment ago, and read back before the answer to that came: it's the same one)
    const sent = pending.filter((o) => o.tries > 0), { results: unnamed } = sent.length ? await db.prepare('SELECT * FROM items WHERE ref IS NULL AND id IN (SELECT value FROM json_each(?1))').bind(list(sent.map((o) => o.item))).all<Row>() : { results: [] as Row[] };
    const writes: Write[] = over.map((r) => ({ was: r, now: { ...r, ref: null, mark: null, version: r.version + 1, updated: now } })), also: D1PreparedStatement[] = [], entries: Entry[] = [], quiet: { id: string; mark: string }[] = [], sum = { added: 0, changed: 0, removed: 0, held: 0, late: [] as [string, string][] }, plans: Found[] = [], made: Write[] = [], a: Arriving = { c, connector: b.connector, who, here, links: b.links, rows: things, fresh: [], untold: [], there: [], ...here && b.connector === MARKETS ? { twins: await twins(db, me, all.filter((f) => { const k = wasKept(f); const r = k && things.get(k.item); return !r || r.deleted !== null || r.space !== me; })) } : {}, met: [], seen: [], writes, also, entries, sum };
    // (a file isn't a source that goes on being right: it only adds, what's here stays as they have it, and all it gave is as old as its line of history)
    const file = b.connector === 'file' && b.batch ? await reading(c, b.batch) : null;
    const at = (f: Found) => { if (file) return file.at; const t = f.updated ? Date.parse(f.updated) : NaN; return t > 946684800000 && t < now ? t : now; };
    const fresh = (f: Found, id: string, mark: string | null, links: string[]) => merged({ id, type: f.type, title: '', space: me, owner: me, source: b.connector, ref: f.ref, sealed: 0, readonly: 0, starts: null, ends: null, all_day: null, all_day_until: null, repeats: 0, links: '[]', data: '{}', because: null, mark, chip: null, version: 1, seq: 0, created: at(f), updated: at(f), deleted: null, gone: null }, f, links, c.actor.zone);
    // (kept when this was disconnected, before what it was known as was: the same thing exactly is the same one)
    const owned = b.whole && !here && !modes ? await ours(c, b.connector, all.filter((f) => !known.has(`${b.connector}\n${f.ref}`) && !wasKept(f)).map((f) => fresh(f, '', null, []))) : new Map<string, Row>();
    for (const [ref, r] of owned) ids.set(`${b.connector}\n${ref}`, r.id);
    for (const f of all) { const k = `${b.connector}\n${f.ref}`, kept = before(f); if (!ids.has(k)) ids.set(k, kept && things.get(kept.item)?.owner === me ? kept.item : newId(prefixOf(f.type))); }
    for (const f of all) {
      const key = `${b.connector}\n${f.ref}`, mark = list({ ...(f.updated ? { u: f.updated } : {}), h: marks.get(f.ref) } satisfies Mark), links = (f.links ?? []).flatMap((l) => { const own = b.connector.startsWith('gen1-') ? OWN.exec(l) : null; if (own) return [own[1]!]; for (const at of linkOf(b.connector, l)) { const id = ids.get(at.join('\n')); if (id) return [id]; } return []; });
      const was = known.get(key) ?? null, k = was ? undefined : wasKept(f), same = owned.get(f.ref);
      if (k) { const r = things.get(k.item); if (k.settled || !r || r.sealed || (r.owner !== me && (here || r.deleted !== null))) continue; if (r.owner === me) { (here ? late : rejoined)(a, k, r, f, mark, links); continue; } also.push(db.prepare('DELETE FROM came WHERE account = ?1 AND source = ?2 AND ref = ?3').bind(me, k.source, k.ref)); }
      if (same) { const now: Row = { ...fresh(f, same.id, mark, [...linksOf(same), ...links]), data: same.data, space: same.space, created: same.created, updated: same.updated, because: same.because, version: same.version + 1 }; writes.push({ was: same, now }); continue; }
      if (!was) { const i = unnamed.findIndex((r) => r.type === f.type && r.title === f.title.trim() && r.starts === (f.starts ? ms(f.starts) : null) && r.all_day === (f.allDay ?? null)); if (i >= 0) { const [r] = unnamed.splice(i, 1); quiet.push({ id: r!.id, mark }); also.push(db.prepare('UPDATE items SET ref = ?2 WHERE id = ?1 AND ref IS NULL').bind(r!.id, f.ref)); continue; } }
      if (was && (file || (was.deleted !== null && was.gone === null))) continue;
      const had = was ? markOf(was) : {}; if (was && was.deleted === null && (had.h === marks.get(f.ref) || (f.updated !== undefined && had.u === f.updated))) { tied(a, was, links); continue; }
      if (!was) {
        const mode = f.ref.startsWith('ask:') ? undefined : modes?.get(RULED[f.type] as 'bookings' | 'bills'); // (a time they offered, and somebody picked: that's theirs already, and nothing that was found)
        if (mode === 'quiet') continue; if (mode === 'suggest') { plans.push(f); continue; }
        const r = fresh(f, ids.get(key)!, mark, links); await keepAlerts(db, me, null, r); if (here && !f.readonly) { late(a, null, r, f, mark, links); continue; }
        const w: Write = { was: null, now: r }; w.entry = mode ? explain(c, 'made', null, r, sayMade(toItem(r, c.actor)), { by: 'rule', who: 'Mail', title: 'From your mail' }) : { ...explain(c, 'made', null, r, sayMade(toItem(r, c.actor)), { by: 'connector', who }), before: null };
        writes.push(w); sum.added++; if (!mode) made.push(w); continue;
      }
      if (was.deleted !== null) { const r = { ...merged({ ...was, links: '[]', because: null }, f, links, c.actor.zone), mark, deleted: null, gone: null, version: was.version + 1, updated: now }; await keepAlerts(db, me, was, r); writes.push({ was, now: r, entry: explain(c, 'changed', was, r, `Brought back ${sayMade(toItem(r, c.actor)).slice(6)}`, { by: 'connector', who }) }); sum.added++; continue; }
      const wait = waits.get(was.id), base = wait?.before ? JSON.parse(wait.before) as Row : null; if (wait && !base) { quiet.push({ id: was.id, mark }); continue; }
      const theirs = merged(base ?? was, f, links, c.actor.zone), next = base ? reconciled(own(base), own(was), own(theirs)) : { ...theirs }; await keepAlerts(db, me, was, next);
      if (wait) also.push(db.prepare('UPDATE outbox SET before = ?2 WHERE id = ?1').bind(wait.id, JSON.stringify(theirs)));
      if (contentOf(next) === contentOf(was) && sameAlerts(next, was) && next.chip === was.chip && next.readonly === was.readonly) { quiet.push({ id: was.id, mark }); continue; }
      const r: Row = { ...next, mark, version: was.version + 1, updated: now }, moved = r.starts !== was.starts || r.all_day !== was.all_day, kept = was.because;
      const entry = explain(c, 'changed', was, r, onlyAlerts(was, r) ? ALERT_SAID : sayChanged(toItem(was, c.actor), toItem(r, c.actor), c.actor.zone, null), { by: 'connector', who }); r.because = moved ? null : kept;
      writes.push({ was, now: r, entry, push: !!wait }); sum.changed++;
    }
    const back = new Set(all.map((f) => f.ref)), going = gone.filter((ref) => !back.has(ref)), justSent = (ref: string, r: Row) => { const p = markOf(r).p; return missing.includes(ref) && p !== undefined && p > since - RECENT; };
    if (here) await letGoThere(a, going.flatMap((ref) => { const k = known.has(`${b.connector}\n${ref}`) ? undefined : were.get(`${b.connector}\n${ref}`), r = k && things.get(k.item); return r ? [[k, r] as const] : []; }));
    // (before a part moves: what would go, if that's too much to believe, is kept until they've been asked)
    const doubted = new Set(b.careful && !here ? await brake(a, going.flatMap((ref) => { const r = known.get(`${b.connector}\n${ref}`); return r && r.deleted === null && !r.readonly && !waits.has(r.id) && !justSent(ref, r) ? [r] : []; })) : []); sum.held = doubted.size;
    for (const ref of going) {
      const was = known.get(`${b.connector}\n${ref}`); if (!was || was.deleted !== null || doubted.has(was.id) || justSent(ref, was)) continue;
      if (waits.has(was.id)) {
        // (they changed it here and the source has let it go: it's theirs now, not lost)
        const r: Row = { ...was, version: was.version + 1, updated: now }; detachQuietly(r);
        writes.push({ was, now: r, entry: explain(c, 'changed', was, r, `Kept ${sayMade(toItem(r, c.actor)).slice(6)}, which ${who.toLowerCase().startsWith('your') ? who.toLowerCase() : who} no longer has`, { by: 'connector', who, title: 'Only in InFlite now', text: `It was removed from ${who.toLowerCase().startsWith('your') ? who.toLowerCase() : who}, and kept because you’d changed it here.` }) });
        also.push(db.prepare('DELETE FROM outbox WHERE id = ?1').bind(waits.get(was.id)!.id)); sum.changed++; continue;
      }
      const r: Row = { ...was, version: was.version + 1, updated: now, deleted: now, gone: now }; writes.push({ was, now: r, entry: explain(c, 'removed', was, r, sayRemoved(toItem(was, c.actor)), { by: 'connector', who }) }); r.because = null; sum.removed++;
    }
    // (a first sync is one line of history, not a thousand)
    if (file && made.length) { for (const w of made) { delete w.entry; } also.push(...broughtIn(c, file, made.map((w) => w.now))); }
    else if (made.length > MANY) { for (const w of made) { delete w.entry; } entries.push(said(c, me, `${who} added ${count(made.length, 'thing')}`, 'connector', who)); }
    if (here) inOneLine(a, MANY);
    if (quiet.length) also.push(db.prepare("UPDATE items SET mark = json_extract(w.value, '$.mark') FROM json_each(?1) w WHERE items.id = json_extract(w.value, '$.id')").bind(list(quiet)));
    if (b.whole && b.last) also.push(db.prepare('DELETE FROM wholes WHERE account = ?1 AND connector = ?2').bind(me, b.connector));
    // (whatever way it came, a money item of theirs that others can see keeps everyone else's alerts)
    for (const w of writes) if (w.now.type === 'money') await keepAlerts(db, me, w.was, w.now);
    also.push(...noted(a), ...journalled(db, entries)); if (older) also.push(db.prepare('INSERT INTO guard (ok) SELECT NOT EXISTS (SELECT 1 FROM homes WHERE account = ?1 AND part = ?2 AND back IS NULL)').bind(me, FITNESS));
    try { await commit(db, writes, also); } catch (e) { if (!(e instanceof Stale)) throw e; if (older && (await partsHere(db, me)).has(FITNESS)) return apply(c, b); if (turn < 4) continue; throw new Refused('busy'); }
    for (const w of writes) c.touch(w.now.space, 'items', w.now.seq); if (here) sum.held = await held(db, me, b.connector);
    for (const f of plans) { const { type, title, starts, ends, allDay, allDayUntil } = f; await suggest(c, `mail:${f.ref}`, type === 'money' ? `Put “${title}” in your day?` : `Add “${title}” to your day?`, [{ id: 's1', do: 'create', say: sayMade({ type, title, sealed: false } as Parameters<typeof sayMade>[0]).replace('Added', 'Add'), item: { type, title, starts, ends, allDay, allDayUntil, data: f.data } as never, args: { ref: f.ref } }]); }
    return sum;
  }
}
/** An item by its own id, which only the older InFlite may name, whether or not it's here yet. */
const OWN = /^inflite:(itm_[A-Za-z0-9_-]{1,80})$/;
/** What a link may name, likeliest first: a ref of the connector's own can have a colon in it too. */
const linkOf = (own: string, l: string): [string, string][] => { const m = /^([a-z][a-z0-9-]{1,39}):(.+)$/s.exec(l); return m ? [[own, l], [m[1]!, m[2]!]] : [[own, l]]; };
/** The refs of a whole-set sync that weren't in it, once its last part has come. */
async function notHere(c: Ctx, b: { connector: string; batch?: string; last: boolean }, refs: string[], turn: number): Promise<{ missing: string[]; since: number }> {
  const db = c.env.DB, me = c.actor.account, now = +c.now, list = JSON.stringify(refs);
  if (!b.last) {
    if (!turn) await together(db, [db.prepare('DELETE FROM wholes WHERE account = ?1 AND connector = ?2 AND (batch <> ?3 OR at < ?4)').bind(me, b.connector, b.batch ?? '', now - 864e5), db.prepare('INSERT INTO wholes (account, connector, batch, part, refs, at) VALUES (?1, ?2, ?3, ?4, ?5, ?6)').bind(me, b.connector, b.batch ?? '', newId('prt'), list, now)]);
    return { missing: [], since: now };
  }
  const { results } = await db.prepare('SELECT ref FROM items WHERE owner = ?1 AND source = ?2 AND ref IS NOT NULL AND deleted IS NULL AND ref NOT IN (SELECT value FROM json_each(?4)) AND ref NOT IN (SELECT j.value FROM wholes w, json_each(w.refs) j WHERE w.account = ?1 AND w.connector = ?2 AND w.batch = ?3)').bind(me, b.connector, b.batch ?? '', list).all<{ ref: string }>();
  return { missing: results.map((r) => r.ref), since: await db.prepare('SELECT min(at) AS at FROM wholes WHERE account = ?1 AND connector = ?2 AND batch = ?3').bind(me, b.connector, b.batch ?? '').first<number | null>('at') ?? now };
}

const HOLD = 5 * 60e3;
export const outside: Pick<Core, 'item.apply' | 'outbox.take' | 'outbox.done' | 'source.end' | 'source.hand'> = {
  ...sourceViews,
  async 'item.apply'(c) { return apply(c, c.body); },
  async 'outbox.take'(c) {
    const db = c.env.DB, me = c.actor.account, { connector, limit } = c.body, now = +c.now, due = 'SELECT id FROM outbox WHERE account = ?1 AND connector = ?2 AND due <= ?3 AND (held IS NULL OR held < ?4) ORDER BY at, id LIMIT ?5';
    const [, taken] = await together(db, [
      // (added and removed again before the source ever heard of it; or a feed's, which an undo before 2.1.3 could put on its way to be made there)
      db.prepare('DELETE FROM outbox WHERE account = ?1 AND connector = ?2 AND held IS NULL AND tries = 0 AND item IN (SELECT id FROM items WHERE ref IS NULL AND (deleted IS NOT NULL OR readonly = 1))').bind(me, connector),
      db.prepare(`UPDATE outbox SET held = ?3, took = version, tries = tries + 1, did = (SELECT CASE WHEN i.deleted IS NOT NULL THEN 'removed' WHEN i.ref IS NULL THEN 'made' ELSE 'changed' END FROM items i WHERE i.id = outbox.item) WHERE id IN (${due}) RETURNING id, item, did, before, tries, at`).bind(me, connector, now, now - HOLD, limit),
    ]);
    const out = (taken!.results as { id: string; item: string; did: 'made' | 'changed' | 'removed'; before: string | null; tries: number; at: number }[]).sort((a, b) => a.at - b.at);
    const { results } = await db.prepare('SELECT * FROM items WHERE id IN (SELECT value FROM json_each(?1))').bind(JSON.stringify(out.map((o) => o.item))).all<Row>(), rows = new Map(results.map((r) => [r.id, r]));
    return { changes: out.flatMap((o) => { const r = rows.get(o.item); return r ? [{ id: o.id, did: o.did, item: toItem(r, c.actor), ...(o.before ? { before: toItem(JSON.parse(o.before) as Row, c.actor) } : {}), tries: o.tries }] : []; }) };
  },
  async 'outbox.done'(c) {
    const db = c.env.DB, b = c.body, now = +c.now;
    for (let turn = 0; ; turn++) {
      const o = await db.prepare('SELECT * FROM outbox WHERE id = ?1 AND account = ?2').bind(b.id, c.actor.account).first<Waiting & { connector: string; did: string; version: number; took: number | null; before: string | null }>(); if (!o) return { ok: true };
      const row = await db.prepare('SELECT * FROM items WHERE id = ?1').bind(o.item).first<Row>(), newer = o.version !== o.took, finished = db.prepare('DELETE FROM outbox WHERE id = ?1 AND version = ?2').bind(o.id, o.version), again = (seconds: number) => db.prepare('UPDATE outbox SET held = NULL, due = ?2, error = ?3 WHERE id = ?1').bind(o.id, now + seconds * 1000, b.message ?? null);
      if (!row) { await finished.run(); return { ok: true }; }
      try {
        if (!b.ok) {
          if (b.again !== undefined) { await again(Math.max(1, b.again)).run(); return { ok: true }; }
          // (what was tried has been changed since: the newer one has its own chance)
          if (newer) { if (row.deleted !== null && row.ref === null) await finished.run(); else await together(db, [again(0), db.prepare('UPDATE outbox SET tries = 1 WHERE id = ?1').bind(o.id)]); return { ok: true }; }
          await refused(c, row, o, b.message, again, finished); return { ok: true };
        }
        // the source has it: remember how it's known there, and that reading it back is no news
        const ref = o.did === 'removed' ? row.deleted === null ? null : row.ref : b.ref ?? row.ref, mark = JSON.stringify({ ...(b.updated ? { u: b.updated } : {}), p: now } satisfies Mark), also: D1PreparedStatement[] = [];
        if (o.did !== 'removed' && ref === null) {
          // (it has no place for this one, which stays only here)
          if (row.deleted === null) { const next: Row = { ...row, version: row.version + 1, updated: row.updated }; detachQuietly(next); next.because = row.because; await commit(db, [{ was: row, now: next }], [db.prepare('DELETE FROM outbox WHERE id = ?1').bind(o.id)]); c.touch(next.space, 'items', next.seq); } else await finished.run();
          return { ok: true };
        }
        also.push(db.prepare('UPDATE items SET ref = ?2, mark = ?3 WHERE id = ?1').bind(row.id, ref, o.did === 'removed' && ref === null ? null : mark));
        // (changed again while it was on its way: what the source has now is what was sent, and the rest follows)
        also.push(newer ? db.prepare('UPDATE outbox SET held = NULL, took = NULL, due = ?2, tries = 0, error = NULL, before = coalesce((SELECT j.after FROM journal j WHERE j.item = outbox.item AND j.version = outbox.took ORDER BY j.at DESC LIMIT 1), before) WHERE id = ?1').bind(o.id, now) : finished);
        await together(db, also); return { ok: true };
      } catch (e) { if (e instanceof Stale && turn < 4) continue; if (/items\.ref|UNIQUE/i.test(String((e as Error).message))) { await twin(c, row, b.ref!, o.id); return { ok: true }; } throw e; }
    }
  },
  async 'source.end'(c) {
    const { connector, keep } = c.body, db = c.env.DB, me = c.actor.account;
    // (once Fitness lives here a ride is InFlite's own, whoever told us of it: those only this service knew of go with the rest)
    const here = !keep && RIDES.has(connector) && connector !== FITNESS && (await partsHere(db, me)).has(FITNESS); if (here) await handedBack(c, me, connector); const rides = here ? await serviceGone(c.env, me, connector) : null;
    const r = await sweep(db, { where: `owner = ?1 AND (source = ?2${rides ? ' OR id IN (SELECT value FROM json_each(?3))' : ''})`, binds: [me, connector, ...rides ? [JSON.stringify(rides.items)] : []], keep, now: +c.now, first: keep ? [remember(db, { where: 'owner = ?1 AND source = ?2', settled: '0', binds: [me, connector], now: +c.now })] : [], also: [...rides ? [...rides.also, ...going(db, rides.keys, +c.now)] : [], db.prepare('DELETE FROM outbox WHERE account = ?1 AND connector = ?2').bind(me, connector), db.prepare('DELETE FROM wholes WHERE account = ?1 AND connector = ?2').bind(me, connector), ...journalled(db, [said(c, me, keep ? kept(connector) : `Disconnected ${nameOf(connector)}, and removed what it gave`, 'you', c.actor.name)])] });
    if (rides) await letGo(c.env, rides.keys, +c.now); for (const [space, seq] of r.seqs) c.touch(space, 'items', seq); c.touch(me); if (rides) { c.touch(me, 'fitness'); c.touch(me, 'gone'); } return { removed: keep ? 0 : r.count };
  },
};
/** The source won't have it, now or later. What it has is what's true, so the change is put back and says why. */
async function refused(c: Ctx, row: Row, o: Waiting & { connector: string; did: string }, message: string | undefined, again: (s: number) => D1PreparedStatement, finished: D1PreparedStatement) {
  const db = c.env.DB, who = nameOf(o.connector), now = +c.now, text = message ?? `${who} wouldn’t take that change.`;
  // (one it was never known to have stays removed; a copy that must go from there, because it's sealed here now, is asked for until it has gone)
  if (o.did === 'removed' && row.ref === null) { await finished.run(); return; }
  if (o.did === 'removed' && row.title === '' && row.because === null && !o.before) { await again(86400).run(); return; }
  const before = o.before ? JSON.parse(o.before) as Row : null, next: Row = o.did === 'made' || !before ? { ...row } : { ...before, space: row.space, owner: row.owner, ref: row.ref, source: row.source, mark: null, links: row.links, seq: 0 };
  if (o.did === 'made') detachQuietly(next); Object.assign(next, { version: row.version + 1, updated: now, deleted: null, gone: null }); await keepAlerts(db, c.actor.account, row, next);
  // (investments going back to the older InFlite left what they'd bought and sold here behind. It stays, so it has them again)
  const more = o.did === 'made' && o.connector === MARKETS ? await stays(c, next) : [];
  const say = o.did === 'made' ? `Kept ${sayMade(toItem(next, c.actor)).slice(6)} only in InFlite` : `Put back ${sayMade(toItem(next, c.actor)).slice(6)}, because ${who} wouldn’t take the change`;
  const entry = explain(c, 'changed', row, next, say, { by: 'connector', who, title: o.did === 'made' ? 'Only in InFlite' : 'Put back', text }); await commit(db, [{ was: row, now: next, entry }], [finished, ...more]); c.touch(next.space, 'items', next.seq);
}
/** It was read back as a new item before we heard it had been made: the one the person made stands, and the other goes. */
async function twin(c: Ctx, row: Row, ref: string, out: string) {
  const db = c.env.DB, other = await db.prepare('SELECT * FROM items WHERE owner = ?1 AND source = ?2 AND ref = ?3').bind(row.owner, row.source, ref).first<Row>(); if (!other || other.id === row.id) return;
  const gone: Row = { ...other, ...emptied(other.type), ref: null, mark: null, because: null, version: other.version + 1, updated: +c.now, deleted: +c.now };
  await commit(db, [{ was: other, now: gone }], [db.prepare('UPDATE items SET ref = ?2 WHERE id = ?1').bind(row.id, ref), db.prepare('UPDATE outbox SET held = NULL, due = ?2 WHERE id = ?1').bind(out, +c.now)]); c.touch(gone.space, 'items', gone.seq);
}
