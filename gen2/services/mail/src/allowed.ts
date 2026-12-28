// Who can use Mail. The owner always can; anyone else, once the owner has turned it on for them. Everything Mail does for
// someone asks here first, whoever or whatever it's done by: a page, an app, live, or the clock.
import { Refused, type Actor, type AnswerOf, type FoundJob } from '@inflite/contract';
import { together, type Context, type Handlers } from '@inflite/server';
import { waits, worksAt } from './names.ts';
import { publish } from './found.ts';
import { rethread } from './store.ts';
import { broke, domainOf, type Env } from './env.ts';

type Given = AnswerOf<'mail.give'>;
type Note = NonNullable<FoundJob['tell']>[number];
/** Whether an account (`a`, as SQL) has Mail. No row: they had something here before anyone had to be let in. */
const ON = (a: string) => `coalesce((SELECT mail FROM allowed WHERE account = ${a}), EXISTS (SELECT 1 FROM mailboxes WHERE account = ${a}) OR EXISTS (SELECT 1 FROM domains WHERE account = ${a}) OR EXISTS (SELECT 1 FROM threads WHERE account = ${a}))`;
export const isOn = ON;
/** For the clock: left out of whatever it's about to do. */
export const NOT_OFF = 'account NOT IN (SELECT account FROM allowed WHERE mail = 0)';
export const hasMail = async (env: Env, account: string) => !!await env.DB.prepare(`SELECT ${ON('?1')} AS yes`).bind(account).first<number>('yes');
/** The same for whoever's asking. Being the owner is enough, and is written down for the clock, which can't tell. */
export async function mayUse(env: Env, a: Actor, now: number): Promise<boolean> {
  if (a.role === 'guest') return false; if (a.role !== 'owner') return hasMail(env, a.account);
  if (await env.DB.prepare('SELECT mail FROM allowed WHERE account = ?1').bind(a.account).first<number>('mail') !== 1) await env.DB.prepare('INSERT INTO allowed (account, mail, at) VALUES (?1, 1, ?2) ON CONFLICT (account) DO UPDATE SET mail = 1, off = NULL').bind(a.account, now).run();
  return true;
}
export const NOT_YOURS = 'You don’t have Mail here. The owner of this InFlite can turn it on for you.';
/** Asked although someone hasn't got Mail, each for its own reason; everything else is refused. Every route is one or the other (allowed.test.ts). */
export const FREE = new Set([
  // (about Mail itself, or InFlite's own; the owner's; and all that someone has, to take away or to be deleted)
  'mail.access', 'mail.give', 'mail.given', 'mail.notice', 'mail.health', 'mail.export', 'mail.remove',
  // (asked of everyone at once, before anything of the first InFlite is shut)
  'mail.stands',
  // (these see to it themselves: a mailbox can still be disconnected, and what had already gone out still ends as it ended)
  'mail.box', 'mail.out', 'mail.sent', 'mail.marks', 'mail.marked', 'mail.stopping', 'mail.stopped', 'mail.ingest',
  // (asked by whoever has the link, who may have nothing here at all: it's looked at whether the person who asked them still has Mail)
  'coming.look', 'coming.say',
  // (of a change to anyone's event, as it comes. Left waiting, one person's without Mail would hold up everybody's)
  'mail.moved',
]);
/** Every one of Mail's routes, asking first. */
export function asked<T extends object>(all: T): T {
  return Object.fromEntries(Object.entries(all as Record<string, (c: Context<'mail.list', Env>) => unknown>).map(([n, f]) => [n, FREE.has(n) ? f : async (c: Context<'mail.list', Env>) => { if (!await mayUse(c.env, c.actor, +c.now)) { await c.raw?.cancel().catch(() => {}); throw new Refused('not_allowed', NOT_YOURS); } return f(c); }])) as T;
}
/** What the queue is to tell someone who hasn't got Mail any more: only what they've to know, and not where they can't go. */
export async function toldTo<J extends Pick<FoundJob, 'tell' | 'received'>>(env: Env, account: string, j: J): Promise<J> {
  if (!j.tell?.length && !j.received?.length || await hasMail(env, account)) return j;
  return { ...j, received: undefined, tell: j.tell?.filter((t) => t.title === UNSENT).map((t) => ({ ...t, url: '/', kind: 'account' as const })) };
}
export const UNSENT = 'Your message wasn’t sent';

/* ---- the owner's page ---- */
const ROWS = `WITH them AS (SELECT account FROM allowed UNION SELECT account FROM addresses UNION SELECT account FROM mailboxes UNION SELECT account FROM domains)
  SELECT t.account, ${ON('t.account')} AS mail, (SELECT address FROM addresses WHERE account = t.account AND ${worksAt('?1')}) AS address, (SELECT count(*) FROM mailboxes WHERE account = t.account AND address <> '' AND state <> 'signed-out') AS boxes FROM them t`;
