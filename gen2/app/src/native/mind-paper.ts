// The page Ask makes to answer something, as the app draws it (ios/Native/Mind): one part that's the whole of it (./parts-mind.ts), from what Ask's mind has
// kept of what they asked (screens/ask/mind/mind.ts). What's said is the mind's own words, checked there against what was found. What's made sure of here is that it can
// be drawn: nothing half there, too long, or leading anywhere but InFlite; that ids stay as they were, so nothing jumps as words arrive; and that the gold button says
// what it does. Pure: ./mind.tsx has the page's side.
import type { Change, Minded } from '../screens/ask/mind/types.ts';
import { dayAt } from '../parts/words.ts';
import { upTo } from './bits.ts';
import type { Act, Paper, Part, Scene } from './paper.ts';
import type { Block, Find, MindPicture, MindShown, Pill, Pin } from './parts-mind.ts';

/** As much as there may be of anything on it. (`words` is Ask's own, `kept` something it's written for them, which is never cut: they may be changing it) */
export const LIMITS = { blocks: 24, finds: 12, rows: 40, keys: 40, bits: 60, figures: 6, list: 120, heads: 5, table: 60, lines: 40, chips: 6, openers: 6, pins: 16, ways: 12, bars: 80, points: 240, marks: 8, title: 120, says: 400, asked: 240, line: 300, cell: 90, words: 6000, kept: 30_000, label: 24, pill: 60 } as const;
/** What's pressed on it, and what for. */
export type Press = 'keep' | 'drop' | 'undo' | 'stop' | 'again' | 'new' | 'say' | { say: string } | { edit: string } | { eye: 'camera' | 'photos' } | { show: string };

/* ---- one that can be drawn ---- */
const L = LIMITS, one = (n: number) => Math.min(1, Math.max(0, Math.round(n * 1e4) / 1e4)), real = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n), part = (n: unknown) => real(n) ? one(n) : 0;
const line = (s: string | undefined, most: number = L.line): string => { const t = (s ?? '').replace(/\s+/g, ' ').trim(); return t.length > most ? `${upTo(t, most - 1).trimEnd()}…` : t; };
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

