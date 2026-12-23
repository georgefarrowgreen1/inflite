// Whose addresses are whose, and how each is treated: the InFlite one, those on a domain that's all one person's, and
// those of the mailboxes they've connected. Everything that needs the list of them asks for it here.
import { Refused, type AnswerOf } from '@inflite/contract';
import { notYet, type Context, type Handlers } from '@inflite/server';
import * as gen1 from './gen1box.ts';
import { usesGen1 } from './old/index.ts';
import { known, nameHash, plainOf } from './receive.ts';
import type { Own } from './store.ts';
import { broke, domainOf, type Env } from './env.ts';

type Address = AnswerOf<'mail.addresses'>['addresses'][number];
/** One of theirs, with how they want it treated. `name` is what people see; null when they've said nothing. */
export interface Held extends Own, Pick<Address, 'home' | 'main' | 'signature' | 'sort' | 'notify' | 'mirror'> {}
interface Manner { address: string; name: string | null; signature: string | null; sort: Address['sort']; notify: Address['notify']; main: number }
/** Their addresses here: the main one first, then those on their own domain, the InFlite one, and the connected ones. One of them is always the main one. */
export async function ownOf(env: Env, account: string): Promise<Held[]> {
  const ask = (sql: string) => env.DB.prepare(sql).bind(account), [homes, inflite, boxes, manners] = await env.DB.batch<Record<string, unknown>>([
    ask('SELECT address FROM home_addresses WHERE account = ?1 ORDER BY at, address'), ask('SELECT address FROM addresses WHERE account = ?1'),
    ask("SELECT id, address, name, state, mirror, marks FROM mailboxes WHERE account = ?1 AND address <> '' ORDER BY at, id"), ask('SELECT address, name, signature, sort, notify, main FROM manners WHERE account = ?1')]);
  const by = new Map((manners!.results as unknown as Manner[]).map((m) => [m.address, m])), held = (address: string, o: Partial<Held> = {}): Held => { const m = by.get(address); return { address, mailbox: 'inflite', state: 'on', home: false, mirror: 'cannot', ...o, name: m?.name ?? o.name ?? null, signature: m?.signature ?? '', sort: m?.sort ?? null, notify: m?.notify ?? 'people', main: !!m?.main }; };
  const all = [...homes!.results.map((r) => held(r.address as string, { home: true })), ...inflite!.results.map((r) => held(r.address as string)),
    ...boxes!.results.map((r) => held(r.address as string, { mailbox: r.id as string, state: r.state as Own['state'], name: r.name as string | null, mirror: r.marks ? r.mirror ? 'on' : 'off' : 'cannot' }))];
  // (chosen, and since gone: then it's whichever comes first)
  const at = Math.max(0, all.findIndex((a) => a.main)); return all.length ? [{ ...all[at]!, main: true }, ...all.filter((_, i) => i !== at).map((a) => ({ ...a, main: false }))] : [];
}
/** As people see them. For the owner, until their mail has moved here, the first generation's are theirs too. */
async function addresses(c: Context<'mail.addresses', Env>): Promise<AnswerOf<'mail.addresses'>> {
  const { env, mine } = c, [own, theirs, home, set, chosen] = await Promise.all([ownOf(env, mine), usesGen1(env, c.actor).then((yes) => yes ? gen1.addresses(env, c.actor) : null).catch((e) => { if (!(e instanceof Refused)) broke('gen1', e); return null; }),
    env.DB.prepare('SELECT domain, others FROM domains WHERE account = ?1').bind(mine).first<{ domain: string; others: 'keep' | 'away' }>(), env.DB.prepare('SELECT signature, asked FROM settings WHERE account = ?1').bind(mine).first<{ signature: string; asked: number | null }>(), env.DB.prepare('SELECT 1 AS n FROM manners WHERE account = ?1 AND main = 1').bind(mine).first()]);
  const older = theirs?.all ?? [], first = older.length > 0 && !chosen;
  const all: Address[] = [...older.map((address): Address => ({ address, main: first && address === theirs!.main, kind: 'inflite', state: 'on', home: false, name: '', signature: '', sort: null, notify: 'people', mirror: 'cannot', count: 0 })),
    ...own.map((o): Address => ({ address: o.address, main: !first && o.main, kind: o.mailbox === 'inflite' ? 'inflite' : 'connected', state: o.state, home: o.home, name: o.name ?? '', signature: o.signature, sort: o.sort, notify: o.notify, mirror: o.mirror, count: 0 }))];
  if (all.length && !all.some((a) => a.main)) all[0]!.main = true; return { addresses: all, domain: domainOf(env), home: home ? { domain: home.domain, others: home.others } : null, signature: set?.signature ?? '', asked: !!set?.asked };
}
// (names that would be taken for InFlite itself, or that mail servers and certificate makers write to: for the domain everyone shares)
const RESERVED = new Set('abuse account accounts admin administrator alert alerts all anonymous api billing bounce bounces calendar contact daemon dmarc everyone feedback ftp george guest hello help helpdesk hostmaster info inflite inflitesupport it legal localhost mail mailer mailerdaemon marketing me nobody noc noreply donotreply notification notifications office official owner payments postmaster press privacy recovery reply root sales security service settings signin sso ssladmin ssladministrator sslwebmaster staff status support sysadmin system team test trust undisclosedrecipients unsubscribe usenet user uucp verify verification webmaster welcome www'.split(' '));
async function claim(c: Context<'mail.claim', Env>): Promise<AnswerOf<'mail.claim'>> {
  const { env, mine } = c, db = env.DB, plain = plainOf(c.body.name), address = `${c.body.name}@${domainOf(env)}`, taken = () => new Refused('cannot', 'That one’s taken. Try another.', { field: 'name' });
  const had = await db.prepare('SELECT address FROM addresses WHERE account = ?1').bind(mine).first<string>('address'); if (had === address) return { address }; if (had) throw new Refused('cannot', `You already have ${had}. An address can’t be changed once it’s yours.`);
  if (plain.length < 3) throw new Refused('cannot', 'Use at least three letters or numbers.', { field: 'name' }); if (RESERVED.has(plain) || /^(inflite|postmaster|noreply|support)/.test(plain) || await db.prepare('SELECT 1 FROM retired WHERE hash = ?1').bind(await nameHash(plain)).first()) throw taken();
  await known(env, c.actor); const r = await db.prepare('INSERT INTO addresses (address, plain, account, at) VALUES (?1, ?2, ?3, ?4) ON CONFLICT DO NOTHING RETURNING address').bind(address, plain, mine, +c.now).first();
  if (!r) { const now = await db.prepare('SELECT address FROM addresses WHERE account = ?1').bind(mine).first<string>('address'); if (now === address) return { address }; throw now ? new Refused('cannot', `You already have ${now}.`) : taken(); }
  c.touch(mine, 'mail'); return { address };
}

export const addressViews: Pick<Handlers<'mail', Env>, 'mail.addresses' | 'mail.claim' | 'mail.settings' | 'mail.address.make' | 'mail.address.set' | 'mail.address.remove'> = {
  'mail.addresses': addresses, 'mail.claim': claim, 'mail.settings': notYet, 'mail.address.make': notYet, 'mail.address.set': notYet, 'mail.address.remove': notYet,
};
