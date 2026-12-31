// People, their calendar, notes and reminders. They're here already, through the connectors: what changes is where they
// live. Each part is read whole, counted on both sides and switched in one go by core (services/core/src/homes.ts), which
// won't unless every record agrees. Afterwards the older one is still read, each hour, for what a phone that was asleep
// sends there late; nothing goes back to it; and it stops ringing for reminders, one at a time.
import { Refused, TryLater, type Actor, type Api, type Connector, type Found, type Pull, type Tally } from '@inflite/contract';
import { gen1Keyed, iso, newId } from '@inflite/server';
import { apply, type Applied } from '../apply.ts';
import { baseOf, going, live, rowOf, rowsOf, type Row } from '../connections.ts';
import { afresh, type Hands, type MoveRow, type Mover, type Was, type Went } from '../moving.ts';
import { asking, broke, system, type Bell, type Env } from '../types.ts';
import { calendarsThere, diaryBare, diaryThere } from './look.ts';
import { goes, unheard } from './must.ts';
import { FOR } from '../push.ts';

/** What the diary keeps in `was`, beside what the machine does. */
interface Diary extends Was {
  /** it had been disconnected, so there was nothing to bring */ closed?: true;
  /** the rule that moves a ride out of the rain is ours now, or is being made so */ rules?: true;
  /** what they said to do with those the older one says have gone, before the switch */ keep?: true; brake?: false;
  /** by id there: calendars from a file, theirs now; and calendars read from their own address now. The connector passes over both */ own?: string[]; without?: string[];
  /** the connection each linked calendar became, by its id there */ link?: Record<string, string>; /** those of them this connected, until what they'd added is carried to it: gone back before that, it's disconnected again */ made?: Record<string, true>;
  /** what to say of calendars, once it's known */ words?: string[];
  /** reminders that were stopped from ringing there, by ref: the version and time each had, written down before it's asked; then when it was done, and the time that gave it. `waking`: being turned on again */ silenced?: Record<string, { v: number; from: string; at?: string; to?: string; waking?: true }>;
  /** what a late read says has gone, by ref, and when it first did */ missing?: Record<string, number>;
}
const was = (r: Pick<MoveRow, 'was'>) => JSON.parse(r.was) as Diary;
const NAMES = { 'gen1-people': 'People', 'gen1-calendar': 'Calendar', 'gen1-notes': 'Notes', 'gen1-reminders': 'Reminders' } as const;
export type Part = keyof typeof NAMES; type One = { one: string; many: string };
/** Investments are brought by steps of their own (./money.ts), and begin, and are read afterwards, as these are. */
type Any = Part | 'gen1-markets'; const CALLED: Record<Any, string> = { ...NAMES, 'gen1-markets': 'Investments' }, areaOf = (id: string) => id === 'gen1-markets' ? 'money' : 'diary';
const THING: Record<Any, One> = { 'gen1-markets': { one: 'investment', many: 'investments' }, 'gen1-people': { one: 'person', many: 'people' }, 'gen1-calendar': { one: 'event', many: 'events' }, 'gen1-notes': { one: 'note', many: 'notes' }, 'gen1-reminders': { one: 'reminder', many: 'reminders' } };
/** Those whose records link to others. */
const LINKED: Part[] = ['gen1-calendar', 'gen1-notes', 'gen1-reminders'];
export const isPart = (id: string): id is Part => Object.hasOwn(NAMES, id);
const thing = (id: string) => Object.hasOwn(THING, id) ? THING[id as Any].many : 'things', count = (n: number, p: Any) => `${n} ${n === 1 ? THING[p].one : THING[p].many}`, stay = (p: Any) => `so ${THING[p].many} stay there for now`;
/** Why a connection whose things live here can't be started, paused or ended. */
export const livesHere = (id: string) => `Your ${thing(id)} live here now. See Settings, From the older InFlite.`;
export const movingNow = (id: string) => `Your ${thing(id)} are moving. Wait until that’s done.`;

const MIN = 60, HOUR = 3600, DAY = 86400, ROUNDS = 5, MOST = 20000, AT_A_TIME = 20;
/** How far a read has got. Kept in the object: a row is for what's said, and for going back. `had`: the ordinary read's place, taken up first so that what has gone since is known to have gone. */
interface Read { at: string | null; had?: boolean; batch: string; /** couldn't be read, and are being kept back */ hurt: number; held: number; /** said to have gone, for if they say to remove them */ gone: string[]; rounds: number; differed?: true; done?: true; /** its last page is being given */ last?: true; /** calendars from a file */ own?: string[]; until?: string }
const readKey = (p: string) => `move:${p}`, refsKey = (p: string) => `move:${p}:refs`, feedsKey = 'move:feeds', linksKey = (p: string) => `move:${p}:links`;
const recalled = <T>(h: Hands, k: string): T | null => { const v = h.recall(k); return v ? JSON.parse(v) as T : null; };
const kept = (h: Hands, k: string, v: unknown) => h.remember(k, v === null ? null : JSON.stringify(v));
export const forget = (h: Hands, p: string) => { for (const k of [readKey(p), refsKey(p), linksKey(p)]) h.remember(k, null); };
/** A calendar it subscribes to: read-only, so what has gone from it is simply gone. */
export const feed = (ref: string) => ref.startsWith('feed:');
/** What an event is known by, whichever way it comes. */
const known = (f: Pick<Found, 'title' | 'starts' | 'allDay'>) => `${String(f.title).trim().toLowerCase()} ${Date.parse(f.starts ?? '') || f.allDay || ''}`;
/** Its own words for how many: "One note", "12 people". */
const some = (n: number, p: Part) => count(n, p).replace(/^1 /, 'One ');
export const isHere = (n: number, p: Any, left?: number) => `The older InFlite says ${count(n, p)} ${n === 1 ? 'has' : 'have'} gone${left === 0 ? ', which is all of them' : ''}. ${n === 1 && p !== 'gen1-people' ? 'It’s' : 'They’ve'} been kept here.`;

