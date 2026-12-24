// Bringing someone's chats across, a little at a time, and what's new in the older Chat since. Each time: what they did here that's
// still to be done there, who's there, and then the chats that have changed. It can stop anywhere, and the next goes on from there.
import { Refused, type Actor } from '@inflite/contract';
import { iso } from '@inflite/server';
import { DAY, HOUR, MIN, broke, type Env, type Views } from '../env.ts';
import { spread } from '../feed.ts';
import { NOT_COME, heard, personOf, type Home } from '../store.ts';
import { arrive } from './arrive.ts';
import { Odd, connected, sync, tell, type OldPerson, type OldSync } from './old.ts';
import { NONE, empty, factsOf, keep, movedOf, plus, type Apart, type Counts, type Facts, type Moved, type Place } from './place.ts';
import { Differs, bringTalk } from './talk.ts';
import { Again, meet, type Work } from './who.ts';

/** How long one call goes on for, how often it's asked again, and for how long after everyone's moved it's as often as that (`over`, below). */
const TURN = 10_000, EVERY = 10 * MIN; export const KEEPS_ON = 35 * DAY;
export interface Brought { home: Home; state: Moved['state']; next: number | null; heard: string[] }
/** They're here under two accounts that each have things said to the same person, which can't be made into one (arrive.ts). */
class Twice extends Error { constructor() { super('here twice'); this.name = 'Twice'; } }
const keyFor = (c: { kind: string; id: string }) => `${c.kind[0]}:${c.id}`;

/** They're here under their own account: whoever was here by their old name is them. Someone brought before they've ever come themselves is entered
 *  as the older Chat has them, by the name and the key their friends there already have. What others see of them there is what's seen of them here until
 *  everyone's moved, since till then that's the only place to change it. Coming later than that, whatever they'd turned off there is off here (`chose`: that's been done). */
async function enter(db: D1Database, account: string, p: OldSync['me'], f: Facts, now: number, told: Set<string>, chose: boolean): Promise<void> {
  const had = await personOf(db, account), MINE = ['receipts', 'about', 'typing'] as const, other = f.been ? !chose && MINE.some((k) => !p[k] && had?.[k] !== 0) : MINE.some((k) => had?.[k] !== Number(p[k])); if (had?.gen1 === p.id && had.key && !other) return;
  if (had?.gen1 !== p.id) { for (const a of await arrive(db, p.id, account, now) ?? []) told.add(a); if (await db.prepare('SELECT 1 FROM people WHERE gen1 = ?1 AND account <> ?2').bind(p.id, account).first()) throw new Twice(); }
  const keeps = f.been && chose, is = (k: string) => f.been ? `min(people.${k}, excluded.${k})` : `excluded.${k}`;
  // (a name that someone here has already is theirs)
  await db.batch([db.prepare(`INSERT INTO people (account, name, handle, "key", gen1, receipts, about, typing, made, hid) VALUES (?1, ?2, CASE WHEN EXISTS (SELECT 1 FROM people WHERE handle = ?3) THEN NULL ELSE ?3 END, ?4, ?5, ?6, ?7, ?8, ?9, CASE WHEN ?6 THEN NULL ELSE ?9 END)
    ON CONFLICT (account) DO UPDATE SET gen1 = excluded.gen1, "key" = coalesce(people."key", excluded."key")${keeps ? '' : `${MINE.map((k) => `, ${k} = ${is(k)}`).join('')}, hid = CASE WHEN ${is('receipts')} THEN NULL WHEN people.receipts THEN excluded.made ELSE people.hid END`}`).bind(account, p.name ?? p.handle ?? 'Someone', p.handle, p.key, p.id, ...MINE.map((k) => Number(p[k])), now),
  ...(f.been && other ? spread(db, 'me', '', null, { accounts: [account] }) : [])]);
  if (f.been && other) told.add(account);
}

