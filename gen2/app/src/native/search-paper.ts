// Finding anything, for the app to draw: what's most likely meant, how many there are of each sort, and what was found, each under what it is, with the words it was
// found by picked out (../screens/library/search.tsx, ../parts/search.ts, ../parts/find.ts). Pure.
import type { Brief, Item } from '@inflite/contract';
import { finder, grouped } from '../parts/find.ts'; import { glyphOf, hrefOf, kindName, kindOf } from '../parts/kinds.ts';
import { list, quietly, upTo } from './bits.ts'; import { lockedSaid, type Area } from './locks.ts'; import type { Page } from './page-bits.ts'; import type { Face, Hero, Part } from './paper.ts'; import type { KeptFound, KeptWord } from './parts-kept.ts';

type Found = Brief | Item;
export interface Asked {
  /** as it's typed */ q: string; /** what's been looked for by it, and whether that's enough to go on */ s: string; on: boolean; busy: boolean; /** which sort shows; '' for all of them */ sort: string;
  all: Found[]; /** the one thing worth saying under each: where it was found, or what it is */ line: (x: Found) => string; look?: { pic?: string; line?: string }; face: (x: Found) => Face | undefined;
  sealed: { id: string; title: string; says: string; list: boolean }[]; chats: KeptFound[]; mail: KeptFound[]; recent: string[]; /** this device can't open them yet */ locked: 'no' | 'yes' | 'opening'; trouble?: string; /** what's said when not everywhere could be looked */ away: string; /** what wasn't looked in, as it's locked on this iPhone */ shut?: readonly Area[]; mails: boolean; notes: Part[];
}
/** A line in bits, with every word picked out that begins as one that was typed does. */
export function wordsFound(line: string, q: string): KeptWord[] {
  const bare = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[’‘]/g, "'"), want = bare(q).match(/[\p{L}\p{N}]+/gu) ?? [], out: KeptWord[] = []; let at = 0;
  for (const m of line.matchAll(/[\p{L}\p{N}\p{M}]+/gu)) { if (!want.some((w) => bare(m[0]).startsWith(w))) continue; if (m.index > at) out.push({ t: line.slice(at, m.index) }); out.push({ t: m[0], on: true }); at = m.index + m[0].length; }
  if (at < line.length) out.push({ t: line.slice(at) }); return out;
}
const SORT: Partial<Record<string, Hero['sort']>> = { event: 'event', task: 'task', activity: 'train', person: 'person', trip: 'trip', money: 'money', message: 'mail', place: 'other' };
const heroOf = (x: Found, o: Asked): Hero => { const kind = kindOf(x), face = o.face(x); return { sort: kind === 'route' ? 'route' : kind === 'note' || kind === 'list' ? 'note' : SORT[x.type] ?? 'other', glyph: glyphOf(x), ...(face ? { face } : {}), ...(o.look?.pic ? { pic: o.look.pic } : {}), ...(o.look?.line ? { line: o.look.line } : {}) }; };
export const INSIDE = 'Words inside', SEALED = 'Sealed, found on this device', CHATS = 'Chats, found on this device', MAIL = 'Mail';
const SHORT: Partial<Record<string, string>> = { [SEALED]: 'Sealed', [CHATS]: 'Chats' };
/** What's most likely meant: the first that was found, where it's its name that says it. */
export const bestOf = (all: Found[], s: string): Found | undefined => { const x = all[0]; return x && !x.sealed && finder(s)(x.title) ? x : undefined; };
export function searchPaper(o: Asked): Page {
  const is = finder(o.s), row = (x: Found): KeptFound => { const says = o.line(x), kind = kindName(x), bits = says && is(says) ? wordsFound(says, o.s) : undefined, face = o.face(x); return { id: `found:${x.id}`, title: x.title || 'Untitled', ...(bits ? { words: bits } : says ? { detail: says } : {}), ...(kindOf(x) === 'document' ? {} : { end: kind }), ...(face ? { face } : { glyph: glyphOf(x) }), href: hrefOf(x) }; };
  const groups: [string, KeptFound[]][] = [...(o.sealed.length ? [[SEALED, o.sealed.map((x): KeptFound => ({ id: `sealed:${x.id}`, title: x.title || 'Untitled', ...(x.says ? { words: wordsFound(x.says, o.s) } : {}), end: x.list ? 'List' : 'Note', glyph: 'lock', href: `/${x.list ? 'list' : 'note'}/${x.id}` }))] satisfies [string, KeptFound[]]] : []), ...grouped(o.all).map(([name, all]): [string, KeptFound[]] => [name, all.map(row)]), ...(o.chats.length ? [[CHATS, o.chats] satisfies [string, KeptFound[]]] : []), ...(o.mail.length ? [[MAIL, o.mail] satisfies [string, KeptFound[]]] : [])];
  const total = groups.reduce((n, [, x]) => n + x.length, 0), sort = groups.some(([name]) => name === o.sort) ? o.sort : '', best = sort ? undefined : bestOf(o.all, o.s), known = new Map(o.all.map((x) => [`found:${x.id}`, x]));
  // (what's only found by what's written in it is under its own heading, unless it's one sort that's being looked at)
  const inside = new Set(sort ? [] : o.all.filter((x) => !is(x.title) && is(o.line(x))).map((x) => `found:${x.id}`)), shown = groups.filter(([name]) => !sort || name === sort).map(([name, all]): [string, KeptFound[]] => [name, all.filter((x) => !inside.has(x.id) && !(best && known.get(x.id) === best))]), within = groups.flatMap(([, all]) => all.filter((x) => inside.has(x.id)));
  const found: Part[] = !o.on ? [] : [
    ...(best ? [{ id: 'best', k: 'best', name: best.title || 'Untitled', says: [kindName(best), o.line(best)].filter(Boolean).join(', '), href: hrefOf(best), hero: heroOf(best, o) } satisfies Part] : []),
    ...(groups.length > 1 ? [{ id: 'sort', k: 'sorts', label: 'What to show', on: sort || 'all', items: [{ id: 'all', label: 'All', n: total }, ...groups.map(([name, x]) => ({ id: name, label: SHORT[name] ?? name, n: x.length }))] } satisfies Part] : []),
    ...[...shown, [INSIDE, within] satisfies [string, KeptFound[]]].flatMap(([name, rows]): Part[] => rows.length ? [{ id: `group:${name}`, k: 'found', title: name, rows }] : []),
    ...(total ? [] : o.busy ? [{ id: 'looking', k: 'going', label: 'Looking' } satisfies Part] : [{ id: 'none', k: 'none', glyph: 'search', title: `Nothing matches “${o.s.length > 60 ? `${upTo(o.s, 60)}…` : o.s}”`, text: 'Try one word, or the start of a name.' } satisfies Part]), ...quietly('away', o.away), ...quietly('shut', !!o.shut?.length && `${lockedSaid(o.shut)}, so ${o.shut.length > 1 || o.shut[0] === 'chats' ? 'they weren’t' : 'it wasn’t'} searched.`),
  ];
  return { title: 'Search', look: 'plain', up: { href: '/library', label: 'Library' }, parts: [{ id: 'q', k: 'find', label: 'Search', value: o.q, holds: 'A name, a word or two', most: 200, ...(o.q ? {} : { first: true as const }) }, ...o.notes, ...found,
    ...(o.on || !o.recent.length ? [] : list('recent', o.recent.map((r, i) => ({ id: `again:${i}`, title: r, glyph: 'clock', press: `again:${i}` })), { title: 'Looked for lately', end: { id: 'forget', label: 'Forget them' } })),
    ...(o.locked === 'no' ? [] : [{ id: 'locked', k: 'acts', acts: [{ id: 'unlock', label: o.locked === 'opening' ? 'Opening' : 'Look in your sealed notes too', glyph: 'lock', ...(o.locked === 'opening' ? { off: true } : {}) }] } satisfies Part]), ...(o.trouble ? [{ id: 'trouble', k: 'say', text: o.trouble, tone: 'bad' } satisfies Part] : []),
    ...(o.on || o.recent.length ? [] : quietly('about', `Notes, lists, files, trips, plans, people${o.mails ? ', money and mail' : ' and money'}. Sealed notes and chats are looked through on this device, and nothing about them is sent.`))] };
}
