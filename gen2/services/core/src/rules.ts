// What InFlite may do by itself. Each rule does it, suggests it, or keeps quiet; whatever one does is in the journal with
// its reason and an Undo, and nothing is done to the same thing twice.
import { Refused, type Actor } from '@inflite/contract';
import { gen1Json, iso, isoOr, ms, notYet, tidyOnce, type Handlers } from '@inflite/server';
import { broke, type Ctx, type Env } from './env.ts';
import { FITNESS, OLDER } from './fitness/home.ts';
import { usualRide } from './fitness/usual.ts';
import { partsHere } from './homes.ts';
import { whereOf } from './items.ts';
import { suggest } from './plans.ts';
import { tidy } from './leave.ts';
import { change, dataOf, findAll, linksOf, visible, type Row, type Why } from './store.ts';
import { busy } from './views/busy.ts';
import { cap, dateName, lengthOf, possessive, weekdayName } from './views/say.ts';
import { forecast, homeOf, outdoors, type Forecast } from './views/weather.ts';
import { DAY, HOUR, MIN, addDays, dayAt, happens, instantOn, nextBirthday, shortOf, timeAt, zoneOr } from './views/when.ts';
type Core = Handlers<'core', Env>; type Rule = Awaited<ReturnType<Core['rules.list']>>['rules'][number]; export type Mode = Rule['mode'];

const RULES = {
  'ride-weather': { label: 'Keep rides out of the rain', detail: 'Moves an outdoor session to a dry time the same day. Never over an event, and never within two hours of starting.' },
  bookings: { label: 'Put bookings in your day', detail: 'Adds flights, trains, tables and tickets your mail confirms.' },
  bills: { label: 'Put bills in your day', detail: 'Adds bills and renewals your mail tells you about, on the day they’re due.' },
  leave: { label: 'Say when to set off', detail: 'Works out when to leave home for something at a place you’ve saved.' },
  birthdays: { label: 'Remember birthdays', detail: 'Shows the birthdays of people you know on the day. On Suggest, it offers a reminder two days before too.' },
  'usual-ride': { label: 'Add a usual ride', detail: 'Puts in the ride you usually do that day, when it’s dry and nothing’s planned.' },
} as const;
export type RuleId = keyof typeof RULES;
const ids = Object.keys(RULES) as RuleId[];
/** The first generation's rule that does the same: only one of the two may be on. */
const TWIN: Partial<Record<RuleId, string>> = { 'ride-weather': 'moveRide', 'usual-ride': 'addRide' };
/** What it needs to live here before it can do anything. Until then it's quiet, isn't offered, and leaves the older one's alone. */
const NEEDS: Partial<Record<RuleId, string>> = { 'usual-ride': FITNESS };
/** (living here isn't enough for one with an older twin: ours goes on when that one's been turned off, and never before) */
const usual = (a: Actor, id: RuleId, here: Set<string>): Mode => NEEDS[id] && !here.has(NEEDS[id]) || a.gen1 && TWIN[id] ? 'quiet' : 'do';
async function chosen(db: D1Database, actor: Actor): Promise<Map<RuleId, { mode: Mode; last: number | null; open: boolean }>> {
  const [{ results }, here] = await Promise.all([db.prepare('SELECT id, mode, last FROM rules WHERE account = ?1').bind(actor.account).all<{ id: RuleId; mode: Mode | ''; last: number | null }>(), partsHere(db, actor.account)]), had = new Map(results.map((r) => [r.id, r]));
  return new Map(ids.map((id) => { const open = !NEEDS[id] || here.has(NEEDS[id]); return [id, { mode: open && had.get(id)?.mode || usual(actor, id, here), last: had.get(id)?.last ?? null, open }]; }));
}
export const modeOf = async (db: D1Database, actor: Actor, id: RuleId): Promise<Mode> => (await chosen(db, actor)).get(id)!.mode;
const shown = (id: RuleId, r: { mode: Mode; last: number | null }): Rule => ({ id, ...RULES[id], mode: r.mode, ...(r.last === null ? {} : { last: isoOr(r.last) }) });
/** (An empty mode is one nobody has chosen, so that it can still follow what's usual.) */
const did = (c: Ctx, id: RuleId) => c.env.DB.prepare("INSERT INTO rules (account, id, mode, last) VALUES (?1, ?2, '', ?3) ON CONFLICT (account, id) DO UPDATE SET last = excluded.last").bind(c.actor.account, id, +c.now).run();

