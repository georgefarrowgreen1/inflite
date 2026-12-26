// A vote an app wrote for somebody to put to other people. What it hears of one is how many of the others can come to each time,
// in its own words for what it asked, and never who, where it is, or what's become of it in anybody else's hands.
import { Refused, type NewItem } from '@inflite/contract';
import { iso, ms, newId, type Handlers } from '@inflite/server';
import type { Ctx, Env } from './env.ts';
import type { Step } from './gone.ts';
import { anywhere, visible } from './spaces.ts';
import { dataOf, findAll, laid, type Row } from './store.ts';
import { plainly } from './told.ts';
import { isApp } from './votes.ts';
type Core = Handlers<'core', Env>;
type Asked = Awaited<ReturnType<Core['asks.of']>>;
/** How long an app may ask after one, and how long it's kept: a week more, for settling one that was asked for on the last day of it. */
const HEARD = 30 * 864e5; export const ASKS = 38 * 864e5;
const GONE = 'That plan isn’t here any more.', NAMES = 20;

/** A plan that puts a vote to people, and does nothing else. */
export const isVote = (steps: Step[]) => steps.length === 1 && steps[0]!.do === 'create' && steps[0]!.item?.type === 'event' && !!steps[0]!.item.data.poll && !steps[0]!.item.data.poll.settled;
/** Who the app thinks it's for, in its own words: only for the page where the person chooses. They're never looked for here, so nothing it hears could say whether anybody's called that. */
export function namesOf(s: Step): { args: { who: string[] } } | undefined {
  const who = Array.isArray(s.args?.who) ? s.args.who.flatMap((x) => typeof x === 'string' && plainly(x) ? [plainly(x)] : []).slice(0, NAMES) : []; return who.length ? { args: { who } } : undefined;
}
interface Wrote { title: string; options: { id: string; starts: number; ends: number | null }[] }
const wrote = (r: Row): Wrote => ({ title: r.title, options: (dataOf<'event'>(r).poll?.options ?? []).map((o) => ({ id: o.id, starts: ms(o.starts), ends: o.ends ? ms(o.ends) : null })) });
const same = (a: Wrote, b: Wrote) => { const of = (w: Wrote) => JSON.stringify([w.title, [...w.options].sort((x, y) => x.id < y.id ? -1 : 1)]); return of(a) === of(b); };

/** Whether any of a vote's times has gone, so that nobody's asked about it. */
export const past = (options: readonly { starts: string }[], now: Date) => options.some((o) => ms(o.starts) <= +now);
/** The vote a plan makes, with a name of its own, and the line that says what the app wrote, which goes in with it. `own` is the app's last plan for it, and
 *  not what somebody made of that: if they changed its words, those are theirs, and it's as changed as it would be afterwards. */
export function asking(c: Ctx, item: NewItem, app: string, own: Step): { item: NewItem; also: D1PreparedStatement[] } {
  if ((item.space ?? 'me') === 'me') throw new Refused('cannot', 'Choose who to ask first.'); if (item.type === 'event' && past(item.data.poll?.options ?? [], c.now)) throw new Refused('cannot', 'One of those times has gone.');
  const id = item.id ?? newId('itm'); return { item: { ...item, id }, also: [c.env.DB.prepare('INSERT INTO asks (item, account, app, wrote, at) VALUES (?1, ?2, ?3, ?4, ?5)').bind(id, c.actor.account, app, JSON.stringify(wrote(laid(c, own.item!, id, c.actor.account))), +c.now)] };
}

interface Vote { state: Asked['state']; wrote: Wrote; /** whether something is still that vote, as it was asked and with the same people */ still: (r: Row) => boolean; /** what it's become: only for whoever's it is */ row?: Row; at: number }
/** One of these by the change that made it. `app`: for that app, by its access, and only as it put it. Without one it's for the person. Where it is doesn't matter, as the app wrote what it's told. */
export async function voteOf(c: Ctx, change: string, app?: string): Promise<Vote> {
  const db = c.env.DB, no = () => new Refused('not_found', GONE), r = await db.prepare(`WITH RECURSIVE l (id, next, results) AS (SELECT id, next, results FROM plans WHERE id = ?1 AND account = ?2${app === undefined ? ' AND ?3 IS NULL' : ' AND app = ?3 AND theirs IS NULL'} UNION SELECT p.id, p.next, p.results FROM l JOIN plans p ON p.id = l.next AND p.account = ?2)
    SELECT a.item, a.wrote, a.at, (SELECT json_extract(p.steps, '$[0].item.space') FROM plans p WHERE p.id = l.id) AS space FROM l JOIN asks a ON a.item = json_extract(l.results, '$[0].item') AND a.account = ?2 WHERE l.next IS NULL`).bind(change, c.actor.account, app ?? null).first<{ item: string; wrote: string; at: number; space: string | null }>(); if (!r) throw no();
  const row = (await findAll(db, [r.item])).get(r.item), w = JSON.parse(r.wrote) as Wrote, still = (x: Row) => x.space === r.space && same(w, wrote(x)), of = { wrote: w, at: r.at, still };
  if (!row || row.deleted !== null || !(await visible(db, anywhere(c).actor)).includes(row.space)) return { ...of, state: 'gone' };
  return { ...of, row, state: !still(row) ? 'changed' : dataOf<'event'>(row).poll!.settled ? 'settled' : 'open' };
}
const NOT = { changed: 'It’s been changed since it was asked, so read it in InFlite.', settled: 'It’s been settled already.', gone: 'It isn’t there to settle any more.' };
/** The one a step would settle, and the time it would be: only while it's as the app wrote it. */
export async function toSettle(c: Ctx, change: string, option: unknown): Promise<{ title: string; starts: string }> {
  const app = isApp(c.actor), v = await voteOf(c, change, app ? c.actor.access : undefined); if (v.at <= +c.now - HEARD && app) throw new Refused('not_found', GONE); if (v.state !== 'open') throw new Refused('cannot', NOT[v.state]);
  const o = v.wrote.options.find((x) => x.id === option); if (!o) throw new Refused('bad_request', 'That time isn’t one of the choices.', { field: 'steps.0.args.option' }); if (o.starts <= +c.now) throw new Refused('cannot', 'That time has gone, so it can’t be settled on.'); return { title: v.wrote.title, starts: iso(o.starts) };
}

export const asks: Pick<Core, 'asks.of'> = {
  async 'asks.of'(c): Promise<Asked> {
    const v = await voteOf(c, c.params.id, c.actor.access), { title, options } = v.wrote; if (v.at <= +c.now - HEARD) throw new Refused('not_found', GONE);
    // (what somebody else has written isn't the app's to read, however little it is)
    if (v.state === 'changed') return { state: 'changed' }; if (v.state === 'gone') return { state: 'gone', title };
    const poll = dataOf<'event'>(v.row!).poll!, { results } = await c.env.DB.prepare('SELECT account FROM members WHERE space = ?1 AND account <> ?2').bind(v.row!.space, c.actor.account).all<{ account: string }>(), others = new Set(results.map((m) => m.account));
    return { state: v.state, title, times: options.map((o) => ({ option: o.id, start: iso(o.starts), ...(o.ends === null ? {} : { end: iso(o.ends) }), yes: poll.options.find((x) => x.id === o.id)!.yes.filter((a) => others.has(a)).length })), of: others.size };
  },
};
