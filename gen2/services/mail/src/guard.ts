// What's worth knowing of a message before it's trusted: whether whoever it's from is new, whether they've borrowed a name,
// and where its links really go. It's worked out here, as it comes, and nothing of it leaves InFlite.
import { writesTo } from './senders.ts';
import { DAY, lower, type Env } from './env.ts';
import type { Letter } from './read.ts';
import type { What } from './files.ts';
import { inWords } from './plainer.ts';

/** `namesake`: someone new with the name of someone they know, at another address. It's said, and nothing's kept from them for it. */
export interface Wary { is: 'borrowed' | 'alike' | 'pressing' | 'unproved' | 'file' | 'namesake'; /** the name or address it isn't */ who?: string; links?: { says: string; to: string }[] }
export interface Regard { known: boolean; wary: Wary | null; /** so plainly a scam that it's kept out */ out: boolean }

/* ---- addresses ---- */
const SECOND = new Set('co com org net gov ac ltd plc me sch edu'.split(' ')), hostOf = (address: string) => lower(address.split('@').at(-1));
/** The part of an address on the web that somebody had to register. */
export function siteOf(host: string): string { const p = lower(host).replace(/\.$/, '').split('.'); return p.slice(p.length > 2 && p.at(-1)!.length === 2 && SECOND.has(p.at(-2)!) ? -3 : -2).join('.'); }
/** Where anyone can have an address, so its name says nothing of who they are. */
const ANYONES = new Set('gmail.com googlemail.com outlook.com hotmail.com hotmail.co.uk live.com live.co.uk msn.com yahoo.com yahoo.co.uk ymail.com icloud.com me.com mac.com aol.com proton.me protonmail.com pm.me gmx.com gmx.net mail.com zoho.com fastmail.com btinternet.com sky.com virginmedia.com ntlworld.com talktalk.net tiscali.co.uk'.split(' '));
/** Those whose names are borrowed most, and where they really write from. */
const FIRMS: [name: string, sites: string][] = [['Royal Mail', 'royalmail.com royalmail.co.uk'], ['Parcelforce', 'parcelforce.co.uk parcelforce.com royalmail.com'], ['Post Office', 'postoffice.co.uk'], ['DPD', 'dpd.co.uk dpd.com dpdlocal.co.uk dpdgroup.co.uk dpdgroup.com'], ['Evri', 'evri.com myhermes.co.uk hermes-europe.co.uk'], ['DHL', 'dhl.com dhl.co.uk dhl.de dhlparcel.co.uk'], ['UPS', 'ups.com'], ['FedEx', 'fedex.com'], ['Yodel', 'yodel.co.uk'],
  ['HMRC', 'gov.uk'], ['HM Revenue & Customs', 'gov.uk'], ['HM Revenue and Customs', 'gov.uk'], ['GOV.UK', 'gov.uk'], ['DVLA', 'gov.uk'], ['NHS', 'nhs.uk nhs.net gov.uk'], ['TV Licensing', 'tvlicensing.co.uk'],
  ['Amazon', 'amazon.com amazon.co.uk amazon.de amazon.fr amazon.es amazon.it amazon.ie'], ['Apple', 'apple.com icloud.com'], ['iCloud', 'apple.com icloud.com'], ['Microsoft', 'microsoft.com microsoftonline.com office.com office365.com outlook.com live.com windows.com'], ['Outlook', 'microsoft.com outlook.com'], ['Google', 'google.com youtube.com google.co.uk'], ['Netflix', 'netflix.com'], ['Spotify', 'spotify.com'], ['Facebook', 'facebook.com facebookmail.com meta.com metamail.com'], ['Instagram', 'instagram.com facebookmail.com meta.com metamail.com'], ['WhatsApp', 'whatsapp.com meta.com metamail.com'], ['LinkedIn', 'linkedin.com'], ['eBay', 'ebay.com ebay.co.uk'], ['DocuSign', 'docusign.com docusign.net'], ['Dropbox', 'dropbox.com dropboxmail.com'],
  ['PayPal', 'paypal.com paypal.co.uk'], ['Barclays', 'barclays.co.uk barclays.com barclaycard.co.uk'], ['Barclaycard', 'barclaycard.co.uk barclays.co.uk'], ['HSBC', 'hsbc.co.uk hsbc.com'], ['Lloyds', 'lloydsbank.co.uk lloydsbank.com lloydsbanking.com lloydsbankinggroup.com'], ['Halifax', 'halifax.co.uk'], ['NatWest', 'natwest.com'], ['Santander', 'santander.co.uk santander.com'], ['Nationwide', 'nationwide.co.uk'], ['TSB', 'tsb.co.uk'], ['Monzo', 'monzo.com'], ['Starling', 'starlingbank.com'], ['Revolut', 'revolut.com'], ['Coinbase', 'coinbase.com'], ['Binance', 'binance.com'], ['Vodafone', 'vodafone.co.uk vodafone.com'], ['Octopus Energy', 'octopus.energy octoenergy.com'], ['British Gas', 'britishgas.co.uk'], ['InFlite', 'inflite.ai']];
