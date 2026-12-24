// Their photo, both ways, for as long as the first generation's Chat shows it: whichever was set last is in both. `photos.gen1`
// is when the one there was set, as it last said, and `owed` says that the one here hasn't got there yet. Until this area is
// moved, and after going back, the two have nothing to do with each other.
import { Refused, type AnswerOf } from '@inflite/contract';
import { gen1Fetch, gen1Json, together, type Context } from '@inflite/server';
import type { Env } from '../env.ts';
import { keep, photoFrom } from '../photos.ts';
import { letGo } from '../stored.ts';
import { AWAY, Off, TRIES, WAITS, alone, askable, begun, bytesOf, crossed, crossingOf, hashed, later, refused, type Crossing } from './ledger.ts';
import type { Mover } from './run.ts';

type C = Context<'carry.run', Env>; type Answer = AnswerOf<'carry.run'>;
const AREA = 'photo', MOST = 5e6, FIRST = 300, DAY = 86400;
/** Why the last try came to nothing, where that wasn't the photo: they couldn't be asked who's there at all, or it couldn't take one just then. */
const NOBODY = 'nobody', FULL = 'away';
interface Ours { key: string | null; v: string; sha: string | null; at: number; gen1: number | null; owed: number }
const oursOf = (c: C) => c.env.DB.prepare('SELECT * FROM photos WHERE account = ?1').bind(c.actor.account).first<Ours>();
const answer = (x: Crossing | null, there: number | null, ours: Ours | null, next: number | null = null, left: string[] = []): Answer => ({ state: x?.state ?? 'back', parts: [{ id: 'photo', name: 'Your photo', there: there === null ? 0 : 1, here: ours?.key ? 1 : 0 }], stuck: 0, left, next });
/** The one there that couldn't be brought: when it was set, how often it's been tried, when it's to be tried again (null: never, until there's another), and what they're told. It's in the crossing's `counted`, as one photo isn't counted. */
interface Lost { at: number; tries: number; next: number | null; say: string }
const lostOf = (x: Crossing) => x.counted ? JSON.parse(x.counted) as Lost : null;
/** Who they are there. Nothing's believed of a photo, least of all that there isn't one, unless it's this very account that says so. */
async function them(c: C): Promise<{ at: number | null; closing: boolean }> {
  const m = await gen1Json<{ signedIn?: boolean; id?: string; photoAt?: number | null; deleting?: boolean }>(c.env, c.actor, 'account', '/api/account/me'); if (!m.signedIn || m.id !== c.actor.gen1!.id) throw new Refused('source_signed_out');
  return { at: typeof m.photoAt === 'number' ? m.photoAt : null, closing: !!m.deleting };
}
export const holdsPhoto = async (c: C): Promise<boolean> => (await them(c)).at !== null;
/** The one there, read twice, as it's all that says a byte wasn't spoilt on the way. Null: it's gone since. */
async function read(c: C): Promise<Uint8Array | null> {
  const all: Uint8Array[][] = [], shas: string[] = [];
  for (let i = 0; i < 2; i++) { const some: Uint8Array[] = []; try { shas.push((await hashed((await bytesOf(c.env, c.actor, 'me/photo')).body as ReadableStream<Uint8Array> | null, MOST, async (b) => { some.push(b); })).sha); } catch (e) { if (e instanceof Off && !e.then && e.message !== 'didn’t arrive whole') return null; throw e; } all.push(some); }
  if (shas[0] !== shas[1]) throw new Off('came across differently each time it was read'); return new Uint8Array(await new Blob(all[0] as Uint8Array<ArrayBuffer>[]).arrayBuffer());
}
/** The same picture's in both: only when it was set there has to be noted. */
const noted = (c: C, ours: Ours, at: number | null) => c.env.DB.prepare('UPDATE photos SET gen1 = ?3, owed = CASE WHEN v = ?2 THEN 0 ELSE owed END WHERE account = ?1').bind(c.actor.account, ours.v, at).run();

