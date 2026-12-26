// Where everyone's chats live: the one switch, and back. A chat has two ends, so it's one answer for everybody, and nobody but the
// owner gives it.
import { CHAT_DAYS, Refused } from '@inflite/contract';
import { spread } from '../feed.ts';
import { goHome, heard, homeOf, must, sure } from '../store.ts';
import { NOBODY_MISSING, everyone, type Everyone } from './count.ts';
import type { Views } from '../env.ts';

const list = (all: string[]) => all.length < 2 ? all.join('') : `${all.slice(0, -1).join(', ')} and ${all.at(-1)}`;
const said = ({ missing }: Everyone) => {
  const out = missing.filter((m) => !m.came).map((m) => m.name), part = missing.filter((m) => m.came).map((m) => m.mine ? 'your' : `${m.name}’s`);
  return [out.length ? `${list(out)} ${out.length === 1 ? 'hasn’t' : 'haven’t'} opened the new InFlite yet. What’s sent to them would wait ${CHAT_DAYS} days, and no longer.` : '', part.length ? `${list(part).replace(/^y/, 'Y')} messages aren’t all here yet.` : ''].filter(Boolean).join(' ');
};
const fact = (db: D1Database, k: string, v: string, keep = false) => db.prepare(`INSERT INTO facts (k, v) VALUES (?1, ?2) ON CONFLICT (k) DO ${keep ? 'NOTHING' : 'UPDATE SET v = excluded.v'}`).bind(k, v);

export const homeViews: Views<'chat.home'> = {
  'chat.home': async (c) => {
    const { DB: db } = c.env, { home, may, anyway } = c.body, now = +c.now, me = c.actor.account;
    if (c.actor.role !== 'owner') throw new Refused('not_allowed', 'Everyone’s chats move together. Ask whoever runs InFlite.');
    if (home === 'here' && may !== 'all') throw new Refused('cannot', 'Only your own chats can be brought across so far, so everyone’s can’t be moved yet.');
    for (let tries = 0; tries < 4; tries++) {
      if ((await homeOf(db)).home === home) return { home, accounts: [] };
      if (home === 'here' && !anyway) { const all = await everyone(db, me, now); if (all.missing.length) throw new Refused('cannot', said(all)); }
      const [p, l] = await db.batch([db.prepare("SELECT account FROM people WHERE account NOT LIKE 'old\\_%' ESCAPE '\\' ORDER BY account"), db.prepare('SELECT "by", chat, json_group_array(id) AS ids FROM later WHERE stuck IS NULL AND due < ?1 GROUP BY "by", chat').bind(now)]);
      const accounts = (p!.results as { account: string }[]).map((x) => x.account), missed = home === 'here' ? l!.results as { by: string; chat: string; ids: string }[] : [];
      const ok = await sure(db, [
        must(db, "SELECT 1 FROM facts WHERE k = 'home' AND v <> ?1", home), home === 'here' && !anyway ? must(db, NOBODY_MISSING, now, me) : null, ...goHome(db, home),
        // (everyone's told by this, so the clock needn't. When it was is how what's said in the older Chat since is known to be news)
        fact(db, 'told', home), ...(home === 'here' ? [fact(db, 'first', String(now), true), fact(db, 'since', String(now))]
          // What was to be told waits no longer: the older Chat tells from now on.
          : [db.prepare('UPDATE members SET owed = NULL, held = 0 WHERE owed IS NOT NULL OR held > 0')]),
        // What was to go while everyone was back there: its time's gone, so it's asked about and never sent late.
        ...missed.flatMap((x) => [db.prepare("UPDATE later SET stuck = 'missed' WHERE stuck IS NULL AND id IN (SELECT value FROM json_each(?1))").bind(x.ids), ...spread(db, 'later', JSON.parse(x.ids) as string[], x.chat, { accounts: [x.by] })]),
        ...spread(db, 'me', '', null, { accounts }),
      ]);
      if (ok) { heard(c, accounts); return { home, accounts }; }
    }
    throw new Refused('busy');
  },
};
