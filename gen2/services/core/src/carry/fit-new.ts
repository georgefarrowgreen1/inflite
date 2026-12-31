// Someone with nothing in the older one, or whose account there was only made for them and holds nothing (fit-empty.ts): Fitness is
// here from the first time they open it, with no going back. What Strava, Garmin or Apple Health had already put in their diary is
// joined up and made theirs, as at any switch, and nothing's copied.
import { Refused } from '@inflite/contract';
import { chunks, together } from '@inflite/server';
import { broke, type Ctx } from '../env.ts';
import { FITNESS, fitnessHome } from '../fitness/home.ts';
import { steadily } from '../fitness/work.ts';
import { unmade } from '../homes.ts';
import { commit, detachQuietly, type Row, type Write } from '../store.ts';
import { zoneOr } from '../views/when.ts';
import type { Go } from './fit-copy.ts';
import { nothingThere } from './fit-empty.ts';
import { AREA, crossing, freed, held, mark, sure, type Kept } from './fit-rows.ts';
import { CONNECTED, HOME, LOTS, SPOKE, byHand, cameRow, nights, others, putCame, switchOver } from './fit-switch.ts';
import type { C } from './fit-there.ts';

/** They had an account there and aren't signed in to it just now, for all that can be told: something here came from it, or was going to. (What this itself had written down, before it was stopped, is no sign of one: its crossing has nobody's `id`)
 *  `made`: theirs was only made for them. All they write here is kept there too, and may have moved here since, so then only what's Fitness's is a sign that they've used Fitness there */
export const trace = async (db: D1Database, me: string, made: boolean) => {
  const [of, area] = made ? [`= '${FITNESS}'`, "area NOT IN ('diary', 'files', 'photo', 'weather') AND "] : ["LIKE 'gen1-%'", ''];
  return !!await db.prepare(`SELECT 1 AS x WHERE EXISTS (SELECT 1 FROM items WHERE owner = ?1 AND source ${of}) OR EXISTS (SELECT 1 FROM came WHERE account = ?1 AND source ${of}) OR EXISTS (SELECT 1 FROM crossings WHERE account = ?1 AND ${area}(area <> ?2 OR json_extract(kept, '$.id') IS NOT NULL)) OR EXISTS (SELECT 1 FROM carried WHERE account = ?1 AND ${area}(area <> ?2 OR NOT EXISTS (SELECT 1 FROM crossings WHERE account = ?1 AND area = ?2)))`).bind(me, AREA).first('x');
};
/** Opens it for someone new. True once Fitness is here, whoever they are; false for someone whose training has still to come. Safe to ask each time Fitness is opened, and once it's here it's one read. */
export async function newHere(c: Ctx): Promise<boolean> {
  const db = c.env.DB, me = c.actor.account, now = +c.now, home = await fitnessHome(db, me); if (home === 'here') return true; const gone = !!c.actor.gen1gone, made = !!c.actor.gen1made && !gone;
  // (an account there that was theirs before has whatever's in it, signed in to it now or not. One that was made for them has to say that it's empty, and until it does they stay with it)
  if (c.actor.gen1own || c.actor.gen1 && !made || !gone && await trace(db, me, made)) return false;
  // (another device may have opened it while this one was being told nothing)
  if (made && !await nothingThere(c)) return await fitnessHome(db, me) === 'here';
  // (`step`: what it does is part of a switch, to be undone if they sign in to an older one before it's finished)
  let x = await crossing(db, me); if (!x) { await db.prepare(`INSERT INTO crossings (account, area, state, kept, started) VALUES (?1, '${AREA}', 'copying', '{"step":"others"}', ?2) ON CONFLICT DO NOTHING`).bind(me, now).run(); x = await crossing(db, me); }
  // (opened from several places at once, one of them does it, which is soon done, and the rest wait for that)
  let lock = 0; for (let i = 0; !(lock = await held(db, me)); i++) { if (i >= 10) throw new Refused('busy', undefined, { retry: 5 }); await new Promise((ok) => setTimeout(ok, 200)); if (await fitnessHome(db, me) === 'here') return true; }
  try {
    x = (await crossing(db, me))!; if (x.state === 'on') return true; const kept = JSON.parse(x.kept) as Kept, g: Go = { c: c as unknown as C, db, me, x, kept, now, zone: zoneOr(c.actor.zone), began: Date.now() };
    // (their account there went while it was being copied: whatever had come and been checked is all there is of it now, and is theirs)
    if (gone && kept.id && await db.prepare(`SELECT 1 AS x FROM carried WHERE account = ?1 AND area = '${AREA}' AND kind = 'activity' AND state IN ('copied', 'here')`).bind(me).first('x')) { if (!kept.step) await together(db, [db.prepare(`UPDATE carried SET state = 'left' WHERE account = ?1 AND area = '${AREA}' AND state IN ('found', 'stuck')`).bind(me), db.prepare('DELETE FROM outbox WHERE account = ?1 AND connector = ?2').bind(me, FITNESS)]); if ((await switchOver(g)).state !== 'on') throw new Refused('busy', undefined, { retry: 2 }); return true; }
    // (and what a service says between the last look and the end of it is looked at too)
    await steadily(async () => {
      for (let lots = 0; !await others(g);) if (++lots >= LOTS) throw new Refused('busy', undefined, { retry: 2 }); while (!await nights(g)); await planned(g); await commit(db, [], [sure(db, `NOT EXISTS (${SPOKE})`, me, JSON.stringify(CONNECTED)), db.prepare(HOME).bind(me, FITNESS, now, '{"none":true}'), mark(db, me, { state: 'on', switched: now, looked: now, error: null, tries: 0, kept: { ...kept, step: undefined } })]);
    }, () => new Refused('busy', undefined, { retry: 2 })); c.touch(me, 'fitness'); c.touch(me);
    // (InFlite’s own rule about their usual ride is theirs to set from now on)
    c.touch(me, 'account');
    // (it's theirs now, whatever becomes of this: a ride without its figures has them once it's next changed)
    await byHand(c).catch((e) => broke('carry.fitness.by-hand', e)); return true;
  } finally { await freed(db, me, lock).catch(() => {}); }
}
/** Days the older plan had put in the diary, of an account there that has gone: they stay as they are, and are theirs to change. */
async function planned(g: Go): Promise<void> {
  const { db, me } = g, now = +g.c.now, all = (await db.prepare("SELECT id FROM items WHERE owner = ?1 AND source = ?2 AND type = 'activity' AND ref IS NOT NULL").bind(me, FITNESS).all<{ id: string }>()).results.map((r) => r.id);
  for (const ids of chunks(all, 200)) await steadily(async () => {
    const { results } = await db.prepare('SELECT * FROM items WHERE source = ?2 AND id IN (SELECT value FROM json_each(?1))').bind(JSON.stringify(ids), FITNESS).all<Row>(), writes = results.map((was): Write => { const n = { ...was, version: was.version + 1, updated: now }; detachQuietly(n); return { was, now: n }; });
    await commit(db, writes, [...unmade(db, writes), ...putCame(db, results.map((r) => cameRow(r, r.id, r.version + 1, now, { gone: Number(r.deleted !== null) })))]); for (const w of writes) g.c.touch(w.now.space, 'items', w.now.seq);
  }, () => new Refused('busy', undefined, { retry: 5 }));
}