export async function home(h: Hands, actor: Actor, part: string) { return (await asking(h.env.CORE, actor, 'source.homes')).body.homes.some((x) => x.part === part); }
/** Whether a device here can be told: one that notices reach. */
export const canTell = async (env: Env, account: string, /** of the weather, which is all that Weather by itself is told */ weather = false) => !!(await env.DB.prepare(`SELECT 1 x FROM devices WHERE account = ?1 AND failing IS NULL${FOR(weather)} LIMIT 1`).bind(account).first());

/* ---- the steps, one part at a time ---- */
/** First, how its connection is: what someone turned off mustn't come back by moving. */
export async function send(h: Hands, actor: Actor, r: MoveRow, part: Any): Promise<Went> {
  const w = was(r); let con = await rowOf(h.env, h.account, part); forget(h, part);
  // (core did it, and we never heard)
  if (await home(h, actor, part)) return w.closed ? shut(actor, part) : { state: 'moved', step: 'after', note: null, needs: null, again: 0 };
  // (the account there has gone: what it gave stays, and is all there'll ever be)
  if (actor.gen1gone && going(con)) { await h.leave(part, true); con = await rowOf(h.env, h.account, part); }
  if (con?.state === 'ending') { await h.finish(part).catch((e) => broke('move:end', e)); con = await rowOf(h.env, h.account, part); if (con?.state === 'ending') return { state: 'waiting', note: 'InFlite is still clearing up after you disconnected this. It carries on when that’s done.', again: 5 * MIN }; }
  if (con?.state === 'off' || !con && actor.gen1gone) {
    // (first, that nothing of it comes: stopped once core has it, it would say it's here with nothing said of what stayed)
    await h.put(r, { was: { closed: true } }); const { body } = await asking(h.env.CORE, actor, 'source.move', { body: { connector: part, refs: [], hurt: 0, own: [], keep: false, closed: true } }); if (!body.moved) return { again: MIN };
    return shut(actor, part);
  }
  // (one they'd paused goes on, where it has to come)
  if (con?.paused && goes(h.env, r)) { await h.env.DB.prepare('UPDATE connections SET paused = 0, fails = 0 WHERE account = ?1 AND id = ?2').bind(h.account, part).run(); con = await rowOf(h.env, h.account, part); }
  if (con?.paused) return { state: 'waiting', note: `Paused. Carry on with ${CALLED[part]} first.`, needs: 'resume', again: null };
  if (!con) await h.env.DB.prepare("INSERT INTO connections (account, id, state, made) VALUES (?1, ?2, 'on', ?3) ON CONFLICT DO NOTHING").bind(h.account, part, h.d.now()).run();
  // (the older one stops ringing once they're here, so something here has to be able to. But nothing of theirs rings there, if they've never been)
  if (part === 'gen1-reminders' && !w.asked?.quiet && !w.run && !unheard(h.env, actor, 'diary') && !await canTell(h.env, h.account)) {
    const { api } = await h.open(part, actor); if (toCome(h, (await h.d.older!.there(api, part)).bells)) return NOTIFY;
  }
  // (from here its connection keeps still: first said, then whatever it was at is stopped)
  if (r.state !== 'moving') return { state: 'moving', note: null, needs: null, again: 0 };
  await h.halt(part); const waits = await pushed(h, actor, part); if (waits) return waits;
  return { step: 'read', note: null, needs: null, there: null, here: 0, ...w.closed ? { was: { closed: null } } : {}, again: 0 };
}
/** Settled, with nothing brought: what they'd disconnected stays where it is, and is said to. */
const shut = (actor: Actor, part: Any): Went => ({ state: 'moved', step: 'after', there: null, here: null, note: actor.gen1gone ? 'The older InFlite account has gone. What had come from it is here.' : 'You disconnected this, so nothing was brought.', needs: null, was: { closed: true, left: actor.gen1gone ? null : [`Your ${CALLED[part].toLowerCase()}: you disconnected ${part === 'gen1-calendar' ? 'it here, so it stays' : 'them here, so they stay'} in the older InFlite.`] }, again: 0 });
const NOTIFY: Went = { state: 'waiting', step: 'send', note: 'Reminders will only reach you if notifications are on here.', needs: 'notify', again: null };
/** When the last there that would still ring does. 0: none would. */
const toCome = (h: Hands, bells: Bell[] = []) => h.d.older!.toHush(bells).reduce((last, b) => b.due !== null && b.due > h.d.now() ? Math.max(last, b.due) : last, 0);
/** How many are said to be here while it's read: one that's read again from the start isn't counted backwards, nor past how many there were. The count itself says how many there are. */
const upTo = (r: MoveRow, here: number) => Math.min(r.there ?? Infinity, Math.max(r.here ?? 0, here));
/** Everything changed here goes first. Null once it has. */
export async function pushed(h: Hands, actor: Actor, part: Any): Promise<Went | null> { const { c, api } = await h.open(part, actor), n = await h.push(c, actor, api); return n ? unsent(n) : null; }
export const unsent = (n: number): Went => ({ state: 'waiting', note: `${n === 1 ? 'One change' : `${n} changes`} made here ${n === 1 ? 'hasn’t' : 'haven’t'} reached the older InFlite yet. This carries on when ${n === 1 ? 'it has' : 'they have'}.`, again: 5 * MIN });
/** Whether its connection still is as it was when this began. */
export const steady = async (h: Hands, part: Any) => live(await rowOf(h.env, h.account, part));

