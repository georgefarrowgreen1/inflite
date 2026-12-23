// Their photo, both ways, for as long as the first generation's Chat shows it: whichever was set last is in both. `photos.gen1`
// is when the one there was set, as it last said, and `owed` says that the one here hasn't got there yet. Until this area is
// moved, and after going back, the two have nothing to do with each other.
import { Refused, type AnswerOf } from '@inflite/contract';
import { gen1Fetch, gen1Json, together, type Context } from '@inflite/server';
import type { Env } from '../env.ts';
import { keep, photoFrom } from '../photos.ts';
import { letGo } from '../stored.ts';
import { Off, alone, askable, begun, bytesOf, crossed, crossingOf, hashed, later, refused, type Crossing } from './ledger.ts';
import type { Mover } from './run.ts';

type C = Context<'carry.run', Env>; type Answer = AnswerOf<'carry.run'>;
const AREA = 'photo', MOST = 5e6, FIRST = 300, DAY = 86400;
interface Ours { key: string | null; v: string; sha: string | null; at: number; gen1: number | null; owed: number }
const oursOf = (c: C) => c.env.DB.prepare('SELECT * FROM photos WHERE account = ?1').bind(c.actor.account).first<Ours>();
const answer = (x: Crossing | null, there: number | null, ours: Ours | null, next: number | null = null, left: string[] = []): Answer => ({ state: x?.state ?? 'back', parts: [{ id: 'photo', name: 'Your photo', there: there === null ? 0 : 1, here: ours?.key ? 1 : 0 }], stuck: 0, left, next });
/** Who they are there. Nothing's believed of a photo, least of all that there isn't one, unless it's this very account that says so. */
async function them(c: C): Promise<{ at: number | null; closing: boolean }> {
  const m = await gen1Json<{ signedIn?: boolean; id?: string; photoAt?: number | null; deleting?: boolean }>(c.env, c.actor, 'account', '/api/account/me'); if (!m.signedIn || m.id !== c.actor.gen1!.id) throw new Refused('source_signed_out');
  return { at: typeof m.photoAt === 'number' ? m.photoAt : null, closing: !!m.deleting };
}
/** The one there, read twice, as it's all that says a byte wasn't spoilt on the way. Null: it's gone since. */
async function read(c: C): Promise<Uint8Array | null> {
  const all: Uint8Array[][] = [], shas: string[] = [];
  for (let i = 0; i < 2; i++) { const some: Uint8Array[] = []; try { shas.push((await hashed((await bytesOf(c.env, c.actor, 'me/photo')).body as ReadableStream<Uint8Array> | null, MOST, async (b) => { some.push(b); })).sha); } catch (e) { if (e instanceof Off && !e.then && e.message !== 'didn’t arrive whole') return null; throw e; } all.push(some); }
  if (shas[0] !== shas[1]) throw new Off('came across differently each time it was read'); return new Uint8Array(await new Blob(all[0] as Uint8Array<ArrayBuffer>[]).arrayBuffer());
}
/** The same picture's in both: only when it was set there has to be noted. */
const noted = (c: C, ours: Ours, at: number | null) => c.env.DB.prepare('UPDATE photos SET gen1 = ?3, owed = CASE WHEN v = ?2 THEN 0 ELSE owed END WHERE account = ?1').bind(c.actor.account, ours.v, at).run();

