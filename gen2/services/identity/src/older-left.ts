// What identity itself still needs the first generation for, and everyone whose things may still be there. Asked by the front
// door, which asks the rest of everybody's parts (packages/contract/src/older.ts).
import type { Rest } from '@inflite/contract';
import { isoOr, type Handlers } from '@inflite/server';
import { DAY, type Env } from './env.ts';
import { IDLE, LONGEST, OPENS } from './store.ts';

const on = (t: number) => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'Europe/London' });
/** "Ada", "Ada and Tom", "Ada, Tom and 3 others" */
const named = (all: string[]) => { const [a, b] = all.map((n) => n.length > 60 ? `${n.slice(0, 59)}…` : n), more = all.length - 2; return more > 0 ? `${a}, ${b} and ${more === 1 ? '1 other' : `${more} others`}` : b === undefined ? a! : `${a} and ${b}`; };

/** Someone with an account there. Once it's been deleted, or while it's still to be made, there's nothing of theirs to wait for; nor once they're being removed here. */
const THERE = 'a.gone IS NULL AND a.gen1 IS NOT NULL AND a.gen1_gone IS NULL AND a.gen1_wanted = 0';
/** Found there, and here now by any way. Whoever isn't is waited for, unless they've been dealt with: gone from there, or left here. */
const HERE = 'EXISTS (SELECT 1 FROM accounts a WHERE a.gen1 = f.gen1)', WAITS = `f.done IS NULL AND NOT ${HERE}`;
const PASSKEY = 'EXISTS (SELECT 1 FROM passkeys p WHERE p.account = a.id AND p.rp = ?1)';
/** A way in that doesn't need the first one: a passkey, an address that's proved (for a code), a recovery key, or somebody trusted. */
const WAY = `(${PASSKEY} OR (a.email IS NOT NULL AND (a.email_own = 1 OR a.gen1_made = 0)) OR EXISTS (SELECT 1 FROM wraps w WHERE w.account = a.id AND ${OPENS} AND w.kind <> 'passkey'))`;

export const olderLeft: Pick<Handlers<'identity', Env>, 'identity.older'> = {
  'identity.older': async (c) => {
    const db = c.env.DB, now = +c.now, q = (sql: string, ...v: unknown[]) => db.prepare(sql).bind(...v);
    const [everyone, owners, settings, found, older, owed, bare] = await db.batch<Record<string, unknown>>([q(`SELECT a.id, a.role = 'guest' AND a.gen1_made = 1 AS chats FROM accounts a WHERE ${THERE} ORDER BY a.created, a.id`), q("SELECT id FROM accounts WHERE role = 'owner' AND gone IS NULL"), q("SELECT k, v, at FROM settings WHERE k IN ('first', 'found_at', 'moved_at')"),
      q(`SELECT CASE WHEN ${WAITS} THEN f.why END AS why, ${WAITS} AS waits, ${HERE} AS here, count(*) AS n FROM found f GROUP BY 1, 2, 3 ORDER BY n DESC, why`), q(`SELECT count(*) AS n FROM accounts a WHERE ${THERE} AND a.gen1_made = 0 AND NOT EXISTS (SELECT 1 FROM older o WHERE o.account = a.id)`), q('SELECT count(*) AS n FROM owed'),
      q(`SELECT a.name, ${WAY} AS way FROM accounts a WHERE ${THERE} AND (NOT ${WAY} OR NOT ${PASSKEY} AND EXISTS (SELECT 1 FROM sessions s WHERE s.account = a.id AND s.lone = 1 AND s.seen > ?2 AND s.created > ?3)) ORDER BY a.name, a.id`, c.env.RP_ID, now - IDLE, now - LONGEST)]);
    const set = new Map((settings!.results as { k: string; v: string; at: number }[]).map((r) => [r.k, r])), first = set.get('first'), shut = first?.v === 'shut', looked = set.get('found_at')?.at;
    const all = found!.results as { why: string | null; waits: number; here: number; n: number }[], count = (some: typeof all) => some.reduce((n, r) => n + r.n, 0), waits = count(all.filter((r) => r.waits)), many = (r: typeof older) => (r!.results[0] as { n: number }).n;
    const rest: Rest[] = [], add = (what: string, n: number, stops: Rest['stops'], say: string) => { if (n) rest.push({ what, n, stops, say }); };
    // (stopped, nobody can look: that isn't something left to do before stopping it)
    add('looked', Number(!shut && !(looked !== undefined && looked > now - DAY)), 'both', looked === undefined ? 'Nobody has looked yet for people who are only in the older InFlite.' : `Nobody has looked for people who are only in the older InFlite since ${on(looked)}.`);
    add('to-bring', waits, 'both', waits === 1 ? '1 person hasn’t been brought across.' : `${waits} people haven’t been brought across.`);
    const keys = many(older); add('older', keys, 'both', keys === 1 ? '1 person’s name and old Chat key are only in the older InFlite.' : `${keys} people’s names and old Chat keys are only in the older InFlite.`);
    const due = many(owed); add('owed', due, 'shut', due === 1 ? '1 change hasn’t reached the older InFlite yet.' : `${due} changes haven’t reached the older InFlite yet.`);
    const who = bare!.results as { name: string; way: number }[], none = who.filter((a) => !a.way).map((a) => a.name), lone = who.filter((a) => a.way).map((a) => a.name);
    add('ways', none.length, 'shut', none.length ? `${named(none)} ${none.length === 1 ? 'has' : 'have'} no way back in but the older InFlite.` : '');
    add('signed-in', lone.length, 'shut', lone.length ? `${named(lone)} ${lone.length === 1 ? 'is' : 'are'} only signed in through the older InFlite, with no passkey here yet.` : '');
    // (a guest can bring their chats across and nothing else, and one whose account there was made from here has never had anything else in it. One brought from there may have)
    const theirs = everyone!.results as { id: string; chats: number }[];
    return { accounts: theirs.map((r) => r.id), guests: theirs.filter((r) => r.chats).map((r) => r.id), rest, owner: owners!.results.length === 1 ? (owners!.results[0] as { id: string }).id : null,
      first: { join: shut ? 'shut' : 'on', since: isoOr(first?.at) ?? null, moved: isoOr(set.get('moved_at')?.at) ?? null, found: waits, brought: count(all.filter((r) => r.here)), stuck: all.flatMap((r) => r.waits && r.why ? [{ why: r.why, n: r.n }] : []) } };
  },
};
