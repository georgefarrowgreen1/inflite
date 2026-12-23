// Whether two records are one outing, and joining or parting them when a person says so.
import { Refused } from '@inflite/contract';
import type { Worked } from '@inflite/fit';
import { newId, type Handlers } from '@inflite/server';
import type { Ctx, Env } from '../env.ts';
import { said as line } from '../journal.ts';
import { dataOf, emptied, journalled, linksOf, toItem, type Row, type Write } from '../store.ts';
import { quoted } from '../words.ts';
import { activityViews, mine } from './activities.ts';
import { betterOf, fromSession, toSessions, wins } from './arrive.ts';
import { inTurn, letGo, openStreams, putStreams, reread, unnamed } from './bytes.ts';
import { reshown, sharesJoined } from './shares.ts';
import { blankFit, known, numbersFor, saidOf, save, settle, steadily, usedOf, workedWith, wroteOf, type Change, type Fit, type Known, type Nums, type Saving, type Settled, type Src } from './work.ts';

const at = (s: Pick<Src, 'source' | 'ref'>) => `${s.source}\n${s.ref}`, FETCHED = new Set(['garmin', 'wahoo', 'strava']);
const BUSY = () => new Refused('busy', 'That’s changing just now. Try again in a moment.', { retry: 5 }), NO_FILE = { file: null, name: null, kind: null, size: 0, sha: null, streams: null, streams_size: 0 };
const fileOf = (f: Fit): Change['file'] & object => ({ file: f.file, name: f.name, kind: f.kind, size: f.size, sha: f.sha, streams: f.streams, streams_size: f.streams_size });
interface Recast { settled: Settled; sources: Map<string, Src>; named: string[]; freed: string[] }
/** One worked out again without the recording it had, from the next best there is: one kept beside it, one a service can be asked for again, or only what's said of it. */
async function without(c: Ctx, me: string, nums: Nums, k: { id: string; was: Row | null; fit: Fit }, sources: Src[]): Promise<Recast> {
  const next = betterOf(sources), { fit } = k, named: string[] = [], base = { ...k, again: true as const }, put = new Map<string, Src>();
  if (next?.key) {
    const said = saidOf(next), w = await reread(c, nums, next.key, said.name ?? '', said.rec?.start ?? null, fit.sport); if (w) {
      const s = await putStreams(c, w.streams), n: Src = { ...next, key: null, kind: null, size: 0, at: +c.now }, all = sources.map((x) => x === next ? n : x); named.push(s.key); put.set(at(n), n);
      return { settled: await settle(c, me, nums, { ...base, sources: all, worked: w, file: { file: next.key, name: said.name ?? null, kind: next.kind, size: next.size, sha: next.sha, streams: s.key, streams_size: s.size } }), sources: put, named, freed: [] };
    }
  }
  // (the first that would have it is asked, as when it was new. One that has none says so again)
  const ask = sources.some((s) => s.file === 'wanted') ? undefined : ['garmin', 'wahoo', 'strava'].flatMap((n) => sources.filter((s) => s.source === n && s.gone === null && (s.file === 'passed' || s.file === 'none' && !saidOf(s).older) && saidOf(s).start !== undefined))[0], all = sources.map((s) => { if (s !== ask) return s; const n: Src = { ...s, file: 'wanted', tries: 0, due: null, at: +c.now }; put.set(at(n), n); return n; });
  return { settled: await settle(c, me, nums, { ...base, fit: { ...fit, ...NO_FILE, laps: null, line: null, shape: null, worked: 0 }, sources: all, file: NO_FILE }), sources: put, named, freed: [] };
}
/** Works one out again, from its samples, its file, or what's left of it. */
export async function recast(c: Ctx, me: string, nums: Nums, k: Known): Promise<void> {
  const fit = k.fit!; let r: Recast;
  if (fit.streams && await c.env.FILES.head(fit.streams)) r = { settled: await settle(c, me, nums, { id: k.row.id, was: k.row, fit, sources: k.sources, again: true }), sources: new Map(), named: [], freed: [] };
  else if (fit.file) {
    const used = usedOf(k.sources), w = await reread(c, nums, fit.file, fit.name ?? '', used ? saidOf(used).rec?.start ?? null : null, fit.sport), s = w && await putStreams(c, w.streams);
    r = { settled: await settle(c, me, nums, { id: k.row.id, was: k.row, fit, sources: k.sources, again: true, ...(w && s ? { worked: w, file: { file: fit.file, name: fit.name, kind: fit.kind, size: fit.size, sha: fit.sha, streams: s.key, streams_size: s.size } } : {}) }), sources: new Map(), named: s ? [s.key] : [], freed: s && fit.streams ? [fit.streams] : [] };
  } else r = await without(c, me, nums, { id: k.row.id, was: k.row, fit }, k.sources);
  await put(c, me, r, { nums, steps: [r.settled], sources: [...r.sources].map(([n, now]) => ({ now, was: k.sources.find((x) => at(x) === n)! })), named: r.named, freed: r.freed });
}
/** Saves it, and leaves nothing in the store that no row names, whichever way that goes. */
async function put(c: Ctx, me: string, r: { named: string[] }, o: Saving): Promise<void> { try { await save(c, me, o); } catch (e) { await unnamed(c.env, r.named, e); throw e; } if (o.freed?.length) await letGo(c.env, o.freed); }

