// What they're working towards, how far along they are, and when they'd get there as they're going.
import { Refused, type Goal, type Training, type NumberEntry, type Sport } from '@inflite/contract';
import { DURATIONS, ftpHistory, goalEta, numbersOn, dayOf, wallOf } from '@inflite/fit';
import type { Handlers } from '@inflite/server';
import type { Ctx, Env } from '../env.ts';
import { said } from '../journal.ts';
import { byOf, journalled, type Entry } from '../store.ts';
import { count, lengthOf } from '../views/say.ts';
import { addDays, dayAt, daysFrom, monthOf, weekday, zoneOr } from '../views/when.ts';
import { outside, unbinned, unsaid } from './alone.ts';
import { numbersSaid, type Asking } from './form.ts';
import { ridden } from './numbers.ts';

type Kind = Goal['kind']; type Kept = { id: string; kind: Kind; sport: Sport | null; value: number; per: Goal['per'] | null; by: string | null; made: number; reached: number | null };
/** `FAR`: ten years, in days */
const MOST = 20, FAR = 3653, SUMS = { distance: 'metres', time: 'seconds', climb: 'climb', count: '' } as const, held = (k: Kind): k is 'ftp' | 'kilo' => k === 'ftp' || k === 'kilo', to = (v: number, places: number) => Math.round(v * 10 ** places) / 10 ** places;
const DONE: Record<Sport, [string, string]> = { ride: ['ride', 'rides'], run: ['run', 'runs'], swim: ['swim', 'swims'], walk: ['walk', 'walks'], row: ['row', 'rows'], strength: ['strength session', 'strength sessions'], other: ['activity', 'activities'] };
/** The days a sum is over: this week, month or year, or from when it was set until it's due. `to`: the day after the last. */
function spanOf(g: Kept, today: string, zone: string): { from: string; to: string | null } {
  if (g.per === 'week') { const from = addDays(today, 1 - weekday(today)); return { from, to: addDays(from, 7) }; } if (g.per === 'month') return monthOf(today); const y = Number(today.slice(0, 4)); if (g.per === 'year') return { from: `${y}-01-01`, to: `${y + 1}-01-01` };
  return { from: dayAt(zone, g.made), to: g.by ? addDays(g.by, 1) : null };
}
/** How much there is to go, in the units they read. */
function left(g: Kept, n: number, miles: boolean): string {
  const when = g.per ? ` this ${g.per}` : '';
  if (g.kind === 'ftp') return `${count(Math.max(1, Math.ceil(n)), 'watt')} to go.`; if (g.kind === 'kilo') return `${Math.max(.1, Math.ceil(n * 10 - 1e-6) / 10)} watts a kilo to go.`; if (g.kind === 'time') return `${lengthOf(Math.max(1, Math.ceil(n)))} to go${when}.`;
  if (g.kind === 'count') { const [one, more] = DONE[g.sport ?? 'other']; return `${count(Math.ceil(n), one, more)} to go${when}.`; }
  if (g.kind === 'climb') return `${Math.max(1, Math.ceil(miles ? n * 3.28084 : n)).toLocaleString('en-GB')} ${miles ? 'ft' : 'm'} of climbing to go${when}.`;
  const all = n / (miles ? 1609.344 : 1000), far = all < 10 ? Math.max(.1, Math.ceil(all * 10 - 1e-6) / 10) : Math.ceil(all); return `${far.toLocaleString('en-GB')} ${miles ? far === 1 ? 'mile' : 'miles' : 'km'} to go${when}.`;
}
/** Every goal they have, or one of them, as it stands today. Distances and climbs are metres, times minutes. */
export async function goalsOf(c: Asking, entries?: NumberEntry[], id?: string): Promise<Goal[]> {
  const db = c.env.DB, me = c.actor.account, zone = zoneOr(c.actor.zone), today = dayAt(zone, +c.now), miles = c.actor.units?.distance === 'mi', { results: all } = await db.prepare('SELECT id, kind, sport, value, per, by, made, reached FROM fit_goals WHERE account = ?1 AND (?2 IS NULL OR id = ?2) ORDER BY made, id').bind(me, id ?? null).all<Kept>(); if (!all.length) return [];
  const spans = new Map(all.map((g) => [g.id, spanOf(g, today, zone)])), sums = all.filter((g) => !held(g.kind)), first = sums.map((g) => spans.get(g.id)!.from).sort()[0], power = all.some((g) => held(g.kind));
  const [said, { results: days }, acts] = await Promise.all([entries ?? numbersSaid(c), first ? db.prepare(`SELECT a.day, a.sport, count(*) AS count, sum(a.metres) AS metres, sum(a.climb) AS climb, sum(a.seconds) AS seconds FROM fit_activities a WHERE a.account = ?1 AND a.day BETWEEN ?2 AND ?3 AND ${unbinned('a.item')}${unsaid(c.actor, 'a.item')} GROUP BY a.day, a.sport ORDER BY a.day`).bind(me, first, today).all<{ day: string; sport: Sport; count: number; metres: number | null; climb: number | null; seconds: number }>() : { results: [] }, power ? ridden(c, addDays(today, -26 * 7 - 91), addDays(today, 1), DURATIONS) : []]);
  const past = acts.length ? ftpHistory(acts, wallOf(today)) : [];
  return all.map((g) => {
    const base = { id: g.id, kind: g.kind, ...(g.sport ? { sport: g.sport } : {}), value: g.value, ...(g.per ? { per: g.per } : {}), ...(g.by ? { by: g.by } : {}) }, begun = dayAt(zone, g.made); let reached = g.reached === null ? null : dayAt(zone, g.reached);
    if (held(g.kind)) {
      const on = (day: string) => { const n = numbersOn(said, day), ftp = n.ftp?.value ?? 0; return g.kind === 'ftp' ? ftp : n.weight ? to(ftp / n.weight.value, 2) : 0; }, now = on(today), from = on(begun);
      reached ??= from >= g.value ? begun : [...new Set(said.map((e) => e.day))].filter((d) => d > begun && d <= today).sort().find((d) => on(d) >= g.value) ?? null;
      const kilos = numbersOn(said, today).weight?.value, target = g.kind === 'ftp' ? g.value : kilos ? g.value * kilos : 0, eta = !reached && now && target ? goalEta(past, target, wallOf(today)) : null, expect = eta?.date ? dayOf(eta.date) : null;
      return { ...base, now, share: reached || now >= g.value ? 1 : from < g.value && now > from ? to((now - from) / (g.value - from), 3) : 0, say: reached ? 'You’ve done it.' : !now ? g.kind === 'kilo' && numbersOn(said, today).ftp ? 'Add your weight to see how far you’ve come.' : 'Add your FTP to see how far you’ve come.' : left(g, g.value - now, miles), expect: expect && expect > today && expect <= addDays(today, 5 * 365) ? expect : null, reached };
    }
    const { from, to: end } = spans.get(g.id)!, col = SUMS[g.kind as keyof typeof SUMS]; let now = 0, on: string | null = null;
    for (const d of days) if (d.day >= from && (!end || d.day < end) && (!g.sport || d.sport === g.sport)) { now += g.kind === 'count' ? d.count : (d[col as 'metres'] ?? 0) / (g.kind === 'time' ? 60 : 1); if (!on && now >= g.value - 1e-6) on = d.day; }
    // (at this rate: as much each day as there's been so far, and nothing's said when that would be too late)
    now = Math.round(now); reached = g.per ? on : reached ?? on; const over = !!end && today >= end, gone = daysFrom(from, today) + 1, due = !reached && !over && now > 0 ? addDays(today, Math.ceil((g.value - now) / (now / gone))) : null;
    return { ...base, now, share: reached ? 1 : to(Math.min(1, now / g.value), 3), say: reached ? 'You’ve done it.' : over ? `That day has gone, with ${left(g, g.value - now, miles)}` : left(g, g.value - now, miles), expect: due && (end ? due < end : due <= addDays(today, 5 * 365)) ? due : null, reached };
  });
}
/** What one was, before it goes or is changed: kept an hour, so that putting it back doesn't begin it again, and it can have its own day back though that has gone. */
const remembered = (db: D1Database, me: string, id: string, now: number) => db.prepare(`INSERT INTO cache (key, value, until) SELECT ?3, json_object('kind', kind, 'sport', sport, 'per', per, 'by', by, 'made', made), ?4 FROM fit_goals WHERE id = ?1 AND account = ?2 ON CONFLICT (key) DO UPDATE SET value = excluded.value, until = excluded.until`).bind(id, me, `goal:${me}:${id}`, now + 36e5);
export const goalViews: Pick<Handlers<'core', Env>, 'goals.set' | 'goals.remove'> = {
  async 'goals.set'(c) {
    const db = c.env.DB, me = c.actor.account, { id } = c.params, b = c.body, today = dayAt(zoneOr(c.actor.zone), +c.now), no = (field: string, say: string) => new Refused('bad_request', say, { field }), { results: all } = await db.prepare('SELECT id, account, kind, sport, value, per, by FROM fit_goals WHERE account = ?1 OR id = ?2').bind(me, id).all<Kept & { account: string }>(), had = all.find((g) => g.id === id);
    if (had && had.account !== me) throw no('id', 'That id is taken.'); if (!had && all.length >= MOST) throw new Refused('cannot', `That’s ${MOST} goals already. Let one go first.`);
    const value = b.kind === 'kilo' ? to(b.value, 2) : Math.round(b.value), sum = !held(b.kind), g = { kind: b.kind, sport: sum ? b.sport ?? null : null, value, per: sum ? b.per ?? null : null, by: sum && b.per ? null : b.by ?? null };
    if (b.kind === 'ftp' && (value < 50 || value > 600)) throw no('value', 'FTP is usually between 50 and 600 W.'); if (b.kind === 'kilo' && (value < .5 || value > 10)) throw no('value', 'Watts a kilo are usually between 0.5 and 10.'); if (value <= 0) throw no('value', 'Choose something more than nothing.'); if (b.kind === 'count' && b.per === 'week' && value > 100) throw no('value', 'That’s more than a hundred a week. Choose fewer.');
    const was = JSON.parse(await db.prepare('SELECT value FROM cache WHERE key = ?1 AND until > ?2').bind(`goal:${me}:${id}`, +c.now).first<string>('value') ?? 'null') as Pick<Kept, 'kind' | 'sport' | 'per' | 'by' | 'made'> | null, its = g.by === had?.by || g.by === was?.by;
    if (g.by && g.by < today && !its) throw no('by', 'That day has gone. Choose one that’s still to come.');
    if (g.by && g.by > addDays(today, FAR) && !its) throw no('by', 'That’s more than ten years away. Choose a sooner day.');
    if (!had || (['kind', 'sport', 'value', 'per', 'by'] as const).some((k) => had[k] !== g[k])) {
      // (another sort of goal begins today; more or less of the same one goes on from where it was)
      const other = !!had && (had.kind !== g.kind || had.sport !== g.sport || had.per !== g.per);
      const made = was && was.kind === g.kind && was.sport === g.sport && was.per === g.per ? was.made : +c.now;
      if (had) await remembered(db, me, id, +c.now).run();
      const r = await db.prepare('INSERT INTO fit_goals (id, account, kind, sport, value, per, by, made) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8) ON CONFLICT (id) DO UPDATE SET kind = excluded.kind, sport = excluded.sport, value = excluded.value, per = excluded.per, by = excluded.by, made = CASE WHEN ?9 THEN excluded.made ELSE made END, reached = NULL WHERE account = excluded.account').bind(id, me, g.kind, g.sport, g.value, g.per, g.by, made, Number(other)).run(); if (!r.meta.changes) throw no('id', 'That id is taken.'); c.touch(me, 'fitness');
    }
    return { goal: (await goalsOf(c, undefined, id))[0]! };
  },
  async 'goals.remove'(c) { const db = c.env.DB, [, r] = await db.batch([remembered(db, c.actor.account, c.params.id, +c.now), db.prepare('DELETE FROM fit_goals WHERE id = ?1 AND account = ?2').bind(c.params.id, c.actor.account)]); if (!r!.meta.changes) throw new Refused('not_found', 'That goal isn’t here any more.'); c.touch(c.actor.account, 'fitness'); return { ok: true as const }; },
};

