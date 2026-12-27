// An app asking to see something that's off, and what its person says to that. All that's kept of it is what was asked for, when, and what they've lately said no to.
import { AREAS, Area, Refused, type AnswerOf, type Reach, type Scope } from '@inflite/contract';
import { iso } from '@inflite/server';
import { DAY, HOUR, homeOf, type Any, type C } from './env.ts';
import { askedOf, changed, hasReadMail, isOver, keptOf, readBy, readsMail, reachOf, wider, written, type Kept } from './reach.ts';
import { noted, parsed } from './store.ts';

const ok = { ok: true as const };
/** How long a question can be answered for. The page opens for one that was really asked, and lately. */
const LATELY = 10 * 60e3;
interface App extends Kept { id: string; name: string; asked: string | null; known: number | null; held: number | null; mailed: number | null; wants: string | null }
/** `no`: when they last said not now, to what. */
interface Wants { what?: Area; at?: number; no: Partial<Record<Area, number>> }
const time = (v: unknown, now: number): v is number => typeof v === 'number' && v <= now;
/** What's kept, with nothing in it taken on trust: what can't be read, or hasn't happened yet, was never asked. */
function wantsOf(row: App, now: number): Wants {
  const w = (parsed<unknown>(row.wants ?? '{}') ?? {}) as Record<string, unknown>, what = Area.safeParse(w.what).data, said = (w.no ?? {}) as Record<string, unknown>;
  return { ...(what && time(w.at, now) ? { what, at: w.at } : {}), no: Object.fromEntries(Area.options.flatMap((a) => time(said[a], now) && now - said[a] < DAY ? [[a, said[a]]] : [])) };
}
/** What it asked for of that when it was connected, which is all of it that it can be given. */
const partOf = (row: App, what: Area): Scope[] => { const all: readonly Scope[] = what === 'shared' ? [] : AREAS[what]; return askedOf(row).filter((s) => all.includes(s)); };
const isOn = (row: App, what: Area, now: number): boolean => { const r = reachOf(row, now, 'app'); return what === 'shared' ? r.spaces === 'all' : partOf(row, what).every((s) => r.scopes.includes(s)); };
/** The app, if it's theirs, hasn't been stopped and still gets anything. One whose time is up is connected again, and isn't given more. */
async function live(c: Any, account: string, id: string, now: number): Promise<App | null> {
  const row = await c.env.DB.prepare('SELECT * FROM apps WHERE account = ? AND id = ?').bind(account, id).first<App>(); return row && !row.held && !isOver(keptOf(row, now, 'app').until, now) ? row : null;
}
const nothing = () => new Refused('not_found', 'Nothing’s asking.'), twice = () => new Refused('changed_elsewhere', 'Something was changed at the same moment. Try again.');
const WORDS: Record<Area, string> = { day: 'your day and tasks', notes: 'your notes', people: 'your people', training: 'your training', mail: 'Mail', money: 'Money', shared: 'something shared' };

