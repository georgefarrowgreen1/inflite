// Moving the owner's mail here from the first generation. Nothing outside this folder knows how it's kept there, and only
// ./back.ts will ever write to it. Live asks for each step (`mail.cross`), so its `MOVES` is the one switch; but once
// the mailbox has moved, what's still arriving there is fetched from here whatever that says, or mail would be lost.
import { Refused, type Actor } from '@inflite/contract';
import { hashText, isoOr, type Context, type Handlers } from '@inflite/server';
import { publish, simple, wantedOf } from '../found.ts';
import { hasGen1 } from '../gen1box.ts';
import { known } from '../receive.ts';
import { DAY, broke, lower, parsed, type Env } from '../env.ts';
import { goneBack, leftHere, letGo, readBack, returning } from './back.ts';
import { ASIDE, leftOf, slice } from './carry.ts';
import { byDay, leftOut, namesOf, oursFor, replaced, type Findings } from './map.ts';
import { findingsThere, loudThere } from './read.ts';
import { crossedOf, follow, holding, kept, keptOf, olderOf, overtaken, type Crossed, type Crossing, type State } from './row.ts';
import { behind, due, finished, matches, over30, switchOver } from './switch.ts';

export { crossedOf, moving, olderOf, staying, type Crossed, type State } from './row.ts';
const HERE = new Set<State>(['switching', 'on', 'going back']);
/** Whether someone's older mail is shown from there, beside what's here. Not once it has moved. */
export async function usesGen1(env: Env, a: Actor): Promise<boolean> { if (!hasGen1(env, a)) return false; const c = await crossedOf(env.DB, a.account); return !c || !HERE.has(c.state); }

/* ---- the clock ---- */
const all = (env: Env, states: State[]) => env.DB.prepare("SELECT * FROM crossings WHERE area = 'mail' AND state IN (SELECT value FROM json_each(?1))").bind(JSON.stringify(states)).all<Crossed>().then((r) => r.results);
/** Each minute: a switch, or going back, that was cut short is finished, and Day is asked to follow for as long as it hasn't. */
export async function carriedOn(env: Env, now: number): Promise<void> {
  const o = olderOf(env); for (const c of await all(env, ['switching', 'going back', 'on', 'back'])) try {
    if (c.state === 'switching') await holding(env, c.account, now, (x) => x.state === 'switching' ? finished(env, x, now) : Promise.resolve()); else if (c.state === 'going back') { if (o) await holding(env, c.account, now, (x) => x.state === 'going back' ? goneBack(env, x, o, now) : Promise.resolve()); }
    // (the queue has its own tries, for the best part of an hour: after that it's twice a day, or when they press)
    else if (!c.told && now - (keptOf(c).queued ?? 0) >= DAY / 2) await follow(env, c, c.state as 'on' | 'back', now);
  } catch (e) { broke('crossing', e); }
}
/** Each minute, once a mailbox has moved: what still comes by the old way is brought here. */
export async function stragglers(env: Env, now: number): Promise<void> {
  const o = olderOf(env); if (!o) return; for (const c of await all(env, ['on'])) if (due(c, now)) try { await holding(env, c.account, now, (x) => x.state === 'on' ? behind(env, x, o, now) : Promise.resolve()); } catch (e) { broke('stragglers', e); }
}
/** Every ten minutes: what a finished copy no longer needs is let go of. */
export async function cleared(env: Env, now: number): Promise<void> { for (const c of await all(env, ['copying', 'copied', 'switching', 'on', 'back'])) try { await letGo(env, c, now); if (c.state === 'on') await slimmed(env, c, over30(c, now)); } catch (e) { broke('cleared', e); } }
/** What a message or a draft said isn't kept twice: once it's here, only what tells how it's changed there since is. At once for one that's gone from here for good, and all of it once nothing comes the old way. */
const slimmed = (env: Env, c: Crossed, all: boolean) => env.DB.prepare(`UPDATE carried SET raw = json_set(raw, '$.parts', json('[]'), '$.row', json_object(${['state', 'body', 'news', 'unread', 'at'].map((k) => `'${k}', json_extract(raw, '$.row.${k}')`).join(', ')})) WHERE account = ?1 AND (kind, ref) IN (SELECT c.kind, c.ref FROM carried c
  WHERE c.account = ?1 AND c.kind IN ('message', 'draft') AND c.state = 'here' AND (?2 OR NOT EXISTS (SELECT 1 FROM messages m WHERE m.account = ?1 AND m.id = 'g1_' || c.ref)) AND json_extract(c.raw, '$.row.subject') IS NOT NULL LIMIT 200)`).bind(c.account, Number(all)).run();