/** Brings the one there, unless it's already the one here. One that doesn't come whole is tried again as a file is: five times over a day, and then once a day. What can't be anyone's photo here isn't asked for again until it's another. */
async function bring(c: C, x: Crossing, at: number, ours: Ours | null, only: boolean): Promise<void> {
  const db = c.env.DB, me = c.actor.account, note = async (o: Lost | null) => { x.counted = o && JSON.stringify(o); await crossed(db, me, AREA, { counted: x.counted }).run(); };
  const lost = async (why: string | null) => {
    const was = lostOf(x), tries = (was?.at === at ? was.tries : 0) + 1, next = why === null ? +c.now + (tries < TRIES ? WAITS[tries]! : DAY * 1000) : null;
    await note({ at, tries, next, say: why === null && tries < TRIES ? 'Your photo there didn’t arrive whole. It’s tried again by itself.' : `Your photo there couldn’t be brought: ${why ?? 'it has never arrived whole, and is tried again once a day'}. Choose one here, or another there, and that’s the one in both.` });
  };
  // (it has just said who they are, so it's well, and may only have stumbled: a few goes at it, and then it's this one that can't be had, and nothing else waits for it)
  let b: Uint8Array | null, sha: string; try { b = await read(c); } catch (e) { if (!(e instanceof Off) || lostOf(x)?.at !== at && (x.state !== 'on' || e.then) && x.tries < TRIES - 1) throw e; return lost(null); }
  // (it has been taken away or changed since it was looked at. If it hasn't, it's one that can't be found there)
  if (!b) return (await them(c)).at === at ? lost(null) : undefined;
  // (one that's cut short, or isn't a picture at all, may only have come so: the older one takes nothing but pictures. One that's too big always will be)
  try { sha = (await photoFrom(b)).sha; } catch (e) { if (!(e instanceof Refused)) throw e; const why = e.message.split('. ')[0]!; return lost(e.code === 'too_big' ? `${why.charAt(0).toLowerCase()}${why.slice(1).replace(/\.$/, '')}` : null); }
  if (x.counted) await note(null);
  if (ours?.key && ours.sha === sha) { await noted(c, ours, at); return; } if (only) return;
  // (they may have chosen one here meanwhile, which stands. Or gone altogether, and then nothing of theirs is made again)
  if (!await crossingOf(db, me, AREA)) throw new Refused('not_found'); const k = await keep(c, b, { gen1: at, over: ours?.v ?? null }); if (!k) return;
  const gone = async () => { const [r] = await together(db, [db.prepare('DELETE FROM photos WHERE account = ?1 AND v = ?2 RETURNING key').bind(me, k.v)]) as [D1Result<{ key: string | null }>]; await letGo(c.env, r.results.flatMap((p) => p.key ?? []), +c.now); };
  if (!await crossingOf(db, me, AREA)) { await gone(); throw new Refused('not_found'); }
  // (and what R2 has is what was sent to it: if not, it's as if it had never come)
  const now = await oursOf(c); if (now?.v !== k.v || !now.key) return; const held = await c.env.FILES.get(now.key).catch(() => null), is = held && await hashed((held as R2ObjectBody).body, MOST).catch(() => null); if (is?.sha !== sha) { await gone(); throw new Refused('busy'); }
}
/** Unlike all else there, who someone is is only changed for the account's own page. */
const PAGE = { origin: 'https://account.inflite.ai' };
/** Puts the one here there, or takes it away there. False: it wouldn't. Null: it couldn't just then. */
async function send(c: C, ours: Ours): Promise<boolean | null> {
  const held = ours.key ? await c.env.FILES.get(ours.key).catch(() => null) : null, now = held && await new Response((held as R2ObjectBody).body).arrayBuffer().catch(() => null); if (ours.key && !now) return (await oursOf(c))?.v !== ours.v;
  try {
    const r = await gen1Fetch(c.env, c.actor, 'account', '/api/account/me/photo', now ? { method: 'PUT', body: now, headers: { ...PAGE, 'content-type': 'image/jpeg' } } : { method: 'DELETE', headers: PAGE }, 60e3), m = r.ok ? await r.json().catch(() => null) as { photoAt?: number | null } | null : null;
    if (r.status >= 500) return null; if (!m || (now ? typeof m.photoAt !== 'number' : m.photoAt !== null)) return false; await noted(c, ours, m.photoAt!); return true;
  } catch (e) { if (e instanceof Refused) return null; throw e; }
}

