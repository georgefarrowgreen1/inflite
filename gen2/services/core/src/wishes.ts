// Plans whose times InFlite chose. An assistant says what it would like in someone's days, and what comes back is a plan like any other, with the
// other times each thing could have. It's looked at again when it's kept, as the day may have changed.
//
// What an assistant is given here is worked out from what it may see, and never from the rest: not in a count, a reason, a refusal or which time comes
// first. What InFlite knows and it doesn't is only ever in `hidden`, which is for the person: in a notice, and on their own page.
import { Refused, may, type Actor, type AnswerOf, type BodyOf, type NewItem } from '@inflite/contract';
import { hashText, iso, ms, newId, type Context, type Handlers } from '@inflite/server';
import { broke, type Ctx, type Env } from './env.ts';
import { likesOf } from './likes.ts';
import { taken, whole, type Taken } from './gaps.ts';
import type { Step } from './gone.ts';
import { AGAIN, CHANGED, MOST, WAITS, add, allOwn, asPerson, carry, heard, isApp, itsOwn, lately, line, notByCard, one, plans, renamed, replace, runOf, described, forApp, seen, told, type New, type PlanRow } from './plans.ts';
import { dataOf, find, findAll } from './store.ts';
import { times, type Likes, type Offer as Found, type Wish } from './times.ts';
import { dateName, count, listOf, weekdayName } from './views/say.ts';
import { DAY, MIN, addDays, dayAt, daysFrom, startOf, zoneOr } from './views/when.ts';
import { forecast } from './views/weather.ts';
import { purseFor } from './weather/budget.ts';
import { homeOf, keysHere } from './weather/places.ts';
type Core = Handlers<'core', Env>; type Worked = Awaited<ReturnType<Core['plans.wish']>>; type Offer = Worked['offers'][number]; type Kept = Awaited<ReturnType<Core['plans.keep']>>; type Clash = AnswerOf<'plans.clashes'>['clashes'][number];
/** What was asked for. `around` is what it was asked to be near, which for something that had to go elsewhere since is when it was. */
type Thing = BodyOf<'plans.wish'>['things'][number] & { key: string };
/** As it's kept beside the plan. `rest`: the plan of what wasn't added when this one was kept, and `lost` what that was. `tried`: what was said yes to, as it was found to be at that moment, until all that follows from it is done. */
interface Wishes { things: Thing[]; offers: (Offer & Pick<Found, 'also'>)[]; unseen: boolean; rest?: string; lost?: Offer[]; tried?: Pick<Wishes, 'things' | 'offers' | 'unseen'> }

const wishesOf = (r: PlanRow): Wishes => JSON.parse(r.wishes!) as Wishes;
/** Without what's only for the person's page: that one time was wrong in two ways is no more than it could work out, but it isn't said. */
const forAll = (all: Wishes['offers']): Offer[] => all.map(({ also: _, ...o }) => o);

