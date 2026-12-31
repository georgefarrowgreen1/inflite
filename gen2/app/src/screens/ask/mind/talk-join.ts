// What a page is once something's been said on it: a question's answer takes the title and what waited is still there underneath, something changed or added takes the last one's place, and something else has a
// page of its own with what waited left where it is. Where InFlite's own rules weren't sure which it is (./talk-sort.ts), what came of asking it says. Pure, but for having one put right that goes against what they've said.
import type { Block, Find, MindPicture } from '../../../native/parts-mind.ts';
import { minutesOf } from '../records.ts';
import type { Clock } from '../when.ts';
import { sentences } from './check.ts';
import { elsewhere, nothingHeld } from './reply.ts';
import { sameThing } from './talk-back.ts';
import { against, marked, without } from './talk-limits.ts';
import { movedIn, namesIt } from './talk-puts.ts';
import { asksTo, isAway } from './talk-sort.ts';
import type { Limit, Sort } from './talk-types.ts';
import { hourSaid } from './talk-words.ts';
import { same } from './thinking.ts';
import type { Change, Minded, Partly, Reply } from './types.ts';

export type Waits = Minded & { change: Change };
/** What came of asking. */
export interface Came { reply: Reply; finds?: Find[]; picture?: MindPicture; change?: Change; day?: string; away?: true }
/** What the page is. `takes`: what was waiting is in this one now, and is only kept from here. */
export interface Joined { sort: Sort; patch: Partial<Minded>; takes: boolean }