const isAt = (host: string, sites: string) => sites.split(' ').some((s) => host === s || host.endsWith(`.${s}`));
const OFFICE = /^(?: (?:bank|delivery|deliveries|support|team|security|customer|service|services|centre|center|billing|account|accounts|alert|alerts|parcel|parcels|tracking|notification|notifications|notice|refund|refunds|tax|uk|help|desk|online|info|update|updates|payment|payments|card|verification|prime|id|store|pay|rewards?|wallet))*$/;

/* ---- letters made to look like others ---- */
const LOOKS: Record<string, string> = Object.fromEntries([...'аaеeоoрpсcхxуyіiјjѕsԁdһhӏlкkмmтtвbнhαaοoρpνvιiκkτtυu'].reduce<[string, string][]>((all, c, i, s) => i % 2 ? all : [...all, [c, s[i + 1]!]], []));
/** Words as they look, whatever letters they're written in. */
const looks = (s: string) => lower(s.normalize('NFKC')).replace(/[\u00ad\u200b-\u200f\u2060-\u2064\u2066-\u2069\ufeff]/g, '').replace(/[^\0-\u007f]/g, (c) => LOOKS[c] ?? c);
/** A name as it's seen at a glance: “paypa1” is “paypal”, and “rn” an “m”. */
const glance = (s: string) => looks(s).replace(/0/g, 'o').replace(/[1|]/g, 'l').replace(/5/g, 's').replace(/3/g, 'e').replace(/rn/g, 'm').replace(/vv/g, 'w').replace(/-/g, '');
/** Whether one is the other with a single letter put in, left out, changed or swapped with its neighbour. */
export function near(a: string, b: string): boolean {
  if (a === b || Math.abs(a.length - b.length) > 1) return a === b; let i = 0; while (i < a.length && a[i] === b[i]) i++; let j = 0; while (j < Math.min(a.length, b.length) - i && a.at(-1 - j) === b.at(-1 - j)) j++;
  const x = a.slice(i, a.length - j), y = b.slice(i, b.length - j); return (x.length <= 1 && y.length <= 1) || (x.length === 2 && y.length === 2 && x[0] === y[1] && x[1] === y[0]);
}
const main = (site: string) => site.split('.')[0]!;
/** The site this one was made to be taken for, if it was. */
export function alikeTo(host: string, theirs: string[]): string | null {
  const site = siteOf(host), name = main(site), seen = glance(name); if (theirs.includes(site) || FIRMS.some(([, s]) => isAt(host, s))) return null;
  for (const s of [...FIRMS.flatMap(([, sites]) => sites.split(' ')), ...theirs]) { const n = main(s); if (n.length >= 5 && n !== name && glance(n) === seen || n.length >= 8 && near(seen, glance(n)) && n !== name) return s; }
  return null;
}

