// The page Ask makes to answer something, as the app draws it (ios/Native/Mind): one part that's the whole of it (./parts-mind.ts), from what Ask's mind has
// kept of what they asked (screens/ask/mind/mind.ts). What's said is the mind's own words, checked there against what was found. What's made sure of here is that it can
// be drawn: nothing half there, too long, or leading anywhere but InFlite; that ids stay as they were, so nothing jumps as words arrive; and that the gold button says
// what it does. Pure: ./mind.tsx has the page's side.
import type { Minded } from '../screens/ask/mind/types.ts'; import { talkOf } from '../screens/ask/mind/talk-now.ts'; import type { Sending } from '../screens/ask/mind/talk-types.ts';
import { dayAt } from '../parts/words.ts';
import { upTo } from './bits.ts';
import { HOW } from '../screens/ask/next/on.ts';
import { GOLD, LABEL, labelOf, line, told } from './mind-gold.ts'; import { figOf, heldOn } from './mind-held.ts'; import { footOf, isCare, isLooking, looksBack, missingSaid, saidOf, type FootSeen } from './mind-line.ts';
import type { Act, Paper, Part, Scene } from './paper.ts';
import type { Block, Find, MindPicture, MindShown, Pill, Pin } from './parts-mind.ts';
export { labelOf, sends } from './mind-gold.ts';

/** As much as there may be of anything on it. (`words` is Ask's own, `kept` something it's written for them, which is never cut: they may be changing it) */
export const LIMITS = { blocks: 24, finds: 12, rows: 40, keys: 40, bits: 60, figures: 6, list: 120, heads: 5, table: 60, lines: 40, chips: 6, openers: 6, pins: 16, ways: 12, bars: 80, points: 240, marks: 8, title: 120, says: 400, asked: 240, line: 300, cell: 90, words: 6000, kept: 30_000, label: LABEL, gold: GOLD, pill: 60, how: 40 } as const;
/** What's pressed on it, and what for. */
export type Press = 'keep' | 'drop' | 'undo' | 'stop' | 'again' | 'new' | 'say' | 'carry' | 'rest' | 'use' | { say: string } | { edit: string; /** the page it's on, where that isn't the one they've just asked something of */ of?: string } | { eye: 'camera' | 'photos' } | { show: string } | /** what they've said of a figure they're holding, by its fact */ { fig: string };