/** What they did here to someone, done there too, oldest first. What isn't answered waits for the next time: here it's held at once. */
async function owed(env: Env, actor: Actor, me: string): Promise<void> {
  const { results } = await env.DB.prepare('SELECT t.who, t.what, t."at", p.gen1 FROM to_gen1 t LEFT JOIN people p ON p.account = t.who WHERE t."by" = ?1 ORDER BY t."at", t.what').bind(me).all<{ who: string; what: 'block' | 'unblock' | 'end'; at: number; gen1: string | null }>();
  for (const x of results) {
    try { if (x.gen1) await tell(env, actor, x.what, x.gen1); } catch (e) { if (e instanceof Refused && e.code === 'cannot') { broke(`move.${x.what}`, e); continue; } throw e; }
    // (done again since, it's still to be done)
    await env.DB.prepare('DELETE FROM to_gen1 WHERE "by" = ?1 AND who = ?2 AND what = ?3 AND "at" = ?4').bind(me, x.who, x.what, x.at).run();
  }
}

/** Everything of theirs on each side, once every chat's been read: who there is, looked at now, and what's said, as each chat was counted. */
async function count(db: D1Database, me: string, s: OldSync, place: Place, f: Facts): Promise<{ there: Counts; here: Counts; apart: Apart; missing: number }> {
  const ids = (all: OldPerson[]) => JSON.stringify(all.map((p) => p.id)), groups = s.chats.filter((c) => c.kind === 'group'), IN = '(SELECT value FROM json_each(?2))', n = (r: D1Result | undefined) => (r!.results[0] as { n: number }).n;
  const PAIR = `EXISTS (SELECT 1 FROM members m JOIN chats c ON c.id = m.chat JOIN members o ON o.chat = c.id AND o.account = p.account WHERE m.account = ?1 AND p.account <> ?1 AND c.kind = 'pair' AND c.ended IS NULL)`;
  const [friends, inward, outward, blocked, mine, people] = await db.batch([
    db.prepare(`SELECT count(*) AS n FROM people p WHERE p.gen1 IN ${IN} AND ${PAIR}`).bind(me, ids(s.friends)),
    db.prepare(`SELECT count(*) AS n FROM people p WHERE p.gen1 IN ${IN} AND (EXISTS (SELECT 1 FROM asks a WHERE a."by" = p.account AND a."to" = ?1) OR ${PAIR})`).bind(me, ids(s.asking)), db.prepare(`SELECT count(*) AS n FROM people p WHERE p.gen1 IN ${IN} AND (EXISTS (SELECT 1 FROM asks a WHERE a."to" = p.account AND a."by" = ?1) OR ${PAIR})`).bind(me, ids(s.asked)),
    db.prepare(`SELECT count(*) AS n FROM people p JOIN blocks b ON b."by" = ?1 AND b.who = p.account WHERE p.gen1 IN ${IN}`).bind(me, ids(s.blocked)), db.prepare(`SELECT count(*) AS n FROM chats c WHERE c.was IN ${IN} AND EXISTS (SELECT 1 FROM members m WHERE m.chat = c.id AND m.account = ?1)`).bind(me, JSON.stringify(groups.map((g) => g.id))),
    db.prepare(`SELECT count(*) AS n FROM json_each(?2) j JOIN chats c ON c.was = j.value->>'g' JOIN people p ON p.gen1 = j.value->>'p' JOIN members m ON m.chat = c.id AND m.account = p.account AND m.left IS NULL WHERE ?1 = ?1`).bind(me, JSON.stringify(groups.flatMap((g) => g.people.map((p) => ({ g: g.id, p: p.id }))))),
  ]);
  const there: Counts = { ...NONE, friends: s.friends.length, asks: s.asking.length + s.asked.length, blocked: s.blocked.length, groups: groups.length, people: groups.reduce((x, g) => x + g.people.length, 0) }, here: Counts = { ...NONE, friends: n(friends), asks: n(inward) + n(outward), blocked: n(blocked), groups: n(mine), people: n(people) }, apart: Apart = {}; let missing = 0;
  for (const c of s.chats) { const t = place.chats[keyFor(c)]; if (!t) { missing++; continue; } missing += t.missing; for (const k of ['messages', 'marks', 'files', 'unread'] as const) { there[k] += t.there[k]; here[k] += t.here[k]; } for (const [k, v] of Object.entries(t.apart)) plus(apart, k as keyof Apart, v); }
  // (since everyone moved, who's a friend and who's in what is for InFlite 2 to say. A group's own people were looked at with it)
  const short = there.friends - here.friends + (there.asks - here.asks) + (there.blocked - here.blocked); if (f.been) plus(apart, 'outside', Math.max(0, short)); else missing += short;
  return { there, here, apart, missing };
}

