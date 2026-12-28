// What may reach someone's devices, and when. Whoever sends a notice says what kind it is; whether it comes now, waits
// until quiet hours or a ride are over, or doesn't come, is decided here and nowhere else.
//
// It's put on the queue (`tell`), and judged as it comes off (`arrive`). One that has to wait is kept, locked, in `missed`;
// their object rings `held` when it's worth looking again, and what has waited comes as one. One that reached nobody is
// kept there too, so that they can see it when they next look; and if it's about their account's safety it's emailed.
import { Refused, type Actor, type AnswerOf, type NoticeKind } from '@inflite/contract';
import { gen1Json, hashText, iso, keep, ms, reveal, type Handlers } from '@inflite/server';
import { nextAt } from './clock.ts';
import { over } from './still.ts';
import { FOR, leaves, notify, stands, type Went } from './push.ts';
import { trouble } from './running.ts';
import { enqueue, tellAll } from './tell.ts';
import { mayMail } from './may-mail.ts';
import { asking, backoff, broke, inside, system, type Deps, type Env, type Job, type Note } from './types.ts';

const MIN = 60e3, DAY = 864e5, NIGHT = '22:00-07:00', PAGE = '/settings/notifications';
/** how often to see whether they're home; how many may wait; how many that aren't waiting are shown, and for how long; how many times a device is tried; how many emails a day */
const RIDE = 10 * MIN, WAIT = 200, SHOWN = 20, WEEK = 7 * DAY, TRIES = 5, LETTERS = 10;

/* ---- when ---- */
/** What someone has chosen, and whether they're out. `riding`: until when at the latest. */
export interface Them { zone: string; quiet: string | null; off: NoticeKind[]; ride: 'all' | 'apps' | 'none' | null; riding: number | null }
export type Judged = 'go' | 'drop' | { why: 'quiet' | 'ride'; until: number };
/** Kinds that wait, and can be turned off. The others are what they asked for at a time they chose, and what's about their account's safety: those come at any hour, and nothing has to be asked first. */
const WAITS = new Set<NoticeKind>(['weather', 'mail', 'chat', 'money', 'fitness', 'space']);
/** When the quiet hours it is now in end, on their own clock; null if it isn't in any. */
function quietUntil(hours: string, zone: string, now: number): number | null {
  const [from, to] = hours.split('-'), starts = from && nextAt(from, zone, now), ends = to && nextAt(to, zone, now); return starts && ends && ends < starts ? ends : null;
}
/** Whether a note goes now. */
export function judge(note: Pick<Note, 'kind' | 'urgent' | 'until'>, them: Them, now: number): Judged {
  if (!WAITS.has(note.kind)) return 'go'; if (them.off.includes(note.kind) || note.until && ms(note.until) <= now) return 'drop'; if (note.urgent) return 'go';
  // (nobody who has never chosen should be woken by rain; anything else comes when it comes, until they say)
  const quiet = quietUntil(them.quiet ?? (note.kind === 'weather' ? NIGHT : ''), them.zone, now); if (quiet) return { why: 'quiet', until: quiet };
  return them.riding !== null && them.riding > now && them.ride !== 'none' && !(them.ride === 'apps' && note.kind === 'chat') ? { why: 'ride', until: them.riding } : 'go';
}
/** What they've chosen, and whether they're out if that could matter. Core not answering holds nothing. */
async function themOf(env: Env, account: string, /** there's one about mail, which they may not have any more */ mail = false): Promise<Them> {
  const { zone, quiet, off: chosen, ride } = (await asking(env.IDENTITY, system(account), 'identity.reach')).body, off: NoticeKind[] = mail && !await mayMail(env, system(account)) ? [...chosen, 'mail'] : chosen, them: Them = { zone, quiet, off, ride, riding: null }; if (ride === 'none') return them;
  try { const { until } = (await asking(env.CORE, system(account), 'day.riding')).body; them.riding = until ? ms(until) : null; } catch (e) { if (!(e instanceof Refused)) broke('riding', e); } return them;
}
const lookAt = (v: { why: 'quiet' | 'ride'; until: number }, now: number) => v.why === 'ride' ? Math.min(v.until, now + RIDE) : v.until;
/** One note, as it comes off the queue. What can't be asked holds back only what could have waited, and only until it can. */
async function ruled(env: Env, d: Deps, account: string, note: Note): Promise<Judged> {
  const now = d.now(); if (!WAITS.has(note.kind)) return 'go';
  try { return judge(note, await themOf(env, account, note.kind === 'mail'), now); } catch (e) { if (!(e instanceof Refused)) broke('reach', e); return note.urgent ? 'go' : { why: 'quiet', until: now + RIDE }; }
}
/** Until when an ordinary notice of this kind would wait, or null if it would go. While they're out it's only a few minutes at a time, as they may be home sooner. (One that's turned off: ask again tomorrow) */
export async function holds(env: Env, d: Deps, account: string, kind: NoticeKind): Promise<number | null> { const v = await ruled(env, d, account, { kind, title: '', url: '/' }); return v === 'go' ? null : v === 'drop' ? d.now() + DAY : lookAt(v, d.now()); }

