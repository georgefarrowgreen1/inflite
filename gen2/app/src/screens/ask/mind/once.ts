// The page, with nothing on it twice. A model that's asked for a page says the same thing in the title, under it and again in a list below, puts a heading over
// nothing, and hands on whatever a look-up said when it found nothing. What only says again what's there already goes, and what's one thing in several pieces is put
// together. A block goes whole or stays whole: one with a line of it missing is worse than one that says a thing twice. Pure.
import type { Block, Find } from '../../../native/parts-mind.ts';
import { flat } from '../records.ts';

type Page = { title: string; says?: string; figure?: string; blocks: Block[] };
export interface Once { /** it's still being written, so what's on the page stays where it is */ writing?: boolean; /** the ids of what InFlite's put there itself, which are never touched but for a title that's the page's own */ ours?: ReadonlySet<string>; /** what the look-ups said when they'd nothing */ misses?: readonly string[]; /** what they asked */ asked?: string; /** something waits to be kept: its title's held to that, so it stays */ waits?: boolean; /** what was found, so that a list of it can lead there */ found?: readonly Find[] }

/* ---- what a thing says ---- */
/** Words that are in anything, and those that only say what sort of thing it is. */
const LITTLE = new Set('a an the and or of to for in on at by with from is are was were be it its this that these those your you my me i our we here there some s re ve ll d t m when where who whose which why can could would should do does did'.split(' '));
const SORT = new Set('list lists note poem story recipe message table answer result summary overview idea tip step plan page detail info thing item way game joke speech toast letter explanation day write give tell show make find explain simple short quick little few how what'.split(' '));
export const bit = (w: string) => w.length > 3 ? w.replace(/ies$/, 'y').replace(/(?<=[^s])s$/, '') : w, keys = (s: string): Set<string> => new Set(flat(s).split(' ').filter((w) => w && !LITTLE.has(w)).map((w) => bit(w.replace(/^0(?=\d$)/, '')))), within = (a: ReadonlySet<string>, ...b: ReadonlySet<string>[]) => a.size > 0 && [...a].every((w) => b.some((x) => x.has(w))), only = (s: string) => new Set([...keys(s)].filter((w) => !SORT.has(w))), equal = (a: string, b: string) => { const x = keys(a), y = keys(b), [p, q] = [only(a), only(b)]; return within(x, y) && within(y, x) || within(p, q) && within(q, p); }, sign = (s: string) => [...keys(s)].sort().join(' ') || flat(s);
const sentences = (t: string) => t.match(/[^.!?…\n]+(?:[.!?…](?!\s|$)[^.!?…\n]*)*(?:[.!?…]+[”’")]*|\n|$)/g)?.map((x) => x.trim()).filter(Boolean) ?? [];
export const VERB = /\b(?:is|are|was|were|has|have|had|will|can|could|would|should|may|might|must|do|does|did|needs?|gets?|goes|comes?|starts?|ends?|keeps?|takes?|makes?|be)\b|[’'](?:s|re|ve|ll|d|m)\b(?= )|n[’']t\b/i, says_ = (s: string) => VERB.test(s.replace(/\bto \p{L}+/giu, ' '));
/** One line of a block: what it's of, and what's said of that. */
interface Piece { head: string; tail: string }
const piece = (s: string): Piece => { const at = s.search(/: /); return at < 0 ? { head: flat(s), tail: '' } : { head: flat(s.slice(0, at)), tail: flat(s.slice(at + 2)) }; };
const piecesIn = (b: Block): Piece[] => b.b === 'list' ? b.items.map(piece) : b.b === 'table' ? b.rows.map((r) => ({ head: flat(r[0] ?? ''), tail: flat(r.slice(1).join(' ')) })) : b.b === 'finds' ? b.items.map((x) => ({ head: flat(x.title), tail: flat(x.detail ?? '') })) : b.b === 'rows' ? b.items.map((x) => ({ head: flat(x.title), tail: flat(`${x.time} ${x.detail ?? ''}`) })) : b.b === 'figures' ? b.items.map((x) => ({ head: flat(x.label), tail: flat(x.value) })) : [];
const textOf = (b: Block): string => b.b === 'words' && !b.large || b.b === 'wrote' || b.b === 'draft' ? b.text : '';
const titleOf = (b: Block): string => (b.b === 'list' || b.b === 'wrote' || b.b === 'table') && b.title ? b.title : '';
const untitled = (b: Block): Block => { const { title: _, ...rest } = b as Block & { title?: string }; return rest as Block; };

/* ---- what's nothing, or half of something ---- */
/** (\"Words\" and \"Title\" are what some things are made of, so they only count for nothing with a number after them) */
const NOTHING = /^\W*(?:n\/?a|none|null|nil|undefined|tb[acd]|(?:item|step|tip|point|reason|row|cell|heading|text|title|example|word) ?\d+|string|content|\W*)\W*$/i;
/** Stopped in the middle: nobody ends on one of these. */
const HALF = /(?:[,(–—-]|(?<![\p{L}\p{N}])(?:[Tt]he|a|[Aa]n|[Aa]nd|[Oo]r|[Yy]our|[Mm]y|[Bb]ecause|[Ii]ts|[Tt]heir))$/u; /* ("Vitamin A" and "plan A" are all there) */
/** As much of it as is whole: "Stir in the oats and" is right up to its last word. '' where that's too little to say anything. */
const upTo = (s: string): string => { const t = s.trim(), cut = [...t.matchAll(/[,;(–—]|\s-\s|\s(?:and|or|because)(?=\s|$)/g)].at(-1), x = (cut ? t.slice(0, cut.index) : '').replace(/[\s,;(–—-]+$/, ''); return x.split(/\s+/).length > 2 && !HALF.test(x) && !/^(?:and|or|but|because|so|if|when|while|although|as)\b/i.test(x) ? x : ''; };
const whole = (t: string): string => { if (!HALF.test(t.trim())) return t; const all = sentences(t), last = all.pop() ?? ''; return all.length ? all.join(' ') : upTo(last); };
/** A thing on a list is on it once. Two that are the same with an amount, and others between, are two amounts of it: the butter for the pastry, and the butter for the pan. */
const onceEach = (its: readonly string[]): string[] => { const all = its.map(flat), had = (i: number) => all.indexOf(all[i]!) < i, twice = all.filter((_, i) => had(i)).length, two = twice > 0 && twice < 3 && twice * 3 <= all.length; return its.filter((x, i) => !had(i) || two && /: .*\d/.test(x) && all[i - 1] !== all[i]); };
/** What a list's called without its number, and whether it's one of a number that each have their own: "Day 1" and "Day 3" may well have the same on them, and are still two days. */
const count = (s: string) => flat(s).replace(/\b(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten|first|second|third|last)\b/g, '').replace(/ +/g, ' ').trim(), TIMES = /\b(?:days?|weeks?|months?|years?|hours?|meals?|courses?|stages?|rounds?|teams?|groups?|parts?|(?:mon|tues|wednes|thurs|fri|satur|sun)days?|january|february|march|april|may|june|july|august|september|october|november|december|spring|summer|autumn|winter|mornings?|afternoons?|evenings?|nights?|breakfast|lunch|dinner|tea|supper)\b/, eachOwn = (a: string, b: string) => !!a && !!b && flat(a) !== flat(b) && (count(a) === count(b) || TIMES.test(flat(a)) && TIMES.test(flat(b)));
/** A small letter at the start of a line, where it's only been left small: "iPhone charger" and "npm" stay as they are. */
const begun = (s: string) => s.replace(/^(?:a(?= )|(?=\p{Ll}*[aeiouy])\p{Ll}{2,}(?=[\s,;:]|$))/u, (w) => w.charAt(0).toUpperCase() + w.slice(1));

/* ---- the page ---- */
export function onceOnly<T extends Page>(page: T, o: Once = {}): T {
  const ours = o.ours ?? new Set<string>(), gone = new Set((o.misses ?? []).map(flat)), nothing = (s: string) => NOTHING.test(s) || gone.has(flat(s)), asked = keys(o.asked ?? ''), figure = page.figure ?? '', ended = (t: string) => o.writing ? t : whole(t);
  let title = page.title, says = sentences(ended(page.says ?? '')).filter((s) => !nothing(s));

  /* each block by itself */
  let blocks = page.blocks.flatMap((b): Block[] => {
    if (ours.has(b.id)) return [b];
    if (b.b === 'words') { const text = b.large ? b.text : ended(b.text).split('\n').filter((l) => !l.trim() || !nothing(l)).join('\n').trim(); return text && !nothing(text) ? [{ ...b, text }] : []; }
    if (b.b === 'wrote') return nothing(b.text) ? [] : [b];
    if (b.b === 'figures') { const items = b.items.filter((x) => !nothing(x.value)); return items.length ? [{ ...b, items }] : []; }
    // (a step may well be done twice, and is; a thing on a list is on it once)
    if (b.b === 'list') { const last = b.items.length - 1, kept = b.items.filter((x, i) => !nothing(x) && !(!o.writing && i === last && i > 0 && HALF.test(x) && !upTo(x))).map((x, i, all) => !o.writing && i === all.length - 1 && i > 0 && HALF.test(x) ? upTo(x) : x).map((x) => { const at = x.search(/: /); return /* (what's said of a thing goes only where it says the thing again: a number, or a word of theirs, is the answer) */ begun(at > 0 && !/\d/.test(x.slice(at + 2)) && within(keys(x.slice(at + 2)), keys(x.slice(0, at))) ? x.slice(0, at) : x); }), items = b.numbered ? kept : onceEach(kept); return items.length ? [{ ...b, items }] : []; }
    return [b];
  });

  /* a list of what was found is those things, and leads to them */
  if (o.found?.length) blocks = blocks.map((b) => { if (b.b !== 'list' || ours.has(b.id) || b.ticks || b.numbered || b.title && !equal(b.title, title)) return b; const its = b.items.map((x) => { const p = piece(x), f = o.found!.filter((y) => flat(y.title) === p.head); return f.length === 1 ? { ...f[0]!, ...(p.tail ? { detail: x.slice(x.search(/: /) + 2) } : {}) } : null; }); return its.every((x): x is Find => !!x) ? { id: b.id, b: 'finds', items: its.map(({ quote: _, ...x }, i) => ({ ...x, id: `${b.id}-${i}` })) } : b; });

  /* several that are one: by the same name, steps that go on from steps, or one thing on each */
  const several = new Set<string>(); blocks = blocks.reduce<Block[]>((all, b) => {
    const a = all.at(-1); if (a?.b !== 'list' || b.b !== 'list' || ours.has(a.id) || ours.has(b.id) || !!a.numbered !== !!b.numbered || !!a.ticks !== !!b.ticks) return [...all, b];
    const named = flat(a.title ?? '') === flat(b.title ?? ''), nth = !!a.title && !!b.title && !named && b.items.length === 1 && (a.items.length === 1 || several.has(a.id)) && flat(a.title) !== count(a.title) && count(a.title) === count(b.title) && !TIMES.test(flat(a.title));
    if (!(nth || named || !b.title && !!a.numbered)) return [...all, b]; if (nth) several.add(a.id);
    const items = [...a.items, ...b.items]; return [...all.slice(0, -1), { ...a, items: a.numbered ? items : onceEach(items) }];
  }, []).map((b) => several.has(b.id) ? untitled(b) : b);

  /* under the title */
  const under = blocks.map((b) => piecesIn(b)), texts = blocks.map((b) => ` ${flat(textOf(b))} `), t0 = keys(`${title} ${figure}`);
  /** Only names some of what's in one block below it. */
  const lists = (s: string): boolean => { const parts = s.replace(/[.:]$/, '').split(/,\s*(?:and\s+)?|;\s*|\s+and\s+/i).map((x) => x.trim()).filter(Boolean); return parts.length > 1 && under.some((ps) => ps.length > 0 && parts.every((x) => { const f = flat(x), k = keys(x); return ps.some((p) => f === p.head || f === p.tail || !says_(x) && within(k, keys(`${p.head} ${p.tail}`))); })); };
  /** Says no more than the title and the question do. */
  const either = /\bor\b/i.test(o.asked ?? '') /* (asked if it's one thing or another, the word that answers it is one of theirs) */, empty = (s: string): boolean => { if (either && !says_(title) && sign(s) !== sign(title) && [...only(s)].some((w) => asked.has(w)) && !/^\W*(?:here|this|below)\b/i.test(s)) return false; const k = keys(s), its = [...k].filter((w) => (either || !asked.has(w)) && !SORT.has(w)); if (!k.size) return !/^\W*(?:yes|no)\b/i.test(s); if (/\d/.test(s) && [...k].some((w) => /\d/.test(w) && !t0.has(w))) return false; return its.every((w) => t0.has(w)) && (its.length > 0 || /^\W*(?:here(?:[’']s| is| are)|this is|below)\b/i.test(s) || !says_(s) && [...k].some((w) => t0.has(w) && !SORT.has(w))); };
  const kept = blocks.filter((b) => ours.has(b.id) && (b.b === 'list' || b.b === 'wrote')); /* (what's been written to be kept is what there is of it: a few of them put down in a hurry under the title aren't more) */ says = says.filter((s) => !lists(s) && !(kept.length && s.split(/,\s|\s+and\s+/).length > 1 && !says_(s)));
  // (a title that only names what they asked about isn't the answer to it. What's said next is, where that's short enough)
  const names = !o.waits && !o.writing && !figure && /^\W*(?:what|when|where|who|whose|which|how|why|explain|tell|define)\b/i.test(o.asked ?? '') && !/\d/.test(title) && !/[?]/.test(title) && !says_(title.replace(/ (?:is|are)$/i, '').replace(/(?<!\b(?:it|that|there|he|she|here|who|what))[’']s\b/gi, '')) && within(keys(title), asked, SORT);
  if (names) { const s = says[0]; if (s && s.length <= 64 && s.split(/\s+/).length <= 9 && !/[?:]$/.test(s) && !empty(s)) { title = s.replace(/(?<!…)\.$/, ''); says = says.slice(1); } }
  t0.clear(); for (const w of keys(`${title} ${figure}`)) t0.add(w); says = says.filter((s) => !empty(s) && !(flat(s).split(' ').length > 2 && texts.some((t) => t.includes(` ${flat(s)} `))));
  const over = [title, figure, ...says].map(flat).filter(Boolean), above = keys(over.join(' ')), named_ = keys([title, ...kept.map(titleOf)].join(' '));

  /* and one block after another */
  const out: Block[] = [], again = (p: Piece, q: Piece, mine: boolean) => !!p.head && p.head === q.head && (!p.tail || p.tail === q.tail || mine && !q.tail);
  for (let b of blocks) {
    if (ours.has(b.id)) { out.push(b); continue; }
    if (b.b === 'words' && !b.large) { const had = new Set([title, figure, ...says, ...out.flatMap((x) => x.b === 'words' ? sentences(x.text) : [])].filter(Boolean).map(sign)), all = b.text.split('\n').map((l) => sentences(l).filter((s) => !had.has(sign(s))).join(' ')), text = all.join('\n').replace(/\n{3,}/g, '\n\n').trim(); if (!text) continue; if (all.join('') !== b.text.split('\n').join('')) b = { ...b, text }; }
    if (b.b === 'wrote') { const f = flat(b.text); if (!o.writing && over.includes(f) || out.some((x) => (x.b === 'wrote' || x.b === 'draft') && ` ${flat(x.text)} `.includes(` ${f} `))) continue; }
    if (b.b === 'figures' && b.items.every((x) => over.some((s) => ` ${s} `.includes(` ${flat(x.value)} `)) || out.some((y) => piecesIn(y).some((p) => within(keys(`${x.value} ${x.label}`), keys(`${p.head} ${p.tail}`)))))) continue;
    if (b.b === 'finds') { const to = new Set(out.flatMap((x) => x.b === 'finds' ? x.items.map((i) => i.href).filter(Boolean) : [])), items = b.items.filter((i) => !i.href || !to.has(i.href)); if (!items.length) continue; if (items.length < b.items.length) b = { ...b, items }; }
    const its = piecesIn(b); if ((b.b === 'list' || b.b === 'table') && its.length) {
      // (what's put forward is there to be kept as it is: a list of its own beside it, mostly the same, is one they'd think was kept too)
      if (out.some((x) => { const its2 = piecesIn(x), mine = ours.has(x.id); if (!mine && eachOwn(titleOf(x), titleOf(b))) return false; const n = its.filter((p) => its2.some((q) => again(p, q, mine)) || mine && within(keys(`${p.head} ${p.tail}`), keys(its2.map((q) => `${q.head} ${q.tail}`).join(' ')))).length; return n === its.length || mine && x.b === 'list' && n * 2 >= its.length; })) continue;
      if (b.b === 'list' && (b.items.every((x) => over.includes(flat(x))) || b.items.length < 3 && b.items.every((x) => within(keys(x), above)) || kept.some((k) => k.b === 'list' && its.some((p) => piecesIn(k).some((q) => p.head === q.head || within(keys(p.head), keys(q.head)) || within(keys(q.head), keys(p.head))))) && !b.numbered && (!b.title || within(keys(b.title), named_, asked, SORT)))) continue;
    }
    out.push(b);
  }

  /* headings and names */
  const titled = out.filter((b) => !ours.has(b.id) && titleOf(b)).length;
  blocks = out.filter((b, i) => { if (b.b !== 'words' || ours.has(b.id) || /\?$/.test(b.text.trim())) return true; const n = out[i + 1], leads = b.large || /:$/.test(b.text.trim()) && sentences(b.text).length === 1; return !leads || !!n && !(n.b === 'words' && (n.large || n.quiet)) && !(b.large && (equal(b.text, title) || equal(titleOf(n), b.text))); })
    .map((b) => { const t = titleOf(b); return t && (flat(t) === flat(title) || !ours.has(b.id) && titled === 1 && within(keys(t), keys(title), SORT)) ? untitled(b) : b; });
  const { says: _, ...rest } = page; return { ...rest, title, ...(says.length ? { says: says.join(' ') } : {}), blocks } as unknown as T;
}

/* ---- where it came from ---- */
/** Those of what was found that have to do with the answer. What a look-up was asked for by its day or its name is what they asked about; what only had a word of it in its name may be anything. */
export function fitting(finds: readonly Find[], o: { asked: string; page: Page; /** what came of looking by words */ searched: ReadonlySet<string>; /** and the words it was looked for by */ by?: readonly string[]; /** the answer's of the world, and not from any of this */ world?: boolean; /** what waits to be kept, whose own things are on the page already */ change?: { blocks: Block[]; from?: readonly { id: string }[] } }): Find[] {
  const said = ` ${flat([o.page.title, o.page.says, o.page.figure, ...o.page.blocks.filter((b) => !o.change?.blocks.includes(b)).flatMap((b) => [titleOf(b), textOf(b), ...piecesIn(b).flatMap((p) => [p.head, p.tail])])].filter(Boolean).join(' . '))} `, want = [...keys(o.asked)].filter((w) => !SORT.has(w)), its = new Set([...(o.change?.from ?? []).map((i) => i.id), ...(o.change?.blocks ?? []).flatMap((b) => b.b === 'rows' ? b.items.map((x) => x.id) : [])]), rows = new Set((o.change?.blocks ?? []).flatMap((b) => b.b === 'rows' ? b.items.map((x) => flat(x.title)) : []));
  // (what was looked for by a word and found by it is what they meant, whatever else they said: the best of them, where some have more of it than others)
  const like = (a: string, b: string) => a === b || a.length > 3 && b.startsWith(a) || b.length > 4 && a.startsWith(b), near = new Set([...keys(o.asked), ...keys(said)]), /* (a word of the model's own, that's neither in the question nor in the answer, is one it was only trying) */ by = [...keys((o.by ?? []).join(' '))].filter((w) => w.length > 2 && [...near].some((x) => like(w, x))), good = (f: Find) => { const has = [...keys(`${f.title} ${f.detail ?? ''}`)]; return by.filter((w) => has.some((x) => like(w, x))).length; }, best = Math.max(0, ...finds.filter((f) => o.searched.has(f.id)).map(good));
  return finds.filter((f) => { const named = said.includes(` ${flat(f.title)} `); if (o.change) return !its.has(f.id) && !rows.has(flat(f.title)) && (named || !o.searched.has(f.id)); if (!o.searched.has(f.id)) return !o.world || named; if (named) return true; const has = keys(`${f.title} ${f.detail ?? ''}`); return !o.world && (best > 0 && good(f) === best || want.length > 0 && want.filter((w) => has.has(w)).length * 2 > want.length); });
}