/** Takes one page: what it gives goes to core, and each of its own records' marks are kept. */
async function page(h: Hands, actor: Actor, part: Part, w: Diary, p: Read, from: string | null, whole: boolean): Promise<{ more: boolean; news: number }> {
  // (stopped as the last page was given: given again, by itself, it would look as though all the rest had gone. So from the start)
  if (whole && p.last) { Object.assign(p, { at: null, batch: newId('bat'), hurt: 0, held: 0, last: undefined }); from = null; kept(h, refsKey(part), null); kept(h, readKey(part), p); }
  const { c, api } = await h.open(part, actor), got = await c.pull!({ since: from, api }); if (!got || !Array.isArray(got.items)) throw new Error('not a pull');
  const next = got.cursor ?? null, more = !!got.more && next !== from, refs = recalled<Record<string, string | null>>(h, refsKey(part)) ?? {}, gone = got.gone ?? [], careful = w.brake !== false; let news = 0; if (whole && !more) { p.last = true; kept(h, readKey(part), p); }
  const r = await apply(h.env, { connector: part, actor, reads: c.reads, alive: () => h.signal.throwIfAborted(), items: got.items, gone: w.keep ? gone.filter(feed) : careful ? gone : [...new Set([...p.gone, ...gone])], careful, whole: whole ? { batch: p.batch, last: !more, hurt: p.hurt > 0 } : undefined });
  if (part === 'gen1-calendar') sampled(h, got.items);
  for (const f of got.items) if (typeof f?.ref === 'string' && !feed(f.ref)) { const u = f.updated ?? null; if (refs[f.ref] !== u || !(f.ref in refs)) news++; refs[f.ref] = u; }
  for (const g of gone) if (!feed(g)) { if (g in refs) news++; delete refs[g]; }
  p.at = next; p.last = undefined; p.hurt += r.hurt; p.held = Math.max(p.held, r.held ?? 0); p.gone = careful ? [...new Set([...p.gone, ...gone])] : []; kept(h, refsKey(part), refs); kept(h, readKey(part), p); await h.spread(r.touched);
  return { more, news };
}
/** For each calendar it subscribes to, some of what's in it, to know it by when it comes another way. */
function sampled(h: Hands, items: Found[]) {
  const all = recalled<Record<string, string[]>>(h, feedsKey) ?? {}; let any = false;
  for (const f of items) if (typeof f?.ref === 'string' && feed(f.ref) && f.from) { const had = all[f.from] ??= []; if (had.length < 200 && !had.includes(known(f))) { had.push(known(f)); any = true; } } if (any) kept(h, feedsKey, all);
}
const refsOf = (h: Hands, part: Part) => recalled<Record<string, string | null>>(h, refsKey(part)) ?? {};
async function read(h: Hands, actor: Actor, r: MoveRow, part: Part): Promise<Went> {
  const w = was(r), cal = part === 'gen1-calendar', p = recalled<Read>(h, readKey(part)) ?? { at: null, batch: newId('bat'), hurt: 0, held: 0, gone: [], rounds: 0 };
  // (told to remove them, it's those that are still missing: some may be back)
  if (p.done && w.brake === false && p.gone.length) { const { api } = await h.open(part, actor), has = new Set((await h.d.older!.there(api, part)).refs.map(([ref]) => ref)); p.gone = p.gone.filter((ref) => !has.has(ref)); }
  // (its own read again from the start: they've said what to do, or the two sides differed)
  if (p.done) { Object.assign(p, { at: null, batch: newId('bat'), hurt: 0, held: 0, done: undefined, had: true }); kept(h, refsKey(part), null); }
  // (a calendar's read is never "everything": what its feeds hold slides into the past, and stays. So what has gone is asked of the place the ordinary read had got to)
  if (cal && !p.had) {
    const con = await rowOf(h.env, h.account, part), from = p.at ?? con?.cursor ?? null; if (from !== null && (await page(h, actor, part, w, p, from, false)).more) return { again: 0 };
    if (p.held && !w.keep) return stopped(h, part, p, undefined, (await h.d.older!.there((await h.open(part, actor)).api, part)).count); p.had = true; p.at = null; kept(h, refsKey(part), null); kept(h, readKey(part), p); return { again: 0 };
  }
  // (nor is it once they've said to keep what it hasn't got: everything it doesn't mention stays, few or many)
  const { more } = await page(h, actor, part, w, p, p.at, !cal && !w.keep), here = Object.keys(refsOf(h, part)).length; if (more) return { here: upTo(r, here), again: 0 };
  if (p.hurt) { forget(h, part); return { state: 'stuck', here, note: `${some(p.hurt, part)} in the older InFlite couldn’t be read, ${stay(part)}.`, again: null }; }
  if (p.held && !w.keep) return stopped(h, part, p, here);
  if (here > MOST) return { state: 'stuck', here, note: `There are more than ${MOST.toLocaleString('en-GB')} there, ${stay(part)}.`, again: null };
  if (cal) {
    // (what came from a file becomes theirs. Said before the switch: from then on the connector passes over it, whatever becomes of it there)
    const { c, api } = await h.open(part, actor), given = await h.d.older!.imported(api), a = await apply(h.env, { connector: part, actor, items: given.items, reads: c.reads, alive: () => h.signal.throwIfAborted() }); await h.spread(a.touched);
    p.own = given.calendars.flatMap((x) => x.refs); p.until = given.until; p.done = true; kept(h, readKey(part), p);
    return { step: 'again', here: upTo(r, here), was: { own: [...new Set([...w.own ?? [], ...given.calendars.map((x) => x.id)])], words: given.until ? given.calendars.filter((x) => x.refs.length).map((x) => `“${x.name}” is here up to ${said(given.until!)}.`) : null, brake: null }, again: 0 };
  }
  p.done = true; kept(h, readKey(part), p); return { step: 'again', here: upTo(r, here), was: { brake: null }, again: 0 };
}
/** `left`: how many are still there, when that's known before they've been read. */
const stopped = (h: Hands, part: Part, p: Read, here?: number, left = here): Went => { p.done = true; kept(h, readKey(part), p); return { state: 'stuck', held: p.held, needs: 'answer', note: isHere(p.held, part, left), ...here === undefined ? {} : { here }, again: null }; };
const said = (day: string) => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(Date.parse(`${day}T12:00:00Z`));

