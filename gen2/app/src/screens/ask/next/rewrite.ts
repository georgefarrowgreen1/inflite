// What they say next of a sheet or a message that's on the page changes it where it is: "for six people", "without the nuts", "say it more kindly". The page before it is still in the talk, so it can be gone back to. Which it is goes by the talk's own rules (../mind/talk-sort.ts), and where
// those aren't sure the model's asked, by set choices. WRITING's.
import { load } from '../../../load.ts';
import { cutTo } from '../mind/brain.ts';
import { asideOf, onlyAside, wordsIn, type Word } from '../mind/change.ts';
import { trains } from '../mind/coach-care.ts';
import { toDo } from '../mind/effort.ts';
import { figuresIn, wordsOf } from '../mind/figures.ts';
import { noting } from '../mind/step-from.ts';
import { carried, heldTo, type Joined, type Waits } from '../mind/talk-join.ts';
import { mender, replyOf } from '../mind/talk-move.ts';
import { asksTo, isAway } from '../mind/talk-sort.ts';
import type { Limit, Sort } from '../mind/talk-types.ts';
import type { Brain, Ctx, Field, Found, Minded, Reply } from '../mind/types.ts';
import { calledAll, ofTheirOwn } from '../mind/whose.ts';
import { heeded } from '../mind/words.ts';
import { joinedTo, pointsOf, putIn, quotedWhole, stands } from './message.ts';
import { GENERAL_PART, byItself, drawSheet, givenFor, lacking, pageOf, sheetFor, sheetOf, underAnswer, unnamed, type Drawn } from './sheet.ts';
import type { Asks, Meant, Points, SheetOn } from './whole-types.ts';

export const MEANS = `Somebody has a page in front of them and says something. Say what they want. You never do it or answer it.
put: the same thing, put another way: kinder, shorter, plainer.
has: something in it changed, added, left out, or made for more or fewer.
asks: they’re asking something about it, and want it left as it is.
else: it’s about something that isn’t on the page, or it’s to be kept, sent or put somewhere.`;
export const MEANT_SHAPE: readonly Field[] = [{ name: 'meant', is: 'choice', of: ['put', 'has', 'asks', 'else'], about: 'what they want' }];
export const MEANT = { most: 16, page: 500 } as const;
/** On a page that's been written again, for the one before it: one of the talk's own ways of saying so. */
export const BEFORE = 'The one before';
/** It couldn't be done. What they had is the page before. */
export const NOT_CHANGED = 'That couldn’t be changed just now. What you had is still there.';

/** What they mean by it, where the talk's own rules can't say. Null: nobody could. */
export async function meant(o: { said: string; page: string; asks: Asks }): Promise<Meant | null> { const got = await o.asks({ instructions: MEANS, text: `ON THE PAGE\n${cutTo(o.page, MEANT.page)}\n\nTHEY SAY\n${cutTo(o.said, 300)}`, shape: MEANT_SHAPE, most: MEANT.most }), is = got?.['meant']; return is === 'put' || is === 'has' || is === 'asks' || is === 'else' ? is : null; }

/** `c`: as every look-up has it. `wait`: what waits for gold. `wary`: they aren't well, or may not be. */
export interface Rewriting { id: string; said: string; page: Minded; wait?: Waits; sort: { sort: Sort; sure: boolean }; c: Ctx; brain: Brain; signal: AbortSignal; wary: boolean; known: readonly string[]; limits: readonly Limit[]; /** what InFlite's own rules make of it, which are asked first where a message waits */ byHand?(): Promise<Joined | null>; /** it's for here, and it's being done */ busy?(): void; live?(so: Reply): void }
/** Each change they've made is with what they asked for first. Past this many, the ones in the middle go. */
const ASKS = 6, grown = (asks: readonly string[], now: string): string[] => { const all = [...asks, now]; return all.length > ASKS ? [all[0]!, ...all.slice(1 - ASKS)] : all; };
/** How many it's for now, in place of how many it was. */
const given = (was: readonly string[] | undefined, said: string): string[] => { const now = givenFor(said); return now.length ? [...now, ...(was ?? []).filter((x) => !/^for /i.test(x))] : [...was ?? []]; };