const SAID = {
  signed: 'The older Chat needs you to sign in again. Sign out of InFlite and back in, and it carries on from here.', slow: 'The older Chat asked for a minute. It carries on by itself.', down: 'The older Chat isn’t answering. Nothing’s lost: it carries on from here by itself.',
  odd: 'The older Chat gave an answer that InFlite can’t read, so it’s stopped. Nothing there has changed. Ask whoever runs InFlite to look at it.', differs: 'A message here and one in the older Chat have the same number and different words. It’s stopped, and both are kept. Ask whoever runs InFlite to look at it.',
  twice: 'You’ve talked here already with someone you also talked with in the older Chat, and the two can’t be made into one. Both are kept. Ask whoever runs InFlite to look at it.',
  short: 'Something from the older Chat hasn’t arrived yet. It tries again by itself.', stuck: 'Something from the older Chat hasn’t arrived, and trying again didn’t help. Ask whoever runs InFlite to look at it.',
};
/** How long to leave it, the longer it's been no use: no more than ten minutes while the older one's only away, as that passes by itself. */
const pause = (tries: number, most = HOUR) => Math.min(most, MIN * 2 ** Math.min(6, Math.max(0, tries - 1)));

/** Nobody they've a chat with is still to come, and might be writing to them there. */
const allCome = async (db: D1Database, me: string) => !await db.prepare(`SELECT 1 AS x FROM members m JOIN chats c ON c.id = m.chat AND c.ended IS NULL JOIN members o ON o.chat = c.id AND o.left IS NULL AND o.account <> ?1 JOIN people p ON p.account = o.account WHERE m.account = ?1 AND m.left IS NULL AND ${NOT_COME} LIMIT 1`).bind(me).first();