/* ---- finding ---- */
/** Whether there may be more in their days than it can see. It goes by what it was given, and never by what's there: that there's nothing in a space it can't see isn't for it to know. */
const partly = (a: Actor) => !a.busy && (a.spaces !== undefined || !may(a, 'day:read') && !may(a, 'items:read') || !may(a, 'rides:read'));
const OUT = new Set(['ride', 'run', 'walk']);
/** What anyone's likes are taken to be by one that can't read theirs: without their day, it would hear of them only in what's refused. */
const USUAL: Likes = { before: null, room: 15, clear: [] };
const tidy = (s: string) => s.normalize('NFC').trim().toLowerCase();
/** Times for them all, as `a` may see the days. `at`: when something is already, where it stays if it can. */
async function work(c: Pick<Ctx, 'env' | 'now' | 'later'>, a: Actor, things: Thing[], at = new Map<string, string>(), /** what's there already and is to be left out of the way: the thing itself */ but?: string): Promise<Wishes> {
  const { env } = c, now = +c.now, zone = zoneOr(a.zone), from = things.map((t) => t.from).sort()[0]!, to = things.map((t) => t.to).sort().at(-1)!, out = (t: Thing) => t.outdoors ?? (t.type === 'activity' && OUT.has(t.sport ?? '')), home = may(a, 'weather:read') ? await homeOf(env, a, now) : null;
  // (where they live comes with the weather, as it does in `me.get`. Without that nothing here goes by it, or guesses at a place and the time it takes to get there would find it)
  const [on, likes, places, sky] = await Promise.all([taken(env.DB, a.busy ? whole(a) : a, startOf(zone, addDays(from, -2)), startOf(zone, addDays(to, 3))), may(a, 'day:read') ? likesOf(env.DB, a.account) : USUAL, may(a, 'items:read') ? keysHere(env, a).then((all) => all.filter((p) => home || p.key !== 'home')) : [], home && things.some(out) ? forecast(env, home, now, purseFor(a, true), { later: c.later }).catch(() => null) : null]);
  /** Where it is, if that's home or a place of theirs it can see: undefined when it doesn't say, and null when nobody can tell. */
  const spot = (where?: string) => { if (where === undefined) return undefined; const w = tidy(where); return home && (w === 'home' || w === tidy(home.label)) ? home : places.find((p) => p.key === where || tidy(p.label) === w) ?? null; };
  const wishes = things.map((t): Wish => { const held = at.get(t.key), around = held ?? t.around; return { key: t.key, minutes: t.minutes, from: t.from, to: t.to, ...(around === undefined ? {} : { around: iso(ms(around)) }), ...(out(t) ? { out: true } : {}), ...(t.where === undefined ? {} : { at: spot(t.where) ?? null }), ...(held ? { held: true as const } : {}) }; });
  const offers = times(wishes, { zone, now, busy: on.flatMap((o) => o.r.id === but ? [] : [[o.from, o.to]]), likes, home, forecast: sky, whys: true });
  return { things, offers: offers.map(({ key, ...o }, i) => ({ key, title: things[i]!.title, ...o })), unseen: partly(a) };
}
/** The steps of a plan of it, in the order of the days. */
const stepsOf = (w: Wishes): Step[] => w.things.flatMap((t, i) => { const time = w.offers[i]!.times[0]; return time ? [{ t, time }] : []; }).sort((a, b) => ms(a.time.start) - ms(b.time.start)).map(({ t, time }) => ({ id: t.key, do: 'create', say: '', item: {
  type: t.type, title: t.title, space: 'me', ...(t.type === 'task' ? {} : { starts: time.start, ends: time.end }),
  data: t.type === 'task' ? { due: time.start } : t.type === 'event' ? { ...(t.where ? { location: t.where } : {}) } : { sport: t.sport ?? 'other', planned: true, minutes: t.minutes, ...(t.outdoors === false ? { indoor: true } : {}) },
} as NewItem }));

/* ---- what's said of it ---- */
const NONE = { full: 'the days are full', wet: 'it’s wet whenever it’s free', far: 'there’s no time to get there and back', dark: 'it’s dark whenever it’s free', never: 'those days have gone, or it’s too long for one' } as const;
const NOT = { weather: 'the weather', travel: 'the time to get there', dark: 'when it’s light' } as const;
const quoted = (all: { title: string }[]) => listOf(all.map((o) => `“${o.title}”`));
function saying(a: Actor, w: Wishes): string {
  const has = w.offers.filter((o) => o.times.length), none = w.offers.filter((o) => o.none), app = a.app ?? 'this', all: string[] = [];
  if (has.length) all.push(`${count(has.length, 'new thing')}.`, w.unseen ? has.length > 1 ? `None clash with what ${app} can see.` : `It doesn’t clash with anything ${app} can see.` : has.length > 1 ? 'None of them clash.' : 'It doesn’t clash with anything.');
  if (w.unseen) all.push(!may(a, 'day:read') && !may(a, 'items:read') ? 'I can’t see what’s in your day, so check these against it.' : a.spaces !== undefined ? a.spaces.length ? 'I only see the shared spaces you’ve chosen for me, so check these against any others.' : 'I can’t see your shared spaces, so check these against them.' : 'I can’t see your training, so check these against it.');
  for (const o of none) all.push(`There’s no time that works for “${o.title}”: ${NONE[o.none!]}.`);
  for (const k of ['weather', 'travel', 'dark'] as const) { const not = has.filter((o) => o.unchecked?.includes(k)); if (not.length) all.push(`For ${quoted(not)}, ${NOT[k]} couldn’t be checked.`); }
  return all.join(' ');
}