/** The page with the change made. `wrong`: it was for here, and nothing came of it. Null: it isn't for here, and goes on as it would have. */
export async function rewritten(o: Rewriting): Promise<Joined | { wrong: string } | null> {
  const { page, wait, c, signal } = o, said = o.said.trim(), { sort, sure } = o.sort, asks = c.small; if (!asks || !said || page.state !== 'made') return null; const words = wait?.id === page.id ? wordsIn(wait.change) : [];
  // (pressed, or said to the letter: it's the page that says what it's called)
  const left = words.find((w) => w.points && w.kept?.length && putIn(w.kept) === said); if (wait && left) return again(wait, left, { say: [...left.points!, ...left.kept!], left: [], ready: false }, undefined, true);
  if (page.sheet && said === GENERAL_PART && page.reply?.blocks.some(lacking)) return sheet(page.sheet);
  if (sort === 'new' || sort === 'add' && (wait || !page.sheet) || o.c.seen) return null; /* (something put as a question is only a change where it asks for one: "could it be a bit plainer?") */ const may = sort === 'change' || asksTo(said) || !sure && !isAway(said, page, c.r.clock);
  if (page.sheet) {
    /* (a sheet's all there is on the page, and whatever's said that isn't a question, nor of their own things, may well be of it: “add some garlic”, “put it in a table”) */ const from = may || sort !== 'ask' || !sure || !/\?\s*$/.test(said) && !byItself(said, page.sheet.is, true); if (!from || trains(said) || toDo(said) || o.wary && page.sheet.is !== 'recipe') return null; const folk = await folk_(); if (!may && (figuresIn(said).days.length || /\bmy\b/i.test(said) || unnamed(said, folk) !== said || ofTheirOwn(said, folk)) || sheetFor({ asked: said, folk, clock: c.r.clock, talk: true })) return null;
    if (!(sort === 'change' && sure)) { const is = await meant({ said, page: [page.reply?.title, sheetOf(page.reply!, page.sheet).sheet].filter(Boolean).join('\n'), asks }); if (is !== 'put' && is !== 'has') return null; }
    const now = unnamed(said, folk), for_ = given(page.sheet.given, now); return sheet({ ...page.sheet, asks: grown(page.sheet.asks, now), ...(for_.length ? { given: for_ } : {}) }, now);
  }
  // (a message, and nothing else that waits: what the rules know is done by them, from its points, and only what they don't is asked about)
  const w = words.at(-1); if (!wait || !w?.points || wait.change.steps.length || (wait.change.acts?.length ?? 0) > words.length || !may) return null; if (sort === 'change' && sure) { o.busy?.(); const got = await o.byHand?.(); if (got || signal.aborted) return got ?? null; }
  const is = await meant({ said, page: [page.reply?.title, w.text].filter(Boolean).join('\n'), asks }); if (is === 'put') return again(wait, w, { say: w.points, left: w.kept ?? [], ready: false }, said); if (is !== 'has') return null;
  const whole = quotedWhole(said); if (whole) return again(wait, w, { say: [whole], left: w.kept ?? [], ready: stands({ say: [whole] }) });
  const more = await pointsOf(said, { asks, size: o.brain.size, names: w.to.map((p) => p.name) }); if (!more) return null; const say = joinedTo(w.points, more.say), had = wordsOf(w.points.join(' '), true), /* (what it said before and isn’t to now was never kept out of it) */ out = more.left.filter((x) => !onlyAside(x) && ![...wordsOf(asideOf(x), true)].every((y) => had.has(y))); return again(wait, w, { say, left: [...new Set([...w.kept ?? [], ...out])], ready: more.ready && stands({ say }) });

  async function folk_(): Promise<ReadonlySet<string>> { return calledAll(await (async () => c.r.people())().catch(() => [])); }
  /** The sheet whole, in its new form. What's over it, and what waits on its page, stay just as they are. */
  async function sheet(on: SheetOn, now?: string): Promise<Joined | { wrong: string } | null> {
    o.busy?.(); const folk = await folk_(), { own, sheet: text } = sheetOf(page.reply!, page.sheet!), r = page.reply!, kept = own.filter((b) => !lacking(b)), laid = (d: Omit<Drawn, 'sheet'>): Reply => { const so = { ...d, sheet: on }; return on.under ? { ...r, blocks: [...kept, ...underAnswer(so, r.title)] } : pageOf(so); };
    const d = await drawSheet({ sheet: on, known: heeded(o.known, on.asks[0] ?? ''), folk, clock: c.r.clock, brain: o.brain, signal, asks, wary: o.wary, ...(now === undefined ? {} : { was: { text, now } }), ...(o.live ? { live: (so) => o.live!(laid(so)) } : {}) }); if (signal.aborted) return null; if (!d || 'hard' in d) return { wrong: NOT_CHANGED };
    const its = on.under && wait?.id === page.id ? wait : undefined; return { sort: 'change', takes: !!its, patch: { sort: 'change', reply: { ...laid(d), next: now === undefined ? r.next : [BEFORE] }, sheet: (({ title: _, ...its }): SheetOn => its)(on), finds: on.under ? page.finds : [], ...(on.under && page.picture ? { picture: page.picture } : {}), ...(on.under && page.day ? { day: page.day } : {}), ...(on.under && page.facts ? { facts: page.facts } : {}), ...(its ? { change: its.change, ...carried(its, its.change) } : {}) } };
  }
  /** The message, from its points as they are now. It waits on a page of its own, held to whatever else they've said like any other. */
  async function again(was: Waits, w_: Word, p: Points, now?: string, all = false): Promise<Joined | { wrong: string } | null> {
    o.busy?.(); const { wordedAgain } = await load.quietly(() => import('../mind/looks-change.ts')), x: Found | null = await wordedAgain(was.change, w_, c, p, now).catch(() => null); if (signal.aborted) return null; if (!x?.change) return { wrong: NOT_CHANGED };
    const change = await noting(x.change, c.r), r = replyOf(was.change, change, said, c.r.clock, [BEFORE], was.reply?.keep); if (!r) return { wrong: NOT_CHANGED }; const reply = { ...r, title: all || now ? was.reply?.title ?? r.title : r.title }, held = await heldTo({ limits: o.limits, own: o.id, change, reply, clock: c.r.clock, mend: mender(c, change, was.change, reply.next) });
    return 'no' in held ? { wrong: NOT_CHANGED } : { sort: 'change', takes: true, patch: { sort: 'change', reply: held.reply, change: held.change, finds: [], ...(held.change.day ? { day: held.change.day } : {}), ...(held.change.picture ? { picture: held.change.picture } : {}), ...carried(was, held.change) } };
  }
}