type Ran = { did: number; suggested: number };
interface Around { c: Ctx; now: number; zone: string; rows: Row[]; near: Map<string, Row> }
const STEP = 15 * MIN, NOTICE = 2 * HOUR, OUT = new Set(['ride', 'run', 'walk']);
/** The dry time nearest the one it has, on the same day, in daylight and clear of everything else; null when there isn't one. */
export function drier(f: Forecast, starts: number, ends: number, o: { zone: string; now: number; busy: [number, number][] }): number | null {
  const day = dayAt(o.zone, starts), length = ends - starts, sun = f.days.find((d) => d.date === day), open = Math.max(instantOn(o.zone, day, '07:00'), sun?.sunrise ? ms(sun.sunrise) : 0, o.now + NOTICE), shut = Math.min(instantOn(o.zone, day, '21:00'), sun?.sunset ? ms(sun.sunset) : Infinity);
  let best: number | null = null;
  for (let at = Math.ceil(open / STEP) * STEP; at + length <= shut; at += STEP) {
    if (outdoors(f.hours, at, at + length)?.rain !== false || o.busy.some(([a, b]) => at < b + STEP && at + length > a - STEP)) continue;
    if (best === null || Math.abs(at - starts) < Math.abs(best - starts)) best = at;
  }
  return best;
}
async function rides(a: Around, mode: Mode): Promise<Ran> {
  const { c, now, zone } = a, out: Ran = { did: 0, suggested: 0 }, db = c.env.DB, home = await homeOf(c.env, c.actor), held: [number, number][] = [];
  const mine = a.rows.filter((r) => { if (r.type !== 'activity' || r.owner !== c.actor.account || r.readonly || r.repeats || r.starts === null || r.starts < now + NOTICE || r.starts >= now + 2 * DAY) return false; const d = dataOf<'activity'>(r); return d.planned && !d.done && !d.indoor && OUT.has(d.sport); });
  for (const r of mine) {
    const at = whereOf(r, linked(a, r), c.actor) ?? home; if (!at) continue; const d = dataOf<'activity'>(r), starts = r.starts!, ends = r.ends ?? starts + (d.minutes ?? 60) * MIN;
    // (moved by a rule once, or put back by the person, is decided)
    if (await db.prepare("SELECT 1 FROM journal WHERE item = ?1 AND by = 'rule' AND at > ?2 LIMIT 1").bind(r.id, now - 3 * DAY).first()) continue;
    const f = await forecast(c.env, at, now, 'held'), wet = outdoors(f.hours, starts, ends, c.actor.units); if (!wet?.rain) continue;
    const to = drier(f, starts, ends, { zone, now, busy: [...busy(a, r.id, starts - DAY, starts + DAY), ...held] }); if (to === null || to === starts) continue;
    // (the next one that needs a dry time doesn't take this one's)
    held.push([to, to + ends - starts]);
    const time = timeAt(zone, to), title = `Moved from ${timeAt(zone, starts)}`, text = `${/ from /.test(wet.say) ? wet.say : `${cap(wet.say.replace(/^Expect /, ''))} at ${timeAt(zone, starts)}`}.`;
    if (mode === 'do') { const { row } = await change(c, r.id, { version: r.version, starts: iso(to), ...(r.ends === null ? {} : { ends: iso(to + ends - starts) }) }, { by: 'rule', who: 'Ride weather', title, text, say: `Moved “${r.title}” to ${time}, out of the rain` }); Object.assign(r, { starts: row.starts, ends: row.ends, version: row.version }); out.did++; c.tell({ account: c.actor.account, title: `${r.title} is now at ${time}`, body: `${text} Undo it from your day.`, url: `/item/${r.id}`, tag: `item-${r.id}`, kind: 'fitness' }); }
    else if (await suggest(c, `ride-weather:${r.id}:${dayAt(zone, starts)}`, `Move “${r.title}” to ${time}`.slice(0, 200), [{ id: 's1', do: 'move-session', say: `Move it to ${time}. ${text}`, target: r.id, args: { starts: iso(to), version: r.version } }])) out.suggested++;
  }
  return out;
}
const linked = (a: Around, r: Row) => linksOf(r).flatMap((id) => a.near.get(id) ?? []);
const far = (a: { lat: number; lon: number }, b: { lat: number; lon: number }) => { const rad = Math.PI / 180, x = Math.sin((b.lat - a.lat) * rad / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin((b.lon - a.lon) * rad / 2) ** 2; return 12742 * Math.asin(Math.sqrt(x)); };
/** Minutes from door to door, by distance alone: a walk if it's near, and roads that bend and slow down in towns if it isn't. */
export function travel(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number | null {
  const d = far(a, b) * 1.3; if (d < .3 || d > 500) return null;
  return Math.ceil((d < 1.6 ? d / 4.8 * 60 : 8 + 60 * (Math.min(d, 15) / 26 + Math.max(0, Math.min(d, 60) - 15) / 45 + Math.max(0, d - 60) / 75)) / 5) * 5;
}
async function setOff(a: Around, mode: Mode): Promise<Ran> {
  const { c, now, zone } = a, out: Ran = { did: 0, suggested: 0 }, home = await homeOf(c.env, c.actor); if (!home) return out;
  for (const r of a.rows) {
    // (when to leave depends on who's leaving, so it's only for things that are only yours)
    if (r.type !== 'event' || r.space !== c.actor.account || r.repeats || r.starts === null || r.starts < now + 30 * MIN || r.starts >= now + 2 * DAY || dataOf<'event'>(r).leave) continue;
    const at = whereOf(r, linked(a, r), c.actor), minutes = at && travel(home, at); if (!minutes) continue;
    const leave = Math.floor((r.starts - minutes * MIN) / (5 * MIN)) * 5 * MIN; if (leave <= now) continue;
    if (await c.env.DB.prepare("SELECT 1 FROM journal WHERE item = ?1 AND by = 'rule' AND undone IS NOT NULL LIMIT 1").bind(r.id).first()) continue;
    const why: Why = { by: 'rule', who: 'When to set off', title: `Set off at ${timeAt(zone, leave)}`, text: `It’s about ${lengthOf(minutes)} from home.`, say: `Worked out when to set off for “${r.title}”: ${timeAt(zone, leave)}` };
    if (mode === 'do') { await change(c, r.id, { version: r.version, data: { leave: iso(leave) } }, why); out.did++; }
    else if (await suggest(c, `leave:${r.id}:${r.starts}`, `Set off at ${timeAt(zone, leave)} for “${r.title}”`.slice(0, 200), [{ id: 's1', do: 'change', say: why.text!, target: r.id, patch: { version: r.version, data: { leave: iso(leave) } } }])) out.suggested++;
  }
  return out;
}
async function birthdays(a: Around, mode: Mode): Promise<Ran> {
  const { c, now, zone } = a, out: Ran = { did: 0, suggested: 0 }; if (mode !== 'suggest') return out; const today = dayAt(zone, now);
  for (const r of a.rows) {
    if (r.type !== 'person') continue; const b = nextBirthday(dataOf<'person'>(r).birthday, today); if (!b || b.date > addDays(today, 2) || b.date === today) continue;
    if (await suggest(c, `birthdays:${r.id}:${b.date}`, `${cap(possessive(r.title))} birthday is on ${weekdayName(b.date)} ${dateName(b.date, today)}`.slice(0, 200), [{ id: 's1', do: 'create', say: `Remind you to wish ${r.title} a happy birthday`.slice(0, 300), item: { type: 'task', title: `Wish ${r.title} a happy birthday`.slice(0, 500), space: 'me', sealed: false, links: [r.id], data: { due: b.date } } }])) out.suggested++;
  }
  return out;
}
const RUN: Partial<Record<RuleId, (a: Around, mode: Mode) => Promise<Ran>>> = { 'ride-weather': rides, leave: setOff, birthdays, 'usual-ride': (a, mode) => mode === 'quiet' ? Promise.resolve({ did: 0, suggested: 0 }) : usualRide(a.c, mode) };

export const rules: Pick<Core, 'rules.list' | 'rules.set' | 'rules.run' | 'rules.move'> = {
  'rules.move': notYet,
  async 'rules.list'(c) { const now = await chosen(c.env.DB, c.actor); return { rules: ids.filter((id) => now.get(id)!.open).map((id) => shown(id, now.get(id)!)) }; },
  async 'rules.set'(c) {
    const id = c.params.id as RuleId, { mode } = c.body; if (!Object.hasOwn(RULES, id)) throw new Refused('not_found', 'There’s no rule like that.');
    if (NEEDS[id] && !(await partsHere(c.env.DB, c.mine)).has(NEEDS[id])) throw new Refused('cannot', OLDER);
    const twin = TWIN[id];
    // the other one goes off first: if that can't be done this one stays as it was, so a ride is never moved twice
    if (twin && c.actor.gen1 && mode !== 'quiet') { try { await gen1Json(c.env, c.actor, 'account', '/api/account/today/rules', { method: 'PUT', body: JSON.stringify({ rule: twin, level: 'quiet' }) }); } catch { throw new Refused('source_down', 'The rule it takes over from couldn’t be turned off, so this one stays as it was. Try again in a minute.'); } }
    await c.env.DB.prepare('INSERT INTO rules (account, id, mode) VALUES (?1, ?2, ?3) ON CONFLICT (account, id) DO UPDATE SET mode = excluded.mode').bind(c.mine, id, mode).run();
    c.touch(c.mine, 'account'); return { rule: shown(id, (await chosen(c.env.DB, c.actor)).get(id)!) };
  },
  async 'rules.run'(c) {
    const db = c.env.DB, now = +c.now, zone = zoneOr(c.actor.zone), modes = await chosen(db, c.actor), on = ids.filter((id) => RUN[id] && modes.get(id)!.mode !== 'quiet'), sum: Ran = { did: 0, suggested: 0 };
    c.later(tidy(c.env, c.mine, now).then(() => tidyOnce(db)).catch((e) => broke('tidy', e)));
    if (!on.length) return sum;
    const { results } = await db.prepare(`SELECT * FROM items WHERE deleted IS NULL AND space IN (SELECT value FROM json_each(?1)) AND ((type IN ('event', 'activity') AND (repeats = 1 OR (starts >= ?2 AND starts < ?3))) OR (type = 'person' AND ?4 = 1 AND json_extract(data, '$.birthday') IS NOT NULL))`).bind(JSON.stringify(await visible(db, c.actor)), now - 2 * DAY, now + 4 * DAY, modes.get('birthdays')!.mode === 'suggest' ? 1 : 0).all<Row>();
    const near = await findAll(db, results.flatMap(linksOf)), spaces = await visible(db, c.actor); for (const [id, r] of near) if (r.deleted !== null || !spaces.includes(r.space)) near.delete(id);
    const around: Around = { c, now, zone, rows: results, near };
    for (const id of on) {
      // (one rule that can't look, because the forecast is down say, doesn't stop the others)
      try { const r = await RUN[id]!(around, modes.get(id)!.mode); sum.did += r.did; sum.suggested += r.suggested; if (r.did + r.suggested) await did(c, id); }
      catch (e) { if (!(e instanceof Refused)) broke(`rule:${id}`, e); }
    }
    return sum;
  },
};
