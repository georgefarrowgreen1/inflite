// What the app's Library begins with (rooms.tsx): the one thing that wants doing said first, then Mail, Money and what's kept, each with what's in it on the page. Nothing here is
// made up or worked out twice: a letter's line is the inbox's own (./mail-paper.ts), what's left of the month is Money's, and whatever isn't known isn't there. Pure.
import { glyphOf, hrefOf } from '../parts/kinds.ts';
import { plain, shortName, type Row as Letter } from '../parts/mail.ts';
import { proved } from '../parts/talk.ts';
import { addActs } from './add-acts.ts';
import { list, upTo } from './bits.ts';
import { SEALED, type Kept } from './library-paper.ts';
import { letterRow, type LineIn } from './mail-paper.ts';
import type { Act, Face, Paper, Part, Row } from './paper.ts';
import type { Due, PostRow } from './parts-rooms.ts';

const MAY = 14 * 864e5, FRESH = 3, SEEN = 2, BILLS = 3, NOTES = 3, LISTS = 2, TICKS = 5, TRIPS = 3, SHEETS = 10;
export const clip = (s: string, n: number) => { const t = s.replace(/\s+/g, ' ').trim(); return t.length > n ? `${upTo(t, n - 1).trimEnd()}…` : t; };
/** Whether a letter's one that might be waiting for them: somebody the guard has nothing against, lately, with a question in it. */
export const mayAsk = (r: Letter, now: number): boolean => !r.wary && !r.stranger && !r.news && proved(r) && !r.labels.includes('Unverified') && Date.parse(r.at) > now - MAY && /\?/.test(`${r.subject} ${r.preview}`);
/** (a full stop that ends a word and not a sentence) */
const SHORT = /(?:^|[\s(])(?:mrs?|ms|dr|st|prof|[a-z]\.[a-z])\.$/i, HELLO = /^(?:hi|hiya|hello|hey|dear|(?:good )?(?:morning|afternoon|evening))\b[^,?]{0,40},\s*(?=\S)/i;
/** What's said in a paragraph, one sentence at a time. Web addresses aren't words, and the stops in 7.30 and Mr. Green end nothing. */
function sentences(words: string): string[] {
  const out: string[] = []; let on = false;
  for (const x of words.replace(/\b(?:https?:\/\/|www\.)\S+/gi, (a) => a.endsWith('?') ? '? ' : ' ').replace(/\s+/g, ' ').replace(/ \?/g, '?').trim().split(/(?<=[.!?]["”’)]?) /)) { if (on) out[out.length - 1] += ` ${x}`; else out.push(x); on = SHORT.test(x.slice(-8)); } return out;
}
/** The question in it, in their own words and without the hello before it: the last one, where there are several. A line on its own is a thought of its own. Nothing, where all that's asked is a word. */
export function questionIn(words: string): string {
  const all = words.split(/\n\s*\n/).flatMap(sentences).filter((x) => x.includes('?')).map((x) => plain(x.slice(0, x.lastIndexOf('?') + 1)).replace(/^[\s,–-]+/, '').replace(HELLO, '')), last = all.findLast((x) => /\S \S/.test(x)) ?? '';
  return clip(last.charAt(0).toUpperCase() + last.slice(1), 160);
}
/** What's known of the day it asks about, on one line: “You’re free, and it’s dry until two”. */
export function thenSaid(says: string, dry: string | null): string { const s = says.replace(/\.$/, ''); return !dry ? s : /^rain from/.test(dry) ? `${s}, with ${dry}` : dry === 'rain then' ? `${s}, but it’s rain then` : `${s}, and it’s ${dry}`; }

/** The month so far: what was left at the end of each day, and where the bills still to come leave it. Between the least and the most of all of those, and nothing. */
export function monthLine(o: { days: { on: string; value: number }[]; bills: { day: string; amount: number }[]; long: number; month: string }): { parts: number[]; last: number; zero?: number; at: (day: string) => number | undefined } | null {
  if (o.days.length < 2) return null; const left = o.days.at(-1)!.value, last = left + o.bills.filter((b) => b.day.startsWith(o.month)).reduce((n, b) => n + b.amount, 0), all = [...o.days.map((d) => d.value), last, 0], low = Math.min(...all), tall = Math.max(...all) - low || 1, of = (v: number) => Math.round((v - low) / tall * 1000) / 1000;
  return { parts: o.days.map((d) => of(d.value)), last: of(last), ...(low < 0 ? { zero: of(0) } : {}), at: (day) => !day.startsWith(o.month) || o.long < 2 ? undefined : Math.round((Number(day.slice(8)) - 1) / (o.long - 1) * 1000) / 1000 };
}

export interface Asking { row: Letter; says: string; then?: string; acts: Act[] }
export interface PostIn extends LineIn { rows: Letter[]; ask: Asking | null; unread: number }
export interface PurseIn { value: string; over: boolean; says?: string; days: { label: string; value: string; part: number }[]; last?: number; long: number; zero?: number; bills: Due[]; /** the soonest thing to pay, where it's by tomorrow */ soon?: { title: string; when: 'late' | 'today' | 'tomorrow' } }
export interface AList { id: string; title: string; space: string; items: { id: string; text: string; done: boolean }[]; /** ticked while they've been here, so it stays where it was */ held: ReadonlySet<string> }
export interface RoomsIn {
  /** undefined: Mail isn't theirs. Null: not known yet */ post: PostIn | null | undefined; purse: PurseIn | null; /** Money's hidden from them, or not theirs */ noMoney?: boolean;
  /** newest first: which sort comes before which */ all: Kept[]; pinned: Kept[]; files: Kept[]; notes: Kept[]; lists: Kept[]; trips: Kept[]; checks: ReadonlyMap<string, AList>; looks: ReadonlyMap<string, { pic?: string; when?: string }>;
  opened: ReadonlyMap<string, { title: string; gist?: string }>; may: (space: string) => boolean; guest: boolean; /** what the page has to say before any of it */ notes0: Part[]; ready: boolean;
}
const KINDS = { files: ['Files', 'file', 'file'], notes: ['Notes', 'note', 'note'], lists: ['Lists', 'list', 'list'], trips: ['Trips', 'trip', 'trip'] } as const;
type Sort = keyof typeof KINDS;
const hrefFor = (s: Sort) => `/library?kind=${KINDS[s][2]}`;
const sortOf = (x: Pick<Kept, 'type' | 'kind'>): Sort | null => x.type === 'trip' ? 'trips' : x.kind === 'note' ? 'notes' : x.kind === 'list' ? 'lists' : x.kind === 'file' ? 'files' : null;
/** Which sorts come first: whatever was changed last is nearest. */
export function sortsIn(all: Pick<Kept, 'type' | 'kind'>[]): Sort[] { const seen = new Set<Sort>(); for (const x of all) { const s = sortOf(x); if (s) seen.add(s); } for (const s of Object.keys(KINDS) as Sort[]) seen.add(s); return [...seen]; }

export function headline(o: Pick<RoomsIn, 'post' | 'purse' | 'ready'>): string {
  const p = o.post, soon = o.purse?.soon; if (p?.ask) return `${clip(shortName({ name: p.ask.row.from, address: p.ask.row.address }), 24)} needs an answer`;
  if (soon) return `${clip(soon.title, 28)} is ${soon.when === 'late' ? 'late' : `due ${soon.when}`}`;
  if (p?.unread) { const one = p.unread === 1 && p.rows.find((r) => r.unread); return one && proved(one) && !one.wary && !one.from.includes('@') ? `${clip(shortName({ name: one.from, address: one.address }), 24)} has written` : p.unread === 1 ? 'One new letter' : `${p.unread.toLocaleString('en-GB')} new letters`; }
  return o.ready ? 'All quiet' : 'Library';
}
export function postRow(r: Letter, o: PostIn): PostRow {
  const x = letterRow(r, { ...o, flow: true }), [first = '', marks = ''] = (x.detail ?? '').split('\n'), face: Face = x.face ?? { id: r.id, name: '?' };
  // (what's wrong with it is said first there, and it's said here too)
  return { id: `post:${r.id}`, face, name: x.title, says: r.wary || r.stranger ? [first, marks].filter(Boolean).join(', ') : first, time: x.end ?? '', href: x.href!, ...(r.unread ? { fresh: true } : {}), acts: [x.right, x.left].filter((a): a is Act => !!a) };
}
function postOf(p: PostIn): Part[] {
  const rest = p.rows.filter((r) => r.id !== p.ask?.row.id), fresh = rest.filter((r) => r.unread), shown = fresh.length ? fresh.slice(0, FRESH) : p.ask ? [] : rest.slice(0, SEEN); if (!p.ask && !shown.length) return [];
  const ask = p.ask && postRow(p.ask.row, p), more = p.unread > shown.length + (p.ask ? 1 : 0);
  return [{ id: 'mail', k: 'post', title: 'Mail', href: '/mail', ...(more ? { end: `${p.unread.toLocaleString('en-GB')} new` } : !p.unread && !p.ask ? { end: 'Nothing new' } : {}), ...(ask ? { ask: { id: ask.id, face: ask.face, name: ask.name, time: ask.time, says: p.ask!.says, ...(p.ask!.then ? { then: p.ask!.then } : {}), href: ask.href, acts: p.ask!.acts } } : {}), rows: shown.map((r) => postRow(r, p)) }];
}
const purseOf = (m: PurseIn): Part => ({ id: 'money', k: 'purse', title: 'Money', href: '/money', value: m.value, says: m.says ?? (m.over ? 'more out than in' : 'left this month'), about: `${m.value} ${m.says ?? (m.over ? 'more out than in so far this month' : 'left this month')}`, days: m.days, long: m.long, ...(m.last === undefined ? {} : { last: m.last }), ...(m.zero === undefined ? {} : { zero: m.zero }), bills: m.bills.slice(0, BILLS) });
const named = (x: Kept, o: RoomsIn) => x.sealed ? o.opened.get(x.id)?.title || SEALED : x.title || 'Untitled';
const jot = (x: Kept, o: RoomsIn) => { const says = x.sealed ? o.opened.get(x.id)?.gist || 'Only your devices can open this' : x.detail; return { id: x.id, title: named(x, o), ...(says ? { says: clip(says, 140) } : {}), href: hrefOf(x), ...(x.sealed ? { sealed: true as const } : {}) }; };

const SCAN: Act = { id: 'add:files', label: 'Scan or add', glyph: 'plus' };
/** Whether what's said of a file is when it runs out, and not when it came. */
export const runsOut = (x: Kept): boolean => /^Expire/.test(x.detail ?? '');
function kept(s: Sort, o: RoomsIn): Part[] {
  const [title] = KINDS[s], href = hrefFor(s), all = o[s];
  if (s === 'files') {
    const own = all.filter((x) => x.kind !== 'folder'), few = own.length ? own : all, add: Act | undefined = !o.guest && few.length < 3 ? SCAN : undefined; if (!few.length && !add) return [];
    return [{ id: s, k: 'sheets', title, href, items: few.slice(0, SHEETS).map((x) => { const look = o.looks.get(x.id), detail = runsOut(x) ? x.detail : look?.when ?? x.detail; return { id: x.id, title: named(x, o), ...(detail ? { detail } : {}), glyph: x.sealed ? 'lock' : glyphOf(x), ...(look?.pic ? { pic: look.pic } : {}), href: hrefOf(x) }; }), ...(add ? { add } : {}) }];
  }
  if (!all.length) return [];
  if (s === 'lists') return [{ id: s, k: 'lists', title, href, lists: all.slice(0, LISTS).map((x) => {
    const l = x.sealed ? undefined : o.checks.get(x.id), left = l?.items.filter((c) => !c.done).length ?? 0, may = o.may(x.space);
    return { id: x.id, title: named(x, o), left: x.sealed ? 'Sealed' : l?.items.length ? left ? `${left} left` : 'All done' : x.detail ?? '', href: hrefOf(x), items: (l?.items ?? []).filter((c) => c.text.trim() && (!c.done || l!.held.has(c.id))).slice(0, TICKS).map((c) => ({ id: `tick:${x.id}:${c.id}`, text: clip(c.text, 120), on: c.done, ...(may ? {} : { off: true as const }) })) };
  }) }];
  return [{ id: s, k: 'jots', ink: s === 'trips' ? 'trip' : 'note', title, href, items: all.slice(0, s === 'trips' ? TRIPS : NOTES).map((x) => jot(x, o)) }];
}
/** The round buttons. Those with something to show are in the order they're down the page, so that the bar and the page go the same way, and the rest go to a page of their own. */
function jumpOf(has: ReadonlySet<string>, sorts: Sort[], o: { mail: boolean; letters?: boolean; bill?: boolean }): Part {
  const all = [...(o.mail ? [{ id: 'mail', label: 'Mail', glyph: 'mail', href: '/mail', ...(o.letters ? { fresh: true as const } : {}) }] : []), { id: 'money', label: 'Money', glyph: 'money', href: '/money', ...(o.bill ? { fresh: true as const } : {}) }, ...sorts.map((s) => ({ id: s as string, label: KINDS[s][0], glyph: KINDS[s][1], href: hrefFor(s) }))];
  return { id: 'jump', k: 'jump', items: [...all.filter((j) => has.has(j.id)), ...all.filter((j) => !has.has(j.id))] };
}
/** What's always at its foot, and in its corner. */
const REST: Row[] = [{ id: 'every', title: 'Everything', glyph: 'library', href: '/library?kind=all' }, { id: 'routes', title: 'Routes', glyph: 'route', href: '/fitness/routes' }, { id: 'bin', title: 'Bin', glyph: 'bin', href: '/bin' }];
function cornerOf(guest: boolean): Act[] { const menu: Act = { ...addActs(true, guest ? ['event', 'todo', 'note', 'list', 'route', 'trip'] : undefined)[0]! }; menu.acts = [...menu.acts!, { id: 'add:folder', label: 'Folder', glyph: 'folder' }]; return [{ id: 'search', label: 'Find', glyph: 'search', href: '/search' }, menu]; }
export function roomsPaper(o: RoomsIn): Omit<Paper, 'at'> {
  const mail = o.post ? postOf(o.post) : [], cash = o.purse && !o.noMoney ? [purseOf(o.purse)] : [], sorts = sortsIn(o.all), rooms = [...mail, ...cash, ...sorts.flatMap((s) => kept(s, o))], has = new Set(rooms.map((x) => x.id));
  return { title: headline(o), look: 'plain', parts: [
    jumpOf(has, sorts, { mail: o.post !== undefined, letters: !!o.post && !!(o.post.unread || o.post.ask), bill: !!o.purse?.soon && !o.noMoney }), ...o.notes0,
    ...(o.pinned.length ? [{ id: 'top', k: 'jots', ink: 'top', title: 'At the top', href: '/library?kind=all', items: o.pinned.slice(0, 6).map((x) => jot(x, o)) } satisfies Part] : []), ...rooms,
    ...list('rest', REST),
  ], acts: cornerOf(o.guest), ...(o.ready ? {} : { waiting: true }) };
}

/* ---- as the app may keep it ---- */
/** An answer of what's kept, and whether it has come and is right. */
export interface Answer { data: { items: Kept[]; pinned?: Kept[] } | undefined; error: unknown; waiting: boolean }
/** All that the kept page is made from. Letters, money, trips, what's in a list, what's been opened and pictures aren't here to be put on it. */
export interface KeptIn { /** newest first, with those at the top */ all: Answer; files: Answer; notes: Answer; lists: Answer; /** the day a file came, by its id: only where the page itself says when it did */ days: ReadonlyMap<string, string>; /** Mail's theirs */ mail: boolean; guest: boolean }
/** What a thing is called and where it opens: all that's kept of one. */
interface Named { id: string; type: 'document'; kind: 'file' | 'note' | 'list'; title: string }
const MAYBE = ['file', 'note', 'list'] as const;
/** Only a note, a list or a file, and only its name. One that's sealed isn't there at all: there's nothing to say that something is. */
const names = (all: Kept[], only?: Named['kind']): Named[] => all.flatMap((x) => { const kind = MAYBE.find((k) => k === x.kind); return x.type === 'document' && kind && !x.sealed && (!only || only === kind) ? [{ id: x.id, type: x.type, kind, title: x.title || 'Untitled' }] : []; });
/** Library as the app may keep it to open on (keep.ts): the names of notes, lists and files, and the ways to everything. It's made from what's named here and nothing else, never by taking parts out of the page above.
 *  Mail, Money and trips are only buttons, which is how the page above has them until it knows what's in them: nothing's said of what is, nor that nothing is.
 *  Somebody with nothing to name has one too, with only those ways on it: it takes the place of the one before, so that a name goes from it when the last thing there was has. Null: not all of it is known. */
export function keptRooms(o: KeptIn): Omit<Paper, 'at'> | null {
  const { all, files, notes, lists } = o; if ([all, files, notes, lists].some((r) => !r.data || r.error || r.waiting)) return null;
  const link = (x: Named) => ({ id: x.id, title: x.title, href: hrefOf(x) }), top = names(all.data!.pinned ?? []).slice(0, 6), own = { files: names(files.data!.items, 'file').slice(0, SHEETS), notes: names(notes.data!.items, 'note').slice(0, NOTES), lists: names(lists.data!.items, 'list').slice(0, LISTS) };
  const room = (s: Sort): Part[] => {
    // (with no files, there's still the way to begin with one: the page above always has it then, and what's under it is where it'll be)
    const none = s === 'files' && !own.files.length && !o.guest; if (s === 'trips' || !own[s].length && !none) return []; const of = { id: s, title: KINDS[s][0], href: hrefFor(s) };
    return s === 'files' ? [{ ...of, k: 'sheets', items: own.files.map((x) => { const day = o.days.get(x.id); return { ...link(x), ...(day ? { detail: day } : {}), glyph: glyphOf(x) }; }), ...(none ? { add: SCAN } : {}) }] : s === 'notes' ? [{ ...of, k: 'jots', ink: 'note', items: own.notes.map(link) }] : [{ ...of, k: 'lists', lists: own.lists.map((x) => ({ ...link(x), left: '', items: [] })) }];
  };
  const sorts = sortsIn(names(all.data!.items)), rooms = sorts.flatMap(room);
  return { title: 'Library', look: 'plain', parts: [jumpOf(new Set(rooms.map((x) => x.id)), sorts, { mail: o.mail }), ...(top.length ? [{ id: 'top', k: 'jots', ink: 'top', title: 'At the top', href: '/library?kind=all', items: top.map(link) } satisfies Part] : []), ...rooms, ...list('rest', REST)], acts: cornerOf(o.guest) };
}