/* ---- sending ---- */
/** Sends a note to someone's devices, from inside live. */
export async function tell(env: Env, d: Deps, account: string, note: Pick<Note, 'title' | 'body' | 'url' | 'tag'>, how: Pick<Note, 'kind' | 'urgent' | 'until'>): Promise<void> { await enqueue(env, [{ body: { do: 'push', account, note: { ...note, ...how }, at: d.now() } }]); }
type Push = Extract<Job, { do: 'push' }>;
/** In place of one device: it's only the email that's to be tried again. */
const POST = 'email';
/** What's emailed as well when it's about their account's safety, by its tag, and which letter it is. */
const SAFETY: Record<string, 'security' | 'leaving' | 'running'> = { access: 'security', trusted: 'security', leaving: 'leaving', running: 'running' };
/** Or when someone they trust has let somebody in as them (identity/src/recover.ts), which has a tag of its own each time. */
const LET_IN = (tag = '') => tag.startsWith('held-rec_');
const safetyOf = (tag = '') => LET_IN(tag) ? 'security' : Object.hasOwn(SAFETY, tag) ? SAFETY[tag] : undefined;
/** Someone who has a device here, or had one that stopped by itself. Anyone else has chosen not to be told, and nothing is kept to show them. */
const wants = async (env: Env, account: string, now: number, weather: boolean) => !!await env.DB.prepare(`SELECT 1 x FROM devices WHERE account = ?1${FOR(weather)} UNION ALL SELECT 1 FROM lost WHERE account = ?1 AND at > ?2${FOR(weather)} LIMIT 1`).bind(account, now - 30 * DAY).first();
/** A note from the queue: it goes now, it waits, or it doesn't go. (`tries` is there once it has been judged, and it isn't again) */
export async function arrive(env: Env, d: Deps, j: Push): Promise<void> {
  // (a reminder from yesterday is no use to anyone, nor is rain that has started)
  const { account, note, at } = j, now = d.now(), tries = (j.tries ?? 0) + 1; if (now - at > DAY || note.until && ms(note.until) <= now) return;
  if (j.only === POST) return post(env, d, j);
  if (j.tries === undefined) { const v = await ruled(env, d, account, note); if (v === 'drop') return; if (v !== 'go') { if (await wants(env, account, now, note.kind === 'weather')) await hold(env, d, account, note, at, v); return; } }
  const went = await notify(env, d, account, note, at, { one: j.only, held: j.held, last: tries >= TRIES, again: (asked = 0) => Math.max(asked, backoff(tries, d.random(), 30)) }), later = went.filter((w) => w.went === 'later');
  if (later.length && tries < TRIES) await enqueue(env, later.map((w) => ({ body: { ...j, tries, only: w.hash, held: w.held }, delaySeconds: w.seconds })));
  else for (const w of later) await stands(env, account, w, now);
  const reached = went.some((w) => w.went === 'sent'), safety = safetyOf(note.tag);
  if (reached && j.only) await found(env, j);
  // (nobody goes without knowing it, whatever their devices say)
  if (reached || later.length && tries < TRIES || j.only && await others(env, j)) { if (!j.only && (safety === 'leaving' || safety === 'security' && (LET_IN(note.tag) || !await longHad(env, account, went, now)))) await post(env, d, { ...j, tries: 0 }); return; }
  await nobody(env, d, j); if (safety) await post(env, d, { ...j, tries: 0 });
}
/** Whether it reached a device that's been told of here for a week. Whoever has got in may have put one of their own here a minute ago, and taken the others off. */
const longHad = async (env: Env, account: string, went: { hash: string; went: string }[], now: number) => !!await env.DB.prepare('SELECT 1 x FROM devices WHERE account = ?1 AND since < ?2 AND hash IN (SELECT value FROM json_each(?3)) LIMIT 1').bind(account, now - WEEK, JSON.stringify(went.filter((w) => w.went === 'sent').map((w) => w.hash))).first();
/** Whether another device has had it, or may yet: one that has let it down since is `failing`. (`made` is when its app last said so, which may be since) */
const others = async (env: Env, j: Push) => !!await env.DB.prepare(`SELECT 1 x FROM devices WHERE account = ?1 AND (sent >= ?2 OR made <= ?2 AND failing IS NULL)${FOR(j.note.kind === 'weather')} LIMIT 1`).bind(j.account, j.at).first();
/** Where InFlite was when the front door last looked, which it does every ten minutes (services/web/src/older.ts): nothing here can see that for itself. '' when it hasn't said lately, and mail takes no address but one of InFlite's own. */
const homeOfMail = async (env: Env, now: number) => await env.DB.prepare("SELECT say FROM older_seen WHERE part = 'home' AND at > ?1").bind(now - 60 * MIN).first<string>('say').catch(() => null) ?? '';
/** Emails a note about their account's safety: only to an address that's proved to be theirs, once, and never more than a few a day, unless it's that their account is going. */
async function post(env: Env, d: Deps, j: Push): Promise<void> {
  const { account, note } = j, now = d.now(), tries = (j.tries ?? 0) + 1, kind = safetyOf(note.tag); if (!env.MAIL || !kind) return; const key = `post:${await hashText(`${j.at} ${note.tag} ${note.title}`)}`, db = env.DB;
  try {
    const { email } = (await asking(env.IDENTITY, system(account), 'identity.reach')).body; if (!email) return;
    // (kept where a write's own key is, which goes after a day. One that was begun and never said to have gone is sent again)
    if (!await db.prepare("INSERT INTO once (account, key, route, hash, at) SELECT ?1, ?2, 'mail.notice', '', ?3 WHERE ?6 OR (SELECT count(*) FROM once WHERE account = ?1 AND route = 'mail.notice' AND at > ?4 AND key <> ?2) < ?5 ON CONFLICT (account, key) DO UPDATE SET at = ?3 WHERE reply IS NULL AND at < ?3 - 60000 RETURNING key").bind(account, key, now, now - DAY, LETTERS, kind === 'leaving' ? 1 : 0).first()) return;
    const { title, body = '', url } = note; await asking(env.MAIL, system(account), 'mail.notice', { origin: await homeOfMail(env, now), body: { to: email, kind, values: kind === 'security' ? { title, body, url } : { title, body } } });
    await db.prepare("UPDATE once SET reply = '{}' WHERE account = ?1 AND key = ?2").bind(account, key).run();
  } catch (e) {
    await db.prepare('DELETE FROM once WHERE account = ?1 AND key = ?2').bind(account, key).run(); if (!(e instanceof Refused)) broke('post', e);
    // (one their address can't take is no fault of InFlite's)
    if (e instanceof Refused && ['cannot', 'not_found'].includes(e.code)) return;
    if (tries < TRIES) await enqueue(env, [{ body: { ...j, tries, only: POST }, delaySeconds: Math.max(e instanceof Refused ? e.extra.retry ?? 0 : 0, backoff(tries, d.random(), 5 * 60)) }]);
    // (the same trouble the front door notes for its own; and not for the owner's, which say what's wrong, or one would go on making another)
    else if (kind !== 'running') await trouble(env, d, 'An email about someone’s account couldn’t be sent.', 'mail', 'mail.letter').catch((x) => broke('trouble', x));
  }
}