export const CHANGING: Went = { state: 'waiting', step: 'send', note: 'Something keeps changing in the older InFlite. This tries again in an hour.', again: HOUR };
/** What has changed since, until nothing has. */
async function again(h: Hands, actor: Actor, r: MoveRow, part: Part): Promise<Went> {
  const p = recalled<Read>(h, readKey(part)); if (!p) return { step: 'send', again: 0 };
  const waits = await pushed(h, actor, part); if (waits) return waits;
  const w = was(r), { more, news } = await page(h, actor, part, w, p, p.at, false), here = Object.keys(refsOf(h, part)).length, on = { state: 'moving' as const, note: null, here: upTo(r, here) };
  if (p.hurt) { forget(h, part); return { state: 'stuck', here, note: `${some(p.hurt, part)} in the older InFlite couldn’t be read, ${stay(part)}.`, again: null }; }
  if (p.held && !w.keep) return stopped(h, part, p, here);
  if (more) return { ...on, again: 0 }; if (!news) return { ...on, step: 'count', again: 0 };
  if (++p.rounds > ROUNDS) { forget(h, part); return { ...CHANGING, here }; } kept(h, readKey(part), p); return { ...on, again: 0 };
}
/** Its own count, beside what was read. */
async function counted(h: Hands, actor: Actor, r: MoveRow, part: Part): Promise<Went> {
  const p = recalled<Read>(h, readKey(part)); if (!p) return { step: 'send', again: 0 };
  const { api } = await h.open(part, actor), t = await h.d.older!.there(api, part), refs = refsOf(h, part), here = Object.keys(refs).length, same = t.refs.length === here && t.refs.every(([ref]) => ref in refs);
  // (looked at again now: it may have said at first that there was nothing, and what they kept then rings nowhere but here)
  if (same && t.count === here && part === 'gen1-reminders' && !was(r).asked?.quiet && !was(r).run && !unheard(h.env, actor, 'diary') && (was(r).keep || toCome(h, t.bells)) && !await canTell(h.env, h.account)) return NOTIFY;
  if (same && t.count === here) return { step: 'switch', there: t.count, here, left: t.left ?? 0, was: { left: t.left ? [stays(t.left, part)] : null }, again: 0 };
  // (something came or went between the two: looked at again. If it still doesn't add up, it isn't that)
  if (++p.rounds <= ROUNDS && !same) { kept(h, readKey(part), p); return { step: 'again', again: 0 }; }
  forget(h, part); return { state: 'stuck', there: t.count, here, note: `The older InFlite says it has ${count(t.count, part)}, and ${here} could be read, ${stay(part)}.`, again: null };
}
const stays = (n: number, p: Part) => `${n === 1 ? 'One link' : `${n} links`} from your ${THING[p].many} to other things in the older InFlite, like chats and rides`;
/** Core compares every record, and moves them all or none. */
async function switched(h: Hands, actor: Actor, r: MoveRow, part: Part): Promise<Went> {
  const p = recalled<Read>(h, readKey(part)), w = was(r); if (!p) return { step: 'send', again: 0 };
  const refs = refsOf(h, part), { body, touched } = await asking(h.env.CORE, actor, 'source.move', { body: { connector: part, refs: Object.entries(refs), hurt: p.hurt, own: p.own ?? [], keep: !!w.keep, closed: false } }); await h.spread(touched);
  if (body.moved) {
    // (from now on it's read from here, each hour)
    await h.env.DB.prepare("UPDATE connections SET cursor = ?3, state = 'on', fails = 0, note = NULL, last = ?4 WHERE account = ?1 AND id = ?2").bind(h.account, part, p.at, h.d.now()).run();
    // (what moved before this may link to it)
    await afresh(h, r.area, LINKED.filter((x) => x !== part), 'links', ['done', 'hush', 'calendars', 'links']);
    h.ring(`sync:${part}`, h.d.now() + HOUR * 1000); return { state: 'moved', step: 'after', here: body.here, note: null, needs: null, was: { keep: null }, again: 0 };
  }
  if (body.waiting) return { ...unsent(body.waiting), step: 'again' };
  if (p.differed) { forget(h, part); return { state: 'stuck', note: `${some(Math.max(1, body.differ.length), part)} didn’t match on both sides, ${stay(part)}.`, again: null }; }
  // (one that's here and not there went without a word: it's said to have gone, as carefully as any other. Then all of it is read once more)
  p.differed = true; const gone = body.differ.filter((x) => !(x in refs)); p.gone = [...new Set([...p.gone, ...gone])];
  if (gone.length) { const a = await apply(h.env, { connector: part, actor, items: [], gone, careful: w.brake !== false }); await h.spread(a.touched); p.held = a.held ?? 0; if (p.held && !w.keep) return stopped(h, part, p, undefined, Object.keys(refs).length); }
  p.done = true; kept(h, readKey(part), p); return { step: 'read', again: 0 };
}