/** After going back: whether the first generation has read in what it was given. Each minute while it's been given something this past day (until it's seen to be read there, it's shown by both), and otherwise every ten. */
export async function reread(env: Env, now: number, tenth: boolean): Promise<void> { const o = olderOf(env); if (o) for (const c of await all(env, ['copying', 'copied', 'back'])) try { if (tenth || await env.DB.prepare("SELECT 1 FROM carried WHERE account = ?1 AND kind = 'returned' AND state = 'sent back' AND at > ?2 LIMIT 1").bind(c.account, now - DAY).first()) await holding(env, c.account, now, (x) => x.state === c.state ? readBack(env, x, o, now) : Promise.resolve()); } catch (e) { broke('reread', e); } }

/* ---- what's asked ---- */
const none: Crossing = { state: 'none', counts: [], same: false, stuck: [], waiting: 0, switched: null, direct: null, old: null, loud: 0, told: false, left: [], problem: null };
async function answer(env: Env, account: string): Promise<Crossing> {
  const c = await crossedOf(env.DB, account), o = olderOf(env); if (!c) return none; const k = keptOf(c), moved = c.state === 'on' || c.state === 'back' || c.state === 'going back';
  const [left, stuck, loud, back] = await Promise.all([leftOf(env, account), env.DB.prepare("SELECT raw, ref, error FROM carried WHERE account = ?1 AND state = 'stuck' ORDER BY at LIMIT 50").bind(account).all<{ raw: string | null; ref: string; error: string | null }>().then((r) => r.results.map((x) => ({ what: parsed<{ what?: string }>(x.raw, {}).what || 'A message', why: x.error || 'It couldn’t be copied.' }))),
    c.state === 'on' && !c.spare && o ? loudThere(o).catch((e) => { broke('older', e); return 1; }) : 0, returning(env, c)]);
  const names = c.state === 'on' || c.state === 'going back' || c.state === 'back' ? await leftHere(env, c) : [];
  return { state: c.state, counts: back ? back.counts : k.counts, same: !moved && c.state !== 'copying' && !left.found && left.stuck <= ASIDE && matches(k), stuck: back ? back.stuck : stuck, waiting: back ? back.waiting : left.found + (k.pending ?? 0), switched: isoOr(c.switched) ?? null, direct: isoOr(c.direct) ?? null, old: isoOr(c.old) ?? null, loud, told: !!c.told, left: names, problem: c.error };
}
/** There's nothing to move where there's no first generation to read. */
const older = (env: Env) => { const o = olderOf(env); if (!o) throw new Refused('cannot', 'There’s no older mail to bring across here.'); return o; };
/** The domain is theirs from the first press, so that mail that comes straight here, however early, is kept. */
async function begun(c: Context<'mail.cross', Env>, now: number): Promise<void> {
  const { env, mine: account, actor } = c, domain = lower(env.HOME_DOMAIN); if (actor.role !== 'owner' || !domain) throw new Refused('cannot', 'Only the owner’s mail can be brought across.');
  await known(env, actor); const [, whose] = await env.DB.batch<{ account: string }>([env.DB.prepare('INSERT INTO domains (domain, account, at) VALUES (?1, ?2, ?3) ON CONFLICT DO NOTHING').bind(domain, account, now), env.DB.prepare('SELECT account FROM domains WHERE domain = ?1').bind(domain)]);
  if (whose!.results[0]?.account !== account) throw new Refused('cannot', `Mail at ${domain} is already someone else’s here.`);
  await env.DB.prepare("INSERT INTO crossings (account, area, state, started) VALUES (?1, 'mail', 'copying', ?2) ON CONFLICT (account, area) DO UPDATE SET state = 'copying', started = ?2, counted = CASE WHEN told = 0 THEN json_object('counts', json('[]'), 'owed', json('true')) END, stamp = NULL, error = NULL, switched = NULL, told = 0 WHERE state = 'back'").bind(account, now).run();
}
async function cross(c: Context<'mail.cross', Env>): Promise<Crossing> {
  const { env, mine: account, body } = c, o = older(env), now = +c.now, was = await crossedOf(env.DB, account), hold = (f: (x: Crossed) => Promise<unknown>) => holding(env, account, now, f), press = async (f: (x: Crossed) => Promise<unknown>) => { if (!await hold(f)) throw new Refused('busy', 'It’s in the middle of something. Try again in a minute.', { retry: 60 }); }, early = (x: Crossed) => x.state === 'copying' || x.state === 'copied';
  switch (body.do) {
    case 'look': break;
    case 'copy': if (body.may) { await begun(c, now); await hold(async (x) => early(x) && slice(env, x, o, now, undefined, true)); } break;
    case 'carry': if (body.may && was) await hold(async (x) => early(x) ? slice(env, x, o, now) : x.state === 'switching' && finished(env, x, now)); break;
    // (a press that's let go by would be one they never see answered: it's asked again instead)
    case 'switch': if (body.may && was) await press((x) => switchOver(env, x, o, now)); break;
    // (whatever was given up on is tried afresh; and once it has moved, it's Day that's asked to follow again)
    case 'again': if (!was) break; await env.DB.prepare("UPDATE carried SET state = 'found', tries = 0, at = ?2 WHERE account = ?1 AND state IN ('stuck', 'found')").bind(account, now).run();
      if ((was.state === 'on' || was.state === 'back') && !was.told) await follow(env, was, was.state, now); else if (body.may) await hold(async (x) => early(x) && slice(env, x, o, now, undefined, true)); break;
    case 'spare': if (was) await kept(env, was, { spare: 1 }); break;
    // (allowed whatever live's switch says)
    case 'back': if (was) await press((x) => goneBack(env, x, o, now)); break;
  }
  return answer(env, account);
}