/* ---- keeping it as a plan ---- */
/** A plan of it, said by InFlite as any an app puts forward is. */
const planned = async (c: Ctx, w: Wishes, called: string, by: Pick<PlanRow, 'app' | 'app_name' | 'same' | 'run'>): Promise<New> => ({ ...await told(c, { title: called, steps: stepsOf(w) }), by: 'app', app: by.app, app_name: by.app_name, same: by.same, run: by.run, wishes: JSON.stringify(w) });
/** The newest of a plan's own, to whoever's asking, with its times. */
async function shown(c: Ctx, row: PlanRow): Promise<Worked> {
  if (!isApp(c.actor)) { const now = (await line(c, row)).at(-1)!; if (!now.wishes) throw new Refused('changed_elsewhere', CHANGED); const w = wishesOf(now); return { plan: (await described(c, [now]))[0]!, offers: forAll(w.offers), unseen: w.unseen, say: saying(c.actor, w) }; }
  const h = await heard(c, row.id); if (h.now.theirs) throw new Refused('changed_elsewhere', `${c.actor.name} has changed that one in InFlite, so it’s theirs to answer now.`); if (!h.own.wishes) throw new Refused('changed_elsewhere', CHANGED); const w = wishesOf(h.own), now = { ...w, unseen: w.unseen || partly(c.actor) }; return { plan: await forApp(c, h), offers: forAll(w.offers), unseen: now.unseen, say: saying(c.actor, now) };
}
const waits = (c: Ctx, r: PlanRow) => r.state === 'proposed' && !r.next && r.created >= +c.now - WAITS;

/** One at a time for each person, so that a second yes finds what the first one added. It's let go of by itself if whoever held it never finished. */
async function inTurn<T>(c: Ctx, run: () => Promise<T>): Promise<T> {
  const db = c.env.DB, key = `keep:${c.actor.account}`, mine = newId('own');
  for (let i = 0; ; i++) {
    const now = Date.now(); if (await db.prepare('INSERT INTO cache (key, value, until) VALUES (?1, ?2, ?3) ON CONFLICT (key) DO UPDATE SET value = excluded.value, until = excluded.until WHERE until <= ?4 RETURNING key').bind(key, mine, now + 30e3, now).first()) break;
    if (i === 100) throw new Refused('busy', undefined, { retry: 2 }); await new Promise((ok) => { setTimeout(ok, 50); });
  }
  try { return await run(); } finally { await db.prepare('DELETE FROM cache WHERE key = ?1 AND value = ?2').bind(key, mine).run(); }
}
/** The app itself, on a route only the front door asks. It says there what the app may read; if it hasn't, nothing here guesses. */
function theApp(c: Ctx): Ctx { if (c.actor.scopes === '*') throw new Error('plans.keep was asked without what the app may read'); return { ...c, actor: { ...c.actor, via: 'app' } }; }