/* ---- once it's here ---- */
async function after(h: Hands, actor: Actor, r: MoveRow, part: Part): Promise<Went> {
  forget(h, part); const w = was(r);
  // (it leaves its row like any other part. For someone who hasn't been here, the older one goes on doing what it does for them until they have)
  if (part === 'gen1-calendar') { await h.put(r, { was: { rules: true } }); await h.spread((await asking(h.env.CORE, actor, 'rules.move', { body: { back: false, quiet: !w.run } })).touched); }
  return { step: w.closed ? 'done' : LINKED.includes(part) ? 'links' : 'done', again: w.closed ? null : 0 };
}
/** So that what links to something that came after it finds it: all of it is given once more, and only links are added. */
async function links(h: Hands, actor: Actor, r: MoveRow, part: Part): Promise<Went> {
  const others = (await h.env.DB.prepare("SELECT 1 x FROM moves WHERE account = ?1 AND area = ?2 AND (state = 'moving' OR state = 'waiting' AND step <> 'send') LIMIT 1").bind(h.account, r.area).first()); if (others) return { again: MIN };
  const from = recalled<{ at: string | null }>(h, linksKey(part))?.at ?? null, { c, api } = await h.open(part, actor), got = await c.pull!({ since: from, api }), next = got.cursor ?? null;
  const a = await arrived(h, actor, c, api, { ...got, gone: [] }, true); await h.spread(a.touched);
  if (got.more && next !== from) { kept(h, linksKey(part), { at: next }); return { again: 0 }; }
  h.remember(linksKey(part), null); return { step: part === 'gen1-reminders' ? 'hush' : part === 'gen1-calendar' ? 'calendars' : 'done', again: 0 };
}
/** Not until something here can ring instead; and not for someone who hasn't been here yet. */
async function hushed(h: Hands, actor: Actor, r: MoveRow): Promise<Went> {
  if (was(r).run) return { again: null };
  if (!await canTell(h.env, h.account)) {
    // (looked at again once the last of them has rung there: from then on it reminds them of nothing)
    const { api } = await h.open(r.part, actor), last = toCome(h, (await h.d.older!.there(api, r.part)).bells); return { ...ringing(r, !!last), again: last ? Math.ceil((last - h.d.now()) / 1000) + MIN : null };
  }
  return await silence(h, actor) ? { step: 'done', ...ringing(r, false), again: null } : { again: MIN };
}
/** Says that they still ring there, or no longer. (Not over what's being asked of them: it's said once that's answered) */
const ringing = (r: MoveRow, on: boolean): Partial<Went> => { const words = on ? ['The older InFlite still reminds you, until notifications are on here.'] : null; return { was: { words }, ...was(r).needs === 'answer' ? {} : { note: words?.[0] ?? null } }; };

/* ---- calendars someone subscribes to there, read from their own address from now on ---- */
interface Cal { id: string; name: string; url?: string | null }
/** Those there with an address. The address is a key to someone's calendar: it's in this answer and the connection's own lock, and nowhere else. */
async function subscribed(h: Hands, actor: Actor, api: Api): Promise<Cal[]> {
  const given = actor.gen1 ? await gen1Keyed<{ calendars: Cal[] }>(h.env, 'calendars', { id: actor.gen1.id }) : null; if (Array.isArray(given?.calendars)) return given.calendars.filter((c) => c.url);
  // (not taught to say: by name then, for them to connect by hand)
  return (await calendarsThere(api)).filter((c) => c.provider !== 'Imported calendar').map(({ id, name }) => ({ id, name }));
}
/** What's in a calendar that's connected by its address: nothing, if it can't be read now. */
async function held(h: Hands, actor: Actor, id: string) { const { c, api } = await h.open(id, actor), p = await c.pull!({ since: null, api }).catch(() => null); h.signal.throwIfAborted(); return new Set((p?.items ?? []).map(known)); }
/** The connection they made by hand for a calendar, told by what's in it: a name may be anything. */
async function byHand(h: Hands, actor: Actor, cal: Cal, taken: Set<string>, cons: Row[]): Promise<string | null> {
  const like = (recalled<Record<string, string[]>>(h, feedsKey) ?? {})[cal.name] ?? [];
  for (const x of cons) {
    if (taken.has(x.id) || baseOf(x.id) !== 'calendar-link' || !live(x) || x.last === null) continue;
    if (!like.length) { if (x.who?.trim().toLowerCase() === cal.name.trim().toLowerCase()) return x.id; continue; }
    const has = await held(h, actor, x.id); if (like.filter((k) => has.has(k)).length * 2 >= like.length) return x.id;
  }
  return null;
}
async function calendars(h: Hands, actor: Actor, r: MoveRow): Promise<Went> {
  const part = 'gen1-calendar', w = was(r), { api } = await h.open(part, actor), without = new Set(w.without ?? []), link = { ...w.link }, words: string[] = [], late: string[] = [], hand: string[] = []; let waits = false;
  const all = (await subscribed(h, actor, api)).filter((c) => !without.has(c.id)), cons = await rowsOf(h.env, h.account), samples = recalled<Record<string, string[]>>(h, feedsKey) ?? {};
  for (const cal of all) {
    let unread = false, to: string | null = link[cal.id] && going(cons.find((x) => x.id === link[cal.id]) ?? null) ? link[cal.id]! : null;
    if (!to && cal.url) try { to = await h.follow(actor, cal.url, cal.name); } catch (e) { h.signal.throwIfAborted(); if (!(e instanceof Refused)) broke('move:calendar', { name: 'calendar' }); unread = true; }
    // (one whose link has stopped working may have been connected again at a new address)
    if (!to) to = await byHand(h, actor, cal, new Set(Object.values(link)), cons); if (!to) { (unread ? late : hand).push(cal.name); continue; }
    if (link[cal.id] !== to) { link[cal.id] = to; await h.put(r, { was: { link: { [cal.id]: to }, ...going(cons.find((x) => x.id === to) ?? null) ? {} : { made: { [to]: true } } } }); }
    // (the old copies go only once the new ones are here. One with nothing in it, where there was something, isn't the same one)
    const con = await rowOf(h.env, h.account, to); if (con && live(con) && con.last === null && con.fails < 3) { waits = true; continue; } if (!con || con.fails || !live(con)) { late.push(cal.name); continue; }
    if (!con.read && samples[cal.name]?.length && !(await held(h, actor, to)).size) { late.push(cal.name); continue; }
    await h.put(r, { was: { made: { [to]: null } } }); const { body, touched } = await asking(h.env.CORE, actor, 'source.carry', { body: { from: part, chip: cal.name.slice(0, 200), to } }); await h.spread(touched);
    without.add(cal.id); await h.put(r, { was: { without: [...without] } }); h.ring(`sync:${part}`, h.d.now());
    if (body.left) words.push(`${body.left === 1 ? 'One thing' : `${body.left} things`} you’d added to “${cal.name}” couldn’t be matched.`);
  }
  if (waits && !late.length && !hand.length) return { again: 20, ...words.length ? { was: { words: [...w.words ?? [], ...words] } } : {} };
  // (asked for as each was let go of; but nothing's read while links are gone through again, for a part that came just then, and that put it off)
  if (!waits && without.size) h.ring(`sync:${part}`, h.d.now());
  const names = (x: string[]) => x.map((n) => `“${n}”`).join(', ').replace(/, ([^,]*)$/, ' and $1'), spoken = [...w.words ?? [], ...words];
  const note = [late.length && `${names(late)} couldn’t be read directly. ${late.length === 1 ? 'It still arrives' : 'They still arrive'} through the older InFlite.`, hand.length && `Connect ${names(hand)} again by ${hand.length === 1 ? 'its' : 'their'} own address. Until then ${hand.length === 1 ? 'it still arrives' : 'they still arrive'} through the older InFlite.`, ...spoken].filter(Boolean).join(' ') || null, given = { note, was: { words: spoken.length ? spoken : null } };
  if (late.length || hand.length || waits) return { ...given, needs: late.length || hand.length ? 'calendars' : null, again: waits ? 20 : late.length ? 6 * HOUR : DAY };
  h.remember(feedsKey, null); return { ...given, needs: null, step: 'done', again: null };
}
/** Going back: a calendar this connected and hasn't let go of still arrives the older way too, so it would be there twice from now on. One they connected themselves is theirs. */
async function unfollow(h: Hands, r: MoveRow) {
  const w = was(r), still = new Set((w.without ?? []).map((id) => w.link?.[id]));
  for (const [id, to] of Object.entries(w.link ?? {})) if (w.made?.[to] && !still.has(to)) { await h.leave(to, false); await h.put(r, { was: { link: { [id]: null }, made: { [to]: null } } }); }
}

