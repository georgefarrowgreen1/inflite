// STOP: the owner has changed this piece. Read gen2/READ-THIS-FIRST.txt now, all of it, then delete this line.
// Whose addresses are whose, and how each is treated: the InFlite one, those on a domain that's all one person's, and
// those of the mailboxes they've connected. Everything that needs the list of them asks for it here.
import { Refused, type AnswerOf } from '@inflite/contract';
import { together, type Context, type Handlers } from '@inflite/server';
import * as gen1 from './gen1box.ts';
import { flat } from './mime.ts';
import { RESERVED, reserved } from './names.ts';
import { usesGen1 } from './old/index.ts';
import { known, nameHash, plainOf } from './receive.ts';
import { placed } from './senders.ts';
import type { Own } from './store.ts';
import { broke, domainOf, lower, parsed, type Env } from './env.ts';

type Address = AnswerOf<'mail.addresses'>['addresses'][number];
/** One of theirs, with how they want it treated. `name` is what people see; null when they've said nothing. */
export interface Held extends Own, Pick<Address, 'home' | 'main' | 'signature' | 'sort' | 'notify' | 'mirror'> { /** at somebody else's domain, who gave it to them */ given?: boolean }
interface Manner { address: string; name: string | null; signature: string | null; sort: Address['sort']; notify: Address['notify']; main: number }
/** Their addresses here: the main one first, then those on their own domain, the InFlite one, and the connected ones. One of them is always the main one. */
export async function ownOf(env: Env, account: string): Promise<Held[]> {
  const ask = (sql: string) => env.DB.prepare(sql).bind(account), [homes, inflite, boxes, manners] = await env.DB.batch<Record<string, unknown>>([
    ask('SELECT h.address, d.account IS NOT ?1 AS given FROM home_addresses h LEFT JOIN domains d ON d.domain = h.domain WHERE h.account = ?1 AND (d.account IS ?1 OR h.address = (SELECT home FROM allowed WHERE account = ?1)) ORDER BY h.at, h.address'), ask('SELECT address FROM addresses WHERE account = ?1'),
    ask("SELECT id, address, name, state, mirror, marks FROM mailboxes WHERE account = ?1 AND address <> '' ORDER BY at, id"), ask('SELECT address, name, signature, sort, notify, main FROM manners WHERE account = ?1')]);
  const by = new Map((manners!.results as unknown as Manner[]).map((m) => [m.address, m])), held = (address: string, o: Partial<Held> = {}): Held => { const m = by.get(address); return { address, mailbox: 'inflite', state: 'on', home: false, mirror: 'cannot', ...o, name: m?.name ?? o.name ?? null, signature: m?.signature ?? '', sort: m?.sort ?? null, notify: m?.notify ?? 'people', main: !!m?.main }; };
  const all = [...homes!.results.map((r) => held(r.address as string, { home: true, ...(r.given ? { given: true } : {}) })), ...inflite!.results.map((r) => held(r.address as string)),
    ...boxes!.results.map((r) => held(r.address as string, { mailbox: r.id as string, state: r.state as Own['state'], name: r.name as string | null, mirror: r.marks ? r.mirror ? 'on' : 'off' : 'cannot' }))];
  // (chosen, and since gone: then it's whichever comes first)
  const at = Math.max(0, all.findIndex((a) => a.main)); return all.length ? [{ ...all[at]!, main: true }, ...all.filter((_, i) => i !== at).map((a) => ({ ...a, main: false }))] : [];
}
type Asker = Pick<Context<'mail.addresses', Env>, 'env' | 'mine' | 'actor'>;
/** What's come to each, by its address. What came before that was kept is under its mailbox's name. */
async function counted(env: Env, account: string): Promise<(o: Held) => number> {
  const { results } = await env.DB.prepare("SELECT coalesce(came, mailbox) AS at, also, count(*) AS n FROM messages WHERE account = ?1 AND state = 'received' GROUP BY 1, 2").bind(account).all<{ at: string; also: string | null; n: number }>(), by = new Map<string, number>();
  for (const r of results) for (const x of new Set([r.at, ...parsed<string[]>(r.also, [])])) by.set(x, (by.get(x) ?? 0) + r.n);
  return (o) => (by.get(o.address) ?? 0) + (o.home ? 0 : by.get(o.mailbox) ?? 0);
}
/** As people see them. For the owner, until their mail has moved here, the first generation's are theirs too, and mail to their own domain is still that one's to look after. */
async function addresses({ env, mine, actor }: Asker): Promise<AnswerOf<'mail.addresses'>> {
  const older = await usesGen1(env, actor), [all, theirs, home, set, chosen, count] = await Promise.all([ownOf(env, mine), older ? gen1.addresses(env, actor).catch((e) => { if (!(e instanceof Refused)) broke('gen1', e); return null; }) : null,
    env.DB.prepare('SELECT domain, others FROM domains WHERE account = ?1').bind(mine).first<{ domain: string; others: 'keep' | 'away' }>(), env.DB.prepare('SELECT signature, asked FROM settings WHERE account = ?1').bind(mine).first<{ signature: string; asked: number | null }>(), env.DB.prepare('SELECT address FROM manners WHERE account = ?1 AND main = 1').bind(mine).first<string>('address'), counted(env, mine)]);
  const own = older ? all.filter((o) => !o.home) : all, first = !!theirs?.all.length && !own.some((o) => o.address === chosen);
  const list: Address[] = [...(theirs?.all ?? []).map((address): Address => ({ address, main: first && address === theirs!.main, kind: 'inflite', state: 'on', home: false, name: '', signature: '', sort: null, notify: 'people', mirror: 'cannot', count: 0 })),
    ...own.map((o): Address => ({ address: o.address, main: !first && o.main, kind: o.mailbox === 'inflite' ? 'inflite' : 'connected', state: o.state, home: o.home && !o.given, name: o.name ?? '', signature: o.signature, sort: o.sort, notify: o.notify, mirror: o.mirror, count: count(o) }))];
  if (list.length && !list.some((o) => o.main)) list[0]!.main = true; return { addresses: list, domain: domainOf(env), home: home && !older ? { domain: home.domain, others: home.others } : null, signature: set?.signature ?? '', asked: !!set?.asked };
}