/** One turn of it. `now` is the time, asked as it goes, so that it knows when to stop. */
export async function bring(env: Env, actor: Actor, now: () => number = Date.now, turn = TURN): Promise<Brought> {
  const db = env.DB, me = actor.account, began = now(), f = await factsOf(db), had = await movedOf(db, me), done = (m: Pick<Moved, 'state'>, next: number | null, told: Iterable<string> = []): Brought => ({ home: f.home, state: m.state, next, heard: [...told] });
  // (long after everyone's moved it's over, but only for someone who has all of theirs, and whom nobody could still be writing to there: whoever comes late has theirs brought like anyone)
  const late = f.home === 'here' && f.since !== null && began > f.since + KEEPS_ON, over = late && had?.state === 'checked' && (!actor.gen1 || !!had.place.run && await allCome(db, me)); if (!connected(env) || over) return done({ state: had?.state ?? 'new' }, null);
  // (asked again after it stopped, it looks at everything afresh. What it was sure of before stays sure while it only looks for what's new, but not
  // if there was nobody to ask about: their account there may be known only since)
  const m: Moved & { apart: Apart } = had ? { ...had } : { account: me, state: 'copying', place: empty(), there: null, here: null, tries: 0, at: began, trouble: null, apart: {} }, told = new Set<string>(); if (m.state !== 'checked' || actor.gen1 && !m.place.run) { if (m.state === 'failed') { m.place.open = false; m.place.full = 0; m.tries = 0; } m.state = 'copying'; }
  const stop = async (why: keyof typeof SAID, wait: number | null, state = m.state): Promise<Brought> => { m.state = state; m.trouble = SAID[why]; if (state !== 'checked') m.at = now(); await keep(db, m); return done(m, wait === null ? null : now() + wait, f.home === 'here' ? told : []); };
  // Someone with nothing there: there's nothing to bring, and that's all of it.
  if (!actor.gen1) {
    // (their account there has gone: what had come is all there'll ever be, and nobody waits for more)
    if (actor.gen1gone && had) { Object.assign(m, { state: 'checked', at: began, tries: 0, trouble: null }); await keep(db, m); return done(m, began + DAY); }
    if (!actor.gen1gone && (await personOf(db, me))?.gen1) { m.tries++; return stop('signed', pause(m.tries)); }
    Object.assign(m, { state: 'checked', there: NONE, here: NONE, apart: {}, at: began, tries: 0, trouble: null }); await keep(db, m); return done(m, began + DAY);
  }
  const p = m.place; if (!p.open) { p.run++; p.open = true; if (began - p.full >= DAY) p.whole = p.run; }
  try {
    await owed(env, actor, me);
    const s = await sync(env, actor); if (s.me.id !== actor.gen1.id) throw new Odd('someone else was signed in'); await enter(db, me, s.me, f, now(), told, p.chose); p.chose = true;
    const w: Work = { env, actor, me, gen1: s.me.id, facts: f, place: p, now, late: () => now() - began >= turn, heard: told };
    await meet(w, s); const kept = new Set(s.chats.map(keyFor)); for (const k of Object.keys(p.chats)) if (!kept.has(k)) delete p.chats[k]; await keep(db, m);
    // A chat's read when it's new, or it's changed since, or something's on its way in it, or everything's to be read. Those never read come first.
    const due = s.chats.filter((c) => { const t = p.chats[keyFor(c)]; return !t || t.run < p.whole || t.run < p.run && (t.mark !== c.mark || !!t.apart.air || t.missing > 0); }).sort((a, b) => Number(keyFor(a) in p.chats) - Number(keyFor(b) in p.chats));
    // (one at least each time, however slow it's being, or it would never get there)
    let any = false; for (const c of due) {
      if (any && w.late()) { await keep(db, m); return done(m, now(), f.home === 'here' ? told : []); }
      any = true; let t; try { t = await bringTalk(w, c, keyFor(c)); } catch (e) { if (e instanceof Refused && (e.code === 'cannot' || e.code === 'not_found')) continue; throw e; }
      // (parted between being asked who's there and what they'd said: the next look says so)
      if (!t) { await keep(db, m); return done(m, now(), f.home === 'here' ? told : []); } p.chats[keyFor(c)] = t; await keep(db, m);
    }
    const all = await count(db, me, s, p, f); Object.assign(m, { there: all.there, here: all.here, apart: all.apart }); p.open = false;
    if (all.missing) { m.tries = m.trouble === SAID.down || m.trouble === SAID.signed || m.trouble === SAID.slow ? 1 : m.tries + 1; p.full = 0; return stop(m.tries < 4 ? 'short' : 'stuck', m.tries < 4 ? pause(m.tries) : f.been ? DAY : null, m.tries < 4 ? 'copying' : 'failed'); }
    if (p.whole === p.run) p.full = began;
    Object.assign(m, { state: 'checked', tries: 0, trouble: null, at: now() }); await keep(db, m); return done(m, now() + (late ? HOUR : EVERY), f.home === 'here' ? told : []);
  } catch (e) {
    m.tries++;
    if (e instanceof Refused) { if (e.code === 'source_signed_out') return stop('signed', pause(m.tries)); if (e.code === 'slow_down') return stop('slow', Math.max(MIN, (e.extra.retry ?? 60) * 1000)); return stop('down', pause(m.tries, 10 * MIN)); }
    // What isn't right won't be by itself. Until everyone's moved it waits for someone to look. After that it looks again each day, since people may still be writing there.
    if (e instanceof Odd || e instanceof Differs || e instanceof Twice) { broke('move.bring', e); return stop(e instanceof Odd ? 'odd' : e instanceof Twice ? 'twice' : 'differs', f.been ? DAY : null, 'failed'); }
    if (e instanceof Again) return stop('short', MIN); await keep(db, m).catch(() => {}); throw e;
  }
}

export const bringViews: Views<'chat.bring'> = { 'chat.bring': async (c) => { const r = await bring(c.env, c.actor); heard(c, r.heard); return { home: r.home, state: r.state, next: r.next === null ? null : iso(r.next) }; } };