/* ---- what comes from there afterwards ---- */
type Late = Omit<Applied, 'late'> & { late: number };
/** Something it gave, for a part that lives here: a new record is added, a changed one taken if nobody has changed it here, and one that's missing isn't believed until it's missing again. */
export async function arrived(h: Hands, actor: Actor, c: Connector, api: Api, p: Pull, onlyLinks = false): Promise<Late> {
  const r = await part(h, c.id), w = r ? was(r) : {}, now = h.d.now(), silenced: Record<string, null> = {}, missing: Record<string, number | null> = {}, feeds: string[] = [];
  // (rings again there: someone turned it on, so it's to be stopped afresh)
  for (const f of p.items) { if (f.type === 'task' && f.data.alert && w.silenced?.[f.ref]) silenced[f.ref] = null; if (w.missing?.[f.ref] !== undefined) missing[f.ref] = null; }
  for (const g of p.gone ?? []) if (feed(g)) feeds.push(g); else if (w.missing?.[g] === undefined) missing[g] = now;
  // (written down before its place moves on: it's only ever said once)
  if (r && (Object.keys(silenced).length || Object.keys(missing).length)) await h.put(r, { was: { silenced, missing } });
  const to = { connector: c.id, actor, reads: c.reads, alive: () => h.signal.throwIfAborted() }, here = r?.state === 'moved', a = await apply(h.env, { ...to, items: p.items, links: onlyLinks, careful: true, here }), f = feeds.length ? await apply(h.env, { ...to, items: [], gone: feeds }) : null;
  await rang(h, api, p.items, a.late); await arrivedAs(h, c.id, a.late.length, a.held);
  return { added: a.added, changed: a.changed, removed: a.removed + (f?.removed ?? 0), hurt: a.hurt + (f?.hurt ?? 0), held: a.held, late: a.late.length, touched: [...a.touched, ...f?.touched ?? []] };
}
const part = async (h: Hands, id: string) => h.env.DB.prepare('SELECT * FROM moves WHERE account = ?1 AND area = ?3 AND part = ?2').bind(h.account, id, areaOf(id)).first<MoveRow>();
/** What there is to say of a part once there's nothing to ask. */
const spoken = (r: MoveRow) => was(r).words?.join(' ') || null;
async function arrivedAs(h: Hands, id: string, late: number, said: number | null) {
  const r = await part(h, id); if (r?.state !== 'moved') return; const held = said ?? r.held; if (!late && held === r.held) return;
  // (one that's to ring there, where there may have been none: whether to say so is looked at again)
  if (late && id === 'gen1-reminders' && r.step === 'hush' && !await canTell(h.env, h.account)) { h.remember('next:diary:gen1-reminders', null); h.ring('move:diary', h.d.now()); }
  // (all of them back there again: there's nothing left to ask. Unless investments had asked something else first, which is asked again)
  const asked = held !== r.held && !held && !!was(r).ask;
  await h.put(r, { late: r.late + late, ...held === r.held ? {} : { held, needs: held ? 'answer' as const : null, note: held ? isHere(held, id as Any) : spoken(r), ...asked ? { step: 'after' } : {} } }); if (asked) { h.remember(`next:${r.area}:${id}`, null); h.ring(`move:${r.area}`, h.d.now()); } if (held > r.held) h.ring(`move:${areaOf(id)}`, h.d.now() + DAY * 1000);
  h.news();
}
/** A reminder that has just come, and that the older one has rung already, isn't rung again here. One it had nothing to ring on is told now, late as it is. */
async function rang(h: Hands, api: Api, items: Found[], late: [string, string][]) {
  const now = h.d.now(), at = new Map(items.flatMap((f) => f.type === 'task' && f.data.alert && !f.data.done && Date.parse(f.data.alert) <= now ? [[f.ref, f.data.alert] as const] : [])), these = late.filter(([ref]) => at.has(ref)); if (!these.length) return;
  // (not knowing, it's better told twice than never)
  const r = await api.gen1('/api/account/today/notify').catch(() => null), b = r?.ok ? await r.json().catch(() => null) as { today?: { devices?: number } } | null : null; if (!b?.today?.devices) { h.late(Math.min(...these.map(([ref]) => Date.parse(at.get(ref)!)))); return; }
  for (const [ref, item] of these) h.rang(`${item}:due@${iso(Date.parse(at.get(ref)!))}`);
}
/** What it has now, by ref. */
const hasNow = async (h: Hands, c: Connector, api: Api) => new Set(c.tally ? (await c.tally({ api }) as Tally & { refs: string[] }).refs : (await h.d.older!.there(api, c.id)).refs.map(([ref]) => ref));
/** After a late read: what has been missing for an hour, and still is, has gone; and what rings there is made quiet. */
export async function settled(h: Hands, actor: Actor, c: Connector, api: Api): Promise<Late | null> {
  let r = await part(h, c.id); if (!r) return null; const now = h.d.now(), missing = Object.entries(was(r).missing ?? {}); let sum: Late | null = null;
  if (missing.some(([, at]) => now - at >= HOUR * 1000)) {
    const has = await hasNow(h, c, api), back = missing.filter(([ref]) => has.has(ref)), gone = missing.filter(([ref, at]) => !has.has(ref) && now - at >= HOUR * 1000).map(([ref]) => ref);
    // (from an account that's being deleted there, that would be all of it)
    if (gone.length && !(await stillThere(h))) return null;
    if (gone.length) { const a = await apply(h.env, { connector: c.id, actor, items: [], gone, careful: true, here: r.state === 'moved', alive: () => h.signal.throwIfAborted() }); sum = { ...a, late: 0 }; await arrivedAs(h, c.id, 0, a.held); r = (await part(h, c.id))!; }
    await h.put(r, { was: { missing: Object.fromEntries([...back.map(([ref]) => ref), ...gone].map((x) => [x, null])) } });
  }
  if (c.id === 'gen1-reminders' && r.state === 'moved' && !was(r).closed && !was(r).run && await canTell(h.env, h.account)) {
    // (there may be many, and it only takes so many in a minute: the move's own timer goes on with them)
    let all = false; try { all = await silence(h, actor); } catch (e) { if (!(e instanceof TryLater)) throw e; } if (!all) { const now = (await part(h, c.id))!; if (now.step === 'done') await h.put(now, { step: 'hush' }); h.remember('next:diary:gen1-reminders', null); h.ring('move:diary', h.d.now() + MIN * 1000); }
  }
  // (gone back: one that had gone by is turned on again once it comes round, since nothing else would)
  if (c.id === 'gen1-reminders' && r.state === 'back' && Object.keys(was(r).silenced ?? {}).length) try { await wake(h, actor); } catch (e) { if (!(e instanceof TryLater)) throw e; }
  return sum;
}
const stillThere = async (h: Hands) => !!(await asking(h.env.IDENTITY, system(h.account), 'actor.of', { params: { account: h.account } })).body.actor?.gen1;