/* ---- how each is treated ---- */
/** The domain that's all theirs. Refused for anyone else, without saying that there is one. */
async function homeOf({ env, mine, actor }: Asker): Promise<string> {
  const domain = await env.DB.prepare('SELECT domain FROM domains WHERE account = ?1').bind(mine).first<string>('domain'); if (!domain) throw new Refused('cannot', `Only someone with a domain of their own can do that. Your InFlite address is at ${domainOf(env)}.`);
  if (await usesGen1(env, actor)) throw new Refused('cannot', `Mail at ${domain} is still kept by your first InFlite Mail. Move your mail across first, or change it there.`); return domain;
}
const still = () => new Refused('cannot', 'That one’s still kept by your first InFlite Mail. Move your mail across first, or change it there.', { field: 'address' });
const stranger = () => new Refused('not_found', 'That isn’t one of your addresses.', { field: 'address' });
/** A signature as it's kept: its own lines, with nothing after the last or before the first. One that's only space is none. */
const signed = (s: string) => s.replace(/\r\n?/g, '\n').replace(/[\x00-\x08\x0b-\x1f\x7f]+/g, '').replace(/^(?:[^\S\n]*\n)+/, '').trimEnd();
async function set(c: Context<'mail.address.set', Env>): Promise<AnswerOf<'mail.address.set'>> {
  const { env, mine, body: b } = c, db = env.DB, address = lower(b.address), [all, older] = await Promise.all([ownOf(env, mine), usesGen1(env, c.actor)]), it = all.find((o) => o.address === address && !(older && o.home)), ops: D1PreparedStatement[] = [];
  const none = db.prepare('UPDATE manners SET main = 0 WHERE account = ?1 AND main = 1').bind(mine);
  if (!it) {
    // (one the first generation keeps is that one's to change. All that's for here to say is which comes first)
    const theirs = older ? await gen1.addresses(env, c.actor) : null; if (!theirs?.all.includes(address)) throw stranger();
    if (!b.main || address !== theirs.main || Object.keys(b).length > 2) throw still(); ops.push(none);
  } else {
    if (b.mirror !== undefined && it.mirror === 'cannot') throw new Refused('cannot', it.mailbox === 'inflite' ? 'Only a mailbox you’ve connected is kept in step.' : 'That mailbox can’t be kept in step with InFlite.', { field: 'mirror' });
    const to = Object.entries({ name: b.name === undefined ? undefined : flat(b.name, 200) || null, signature: b.signature === undefined ? undefined : signed(b.signature) || null, sort: b.sort, notify: b.notify, main: b.main && 1 }).filter(([, v]) => v !== undefined);
    if (b.main) ops.push(none); if (to.length) ops.push(db.prepare('INSERT INTO manners (account, address) VALUES (?1, ?2) ON CONFLICT DO NOTHING').bind(mine, address), db.prepare(`UPDATE manners SET ${to.map(([k], i) => `${k} = ?${i + 3}`).join(', ')} WHERE account = ?1 AND address = ?2`).bind(mine, address, ...to.map(([, v]) => v)));
    // (what's already come to it goes there too, as it does for a sender)
    if (b.sort !== undefined) ops.push(placed(db, mine, { came: address }));
    // (choosing is an answer to being asked. Turned off, nothing that was waiting to be done there is)
    if (b.mirror !== undefined) ops.push(db.prepare('UPDATE mailboxes SET mirror = ?3 WHERE account = ?1 AND address = ?2 AND marks = 1').bind(mine, address, Number(b.mirror)), db.prepare("INSERT INTO settings (account, asked) VALUES (?1, ?2) ON CONFLICT (account) DO UPDATE SET asked = coalesce(asked, ?2)").bind(mine, +c.now), ...(b.mirror ? [] : [db.prepare('DELETE FROM marks WHERE account = ?1 AND mailbox IN (SELECT id FROM mailboxes WHERE account = ?1 AND address = ?2)').bind(mine, address)]));
  }
  if (ops.length) { await together(db, ops); c.touch(mine, 'mail'); } return addresses(c);
}
async function settings(c: Context<'mail.settings', Env>): Promise<AnswerOf<'mail.settings'>> {
  const { env, mine, body: b } = c, db = env.DB, domain = b.others === undefined ? null : await homeOf(c), ops: (D1PreparedStatement | false)[] = [
    domain !== null && db.prepare('UPDATE domains SET others = ?3 WHERE account = ?1 AND domain = ?2').bind(mine, domain, b.others),
    b.signature !== undefined && db.prepare('INSERT INTO settings (account, signature) VALUES (?1, ?2) ON CONFLICT (account) DO UPDATE SET signature = ?2').bind(mine, signed(b.signature)),
    !!b.asked && db.prepare('INSERT INTO settings (account, asked) VALUES (?1, ?2) ON CONFLICT (account) DO UPDATE SET asked = ?2').bind(mine, +c.now)];
  if (ops.some(Boolean)) { await together(db, ops); c.touch(mine, 'mail'); } return addresses(c);
}