/* ---- what it can't see ---- */
/** When each step's thing would be on. A to-do is as long as it was asked to be, and one nobody gave a length isn't in anyone's way. */
async function spans(c: Ctx, row: PlanRow): Promise<{ step: Step; from: number; to: number }[]> {
  const steps = JSON.parse(row.steps) as Step[], had = await findAll(c.env.DB, steps.flatMap((s) => s.target ?? [])), w = row.wishes ? wishesOf(row) : null, HALF = 30 * MIN;
  return steps.flatMap((s) => {
    const was = s.target ? had.get(s.target) : undefined, t = w?.things.find((x) => x.key === s.id), d = (s.item?.data ?? {}) as { due?: string; minutes?: number; parts?: unknown }, moved = s.do === 'move-session' ? s.args?.starts as string : s.do === 'change' ? s.patch?.starts : undefined;
    const starts = s.do === 'create' ? s.item?.starts ?? (t ? d.due : undefined) : moved; if (!starts || !starts.includes('T')) return []; const from = ms(starts), ends = s.do === 'create' ? s.item?.ends : s.do === 'change' ? s.patch?.ends : undefined;
    const long = ends ? ms(ends) - from : t ? t.minutes * MIN : was?.starts != null && was.ends !== null ? was.ends - was.starts : ((was?.type === 'activity' ? dataOf<'activity'>(was).minutes : d.minutes) ?? 0) * MIN || HALF; return long < DAY ? [{ step: s, from, to: from + Math.max(long, MIN) }] : [];
  });
}
interface Into { step: Step; from: number; on: Taken; seen: boolean }
/** What each step runs into, the first thing for each, and whether the app can see that too. What was only just added by the plan itself isn't there. */
async function hidden(c: Ctx, row: PlanRow, app: Actor, but: string[] = []): Promise<Into[]> {
  const all = await spans(c, row); if (!all.length) return []; const from = Math.min(...all.map((s) => s.from)) - DAY, to = Math.max(...all.map((s) => s.to)) + DAY, not = new Set([...but, ...all.flatMap((s) => s.step.target ?? [])]), db = c.env.DB;
  const [every, some] = await Promise.all([taken(db, whole(c.actor), from, to), taken(db, app, from, to)]), knows = new Set(some.map((o) => o.r.id)), there = every.filter((o) => !not.has(o.r.id)).sort((a, b) => a.from - b.from);
  return all.flatMap((s): Into[] => { const on = there.filter((o) => o.from < s.to && o.to > s.from), first = on.find((o) => !knows.has(o.r.id)) ?? on[0]; return first ? [{ step: s.step, from: s.from, on: first, seen: knows.has(first.r.id) }] : []; });
}
const nameOf = async (c: Ctx, space: string) => await c.env.DB.prepare('SELECT name FROM spaces WHERE id = ?1').bind(space).first<string>('name') ?? '';
const YOURS: Record<string, string> = { ride: 'Your ride', run: 'Your run', walk: 'Your walk', swim: 'Your swim', row: 'Your row', strength: 'Your strength session', other: 'Your session' };
/** Tells the person what the app said nothing of, as it can't see it. A locked phone may show this, so it says which space and never what. */
async function warn(c: Ctx, row: PlanRow, app: Actor, results: Done[]): Promise<void> {
  const done = new Map(results.flatMap((r) => r.ok ? [[r.step, r.item] as const] : [])), into = (await hidden(c, row, app, [...done.values()].flatMap((i) => i ?? []))).filter((x) => !x.seen && done.has(x.step.id)), x = into[0], zone = zoneOr(c.actor.zone), today = dayAt(zone, +c.now);
  // (it's asked for whether or not there's anything, so that the answer takes no longer when there is)
  const space = await nameOf(c, x?.on.r.space ?? ''); if (!x) return;
  const item = x.step.item, day = dayAt(zone, x.from), what = item?.type === 'activity' ? YOURS[(item.data as { sport?: string }).sport ?? 'other'] ?? YOURS.other! : `“${(item?.title ?? 'Something').slice(0, 60)}”`, n = daysFrom(today, day), id = done.get(x.step.id);
  c.tell({ account: c.actor.account, title: `${what} on ${weekdayName(day)}${n < 7 ? '' : ` ${dateName(day, today)}`} runs into something ${space ? `at ${space.slice(0, 40)}` : 'else of yours'}.`, body: `${app.app ?? 'The app'} can’t see that, and isn’t told.${into.length > 1 ? ` ${count(into.length - 1, 'other thing')} it added ${into.length > 2 ? 'run' : 'runs'} into something too.` : ''}`, url: id ? `/item/${id}` : `/ask/plan/${row.id}`, tag: `plan-${row.id}`, kind: 'reminder' });
}