/* ---- the older one stops ringing ---- */
/** Makes every reminder there that would still ring quiet. Stopped at any point, what it was at is known, and done again. False: ask again. */
export const silence = (h: Hands, actor: Actor) => tolled(h, actor, false);
/** Turns back on those that are still to come. */
const wake = (h: Hands, actor: Actor) => tolled(h, actor, true);
/** The same though they live here, for someone who's leaving: nothing here reminds them any more. */
export const ringThere = (h: Hands, actor: Actor) => tolled(h, actor, true, true);
async function tolled(h: Hands, actor: Actor, on: boolean, leaving = false): Promise<boolean> {
  const id = 'gen1-reminders', { older } = h.d, { c, api } = await h.open(id, actor), { bells = [] } = await older!.there(api, id), by = new Map(bells.map((b) => [b.ref, b])), had = was((await part(h, id))!).silenced ?? {};
  // (one with no `to` was begun and never finished: asked again for the version it was asked for, it's done once)
  const begun = Object.entries(had).filter(([, s]) => on ? s.waking : !s.to && !s.waking).map(([ref, s]) => ({ ref, v: s.v, updated: s.from })), known = new Set(begun.map((b) => b.ref));
  const fresh = (on ? older!.toWake(bells, new Map(Object.entries(had)), new Date(h.d.now())) : older!.toHush(bells)).filter((b) => !known.has(b.ref)); const turn: Pick<Bell, 'ref' | 'v' | 'updated'>[] = [...begun, ...fresh], tries = new Map<string, number>(); let all = true;
  // (a quiet one no longer says when it would have rung. So what's listed is read, after the list: one made or changed since then goes on ringing there until the next reading)
  if (!on && turn.length) for (let since = (await rowOf(h.env, h.account, id))?.cursor ?? null; ;) { const got = await c.pull!({ since, api }), a = await arrived(h, actor, c, api, { ...got, gone: [] }); await h.spread(a.touched); if (!got.more || !got.cursor || got.cursor === since) break; since = got.cursor; }
  while (turn.length) {
    const now = turn.splice(0, AT_A_TIME), r = (await part(h, id))!, again: typeof turn = [];
    if (!leaving && (on ? r.state !== 'returning' && r.state !== 'back' : r.state !== 'moved')) return false;
    // 1. Written down, 2. asked, 3. its new time taken: ours, so that it isn't read as a change of theirs.
    await h.put(r, { was: { silenced: Object.fromEntries(now.map((b) => [b.ref, { v: b.v, from: b.updated, at: null, to: null, waking: on ? true : null }])) } });
    const marks: [string, string, string][] = [], done: Record<string, unknown> = {};
    for (const b of now) {
      const bell = by.get(b.ref), got = on ? await older!.speak(api, { ref: b.ref, v: b.v, updated: b.updated, open: true, on: false, due: bell?.due ?? null }) : await older!.hush(api, b);
      if (got.did === 'done') { marks.push([b.ref, b.updated, got.now!.updated]); done[b.ref] = on ? null : { at: iso(h.d.now()), to: got.now!.updated }; } else if (got.did === 'gone') done[b.ref] = null; else if (got.did === 'past') done[b.ref] = { waking: null, at: iso(h.d.now()), to: b.updated };
      // (someone else was first. What it is now decides whether there's still anything to do)
      else if (on ? got.now!.open && !got.now!.on : got.now!.open && got.now!.on && got.now!.due === bell?.due) again.push(got.now!); else done[b.ref] = !on && known.has(b.ref) && !got.now!.on ? { at: iso(h.d.now()), to: got.now!.updated } : null;
    }
    if (marks.length) await asking(h.env.CORE, actor, 'source.mark', { body: { connector: id, marks } });
    await h.put((await part(h, id))!, { was: { silenced: done } });
    for (const b of again) { const n = (tries.get(b.ref) ?? 0) + 1; tries.set(b.ref, n); if (n > 3) all = false; else turn.push(b); }
  }
  return all;
}