/** What a twin was, in `carried`: its row, what pointed at it, where it came from, and what they'd said of it there. */
interface More { links: string[]; sources: [string, string][]; fit: Pick<Fit, 'effort' | 'gear' | 'wrote' | 'device' | 'was'>; /** what the one it was joined to said, when that was written in by hand and nothing else is left to say it */ into?: { row: Pick<Row, 'starts' | 'ends' | 'all_day' | 'data'>; fit: Pick<Fit, 'effort' | 'gear' | 'wrote' | 'device'> } }
const theirs = (k: Known, what: 'title' | 'notes') => { const now = what === 'title' ? k.row.title : dataOf<'activity'>(k.row).notes; return now && now !== wroteOf(k.fit)[what] ? now : undefined; };
const repointed = (r: Row, from: string, to: string, now: number): Row => ({ ...r, links: JSON.stringify([...new Set(linksOf(r).map((l) => l === from ? to : l))].filter((l) => l !== r.id)), version: r.version + 1, updated: now });

/** What was joined to ?2 from a service, that service gone since or not (leave.ts), and not from another they'd written in. */
const JOINED = "area = 'fitness' AND kind = 'twin' AND item = ?2 AND (json_array_length(more, '$.sources') > 0 OR raw = '{}')";
/** `source` is to go, with all it gave. What someone wrote in by hand and was joined to a record there since, by them or by itself, is theirs again as it was: its times and its figures as they had them, and its name and notes as they are now. */
export async function handedBack(c: Ctx, me: string, source: string): Promise<void> {
  // (what they wrote before anything else said it isn't down as what a source put there, and every source gives a name)
  const db = c.env.DB, { results } = await db.prepare(`SELECT DISTINCT s.item FROM fit_sources s JOIN fit_activities a ON a.item = s.item JOIN items i ON i.id = s.item WHERE s.account = ?1 AND s.source = ?2 AND i.gone IS NULL AND NOT EXISTS (SELECT 1 FROM fit_sources o WHERE o.item = s.item AND o.source <> ?2)
    AND (json_type(a.wrote, '$.title') IS NULL OR EXISTS (SELECT 1 FROM carried t WHERE t.account = ?1 AND t.area = 'fitness' AND t.kind = 'twin' AND t.item = s.item AND json_extract(t.more, '$.into') IS NOT NULL))`).bind(me, source).all<{ item: string }>(); if (!results.length) return; const nums = await numbersFor(c, me);
  for (const { item: id } of results) await steadily(async () => {
    const k = (await known(db, [id])).get(id); if (!k?.fit || !k.sources.length || k.sources.some((s) => s.source !== source)) return; const twin = await db.prepare(`SELECT more FROM carried WHERE account = ?1 AND ${JOINED} AND json_extract(more, '$.into') IS NOT NULL LIMIT 1`).bind(me, id).first<string>('more'), into = twin ? (JSON.parse(twin) as More).into : undefined, notes = theirs(k, 'notes');
    const { notes: _, ...data } = JSON.parse(into?.row.data ?? k.row.data) as Record<string, unknown>, was: Row = { ...k.row, ...into?.row, data: JSON.stringify({ ...data, ...(notes ? { notes } : {}) }) }, f = { ...k.fit, device: null, ...into?.fit }, r = await without(c, me, nums, { id, was, fit: f }, []); Object.assign(r.settled, { was: k.row, before: k.fit });
    const row = r.settled.row, keys = [k.fit.file, k.fit.streams, ...k.sources.map((s) => s.key)].flatMap((x) => x ?? []);
    await put(c, me, r, { nums, steps: [r.settled], freed: keys, entries: journalled(db, [{ ...line(c, me, `Kept ${quoted(toItem(row, c.actor))}, as you wrote it in`, 'you', c.actor.name), item: id }]), also: [db.prepare('DELETE FROM fit_sources WHERE account = ?1 AND source = ?2 AND item = ?3').bind(me, source, id),
      db.prepare(`DELETE FROM carried WHERE account = ?1 AND ${JOINED}`).bind(me, id)] }); await reshown(c, [id]);
  }, BUSY);
}