/* ---- what didn't come when it was meant to ---- */
interface Kept { id: number; at: number; held: 'quiet' | 'ride' | null; note: Note }
/** A note as `missed` keeps it: locked, since it's someone's words. */
export const keepNote = (env: Env, account: string, n: Note) => keep(env.KEEP_KEY, 'note', account, JSON.stringify(n));
export const openNote = async (env: Env, account: string, kept: string) => JSON.parse(await reveal(env.KEEP_KEY, 'note', account, kept)) as Note;
async function kept(env: Env, account: string, where: string, ...values: number[]): Promise<Kept[]> {
  const { results } = await env.DB.prepare(`SELECT id, at, held, note FROM missed WHERE account = ?1 AND ${where}`).bind(account, ...values).all<Omit<Kept, 'note'> & { note: string }>();
  // (one that can't be opened is no use to them: it's passed over, and goes when its time is up)
  return (await Promise.all(results.map(async (r) => { try { return [{ ...r, note: await openNote(env, account, r.note) }]; } catch (e) { broke('missed', e); return []; } }))).flat();
}
const waiting = (env: Env, account: string) => kept(env, account, 'waits = 1 ORDER BY at, id');
const without = (env: Env, account: string, ids: number[]) => env.DB.prepare('DELETE FROM missed WHERE account = ?1 AND id IN (SELECT value FROM json_each(?2))').bind(account, JSON.stringify(ids));
/** All but the last few of those that aren't waiting, and any that are a week old. */
const older = (env: Env, account: string, now: number) => env.DB.prepare('DELETE FROM missed WHERE account = ?1 AND waits = 0 AND (at < ?2 OR id NOT IN (SELECT id FROM missed WHERE account = ?1 AND waits = 0 ORDER BY at DESC, id DESC LIMIT ?3))').bind(account, now - WEEK, SHOWN);
const same = (a: Note, b: Note) => a.title === b.title && a.tag === b.tag && a.body === b.body && a.url === b.url;
/** The one kept of a note that has been tried already. */
const had = async (env: Env, j: Push) => (await kept(env, j.account, 'waits = 0 AND at = ?2', j.at)).filter((k) => same(k.note, j.note));
/** It has reached one of their devices after all. */
async function found(env: Env, j: Push) { const ids = (await had(env, j)).filter((k) => k.held === null).map((k) => k.id); if (ids.length) await without(env, j.account, ids).run(); }
/** It reached no device, and won't: it's kept to show them, once. (What waited and came as one is kept already, each by itself) */
async function nobody(env: Env, d: Deps, j: Push) {
  const now = d.now(), { account, note, at } = j; if (note.tag === 'held' || !await wants(env, account, now, note.kind === 'weather')) return; const before = await had(env, j);
  await env.DB.batch([before.length ? env.DB.prepare('UPDATE missed SET held = NULL WHERE account = ?1 AND id = ?2').bind(account, before[0]!.id) : env.DB.prepare('INSERT INTO missed (account, at, note, waits) VALUES (?1, ?2, ?3, 0)').bind(account, at, await keepNote(env, account, note)), older(env, account, now)]);
}
/** Keeps one until it may come. A newer one with the same tag takes its place, as it would on the device; and so does the same one, if this was stopped halfway and is done again. */
async function hold(env: Env, d: Deps, account: string, note: Note, at: number, v: Exclude<Judged, string>) {
  const gone = (await waiting(env, account)).filter((k) => note.tag && k.note.tag === note.tag || k.at === at && same(k.note, note)).map((k) => k.id);
  await env.DB.batch([without(env, account, gone), env.DB.prepare('INSERT INTO missed (account, at, note, held, waits) VALUES (?1, ?2, ?3, ?4, 1)').bind(account, at, await keepNote(env, account, note), v.why),
    env.DB.prepare('DELETE FROM missed WHERE account = ?1 AND waits = 1 AND id NOT IN (SELECT id FROM missed WHERE account = ?1 AND waits = 1 ORDER BY at DESC, id DESC LIMIT ?2)').bind(account, WAIT)]);
  await inside(env, account, 'held', lookAt(v, d.now()));
}
/** Lets go of notices still waiting that aren't so any more. */
export async function drop(env: Env, account: string, tags: string[]): Promise<void> { if (!tags.length) return; const ids = (await waiting(env, account)).filter((k) => k.note.tag && tags.includes(k.note.tag)).map((k) => k.id); if (ids.length) await without(env, account, ids).run(); }
/** One that's still waiting says this instead: the evening's, once they'd rather it had no amounts. It keeps its place and its time. */
export async function reword(env: Env, account: string, tag: string, title: string, body: string): Promise<void> {
  for (const k of await waiting(env, account)) if (k.note.tag === tag && (k.note.title !== title || k.note.body !== body)) await env.DB.prepare('UPDATE missed SET note = ?3 WHERE account = ?1 AND id = ?2 AND waits = 1').bind(account, k.id, await keepNote(env, account, { ...k.note, title, body })).run();
}
/** "3 messages, 1 email, 1 about money" */
const COUNTS: [NoticeKind, one: string, many: string][] = [['chat', 'message', 'messages'], ['mail', 'email', 'emails'], ['money', 'about money', 'about money'], ['weather', 'about the weather', 'about the weather'], ['fitness', 'about training', 'about training'], ['space', 'about things you share', 'about things you share']];
/** Several that waited, as one. When it's all the weather, it's a notice of that. */
function asOne(all: Kept[], weather = false): Note {
  const say = COUNTS.flatMap(([kind, one, many]) => { const n = all.filter((k) => k.note.kind === kind).length; return n ? [`${n} ${n === 1 ? one : many}`] : []; });
  return { title: `${all.length} notifications while ${all.every((k) => k.held === 'ride') ? 'you were out' : 'it was quiet'}`, body: say.join(', '), url: weather ? '/weather' : PAGE, tag: 'held', kind: weather ? 'weather' : 'account' };
}
/** The timer `held`: judges what's waiting again, and says when to look next. */
export async function release(env: Env, d: Deps, account: string): Promise<number | null> {
  const now = d.now(), all = await waiting(env, account); if (!all.length) return null;
  if (!await wants(env, account, now, true)) { await without(env, account, all.map((k) => k.id)).run(); return null; }
  // (two with one tag that came at once: the newer. And one that has waited for more than a day is only shown to them)
  const twice = new Set(all.filter((k, i) => k.note.tag && all.slice(i + 1).some((o) => o.note.tag === k.note.tag)).map((k) => k.id)), old = all.filter((k) => !twice.has(k.id) && now - k.at > DAY), left = all.filter((k) => !twice.has(k.id) && now - k.at <= DAY);
  const them = left.length ? await themOf(env, account, left.some((k) => k.note.kind === 'mail')).catch((e) => { if (e instanceof Refused) return undefined; throw e; }) : null; if (them === undefined) return now + RIDE;
  const gone = [...twice], may: Kept[] = []; let next = Infinity;
  for (const k of left) { const v = judge(k.note, them!, now); if (v === 'go') may.push(k); else if (v === 'drop') gone.push(k.id); else next = Math.min(next, lookAt(v, now)); }
  // (read since, or somewhere they aren't any more)
  const past = await over(env, account, may), go = may.filter((k) => !past.includes(k)); gone.push(...past.map((k) => k.id));
  // (the queue has it before they're marked: stopped between the two it comes again and takes the first one's place, and is never lost)
  // (Weather by itself says what waited of the weather, and InFlite the rest)
  const apart = go.some((k) => k.note.kind === 'weather') && !!await env.DB.prepare('SELECT 1 x FROM devices WHERE account = ?1 AND only IS NOT NULL LIMIT 1').bind(account).first(), sets = apart ? [go.filter((k) => k.note.kind === 'weather'), go.filter((k) => k.note.kind !== 'weather')].filter((s) => s.length) : go.length ? [go] : [];
  if (sets.length) await enqueue(env, sets.map((s) => ({ body: s.length === 1 ? { do: 'push', account, note: s[0]!.note, at: s[0]!.at, tries: 0 } : { do: 'push', account, note: asOne(s, apart && s[0]!.note.kind === 'weather'), at: now, tries: 0 } })));
  await env.DB.batch([without(env, account, gone), env.DB.prepare('UPDATE missed SET waits = 0 WHERE account = ?1 AND id IN (SELECT value FROM json_each(?2))').bind(account, JSON.stringify([...old, ...go].map((k) => k.id))), older(env, account, now)]);
  return next === Infinity ? null : next;
}