const ON = { state: 'moving', note: null, needs: null } as const;
export const diary: Mover = {
  name: 'diary', parts: (Object.keys(NAMES) as Part[]).map((id) => ({ id, name: NAMES[id] })),
  async go(h, actor, r) {
    const p = r.part as Part; if (r.state !== 'moved' && r.step !== 'send' && (actor.gen1gone || !await steady(h, p))) return { step: 'send', again: 0 };
    if (r.state === 'moved' && actor.gen1gone) return { step: 'done', ...r.step === 'hush' ? ringing(r, false) : {}, again: null };
    switch (r.step) {
      case 'read': return { ...ON, ...await read(h, actor, r, p) }; case 'again': return { ...ON, ...await again(h, actor, r, p) }; case 'count': return { ...ON, ...await counted(h, actor, r, p) }; case 'switch': return { ...ON, ...await switched(h, actor, r, p) };
      case 'after': return after(h, actor, r, p); case 'calendars': return calendars(h, actor, r); case 'links': return links(h, actor, r, p); case 'hush': return hushed(h, actor, r); case 'done': return { again: null };
      default: return send(h, actor, r, p);
    }
  },
  /** Nothing is read from there until it's all given back, and those still to ring are ringing there again before that. */
  async back(h, actor, r) {
    const p = r.part as Part; if (actor.gen1gone) return { state: 'moving', step: 'send', again: 0 }; forget(h, p);
    if (r.step !== 'give') {
      // (its hourly reading first: it may be in the middle of making one quiet)
      await h.halt(p); await unfollow(h, r);
      if (await home(h, actor, p)) { if (p === 'gen1-reminders' && Object.keys(was(r).silenced ?? {}).length && !await wake(h, actor)) return { again: MIN }; return { step: 'give', again: 0 }; }
    } else { const { body, touched } = await asking(h.env.CORE, actor, 'source.back', { body: { connector: p, limit: 200 } }); await h.spread(touched); if (body.left) return { again: 0 }; }
    if (was(r).rules) await h.spread((await asking(h.env.CORE, actor, 'rules.move', { body: { back: true, quiet: true } })).touched);
    h.ring(`sync:${p}`, h.d.now()); return { state: 'back', step: 'send', note: null, needs: null, was: { rules: null, left: null }, again: null };
  },
  async answer(h, actor, r, gone) { const { touched } = await asking(h.env.CORE, { ...actor, via: 'connector' }, 'source.missing', { body: { connector: r.part, do: gone } }); await h.spread(touched); return { note: spoken(r) }; },
  look: (h, actor) => diaryThere(h, actor, diary.parts), bare: (h, actor) => diaryBare(h, actor, diary.parts),
  async before(env, account) {
    const { results } = await env.DB.prepare("SELECT id, state, paused FROM connections WHERE account = ?1 AND id LIKE 'gen1-%'").bind(account).all<Pick<Row, 'id' | 'state' | 'paused'>>();
    return Object.fromEntries(results.flatMap((c) => !isPart(c.id) ? [] : c.state === 'off' || c.state === 'ending' ? [[c.id, { note: 'Disconnected, so nothing will be brought.' }]] : c.paused ? [[c.id, { note: `Paused. Carry on with ${NAMES[c.id]} first.`, needs: 'resume' as const }]] : []));
  },
};