/** Brings the one there, unless it's already the one here. What can't be anyone's photo here isn't asked for again until it's another. */
async function bring(c: C, x: Crossing, at: number, ours: Ours | null, only: boolean): Promise<void> {
  const db = c.env.DB, me = c.actor.account, b = await read(c); if (!b) return; let sha: string;
  try { sha = (await photoFrom(b)).sha; } catch (e) { if (!(e instanceof Refused)) throw e; const why = e.message.split('. ')[0]!; Object.assign(x, { revision: at, error: `Your photo there couldn’t be brought: ${why.charAt(0).toLowerCase()}${why.slice(1).replace(/\.$/, '')}.` }); await crossed(db, me, AREA, { revision: at, error: x.error }).run(); return; }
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
/** Puts the one here there, or takes it away there. False: it wouldn't, or couldn't be asked. */
async function send(c: C, ours: Ours): Promise<boolean> {
  const held = ours.key ? await c.env.FILES.get(ours.key).catch(() => null) : null, now = held && await new Response((held as R2ObjectBody).body).arrayBuffer().catch(() => null); if (ours.key && !now) return (await oursOf(c))?.v !== ours.v;
  try {
    const r = await gen1Fetch(c.env, c.actor, 'account', '/api/account/me/photo', now ? { method: 'PUT', body: now, headers: { ...PAGE, 'content-type': 'image/jpeg' } } : { method: 'DELETE', headers: PAGE }, 60e3), m = r.ok ? await r.json().catch(() => null) as { photoAt?: number | null } | null : null;
    if (!m || (now ? typeof m.photoAt !== 'number' : m.photoAt !== null)) return false; await noted(c, ours, m.photoAt!); return true;
  } catch (e) { if (e instanceof Refused) return false; throw e; }
}

async function across(c: C, own: boolean): Promise<Answer> {
  const db = c.env.DB, me = c.actor.account, now = +c.now, x = own ? (await crossingOf(db, me, AREA))! : (await begun(db, me, AREA, now)).x; let tried = false;
  const left = (at: number | null) => x.error && at !== null && x.revision === at ? [x.error] : [];
  try {
    for (let turn = 0; ; turn++) {
      const m = await them(c), ours = await oursOf(c), on = x.state === 'on', bad = m.at !== null && m.at === x.revision;
      // (an account that's going takes nothing with it from here, and nothing's sent after it)
      if (m.closing) { if (!on) throw new Refused('cannot', 'The older InFlite account is being closed, so your photo there stays there.'); return answer(x, m.at, ours); }
      if (!on) {
        // (never moved, or gone back from: the later of the two. One they've only taken away here isn't taken away there)
        const theirs = m.at !== null && !bad && (!ours?.key || m.at > ours.at); if (theirs && (!ours?.key || ours.gen1 !== m.at)) await bring(c, x, m.at!, ours, false);
        const is = await oursOf(c), owed = !!is?.key && (m.at === null || is.at > m.at); if (theirs && (!is?.key || is.gen1 !== m.at) && x.revision !== m.at) { if (turn >= 4) throw new Refused('changed_elsewhere'); continue; }
        // (in one go: one chosen since it was looked at is owed, as it will be from now on)
        await together(db, [db.prepare('UPDATE photos SET owed = 1 WHERE account = ?1 AND (?2 OR v IS NOT ?3)').bind(me, owed, is?.v ?? null), crossed(db, me, AREA, { state: 'on', switched: now, tries: 0 })]); Object.assign(x, { state: 'on', tries: 0 }); if (!owed && (await oursOf(c))?.v === is?.v) return answer(x, m.at, is, null, left(m.at)); continue;
      }
      const same = m.at === (ours?.gen1 ?? null);
      if (ours?.owed) {
        // (set there since this one was here: it may be this very one, whose answer never came. If not, the later stands)
        if (!same && !bad && m.at !== null) { await bring(c, x, m.at, ours, m.at <= ours.at); const is = await oursOf(c); if (!is?.owed) continue; }
        if (turn >= 4) return answer(x, m.at, ours, 60, left(m.at)); const wait = x.tries && !(own && !tried) ? x.looked + later(x.tries, FIRST, DAY) * 1000 - now : 0; if (wait > 0) return answer(x, m.at, ours, Math.ceil(wait / 1000), left(m.at));
        tried = true; if (!ours.key && m.at === null) { await noted(c, ours, null); continue; } if (await send(c, ours)) { x.tries = 0; await crossed(db, me, AREA, { tries: 0, looked: now }).run(); continue; }
        x.tries++; x.looked = now; await crossed(db, me, AREA, { tries: x.tries, looked: now }).run(); return answer(x, m.at, ours, later(x.tries, FIRST, DAY), left(m.at));
      }
      if (same || bad) { if (x.tries) await crossed(db, me, AREA, { tries: 0 }).run(); return answer(x, m.at, ours, null, left(m.at)); } if (turn >= 4) return answer(x, m.at, ours, 60);
      if (m.at === null) { if (!await keep(c, null, { gen1: null, over: ours!.v })) await db.prepare('UPDATE photos SET gen1 = NULL WHERE account = ?1 AND v = ?2').bind(me, ours!.v).run(); } else await bring(c, x, m.at, ours, false);
    }
  } catch (e) {
    if (!(e instanceof Refused || e instanceof Off)) throw e; const why = e instanceof Refused ? e : e.then ?? new Refused('source_down'); if (!own && !(await oursOf(c))?.owed) throw await refused(db, x, AREA, why);
    // (one from here that's still to go: it's tried less and less often, but for a new one)
    const no = await refused(db, x, AREA, why, FIRST, DAY); await crossed(db, me, AREA, { looked: now }).run(); if (own) return answer(x, null, await oursOf(c), no.extra.retry!); throw no;
  }
}
/** Nothing more goes either way, and each side keeps the one it has. */
async function back(c: C): Promise<Answer> {
  const x = await crossingOf(c.env.DB, c.actor.account, AREA); if (x && x.state !== 'back') { await together(c.env.DB, [crossed(c.env.DB, x.account, AREA, { state: 'back', revision: null, error: null, tries: 0, switched: null }), c.env.DB.prepare('UPDATE photos SET owed = 0 WHERE account = ?1').bind(x.account)]); x.state = 'back'; }
  return answer(x, null, await oursOf(c));
}
export const photo: Mover = async (c) => {
  // (`own`: core asks by itself when they've just chosen one, and that never begins anything)
  const own = c.actor.via === 'system', me = c.actor.account, to = c.body.to, had = own ? await crossingOf(c.env.DB, me, AREA) : null; if (own && to !== 'back' && (had?.state !== 'on' || !c.actor.gen1)) return answer(had, null, await oursOf(c));
  if (to !== 'back') askable(c.env, c.actor); const done = await alone(c.env, me, AREA, +c.now, () => to === 'back' ? back(c) : across(c, own)); if (done) return done;
  const x = await crossingOf(c.env.DB, me, AREA); return { ...answer(x, null, await oursOf(c), 20), state: x?.state ?? 'copying' };
};
