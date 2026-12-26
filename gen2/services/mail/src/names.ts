// InFlite addresses: who can choose one and when, and which names are nobody's to have.
import { hashText } from '@inflite/server';
import { domainOf, lower, parsed, type Env } from './env.ts';

// Nobody's to have: they'd be taken for InFlite itself, or mail servers and certificate makers write to them.
export const RESERVED = new Set('abuse account accounts admin administrator alert alerts all anonymous api billing bounce bounces calendar contact daemon dmarc everyone feedback ftp george guest hello help helpdesk hostmaster info inflite inflitesupport it legal localhost mail mailer mailerdaemon marketing me nobody noc noreply donotreply notification notifications office official owner payments postmaster press privacy recovery reply root sales security service settings signin sso ssladmin ssladministrator sslwebmaster staff status support sysadmin system team test trust undisclosedrecipients unsubscribe usenet user uucp verify verification webmaster welcome www'.split(' '));
export const reserved = (plain: string) => /^(inflite|postmaster|noreply|support)/.test(plain);
/** Kept whatever else is turned away: they're where a domain's owner is told that something's wrong with it. */
export const KEPT = new Set(['postmaster', 'abuse']);

/** Letters and digits alone: dots and dashes don't make another name, and what comes after a plus is for the person to use. */
export const plainOf = (local: string) => lower(local).replace(/\+.*$/, '').replace(/[._-]/g, '');
export const nameHash = (plain: string) => hashText(`inflite mail address\n${plain}`);
/** It's at today's domain, as SQL. One from before the domain changed never had mail: its row is kept, and counts for nothing. */
export const worksAt = (domain: string, address = 'address') => `substr(${address}, -length(${domain}) - 1) = '@' || ${domain}`;
/** One domain, two kinds of holder: InFlite addresses are at the owner's own domain, where every other name is the owner's. */
export const shared = (env: Env) => lower(env.HOME_DOMAIN) === domainOf(env);
/** (as SQL) Mail to `d` is known to come straight here. Until then the first generation has whatever's sent to it. */
export const STRAIGHT = (d: string) => `EXISTS (SELECT 1 FROM domains d JOIN crossings c ON c.account = d.account AND c.area = 'mail' AND c.state = 'on' AND c.direct IS NOT NULL WHERE d.domain = ${d})`;
/** Why nobody can choose an address yet, in words for the owner; null once they can. */
export async function waits(env: Env): Promise<string | null> {
  if (!shared(env)) return null; const domain = domainOf(env), r = await env.DB.prepare("SELECT c.state, c.direct FROM domains d LEFT JOIN crossings c ON c.account = d.account AND c.area = 'mail' WHERE d.domain = ?1").bind(domain).first<{ state: string | null; direct: number | null }>();
  // (where it's moved from is only there to press once their mail may move, so it isn't sent for before it's begun)
  return r?.state !== 'on' ? `Mail to ${domain} still goes to the older InFlite${r?.state ? ', until you’ve moved your own mail here. That’s in Settings, From the older InFlite' : ''}.` : r.direct === null ? `Mail to ${domain} still goes to the older InFlite first. It has to come straight here, by the rule in Cloudflare.` : null;
}

const flat = (x: string) => `replace(replace(replace(${x}, '.', ''), '-', ''), '_', '')`;
/** Whether a name can't be this person's: it's kept, or somebody's, or was, or the owner has it, has used it or has had mail at it. Nobody's told which. */
export async function taken(env: Env, plain: string, account: string): Promise<boolean> {
  if (RESERVED.has(plain) || KEPT.has(plain) || reserved(plain)) return true; const domain = domainOf(env), db = env.DB;
  if (await db.prepare(`SELECT 1 FROM retired WHERE hash IN (?3, ?4) UNION ALL SELECT 1 FROM addresses WHERE plain = ?1 AND account <> ?2 UNION ALL SELECT 1 FROM former WHERE plain = ?1 AND account <> ?2 LIMIT 1`).bind(plain, account, await nameHash(plain), await nameHash(`${plain}@${domain}`)).first()) return true;
  if (!shared(env)) return false; const at = `${plain}@${plainOf(domain)}`, owner = await db.prepare(`SELECT d.account, EXISTS (SELECT 1 FROM met WHERE plain = ?2) OR EXISTS (SELECT 1 FROM home_addresses WHERE domain = ?1 AND ${flat('address')} = ?3) OR EXISTS (SELECT 1 FROM manners WHERE account = d.account AND ${flat('address')} = ?3) AS theirs FROM domains d WHERE d.domain = ?1`).bind(domain, plain, at).first<{ account: string; theirs: number }>();
  // (whoever wrote to it meant the owner, and more may come)
  return !owner || !!owner.theirs || !!await db.prepare(`SELECT 1 FROM messages WHERE account = ?1 AND (${flat('came')} = ?2 OR ${flat('from_address')} = ?2 OR instr(${flat('also')}, '"' || ?2 || '"') > 0 OR instr(${flat('people')}, ' ' || ?2 || ' ') > 0 OR instr(${flat('people')}, ' ' || ?3 || '+') > 0) LIMIT 1`).bind(owner.account, at, plain).first();
}
/** Keeps the names the owner had mail at, or used, as the mail that says so goes for good (called before its rows are deleted). */
export async function remembered(env: Env, account: string, going: { came: string | null; also: string | null; from_address: string; people: string }[]): Promise<D1PreparedStatement[]> {
  const db = env.DB, domain = domainOf(env); if (!await db.prepare('SELECT 1 FROM domains WHERE account = ?1 AND domain = ?2').bind(account, domain).first()) return [];
  const names = new Set(going.flatMap((m) => [m.came ?? '', ...parsed<string[]>(m.also, []), m.from_address, ...m.people.split(' ')]).filter((a) => lower(a).endsWith(`@${domain}`)).map((a) => plainOf(a.slice(0, a.lastIndexOf('@')))));
  return names.size ? [db.prepare('INSERT INTO met (plain) SELECT value FROM json_each(?1) WHERE true ON CONFLICT DO NOTHING').bind(JSON.stringify([...names]))] : [];
}
/** Names someone may like, from their own: `first` is one they chose before. Not yet looked up. */
export function ideas(name: string, first?: string | null): string[] {
  const w = lower(name.normalize('NFD').replace(/[\u0300-\u036f]/g, '')).replace(/['’]/g, '').split(/[^a-z0-9]+/).filter(Boolean), a = w[0] ?? '', z = w.length > 1 ? w.at(-1)! : '';
  return [...new Set([first ?? '', a, ...z ? [`${a}.${z}`, `${a[0]}.${z}`, `${a}.${z[0]}`, `${z}.${a}`] : [], ...[2, 3, 4].map((n) => `${a}${z && `.${z}`}${n}`)])].filter((x) => CHOSEN.test(x) && plainOf(x).length >= 3);
}
/** Three to thirty letters, numbers, dots or dashes. */
export const CHOSEN = /^[a-z0-9](?:[a-z0-9.-]{1,28}[a-z0-9])$/;
