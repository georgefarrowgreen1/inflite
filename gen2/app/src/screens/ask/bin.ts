// The Bin, as Ask knows it: which of what's been removed someone means, and how it's said. What core keeps and mail's
// conversations are one list here, as they are on the Bin's own page. Names are only ever compared with what was typed. Pure.
import type { BinKind } from '@inflite/contract';
import { backSaid, calledIn, detailIn, first, itsKind, manyBackSaid, nameIn, type Around, type Back, type Gone, type Sort } from '../../parts/bin.ts';
import { hrefOf, kindName } from '../../parts/kinds.ts';
import { count, dateName, dayAt, dayShort, timeAt, weekdayName } from '../../parts/words.ts';
import { PARTS, fits, flat, minutesOf, onDay, type Records, type Space, type Used } from './records.ts';
import { names, typed, type Meant } from './read.ts';
import type { Clock, When } from './when.ts';

/** What's asked of the Bin: what has some words in it, one sort, or only as far back as a day. */
export interface Wanted { q?: string; sort?: Sort; since?: string }
export interface Bin { all: Gone[]; /** there's more in it than was read */ more: boolean }
export const KEEPS = 30;

/* ---- what one is ---- */
const around = (c: Clock, spaces: Space[]): Around => ({ ...c, placeOf: (id) => spaces.find((s) => s.id === id)?.name ?? 'Shared' });
/** Its name in the middle of a sentence. */
export const named = (g: Gone) => calledIn(g).replace(/^The s/, 'the s');
export const kindIn = (g: Gone) => g.of === 'letter' ? 'Email' : kindName(g.row);
/** When it went in. Mail the older InFlite binned doesn't always say. */
export const goneAt = (g: Gone): string | undefined => g.of === 'letter' ? g.row.binned : g.row.removed;
/** Who removed it, when that wasn't the person who's asking. */
export const byWhom = (g: Gone) => g.of === 'thing' ? g.row.who : undefined;
/** Whether it's one that `by` removed: 'me', or a name as it was said. Tom is any Tom, and Tom Bell isn't Tom Reyes. */
export function removedBy(g: Gone, by?: string): boolean { if (!by) return true; const who = byWhom(g); if (by === 'me') return !who; const has = flat(who ?? ''), said = flat(by.replace(/^my\s+/i, '')); return !!has && (has === said || has.split(' ').includes(said) || said.split(' ')[0] === has); }
const opensAt = (g: Gone) => g.of === 'letter' ? `/mail/${encodeURIComponent(g.row.id)}` : hrefOf(g.row);
/** The space it's shared in, by name. Empty for what's their own. */
export const sharedIn = (g: Gone, spaces: Space[]) => g.of === 'letter' || g.row.space === 'me' ? '' : spaces.find((s) => s.id === g.row.space)?.name ?? '';
const inOf = (g: Gone, spaces: Space[]) => g.of === 'letter' ? '' : g.row.folder ?? sharedIn(g, spaces);
/** Its line on the Bin's own page with the time as well, as two of one name may have gone on one day. */
export const lineIn = (g: Gone, c: Clock, spaces: Space[]) => detailIn(g, around(c, spaces), true);
/** Its row under an answer. What's in the Bin opens there: only a conversation can be read where it is. */
export const usedGone = (g: Gone, c: Clock, spaces: Space[]): Used => ({ id: g.row.id, title: nameIn(g), detail: lineIn(g, c, spaces), href: g.of === 'letter' ? opensAt(g) : `/bin?kind=${itsKind(g)}` });

