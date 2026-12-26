// What people tell whoever runs InFlite: a problem, a screen that broke, or a person. It goes to them and nowhere else.
import { Refused } from '@inflite/contract';
import { readRecovery } from '@inflite/crypto/recovery.ts';
import { iso, issueCode, LETTER, newId, scrub } from '@inflite/server';
import { DAY, type C } from './env.ts';
import { accountOf, plain } from './store.ts';

/** How many one person can send in a day. */
const MOST = 30;
/** A recovery key in fours, wherever it begins: it has a character that checks it, so it's known for one whatever letters it happens to have. In capitals it goes even if it's mistyped. */
const FOURS = /(?<![0-9A-Z])(?=((?:[0-9A-Z]{4}[\s\p{Pd}]{1,3}){6}[0-9A-Z]{2})(?![0-9A-Z]))/giu;
const isKey = (x: string) => { if (x === x.toUpperCase()) return true; try { readRecovery(x); return true; } catch { return false; } };
function unkeyed(s: string): string {
  let out = '', from = 0; for (const m of s.matchAll(FOURS)) if (m.index >= from && isKey(m[1]!)) { out += `${s.slice(from, m.index)}<long>`; from = m.index + m[1]!.length; } return out + s.slice(from);
}
/** What was sent, without what could be anybody's: addresses, keys (one written down is in fours) and long numbers, a phone's or a card's. A date is let be. */
export const bare = (s: string, most: number) => unkeyed(scrub(s, most + 60)).replace(/\b(?:[0-9A-Z]{4}[ -]){5,}[0-9A-Z]{2,4}\b/gi, (x) => x.split(/[ -]/).filter((four) => /\d/.test(four) && /[A-Z]/i.test(four)).length > 1 ? '<long>' : x)
  .replace(/(\d{4}-\d\d-\d\d(?:[T ]\d\d:\d\d(?::\d\d(?:\.\d+)?)?Z?)?(?!\d))|\+?\(?\d(?:[ \u00a0().\-/]{0,3}\d){6,}/g, (_, date?: string) => date ?? '<number>').slice(0, most).trim();
/** The path only: what follows ? or # may be a code, or what somebody searched for. */
const pathOf = (page: string) => bare(page.replace(/^[a-z][a-z0-9+.-]*:\/\/[^/?#]*/i, '').replace(/[?#].*$/s, '').replace(/%40/g, '@'), 200);
/** Which part a page is of, for the letter in its code. */
const PART: Record<string, string> = { '': 'day', new: 'day', week: 'day', month: 'day', item: 'day', note: 'library', list: 'library', file: 'library', trip: 'library', space: 'library', bin: 'library', search: 'library', astra: 'fitness', join: 'welcome', signin: 'welcome', recover: 'welcome', undo: 'welcome' };
const partOf = (page: string | null) => { if (page === null) return ''; const one = page.split('/')[1] ?? ''; return Object.hasOwn(PART, one) ? PART[one]! : Object.hasOwn(LETTER, one) ? one : ''; };
/** What a browser says it is: enough to look on one like it, and no more. */
function deviceOf(agent: string): string | null {
  const on = /iPhone/.test(agent) ? 'iPhone' : /iPad/.test(agent) ? 'iPad' : /Android/.test(agent) ? 'Android' : /Mac OS X|Macintosh/.test(agent) ? 'Mac' : /Windows/.test(agent) ? 'Windows' : /CrOS/.test(agent) ? 'Chromebook' : /Linux/.test(agent) ? 'Linux' : '';
  const by = /InFliteApp\//.exec(agent) ? 'InFlite app' : (/(Edg|OPR|Firefox|FxiOS|CriOS|Chrome)[A-Za-z]*\/(\d+)/.exec(agent) ?? /(Version)\/(\d+)[\d.]* (?:Mobile\/\w+ )?Safari/.exec(agent)), name: Record<string, string> = { Edg: 'Edge', OPR: 'Opera', FxiOS: 'Firefox', CriOS: 'Chrome', Version: 'Safari' };
  return [on, typeof by === 'string' ? by : by ? `${name[by[1]!] ?? by[1]} ${by[2]}` : ''].filter(Boolean).join(', ') || null;
}
interface Row { id: string; code: string; kind: string; by: string | null; by_name: string | null; about: string | null; about_name: string | null; words: string; page: string | null; version: string | null; device: string | null; detail: string | null; state: 'open' | 'closed'; answer: string | null; at: number }

export const reports = {
  async 'report.make'(c: C<'report.make'>) {
    const b = c.body, db = c.env.DB, now = c.now.getTime(), a = await accountOf(db, c.actor.account), person = b.kind === 'person', words = bare(b.words, 2000) || '<nothing that can be kept>';
    if (person && !b.about) throw new Refused('bad_request', 'Say who it’s about.', { field: 'about' }); if (person && b.about === a.id) throw new Refused('cannot', 'That’s you. Choose who it’s about.', { field: 'about' });
    if (person && !await db.prepare('SELECT 1 FROM accounts WHERE id = ? AND gone IS NULL').bind(b.about).first()) throw new Refused('not_found', 'They aren’t on InFlite any more.', { field: 'about' });
    const page = b.page ? pathOf(b.page) || null : null, version = b.version ? bare(b.version, 40) || null : null, detail = b.detail ? bare(b.detail, 4000) || null : null;
    // (a screen that broke goes by what broke, so that it has one code however it's put. Anything else goes by its words)
    const code = issueCode(partOf(page), b.kind, b.kind === 'crash' && detail ? detail.split('\n')[0] : words);
    const known = b.kind === 'crash' && !!await db.prepare("SELECT 1 FROM reports WHERE code = ? AND kind = 'crash' AND state = 'open'").bind(code).first();
    const r = await db.prepare(`INSERT INTO reports (id, code, kind, by, about, words, page, version, device, detail, at) SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11 WHERE (SELECT COUNT(*) FROM reports WHERE by = ?4 AND at > ?11 - ${DAY}) < ${MOST}`)
      .bind(newId('rep'), code, b.kind, a.id, person ? b.about! : null, words, page, version, deviceOf(c.agent), detail, now).run();
    if (!r.meta.changes) throw new Refused('slow_down', 'You’ve sent a lot today. Try again tomorrow.', { retry: 3600 });
    // (the same screen breaking again is in the list, and they've been told of it)
    if (!known) for (const o of (await db.prepare("SELECT id FROM accounts WHERE role = 'owner' AND gone IS NULL AND id <> ?").bind(a.id).all<{ id: string }>()).results) { c.tell({ account: o.id, title: person ? 'Someone was reported' : b.kind === 'crash' ? 'A screen stopped working for someone' : 'Someone reported a problem', body: `${code}. Open this to read it.`, url: '/settings/running', tag: 'running', kind: 'account' }); c.touch(o.id, 'account'); }
    return { code };
  },
  async 'report.list'(c: C<'report.list'>) {
    const { results } = await c.env.DB.prepare('SELECT r.*, b.name AS by_name, o.name AS about_name FROM reports r LEFT JOIN accounts b ON b.id = r.by LEFT JOIN accounts o ON o.id = r.about WHERE ?1 IS NULL OR r.state = ?1 ORDER BY r.at DESC, r.id LIMIT 200').bind(c.query.state ?? null).all<Row>();
    const who = (account: string | null, name: string | null) => account && name ? { account, name } : undefined;
    return { reports: results.map((r) => ({ id: r.id, code: r.code, kind: r.kind, by: who(r.by, r.by_name), about: who(r.about, r.about_name), words: r.words, page: r.page ?? undefined, version: r.version ?? undefined, device: r.device ?? undefined, detail: r.detail ?? undefined, state: r.state, answer: r.answer ?? undefined, at: iso(r.at) })) };
  },
  /** Whoever sent it was told they'd hear, so they do, once, with an answer or without. */
  async 'report.close'(c: C<'report.close'>) {
    const db = c.env.DB, answer = c.body.answer?.replace(/[^\S\n]+/g, ' ').trim() || null, r = await db.prepare("UPDATE reports SET state = 'closed', answer = ?2, closed = ?3 WHERE id = ?1 AND state = 'open' RETURNING by, code").bind(c.params.id, answer, c.now.getTime()).first<{ by: string | null; code: string }>();
    if (!r) { if (await db.prepare('SELECT 1 FROM reports WHERE id = ?').bind(c.params.id).first()) return { ok: true as const }; throw new Refused('not_found', 'That report isn’t here any more.'); }
    if (r.by && r.by !== c.actor.account) c.tell({ account: r.by, title: `${r.code} has been looked at`, body: answer ? plain(answer, 500) : 'Thank you for reporting it.', url: '/settings', tag: 'report', kind: 'account' });
    c.touch(c.actor.account, 'account'); return { ok: true as const };
  },
};