async function across(c: C, own: boolean): Promise<Answer> {
  const db = c.env.DB, me = c.actor.account, now = +c.now, x = own ? (await crossingOf(db, me, AREA))! : (await begun(db, me, AREA, now)).x; let tried = false, there = false;
  const LATE = 'Your photo as it was. What you changed here hasn’t got there yet, and is tried again by itself.', lost = (at: number | null) => { const l = lostOf(x); return l && l.at === at ? l : null; }, left = (at: number | null, late = false) => [...lost(at) ? [lost(at)!.say] : [], ...late ? [LATE] : []], due = (at: number | null) => { const next = lost(at)?.next; return next ? Math.max(1, Math.ceil((next - now) / 1000)) : null; };
  try {
    for (let turn = 0; ; turn++) {
      const m = await them(c); there = true;
      // (it's back, or they've signed in: how long that took says nothing of the photo, and there's nothing more to wait for)
      if (x.error === NOBODY) Object.assign(x, { tries: 0, error: null }); const ours = await oursOf(c), on = x.state === 'on', was = lost(m.at), bad = !!was && (was.next === null || was.next > now);
      // (an account that's going takes nothing with it from here, and nothing's sent after it)
      if (m.closing) { if (!on) throw new Refused('cannot', 'The older InFlite account is being closed, so your photo there stays there.'); return answer(x, m.at, ours, null, left(m.at)); }
      if (!on) {
        // (never moved, or gone back from: the later of the two. One they've only taken away here isn't taken away there)
        const theirs = m.at !== null && !bad && (!ours?.key || m.at > ours.at); if (theirs && (!ours?.key || ours.gen1 !== m.at)) await bring(c, x, m.at!, ours, false);
        const is = await oursOf(c), owed = !!is?.key && (m.at === null || is.at > m.at); if (theirs && (!is?.key || is.gen1 !== m.at) && !lost(m.at)) { if (turn >= 4) throw new Refused('changed_elsewhere'); continue; }
        // (in one go: one chosen since it was looked at is owed, as it will be from now on. And with theirs not brought, the two have never been the same since)
        await together(db, [db.prepare('UPDATE photos SET owed = 1 WHERE account = ?1 AND (?2 OR v IS NOT ?3)').bind(me, owed, is?.v ?? null), ...lost(m.at) ? [db.prepare('UPDATE photos SET gen1 = NULL WHERE account = ?1').bind(me)] : [], crossed(db, me, AREA, { state: 'on', switched: now, tries: 0 })]); Object.assign(x, { state: 'on', tries: 0 }); if (!owed && (await oursOf(c))?.v === is?.v) return answer(x, m.at, is, due(m.at), left(m.at)); continue;
      }
      // (theirs was never brought, and they've taken it away: that says nothing of the one here, which goes there as it would have if there'd been none)
      if (m.at === null && ours?.key && ours.gen1 === null && !ours.owed) { await db.prepare('UPDATE photos SET owed = 1 WHERE account = ?1 AND v = ?2').bind(me, ours.v).run(); continue; }
      const same = m.at === (ours?.gen1 ?? null);
      if (ours?.owed) {
        // (set there since this one was here: it may be this very one, whose answer never came. If not, the later stands)
        if (!same && !bad && m.at !== null) { await bring(c, x, m.at, ours, m.at <= ours.at); const is = await oursOf(c); if (!is?.owed || lost(m.at)) continue; }
        // (the later one is there: whether or not it may yet come whole, it isn't written over by an earlier one)
        if (!same && bad && m.at! > ours.at) return answer(x, m.at, ours, due(m.at), left(m.at));
        if (turn >= 4) return answer(x, m.at, ours, 60, left(m.at, true)); const wait = x.tries && !(own && !tried) ? x.looked + later(x.tries, FIRST, x.error === FULL ? AWAY : DAY) * 1000 - now : 0; if (wait > 0) return answer(x, m.at, ours, Math.ceil(wait / 1000), left(m.at, true));
        tried = true; if (!ours.key && m.at === null) { await noted(c, ours, null); continue; } const sent = await send(c, ours); if (sent) { x.tries = 0; await crossed(db, me, AREA, { tries: 0, looked: now }).run(); continue; }
        const error = sent === null ? FULL : null; x.tries = x.error === FULL && !error ? 1 : x.tries + 1; Object.assign(x, { looked: now, error }); await crossed(db, me, AREA, { tries: x.tries, looked: now, error }).run(); return answer(x, m.at, ours, later(x.tries, FIRST, error ? AWAY : DAY), left(m.at, true));
      }
      if (same || bad) { if (x.tries) await crossed(db, me, AREA, { tries: 0 }).run(); return answer(x, m.at, ours, due(m.at), left(m.at)); } if (turn >= 4) return answer(x, m.at, ours, 60);
      if (m.at === null) { if (!await keep(c, null, { gen1: null, over: ours!.v })) await db.prepare('UPDATE photos SET gen1 = NULL WHERE account = ?1 AND v = ?2').bind(me, ours!.v).run(); } else await bring(c, x, m.at, ours, false);
    }
  } catch (e) {
    if (!(e instanceof Refused || e instanceof Off)) throw e; const why = e instanceof Refused ? e : e.then ?? new Refused('source_down'); if (!own && !(await oursOf(c))?.owed) { const no = await refused(db, x, AREA, why); if (!there) await crossed(db, me, AREA, { error: NOBODY }).run(); throw no; }
    // (one from here that's still to go: it's tried less and less often, but for a new one)
    const no = await refused(db, x, AREA, why, FIRST, DAY); await crossed(db, me, AREA, { looked: now, ...there ? {} : { error: NOBODY } }).run(); if (own) return answer(x, null, await oursOf(c), no.extra.retry!); throw no;
  }
}
/** Nothing more goes either way, and each side keeps the one it has. */
async function back(c: C): Promise<Answer> {
  const x = await crossingOf(c.env.DB, c.actor.account, AREA); if (x && x.state !== 'back') { await together(c.env.DB, [crossed(c.env.DB, x.account, AREA, { state: 'back', counted: null, error: null, tries: 0, switched: null }), c.env.DB.prepare('UPDATE photos SET owed = 0 WHERE account = ?1').bind(x.account)]); x.state = 'back'; }
  return answer(x, null, await oursOf(c));
}
export const photo: Mover = async (c) => {
  // (`own`: core asks by itself when they've just chosen one, and that never begins anything)
  const own = c.actor.via === 'system', me = c.actor.account, to = c.body.to, had = own ? await crossingOf(c.env.DB, me, AREA) : null; if (own && to !== 'back' && (had?.state !== 'on' || !c.actor.gen1)) return answer(had, null, await oursOf(c));
  if (to !== 'back') askable(c.env, c.actor); const done = await alone(c.env, me, AREA, +c.now, () => to === 'back' ? back(c) : across(c, own)); if (done) return done;
  const x = await crossingOf(c.env.DB, me, AREA); return { ...answer(x, null, await oursOf(c), 20), state: x?.state ?? 'copying' };
};