/* ---- what they'd chosen before ---- */
const hour = (h: unknown) => Number.isInteger(h) && (h as number) >= 0 && (h as number) < 24 ? `${String(h).padStart(2, '0')}:00` : null;
/** Quiet hours and rides as they'd chosen them in the first generation, where they haven't here. True once that's done for good; if something didn't answer it's asked again when they're next here. What's chosen there still rules what it sends, so nothing there is touched. */
export async function bringChoices(env: Env, _d: Deps, actor: Actor): Promise<boolean> {
  if (!actor.gen1) return false; try { await choices(env, actor); return true; } catch (e) { if (e instanceof Refused) return false; throw e; }
}
async function choices(env: Env, actor: Actor) {
  const me = (await asking(env.IDENTITY, system(actor.account), 'me.get')).body, set: { quiet?: string; ride?: 'all' | 'apps' | 'none' } = {};
  if (me.quiet === null) { const { quiet: q } = await gen1Json<{ quiet?: { on?: unknown; from?: unknown; to?: unknown } }>(env, actor, 'account', '/api/account/today/notify'), from = hour(q?.from), to = hour(q?.to); if (q?.on === true && from && to && from !== to) set.quiet = `${from}-${to}`; }
  if (me.ride === null) { const { rules } = await gen1Json<{ rules?: { rule?: string; level?: string }[] }>(env, actor, 'account', '/api/account/today/rules'), level = rules?.find((r) => r.rule === 'holdRide')?.level; set.ride = level === 'suggest' ? 'apps' : level === 'quiet' ? 'none' : 'all'; }
  if (Object.keys(set).length) { const { touched } = await asking(env.IDENTITY, { ...actor, via: 'system' }, 'me.change', { body: set }); await tellAll(env, touched).catch((e) => broke('choices', e)); }
}

