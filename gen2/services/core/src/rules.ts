// What InFlite may do by itself. Each rule does it, suggests it, or keeps quiet; whatever one does is in the journal with
// its reason and an Undo, and nothing is done to the same thing twice.
import { Refused, type Actor } from '@inflite/contract';
import { gen1Json, iso, isoOr, ms, tidyOnce, type Handlers } from '@inflite/server';
import { broke, type Ctx, type Env } from './env.ts';
import { FITNESS, OLDER } from './fitness/home.ts';
import { usualRide } from './fitness/usual.ts';
import { partsHere } from './homes.ts';
import { whereOf } from './items.ts';
import { suggest } from './plans.ts';
import { tidy } from './leave.ts';
import { canEdit, change, dataOf, findAll, linksOf, visible, type Row, type Why } from './store.ts';
import { busy, whatsOn, type On } from './views/busy.ts';
import { cap, clip, dateName, lengthOf, possessive, weekdayName } from './views/say.ts';
import { forecast, homeOf, oldSince, outdoors, type Forecast } from './views/weather.ts';
import { DAY, HOUR, MIN, addDays, dayAt, instantOn, nextBirthday, timeAt, zoneOr } from './views/when.ts';
type Core = Handlers<'core', Env>; type Rule = Awaited<ReturnType<Core['rules.list']>>['rules'][number]; export type Mode = Rule['mode'];