/* ---- the gold button ---- */
const DOING = /^(?:yes[, ]+)?(?:please )?(?:keep|add|send|move|swap|start|begin|change|put|make|save|remove|delete|cancel|clear|take|tick|mark|write|remind|invite|reply|answer|tell|ask|message|do|set|plan|share|skip|rest|ease|shorten|cut|finish|book|bring|switch|drop|turn|use|have|give|leave|go|meet|try|update|rename|pack|fix|join|say|accept|decline|let|pause|carry|repeat|fit|train|ride|run|stick|undo|restore|spread|split|push|pull|hold|get|buy|ring|call|pick|choose|pin)\b/i;
const SENDS = /\b(?:send|tell|reply|answer|message|invite|ask|write to|email|text|let \S+ know|say)\b/i, TAKES = /\b(?:remove|delete|cancel|clear|take|drop|bin|skip|get rid)\b/i, NEVER = /\b(?:pay|buy|order|book|ring|call)\b/i;
/** Whether keeping it tells somebody something. */
export const sends = (c: Pick<Change, 'steps' | 'blocks' | 'acts'>): boolean => c.steps.some((s) => s.do === 'draft' || s.do === 'rsvp' || s.do === 'settle') || c.blocks.some((b) => b.b === 'draft') || !!c.acts?.some((a) => SENDS.test(a.say));
const takes = (c: Pick<Change, 'steps' | 'acts'>): boolean => c.steps.length > 0 && !c.acts?.length && c.steps.every((s) => s.do === 'remove');
/** What the gold button says: the mind's own words for it, where they're short, begin with something to do, and are true of what pressing it does. Otherwise the change's own. */
export function labelOf(said: string | undefined, c: Pick<Change, 'steps' | 'blocks' | 'acts' | 'keep'>): string {
  const own = line(c.keep, 40) || 'Keep it', s = line(said, 200).replace(/[.!…\s]+$/, ''), t = `${s.charAt(0).toUpperCase()}${s.slice(1)}`; if (!t || [...t].length >= L.label || !DOING.test(t) || /[?;\n]|:(?!\d)/.test(t)) return own;
  return SENDS.test(t) !== sends(c) || TAKES.test(t) !== takes(c) && (takes(c) || /\b(?:remove|delete|cancel)\b/i.test(t) && !c.steps.some((x) => x.do === 'remove' || x.do === 'rsvp')) || NEVER.test(t) && !NEVER.test(own) ? own : t;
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
/** What's on the page, of all that's been asked: the one they've gone back to or opened, and otherwise the last. An offer isn't until it's opened. */
export const shownOf = (all: readonly Minded[], id: string | undefined): Minded | undefined => (id ? all.find((m) => m.id === id) : undefined) ?? all.filter((m) => !isOffer(m)).at(-1);
/** The one that's to be said on Today, if there is one: made, not begun on or put away, and today's. */
export const offeredOf = (all: readonly Minded[], gone: readonly string[], today: string, zone: string): Minded | undefined => all.findLast((m) => isOffer(m) && m.state === 'made' && !!m.reply && !gone.includes(m.id) && dayAt(zone, m.at) === today);

/* ---- the page ---- */
export interface MindSeen {
  /** what's on it: the last thing asked, or one they've gone back to. None: nothing's been asked */ of?: Minded; /** what else has been asked since it was last begun afresh, the oldest first */ others: readonly Minded[];
  /** what they could ask, theirs first. Undefined: still being read */ openers?: readonly { line: string; as: string; glyph?: string }[]; /** waiting for a yes */ plans: readonly { id: string; title: string }[]; /** there are conversations from before */ past: boolean; /** what the shell says */ shell: readonly Part[];
  /** the app has a camera to look with */ eyes: boolean; /** what's behind it. Null: nothing's known of the weather, or it's hidden */ scene?: Scene | null; about: About;
}
export type Page = { paper: Omit<Paper, 'at'>; does: Record<string, Press> };
/** What the shell says over every page, in what this one's made of. */
const shelled = (all: readonly Part[]): Block[] => all.flatMap((p): Block[] => p.k === 'say' ? [{ id: `shell:${p.id}`, b: 'words', text: p.text, quiet: true }] : p.k === 'list' ? [{ id: `shell:${p.id}`, b: 'finds', items: p.rows.map((r) => ({ id: r.id, glyph: r.glyph ?? 'alert', tone: 'sun' as const, title: r.title, ...to(r.acts?.find((a) => a.href)?.href) })) }] : []);
const EYES: Act[] = [{ id: 'eye:camera', label: 'Take a picture of something', glyph: 'image' }, { id: 'eye:photos', label: 'Choose a picture', glyph: 'library' }];
const KEPT = (past: boolean): Act[] => [...(past ? [{ id: 'earlier', label: 'Earlier', glyph: 'clock', href: '/ask/earlier' }] : []), { id: 'memory', label: 'What Ask remembers', glyph: 'lock', href: '/ask/memory' }];
export const SAY = 'say', NOTHING = 'What do you need?', FIRST = 'Something for you';

export function mindPaper(s: MindSeen): Page {
  const does: Record<string, Press> = { [SAY]: 'say', new: 'new', ...(s.eyes ? { 'eye:camera': { eye: 'camera' }, 'eye:photos': { eye: 'photos' } } : {}) }, m = s.of, plain = s.about.is === 'none', behind: Pick<Paper, 'look' | 'scene'> = plain ? { look: 'plain' } : { look: 'full', ...(s.scene ? { scene: s.scene } : {}) };
  const laid = (title: string, says: string | undefined, mind: MindShown, acts: Act[], more: Pick<Paper, 'up'> = {}): Page => ({ does, paper: { title, ...(says ? { says } : {}), ...behind, parts: [{ id: 'mind', k: 'mind', ...fitted(mind) }], acts, ...more } });
  if (!m) {
    const openers = s.openers?.slice(0, L.openers).map((x, i): Act => { does[`open:${i}`] = { say: x.as }; return { id: `open:${i}`, label: line(x.line, 100), ...(x.glyph ? { glyph: x.glyph } : {}) }; });
    return laid(NOTHING, undefined, { state: 'ready', title: NOTHING, blocks: [...shelled(s.shell), ...(s.plans.length ? [{ id: 'waits', b: 'finds', items: s.plans.slice(0, 3).map((p) => ({ id: p.id, glyph: 'check', tone: 'sun' as const, title: line(p.title), detail: 'Waiting for you', href: `/ask/plan/${encodeURIComponent(p.id)}` })) } satisfies Block] : [])], pill: { field: SAY }, ...(openers?.length ? { openers } : {}) },
      [...(s.eyes ? [{ id: 'eye', label: 'Show it something', glyph: 'image', small: true, acts: EYES }] : []), { id: 'more', label: 'More', glyph: 'more', small: true, acts: KEPT(s.past) }]);
  }
  does.again = 'again'; const was = s.others.filter((x) => x.id !== m.id && x.asked && x.reply).slice(-4), first = isOffer(m), asked = line(m.asked, L.asked), r = m.reply, looking = m.state === 'look' || m.state === 'idle' && !r, writing = looking && !!r, failed = !!m.wrong && !r;
  const corner: Act[] = [{ id: 'more', label: 'More', glyph: 'more', small: true, acts: [...(first && !looking ? (r?.next ?? []).slice(0, 2).map((x, i): Act => { does[`say:${i}`] = { say: x }; return { id: `say:${i}`, label: line(x, L.pill), glyph: 'bell' }; }) : []), { id: 'new', label: 'Start afresh', glyph: 'plus' }, ...(!looking && m.state !== 'busy' && m.state !== 'done' && (asked || m.pic) ? [{ id: 'again', label: 'Ask that again', glyph: 'repeat' }] : []), ...(s.eyes ? EYES : []), ...was.map((x): Act => { does[`was:${x.id}`] = { show: x.id }; return { id: `was:${x.id}`, label: line(x.asked, L.pill), glyph: 'undo' }; }), ...KEPT(s.past)] }];
  const finds = apart(m.finds.filter((f) => f.title.trim()).slice(-L.finds)).map((f) => found(f, looking && !writing)), up = upOf(m.on), picture = pictured(m.picture ?? m.change?.picture ?? (m.pic ? { p: 'photo', pic: m.pic, says: 'What you took a picture of' } : undefined)), over = { ...(asked && !first ? { asked } : {}), ...(picture ? { picture } : {}), ...(first ? { first: true as const } : {}) }, at: Block[] = finds.length ? [{ id: 'finds', b: 'finds', items: finds }] : [];
  // (it's still finding out: what it's doing, and what's in so far)
  if (looking && !writing) { does.stop = 'stop'; return laid(asked || 'Having a look', m.busy ? line(m.busy, L.pill) : undefined, { state: 'look', ...over, blocks: at, pill: { words: line(m.busy, L.pill) || 'Having a think', press: 'stop', busy: true, field: SAY } }, corner, up); }
  if (failed || !r) { const why = line(m.wrong, L.says) || 'That was stopped.', [title, ...rest] = [...why.length > 72 ? ['That didn’t work', why] : [why.replace(/\.$/, '')]]; return laid(title!, rest[0], { state: 'made', ...over, title: title!, ...(rest[0] ? { says: rest[0] } : {}), blocks: at, pill: { words: 'Try again', press: 'again', field: SAY } }, corner, up); }
  const c = m.state === 'done' ? undefined : m.change, done = m.state === 'done', title = line(r.title, L.title) || line(r.figure, 24) || asked || FIRST, says = long(r.says, L.says), figure = line(r.figure, 24);
  const own = apart((r.blocks.length ? r.blocks : m.change?.blocks ?? []).slice(0, L.blocks)).flatMap((b) => { const x = sound(b, does); return x ? [x] : []; }), shown = own.some((b) => b.b === 'finds' || b.b === 'source');
  // (where it all came from is always on the page: where its own words don't show that, it goes after them, from the first of them on, so what was found doesn't go and come back)
  // (and a figure's said to be one for as long as there's more to come: a title that's only just begun can look like one)
  const next = [...new Set(r.next.map((x) => line(x, L.pill)).filter(Boolean))].slice(0, 4), blocks: Block[] = [...(m.wrong ? [{ id: 'wrong', b: 'words', text: line(m.wrong, L.says) } satisfies Block] : []), ...own, ...(shown ? [] : at)];
  const chips = !c && !writing && m.state !== 'busy' ? next.slice(1) : []; if (chips.length) blocks.push({ id: 'next', b: 'chips', items: chips.map((x, i) => { does[`next:${i + 1}`] = { say: x }; return { id: `next:${i + 1}`, label: x }; }) }); if (!writing && s.shell.length) blocks.push(...shelled(s.shell));
  const pill = (): Pill => {
    if (writing) { does.stop = 'stop'; return { words: line(m.busy, L.pill) || 'Writing it down', press: 'stop', busy: true, field: SAY }; } if (m.state === 'busy') return { words: line(m.busy, L.pill) || 'Doing that now', busy: true };
    if (c) { does.keep = 'keep'; does.drop = 'drop'; return { keep: { id: 'keep', label: labelOf(r.keep, c) }, drop: 'drop', field: SAY }; } if (first) does.drop = 'drop';
    if (next[0]) does['next:0'] = { say: next[0] }; return { ...(next[0] ? { words: next[0], press: 'next:0' } : {}), ...(first ? { drop: 'drop' } : {}), field: SAY };
  }, undo = done && m.undo ? { undo: 'undo' } : {}; if (undo.undo) does.undo = 'undo';
  return laid(title, says || undefined, { state: done ? 'done' : 'made', ...over, title, ...(says ? { says } : {}), ...(figure && (figure !== title || writing) ? { figure } : {}), ...(writing ? { writing: true } : {}), blocks, pill: pill(), ...undo }, corner, up);
}

/** Under what one paper may be. What can't be all there is cut from its end, and it says so: never what they're to send or keep, which is what they'd be saying yes to. */
const ROOM = 180_000, bytes = (x: unknown) => new TextEncoder().encode(JSON.stringify(x)).length;
export function fitted(m: MindShown): MindShown {
  if (bytes(m) <= ROOM) return m; const blocks = [...m.blocks]; for (let i = blocks.length - 1; i >= 0 && bytes({ ...m, blocks }) > ROOM; i--) if (blocks[i]!.b !== 'draft' && blocks[i]!.b !== 'wrote' && blocks[i]!.b !== 'rows') blocks.splice(i, 1);
  return { ...m, blocks: [...blocks, { id: 'short', b: 'words', text: 'There was more than fits here.', quiet: true }] };
}

/* ---- what it offers itself, as a line on Today ---- */
const SIGN: Partial<Record<MindPicture['p'], string>> = { day: 'calendar', line: 'fitness', bars: 'fitness', climb: 'mountain', effort: 'heart', swap: 'repeat', ways: 'route' };
/** One line with a glyph, which opens it as a page. It can be put away there. */
export function offerPart(m: Minded): Part {
  const r = m.reply!, says = line(r.says, 140), p = m.picture ?? m.change?.picture; return { id: 'offer', k: 'list', rows: [{ id: 'offer', title: line(r.title, 90), ...(says ? { detail: says } : {}), glyph: (p && SIGN[p.p]) ?? m.finds[0]?.glyph ?? 'day', href: `/ask?first=${encodeURIComponent(m.id)}`, acts: [{ id: 'offer:no', label: 'Not now' }] }] };
}

/* ---- what they could ask ---- */
/** What a mind can do that nobody would think to try, one or two at a time and another tomorrow. Each stands by itself, whoever's asking. */
export const COULD: readonly { line: string; glyph: string }[] = [{ line: 'What needs me in my mail?', glyph: 'mail' }, { line: 'Plan me a weekend away', glyph: 'trip' }, { line: 'What’s worth moving this week?', glyph: 'calendar' }, { line: 'Write a shopping list for a curry', glyph: 'list' }, { line: 'How’s my training going?', glyph: 'fitness' }, { line: 'What should I wear out today?', glyph: 'weather' }, { line: 'Help me word something awkward', glyph: 'note' }, { line: 'What have I got wrong about this week?', glyph: 'calendar' }, { line: 'What did I do last month?', glyph: 'clock' }];
/** Theirs first, then some of what else it can do, then what anybody might ask. */
export function toAsk(own: readonly { line: string; as: string }[], today: string, most = 5): { line: string; as: string; glyph?: string }[] {
  const n = Number(today.replaceAll('-', '')) % COULD.length, could = [0, 4].map((i) => COULD[(n + i) % COULD.length]!), theirs = own.slice(0, most - 2), out = [...theirs, ...could.filter((x) => !theirs.some((o) => o.line === x.line)).map((x) => ({ ...x, as: x.line }))]; return out.slice(0, most);
}