/** What was added, by the step that added it. A plan has that written once it's done, so for one that stopped before then it's worked out from what's there: null while it may still be going on. */
async function added(c: Ctx, row: PlanRow): Promise<Done[] | null> {
  const db = c.env.DB, had = JSON.parse(row.results) as Done[]; if (had.length) return had; if (Date.now() - row.updated < 30e3) return null;
  const { results: made } = await db.prepare("SELECT item FROM journal WHERE plan = ?1 AND account = ?2 AND did = 'made' AND undoes IS NULL").bind(row.id, row.account).all<{ item: string }>(), there = [...(await findAll(db, made.map((m) => m.item))).values()];
  const all = (JSON.parse(row.steps) as Step[]).flatMap((s): Done[] => { const i = s.item!, k = there.findIndex((r) => r.type === i.type && r.title === i.title && (r.type === 'task' ? dataOf<'task'>(r).due === (i.data as { due?: string }).due : r.starts === ms(i.starts!))); return k < 0 ? [] : [{ step: s.id, ok: true, item: there.splice(k, 1)[0]!.id }]; });
  if (all.length) await db.prepare("UPDATE plans SET results = ?2 WHERE id = ?1 AND results = '[]'").bind(row.id, JSON.stringify(all)).run(); return all;
}
interface Done { step: string; ok: boolean; item?: string }
/** All that follows from a yes, once what fits has been added: a plan of the rest, and a word to the person where something runs into what the app can't see. Each is written down as it's done, so that if it stops on the way, the next time it's asked goes on from there. */
async function follow(c: Ctx, app: Actor, id: string): Promise<void> {
  const db = c.env.DB, row = await itsOwn(c, id); let w = wishesOf(row); const { tried } = w; if (!tried || row.once === null || (row.state !== 'done' && row.state !== 'part-done')) return;
  const done = await added(c, row); if (!done) return; const over = new Set(done.map((r) => r.step)), kept = (next: Wishes) => { w = next; return db.prepare('UPDATE plans SET wishes = ?2 WHERE id = ?1').bind(id, JSON.stringify(w)).run(); };
  if (!w.lost) {
    // (one of them for a plan, whoever gets here first)
    const at = tried.things.flatMap((t, i) => over.has(t.key) ? [] : [i]), left: Wishes = { things: at.map((i) => tried.things[i]!), offers: at.map((i) => tried.offers[i]!), unseen: tried.unseen }, mark = `rest:${id}`;
    const again = stepsOf(left).length ? (await add(c, { ...await planned(c, left, row.said ?? row.title, { ...row, same: null }), mark }))?.id ?? await db.prepare('SELECT id FROM plans WHERE account = ?1 AND mark = ?2').bind(row.account, mark).first<string>('id') : null; await kept({ ...w, lost: forAll(left.offers), ...(again ? { rest: again } : {}) });
  }
  try { await warn(c, row, app, done); const { tried: _, ...rest } = w; await kept(rest); } catch (e) { broke('plans.keep', e); }
}