/* ---- one that can be drawn ---- */
const L = LIMITS, one = (n: number) => Math.min(1, Math.max(0, Math.round(n * 1e4) / 1e4)), real = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n), part = (n: unknown) => real(n) ? one(n) : 0;
/** Its own line breaks are part of what it says: a poem's are most of it. */
const long = (s: string | undefined, most: number): string => { const t = (s ?? '').replace(/[^\S\n]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim(); return t.length > most ? `${upTo(t, most - 1).trimEnd()}…` : t; };
/** Only ever somewhere in InFlite. */
const HERE = /^\/(?![/\\])/, to = (href: string | undefined): { href?: string } => href && HERE.test(href) ? { href } : {};
/** Each with an id of its own, which is the one it had: a second by the same name is told apart by its place. */
function apart<T extends { id: string }>(all: readonly T[]): T[] { const had = new Set<string>(); return all.map((x) => { let id = x.id; for (let n = 2; had.has(id); n++) id = `${x.id}:${n}`; had.add(id); return id === x.id ? x : { ...x, id }; }); }
/** On a day's arc one thing may be there twice, by the one id: where it was, as a ring, and where it'd go. That's what makes it travel. */
const pinned = (all: readonly Pin[]): Pin[] => { const was = all.filter((x) => x.is === 'was'), now = apart(all.filter((x) => x.is !== 'was')), rings = apart(was); return all.map((x) => x.is === 'was' ? rings.shift()! : now.shift()!); };
/** Evenly thinned, both ends kept. */
const thin = <T>(all: readonly T[], most: number): T[] => all.length <= most ? [...all] : Array.from({ length: most }, (_, i) => all[Math.round(i * (all.length - 1) / (most - 1))]!);
/** A picture there's enough of to draw, with everything in it where it can be. */
export function pictured(p: MindPicture | undefined): MindPicture | undefined {
  if (!p) return undefined; const says = line(p.says) || 'A picture of it'; switch (p.p) {
    case 'day': { const up = real(p.up) ? p.up : 7, down = real(p.down) && p.down > up ? p.down : up + 10, wet = (p.wet ?? []).filter(([a, b]) => real(a) && real(b) && b > a); return { p: 'day', pins: pinned(p.pins.filter((x) => real(x.at)).slice(0, L.pins)).map((x) => ({ ...x, time: line(x.time, 20) })), ...(wet.length ? { wet, ...(p.wetSaid ? { wetSaid: line(p.wetSaid, 30) } : {}) } : {}), up, down, says }; }
    case 'line': { if (p.points.length < 2) return undefined; const n = p.points.length, end = Math.min(n, L.points) - 1, /* (places along it are by its points, or, where none's past 1, how far along) */ far = [p.now, p.flag?.at, ...p.dip ?? []].some((x) => real(x) && x > 1), at = (x: number) => far ? Math.min(end, Math.max(0, n > L.points ? Math.round(x * end / (n - 1)) : x)) : one(x); return { p: 'line', points: thin(p.points, L.points).map(part), ...((p.was?.length ?? 0) > 1 ? { was: thin(p.was!, L.points).map(part) } : {}), ...(real(p.now) ? { now: at(p.now) } : {}), ...(p.dip && p.dip.every(real) && p.dip[1] > p.dip[0] ? { dip: [at(p.dip[0]), at(p.dip[1])] } : {}), ...(p.flag && real(p.flag.at) ? { flag: { at: at(p.flag.at), label: line(p.flag.label, 40) } } : {}), says }; }
    case 'bars': return p.items.length ? { p: 'bars', items: p.items.slice(0, L.bars).map((x) => ({ ...x, part: part(x.part) })), ...(p.flag ? { flag: true } : {}), says } : undefined;
    case 'climb': return p.heights.length < 2 ? undefined : { p: 'climb', heights: thin(p.heights, L.points).map(part), marks: p.marks.filter((m) => real(m.from) && real(m.to) && m.to > m.from).slice(0, L.marks).map((m) => ({ from: one(m.from), to: one(m.to), label: line(m.label, 40), hard: m.hard })), says };
    case 'effort': { const some = (all: (number | null)[]) => thin(all, L.points).map((n) => n === null ? null : part(n)); return p.bars.length < 2 && p.heart.length < 2 ? undefined : { p: 'effort', bars: some(p.bars), heart: some(p.heart), marks: p.marks.filter((m) => real(m.at)).slice(0, L.marks).map((m) => ({ at: one(m.at), label: line(m.label, 40) })), says }; }
    case 'ways': { const lines = p.lines.filter((x) => x.line.length > 1).slice(0, L.ways); return lines.length ? { p: 'ways', lines, ...(p.at?.every(real) ? { at: p.at } : {}), says } : undefined; }
    case 'photo': return p.pic ? { ...p, says } : undefined; case 'swap': return { ...p, says };
  }
}
const found = (x: Find, still: boolean): Find => { const { going, href, detail, ...rest } = x; return { ...rest, title: line(x.title), ...(detail ? { detail: line(detail) } : {}), ...to(href), ...(going && still ? { going } : {}) }; };
/** A block there's something in, or null. Those that can be changed are told by their id, so an id here says it's a block's (`b:`). */
function sound(x: Block, does: Record<string, Press>): Block | null {
  const id = `b:${x.id}`, edits = () => { does[id] = { edit: x.id }; }; switch (x.b) {
    case 'finds': { const items = apart(x.items.filter((f) => f.title.trim()).slice(0, L.finds)).map((f) => found(f, false)); return items.length ? { id, b: 'finds', items } : null; }
    case 'rows': { const items = apart(x.items.filter((r) => r.title.trim()).slice(0, L.rows)).map(({ href, ...r }) => ({ ...r, title: line(r.title), ...(r.detail ? { detail: line(r.detail) } : {}), ...to(href) })); return items.length ? { id, b: 'rows', items } : null; }
    case 'keys': return x.items.length ? { id, b: 'keys', items: x.items.slice(0, L.keys).map((k) => ({ ...k, name: line(k.name), ...(k.end ? { end: line(k.end, 40) } : {}) })) } : null;
    case 'blocks': return x.items.length ? { id, b: 'blocks', items: x.items.slice(0, L.bits).map((i) => ({ wide: part(i.wide), high: part(i.high), zone: Math.min(7, Math.max(1, Math.round(i.zone) || 1)) })), says: line(x.says) || 'The parts of it' } : null;
    case 'figures': { const items = x.items.filter((f) => f.value.trim()).slice(0, L.figures).map((f) => ({ value: line(f.value, 24), label: line(f.label, 40) })); return items.length ? { id, b: 'figures', items } : null; }
    case 'words': { const text = long(x.text, L.words); return text ? { ...x, id, text } : null; }
    case 'list': { const items = x.items.map((i) => line(i)).filter(Boolean); return items.length ? { ...x, id, ...(x.title ? { title: line(x.title, L.title) } : {}), items: items.slice(0, L.list) } : null; }
    // (every row as wide as its headings, or it would be drawn askew)
    case 'table': { const heads = x.heads.slice(0, L.heads).map((h) => line(h, L.cell)), rows = x.rows.filter((r) => r.some((c) => c.trim())).slice(0, L.table).map((r) => heads.map((_, i) => line(r[i], L.cell))); return heads.length && rows.length ? { id, b: 'table', ...(x.title ? { title: line(x.title, L.title) } : {}), heads, rows } : null; }
    case 'source': { const { href, ...rest } = x, lines = x.lines.filter((l) => l.text.trim()).slice(0, L.lines).map((l) => ({ text: long(l.text, 1200), ...(l.lit ? { lit: true as const } : {}) })); return lines.length ? { ...rest, id, who: line(x.who, L.title), ...to(href), lines } : null; }
    case 'draft': edits(); return { ...x, id, to: line(x.to, L.title), ...(x.subject ? { subject: line(x.subject, L.title) } : {}), text: long(x.text, L.kept) }; case 'wrote': if (!x.text.trim()) return null; edits(); return { ...x, id, ...(x.title ? { title: line(x.title, L.title) } : {}), text: long(x.text, L.kept) };
    // (one that leads nowhere is something to say: its label, or what's said for it where that's longer)
    case 'chips': { const items = apart(x.items.filter((a) => a.label.trim()).slice(0, L.chips).map((a): Act => { const aid = `${id}:${a.id}`, label = line(a.label, L.pill); if (!to(a.href).href) does[aid] = { say: a.id.startsWith('say:') ? a.id.slice(4) : a.label.trim() }; return { id: aid, label, ...(a.glyph ? { glyph: a.glyph } : {}), ...to(a.href) }; })); return items.length ? { id, b: 'chips', items } : null; }
    // (a line of its own among the words, as under a photo of a race: how fit they'd be, with a mark on the day)
    case 'line': { const p = pictured({ p: 'line', points: x.points, ...(x.flag ? { flag: x.flag } : {}), says: x.says }); return p?.p === 'line' ? { id, b: 'line', points: p.points, ...(p.flag ? { flag: p.flag } : {}), says: p.says } : null; }
    default: return null;
  }
}

/* ---- where it's looked at from ---- */
const DAY = /(?:\/day\/|[?&]day=)(\d{4}-\d\d-\d\d)\b/, READ = new Set<Block['b']>(['source', 'table', 'wrote', 'list', 'draft']), FIT = new Set<MindPicture['p']>(['line', 'bars', 'climb', 'effort']);
/** What a page is about, which is what's behind it. `day`: that day's own light and weather, at `at` minutes after midnight where there's a time that matters. `fit`: Fitness's. `here`: as it is where they are. `none`: words to read, or a map or a picture of its own. */
export type About = { is: 'day'; day: string; at?: number } | { is: 'fit' | 'here' | 'none' };
export function aboutOf(m: Minded | undefined): About {
  if (!m) return { is: 'here' }; const p = m.picture ?? m.change?.picture, blocks = [...(m.change?.blocks ?? []), ...(m.reply?.blocks ?? [])];
  if (p && FIT.has(p.p)) return { is: 'fit' }; if (p?.p === 'ways' || p?.p === 'photo' || m.pic) return { is: 'none' };
  const hrefs = blocks.flatMap((b) => b.b === 'rows' || b.b === 'finds' ? b.items.map((i) => i.href ?? '') : []).concat(m.finds.map((f) => f.href ?? '')), day = m.day ?? m.change?.day ?? hrefs.map((h) => DAY.exec(h)?.[1]).find(Boolean), days = !!p || blocks.some((b) => b.b === 'rows'), reads = !days && blocks.some((b) => READ.has(b.b));
  if (day && !reads) { const pins = p?.p === 'day' ? p.pins : [], lit = pins.find((x) => x.is === 'new') ?? pins.find((x) => x.is === 'found'); return { is: 'day', day, ...(lit && real(lit.at) ? { at: Math.min(1439, Math.max(0, Math.round(lit.at * 60))) } : {}) }; }
  if (/^\/fitness(?:\/|$)/.test(m.on) && !reads) return { is: 'fit' }; if (!m.reply) return { is: /^\/(?:mail|note|item|file)\b/.test(m.on) ? 'none' : 'here' };
  return { is: reads ? 'none' : 'here' };
}
const NAMES: [RegExp, string][] = [[/^\/$/, 'Today'], [/^\/week/, 'Week'], [/^\/month/, 'Month'], [/^\/day\//, 'Day'], [/^\/mail(?:$|\/new)/, 'Mail'], [/^\/mail\//, 'Email'], [/^\/money/, 'Money'], [/^\/weather/, 'Weather'], [/^\/fitness/, 'Fitness'], [/^\/people\/(?:chat|group)\//, 'Chat'], [/^\/people/, 'People'], [/^\/trip/, 'Trip'], [/^\/library|^\/bin/, 'Library'], [/^\/astra/, 'Astra'], [/^\/settings/, 'Settings'], [/^\/(?:note|list|file)\//, 'Library'], [/^\/search/, 'Search']];
/** Back to the page they asked from. None where that's Ask itself. */
export function upOf(on: string): Pick<Paper, 'up'> { const p = on.split(/[?#]/)[0]!; return !HERE.test(p) || /^\/ask(?:\/|$)/.test(p) ? {} : { up: { href: on, label: NAMES.find(([w]) => w.test(p))?.[1] ?? 'Back' } }; }

/* ---- which of them it is ---- */
/** InFlite's own offer, and not something they asked. */
export const isOffer = (m: Minded): boolean => m.first === true;
/** What's behind a talk's pages: what its first was about, and the same for all of it, so that the lake doesn't change as they go on. The first that has something to be behind it: a letter hasn't. */
export function behindOf(talk: readonly Minded[], of: Minded | undefined): About { for (const m of talk) { const x = aboutOf(m); if (!isLooking(m) && x.is !== 'none') return x; } return aboutOf(of); }
/** What's on the page, of all that's been asked: the one they've gone back to or opened, and otherwise the last. An offer isn't until it's opened. */
export const shownOf = (all: readonly Minded[], id: string | undefined): Minded | undefined => (id ? all.find((m) => m.id === id) : undefined) ?? all.filter((m) => !isOffer(m) && !m.heard).at(-1);
/** The one that's to be said on Today, if there is one: made, not begun on or put away, and today's. */
export const offeredOf = (all: readonly Minded[], gone: readonly string[], today: string, zone: string): Minded | undefined => all.findLast((m) => isOffer(m) && m.state === 'made' && !!m.reply && !gone.includes(m.id) && dayAt(zone, m.at) === today);

/* ---- how they are ---- */
/** It goes to somebody, or has. */
const goesOut = (m: Minded): boolean => [...m.change?.blocks ?? [], ...m.reply?.blocks ?? []].some((b) => b.b === 'draft') || !!m.change && (told(m.change).who.length > 0 || m.change.steps.some((s) => s.do === 'draft' || s.do === 'rsvp' || s.do === 'settle'));
/** The one line under the title. It's there only while it's still so, and never where the page says who to ring, asks them how they are, or has something that goes to somebody: nobody's to wonder whether they'd be told. */
export function howLine(m: Minded | undefined, still: boolean | undefined): MindShown['how'] {
  const l = m?.how?.line; if (!HOW.on || !still || !l || !m.reply || m.how!.asks || isCare(m) || goesOut(m)) return undefined; const says = line(l.says), heard = line(l.heard); return says && [...says].length <= L.how && heard.startsWith('How you are: ') ? { says, heard } : undefined;
}

/* ---- the page ---- */
export interface MindSeen {
  /** what's on it: the last thing asked, or one they've gone back to. None: nothing's been asked */ of?: Minded; /** what else has been asked since it was last begun afresh, the oldest first */ others: readonly Minded[];
  /** what they could ask, theirs first. Undefined: still being read */ openers?: readonly { line: string; as: string; glyph?: string }[]; /** waiting for a yes */ plans: readonly { id: string; title: string }[]; /** there are conversations from before */ past: boolean; /** what the shell says */ shell: readonly Part[];
  /** the app has a camera to look with */ eyes: boolean; /** what's behind it. Null: nothing's known of the weather, or it's hidden */ scene?: Scene | null; about: About; /** what's inside its ten seconds, before it goes to somebody */ sending?: Sending | null; /** they've said how they are, or Fitness has been told, and it's still so (../screens/ask/next/how-keep.ts): only then does a page say it */ still?: boolean; /** what's on it can be held to see where it's from: an app that says it can (./here.ts, `holds`), and the web's own page */ holds?: boolean;
  /** all of what makes it one talk, for an app that has the line at the foot (./here.ts, `talks`), and the web's own page. Left out: it's as it was before there was one. `rests`: they're at Ask's start with one going. `from`: where they came to Ask from. `people`: as in ./mind-line.ts */
  talk?: { all: readonly Minded[]; waits?: Minded; rests: boolean; today: string; zone: string; from?: string; people?: readonly string[] };
}
export type Page = { paper: Omit<Paper, 'at'>; does: Record<string, Press> };
/** What the shell says over every page, in what this one's made of. (What's found is gone to and never pressed, so what's pressed on one of these is under it) */
const shelled = (all: readonly Part[]): Block[] => all.flatMap((p): Block[] => p.k === 'say' ? [{ id: `shell:${p.id}`, b: 'words', text: p.text, quiet: true }] : p.k === 'list' ? [{ id: `shell:${p.id}`, b: 'finds', items: p.rows.map((r) => ({ id: r.id, glyph: r.glyph ?? 'alert', tone: 'sun' as const, title: r.title, ...to(r.acts?.find((a) => a.href)?.href) })) }, ...p.rows.flatMap((r) => r.acts?.filter((a) => !a.href) ?? []).slice(0, 1).map((a): Block => ({ id: `shell:${p.id}:do`, b: 'chips', items: [a] }))] : []);
const EYES: Act[] = [{ id: 'eye:camera', label: 'Take a picture of something', glyph: 'image' }, { id: 'eye:photos', label: 'Choose a picture', glyph: 'library' }];
const KEPT = (past: boolean): Act[] => [...(past ? [{ id: 'earlier', label: 'Earlier', glyph: 'clock', href: '/ask/earlier' }] : []), { id: 'memory', label: 'What Ask remembers', glyph: 'lock', href: '/ask/memory' }];
export const SAY = 'say', NOTHING = 'What do you need?', FIRST = 'Something for you';

export const mindPaper = (s: MindSeen): Page => s.talk ? lined(s, s.talk) : page(s);
/** With the foot there was before the line. All that's on the page is made here, for either. */
function page(s: MindSeen): Page {
  const does: Record<string, Press> = { [SAY]: 'say', new: 'new', ...(s.eyes ? { 'eye:camera': { eye: 'camera' }, 'eye:photos': { eye: 'photos' } } : {}) }, m = s.of, plain = s.about.is === 'none', behind: Pick<Paper, 'look' | 'scene'> = plain ? { look: 'plain' } : { look: 'full', ...(s.scene ? { scene: s.scene } : {}) };
  const laid = (title: string, says: string | undefined, mind: MindShown, acts: Act[], more: Pick<Paper, 'up'> = {}): Page => ({ does, paper: { title, ...(says ? { says } : {}), ...behind, parts: [{ id: 'mind', k: 'mind', ...fitted(mind) }], acts, ...more } });
  if (!m) {
    const openers = s.openers?.slice(0, L.openers).map((x, i): Act => { does[`open:${i}`] = { say: x.as }; return { id: `open:${i}`, label: line(x.line, 100), ...(x.glyph ? { glyph: x.glyph } : {}) }; });
    return laid(NOTHING, undefined, { state: 'ready', title: NOTHING, blocks: [...shelled(s.shell), ...(s.plans.length ? [{ id: 'waits', b: 'finds', items: s.plans.slice(0, 3).map((p) => ({ id: p.id, glyph: 'check', tone: 'sun' as const, title: line(p.title), detail: 'Waiting for you', href: `/ask/plan/${encodeURIComponent(p.id)}` })) } satisfies Block] : [])], pill: { field: SAY }, ...(openers?.length ? { openers } : {}) },
      [...(s.eyes ? [{ id: 'eye', label: 'Show it something', glyph: 'image', small: true, acts: EYES }] : []), { id: 'more', label: 'More', glyph: 'more', small: true, acts: KEPT(s.past) }]);
  }
  does.again = 'again'; const was = s.others.filter((x) => x.id !== m.id && x.asked && x.reply).slice(-4), first = isOffer(m), asked = line(m.asked, L.asked), r = m.reply, looking = isLooking(m), writing = looking && !!r, failed = !!m.wrong && !r;
  const corner: Act[] = [{ id: 'more', label: 'More', glyph: 'more', small: true, acts: [...(first && !looking && !m.how?.asks ? (r?.next ?? []).slice(0, 2).map((x, i): Act => { does[`say:${i}`] = { say: x }; return { id: `say:${i}`, label: line(x, L.pill), glyph: 'bell' }; }) : []), { id: 'new', label: 'Start afresh', glyph: 'plus' }, ...(!looking && m.state !== 'busy' && m.state !== 'done' && (asked || m.pic) ? [{ id: 'again', label: 'Ask that again', glyph: 'repeat' }] : []), ...(s.eyes ? EYES : []), ...was.map((x): Act => { does[`was:${x.id}`] = { show: x.id }; return { id: `was:${x.id}`, label: line(x.asked, L.pill), glyph: 'undo' }; }), ...KEPT(s.past)] }];
  const finds = apart(m.finds.filter((f) => f.title.trim()).slice(-L.finds)).map((f) => found(f, looking && !writing)), up = upOf(m.on), picture = pictured(m.picture ?? m.change?.picture ?? (m.pic ? { p: 'photo', pic: m.pic, says: 'What you took a picture of' } : undefined)), over = { ...(asked && !first ? { asked } : {}), ...(picture ? { picture } : {}), ...(first ? { first: true as const } : {}) }, at: Block[] = finds.length ? [{ id: 'finds', b: 'finds', items: finds }] : [];
  // (it's still finding out: what it's doing, and what's in so far)
  if (looking && !writing) { does.stop = 'stop'; return laid(asked || 'Having a look', m.busy ? line(m.busy, L.pill) : undefined, { state: 'look', ...over, blocks: at, pill: { words: line(m.busy, L.pill) || 'Having a think', press: 'stop', busy: true, field: SAY } }, corner, up); }
  if (failed || !r) { const why = line(m.wrong, L.says) || 'That was stopped.', [title, ...rest] = [...why.length > 72 ? ['That didn’t work', why] : [why.replace(/\.$/, '')]]; return laid(title!, rest[0], { state: 'made', ...over, title: title!, ...(rest[0] ? { says: rest[0] } : {}), blocks: at, pill: { words: 'Try again', press: 'again', field: SAY } }, corner, up); }
  const c = m.state === 'done' ? undefined : m.change, done = m.state === 'done', title = line(r.title, L.title) || line(r.figure, 24) || asked || FIRST, says = long(r.says, L.says), figure = line(r.figure, 24);
  /* (once a message has gone, there's nothing to be put in it) */ const own = apart((r.blocks.length ? r.blocks : m.change?.blocks ?? []).filter((b) => m.state !== 'done' || !/^(?:left|put)~/.test(b.id)).slice(0, L.blocks)).flatMap((b) => { const x = sound(b, does); return x ? [x] : []; }), shown = own.some((b) => b.b === 'finds' || b.b === 'source');
  // (where it all came from is always on the page: where its own words don't show that, it goes after them, from the first of them on, so what was found doesn't go and come back)
  // (and a figure's said to be one for as long as there's more to come: a title that's only just begun can look like one)
  const next = [...new Set(r.next.map((x) => line(x, L.pill)).filter(Boolean))].slice(0, 4), how = s.talk ? undefined : howLine(m, s.still), blocks: Block[] = [/* (an app from before the line isn't told of it, so it's words like any other) */ ...(how ? [{ id: 'how', b: 'words', text: how.says, quiet: true } satisfies Block] : []), ...(m.wrong ? [{ id: 'wrong', b: 'words', text: line(m.wrong, L.says) } satisfies Block] : []), ...own, ...(shown ? [] : at)];
  const chips = !c && !writing && m.state !== 'busy' ? next.slice(1) : []; if (chips.length) blocks.push({ id: 'next', b: 'chips', items: chips.map((x, i) => { does[`next:${i + 1}`] = { say: x }; return { id: `next:${i + 1}`, label: x }; }) }); if (!writing && s.shell.length) blocks.push(...shelled(s.shell));
  const pill = (): Pill => {
    // (somebody's about to be told something. For these ten seconds it can be stopped, whichever foot there is, and one that was stopped can be sent after all)
    if (s.sending?.id === m.id) { does.stop = 'stop'; return { words: line(`Sending to ${s.sending.to}`, L.pill), press: 'stop', busy: true, field: SAY }; } if (done && m.unsent && m.change) { does.keep = 'keep'; return { words: line(`Send it to ${m.unsent.to}`, L.pill), press: 'keep', field: SAY }; }
    if (writing) { does.stop = 'stop'; return { words: line(m.busy, L.pill) || 'Writing it down', press: 'stop', busy: true, field: SAY }; } if (m.state === 'busy') return { words: line(m.busy, L.pill) || 'Doing that now', busy: true };
    if (c) { does.keep = 'keep'; does.drop = 'drop'; return { keep: { id: 'keep', label: labelOf(r.keep, c) }, drop: 'drop', field: SAY }; } if (first) does.drop = 'drop';
    if (next[0]) does['next:0'] = { say: next[0] }; return { ...(next[0] ? { words: next[0], press: 'next:0' } : {}), ...(first ? { drop: 'drop' } : {}), field: SAY };
  }, undo = done && m.undo ? { undo: 'undo' } : {}; if (undo.undo) does.undo = 'undo';
  return laid(title, says || undefined, { state: done ? 'done' : 'made', ...over, title, ...(says ? { says } : {}), ...(figure && (figure !== title || writing) ? { figure } : {}), ...(writing ? { writing: true } : {}), blocks, pill: pill(), ...undo }, corner, up);
}

/* ---- the page of a talk ---- */
/** It's how things are now, and what was where before has gone. What it put in is still marked as what's its own: the app draws that white from here on, as it says it's kept. */
const settled = (m: MindShown): Pick<MindShown, 'blocks' | 'picture'> => ({ blocks: m.blocks, ...(m.picture ? { picture: m.picture.p === 'day' ? { ...m.picture, pins: m.picture.pins.filter((x) => x.is !== 'was') } : m.picture } : {}) });
/** Something they'd be waiting to read as it's written. */
const LONG = new Set<Block['b']>(['wrote', 'list', 'table']);
/** The page that stays while what they've just said is thought about: the one they said it on. One that's on its way to something else, or that's being written out, makes way as soon as there are words. */
function staysOf(m: Minded, all: readonly Minded[]): Minded | undefined {
  if (!isLooking(m) || !m.of || m.reply && (m.sort === 'on' || m.sort === 'new' || m.reply.blocks.some((b) => LONG.has(b.b)))) return undefined; const x = all.find((y) => y.id === m.of && y.id !== m.id); return x?.reply && !isLooking(x) ? x : undefined;
}
/** Once it's kept, and while it's being put back, it's how things are. */
const isKept = (m: Minded): boolean => m.state === 'done' || m.state === 'busy' && !!m.undo;
function lined(s: MindSeen, t: NonNullable<MindSeen['talk']>): Page {
  const talk = talkOf(t.all), know = { talk, ...(t.waits ? { waits: t.waits } : {}), today: t.today }, m = s.of && looksBack(s.of, know), seen: FootSeen = { ...(m ? { of: m } : {}), ...know, sending: s.sending ?? null, zone: t.zone, eyes: s.eyes, ...(t.people ? { people: t.people } : {}) }, foot = footOf(seen), { slot } = foot, said = m && saidOf(seen);
  const stays = m && staysOf(m, t.all), under = stays && looksBack(stays, know), on = under ?? m, from = page(on && isKept(on) ? { ...s, of: { ...on, state: 'done' } } : { ...s, ...(on ? { of: on } : {}) }), now = under ? page(s) : from, its = mindOf(from), was = mindOf(now).pill, does: Record<string, Press> = {};
  for (const [id, p] of Object.entries(from.does)) if (!/^(?:next:|was:|keep$|drop$|stop$|undo$)/.test(id)) does[id] = under && typeof p === 'object' && 'edit' in p ? { ...p, of: under.id } : p; does.rest = 'rest';
  // (what's pressed there says what it is: the slot's own, and each page there's a way back to)
  for (const [id, say] of Object.entries(foot.says)) does[id] = { say }; for (const x of [...(said?.rows ?? []), ...(slot?.s === 'quiet' ? slot.items : [])]) { const id = /^was:(.+)$/.exec(x.id)?.[1]; if (id) does[x.id] = { show: id }; }
  if (slot?.s === 'quiet') for (const { id } of slot.items) if (id === 'carry' || id === 'use' || id === 'undo' || id === 'keep' || id === 'again') does[id] = id; if (slot?.s === 'doing' && slot.stop) does.stop = 'stop'; const gold = slot?.s === 'gold' && !slot.going ? slot : undefined; if (gold) { does.keep = 'keep'; does.drop = 'drop'; }
  const first = slot?.s === 'quiet' ? slot.items.find((a) => !a.href) : undefined, busy = slot?.s === 'doing' ? { words: slot.words, ...(slot.stop ? { press: slot.stop } : {}), busy: true as const } : slot?.s === 'gold' && slot.going ? { words: was.words ?? 'Doing that now', busy: true as const } : undefined;
  const leaves = !gold && !busy && !!m && isOffer(m) && !isKept(m); if (leaves) does.drop = 'drop'; const pill: Pill = { ...(busy ?? (gold ? { keep: { id: 'keep', label: gold.label }, drop: 'drop' } : { ...(first ? { words: first.label, press: first.id } : {}), ...(leaves ? { drop: 'drop' } : {}) })), field: SAY, line: foot.line, ...(slot ? { slot } : {}), ...(foot.next ? { next: foot.next } : {}) };
  if (!m) return { does, paper: { ...from.paper, parts: [{ id: 'mind', k: 'mind', ...fitted({ ...its, pill }) }], ...(upOf(t.from ?? '').up ? upOf(t.from!) : { up: { href: '/', label: 'Today' } }) } };
  const kept = isKept(on!), how = howLine(on, s.still), after = kept ? on!.after : undefined, title = (after && line(after.title, L.title)) || line(missingSaid(on!), L.title) || from.paper.title, says = after ? long(after.says, L.says) : from.paper.says, asked = line((m.state === 'done' || m.state === 'busy' && !!m.undo) && m.pressed || m.asked, L.asked), looking = isLooking(m) && (!!under || !m.reply), back = kept && m.state === 'done' && m.undo ? { undo: 'undo' } : {}; if (back.undo) does.undo = 'undo';
  const { asked: _, title: __, says: ___, figure, undo: ____, pill: _____, writing, picture, blocks, state, first: offered, ...rest } = its, all = blocks.filter((b) => b.id !== 'next'), so = kept ? settled({ ...its, blocks: all }) : { blocks: all, ...(picture ? { picture } : {}) };
  // (nothing's held while it's being thought about or written, or on a page that says who to ring)
  const held = s.holds && m === on && !looking && !writing && !after && !isCare(m) ? heldOn(m, title, says, t.today) : []; for (const x of held) does[figOf(x.id)] = { fig: x.id };
  const mind: MindShown = { ...rest, state: looking ? 'look' : kept ? 'done' : state, ...(looking && kept ? { kept: true as const } : {}), ...(asked && !isOffer(m) ? { asked } : {}), ...(looking && !under ? {} : { title }), ...(looking && !under || !says ? {} : { says }), ...(looking && !under || !how ? {} : { how }), ...(held.length ? { held } : {}), ...(figure && !after ? { figure } : {}), ...(writing && !under ? { writing } : {}), ...so, pill, ...(offered && !under ? { first: offered } : {}), ...back, ...(said ? { said } : {}) };
  const acts = now.paper.acts?.map((a) => a.id !== 'more' ? a : { ...a, acts: (a.acts ?? []).filter((x) => !(said && x.id.startsWith('was:'))).map((x) => x.id === 'new' ? { ...x, label: 'Start something new' } : x) }); for (const a of acts?.flatMap((x) => x.acts ?? []) ?? []) { const p = now.does[a.id]; if (p && !does[a.id]) does[a.id] = p; }
  const { says: ______, up: _______, ...paper } = from.paper; return { does, paper: { ...paper, title, ...(says ? { says } : {}), ...(now.paper.up ? { up: now.paper.up } : {}), parts: [{ id: 'mind', k: 'mind', ...fitted(mind) }], ...(acts ? { acts } : {}) } };
}
const mindOf = (p: Page): MindShown => { const { k: _, id: __, ...m } = p.paper.parts[0] as { k: 'mind'; id: string } & MindShown; return m; };

/** Under what one paper may be. What can't be all there is cut from its end, and it says so: never what they're to send or keep, which is what they'd be saying yes to. */
const ROOM = 180_000, bytes = (x: unknown) => new TextEncoder().encode(JSON.stringify(x)).length;
export function fitted(m: MindShown): MindShown {
  if (bytes(m) <= ROOM) return m; const blocks = m.blocks.filter((b) => b.id !== 'short'); for (let i = blocks.length - 1; i >= 0 && bytes({ ...m, blocks }) > ROOM; i--) if (blocks[i]!.b !== 'draft' && blocks[i]!.b !== 'wrote' && blocks[i]!.b !== 'rows') blocks.splice(i, 1);
  return { ...m, blocks: [...blocks, { id: 'short', b: 'words', text: 'There was more than fits here.', quiet: true }] };
}

/* ---- what it offers itself, as a line on Today ---- */
const SIGN: Partial<Record<MindPicture['p'], string>> = { day: 'calendar', line: 'fitness', bars: 'fitness', climb: 'mountain', effort: 'heart', swap: 'repeat', ways: 'route' };
/** What Today says of the question that's asked three days after somebody said they weren't well. Anybody may see Today, so it's all there is of it there. */
export const NOW = 'How are you now?';
/** One line with a glyph, which opens it as a page. It can be put away there. */
export function offerPart(m: Minded): Part {
  if (m.how?.asks) return { id: 'offer', k: 'list', rows: [{ id: 'offer', title: NOW, glyph: 'day', href: `/ask?first=${encodeURIComponent(m.id)}`, acts: [{ id: 'offer:no', label: 'Not now' }] }] };
  const r = m.reply!, says = line(r.says, 140), p = m.picture ?? m.change?.picture; return { id: 'offer', k: 'list', rows: [{ id: 'offer', title: line(r.title, 90), ...(says ? { detail: says } : {}), glyph: (p && SIGN[p.p]) ?? m.finds[0]?.glyph ?? 'day', href: `/ask?first=${encodeURIComponent(m.id)}`, acts: [{ id: 'offer:no', label: 'Not now' }] }] };
}

/* ---- what they could ask ---- */
/** What a mind can do that nobody would think to try, one or two at a time and another tomorrow. Each stands by itself, whoever's asking. */
export const COULD: readonly { line: string; glyph: string }[] = [{ line: 'What needs me in my mail?', glyph: 'mail' }, { line: 'Plan me a weekend away', glyph: 'trip' }, { line: 'What’s worth moving this week?', glyph: 'calendar' }, { line: 'Write a shopping list for a curry', glyph: 'list' }, { line: 'How’s my training going?', glyph: 'fitness' }, { line: 'What should I wear out today?', glyph: 'weather' }, { line: 'Help me word something awkward', glyph: 'note' }, { line: 'What have I got wrong about this week?', glyph: 'calendar' }, { line: 'What did I do last month?', glyph: 'clock' }];
/** Theirs first, then some of what else it can do, then what anybody might ask. */
export function toAsk(own: readonly { line: string; as: string }[], today: string, most = 5): { line: string; as: string; glyph?: string }[] {
  const n = Number(today.replaceAll('-', '')) % COULD.length, could = [0, 4].map((i) => COULD[(n + i) % COULD.length]!), theirs = own.slice(0, most - 2), out = [...theirs, ...could.filter((x) => !theirs.some((o) => o.line === x.line)).map((x) => ({ ...x, as: x.line }))]; return out.slice(0, most);
}