/* ---- Day ---- */
const LOT = 2000;
const findingsHere = async (env: Env, account: string): Promise<Findings> => { const [bookings, occasions, parcels, bills] = await env.DB.batch<Findings['bookings'][number]>(['bookings', 'occasions', 'parcels', 'bills'].map((t) => env.DB.prepare(`SELECT * FROM ${t} WHERE account = ?1`).bind(account))); return { bookings: bookings!.results, occasions: occasions!.results, parcels: parcels!.results, bills: bills!.results }; };
async function crossed(c: Context<'mail.crossed', Env>) {
  const { env, mine: account, body } = c, o = older(env), now = +c.now, row = await crossedOf(env.DB, account), nothing = { next: null }; if (!row) return nothing; const back = body.way === 'back', over = overtaken(row, body.way, body.at);
  // (they may have pressed the other button since: a late one mustn't undo what that did)
  if (over) return { ...nothing, over }; if (body.part === 'still') return nothing;
  if (body.part === 'quiet') { await kept(env, row, { quiet: back ? null : row.quiet ?? now }); return nothing; }
  if (body.part === 'done') { if (row.state !== body.way) await kept(env, row, { counted: { owed: false } }); else { await kept(env, row, { told: 1 }); await publish(env, account, now).catch((e) => broke('found', e)); } return nothing; }
  // (going back, it's what the older one has that counts)
  const names = async () => namesOf(back ? await findingsThere(o) : await findingsHere(env, account), now, back);
  if (body.part === 'refs') { const all = await names(), from = body.after === undefined ? 0 : all.findIndex((r) => r > body.after!), some = from < 0 ? [] : all.slice(from, from + LOT); return { refs: some, next: from >= 0 && from + LOT < all.length ? some.at(-1)! : null }; }
  const stays = new Set(back ? [] : body.refs.filter((r) => !replaced(r, now)).map(oursFor).filter((r) => r !== null));
  if (stays.size) { const { results } = await env.DB.prepare('SELECT id, starts, rule FROM bookings WHERE account = ?1 AND rule IS NOT NULL').bind(account).all<{ id: string; starts: number; rule: string }>(), plain = results.flatMap((b) => { const k = parsed<Parameters<typeof simple>[0] | null>(b.rule, null), rule = k?.w && simple(k) ? leftOut(b, stays, now) : null; return rule ? [env.DB.prepare('UPDATE bookings SET rule = ?3 WHERE account = ?1 AND id = ?2 AND rule = ?4').bind(account, b.id, rule, b.rule)] : []; }); if (plain.length) await env.DB.batch(plain); }
  const zone = (await env.DB.prepare('SELECT zone FROM accounts WHERE account = ?1').bind(account).first<string>('zone')) ?? 'Europe/London', said = await wantedOf(env, account, zone, now), want = said.map((w) => w.item);
  if (!back) {
    const asked = new Set(body.refs), gone = body.refs.filter((r) => replaced(r, now));
    // (a date that's over stays as it was handed over, with all they'd added to it: ours isn't said beside it)
    const over = said.filter((w) => stays.has(w.item.ref)); for (let i = 0; i < over.length; i += 100) await env.DB.batch(await Promise.all(over.slice(i, i + 100).map(async (w) => env.DB.prepare('INSERT INTO told (account, ref, hash, until) VALUES (?1, ?2, ?3, ?4) ON CONFLICT (account, ref) DO UPDATE SET hash = ?3, until = ?4').bind(account, w.item.ref, await hashText(JSON.stringify(w.item)), w.until))));
    return { next: null, items: want.filter((i) => asked.has(i.ref) || byDay(i.ref, now)).slice(0, LOT) as unknown as Record<string, unknown>[], gone };
  }
  const theirs = new Set(await names()), ours = new Set(want.map((i) => i.ref)), { results } = await env.DB.prepare('SELECT ref, until FROM told WHERE account = ?1').bind(account).all<{ ref: string; until: number | null }>();
  return { next: null, items: [], gone: results.filter((t) => t.until === null || t.until >= now || byDay(t.ref, now)).map((t) => t.ref).filter((r) => !theirs.has(r) && !ours.has(r)).slice(0, LOT) };
}
export const crossViews: Pick<Handlers<'mail', Env>, 'mail.crossing' | 'mail.cross' | 'mail.crossed'> = { 'mail.crossing': (c) => { older(c.env); return answer(c.env, c.mine); }, 'mail.cross': cross, 'mail.crossed': crossed };