export const sameViews: Pick<Handlers<'core', Env>, 'fitness.join' | 'fitness.part'> = {
  async 'fitness.join'(c) {
    const db = c.env.DB, me = c.actor.account, nums = await numbersFor(c, me), into = await steadily(async () => {
      const a = await mine(c, c.params.id), b = await mine(c, c.body.other), now = +c.now; if (a.row.id === b.row.id) return a.row.id; const id = a.row.id, lost = b.row.id;
      // (one they wrote in themselves gives way to what a recording or a service says, all but its name and its notes)
      const written = (k: Known): Fit => { if (k.sources.length) return k.fit!; const { title, notes, ...rest } = { title: k.row.title, starts: k.row.starts ?? undefined, ends: k.row.ends ?? undefined, ...dataOf<'activity'>(k.row) }; void title; void notes; return { ...k.fit!, wrote: JSON.stringify(rest) }; };
      const [ua, ub] = [usedOf(a.sources), usedOf(b.sources)], ra = ua && saidOf(ua).rec, rb = ub && saidOf(ub).rec, freed: string[] = []; let fit = b.sources.length ? written(a) : a.fit!; let sources = [...a.sources, ...b.sources.map((s) => ({ ...s, item: id, at: now }))];
      const takes = !!b.fit!.file && (!a.fit!.file || !!rb && wins({ s: ub!, rec: rb }, { s: ua ?? ub!, rec: ra ?? undefined })), off = takes ? { u: ua, f: a.fit! } : { u: ub, f: b.fit! };
      // (whichever isn't used is kept, though a service gave it: joined by mistake, each has to be whole again)
      if (off.f.file && off.u) sources = sources.map((s) => at(s) === at(off.u!) ? { ...s, key: off.f.file, kind: off.f.kind, size: off.f.size, sha: off.f.sha, at: now } : s); if (off.f.streams) freed.push(off.f.streams);
      if (takes) { const f = b.fit!; fit = { ...fit, ...fileOf(f), laps: f.laps, line: f.line, shape: f.shape, device: f.device, seconds: f.seconds, metres: f.metres, climb: f.climb, load: f.load, how: f.how, sums: f.sums, was: fit.was ?? f.was, worked: 0 }; }
      const notes = theirs(b, 'notes'), named = theirs(b, 'title'), keep = fit.session ?? b.fit!.session, s = await settle(c, me, nums, { id, was: a.row, fit, sources, again: takes, set: { ...(notes ? { notes } : {}), effort: fit.effort ?? b.fit!.effort, gear: fit.gear ?? b.fit!.gear, session: keep } });
      if (named && !theirs(a, 'title')) s.row.title = named;
      const { results: near } = await db.prepare('SELECT i.* FROM links l JOIN items i ON i.id = l.item WHERE l.other = ?1 AND i.deleted IS NULL AND i.owner = ?2 AND i.id <> ?3').bind(lost, me, id).all<Row>(), linking = near.filter((r) => linksOf(r).includes(lost)); s.row.links = JSON.stringify([...new Set([...linksOf(s.row), ...linksOf(b.row)])].filter((l) => l !== id && l !== lost).slice(0, 200));
      const gone: Row = { ...b.row, ...emptied('activity'), starts: null, ends: null, all_day: null, all_day_until: null, because: null, version: b.row.version + 1, updated: now, deleted: now, gone: now }, spare = b.fit!.session && b.fit!.session !== keep ? await fromSession(c, b.fit!.session, lost) : { writes: [], also: [] };
      const more: More = { links: linking.map((r) => r.id), sources: b.sources.map((x) => [x.source, x.ref]), fit: { effort: b.fit!.effort, gear: b.fit!.gear, wrote: b.fit!.wrote, device: b.fit!.device, was: b.fit!.was }, ...(a.sources.length ? {} : { into: { row: { starts: a.row.starts, ends: a.row.ends, all_day: a.row.all_day, data: a.row.data }, fit: { effort: a.fit.effort, gear: a.fit.gear, wrote: a.fit.wrote, device: a.fit.device } } }) }, one = (sql: string, ...v: unknown[]) => db.prepare(sql).bind(...v);
      await save(c, me, { nums, steps: [s], writes: [{ was: b.row, now: gone }, ...linking.map((r): Write => ({ was: r, now: repointed(r, lost, id, now) })), ...spare.writes], sources: sources.flatMap((x) => { const was = [...a.sources, ...b.sources].find((y) => at(y) === at(x))!; return JSON.stringify(was) === JSON.stringify(x) ? [] : [{ now: x, was }]; }), freed, beside: [b.fit!], entries: journalled(db, [{ ...line(c, me, `Joined ${quoted(toItem(b.row, c.actor))} to ${quoted(toItem(s.row, c.actor))}: they’re the same one`, 'you', c.actor.name), item: id }]), also: [...spare.also,
        one("INSERT INTO carried (account, area, ref, item, kind, raw, more, state, at) VALUES (?1, 'fitness', ?2, ?3, 'twin', ?4, ?5, 'here', ?6) ON CONFLICT (account, area, ref, part) DO UPDATE SET item = excluded.item, raw = excluded.raw, more = excluded.more, at = excluded.at", me, lost, id, JSON.stringify(b.row), JSON.stringify(more), now), one("UPDATE carried SET item = ?2 WHERE account = ?3 AND area = 'fitness' AND kind = 'twin' AND item = ?1", lost, id, me),
        one('UPDATE OR IGNORE fit_sends SET item = ?2 WHERE item = ?1', lost, id), one('UPDATE fit_sessions SET activity = ?2, revision = revision + 1 WHERE activity = ?1 AND id = ?3', lost, id, keep ?? ''), ...sharesJoined(db, lost, id), ...['fit_sends', 'fit_bests', 'fit_activities'].map((t) => one(`DELETE FROM ${t} WHERE item = ?1`, lost))] });
      if (freed.length) await letGo(c.env, freed); await reshown(c, [id]); return id;
    }, BUSY);
    return { activity: await activityViews['fitness.activity']({ ...c, params: { id: into } } as never) };
  },
  async 'fitness.part'(c) {
    const db = c.env.DB, me = c.actor.account, { source, ref } = c.body, nums = await numbersFor(c, me), { id, other } = await inTurn(() => steadily(async () => {
      const a = await mine(c, c.params.id), src = a.sources.find((s) => s.source === source && s.ref === ref), now = +c.now, id = a.row.id, f = a.fit; if (!src) throw new Refused('not_found', 'That isn’t one of the places this came from.');
      const twins = (await db.prepare("SELECT ref, raw, more FROM carried WHERE account = ?1 AND area = 'fitness' AND kind = 'twin' AND item = ?2").bind(me, id).all<{ ref: string; raw: string; more: string }>()).results.map((t) => ({ ref: t.ref, was: JSON.parse(t.raw) as Row, more: { sources: [], ...JSON.parse(t.more) as Partial<More> } })), has = (t: { more: Pick<More, 'sources'> }, s: Src) => t.more.sources.some(([n, r]) => n === s.source && r === s.ref);
      // (one that was an activity by itself before they were joined is that one again, with everywhere it was known. Of several joined in turn, the innermost)
      const twin = twins.filter((t) => has(t, src)).sort((x, y) => x.more.sources.length - y.more.sources.length)[0], more = twin?.more, [goes, rest] = [true, false].map((x) => a.sources.filter((s) => (s === src || !!twin && has(twin, s)) === x)) as [Src[], Src[]], into = rest.length ? undefined : more?.into; if (!rest.length && !into) throw new Refused('cannot', 'There’s only the one record of this, so there’s nothing to part.');
      const old = twin && (await db.prepare('SELECT * FROM items WHERE id = ?1').bind(twin.ref).first<Row>()), other = old ? old.id : newId('itm'), back: Row | null = old ? { ...twin!.was, seq: old.seq, version: old.version, deleted: null, gone: null } : null, base = { id: other, was: back, fit: { ...blankFit(other, me), ...more?.fit } }, going = goes.map((s): Src => ({ ...s, item: other, at: now })), used = usedOf(goes); let q: Recast;
      if (used) { const s = f.streams ? await openStreams(c.env, f.streams) : null, w = s && (await workedWith(c, nums, { kind: 'streams', streams: s }, f.sport))[0]; q = { settled: await settle(c, me, nums, { ...base, sources: going, file: fileOf(f), ...(w ? { worked: { ...w, laps: f.laps ? JSON.parse(f.laps) as Worked['laps'] : w.laps, device: f.device } } : {}) }), sources: new Map(), named: [], freed: [] }; } else q = await without(c, me, nums, base, going);
      const b = Object.assign(q.settled, { was: old ?? null, before: null, bests: q.settled.bests ?? [] }), was = { ...a.row, ...into?.row }, r: Recast = into || used || !f.file && !f.streams ? await without(c, me, nums, { id, was, fit: { ...f, ...into?.fit } }, rest) : { settled: await settle(c, me, nums, { id, was: a.row, fit: f, sources: rest }), sources: new Map(), named: [], freed: [] }, named = [...q.named, ...r.named]; Object.assign(r.settled, { was: a.row, before: f });
      const linking = more?.links?.length ? (await db.prepare('SELECT * FROM items WHERE id IN (SELECT value FROM json_each(?1)) AND owner = ?2 AND deleted IS NULL').bind(JSON.stringify(more.links), me).all<Row>()).results.filter((x) => linksOf(x).includes(id)) : [], sess = await toSessions(c, me, [b]), twinned = (set: string, t: string, v: string) => db.prepare(`UPDATE carried SET ${set} = ?3 WHERE account = ?1 AND area = 'fitness' AND kind = 'twin' AND ref = ?2`).bind(me, t, v);
      await put(c, me, { named }, { nums, steps: [r.settled, b], sources: [...going.map((s, i) => ({ now: q.sources.get(at(s)) ?? s, was: goes[i]! })), ...[...r.sources].map(([n, now]) => ({ now, was: a.sources.find((x) => at(x) === n)! }))], entries: journalled(db, [{ ...line(c, me, `Parted ${quoted(toItem(b.row, c.actor))} from ${quoted(toItem(r.settled.row, c.actor))}`, 'you', c.actor.name), item: id }]), writes: [...sess.writes, ...linking.map((x): Write => ({ was: x, now: repointed(x, id, other, now) }))], named, also: [...sess.also,
        ...twin ? [db.prepare("DELETE FROM carried WHERE account = ?1 AND area = 'fitness' AND kind = 'twin' AND ref = ?2").bind(me, twin.ref)] : [],
        // (any that was joined to the one that goes, goes with it. The others were never of what's gone)
        ...twins.flatMap((t) => { if (t === twin) return []; const less = t.more.sources.filter(([n, r]) => !goes.some((s) => s.source === n && s.ref === r)); return !less.length && t.more.sources.length ? [twinned('item', t.ref, other)] : less.length < t.more.sources.length || more?.into ? [twinned('more', t.ref, JSON.stringify({ ...t.more, sources: less, ...(more?.into ? { into: more.into } : {}) }))] : []; }),
        ...goes.some((s) => s.source === 'inflite') && !rest.some((s) => s.source === 'inflite') ? [db.prepare('UPDATE fit_sends SET item = ?2 WHERE item = ?1').bind(id, other)] : []] }); await reshown(c, [id]);
      return { id, other };
    }, BUSY));
    return { activity: await activityViews['fitness.activity']({ ...c, params: { id } } as never), other };
  },
};