const WRONG = { busy: 'something else is on then', far: 'there isn’t time to get there and back', wet: 'it’s wet then', dark: 'it’s dark then', likes: 'it’s in time they keep clear, or earlier than they like' } as const, MOVES = new Set(['activity', 'event']);
export const wishes: Pick<Core, 'items.better' | 'plans.wish' | 'plans.move' | 'plans.checked' | 'plans.keep' | 'plans.week' | 'plans.clashes'> = {
  /** (it only says. To move it is a change like any other, and is put forward as one) */
  async 'items.better'(c) {
    const a = c.actor, row = await find(c.env.DB, a, c.params.id), zone = zoneOr(a.zone); const d = dataOf<'activity' & 'event'>(row) as { sport?: string; minutes?: number; indoor?: boolean; done?: boolean; planned?: boolean; location?: string };
    // (something planned for a day with no time said has a best time all the same. Anything else on all day is on all day)
    const day = row.starts === null && row.type === 'activity' && d.planned && !d.done ? row.all_day : null; if (!MOVES.has(row.type) || row.starts === null && !day) throw new Refused('cannot', 'That has no time to look at.', { field: 'id' }); if (row.repeats) throw new Refused('cannot', 'That one repeats, so it has more than one time.', { field: 'id' }); if (row.starts === null ? day! < dayAt(zone, +c.now) : row.starts <= +c.now) throw new Refused('cannot', row.starts === null ? 'That day has gone.' : 'That’s begun already.', { field: 'id' });
    const minutes = Math.round(row.starts !== null && row.ends !== null ? (row.ends - row.starts) / MIN : d.minutes ?? 60) || 60; if (minutes > 840) throw new Refused('cannot', 'That lasts too long to find another time for.', { field: 'id' });
    const from = day ?? dayAt(zone, row.starts!), to = c.query.to ?? from; if (to < from || daysFrom(from, to) > 7) throw new Refused('bad_request', 'Give a day from the one it’s on to a week after.', { field: 'to' });
    const start = row.starts === null ? undefined : iso(row.starts), thing: Thing = { key: '1', title: row.title, type: row.type as 'activity' | 'event', minutes, from, to, ...(start ? { around: start } : {}), ...(d.sport ? { sport: d.sport as Thing['sport'] } : {}), ...(d.indoor ? { outdoors: false } : {}), ...(d.location ? { where: d.location } : {}) }, w = await work(c, a, [thing], undefined, row.id), { key: _k, title: _t, ...o } = forAll(w.offers)[0]!, fine = !!o.times[0] && ms(o.times[0].start) === row.starts;
    // (one that isn't on a quarter hour is only as wrong as the quarter hour nearest it)
    const ok = fine || !!o.times[0] && !o.moved && row.starts !== null && Math.abs(ms(o.times[0].start) - row.starts) <= 15 * MIN, why = w.offers[0]!.also ?? (o.moved ? [o.moved] : []), blind = w.unseen ? ' I may not see all of their day, so check it against the rest.' : '', not = (['weather', 'travel', 'dark'] as const).filter((k) => o.unchecked?.includes(k)).map((k) => NOT[k]);
    const say = ok ? `“${row.title}” is fine when it is.` : !start && !o.none ? `“${row.title}” has no time yet. ${o.times.length > 1 ? 'These are the best for it, the first above all' : 'This is the best for it'}. change_item gives it one.` : o.none ? `There’s no ${start ? 'better' : 'good'} time for “${row.title}” ${from === to ? 'that day' : 'on those days'}: ${NONE[o.none]}.` : `${why.length ? `“${row.title}” would be better at another time: ${listOf(why.map((x) => WRONG[x]))}.` : `“${row.title}” could be at another time.`} change_item moves it.`;
    return { id: row.id, title: row.title, ...(start ? { now: { start, end: iso(row.starts! + minutes * MIN) } } : {}), fine: ok, ...o, unseen: w.unseen, say: `${say}${not.length ? ` I couldn’t check ${listOf(not)}.` : ''}${blind}` };
  },
  async 'plans.wish'(c) {
    const db = c.env.DB, a = c.actor, app = isApp(a), { title } = c.body, things = c.body.things.map((t, i): Thing => ({ ...t, key: String(i + 1) })), by = { app: app ? a.access : null, app_name: app ? a.app?.slice(0, 80) ?? null : null, same: app ? await hashText(JSON.stringify(['wish', title, things])) : null, run: await runOf(c, null) };
    const again = async () => { const id = app ? await db.prepare(lately(1)).bind(a.account, a.access, by.same, +c.now - AGAIN).first<string>('id') : null; if (!id) return null; const r = await one(c, id); return shown(c, r.theirs ? await db.prepare('SELECT * FROM plans WHERE account = ?1 AND app = ?2 AND same = ?3 AND theirs IS NULL ORDER BY rowid DESC LIMIT 1').bind(a.account, a.access, by.same).first<PlanRow>() ?? r : r); };
    const had = await again(); if (had) return had;
    if ((await db.prepare("SELECT count(*) AS n FROM plans WHERE account = ?1 AND app IS ?3 AND state = 'proposed' AND created > ?2").bind(c.mine, +c.now - WAITS, by.app).first<number>('n') ?? 0) >= MOST) throw new Refused('cannot', 'Too many plans are waiting already. Approve or dismiss some first.');
    const w = await work(c, a, things); if (!stepsOf(w).length) return { offers: forAll(w.offers), unseen: w.unseen, say: saying(a, w) };
    const row = await add(c, await planned(c, w, title, by)); if (row) { c.status(201); return shown(c, row); } const other = await again(); if (!other) throw new Refused('busy', undefined, { retry: 1 }); return other;
  },
  async 'plans.move'(c) {
    const a = c.actor, app = isApp(a), { step, start } = c.body, old = app ? await itsOwn(c, c.params.id) : await one(c, c.params.id), at = ms(start), not = (): never => { throw new Refused('bad_request', 'That isn’t one of the times on offer. Choose one that is.', { field: 'start' }); };
    if (!old.wishes) throw new Refused('cannot', 'InFlite didn’t choose the times in that plan, so there are none to choose from.');
    const w = wishesOf(old), i = w.offers.findIndex((o) => o.key === step), time = w.offers[i]?.times.find((t) => ms(t.start) === at); if (!time) return not();
    // (asked for twice, as when a connection drops: it's there already)
    const since = async (): Promise<Worked> => { const now = await shown(c, old), o = now.offers[i]; if (!o?.times[0] || ms(o.times[0].start) !== at) throw new Refused('changed_elsewhere', CHANGED); return now; };
    if (old.next) return since(); if (!waits(c, old)) throw old.state === 'proposed' ? new Refused('cannot', 'That plan is over a week old. Ask again.') : new Refused('already_done', old.state === 'dismissed' ? 'That plan was dismissed.' : 'That plan has been done already.');
    if (time === w.offers[i]!.times[0]) return shown(c, old);
    const run = await runOf(c, old), held = (o: Offer) => o.times[0] ? [[o.key, o.times[0].start] as const] : [], still = new Map(w.offers.flatMap(held)), there = new Map(still).set(step, time.start); let now = await work(c, a, w.things, there);
    // (gone since it was offered: it's left where it was, and what's offered now is what there is)
    if (now.offers[i]!.times[0]?.start !== time.start) now = await work(c, a, w.things, still);
    // (what a person moves is another step, as in any plan they change: an app is told which of its own were done. One it moved itself is the same one)
    const stays = (k: number) => { const t = now.offers[k]!.times[0]?.start; return t !== undefined && t === still.get(now.offers[k]!.key); }, offers = now.offers.map((o, k) => { if (!stays(k)) return o; const { moved: _m, also: _a, ...rest } = o, { moved, also } = w.offers[k]!; return { ...rest, ...(moved ? { moved } : {}), ...(also ? { also } : {}) }; });
    const steps = stepsOf({ ...now, offers }), named = new Map(app ? [] : renamed(JSON.parse(old.steps) as Step[], steps, true).map((s, k) => [steps[k]!.id, s.id])), key = (k: string) => named.get(k) ?? k, next: Wishes = { ...now, unseen: w.unseen || now.unseen, things: now.things.map((t) => ({ ...t, key: key(t.key) })), offers: offers.map((o) => ({ ...o, key: key(o.key) })) };
    const row = await replace(c, old, { ...await planned(c, next, old.said ?? old.title, { ...old, run }), theirs: !app || !!old.theirs }); if (!row) { const r = await one(c, old.id); if (r.next) return since(); throw new Refused('already_done', 'That plan has been answered already.'); } c.status(201); return shown(c, row);
  },
  async 'plans.checked'(c) {
    const row = await one(c, c.params.id); if (!row.wishes) throw new Refused('not_found', 'InFlite didn’t choose the times in that plan.'); const w = wishesOf(row), all = w.things.map((t, i) => ({ t, o: w.offers[i]! })), had = all.flatMap(({ t, o }) => o.moved && t.around ? [ms(t.around)] : []), on = had.length ? await taken(c.env.DB, whole(c.actor), Math.min(...had) - DAY, Math.max(...had) + 2 * DAY) : [];
    return { title: row.said ?? row.title, ...(row.app_name ? { by: row.app_name } : {}), waiting: waits(c, row), unseen: w.unseen, from: w.things.map((t) => t.from).sort()[0]!, to: w.things.map((t) => t.to).sort().at(-1)!, things: all.map(({ t, o }) => {
      const { also, ...offer } = o, why = also ?? (o.moved ? [o.moved] : []), at = o.moved && t.around ? ms(t.around) : null, end = at === null ? 0 : at + t.minutes * MIN;
      // (what was there: something of theirs, or another of these)
      const others = all.flatMap((x) => x.o !== o && x.o.times[0] ? [{ from: ms(x.o.times[0].start), to: ms(x.o.times[0].end), title: x.t.title }] : []), into = at !== null && why.includes('busy') ? [...on.map((x) => ({ from: x.from, to: x.to, title: x.r.title })), ...others].filter((x) => x.from < end && x.to > at).sort((x, y) => x.from - y.from)[0] : undefined;
      return { ...offer, type: t.type, ...(t.sport ? { sport: t.sport } : {}), ...(at === null ? {} : { had: iso(at) }), why, ...(into ? { into: { title: into.title, start: iso(into.from) } } : {}) };
    }) };
  },
  async 'plans.keep'(c): Promise<Kept> {
    const { id, steps: only, how } = c.body, first = await itsOwn(c, id); if (first.next) throw new Refused('changed_elsewhere', CHANGED); if (!first.wishes) return plans['plans.yes'](c as unknown as Context<'plans.yes', Env>);
    const as = theApp(c), a = as.actor, rest = async (of: string) => { const r = await itsOwn(c, of); return { rest: await forApp(c, await heard(c, r.id)), offers: forAll(wishesOf(r).offers) }; };
    return inTurn(c, async (): Promise<Kept> => {
      const row = await itsOwn(c, id), w = wishesOf(row); if (row.next) throw new Refused('changed_elsewhere', CHANGED);
      const after = async (): Promise<Kept> => { await follow(c, a, id); const now = await itsOwn(c, id), k = wishesOf(now), s = await seen(c, id); return { ...s, ...(k.rest ? { rest: await forApp(c, await heard(c, k.rest)) } : {}), ...(k.lost?.length ? { offers: k.lost } : {}) }; }; if (!waits(c, row)) return after();
      // (what a job left is only ever kept by its person, in InFlite)
      if (row.run) return seen(c, id);
      const steps = JSON.parse(row.steps) as Step[], chosen = steps.filter((s) => !only || only.includes(s.id)); if (!chosen.length || (only && chosen.length !== new Set(only).size)) throw new Refused('bad_request', 'Choose steps from this plan.', { field: 'steps' }); if (how === 'once' && (a.acts !== 'own' || a.held || !await allOwn(c, chosen))) return seen(c, id); if (how === 'card' && await notByCard(c, row, chosen)) return seen(c, id);
      const at = new Map(w.offers.flatMap((o) => o.times[0] ? [[o.key, o.times[0].start] as const] : [])), picked = new Set(chosen.map((s) => s.id)), now = await work(c, a, w.things.filter((t) => picked.has(t.key)), at), fits = new Set(now.offers.filter((o) => o.times[0] && ms(o.times[0].start) === ms(at.get(o.key)!)).map((o) => o.key));
      // (when it was is what it's said to have been moved from)
      const left = (from: Wishes, not: (k: string) => boolean): Wishes => { const keys = from.things.flatMap((t, i) => not(t.key) ? [i] : []); return { things: keys.map((i) => { const t = from.things[i]!; return fits.has(t.key) || !at.has(t.key) ? t : { ...t, around: at.get(t.key)! }; }), offers: keys.map((i) => from.offers[i]!), unseen: w.unseen || from.unseen }; }, lost = left(now, (k) => !fits.has(k)), called = row.said ?? row.title;
      if (!fits.size) {
        const every = left(picked.size === w.things.length ? now : await work(c, a, w.things, at), () => true); if (!stepsOf(lost).length) return { ...await seen(c, id), offers: forAll(lost.offers) };
        const next = await replace(c, row, await planned(c, every, called, row)); if (!next) return after(); return { ...await seen(c, id), ...await rest(next.id), offers: forAll(lost.offers) };
      }
      // (written down before anything's added, so that nothing that follows is lost if it stops on the way. If it does, what was added is in their days all the same, and that's what's answered)
      const put = (x: Wishes) => c.env.DB.prepare('UPDATE plans SET wishes = ?2 WHERE id = ?1').bind(id, JSON.stringify(x)).run(); await put({ ...w, tried: left(now, () => true) });
      let wrong: unknown; try { await carry(asPerson(c), row, [...fits], how === 'once' ? 1 : 2); } catch (e) { if (e instanceof Refused && e.code === 'already_done') return after(); wrong = e; }
      if ((await itsOwn(c, id)).state === 'proposed') { await put(w); if (wrong) throw wrong; return seen(c, id); }
      if (wrong) broke('plans.keep', wrong); return after();
    });
  },
  async 'plans.week'(c) { const h = await heard(c, c.params.id), r = h.own; if (!r.wishes) throw new Refused('not_found', 'InFlite didn’t choose the times in that plan.'); const w = wishesOf(r); return { title: r.said ?? r.title, unseen: w.unseen || partly(c.actor), from: w.things.map((t) => t.from).sort()[0]!, to: w.things.map((t) => t.to).sort().at(-1)!, offers: forAll(w.offers), ...(w.rest ? { rest: w.rest } : {}) }; },
  async 'plans.clashes'(c) {
    const row = await one(c, c.body.id), may = c.body.apps.find((x) => x.id === row.app), scopes = may?.scopes ?? [], spaces = may ? may.spaces : []; if (!row.app || !waits(c, row)) return { clashes: [] }; const { spaces: _, ...person } = c.actor, app: Actor = { ...person, via: 'app', access: row.app, scopes, ...(spaces ? { spaces } : {}) };
    const all = await hidden(c, row, app); return { clashes: await Promise.all(all.map(async (x): Promise<Clash> => ({ step: x.step.id, space: await nameOf(c, x.on.r.space), title: x.on.r.title, start: iso(x.on.from), ...(x.seen ? { seen: true as const, ...(x.on.r.created > row.created ? { since: true as const } : {}) } : {}) }))) };
  },
};