/* ---- which are meant ---- */
interface Noun { is: (g: Gone) => boolean; sort?: BinKind | 'mail'; one: string; many: string }
const kind = (...k: string[]) => (g: Gone) => g.of === 'thing' && k.includes(kindIn(g).toLowerCase()), type = (t: string) => (g: Gone) => g.of === 'thing' && g.row.type === t;
const NOUNS: [RegExp, Noun][] = [
  [/^notes?$/, { is: kind('note'), sort: 'note', one: 'note', many: 'notes' }], [/^lists?$/, { is: kind('list'), sort: 'list', one: 'list', many: 'lists' }], [/^folders?$/, { is: kind('folder'), sort: 'file', one: 'folder', many: 'folders' }], [/^(?:files?|documents?|docs?|pdfs?|scans?)$/, { is: kind('file', 'folder'), sort: 'file', one: 'file', many: 'files' }],
  [/^(?:photos?|pictures?|images?)$/, { is: (g) => g.of === 'thing' && g.row.type === 'document' && /\.(jpe?g|png|gif|webp|avif|heic|heif|svg)$/i.test(g.row.title), sort: 'file', one: 'photo', many: 'photos' }], [/^routes?$/, { is: kind('route'), sort: 'route', one: 'route', many: 'routes' }], [/^(?:events?|appointments?|meetings?)$/, { is: type('event'), sort: 'event', one: 'event', many: 'events' }],
  [/^(?:to ?dos?|tasks?|reminders?)$/, { is: type('task'), sort: 'task', one: 'to-do', many: 'to-dos' }], [/^(?:people|person|persons|contacts?)$/, { is: type('person'), sort: 'person', one: 'person', many: 'people' }], [/^places?$/, { is: type('place'), sort: 'place', one: 'place', many: 'places' }], [/^trips?$/, { is: type('trip'), sort: 'trip', one: 'trip', many: 'trips' }],
  [/^(?:activit(?:y|ies)|rides?|runs?|swims?|walks?|workouts?|sessions?)$/, { is: type('activity'), sort: 'activity', one: 'activity', many: 'activities' }], [/^(?:bills?|payments?|subscriptions?)$/, { is: type('money'), sort: 'money', one: 'bill or payment', many: 'bills or payments' }],
  [/^(?:e ?mails?|mail|messages?|conversations?|letters?)$/, { is: (g) => g.of === 'letter', sort: 'mail', one: 'email', many: 'emails' }], [/^(?:things?|items?|stuff|ones?|something|anything|everything)$/, { is: () => true, one: 'thing', many: 'things' }],
];
const nounOf = (s: string) => NOUNS.find(([re]) => re.test(flat(s)))?.[1];
/** What a name asks for: a kind of thing, a name, or both. "the note about the boiler", "the shopping list", "emails from Tom" */
export interface Named { noun?: Noun; /** the name without the word for what it is */ name: string; /** all that was said */ whole: string; many: boolean }
export function namedIn(q: string): Named {
  const whole = q.trim(), only = nounOf(whole), many = (s: string) => /s$|^(?:people|mail|stuff|every)/i.test(s.trim()); if (!whole || only) return { name: '', whole, many: !!only && many(whole), ...(only ? { noun: only } : {}) };
  const lead = /^(\S+) (?:called|named|about|from|to|with|for|saying|titled) (.+)$/i.exec(whole), a = lead && nounOf(lead[1]!); if (a) return { noun: a, name: lead[2]!, whole, many: many(lead[1]!) };
  const end = /^(.+) (\S+)$/.exec(whole), b = end && nounOf(end[2]!); return b ? { noun: b, name: end[1]!, whole, many: many(end[2]!) } : { name: whole, whole, many: false };
}
const score = (n: Named, g: Gone): number => {
  const title = nameIn(g); if (!n.name) return !n.noun || n.noun.is(g) ? 1 : 0; const plainly = Math.max(fits(n.whole, title), g.of === 'letter' ? Math.max(fits(n.whole, g.row.from), fits(n.whole, `${g.row.from} ${title}`)) : 0);
  // ("the shopping list" is a list called Shopping before it's a note called Shopping list ideas)
  if (!n.noun?.is(g)) return plainly; return Math.max(plainly, fits(n.name, title), fits(n.name, title.replace(new RegExp(`\\s+${n.noun.one}$`, 'i'), '')), g.of === 'letter' ? Math.max(fits(n.name, g.row.from), fits(n.name, `${g.row.from} ${title}`)) : 0);
};
/** Whether it went in when it's said to have. One that doesn't say when is only ever found by its name. */
export function wentIn(g: Gone, w: When, c: Clock, exact = false): boolean {
  if (!w.day && !w.time && !w.part) return true; const at = goneAt(g); if (!at) return exact; if (w.at && w.to) return Date.parse(at) >= Date.parse(w.at); const day = dayAt(c.zone, at), time = timeAt(c.zone, at);
  if (w.day && (day < w.day || day > (w.to ?? w.day))) return false; if (w.time) return exact ? time === w.time : Math.abs(minutesOf(time) - minutesOf(w.time)) <= 30; return !w.part || (minutesOf(time) >= minutesOf(PARTS[w.part][0]) && minutesOf(time) < minutesOf(PARTS[w.part][1]));
}
/** The ones someone means, newest first. `close`: none has the name, and these say it somewhere inside. */
export function meantIn(all: Gone[], m: Meant, c: Clock, spaces: Space[] = []): Omit<Found, 'more'> {
  if (m.exact) { const { title, kind: k, place } = m.exact, same = all.filter((g) => typed(nameIn(g)) === title && kindIn(g).toLowerCase() === k && (!place || typed(inOf(g, spaces)) === place)); return { hits: same.filter((g) => wentIn(g, m.when, c, true)), close: false, many: true }; }
  // (a day may be part of its name: "the Friday list")
  const look = (q: string, w: When) => {
    const there = all.filter((g) => wentIn(g, w, c)), n = namedIn(q), s = there.map((g) => ({ g, n: score(n, g) })).filter((x) => x.n > 0), top = Math.max(0, ...s.map((x) => x.n)), hits = s.filter((x) => x.n >= top - .05).map((x) => x.g);
    return { hits, close: false, many: n.many && !n.name };
  };
  const at = (g: Gone) => goneAt(g) ?? '', late = (all: Gone[]) => [...all].sort((a, b) => at(a) > at(b) ? -1 : at(a) < at(b) ? 1 : 0); all = late(all);
  const whole = m.said ? look(m.said, { rest: '' }) : null; if (whole?.hits.length) return { ...whole, whole: true }; const theirs = all;
  all = all.filter((g) => removedBy(g, m.by));
  const got = look(m.q, m.when); if (got.hits.length || !m.q || m.by) return got; all = theirs;
  // ("the file Tom deleted")
  const tail = /^(.+?) (\S+)$/.exec(m.q); if (tail && all.some((g) => flat(byWhom(g) ?? '').split(' ').includes(flat(tail[2]!)))) { all = all.filter((g) => flat(byWhom(g) ?? '').split(' ').includes(flat(tail[2]!))); const theirs = look(tail[1]!, m.when); if (theirs.hits.length) return theirs; }
  return got;
}
/** The words to ask for it by, as each begins: the Bin looks for what starts with them, inside things too. */
export const wordsFor = (q: string): string | undefined => { const n = namedIn(q), all = flat(n.name).split(' ').filter((w) => w.length > 1 && !/^(?:the|and|of|my|our|an?|to|in|on|at|for|from|with|about|called|named)$/.test(w) && !nounOf(w)).map((w) => w.length > 4 ? w.replace(/(?:ies|(?<=[^s])s)$/, '') : w); return all.length ? all.join(' ').slice(0, 100) : undefined; };
/** What to ask the Bin for, to find this. */
export const wanted = (m: Meant): Wanted => { const n = namedIn(m.exact ? '' : m.q), sort = n.name ? undefined : n.noun?.sort; return { ...(sort ? { sort } : {}), ...(!n.name && m.when.day ? { since: m.when.day } : {}) }; };
export interface Found { hits: Gone[]; /** none has the name, and these say it somewhere inside */ close: boolean; /** several were asked for */ many: boolean; /** it's the name with the day left in that they answer to */ whole?: boolean; more: boolean }
/** Finds them, reading as little of the Bin as that takes. */
// ("Shopping Tom deleted" wasn't deleted by a Shopping Tom, so a name of two words is tried as one of one)
export async function inBin(r: Records, m: Meant): Promise<Found> {
  const c = r.clock, spaces = m.exact?.place ? await r.spaces() : [], q = m.exact || m.q ? wordsFor(m.exact?.title ?? m.said ?? m.q) : undefined; if (!q) { const b = await r.bin(wanted(m)), x = meantIn(b.all, m, c, spaces), two = !x.hits.length && m.by ? /^(?!my )(\S+) (\S+)$/i.exec(m.by) : null; return two ? inBin(r, { ...m, q: `${m.q} ${two[1]}`.trim(), by: two[2]! }) : { ...x, more: b.more }; }
  const near = await r.bin({ q }), got = meantIn(near.all, m, c, spaces); if (got.hits.length) return { ...got, more: near.more };
  // (it may be called something a little different, or who removed it may be the last word of what was asked)
  const all = await r.bin({}), also = meantIn(all.all, m, c, spaces); if (also.hits.length || m.exact) return { ...also, more: all.more }; const two = m.by && /^(?!my )(\S+) (\S+)$/i.exec(m.by); if (two) return inBin(r, { ...m, q: `${m.q} ${two[1]}`, by: two[2]! }); if (names(m.q).length > 1) return { hits: [], close: false, many: false, more: false };
  const inside = near.all.filter((g) => wentIn(g, m.when, c) && removedBy(g, m.by)); return { hits: inside, close: inside.length > 0, many: false, more: near.more };
}