/* ---- changed by a plan they said yes to: it has a line in the history, and so a way back ---- */
interface Moved { id: string; was: Kept | null; now: Kept | null }
type Aim = Omit<Extract<Training, { what: 'goal' }>, 'what'>;
const keptOf = (db: D1Database, me: string, id: string) => db.prepare('SELECT id, kind, sport, value, per, by, made, reached FROM fit_goals WHERE id = ?1 AND account = ?2').bind(id, me).first<Kept>();
/** A goal as it's put forward, with nothing in it that says nothing. */
export const aimOf = (g: Kept | Aim): Aim => ({ kind: g.kind, ...(g.sport ? { sport: g.sport } : {}), value: g.value, ...(g.per ? { per: g.per } : {}), ...(g.by ? { by: g.by } : {}) });
const sameAim = (a: Kept | Aim | null, b: Kept | Aim | null) => JSON.stringify(a && aimOf(a)) === JSON.stringify(b && aimOf(b));
export async function goalNow(c: Ctx, id: string): Promise<Aim | null> { const g = await keptOf(c.env.DB, c.actor.account, id); return g && aimOf(g); }
/** A line that says a goal changed. For journal.ts, which puts it back with `goalBack`. */
export const goalIn = (e: Pick<Entry, 'did' | 'before'>): Moved | null => e.did === 'said' && e.before ? (JSON.parse(e.before) as { goal?: Moved }).goal ?? null : null;
/** Sets one, changes it or lets it go, the way their own page does, and answers with its line in the history. */
export async function changeGoal(c: Ctx, id: string, to: Aim | null): Promise<string> {
  const db = c.env.DB, me = c.actor.account, was = await keptOf(db, me, id), one = { ...c, params: { id }, body: to ?? {} }; if (to) await goalViews['goals.set'](one as unknown as Parameters<typeof goalViews['goals.set']>[0]); else await goalViews['goals.remove'](one as unknown as Parameters<typeof goalViews['goals.remove']>[0]);
  const line: Entry = { ...said(c, me, to ? was ? 'Changed a goal' : 'Set a goal' : 'Let a goal go', byOf(c.actor), c.actor.name), before: JSON.stringify({ type: 'activity', goal: { id, was, now: to && await keptOf(db, me, id) } satisfies Moved }) }; await db.batch(journalled(db, [line])); return line.id;
}
/** Puts it back, begun when it was, when nobody has changed it since. It marks that line undone and writes its own. */
export async function goalBack(c: Ctx, e: Pick<Entry, 'id' | 'account' | 'did' | 'before'>): Promise<void> {
  const m = goalIn(e), db = c.env.DB, me = c.actor.account; if (!m || e.account !== me) throw new Refused('cannot', 'There’s nothing to put back.'); if (outside(c.actor)) throw new Refused('not_allowed', 'That key isn’t allowed to do this.'); if (!sameAim(await keptOf(db, me, m.id), m.now)) throw new Refused('cannot', 'It’s been changed since.');
  const w = m.was; await db.batch([w ? db.prepare('INSERT INTO fit_goals (id, account, kind, sport, value, per, by, made, reached) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9) ON CONFLICT (id) DO UPDATE SET kind = excluded.kind, sport = excluded.sport, value = excluded.value, per = excluded.per, by = excluded.by, made = excluded.made, reached = excluded.reached WHERE account = excluded.account').bind(m.id, me, w.kind, w.sport, w.value, w.per, w.by, w.made, w.reached) : db.prepare('DELETE FROM fit_goals WHERE id = ?1 AND account = ?2').bind(m.id, me),
    db.prepare('UPDATE journal SET undone = ?2 WHERE id = ?1').bind(e.id, +c.now), ...journalled(db, [{ ...said(c, me, w ? 'Put a goal back as it was' : 'Took a goal away again', byOf(c.actor), c.actor.name), undoes: e.id }])]); c.touch(me, 'fitness');
}