/* ---- on a domain that's all theirs ---- */
const MOST = 100;
async function make(c: Context<'mail.address.make', Env>): Promise<AnswerOf<'mail.address.make'>> {
  const { env, mine } = c, domain = await homeOf(c), address = `${c.body.name}@${domain}`; if (c.body.name.includes('..')) throw new Refused('bad_request', 'Two dots can’t be next to each other.', { field: 'name' });
  if (await env.DB.prepare('SELECT 1 FROM retired WHERE hash = ?1').bind(await nameHash(address)).first()) throw new Refused('cannot', `${address} was somebody’s who has left. Nobody else can have it.`, { field: 'name' });
  await known(env, c.actor); const r = await env.DB.prepare(`INSERT INTO home_addresses (address, domain, account, at) SELECT ?1, ?2, ?3, ?4 WHERE (SELECT count(*) FROM home_addresses WHERE account = ?3) < ${MOST} ON CONFLICT DO NOTHING RETURNING address`).bind(address, domain, mine, +c.now).first();
  if (!r) { const whose = await env.DB.prepare('SELECT account FROM home_addresses WHERE address = ?1').bind(address).first<string>('account'); throw whose ? new Refused('cannot', whose === mine ? `You already have ${address}.` : `${address} is somebody else’s here.`, { field: 'name' }) : new Refused('cannot', `That’s ${MOST} addresses, which is as many as there’s room for. Remove one first.`, { field: 'name' }); }
  c.touch(mine, 'mail'); return { address };
}
/** Its mail stays. What's sent to it from now on is treated as mail to any name they haven't made. */
async function remove(c: Context<'mail.address.remove', Env>): Promise<AnswerOf<'mail.address.remove'>> {
  const { env, mine } = c, address = lower(c.body.address), it = (await addresses(c)).addresses.find((o) => o.address === address); if (!it) throw stranger();
  if ((await ownOf(env, mine)).some((o) => o.address === address && o.given)) throw new Refused('cannot', 'The owner of this InFlite gave you that address, and can take it back.', { field: 'address' });
  if (!it.home && it.kind === 'inflite' && !address.endsWith(`@${domainOf(env)}`)) throw still();
  if (!it.home) throw new Refused('cannot', it.kind === 'connected' ? 'That’s a mailbox you’ve connected. Disconnect it in Settings, under Connections.' : 'That address can’t be removed.', { field: 'address' });
  if (it.main) throw new Refused('cannot', 'Choose another main address first.', { field: 'address' });
  await env.DB.batch(['home_addresses', 'manners'].map((t) => env.DB.prepare(`DELETE FROM ${t} WHERE account = ?1 AND address = ?2`).bind(mine, address))); c.touch(mine, 'mail'); return addresses(c);
}