/** The same with no connection, from what this device has kept of it: null when that's nothing at all. */
export const lookIn = (r: Records, m: Meant): Promise<Found | null> => inBin(r, m).catch((e: unknown) => { if (r.offline && (e as { code?: string }).code === 'offline') return null; throw e; });
/** The spaces it may be shared in. With no connection, those this device knows of. */
export const spacesOf = (r: Records) => r.offline ? r.spaces().catch(() => []) : r.spaces();
export const UNSEEN = 'The Bin hasn’t been opened on this device before, so it can only be looked in while you’re online.', ONLY_KEPT = 'Only what this device has kept of the Bin could be looked in.', stays = (where: string) => `What’s removed stays ${where} for ${KEEPS} days, and then it’s gone for good.`, STAYS = stays('there');

/* ---- in words ---- */
/** What several removed at one time have in common: "yesterday", "last week", "on Monday morning". */
export function spanIn(w: When, c: Clock): string {
  if (!w.day) return w.part ? `in the ${w.part}` : ''; if (w.name) return w.name; const part = w.time ? ` at ${w.time}` : w.part ? ` ${w.part}` : ''; return w.to && w.to !== w.day ? `from ${dayShort(w.day, c.today)} to ${dayShort(w.to, c.today)}` : w.day === c.today && w.part && !w.time ? `this ${w.part}` : `${onDay(w.day, c.today)}${part}`;
}
/** "Put back “Shopping”, removed on Sunday 20 December." The day is in full, as a plan may be read after it. */
export function restoreSaid(g: Gone, c: Clock, spaces: Space[]): string {
  const at = goneAt(g), day = at && dayAt(c.zone, at), in_ = inOf(g, spaces), who = byWhom(g), inside = g.of === 'thing' && g.row.inside ? ` and the ${g.row.inside === 1 ? 'one thing' : `${g.row.inside} things`} in it` : '';
  return `Put back ${named(g)}${inside}${in_ ? ` in ${in_}` : ''}${day ? `, removed on ${weekdayName(day)} ${dateName(day, c.today)}${who ? ` by ${first(who)}` : ''}` : ''}.`;
}
/** Those a plan put back, and where to look at them. */
export function backs(all: { gone?: Gone; back?: Back; space?: string }[], c: Clock): { said: string[]; go?: { label: string; href: string } } {
  const some = all.flatMap((x) => x.gone ? [{ g: x.gone, back: x.back ?? {}, said: backSaid(x.gone, x.back ?? {}, { ...c, placeOf: () => x.space ?? '' }) }] : []), one = some.length === 1 ? some[0]! : null; if (!some.length) return { said: [] };
  const said = some.length < 4 ? some.map((x) => x.said) : [manyBackSaid(some.length, some.filter((x) => 'folder' in x.back && x.back.folder === false).map((x) => x.g), 0)];
  return { said, go: one ? { label: 'Open it', href: opensAt(one.g) } : some.every((x) => x.g.of === 'letter') ? { label: 'Open Mail', href: '/mail' } : { label: 'Open Library', href: '/library' } };
}
/** The whole of it again, for one of several: what it is, its name, where it was and when it went, which is enough to tell them apart. */
export function askedFor(g: Gone, c: Clock, spaces: Space[]): string { const at = goneAt(g), place = inOf(g, spaces), tidy = (s: string) => s.replace(/["“”]/g, '’').replace(/\s+/g, ' '); return `Put back the ${kindIn(g).toLowerCase()} “${tidy(nameIn(g))}”${at ? `${place ? ` in ${tidy(place)}` : ''}, removed ${dayShort(dayAt(c.zone, at), c.today)} at ${timeAt(c.zone, at)}` : ''}`; }
