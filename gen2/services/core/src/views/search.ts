// Finding anything by its words. Sealed things have none here, and nothing outside someone's own spaces is ever matched.
import type { Item } from '@inflite/contract';
import type { Handlers } from '@inflite/server';
import type { Env } from '../env.ts';
import { unsaid } from '../fitness/alone.ts';
import { brief, itsOwn, toItem, typesFor, visible, type Row } from '../store.ts';
import { clip } from './say.ts';
import { zoneOr } from './when.ts';

/** What someone typed as words to look for, each one or the start of one. Quoted, so that nothing in it can be a command. */
export function wordsFor(q: string): string[] { return [...new Set(q.normalize('NFC').toLowerCase().match(/[\p{L}\p{N}\p{M}]+/gu) ?? [])].slice(0, 12).map((w) => `"${w}"*`); }
/** Something with a price of its own says how many, or that it's followed: never what it was worth when it was last written down, and never £0. */
function priced(i: Item): { detail?: string; end?: undefined } {
  if (i.type !== 'money' || !(i.data.kind === 'watch' || i.data.kind === 'holding' && i.data.symbol)) return {}; const n = i.data.units;
  return { detail: i.data.kind === 'watch' ? 'Following' : n === undefined ? undefined : `${n.toLocaleString('en-GB', { maximumFractionDigits: 8 })} ${n === 1 ? 'share' : 'shares'}`, end: undefined };
}
const bare = (s: string) => s.normalize('NFC').replace(/\P{ASCII}/gu, (c) => c.length > 1 ? c : c.normalize('NFD')[0]!).toLowerCase();
/** Where in someone's notes a word was found. What else is kept of an activity to find it by is its kind (“ride tempo”), as a bill's is its payee and category: nothing to read, and its own line says more. */
function near(notes: string | undefined, q: string): string {
  const all = (notes ?? '').normalize('NFC').replace(/\s+/g, ' ').trim(), words = bare(q).match(/[\p{L}\p{N}]+/gu) ?? [], at = words.length ? bare(all).search(new RegExp(`(?<![\\p{L}\\p{N}])(?:${words.join('|')})`, 'u')) : -1; if (at < 0) return '';
  const from = at < 60 ? 0 : all.lastIndexOf(' ', at - 30) + 1; return `${from ? '…' : ''}${all.slice(from)}`;
}
export const searchViews: Pick<Handlers<'core', Env>, 'search'> = {
  async search(c) {
    const { q, type, limit } = c.query, types = typesFor(c.actor).filter((t) => !type || t === type), words = wordsFor(q); if (!words.length || !types.length) return { results: [] };
    const spaces = JSON.stringify(await visible(c.env.DB, c.actor)), zone = zoneOr(c.actor.zone);
    // (a name counts for more than a mention, and of two that match as well, the one touched last comes first)
    // (InFlite's reasons for a ride it added are in its words too, and may name what's in a space an app wasn't given: to that, it's found by what it is and no more)
    const itself = (r: Row, all: boolean) => { if (c.actor.spaces === undefined || !itsOwn(r)) return true; const { sport, effort } = JSON.parse(r.data) as { sport?: string; effort?: string }, has = (w: string) => !!near(`${r.title} ${sport ?? ''} ${effort ?? ''}`, w); return all ? words.every(has) : words.some(has); };
    const look = async (match: string, all: boolean) => (await c.env.DB.prepare(`SELECT i.*, snippet(found, 3, '', '', '…', 14) AS snip FROM found JOIN items i ON i.n = found.rowid WHERE found MATCH ?1 AND i.deleted IS NULL AND i.sealed = 0 AND i.space IN (SELECT value FROM json_each(?2)) AND i.type IN (SELECT value FROM json_each(?3))${unsaid(c.actor, 'i.id')} ORDER BY round(bm25(found, 0, 0, 10, 1), 1), i.updated DESC LIMIT ?4`).bind(match, spaces, JSON.stringify(types), limit).all<Row & { snip: string }>()).results.filter((r) => itself(r, all));
    let rows = await look(words.join(' '), true); if (!rows.length && words.length > 1) rows = await look(words.join(' OR '), false);
    return { results: rows.map((r) => { const i = toItem(r, c.actor), b = brief({ ...i, title: i.title || 'Untitled' }, zone, c.actor.units), snippet = clip(i.type === 'activity' ? near(i.data.notes, q) : i.type === 'money' ? '' : r.snip ?? '', 200); return { ...b, ...priced(i), ...(snippet && snippet !== b.detail ? { snippet } : {}) }; }) };
  },
};