/* ---- what it asks for ---- */
const ASKS: [RegExp, number][] = [[/\b(?:pay|settle)\b[^.!?\n]{0,60}[£$€]\s?\d|\b(?:customs|delivery|redelivery|shipping|release|handling) (?:fee|charge)\b|\b(?:unpaid|outstanding|overdue)\b[^.!?\n]{0,40}\b(?:fee|charge|toll|fine|tax)\b/, 2],
  [/\b(?:verify|confirm|update|validate|unlock|restore|reactivate)\b[^.!?\n]{0,40}\b(?:account|identity|password|payment|billing|bank|card|wallet)\b|\baccount\b[^.!?\n]{0,30}\b(?:suspended|locked|limited|restricted|on hold|deactivated)\b|\bpassword\b[^.!?\n]{0,20}\bexpir|\bmailbox (?:is )?(?:almost )?full\b/, 2],
  [/\bwithin \d+ ?(?:hours|hrs)\b|\btoday or\b|\bimmediately\b|\burgent\b|\bfinal (?:notice|warning|reminder)\b|\bact now\b|\bwill be (?:returned|closed|suspended|terminated|cancelled|deleted)\b/, 1],
  [/\bgift cards?\b[^.!?\n]{0,80}\b(?:codes?|buy|purchase|urgent)|\b(?:seed|recovery) phrase\b|\bnew bank details\b|\bbank details have changed\b|\byou(?:'ve| have) won\b|\bnext of kin\b|\bmillion (?:dollars|pounds|usd|euros)\b|\b(?:bitcoin|btc)\b[^.!?\n]{0,60}\b(?:send|transfer|wallet)|\b(?:recorded|filmed) you\b/, 3]];
export const asking = (words: string) => ASKS.reduce((n, [is, w]) => is.test(words) ? n + w : n, 0);
/** Written in letters from two alphabets at once, which nobody does but to get past a check. */
const muddled = (s: string) => (s.match(/[a-z][\u0370-\u03ff\u0400-\u04ff]|[\u0370-\u03ff\u0400-\u04ff][a-z]/gi)?.length ?? 0) >= 3;

/* ---- where its links go ---- */
export interface Link { says: string; to: string; /** what it says is one address on the web, and it goes to another */ elsewhere: boolean; odd: boolean }
const SHORT = new Set('bit.ly tinyurl.com t.ly is.gd ow.ly rb.gy cutt.ly shorturl.at tiny.cc rebrand.ly'.split(' ')), WEB = /\b((?:[a-z0-9-]{1,63}\.){1,5}[a-z]{2,24})\b/i;
const linkOf = (href: string, says: string): Link | null => {
  let u: URL; try { u = new URL(href.trim()); } catch { return null; } if (!/^https?:$/.test(u.protocol)) return null; const to = u.hostname, shown = WEB.exec(says)?.[1];
  return { says, to, elsewhere: !!shown && /^\s*(?:https?:\/\/)?\S+\s*$/i.test(says) && siteOf(shown) !== siteOf(to), odd: !!u.username || /^[\d.]+$|^\[/.test(to) || /(?:^|\.)xn--/.test(to) || SHORT.has(to) };
};
/** Its links, in order: the first hundred, and each read no further than it needs to be. */
export function linksIn(html: string, text: string): Link[] {
  const out: Link[] = [], page = html.slice(0, 500_000), low = page.toLowerCase();
  for (let at = low.indexOf('<a'), n = 0; at >= 0 && n < 100; at = low.indexOf('<a', at + 2), n++) {
    if (!/\s/.test(page[at + 2] ?? '')) continue; const ends = page.indexOf('>', at); if (ends < 0) break; const href = /\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/i.exec(page.slice(at, Math.min(ends + 1, at + 4000))); if (!href) continue;
    const shut = low.indexOf('</a', ends), says = inWords(page.slice(ends + 1, Math.min(shut < 0 ? ends + 1 : shut, ends + 2000))).replace(/\s+/g, ' ').trim().slice(0, 120), l = linkOf((href[1] ?? href[2] ?? href[3])!.replace(/&amp;/gi, '&'), says); if (l) out.push(l);
  }
  if (!out.length) for (const m of text.slice(0, 100_000).matchAll(/\bhttps?:\/\/[^\s<>"“”)]{4,2000}/gi)) { const l = linkOf(m[0], ''); if (l) out.push(l); if (out.length >= 100) break; }
  return out;
}

/* ---- all of it together ---- */
/** What's to be said of a message from someone who isn't known, or that couldn't be proved. `theirs`: the sites of those they write to. */
export function weigh(l: Pick<Letter, 'from' | 'subject' | 'text' | 'html' | 'bulk' | 'proof'>, files: What[], o: { theirs: string[]; /** how many at the same place have been put in Spam */ spam: number }): { wary: Wary | null; score: number } {
  const host = hostOf(l.from.address), name = looks(l.from.name).replace(/[^\p{L}\p{N}.& ]+/gu, ' ').replace(/\s+/g, ' ').trim(), false_ = l.proof.from === 'false', links = linksIn(l.html, l.text);
  const official = !false_ && FIRMS.some(([, s]) => isAt(host, s)), body = `${l.subject}\n${(l.text.trim() ? l.text : inWords(l.html.slice(0, 200_000))).slice(0, 20_000)}`, words = looks(body), asks = asking(words);
  const firm = official ? undefined : FIRMS.find(([n, s]) => { const f = lower(n); return name.startsWith(f) && OFFICE.test(name.slice(f.length)) && !isAt(host, s); }), like = official ? null : alikeTo(host, o.theirs), part = official ? undefined : FIRMS.find(([, s]) => main(siteOf(host)).split('-').length > 1 && s.split(' ').some((x) => main(x).length >= 3 && main(siteOf(host)).split('-').includes(main(x))));
  // (a name that's an address on the web, or somebody else's email address, is there to be taken for where it's from)
  const named = !official && WEB.exec(l.from.name)?.[1], posing = named && /@|^www\.|\.(?:com|uk|org|net|gov)$/i.test(l.from.name) && siteOf(named) !== siteOf(host) ? named : undefined;
  const away = links.some((x) => x.elsewhere && siteOf(x.to) !== siteOf(host)), odd = links.some((x) => x.odd), bad = files.some((w) => w === 'program' || w === 'unlike'), page = files.includes('page'), mixed = muddled(body) || muddled(l.from.name);
  const borrowed = firm && (asks > 0 || bad || page || away) ? firm[0] : posing && (asks > 0 || away || bad) ? posing : part && asks > 1 ? part[0] : null;
  const score = (borrowed ? 4 : 0) + (like ? 4 : 0) + (away && !l.bulk ? 2 : 0) + (odd && asks ? 2 : 0) + Math.min(asks, 4) + (false_ ? 3 : 0) + (bad ? 4 : 0) + (page && asks ? 3 : 0) + (mixed ? 3 : 0) + (o.spam ? 3 : 0);
  const sign = borrowed || like || bad || false_ || mixed || (asks > 2 && (away || odd || page)); if (!sign || score < 5 || (official && !bad)) return { wary: null, score: 0 };
  const is = borrowed ? 'borrowed' : like ? 'alike' : false_ ? 'unproved' : asks > 2 || mixed ? 'pressing' : 'file', seen = new Set<string>();
  return { score, wary: { is, ...(borrowed ?? like ? { who: (borrowed ?? like)! } : {}), links: links.filter((x) => !seen.has(`${x.says} ${x.to}`) && seen.add(`${x.says} ${x.to}`)).slice(0, 12).map(({ says, to }) => ({ says, to })) } };
}

/** Somebody they've written to, let in, decided about, or had mail from that nothing was wrong with; or at the same place as somebody they write to. */
async function isKnown(env: Env, account: string, address: string, id: string): Promise<boolean> {
  const host = hostOf(address); if (await writesTo(env.DB, account, address)) return true;
  return !!await env.DB.prepare(`SELECT 1 WHERE EXISTS (SELECT 1 FROM senders WHERE account = ?1 AND address = ?2 AND (known = 1 OR sort IS NOT NULL OR pictures = 1))
    OR EXISTS (SELECT 1 FROM messages m INDEXED BY messages_sender JOIN threads t ON t.account = m.account AND t.id = m.thread WHERE m.account = ?1 AND m.from_address = ?2 AND m.state = 'received' AND m.id <> ?3 AND m.doubt = 0 AND m.stranger = 0 AND m.wary IS NULL AND t.box NOT IN ('spam', 'bin'))
    OR (?4 <> '' AND EXISTS (SELECT 1 FROM senders WHERE account = ?1 AND used > 0 AND substr(address, instr(address, '@') + 1) = ?4))`).bind(account, address, id, ANYONES.has(host) ? '' : host).first();
}
/** What's to be thought of one that's just come. Someone they know is taken at their word, once it's proved to be them. */
export async function regard(env: Env, a: { account: string; id: string }, l: Letter, files: What[]): Promise<Regard> {
  const { account, id } = a, address = l.from.address, host = hostOf(address), sure = l.proof.from !== 'false', known = await isKnown(env, account, address, id); if (known && sure) return { known, wary: null, out: false };
  const db = env.DB, [sites, spam] = await Promise.all([db.prepare('SELECT DISTINCT substr(address, instr(address, \'@\') + 1) AS host FROM senders WHERE account = ?1 AND used > 0 LIMIT 500').bind(account).all<{ host: string }>(), ANYONES.has(host) ? 0 : db.prepare("SELECT count(*) AS n FROM unwanted WHERE account = ?1 AND substr(address, instr(address, '@') + 1) = ?2").bind(account, host).first<number>('n')]);
  const { wary, score } = weigh(l, files, { theirs: [...new Set(sites.results.map((r) => siteOf(r.host)).filter((s) => !ANYONES.has(s)))], spam: spam ?? 0 }); if (wary) return { known, wary, out: score >= 8 };
  const name = lower(l.from.name).trim(), same = sure && name.includes(' ') ? await db.prepare("SELECT name FROM senders WHERE account = ?1 AND used > 0 AND lower(name) = ?2 AND address <> ?3 LIMIT 1").bind(account, name, address).first<string>('name') : null;
  return { known, wary: same ? { is: 'namesake', who: same } : null, out: false };
}

/* ---- someone new ---- */
/** Nobody's own address: what comes from it is a receipt, a code or a notice, and it isn't made to wait. */
const OFFICES = /^(?:no-?_?reply|do-?not-?reply|donotreply|notifications?|notify|alerts?|accounts?|billing|receipts?|orders?|bookings?|reservations?|tickets?|deliver(?:y|ies)|tracking|support|service|services|security|verify|verification|updates?|news|newsletter|mailer|system|automated|payments?|invoices?)(?:[+._-].*)?$/i;
const CODE = /\b(?:code|passcode|one-time|otp|verification|sign[- ]?in|log[- ]?in)\b/i, DIGITS = /(?<![\d£$€.,-])\d{4,8}(?![\d.,-]\d)/;
export const isCode = (l: Pick<Letter, 'subject' | 'text'>) => { const s = `${l.subject}\n${l.text.slice(0, 3000)}`; return CODE.test(s) && DIGITS.test(s); };
/** Whether it's a person who hasn't written before, whose mail goes with the others who are new. */
export const isNew = (l: Letter, o: { known: boolean; now: number; news: boolean; found: boolean; seen: boolean }) => !o.known && !o.news && !o.found && !o.seen && !l.auto && !l.bulk && l.proof.from !== 'false' && !!l.from.address && l.at > o.now - 2 * DAY && !OFFICES.test(l.from.address.split('@')[0]!) && !isCode(l);