/* ---- the page ---- */
type Listed = AnswerOf<'push.list'>;
export const noticeViews = (d: Deps): Pick<Handlers<'live', Env>, 'push.list' | 'push.test' | 'push.seen'> => ({
  'push.list': async (c) => {
    const db = c.env.DB, now = d.now(), [on, off] = await db.batch<Record<string, never>>([db.prepare('SELECT hash, name, access, made, sent, failing, only, also FROM devices WHERE account = ?1 ORDER BY made, hash').bind(c.mine), db.prepare('SELECT hash, name, at, only FROM lost WHERE account = ?1 AND at > ?2 ORDER BY at, hash').bind(c.mine, now - 30 * DAY)]) as unknown as [{ results: { hash: string; name: string; access: string | null; made: number; sent: number | null; failing: number | null; only: 'weather' | null; also: number | null }[] }, { results: { hash: string; name: string; at: number; only: 'weather' | null }[] }];
    const devices: Listed['devices'] = on.results.map((r) => ({ id: r.hash, name: r.name, here: !!r.access && r.access === c.actor.access, made: iso(r.made), ...r.sent === null ? {} : { sent: iso(r.sent) }, state: r.failing === null ? 'ok' as const : 'failing' as const, ...r.only ? { only: r.only } : r.also ? { weather: 'also' as const } : leaves(r, on.results) ? { weather: 'left' as const } : {} }));
    // (`made` of one that's lost is when it stopped)
    const missed = (await kept(c.env, c.mine, 'waits = 0 AND at > ?2 ORDER BY at DESC, id DESC LIMIT ?3', now - WEEK, SHOWN)).map(({ id, at, held, note: { title, body, url } }) => ({ id: String(id), at: iso(at), title, ...body ? { body } : {}, url, why: held ?? 'lost' as const }));
    return { devices: [...devices, ...off.results.map((r) => ({ id: r.hash, name: r.name, here: false, made: iso(r.at), state: 'lost' as const, ...r.only && { only: r.only } }))], missed };
  },
  // (sent straight away, not by the queue: they're looking)
  'push.test': async (c) => ({ devices: (await notify(c.env, d, c.mine, { title: 'It works', body: 'Notifications from InFlite reach this device.', url: PAGE, tag: 'test', kind: 'account' }, d.now(), { all: true })).map(({ hash, name, went }: Went) => ({ id: hash, name, went })) }),
  'push.seen': async (c) => { await c.env.DB.prepare('DELETE FROM missed WHERE account = ?1 AND waits = 0 AND id IN (SELECT CAST(value AS INTEGER) FROM json_each(?2))').bind(c.mine, JSON.stringify(c.body.ids)).run(); return { ok: true as const }; },
});