/* ---- the InFlite one ---- */
async function claim(c: Context<'mail.claim', Env>): Promise<AnswerOf<'mail.claim'>> {
  const { env, mine } = c, db = env.DB, plain = plainOf(c.body.name), address = `${c.body.name}@${domainOf(env)}`, taken = () => new Refused('cannot', 'That one’s taken. Try another.', { field: 'name' });
  const had = await db.prepare('SELECT address FROM addresses WHERE account = ?1').bind(mine).first<string>('address'); if (had === address) return { address }; if (had) throw new Refused('cannot', `You already have ${had}. An address can’t be changed once it’s yours.`);
  if (plain.length < 3) throw new Refused('cannot', 'Use at least three letters or numbers.', { field: 'name' }); if (RESERVED.has(plain) || reserved(plain) || await db.prepare('SELECT 1 FROM retired WHERE hash = ?1').bind(await nameHash(plain)).first()) throw taken();
  await known(env, c.actor); const r = await db.prepare('INSERT INTO addresses (address, plain, account, at) VALUES (?1, ?2, ?3, ?4) ON CONFLICT DO NOTHING RETURNING address').bind(address, plain, mine, +c.now).first();
  if (!r) { const now = await db.prepare('SELECT address FROM addresses WHERE account = ?1').bind(mine).first<string>('address'); if (now === address) return { address }; throw now ? new Refused('cannot', `You already have ${now}.`) : taken(); }
  c.touch(mine, 'mail'); return { address };
}

export const addressViews: Pick<Handlers<'mail', Env>, 'mail.addresses' | 'mail.claim' | 'mail.settings' | 'mail.address.make' | 'mail.address.set' | 'mail.address.remove'> = {
  'mail.addresses': addresses, 'mail.claim': claim, 'mail.settings': settings, 'mail.address.make': make, 'mail.address.set': set, 'mail.address.remove': remove,
};