/** What's been done already of one that's gone on from: a message that's gone isn't sent again by the page that takes it over. What it did in the diary and couldn't put back is still there to be put back, and what's put forward now is another thing to do. */
export function carried(from: Waits, now: Change): Partial<Minded> {
  const p = from.part, as = now === from.change || JSON.stringify(now.steps) === JSON.stringify(from.change.steps); return { ...(p ? { part: as ? p : { ...p, left: p.left.map((d) => d.what === 'steps' ? { ...d, what: 'steps, before' } : d) } satisfies Partly } : {}), ...(from.told && as ? { told: true as const } : {}) };
}
/** Of an answer and nothing else: they aren't there once something else has been asked. */
const ITS = new Set(['notes', 'short', 'left', 'part', 'care-after', 'well', 'stopped', 'wrong']), of = (r: Reply | undefined, waiting = false): Block[] => (r?.blocks ?? []).filter((b) => b.b !== 'chips' && (waiting && b.id === 'notes' || !ITS.has(b.id)));
const hrefs = (all: readonly Block[]): string[] => all.flatMap((b) => b.b === 'rows' || b.b === 'finds' ? b.items.flatMap((x) => x.href ? [x.href] : []) : b.b === 'source' && 'href' in b && typeof b.href === 'string' ? [b.href] : []);
/** Whether what was found for it is what's on the page. Undefined: nothing was, that could say. */
function isOf(page: Minded, got: Came): boolean | undefined {
  const days = new Set([page.day, page.change?.day].filter(Boolean)), its = new Set([...(page.finds ?? []).flatMap((f) => f.href ? [f.href] : []), ...hrefs(page.reply?.blocks ?? []), ...hrefs(page.change?.blocks ?? [])]), found = [...(got.finds ?? []).flatMap((f) => f.href ? [f.href] : []), ...hrefs(got.reply.blocks)];
  return got.day && days.has(got.day) || found.some((h) => its.has(h)) ? true : got.day || found.length ? false : undefined;
}
/** The one time that would be new, in minutes. */
export function litTime(x: Change): number | undefined { const at = x.blocks.flatMap((b) => b.b === 'rows' ? b.items.flatMap((r) => r.new && !r.off && !r.id.startsWith('go~') && /\d\d:\d\d$/.test(r.time) ? [minutesOf(r.time.slice(-5))] : []) : []); return at.length === 1 ? at[0] : undefined; }
const NO = /\b(?:not|no|never|can[’']t|cannot|won[’']t|couldn[’']t|don[’']t|isn[’']t|doesn[’']t|wouldn[’']t|until|but|unless|clash|overlaps?|late|instead|too|only)\b/i, STANDS = 'What I put forward still stands';
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** What's said under the answer, where something still waits. Nothing's said to work that the answer might have been against. */
function stillThere(r: Reply, x: Change): string { const at = litTime(x), said = [r.title, r.figure, r.says].filter(Boolean).join('. '); return at !== undefined && !NO.test(said) && !said.toLowerCase().includes(hourSaid(at)) && !/\d\d?[:.]\d\d/.test(said) ? `${cap(hourSaid(at))} still works.` : r.title === STANDS ? '' : `${STANDS}.`; }
/** An answer to a question about what waits: its own title, and what waits under it, to be kept from here. */
export function takenOver(wait: Waits, r: Reply, got: Omit<Came, 'reply' | 'change'> = {}): Partial<Minded> {
  const all = r.says ? sentences(r.says) : [], first = all[0], rest = all.slice(1).join(' '), under = of(wait.reply, true), blocks = under.some((b) => wait.change.blocks.some((x) => x.id === b.id)) || !wait.change.blocks.length ? under : [...wait.change.blocks, ...under], had = new Set(blocks.map((b) => b.id)), picture = wait.picture ?? wait.change.picture ?? got.picture, day = wait.day ?? wait.change.day ?? got.day;
  return { change: wait.change, picture, ...(day ? { day } : {}), ...(got.finds ? { finds: got.finds } : {}), ...carried(wait, wait.change),
    reply: { title: r.title, ...(r.figure ? { figure: r.figure } : {}), says: [first, stillThere(r, wait.change)].filter(Boolean).join(' '), blocks: [...(rest ? [{ id: 'rest', b: 'words' as const, text: rest }] : []), ...blocks.filter((b) => b.id !== 'rest'), ...r.blocks.filter((b) => !had.has(b.id) && b.id !== 'rest')], ...(wait.reply?.keep ? { keep: wait.reply.keep } : {}), next: r.next, ...(r.remember ? { remember: r.remember } : {}) } };
}
/** An answer with none of what it would have changed in it. */
export function only(r: Reply, thrown: Change): Reply { const { keep: _, waits: __, ...x } = r, off = new Set(thrown.blocks.map((b) => b.id)); return { ...x, blocks: r.blocks.filter((b) => b.id !== 'notes' && !off.has(b.id)) }; }
const isIn = (was: Change, now: Change): boolean => { const ids = new Set([...now.steps.map((s) => s.id), ...(now.acts ?? []).map((a) => (a as { id?: string }).id ?? a.say)]); return [...was.steps.map((s) => s.id), ...(was.acts ?? []).map((a) => (a as { id?: string }).id ?? a.say)].every((x) => ids.has(x)); }, size = (x: Change) => x.steps.length + (x.acts?.length ?? 0);

/** `page`: the one they were on when they said it. `wait`: what waits for gold, there or on another. */
export function joinedOn(o: { asked: string; sort: { sort: Sort; sure: boolean }; page?: Minded; wait?: Waits; got: Came; clock: Clock }): Joined {
  const { page, wait, got, clock } = o, { sure } = o.sort; let { sort } = o.sort, r = got.reply;
  /** `change`: null where there's none to be on it, whatever came of asking. */ const as = (s: Sort, takes: boolean, change: Change | null, more: Partial<Minded> = {}): Joined => ({ sort: s, takes, patch: { sort: s, reply: r, finds: got.finds ?? [], picture: got.picture, ...(change ? { change } : {}), ...(got.day ? { day: got.day } : {}), ...more } });
  if (got.away) return as(page ? 'change' : 'new', !!wait, got.change ?? null); if (!page) return as('new', !!wait && !!got.change && same(wait.change, got.change), got.change ?? null, wait && got.change && same(wait.change, got.change) ? carried(wait, got.change) : {});
  // (what waits comes back as it was where it's asked them something about it)
  const asks = !!wait && got.change === wait.change, change = asks ? undefined : got.change; if (asks) r = only(r, wait.change);
  if (change && wait && (same(wait.change, change) || sameThing(wait.change, change))) {
    // (they asked for that very thing, or at that very hour, however they put it: it waits for gold like any other, and what waited is still on the page before. Anything else they only asked about, and nothing's changed by asking)
    const moved = movedIn(wait.change, change, clock); if (!(sure && sort === 'ask') || asksTo(o.asked) || namesIt(o.asked, moved, clock)) return as(sure && sort !== 'on' && sort !== 'ask' ? sort : isIn(wait.change, change) && size(change) > size(wait.change) ? 'add' : 'change', true, change, carried(wait, change));
    // (so what waited is as it was, and nothing's said that was of the other: never its title, as that's what it's called)
    const on = (s: string, x: Change) => elsewhere(s, { facts: [], asked: '', change: x, around: { clock }, held: nothingHeld(), looked: true }), its = (s: string) => namesIt(s, moved, clock, true) || !!on(s, wait.change) && !on(s, change), says = r.says && sentences(r.says).filter((s) => !its(s)).join(' '), { says: _, figure: __, ...x } = only(r, change); r = { ...x, title: STANDS, ...(says ? { says } : {}) };
  } else if (change) return as(sure && sort !== 'ask' ? sort : isOf(page, got) === false || isAway(o.asked, page, clock) ? 'on' : 'change', false, change);
  // (nothing came of what was to be changed or added, so it's an answer like any other)
  const its = isOf(page, got); if (!sure && !asks && its !== undefined) sort = !its ? 'on' : sort === 'change' && !wait ? 'change' : 'ask'; /* (sure that it's a question, and not of what: "what's on tomorrow?" is about none of what's here) */ else if (sort === 'ask' && !asks && its === false && isAway(o.asked, page, clock)) sort = 'on'; else if (sort !== 'on' || asks) sort = sort === 'change' && !wait && its !== false ? 'change' : 'ask'; if (sort === 'on') return as('on', false, null);
  if (wait && (wait.id === page.id || asks)) return { sort: 'ask', takes: true, patch: { sort: 'ask', ...takenOver(wait, r, got) } };
  const under = page.state === 'made' && !page.change && !r.blocks.length && (its ?? (/\b(?:it|that|this|they|them|those|these|there|he|she|then)\b/i.test(o.asked) || !isAway(o.asked, page, clock))) ? of(page.reply) : []; return as(sort, false, null, under.length ? { reply: { ...r, blocks: under }, ...(!got.picture && page.picture && page.picture.p !== 'photo' ? { picture: page.picture } : {}), ...(!got.day && page.day ? { day: page.day } : {}) } : {});
}

/* ---- what still holds of what they've said ---- */
const FITS = 'That won’t fit', LONGEST = 72;
/** In place of something that can't be done: a sentence that's short enough is the title. */
export const couldnt = (why: string, next: string[] = [], blocks: Block[] = []): Reply => { const [a = why, ...rest] = sentences(why), short = a.replace(/\.$/, ''); return short.length <= LONGEST ? { title: short, ...(rest.length ? { says: rest.join(' ') } : {}), blocks, next } : { title: FITS, says: why, blocks, next }; };
/** What they'd say to have it anyway. */
const anyway = (l: Limit, c: Clock): string[] => l.is.no === 'day' ? [`${without(l, c).replace(/^I couldn’t do that without |, and you said.*$/g, '').replace(/^./, (x) => x.toUpperCase())} is fine after all`] : l.is.no === 'who' ? [`Tell ${l.is.name} after all`] : [];
/** What waits is just what they've now ruled out: it isn't said to be impossible, it's asked what they'd have instead. */
export const instead = (l: Limit): Reply => ({ title: l.is.no === 'day' ? 'Which day, then?' : l.is.no === 'before' || l.is.no === 'after' ? 'What time, then?' : l.is.no === 'longer' ? 'How long, then?' : 'What would you like instead?', blocks: [], next: [] });
/** Something put forward, held to all of them: put right where code can, marked where it's kept to one, and not offered at all where it can't be. `own`: this same message's, which aren't said back to them. */
export async function heldTo(o: { limits: readonly Limit[]; own: string; change: Change; reply: Reply; clock: Clock; mend?: (said: string) => Promise<{ change: Change; reply: Reply } | null> }): Promise<{ change: Change; reply: Reply } | { no: Reply }> {
  let { change, reply } = o; for (const l of new Map(against(o.limits, change, o.clock).map((x) => [x.said, x])).values()) { const got = await o.mend?.(l.said).catch(() => null); if (got) ({ change, reply } = got); }
  const left = against(o.limits, change, o.clock)[0]; if (left) return { no: left.of === o.own ? instead(left) : couldnt(without(left, o.clock), anyway(left, o.clock)) };
  const said = o.limits.filter((l) => l.of !== o.own); return said.length ? { change: { ...change, blocks: marked(change.blocks, said, o.clock) }, reply: { ...reply, blocks: marked(reply.blocks, said, o.clock) } } : { change, reply };
}