const RULES = {
  'ride-weather': { label: 'Keep rides dry and clear of your day', detail: 'Moves an outdoor session that would be rained on, or that runs into something else, to a dry, free time the same day. Never within two hours of starting.' },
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
/** Where it's written down whose rule moves rides, once their calendar has moved here (the part in `homes`), and what's needed to give it back. */
const HOME = 'gen1-rules', PLACE = '/api/account/today/rules';
interface Older {
  /** what the older one was set to */ level?: Mode; /** what had been chosen for ours by then: '' for nothing */ mode?: Mode | '';
  /** it's being made quiet: from here on, if it's quiet that may be our doing */ asked?: true; /** it is quiet, so ours is the one that's on */ on?: true;
  /** gone back, and it's still to be set to this */ give?: Mode;
}
interface Taken { was: Older; here: boolean }
/** While the older one is still the one, ours is quiet unless they've chosen. (With a row here and nobody signed in there, it's still going.) */
const itsTurn = (a: Actor, o: Taken | null) => !a.gen1gone && !(o?.here && o.was.on) && !!(a.gen1 || o);
/** (what's written down is about the rule that moves rides. The other goes by whether they're signed in there) */
const takenOf = (id: RuleId, o: Taken | null) => id === 'ride-weather' ? o : null;
/** (living here isn't enough for one with an older twin: ours goes on when that one's been turned off, and never before) */
const usual = (a: Actor, id: RuleId, o: Taken | null, here: Set<string>): Mode => NEEDS[id] && !here.has(NEEDS[id]) ? 'quiet' : !TWIN[id] ? 'do' : itsTurn(a, takenOf(id, o)) ? 'quiet' : takenOf(id, o)?.was.level ?? 'do';
interface Chosen { rules: Map<RuleId, { mode: Mode; last: number | null; /** as it's kept: '' while nobody has chosen */ kept: Mode | ''; /** what it needs lives here */ open: boolean }>; older: Taken | null }
async function chosen(db: D1Database, actor: Actor): Promise<Chosen> {
  const [{ results }, here] = await Promise.all([db.prepare('SELECT id, mode, last FROM rules WHERE account = ?1 UNION ALL SELECT part, was, back FROM homes WHERE account = ?1 AND part = ?2').bind(actor.account, HOME).all<{ id: string; mode: string; last: number | null }>(), partsHere(db, actor.account)]), had = new Map(results.map((r) => [r.id, r]));
  const home = had.get(HOME), older = home ? { was: JSON.parse(home.mode) as Older, here: home.last === null } : null;
  return { older, rules: new Map(ids.map((id) => { const r = had.get(id), kept = (r?.mode ?? '') as Mode | '', open = !NEEDS[id] || here.has(NEEDS[id]); return [id, { mode: open && kept || usual(actor, id, older, here), last: r?.last ?? null, kept, open }]; })) };
}
export const modeOf = async (db: D1Database, actor: Actor, id: RuleId): Promise<Mode> => (await chosen(db, actor)).rules.get(id)!.mode;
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
/** The first thing a ride runs into, or that's within a quarter of an hour of it (`room`): what `drier` leaves round everything too, so that a ride it moved is never moved again for this. */
export const clashOf = <T extends { from: number; to: number }>(ride: { from: number; to: number }, on: T[], room = STEP): T | null => on.filter((x) => x.from < ride.to + room && x.to > ride.from - room).reduce<T | null>((a, x) => a && a.from <= x.from ? a : x, null);
const named = (s: string) => s.trim().toLowerCase();
/** What a ride can be in the way of: an event, or a ride agreed with someone (which only reads here). Not what's the ride itself, put in the calendar as well; nor what lasts a day or more, which is somewhere to be and not something to be at; nor when a parcel may come. */
const inTheWay = (r: Row, o: On) => o.to - o.from < DAY && !o.r.ref?.startsWith('parcel:') && (o.r.type === 'event' ? named(o.r.title) !== named(r.title) && !linksOf(r).includes(o.r.id) && !linksOf(o.r).includes(r.id) : !!o.r.readonly);
async function rides(a: Around, mode: Mode): Promise<Ran> {
  const { c, now, zone } = a, out: Ran = { did: 0, suggested: 0 }, db = c.env.DB, home = await homeOf(c.env, c.actor), held: [number, number][] = [];
  const mine = a.rows.filter((r) => { if (r.type !== 'activity' || r.owner !== c.actor.account || r.readonly || r.repeats || r.starts === null || r.starts < now + NOTICE || r.starts >= now + 2 * DAY) return false; const d = dataOf<'activity'>(r); return d.planned && !d.done && !d.indoor && OUT.has(d.sport); });
  for (const r of mine) {
    // (one in a space they may only look at now isn't theirs to move, nor to be asked about)
    if (!await canEdit(db, c.actor, r.space)) continue;
    const at = whereOf(r, linked(a, r), c.actor) ?? home; if (!at) continue; const d = dataOf<'activity'>(r), starts = r.starts!, ends = r.ends ?? starts + (d.minutes ?? 60) * MIN, ride = { from: starts, to: ends };
    // (moved by a rule once, or put back by the person, is decided)
    if (await db.prepare("SELECT 1 FROM journal WHERE item = ?1 AND by = 'rule' AND at > ?2 LIMIT 1").bind(r.id, now - 3 * DAY).first()) continue;
    // (one that's on as they ride with someone is that ride: it isn't InFlite's to move, for rain or anything else)
    const on = whatsOn(a, r.id, starts - DAY, starts + DAY); if (on.some((o) => o.r.type === 'activity' && o.r.readonly && o.from < ends && o.to > starts)) continue;
    // (one it's over says more than one it's only close to)
    const these = on.filter((o) => inTheWay(r, o)), clash = clashOf(ride, these, 0) ?? clashOf(ride, these), f = await forecast(c.env, at, now, 'held'), known = !oldSince(f, now), sky = outdoors(f.hours, starts, ends, c.actor.units), wet = known && sky?.rain ? sky.say : null; if (!wet && !clash) continue;
    const to = drier(f, starts, ends, { zone, now, busy: [...busy(a, r.id, starts - DAY, starts + DAY), ...held] }); if (to === null || to === starts) continue;
    // (the next one that needs a dry time doesn't take this one's)
    held.push([to, to + ends - starts]);
    // (the reason stays with the ride. Whoever else can see it may not be able to see what it was in the way of)
    const what = clash && (r.space === c.actor.account || r.space === clash.r.space) ? clip(clash.r.title, 80) || 'something' : 'something else', over = clash && (clash.from < ends && clash.to > starts ? `It overlapped ${what}.` : `It was too close to ${what}.`);
    const time = timeAt(zone, to), title = `Moved from ${timeAt(zone, starts)}`, rain = wet && `${/ from /.test(wet) ? wet : `${cap(wet.replace(/^Expect /, ''))} at ${timeAt(zone, starts)}`}.`, text = [over, rain].filter(Boolean).join(' ');
    if (mode === 'do') { const { row } = await change(c, r.id, { version: r.version, starts: iso(to), ...(r.ends === null ? {} : { ends: iso(to + ends - starts) }) }, { by: 'rule', who: 'Ride times', title, text, say: `Moved “${r.title}” to ${time}, ${[rain && 'out of the rain', over && `clear of ${what}`].filter(Boolean).join(' and ')}` }); Object.assign(r, { starts: row.starts, ends: row.ends, version: row.version }); out.did++; c.tell({ account: c.actor.account, title: `${r.title} is now at ${time}`, body: `${text} Undo it from your day.`, url: `/item/${r.id}`, tag: `item-${r.id}`, kind: 'fitness' }); }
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
    // (offered once, unless it comes out different, as it does for another place)
    const mark = `leave:${r.id}:${r.starts}`, title = `Set off at ${timeAt(zone, leave)} for “${r.title}”`.slice(0, 200), had = mode === 'suggest' ? await c.env.DB.prepare('SELECT title FROM plans WHERE account = ?1 AND mark = ?2').bind(c.actor.account, mark).first<string>('title') : null;
    if (mode === 'suggest' && await suggest(c, had === null || had === title ? mark : `${mark}:${iso(leave)}`, title, [{ id: 's1', do: 'change', say: why.text!, target: r.id, patch: { version: r.version, data: { leave: iso(leave) } } }])) out.suggested++;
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

type Asking = { env: Env; actor: Actor };
/** What the older one is set to now. It steps itself up and down there, by what's undone and what's left. */
async function levelThere(c: Asking): Promise<Mode> {
  const { rules } = await gen1Json<{ rules?: { rule?: string; level?: string }[] }>(c.env, c.actor, 'account', PLACE); if (!Array.isArray(rules)) throw new Refused('source_down');
  const level = rules.find((r) => r.rule === TWIN['ride-weather'])?.level; return level === 'suggest' || level === 'quiet' ? level : 'do';
}
const setThere = (c: Asking, level: Mode, id: RuleId = 'ride-weather') => gen1Json(c.env, c.actor, 'account', PLACE, { method: 'PUT', body: JSON.stringify({ rule: TWIN[id], level }) });

export const rules: Pick<Core, 'rules.list' | 'rules.set' | 'rules.run' | 'rules.move'> = {
  /** Whose rule moves rides: ours from now on, or the older InFlite's again. Whichever is to stop stops first, so that one's never moved twice, and what's about to be asked there is written down before it is: stopped anywhere, it's done again. */
  async 'rules.move'(c) {
    const { back, quiet } = c.body, db = c.env.DB, id: RuleId = 'ride-weather', { rules, older } = await chosen(db, c.actor), { kept } = rules.get(id)!;
    const write = (was: Older) => db.prepare('INSERT INTO homes (account, part, at, back, was) VALUES (?1, ?2, ?3, ?4, ?5) ON CONFLICT (account, part) DO UPDATE SET at = CASE WHEN homes.back IS NULL THEN homes.at ELSE excluded.at END, back = ?4, was = ?5').bind(c.mine, HOME, +c.now, back ? +c.now : null, JSON.stringify(was));
    if (!back) {
      if (older?.here && older.was.on) return { ok: true }; const had = older?.was ?? {}, was = had.give ?? had.level;
      // (there's nothing left there to be quiet, and what it was set to is known if it was ever asked)
      if (c.actor.gen1gone) await write({ ...was && { level: was }, mode: kept, on: true }).run();
      else {
        const there = await levelThere(c), asked = !!(had.asked || had.give), level = there === 'quiet' && asked ? was! : there;
        // (for someone who hasn't come it's only written down: that one goes on doing it for them until they have)
        await write({ level, mode: kept, ...(quiet || asked) && { asked: true } }).run(); if (!quiet) return { ok: true };
        if (there !== 'quiet') await setThere(c, 'quiet'); await write({ level, mode: kept, on: true }).run();
      }
    } else if (older) {
      let { give } = older.was; const { level = 'do', mode, on, asked } = older.was;
      if (older.here) {
        // (what they've chosen here since goes back with it. One that was quiet there already stays so, and ours is as they left it)
        if (level !== 'quiet' && (on || asked)) give = kept && kept !== mode ? kept : level;
        await db.batch([write({ level, ...give && { give } }), ...give ? [db.prepare("UPDATE rules SET mode = '' WHERE account = ?1 AND id = ?2").bind(c.mine, id)] : []]);
      }
      // (unless they've turned ours on again meanwhile, or that one by hand)
      if (give) { const now = older.here ? '' : kept; if (!c.actor.gen1gone && give !== 'quiet' && (!now || now === 'quiet') && await levelThere(c) === 'quiet') await setThere(c, give); await write({ level }).run(); }
    }
    c.touch(c.mine, 'account'); return { ok: true };
  },
  async 'rules.list'(c) { const { rules } = await chosen(c.env.DB, c.actor); return { rules: ids.filter((id) => rules.get(id)!.open).map((id) => shown(id, rules.get(id)!)) }; },
  async 'rules.set'(c) {
    const id = c.params.id as RuleId, { mode } = c.body; if (!Object.hasOwn(RULES, id)) throw new Refused('not_found', 'There’s no rule like that.');
    if (NEEDS[id] && !(await partsHere(c.env.DB, c.mine)).has(NEEDS[id])) throw new Refused('cannot', OLDER);
    // the other one goes off first: if that can't be done this one stays as it was, so a ride is never moved twice
    if (TWIN[id] && mode !== 'quiet' && itsTurn(c.actor, takenOf(id, (await chosen(c.env.DB, c.actor)).older))) { try { await setThere(c, 'quiet', id); } catch (e) { throw e instanceof Refused && e.code === 'source_signed_out' ? new Refused(e.code, 'Sign in to the older InFlite once, so that its own rule can be turned off. Until then this one stays as it was.') : new Refused('source_down', 'The rule it takes over from couldn’t be turned off, so this one stays as it was. Try again in a minute.'); } }
    await c.env.DB.prepare('INSERT INTO rules (account, id, mode) VALUES (?1, ?2, ?3) ON CONFLICT (account, id) DO UPDATE SET mode = excluded.mode').bind(c.mine, id, mode).run();
    c.touch(c.mine, 'account'); return { rule: shown(id, (await chosen(c.env.DB, c.actor)).rules.get(id)!) };
  },
  async 'rules.run'(c) {
    const db = c.env.DB, now = +c.now, zone = zoneOr(c.actor.zone), { rules: modes } = await chosen(db, c.actor), on = ids.filter((id) => RUN[id] && modes.get(id)!.mode !== 'quiet'), sum: Ran = { did: 0, suggested: 0 };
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