type Row = Omit<Given, 'mail'> & { mail: number };
const said = (r: Row): Given => ({ ...r, mail: !!r.mail });
const rowOf = async (env: Env, account: string): Promise<Given> => { const r = await env.DB.prepare(`${ROWS} WHERE t.account = ?2`).bind(domainOf(env), account).first<Row>(); return r ? said(r) : { account, mail: false, address: null, boxes: 0 }; };
async function given({ env }: Context<'mail.given', Env>): Promise<AnswerOf<'mail.given'>> {
  const [{ results }, no] = await Promise.all([env.DB.prepare(ROWS).bind(domainOf(env)).all<Row>(), waits(env)]); return { people: results.map(said), domain: domainOf(env), wait: no && `Nobody can choose an address yet. ${no}` };
}
const PLACED = 'Mail was turned off for you before this went. If Mail comes back, you can send it then.', TAG = 'mail-access';
/** Told once that Mail is theirs: to choose their address, if one can be chosen yet. */
const yours = (account: string, choose: boolean): Note => ({ account, title: 'You can use Mail now', body: choose ? 'Choose your address.' : 'Connect a mailbox you have. You can choose an InFlite address a little later.', url: '/mail', tag: TAG, kind: 'account' });
async function give(c: Context<'mail.give', Env>): Promise<Given> {
  const { env, body: b } = c, db = env.DB, account = c.params.id, now = +c.now; if (!c.actor.fresh) throw new Refused('confirm'); if (account === c.actor.account) throw new Refused('cannot', 'Mail is always on for you.');
  const [was, off, no] = await Promise.all([rowOf(env, account), db.prepare('SELECT off FROM allowed WHERE account = ?1').bind(account).first<number>('off'), waits(env)]); if (was.mail === b.mail) return was;
  // (on again while the older InFlite has the domain, what's written to them would come to the owner there)
  if (b.mail && was.address && no) throw new Refused('cannot', `${was.address} can’t work just now, so Mail can’t be turned on again yet. ${no}`);
  const back = b.mail && off !== null, ops: (D1PreparedStatement | false)[] = [
    db.prepare('INSERT INTO allowed (account, mail, at, by, off) VALUES (?1, ?2, ?3, ?4, ?5) ON CONFLICT (account) DO UPDATE SET mail = ?2, at = ?3, by = ?4, off = ?5').bind(account, Number(b.mail), now, c.actor.account, b.mail ? null : off ?? now),
    // (what hasn't been handed over doesn't go, now or later)
    !b.mail && db.prepare("UPDATE messages SET state = 'failed', problem = ?2, leaves = NULL, pass = NULL WHERE account = ?1 AND state = 'sending' AND (claimed IS NULL OR (fetched IS NULL AND mailbox NOT IN ('inflite', 'gen1'))) RETURNING thread").bind(account, PLACED),
    // (the days it was off aren't counted against what's in their Bin)
    back && db.prepare('UPDATE threads SET binned = binned + ?2 WHERE account = ?1 AND binned > 0').bind(account, now - off)];
  const done = await together(db, ops), stopped = b.mail ? [] : (done[1]!.results as { thread: string }[]).map((r) => r.thread), threads = [...new Set(stopped)];
  for (let i = 0; i < threads.length; i += 40) await db.batch(threads.slice(i, i + 40).flatMap((t) => rethread(db, account, t)));
  if (!b.mail) c.tell({ account, title: 'Mail is off for you now', body: `The owner of this InFlite turned it off. Everything in it is kept.${stopped.length ? ` ${stopped.length === 1 ? 'One message that was waiting to go wasn’t' : `${stopped.length} messages that were waiting to go weren’t`} sent.` : ''}`, url: '/', tag: TAG, kind: 'account' });
  else c.tell(back || was.address ? { account, title: 'You can use Mail again', body: 'It’s back, with everything that was in it.', url: '/mail', tag: TAG, kind: 'account' } : yours(account, !no));
  c.touch(account, 'mail'); c.touch(account, 'account'); if (back) c.later(publish(env, account, now).catch((e) => broke('found', e))); return rowOf(env, account);
}
/** Addresses can be chosen from now on, so whoever was given Mail before then is told. */
export async function opened(env: Env): Promise<void> {
  if (await waits(env)) return; const { results } = await env.DB.prepare(`SELECT account FROM allowed WHERE mail = 1 AND by IS NOT NULL AND NOT EXISTS (SELECT 1 FROM addresses a WHERE a.account = allowed.account AND ${worksAt('?1', 'a.address')})`).bind(domainOf(env)).all<{ account: string }>();
  for (const { account } of results) try { await env.FOUND.send({ do: 'found', account, items: [], tell: [{ account, title: 'You can choose your address now', body: `It’s one at ${domainOf(env)}, in Mail.`, url: '/mail', tag: TAG, kind: 'account' }], touched: [{ space: account, kind: 'mail' }] }); } catch (e) { broke('opened', e); }
}
export const allowedViews: Pick<Handlers<'mail', Env>, 'mail.access' | 'mail.give' | 'mail.given'> = { 'mail.access': async (c) => ({ on: await mayUse(c.env, c.actor, +c.now) }), 'mail.give': give, 'mail.given': given };
