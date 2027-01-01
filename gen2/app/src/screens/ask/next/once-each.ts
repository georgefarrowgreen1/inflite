// The rows of any page of Ask's: the same thing's never there twice, one that only says again what the title or the line says, and leads to nothing of its own, isn't
// there, and neither is the sky where it's only what's been that they asked about. It goes by what the thing is, by what the question was sorted as
// (../mind/looks.ts) and by what the answer used: never by how it happened to be put. Whatever it can't be sure of stays. What's put forward is never touched, as all of that is there to be kept.
import type { Block, Find } from '../../../native/parts-mind.ts';
import { flat } from '../records.ts';
import { dayish } from '../mind/kind.ts';
import { linked } from '../mind/about.ts';
import { toDo } from '../mind/effort.ts';
import { says, suited } from '../mind/looks.ts';
import { keys, within } from '../mind/once.ts';

/** The sky has nothing to do with it: they've asked how their training's been, or what they did, or to be told something of their fitness, and not of going out, or of a day. Anything that it can't tell, the sky may bear on. */
export function noSky(asked: string, before: readonly { asked: string }[]): boolean {
  const groups = says(asked); return suited(asked, before).some((s) => s.name === 'looking_back' || s.name === 'what_they_did') || groups.length === 1 && groups[0] === 'training' && !dayish(asked) && !toDo(asked, before);
}

/* ---- what a thing is ---- */
/** The thing a row leads to, by its own id, wherever in InFlite that is: a session's page and the same one in the diary are one thing. One that comes round each week is another thing on each day it does. Undefined: it leads to a page that many things are on (a day, the weather, how fit they are), which says nothing of whether two rows are one. */
const thing = (f: Pick<Find, 'href'>): string | undefined => { const h = f.href ?? '', last = h.split(/[?#]/)[0]!.split('/').filter(Boolean).at(-1) ?? '', on = /[?&]on=(\d{4}-\d\d-\d\d)/.exec(h)?.[1]; return !/^\d{4}-\d\d(?:-\d\d)?$/.test(last) && (/\d/.test(last) && last.length > 7 || /^[a-z]+_\w{6,}$/i.test(last)) ? `${decodeURIComponent(last)}${on ? ` ${on}` : ''}` : undefined; };
/** The one day a row's page is of. */
const dayOf = (f: Pick<Find, 'href'>): string | undefined => /\d{4}-\d\d-\d\d/.exec(f.href ?? '')?.[0];
/** Its words, with each time and each number whole: 10:00 to 11:30 isn't 10:30 to 11:00. */
const whole = (s: string): Set<string> => new Set([...keys(s.replace(/\d+(?:[:.,]\d+)*/g, ' ')), ...(s.match(/\d+(?:[:.,]\d+)*/g) ?? [])]), all_ = (f: Pick<Find, 'title' | 'detail'>) => whole(`${f.title} ${f.detail ?? ''}`);
/** Whether two rows are one thing said twice. Two that lead to two things are two however alike they are, and two things said of one (how far a ride was, and the best twenty minutes in it) are two as well. */
const same = (a: Find, b: Find): boolean => {
  const x = thing(a), y = thing(b), d = dayOf(a), e = dayOf(b); if (x && y && x !== y || d && e && d !== e) return false; const called = flat(a.title) === flat(b.title); if (called && x && x === y) return true;
  return called && (!a.detail || !b.detail || flat(a.detail) === flat(b.detail)) || (!!x && x === y || /\d/.test(`${a.title} ${a.detail ?? ''}`)) && (within(all_(a), all_(b)) || within(all_(b), all_(a)));
};
/** Each once, as it came. Where one of two says more or leads somewhere, that's the one. */
export function eachOnce(finds: readonly Find[]): Find[] {
  const out: Find[] = []; for (const f of finds) { const i = f.going ? -1 : out.findIndex((x) => !x.going && same(x, f)); if (i < 0) out.push(f); else if (!out[i]!.href && f.href) out[i] = f; } return out;
}

/* ---- what's to do with it ---- */
export interface Rows { asked: string; before: readonly { asked: string }[]; /** the look-up that brought one */ from(f: Find): string | undefined }
/** Those that bear on what was asked: all of them, but for the sky where it's nothing to do with it. `said`: what the answer says, once there is one. Where that has the sky in it, that's there. */
export function bearing(finds: readonly Find[], o: Rows, said = ''): Find[] {
  if (!finds.some((f) => o.from(f) === 'weather') || !noSky(o.asked, o.before)) return [...finds]; return finds.filter((f) => f.going || o.from(f) !== 'weather' || !!said && linked(f.title, [said]));
}

/* ---- the page ---- */
type Page = { title: string; figure?: string; says?: string; blocks: Block[] };
const words = (p: Page): string => [p.title, p.figure, p.says, ...p.blocks.flatMap((b) => b.b === 'words' || b.b === 'wrote' ? [b.text] : b.b === 'list' ? b.items : [])].filter(Boolean).join('. ');
/** A page that's finished, and what was found beside it. `own`: the ids of what's put forward. */
export function rowsOnce<T extends Page>(page: T, finds: readonly Find[], o: Rows & { own?: ReadonlySet<string> }): { page: T; finds: Find[] } {
  const first = sifted(page, finds, o), left = first.finds.length > 0 || first.page.blocks.some((b) => b.b === 'finds' || b.b === 'rows'); if (left) return first;
  // (where there's no other row, the first is still the way to what it's about)
  const way = [...page.blocks.flatMap((b) => b.b === 'finds' ? b.items : []), ...finds].find((f) => f.href && !f.going && bearing([f], o, words(page)).length > 0); return way ? sifted(page, finds, o, way) : first;
}
/** `way`: the one that stays, though it's said above. */
function sifted<T extends Page>(page: T, finds: readonly Find[], o: Rows & { own?: ReadonlySet<string> }, way?: Find): { page: T; finds: Find[] } {
  const over = whole([page.title, page.figure, page.says].filter(Boolean).join('. ')), said = words(page), own = (b: Block) => !!o.own?.has(b.id), /* (one that leads to a thing of its own is the way to it, and one of several that are the answer is there with the rest) */ again = (f: Find) => f !== way && !f.quote && !thing(f) && !dayOf(f) && within(all_(f), over), fits = (all: readonly Find[], had: readonly Find[]) => eachOnce(bearing(all, o, said)).filter((f) => !again(f) && !had.some((x) => same(x, f)));
  const had: Find[] = page.blocks.filter(own).flatMap((b) => b.b === 'finds' ? b.items : b.b === 'rows' ? b.items.map((x) => ({ id: x.id, glyph: '', tone: 'calm' as const, title: x.title, detail: x.time, ...(x.href ? { href: x.href } : {}) })) : []), blocks: Block[] = [];
  for (const b of page.blocks) {
    if (own(b)) { blocks.push(b); continue; }
    if (b.b === 'finds') { const items = fits(b.items, had); had.push(...items); if (items.length) blocks.push(items.length < b.items.length ? { ...b, items } : b); continue; }
    // (and a list that only names what there's a row for is those rows again)
    if (b.b === 'list' && !b.ticks && !b.numbered && had.length && b.items.every((x) => had.some((f) => within(whole(x), all_(f))))) continue; blocks.push(b);
  }
  return { page: blocks.length === page.blocks.length && blocks.every((b, i) => b === page.blocks[i]) ? page : { ...page, blocks }, finds: fits(finds, had) };
}