export const wants = {
  /** From the app itself, by way of the front door. It changes nothing the app can see. What it hears never says which spaces there are, nor that there are any. */
  async 'access.want'(c: C<'access.want'>): Promise<AnswerOf<'access.want'>> {
    const db = c.env.DB, a = c.actor.account, id = c.actor.access, now = c.now.getTime(), { what, again } = c.body, open = `${homeOf(c.env, c.origin)}/ask/more/${id}`;
    for (let tries = 0; tries < 4; tries++) {
      const row = await live(c, a, id, now); if (!row) throw new Refused('not_found'); const { no, ...last } = wantsOf(row, now);
      if (what !== 'shared' && !partOf(row, what).length) throw new Refused('cannot', 'This wasn’t asked for when you were connected, so it can’t be turned on. The person can connect you again.');
      // (hearing how it went asks nothing. With 'shared', having any is as much of a yes as there is: it's never told that there are others)
      if (again) { const state = isOn(row, what, now) ? 'on' : no[what] !== undefined ? 'no' : last.what === what ? now - last.at! < LATELY ? 'waiting' : null : what === 'shared' && reachOf(row, now, 'app').spaces.length ? 'on' : null; if (state) return { open, state }; }
      if (isOn(row, what, now)) throw new Refused('cannot', 'That’s on already.'); if (no[what] !== undefined) throw new Refused('cannot', 'The person said not now. You can’t ask for this again for a day.');
      // (only if nothing's been said meanwhile: a no is never lost to a question that was asked as it was said)
      if (await db.prepare('UPDATE apps SET wants = ?3 WHERE account = ?1 AND id = ?2 AND wants IS ?4 RETURNING id').bind(a, id, JSON.stringify({ what, at: now, no } satisfies Wants), row.wants).first()) return { open };
    }
    throw twice();
  },
  async 'access.wanted'(c: C<'access.wanted'>) {
    const now = c.now.getTime(), row = await live(c, c.actor.account, c.params.id, now), w = row && wantsOf(row, now); if (!row || !w?.what || now - w.at! >= LATELY || isOn(row, w.what, now)) throw nothing();
    return { name: row.name, what: w.what, known: !!row.known, reach: reachOf(row, now, 'app') };
  },
  /** Yes or no, to what the page showed and to nothing it's asked for since. */
  async 'access.more'(c: C<'access.more'>) {
    const db = c.env.DB, a = c.actor.account, id = c.params.id, now = c.now.getTime(), b = c.body, { what } = b;
    for (let tries = 0; tries < 4; tries++) {
      const row = await live(c, a, id, now), w = row && wantsOf(row, now); if (!row || !w?.what) throw nothing();
      if (w.what !== what) throw new Refused('changed_elsewhere', 'It’s asking for something else now.');
      if (!b.yes) {
        // (however long ago it was asked: a no only ever takes away)
        if (await db.prepare('UPDATE apps SET wants = ?3 WHERE account = ?1 AND id = ?2 AND wants IS ?4 RETURNING id').bind(a, id, JSON.stringify({ no: { ...w.no, [what]: now } } satisfies Wants), row.wants).first()) return ok; continue;
      }
      if (now - w.at! >= LATELY || isOn(row, what, now)) throw nothing(); const spaces = b.spaces ?? []; if (what !== 'shared' && spaces.length) throw new Refused('bad_request', undefined, { field: 'spaces' });
      const was = keptOf(row, now, 'app'), to = given(was, partOf(row, what), spaces, b.hour, now); if (!wider(was, to)) throw new Refused('bad_request', 'Choose at least one space it can’t see yet.', { field: 'spaces' }); if (!c.actor.fresh) throw new Refused('confirm');
      const mailed = hasReadMail(row) || readsMail([...to.scopes, ...to.more?.scopes ?? []]); if (mailed) await readBy(db, a, row.name).run();
      if (!await db.prepare("UPDATE apps SET reach = ?3, asked = ?4, scopes = '[]', wants = ?5, mailed = CASE WHEN ?9 THEN 1 ELSE mailed END WHERE account = ?1 AND id = ?2 AND reach IS ?6 AND scopes = ?7 AND wants IS ?8 RETURNING id").bind(a, id, written(to, row), JSON.stringify(askedOf(row)), JSON.stringify({ no: w.no } satisfies Wants), row.reach, row.scopes, row.wants, Number(mailed)).first()) continue;
      await noted(db, a, `Let ${row.name} see ${WORDS[what]}${b.hour ? ' for an hour' : ''}`, c.place, now, 'reach').run(); c.touch(a, 'account'); return ok;
    }
    throw twice();
  },
};
/** With that as well. There's one hour at a time: what's added while something else is on for it ends when that does, so that nothing's on for longer than was said. */
function given(was: Reach, scopes: Scope[], spaces: string[], hour: boolean, now: number): Reach {
  const m = was.more, not = <T>(all: T[], those: T[]) => all.filter((x) => !those.includes(x)); if (hour) return changed(was, { more: { scopes: [...m?.scopes ?? [], ...scopes], spaces: [...m?.spaces ?? [], ...spaces], until: m?.until ?? iso(now + HOUR) } }, now);
  return changed(was, { scopes: [...was.scopes, ...scopes], spaces: was.spaces === 'all' ? 'all' : [...was.spaces, ...spaces], ...(m && { more: { ...m, scopes: not(m.scopes, scopes), spaces: not(m.spaces, spaces) } }) }, now);
}
