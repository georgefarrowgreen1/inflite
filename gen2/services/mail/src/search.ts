// What someone typed to find mail: words, and words that say where to look (from:priya, has:file, before:1 June). All of it
// has to be true of one message, so from:priya boiler is what Priya wrote about the boiler. One that isn't known is only a word.
import { iso } from '@inflite/server';
import { okZone, zoneParts, zonedMs } from '../reader/spot.js';
import { lower, type Env } from './env.ts';

type Has = 'file' | 'image' | 'pdf' | 'video';
/** A `word` may be only the start of one; a `phrase` was in quotes, and is just as it's written. */
type Term = { is: 'word' | 'phrase' | 'from' | 'to' | 'file'; say: string } | { is: 'has'; what: Has } | { is: 'before' | 'after'; at: number } | { is: 'unread' | 'flagged' | 'done' } | { is: 'in'; box: 'bin' | 'spam' };
/** Words as the index has them: small, with no accents, and cut wherever there's anything but a letter or a number. */
const wordsIn = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().match(/[\p{L}\p{N}\p{Co}]+/gu) ?? [], sayable = (s: string) => /[\p{L}\p{N}]/u.test(s);

/* ---- a day, in words ---- */
const MONTHS = 'january february march april may june july august september october november december'.split(' '), WEEK = 'monday tuesday wednesday thursday friday saturday sunday'.split(' ');
const named = (all: string[], s: string) => s.length < 3 ? -1 : all.findIndex((x) => x.startsWith(s) || (s === 'sept' && x === 'september') || (/^(tues|weds|thur|thurs)$/.test(s) && x.startsWith(s.slice(0, 3))));
/** When that day, month or year began, where they are. One without its year is the last there's been, since mail is from the past. Null: it isn't a day. */
export function dayOf(text: string, zone: string, now: number): number | null {
  const s = lower(text).replace(/[,’']/g, ' ').replace(/\b(\d{1,2})(?:st|nd|rd|th)\b/g, '$1').replace(/\b(?:the|of|on)\b/g, ' ').replace(/\s+/g, ' ').trim(), t = zoneParts(now, zone), at = (y: number, mo: number, d: number) => zonedMs(y, mo, d, 0, 0, 0, zone);
  const real = (y: number, mo: number, d: number) => { const x = new Date(Date.UTC(y, mo - 1, d)); return y >= 1970 && y < 2200 && x.getUTCMonth() === mo - 1 && x.getUTCDate() === d; }, year = (y: string) => Number(y) + (y.length < 3 ? 2000 : 0);
  // (29 February may be some years ago)
  const on = (d: number, mo: number, y?: string): number | null => { if (y !== undefined) return real(year(y), mo, d) ? at(year(y), mo, d) : null; for (let n = t.y; n > t.y - 9; n--) if (real(n, mo, d) && at(n, mo, d) <= now) return at(n, mo, d); return null; };
  let m: RegExpExecArray | null; const back = (d: number) => at(t.y, t.mo, t.d - d), today = (new Date(Date.UTC(t.y, t.mo - 1, t.d)).getUTCDay() + 6) % 7;
  if (s === 'today') return back(0); if (s === 'yesterday') return back(1);
  if ((m = /^(\d{4})(?:-(\d{1,2})(?:-(\d{1,2}))?)?$/.exec(s))) return on(Number(m[3] ?? 1), Number(m[2] ?? 1), m[1]);
  if ((m = /^(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{4}|\d\d))?$/.exec(s))) return on(Number(m[1]), Number(m[2]), m[3]);
  if ((m = /^(this|last) (week|month|year)$/.exec(s))) { const n = Number(m[1] === 'last'); return m[2] === 'week' ? back(today + 7 * n) : m[2] === 'month' ? at(t.y, t.mo - n, 1) : at(t.y - n, 1, 1); }
  if ((m = /^(\d{1,3}|an?|one) (day|week|month|year)s? ago$/.exec(s))) { const n = Number(m[1]) || 1; return m[2] === 'day' ? back(n) : m[2] === 'week' ? back(7 * n) : m[2] === 'month' ? at(t.y, t.mo - n, Math.min(t.d, new Date(Date.UTC(t.y, t.mo - n, 0)).getUTCDate())) : at(t.y - n, t.mo, t.d); }
  if ((m = /^(last )?([a-z]+)$/.exec(s)) && named(WEEK, m[2]!) >= 0) { const ago = (today - named(WEEK, m[2]!) + 7) % 7; return back(m[1] && !ago ? 7 : ago); }
  if ((m = /^(?:(\d{1,2}) )?([a-z]+)(?: (\d{1,2}))?(?: (\d{4}))?$/.exec(s)) && !(m[1] && m[3])) { const mo = named(MONTHS, m[2]!); return mo < 0 ? null : on(Number(m[1] ?? m[3] ?? 1), mo + 1, m[4]); }
  return null;
}

/* ---- what was typed ---- */
const HAS: Record<string, Has> = { file: 'file', files: 'file', attachment: 'file', attachments: 'file', image: 'image', images: 'image', photo: 'image', photos: 'image', picture: 'image', pictures: 'image', pdf: 'pdf', pdfs: 'pdf', video: 'video', videos: 'video' };
const IS: Record<string, 'unread' | 'flagged' | 'done'> = { unread: 'unread', flagged: 'flagged', starred: 'flagged', done: 'done' }, IN: Record<string, 'bin' | 'spam'> = { bin: 'bin', trash: 'bin', spam: 'spam' };
const own = <T>(o: Record<string, T>, k: string): T | undefined => Object.hasOwn(o, k) ? o[k] : undefined;
export function termsOf(q: string, zone: string, now: number): Term[] {
  const all = q.replace(/\0/g, ' ').replace(/[“”]/g, '"').match(/[a-z]+:"[^"]*"|"[^"]*"|\S+/gi) ?? [], out: Term[] = [];
  for (let i = 0; i < all.length && out.length < 12; i++) {
    const m = /^([a-z]+):(.*)$/i.exec(all[i]!), what = lower(m?.[1]), given = (m?.[2] ?? '').replaceAll('"', ' ').trim(), small = lower(given);
    if (what === 'before' || what === 'after') {
      // (the longest that's a day: “before:1 June 2025” is one, though it's three words)
      const n = /"/.test(m![2]!) ? 1 : [4, 3, 2, 1].find((k) => i + k <= all.length && dayOf([given, ...all.slice(i + 1, i + k)].join(' '), zone, now) !== null) ?? 1, at = dayOf([given, ...all.slice(i + 1, i + n)].join(' '), zone, now);
      if (at !== null) { out.push({ is: what, at }); i += n - 1; continue; }
    }
    // (still being typed: there's nothing to look for yet)
    if (m && !given && /^(?:from|to|file|has|is|in|before|after)$/.test(what)) continue;
    if ((what === 'from' || what === 'to' || what === 'file') && sayable(given)) { out.push({ is: what, say: given }); continue; }
    const has = what === 'has' ? own(HAS, small) : undefined, is = what === 'is' ? own(IS, small) : undefined, box = what === 'in' ? own(IN, small) : undefined;
    if (has) out.push({ is: 'has', what: has }); else if (is) out.push({ is }); else if (box) out.push({ is: 'in', box });
    else { const phrase = /^".*"$/s.test(all[i]!); for (const say of all[i]!.split('"')) if (sayable(say)) out.push({ is: phrase ? 'phrase' : 'word', say }); }
  }
  return out;
}

/** The same, as the first generation's Mail reads it. Null: there's nothing there it could be. */
export function forOlder(q: string, zone: string, now: number): string | null {
  const all = termsOf(q, zone, now); if (!all.length || all.some((t) => t.is === 'in' && t.box === 'spam')) return null;
  return all.map((t) => t.is === 'word' ? t.say : t.is === 'phrase' ? `"${t.say}"` : t.is === 'has' ? `has:${t.what}` : t.is === 'in' ? 'in:trash' : t.is === 'before' || t.is === 'after' ? `${t.is}:${iso(t.at)}` : 'say' in t ? `${t.is}:"${t.say}"` : `is:${t.is}`).join(' ');
}

/* ---- where it is ---- */
const quoted = (s: string) => `"${s.replaceAll('"', ' ').slice(0, 100)}"`, WORDS = '{people subject body}';
/** For the index of words: only this person's, and each may be only the start of one. */
const begins = (account: string, where: string, all: string[]) => [`who : "${account}"`, ...all.map((w) => `${where} : ${w}`)].join(' AND ');
/** Files by their message. (Named, as THREADED is in ./store.ts) */
const FILED = 'INDEXED BY files_message';
/** One of a message's own files, not a picture set in its words. (A photo can be sent as a file and be named inside its message all the same: then every file it has counts as one) */
const file = (is: string) => `EXISTS (SELECT 1 FROM files f ${FILED} WHERE f.account = m.account AND f.message = m.id AND ${is} AND (f.cid IS NULL OR f.mime NOT LIKE 'image/%' OR m.files >= (SELECT count(*) FROM files g ${FILED} WHERE g.account = m.account AND g.message = m.id)))`;
const KINDS: Record<Has, string> = { file: 'm.files > 0', image: file("f.mime LIKE 'image/%'"), pdf: file("(f.mime = 'application/pdf' OR f.name LIKE '%.pdf')"), video: file("f.mime LIKE 'video/%'") };
/** Addresses cut into words, as `wordsIn` does: each may be only the start of one. */
const split = (sql: string) => `' ' || ${[...'@.-_+",['].reduce((x, c) => `replace(${x}, '${c}', ' ')`, sql)}`;
const MOST = 5000;

/** `where`: what has to be true of a conversation `t`, or of a draft `m`. `box`: it's to be looked for there, whichever list it was typed in. */
export interface Sought { where: string[]; box: 'bin' | 'spam' | null }
/** What was typed, as a question for the database. `use` binds a value; ?1 is the account. Null: nothing was asked, or nothing can be it. (A draft isn't in the index: its words are read where they are) */
export async function sought(env: Env, account: string, q: string, use: (x: unknown) => string, drafts = false): Promise<Sought | null> {
  const zone = /:/.test(q) ? await env.DB.prepare('SELECT zone FROM accounts WHERE account = ?1').bind(account).first<string>('zone') : null, terms = termsOf(q, zone && okZone(zone) ? zone : 'Europe/London', Date.now()); if (!terms.length) return null;
  const where: string[] = [], on: string[] = [], words: string[] = [], inside = (match: string) => `m.id IN (SELECT id FROM words WHERE words MATCH ${use(match)})`; let box: Sought['box'] = null;
  // (the index is quick to find a name, whatever its accents, but can't say whether it wrote, was written to or is a file's: those near enough are asked for, and looked at here)
  const near = async (what: string, say: string) => {
    const match = begins(account, 'people', [`${quoted(say)} *`]), want = ` ${wordsIn(say).join(' ')}`, those = drafts ? "messages m WHERE m.account = ?1 AND m.state = 'draft'" : 'words JOIN messages m ON m.account = ?1 AND m.id = words.id WHERE words MATCH ?2';
    const { results } = await env.DB.prepare(`WITH n AS MATERIALIZED (SELECT m.id, m.from_name, m.from_address, m.to_json, m.cc_json, m.bcc_json FROM ${those}) SELECT DISTINCT ${what} LIMIT ${MOST}`).bind(account, ...(drafts ? [] : [match])).all<{ name: string; address: string }>();
    return { match, all: results.filter((r) => ` ${wordsIn(`${r.name} ${r.address}`).join(' ')}`.includes(want)) };
  };
  for (const t of terms) switch (t.is) {
    case 'word': case 'phrase': if (drafts) on.push(`instr(lower(m.subject || ' ' || m.preview || ' ' || m.to_json), ${use(lower(t.say))}) > 0`); else words.push(quoted(t.say) + (t.is === 'word' ? ' *' : '')); break;
    case 'from': { const { all } = await near('from_name AS name, from_address AS address FROM n', t.say); on.push(`(m.from_address, m.from_name) IN (SELECT json_extract(value, '$[0]'), json_extract(value, '$[1]') FROM json_each(${use(JSON.stringify(all.map((p) => [p.address, p.name])))}))`); break; }
    case 'to': {
      // (mail to a list doesn't say it's to you, so the address it came to counts as well)
      const { match, all } = await near("json_extract(p.value, '$.name') AS name, json_extract(p.value, '$.address') AS address FROM (SELECT to_json AS j FROM n UNION ALL SELECT cc_json FROM n UNION ALL SELECT bcc_json FROM n) l, json_each(l.j) p", t.say), those = use(JSON.stringify(all.map((p) => p.address))), came = use(` ${wordsIn(t.say).join(' ')}`);
      const named = ['to', 'cc', 'bcc'].map((x) => `EXISTS (SELECT 1 FROM json_each(m.${x}_json) p WHERE json_extract(p.value, '$.address') IN (SELECT value FROM json_each(${those})))`).join(' OR ');
      on.push(`(${drafts ? `(${named})` : `(${inside(match)} AND (${named}))`} OR instr(${split("coalesce(m.came, '') || ' ' || coalesce(m.also, '')")}, ${came}) > 0)`); break;
    }
    case 'file': { const { all } = await near(`f.name, '' AS address FROM n JOIN files f ${FILED} ON f.account = ?1 AND f.message = n.id`, t.say); on.push(file(`f.name IN (SELECT value FROM json_each(${use(JSON.stringify(all.map((f) => f.name)))}))`)); break; }
    case 'has': on.push(KINDS[t.what]); break;
    case 'before': on.push(`m.at < ${use(t.at)}`); break;
    case 'after': on.push(`m.at >= ${use(t.at)}`); break;
    case 'unread': on.push('m.unread = 1'); break;
    // (what follows is said of a conversation, and a draft isn't in one)
    default: if (drafts) return null; if (t.is === 'in') box = t.box; else where.push(t.is === 'done' ? "t.box = 'archive'" : 't.flag IS NOT NULL');
  }
  if (words.length) on.push(inside(begins(account, WORDS, words)));
  return { where: drafts ? on : on.length ? [...where, `t.id IN (SELECT m.thread FROM messages m WHERE m.account = ?1 AND m.state <> 'draft' AND ${on.join(' AND ')})`] : where, box };
}
/** Everything with one person: written by them, or to them. (Found by the index, near enough; the address itself says) */
export function withOne(account: string, address: string, use: (x: unknown) => string): string | null {
  return sayable(address) ? `t.id IN (SELECT m.thread FROM words JOIN messages m ON m.account = ?1 AND m.id = words.id WHERE words MATCH ${use(begins(account, WORDS, [`${quoted(address)} *`]))} AND instr(m.people, ${use(` ${address} `)}) > 0)` : null;
}
