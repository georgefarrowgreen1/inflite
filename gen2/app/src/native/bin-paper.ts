// The bin, for the app to draw: what's been removed, by how long ago, each with the days it has left (../screens/library/bin.tsx, ../parts/bin.ts). Pure.
import { SORTS, detailIn, goesOn, keyOf, leftSaid, nameIn, type Around, type Gone, type Sort } from '../parts/bin.ts';
import { glyphOf, kindName } from '../parts/kinds.ts'; import { plain } from '../parts/mail.ts'; import { count, dayAt, daysFrom } from '../parts/words.ts';
import { list, more, quietly, upTo } from './bits.ts'; import { acts, type Page } from './page-bits.ts'; import type { Act, Part } from './paper.ts'; import type { KeptGone } from './parts-kept.ts';

/** How many days anything waits here. */
export const WAITS = 30;
/** With so few left, it's among what's nearly gone. */
const NEAR = 5;
/** With no more than so many in it, what's there is seen without a way to look among it. */
const FEW = 6;
export interface Asked {
  rows: Gone[]; around: Around; sort?: Sort; /** which sorts there are, and how many of each where that's known */ sorts: { id: Sort; n?: number }[]; /** what's typed, and what's been looked for by it */ q: string; words: string; /** as many as there are of everything, as far as that's known */ all: number;
  more: boolean; busy: boolean; /** why more couldn't be asked for */ stuck: string; /** some of it is still on its way */ waiting?: string; /** the ones that are chosen, while several are being chosen */ chosen: ReadonlySet<string> | null; /** any of those chosen are theirs to remove for good */ mine: boolean; off: boolean; notes: Part[];
}
const daysLeft = (g: Gone, a: Pick<Around, 'zone' | 'now'>): number | undefined => { const on = goesOn(g, a.zone); return on === undefined ? undefined : Math.max(0, daysFrom(dayAt(a.zone, a.now), on)); };
const wentOn = (g: Gone) => g.of === 'thing' ? g.row.removed : g.row.binned ?? undefined;
/** "File, 2.1 MB", "Folder in House, 12 things, by Tom" */
export function whatIn(g: Gone, { placeOf }: Pick<Around, 'placeOf'>): string {
  if (g.of === 'letter') { const who = plain(g.row.from) || plain(g.row.address), to = /^To (.+)/.exec(who); return `Mail${to ? ` to ${to[1]}` : who ? ` from ${who}` : ''}`; }
  const { row: r } = g, at = r.folder ?? (r.space !== 'me' ? placeOf(r.space) : ''); return [`${kindName(r)}${at ? ` in ${at}` : ''}`, r.inside > 0 && count(r.inside, 'thing'), !r.sealed && r.type === 'document' && r.kind !== 'folder' && r.detail, r.who && `by ${r.who.split(' ')[0]}`].filter(Boolean).join(', ');
}
const GROUPS = ['Today', 'In the last few days', 'Last week', 'Before that', 'Nearly gone'] as const;
export function groupOf(g: Gone, a: Pick<Around, 'zone' | 'now'>): typeof GROUPS[number] {
  const left = daysLeft(g, a), at = wentOn(g); if (left !== undefined && left <= NEAR) return 'Nearly gone'; if (!at) return 'Before that'; const ago = daysFrom(dayAt(a.zone, at), dayAt(a.zone, a.now)); return ago < 1 ? 'Today' : ago < 7 ? 'In the last few days' : ago < 14 ? 'Last week' : 'Before that';
}
export const openId = (g: Gone) => `one:${keyOf(g)}`, backId = (g: Gone) => `back:${keyOf(g)}`;
function rowOf(g: Gone, o: Asked): KeptGone {
  const left = daysLeft(g, o.around); return { id: openId(g), title: nameIn(g), detail: whatIn(g, o.around), glyph: g.of === 'letter' ? 'mail' : g.row.sealed ? 'lock' : glyphOf(g.row), ...(left === undefined ? {} : { left, part: Math.min(1, left / WAITS) }), said: [detailIn(g, o.around), leftSaid(g, o.around)].filter(Boolean).join('. '),
    back: { id: backId(g), label: 'Put back', glyph: 'undo' }, ...(o.chosen ? { chosen: o.chosen.has(keyOf(g)) } : {}) };
}
export function binPaper(o: Asked): Page {
  const { rows, sort, words, chosen } = o, bare = !sort && !o.q && !rows.length && !o.more && !o.waiting, some = chosen ? rows.filter((g) => chosen.has(keyOf(g))).length : 0, find = !bare && (o.all > FEW || o.more || !!sort || !!o.q);
  const none: Part[] = rows.length || o.more || o.waiting ? [] : words ? [{ id: 'none', k: 'none', glyph: 'search', title: `Nothing matches “${words.length > 60 ? `${upTo(words, 60)}…` : words}”`, text: 'Try one word, or the start of a name.' }] : [{ id: 'none', k: 'none', glyph: 'bin', title: sort ? `No ${SORTS[sort].toLowerCase()} in the Bin` : 'The Bin’s empty', text: 'What you remove waits here for 30 days, so you can put it back.', ...(sort ? { acts: [{ id: 'every', label: 'Show everything' }] } : {}) }];
  const corner: Act[] = bare ? [] : chosen ? [{ id: 'all', label: rows.length && some === rows.length ? 'None of them' : 'All of them' }, { id: 'choose', label: 'Stop choosing', glyph: 'close' }]
    : [...(o.all || rows.length ? [{ id: 'empty', label: 'Empty it' }] : []), ...(rows.length ? [{ id: 'more', label: 'More', glyph: 'more', acts: [{ id: 'choose', label: 'Choose several', glyph: 'check' }] }] : [])];
  return { title: 'Bin', ...(chosen ? { says: some ? `${some} chosen` : 'Press what you want' } : bare ? {} : { says: 'Each goes for good when its days run out' }), look: 'plain', up: { href: '/library', label: 'Library' }, parts: [...o.notes,
    ...(find ? [{ id: 'find', k: 'find', label: 'Search the Bin', holds: 'Search the Bin', value: o.q, most: 100 } satisfies Part] : []), ...(find && (o.sorts.length > 1 || sort) ? [{ id: 'sort', k: 'sorts', label: 'What to show', on: sort ?? 'all', items: [{ id: 'all', label: 'Everything' }, ...o.sorts.map((x) => ({ id: x.id, label: SORTS[x.id], ...(x.n === undefined ? {} : { n: x.n }) }))] } satisfies Part] : []),
    ...(o.off && o.words ? quietly('names', 'You’re offline, so this looks only at names already here.') : []), ...none,
    ...GROUPS.flatMap((name): Part[] => { const its = rows.filter((g) => groupOf(g, o.around) === name); return its.length ? [{ id: `group:${name}`, k: 'gone', title: name, rows: its.map((g) => rowOf(g, o)) }] : []; }),
    ...quietly('waiting', o.waiting), ...(o.more ? list('older', [{ id: 'older', title: o.busy ? 'Loading' : o.stuck || 'There’s more, from before these', glyph: 'clock' }], more('more', !o.busy)) : []),
    ...(chosen ? acts('chosen', [{ id: 'erase', label: 'Remove for good', kind: 'danger', ...(!o.mine || o.off ? { off: true } : {}) }, { id: 'back', label: 'Put back', glyph: 'undo', kind: 'go', ...(some ? {} : { off: true }) }]) : []),
    ...(o.waiting || words ? [] : quietly('about', 'Not here, because they can’t be put back: chat messages that were taken back, what a sealed note said before it was changed, and anything a connected service removed itself.'))], acts: corner };
}
