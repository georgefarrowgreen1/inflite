// Who can use Mail. The owner always can; anyone else, once the owner has turned it on for them. Everything Mail does for
// someone asks here first, whoever or whatever it's done by: a page, an app, live, or the clock.
import { Refused, type Actor, type AnswerOf, type FoundJob } from '@inflite/contract';
import { together, type Context, type Handlers } from '@inflite/server';
import { KEPT, RESERVED, reserved } from './names.ts';
import { publish } from './found.ts';
import { crossedOf, usesGen1 } from './old/index.ts';
import { nameHash, plainOf } from './receive.ts';
import { rethread } from './store.ts';
import { DAY, broke, domainOf, lower, type Env } from './env.ts';

type Given = AnswerOf<'mail.give'>;
type Note = NonNullable<FoundJob['tell']>[number];
/** Whether an account (`a`, as SQL) has Mail. No row: they had something here before anyone had to be let in. */
const ON = (a: string) => `coalesce((SELECT mail FROM allowed WHERE account = ${a}), EXISTS (SELECT 1 FROM addresses WHERE account = ${a}) OR EXISTS (SELECT 1 FROM mailboxes WHERE account = ${a}) OR EXISTS (SELECT 1 FROM domains WHERE account = ${a}) OR EXISTS (SELECT 1 FROM threads WHERE account = ${a}))`;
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
  // (these see to it themselves: a mailbox can still be disconnected, and what had already gone out still ends as it ended)
  'mail.box', 'mail.out', 'mail.sent', 'mail.marks', 'mail.marked', 'mail.stopping', 'mail.stopped', 'mail.ingest',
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
  SELECT t.account, ${ON('t.account')} AS mail, (SELECT address FROM addresses WHERE account = t.account) AS address, (SELECT home FROM allowed WHERE account = t.account) AS home, (SELECT count(*) FROM mailboxes WHERE account = t.account AND address <> '' AND state <> 'signed-out') AS boxes FROM them t`;
type Row = Omit<Given, 'mail'> & { mail: number };
const said = (r: Row): Given => ({ ...r, mail: !!r.mail });
const rowOf = async (env: Env, account: string): Promise<Given> => { const r = await env.DB.prepare(`${ROWS} WHERE t.account = ?1`).bind(account).first<Row>(); return r ? said(r) : { account, mail: false, address: null, home: null, boxes: 0 }; };
/** The owner's own domain, and why nobody can be given an address there yet. Until its mail comes straight here, what's sent to one would reach the owner's older Mail. */
async function homeFor(env: Env, owner: Actor): Promise<{ domain: string; why: string | null } | null> {
  const [had, crossing] = await Promise.all([env.DB.prepare('SELECT domain FROM domains WHERE account = ?1').bind(owner.account).first<string>('domain'), crossedOf(env.DB, owner.account)]), domain = had ?? (lower(env.HOME_DOMAIN) || null); if (!domain) return null;
  const why = !had || await usesGen1(env, owner) || crossing && crossing.state !== 'on' ? `Your mail at ${domain} is still kept by the older InFlite. Bring it across first, and then you can give people addresses there.` : crossing && crossing.direct === null ? `Mail to ${domain} still goes to the older InFlite first. Once it comes straight here, you can give people addresses there.` : null;
  return { domain, why };
}
async function given(c: Context<'mail.given', Env>): Promise<AnswerOf<'mail.given'>> {
  const [{ results }, home] = await Promise.all([c.env.DB.prepare(ROWS).all<Row>(), homeFor(c.env, c.actor)]); return { people: results.map(said), domain: domainOf(c.env), home };
}
/** An address at the owner's domain, if it's one that can be this person's. It may have been theirs before. */
async function named(c: Context<'mail.give', Env>, name: string, account: string): Promise<{ address: string; domain: string }> {
  const { env, actor } = c, db = env.DB, home = await homeFor(env, actor), no = (why: string) => new Refused('cannot', why, { field: 'name' }); if (!home) throw no('You don’t have a domain of your own here to give addresses at.'); if (home.why) throw no(home.why);
  const address = `${name}@${home.domain}`, plain = plainOf(name); if (name.includes('..')) throw new Refused('bad_request', 'Two dots can’t be next to each other.', { field: 'name' });
  const { results } = await db.prepare('SELECT address, account FROM home_addresses WHERE domain = ?1').bind(home.domain).all<{ address: string; account: string }>(), had = results.find((r) => r.address === address);
  if (had?.account === account) return { address, domain: home.domain };
  if (had) throw no(had.account === actor.account ? `${address} is one of your own.` : `${address} is somebody else’s.`);
  if (RESERVED.has(plain) || KEPT.has(name) || reserved(plain)) throw no(`${address} is kept for InFlite and for looking after the domain. Choose another name.`);
  if (await db.prepare('SELECT 1 FROM retired WHERE hash = ?1').bind(await nameHash(address)).first()) throw no(`${address} was somebody’s who has left. Nobody else can have it.`);
  if (results.some((r) => r.account !== account && plainOf(r.address.split('@')[0]!) === plain)) throw no(`That’s too close to an address that’s already someone’s. Choose another name.`);
  // (what's come to it was theirs, and more may: whoever wrote it meant them)
  if (await db.prepare("SELECT 1 FROM messages WHERE account = ?1 AND state = 'received' AND (came = ?2 OR instr(coalesce(also, ''), json_quote(?2)) > 0 OR instr(people, ' ' || ?2 || ' ') > 0) LIMIT 1").bind(actor.account, address).first()) throw no(`You’ve had mail at ${address}, so it can’t be anyone else’s. Choose another name.`);
  if (await db.prepare('SELECT 1 FROM manners WHERE account = ?1 AND address = ?2').bind(actor.account, address).first()) throw no(`${address} is one of your own.`);
  return { address, domain: home.domain };
}
const PLACED = 'Mail was turned off for you before this went. If Mail comes back, you can send it then.';
async function give(c: Context<'mail.give', Env>): Promise<Given> {
  const { env, body: b } = c, db = env.DB, account = c.params.id, now = +c.now; if (!c.actor.fresh) throw new Refused('confirm'); if (account === c.actor.account) throw new Refused('cannot', 'Mail is always on for you.');
  if (!b.mail && b.name) throw new Refused('bad_request', 'Turn Mail on for them first.', { field: 'name' });
  const was = await rowOf(env, account), to = b.name ? await named(c, b.name, account) : null, home = b.name === undefined ? was.home : to?.address ?? null, off = await db.prepare('SELECT off FROM allowed WHERE account = ?1').bind(account).first<number>('off');
  if (was.mail === b.mail && was.home === home) return was;
  const back = b.mail && off !== null, ops: (D1PreparedStatement | false | null)[] = [
    to && db.prepare('INSERT INTO home_addresses (address, domain, account, at) VALUES (?1, ?2, ?3, ?4) ON CONFLICT DO NOTHING').bind(to.address, to.domain, account, now),
    // (theirs only if the row is: two people given one name in the same moment, and one of them has it)
    db.prepare(`INSERT INTO allowed (account, mail, home, at, off) SELECT ?1, ?2, ?3, ?4, ?5 WHERE ?3 IS NULL OR EXISTS (SELECT 1 FROM home_addresses WHERE address = ?3 AND account = ?1) ON CONFLICT (account) DO UPDATE SET mail = ?2, home = ?3, at = ?4, off = ?5 RETURNING account`).bind(account, Number(b.mail), home, now, b.mail ? null : off ?? now),
    // (given today by mistake, and never used: it needn't be kept from everyone else)
    was.home !== null && was.home !== home && db.prepare("DELETE FROM home_addresses WHERE address = ?1 AND account = ?2 AND at > ?3 AND NOT EXISTS (SELECT 1 FROM messages WHERE account = ?2 AND (came = ?1 OR from_address = ?1 OR instr(people, ' ' || ?1 || ' ') > 0))").bind(was.home, account, now - DAY),
    // (the days it was off aren't counted against what's in their Bin)
    back && db.prepare('UPDATE threads SET binned = binned + ?2 WHERE account = ?1 AND binned > 0').bind(account, now - off),
    // (what hasn't been handed over doesn't go, now or later)
    !b.mail && db.prepare("UPDATE messages SET state = 'failed', problem = ?2, leaves = NULL, pass = NULL WHERE account = ?1 AND state = 'sending' AND (claimed IS NULL OR (fetched IS NULL AND mailbox NOT IN ('inflite', 'gen1'))) RETURNING thread").bind(account, PLACED)];
  const done = await together(db, ops), at = (i: number) => ops.slice(0, i).filter(Boolean).length; if (!done[at(1)]!.results.length) throw new Refused('cannot', `${home} is somebody else’s.`, { field: 'name' });
  const stopped = b.mail ? [] : (done[at(4)]!.results as { thread: string }[]).map((r) => r.thread), threads = [...new Set(stopped)];
  for (let i = 0; i < threads.length; i += 40) await db.batch(threads.slice(i, i + 40).flatMap((t) => rethread(db, account, t)));
  const tell = (title: string, body: string, url: string): Note => ({ account, title, body, url, tag: 'mail-access', kind: 'account' });
  if (was.mail && !b.mail) c.tell(tell('Mail is off for you now', `The owner of this InFlite turned it off. Everything in it is kept.${stopped.length ? ` ${stopped.length === 1 ? 'One message that was waiting to go wasn’t' : `${stopped.length} messages that were waiting to go weren’t`} sent.` : ''}`, '/'));
  else if (b.mail && !was.mail) c.tell(tell('You have Mail', home ? `Your address is ${home}.` : was.address ? 'It’s back, with everything that was in it.' : 'Choose your address, or connect a mailbox you have.', '/mail'));
  else if (home) c.tell(tell('You have a new address', `${home} is yours, in Mail.`, '/mail')); else c.tell(tell('An address has been taken back', `${was.home} isn’t yours to use now. What came to it is kept in Mail.`, '/mail'));
  c.touch(account, 'mail'); c.touch(account, 'account'); if (back) c.later(publish(env, account, now).catch((e) => broke('found', e))); return rowOf(env, account);
}
export const allowedViews: Pick<Handlers<'mail', Env>, 'mail.access' | 'mail.give' | 'mail.given'> = { 'mail.access': async (c) => ({ on: await mayUse(c.env, c.actor, +c.now) }), 'mail.give': give, 'mail.given': given };
